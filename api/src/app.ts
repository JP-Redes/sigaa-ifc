import Fastify, { FastifyReply } from 'fastify';
import { Readable, Transform, pipeline } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { MSG_FORA, SigaaClient, SigaaError, definirSigaaFora, lerLimitado } from './sigaa.js';
import { avisosDoArquivo, Vigia, VigiaSigaa } from './status.js';
import { decodificar } from './util.js';
import { EmAndamento, ErroHttp, Limites, Sessoes, Tentativas, Vagas, hmac, usuarioPermitido, validarCredenciais } from './seguranca.js';
import { parseDatasAvaliacoes, parseNoticias, parseParticipantes, parsePlanoEnsino, parseTarefasTurma } from './parse-turma.js';
import { parseDadosPessoais, parsePrograma, sanitizarRelatorio } from './parse-docs.js';
import { chaveFoto, fotoEmCache, reduzirFoto } from './foto.js';
import { comNotas, parseAndamento, parseConteudoTurma, parseFrequencia, parseNotas, parseNotasTurma, parseNovidades, parsePortal, parseProfessores, parseTurmasAnteriores, TurmaListada, turmasEncerradas } from './parse.js';
import { Dados, DetalheTurma, SecaoTurma, Semestres, StatusSigaa, Turma, TurmaExtras } from './types.js';

type Sessao = {
  /** HMAC do usuário: os limites de uso e as vagas de download são por usuário, não por sessão. */
  usuario: string;
  client: SigaaClient; fila: Promise<unknown>;
  /** Pedidos esperando ou rodando na fila desta sessão. */
  pendentes: number;
  cache?: { dados: Dados; at: number };
  det?: { dados: DetalheTurma[]; at: number };
  extras: Map<string, { dados: TurmaExtras; at: number }>;
  misc: Map<string, { dados: unknown; at: number }>;
  emVoo: { me?: Promise<Dados>; det?: Promise<DetalheTurma[]>; detSem: Map<string, Promise<DetalheTurma[]>> };
  /** Turmas de todos os semestres ("Ver turmas anteriores"), sem as notas, e detalhes já buscados de semestres anteriores. */
  turmas?: { dados: TurmaListada[]; at: number };
  detSem: Map<string, { dados: DetalheTurma[]; at: number }>;
};

const MIN = 60_000;
const CACHE = 2 * MIN;
const CACHE_DET = 10 * MIN;
const CACHE_EXTRAS = 10 * MIN;
const CACHE_SEMESTRES = 30 * MIN; // semestres que já acabaram quase não mudam
const SEMESTRE = /^\d{4}\.\d$/;
const MAX_ARQUIVO = 30 * 1024 * 1024;
/** Pedidos na fila de uma sessão (acima do limite de /foto por minuto, para a lista de participantes caber). */
const MAX_FILA = 150;
const num = (v: string | undefined, padrao: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : padrao; };

/** Mensagem de erro que o SIGAA mostra no topo da página ("Usuário não autorizado…"), sem HTML. */
function mensagemErro(html: string): string | undefined {
  const m = html.match(/id="painel-erros"[\s\S]{0,1200}?<li[^>]*>([^<]{3,160})</i)?.[1] ?? html.match(/Usu[áa]rio n[ãa]o autorizado[^<.]{0,60}\.?/i)?.[0];
  return m?.replace(/\s+/g, ' ').trim() || undefined;
}

function pick<T extends object>(o: T, ks: (keyof T)[]): Partial<T> {
  const r: Partial<T> = {};
  for (const k of ks) r[k] = o[k];
  return r;
}

/**
 * `vigia`: quem diz se o SIGAA está no ar (testes passam um falso; false desliga). Padrão: VigiaSigaa, a menos que
 * VIGIA_SIGAA=0. `avisos`: arquivo JSON com o aviso do mural (AVISO_ARQUIVO; no Docker, /config/aviso.json).
 */
export async function criarApp(opcoes: { vigia?: Vigia | false; avisoArquivo?: string } = {}) {
  const vigia = opcoes.vigia ?? (process.env.VIGIA_SIGAA === '0' ? false : new VigiaSigaa().iniciar());
  if (vigia) definirSigaaFora(() => vigia.fora());
  const avisos = avisosDoArquivo(opcoes.avisoArquivo ?? process.env.AVISO_ARQUIVO);
  /** Estado para o app: SIGAA fora (vigia) ou aviso ativo com bloquearLogin travam o login. O aviso sai sozinho quando o vigia encontra o SIGAA no ar. */
  async function status(): Promise<StatusSigaa> {
    const e = vigia ? vigia.estado() : { sigaa: 'desconhecido' as const };
    const lista = await avisos(Date.now(), vigia ? vigia.noArEm?.() : undefined);
    return { ...e, loginBloqueado: e.sigaa === 'fora' || lista.some((a) => a.bloqueiaLogin), avisos: lista };
  }
  const sessoes = new Sessoes<Sessao>({
    max: num(process.env.MAX_SESSOES, 300), porUsuario: 3, ociosoMs: 30 * MIN, absolutoMs: 8 * 60 * MIN,
    // Sessão que sai (logout, expulsa por um 4º login, expirada) para tudo o que estava fazendo no SIGAA.
    aoRemover: (s) => s.client.encerrar(),
  });
  // Limites de uso por USUÁRIO (entrar de novo não zera o limite).
  const limites = new Limites();
  // A proteção contra adivinhar senha é por usuário: 5 senhas erradas bloqueiam aquele usuário por 15 min, venha de onde vier.
  const falhasUsuario = new Tentativas(5, 15 * MIN);
  // Um login por usuário de cada vez: tentativas em paralelo não furam o limite de 5 senhas erradas.
  const loginEmAndamento = new EmAndamento();
  // Logins conversando com o SIGAA ao mesmo tempo. No Wi-Fi do campus a turma inteira sai pelo mesmo IP público, então
  // o limite por IP é só de logins SIMULTÂNEOS e folgado (MAX_LOGINS_POR_IP); quem chega com tudo cheio espera alguns
  // segundos numa fila justa em vez de receber "ocupado" na hora. Um IP sozinho nunca segura todas as vagas.
  const MAX_LOGINS = num(process.env.MAX_LOGINS, 20);
  const vagasLogin = new Vagas({
    max: MAX_LOGINS, porChave: Math.min(num(process.env.MAX_LOGINS_POR_IP, 10), MAX_LOGINS),
    filaMax: 200, filaPorChave: 60, esperaMs: 10_000, mensagem: 'Servidor ocupado. Tente novamente.',
  });
  // Downloads (materiais e documentos) conversando com o SIGAA ao mesmo tempo: no máximo 1 por usuário, com fila justa.
  // O arquivo é repassado ao app enquanto chega (não fica inteiro na memória), então dá para ter mais vagas.
  const vagasDownload = new Vagas({
    max: num(process.env.MAX_DOWNLOADS, 10), porChave: 1,
    filaMax: 100, filaPorChave: 3, esperaMs: 20_000, mensagem: 'Servidor ocupado. Tente novamente.',
  });

  /** Sinal que aborta quando o app desiste da requisição (fechou a conexão antes da resposta terminar). */
  const sinalDoCliente = (reply: FastifyReply): AbortSignal => {
    const ctl = new AbortController();
    reply.raw.once('close', () => { if (!reply.raw.writableFinished) ctl.abort(); });
    return ctl.signal;
  };

  // Só confia no cabeçalho X-Forwarded-For vindo do nginx (rede Docker privada), nunca de qualquer cliente.
  const trust = (process.env.TRUST_PROXY ?? '127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16').split(',').map((x) => x.trim()).filter(Boolean);
  const app = Fastify({
    trustProxy: trust,
    bodyLimit: 2048,
    // tempo para RECEBER a requisição do cliente (o nginx já entrega pronta; isto é só uma segunda barreira)
    requestTimeout: 30_000,
    logger: {
      level: 'info',
      redact: ['req.headers.authorization', 'req.headers.cookie'],
      // log mínimo: sem query string, sem corpo, sem cabeçalhos
      serializers: { req: (r) => ({ method: r.method, url: r.url.split('?')[0], ip: r.ip }) },
    },
  });

  // JSON vazio vira "sem corpo" em vez de erro 400: as versões antigas do app mandam POST /logout assim.
  const jsonPadrao = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, corpo, feito) => {
    if (corpo === '') { feito(null, undefined); return; }
    jsonPadrao(req, String(corpo), feito);
  });

  app.addHook('onSend', async (_req, reply) => {
    if (!reply.getHeader('cache-control')) reply.header('cache-control', 'no-store');
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('content-security-policy', "default-src 'none'; frame-ancestors 'none'; sandbox");
    reply.header('cross-origin-resource-policy', 'same-origin');
  });

  const limite = (s: Sessao, nome: string, max: number, janelaMs: number) => limites.usar(s.usuario, nome, max, janelaMs);

  /**
   * O SIGAA guarda a "turma aberta" na sessão: as chamadas de uma mesma sessão rodam uma de cada vez.
   * Pedido de sessão encerrada (logout, expulsa) ou de app que já desistiu (`sinal`) não chega a rodar, e o que está
   * rodando é cancelado (as idas ao SIGAA usam o sinal). A fila de cada sessão tem tamanho máximo.
   */
  const serial = <T>(s: Sessao, fn: () => Promise<T>, sinal?: AbortSignal): Promise<T> => {
    if (s.pendentes >= MAX_FILA) throw new ErroHttp('Muitas requisições. Aguarde um instante.', 429);
    s.pendentes++;
    const rodar = () => {
      if (s.client.encerrado) throw new ErroHttp('Sessão encerrada', 401);
      if (sinal?.aborted) throw new ErroHttp('Requisição cancelada', 499);
      return s.client.comSinal(sinal, fn);
    };
    const p = s.fila.then(rodar, rodar).finally(() => { s.pendentes--; });
    s.fila = p.catch(() => undefined);
    return p;
  };

  const guardarExtras = (s: Sessao, id: string, dados: TurmaExtras) => {
    s.extras.delete(id); // reinsere no fim: as mais usadas ficam
    s.extras.set(id, { dados, at: Date.now() });
    if (s.extras.size > 30) s.extras.delete(s.extras.keys().next().value as string);
  };

  const tokenDe = (auth?: string) => (auth && auth.startsWith('Bearer ') ? auth.slice(7) : undefined);
  function sessao(auth?: string): Sessao {
    const s = sessoes.obter(tokenDe(auth));
    if (!s) throw new ErroHttp('Sessão inválida', 401);
    return s;
  }

  app.get('/health', async () => ({ ok: true }));

  // Público (o app consulta antes do login): o SIGAA está no ar? Há aviso de manutenção?
  app.get('/status', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    return status();
  });

  app.post('/login', async (req, reply) => {
    // SIGAA fora do ar ou manutenção anunciada: nem tenta (vale também para os apps antigos, que mostram a mensagem)
    const st = await status();
    if (st.loginBloqueado) {
      const aviso = st.avisos.find((a) => a.bloqueiaLogin);
      return reply.code(503).send({ erro: aviso ? `${aviso.titulo}. ${aviso.previsao ? `Previsão de volta: ${aviso.previsao}.` : 'Tente de novo mais tarde.'}`.slice(0, 200) : MSG_FORA });
    }
    const cred = validarCredenciais(req.body);
    if (!cred) return reply.code(400).send({ erro: 'Usuário ou senha em formato inválido' });
    if (!usuarioPermitido(cred.usuario, process.env.ALLOWED_USERS)) return reply.code(403).send({ erro: 'Acesso restrito a usuários autorizados' });

    const usuario = hmac(cred.usuario.toLowerCase());
    const chaveU = `u:${usuario}`;
    const espera = falhasUsuario.restante(chaveU);
    if (espera > 0) {
      reply.header('retry-after', String(Math.ceil(espera / 1000)));
      return reply.code(429).send({ erro: 'Muitas tentativas. Tente novamente em alguns minutos.' });
    }
    // Um login por usuário de cada vez: a contagem de senhas erradas acontece antes da próxima tentativa começar.
    const soltar = loginEmAndamento.tentar(chaveU);
    if (!soltar) return reply.code(429).send({ erro: 'Já há um login em andamento para este usuário. Aguarde.' });

    const client = new SigaaClient();
    const sinal = sinalDoCliente(reply);
    try {
      await vagasLogin.com(req.ip, async () => {
        try {
          await client.login(cred.usuario, cred.senha, sinal); // a senha não é guardada em lugar nenhum
        } catch (e) {
          if (e instanceof SigaaError && e.status === 401) falhasUsuario.falha(chaveU);
          throw e;
        }
      }, sinal);
    } catch (e) {
      client.encerrar();
      throw e;
    } finally { soltar(); }
    falhasUsuario.zerar(chaveU);
    const token = sessoes.criar(usuario, { usuario, client, fila: Promise.resolve(), pendentes: 0, emVoo: { detSem: new Map() }, extras: new Map(), misc: new Map(), detSem: new Map() });
    return { token };
  });

  async function montarDados(s: Sessao, novo = false): Promise<Dados> {
    const portal = await s.client.portalDiscente();
    let historico: ReturnType<typeof parseNotas> = [];
    try { historico = parseNotas(await s.client.notasHtml(portal)); }
    catch (e) { app.log.warn({ msg: 'notas indisponíveis', erro: (e as Error).message }); }
    const dados = parsePortal(portal, historico);
    s.cache = { dados, at: Date.now() };
    // Matéria que acabou antes das outras some do portal; ela continua em "Ver turmas anteriores".
    // Opcional: se a página falhar, o app segue com as turmas em andamento.
    try {
      if (novo) s.turmas = undefined;
      const encerradas = turmasEncerradas(dados.turmas, await listarTurmas(s), dados.aluno.semestre).map((x) => x.turma);
      if (encerradas.length) dados.encerradas = encerradas;
    } catch (e) { app.log.warn({ msg: 'turmas encerradas indisponíveis', erro: (e as Error).message }); }
    return dados;
  }
  /** Turmas e dados do aluno: usa o que já está na sessão (mesmo antigo) e só busca no SIGAA se não houver nada. */
  const base = async (s: Sessao) => s.cache?.dados ?? montarDados(s);

  /** Todas as turmas do aluno, de todos os semestres (página "Ver turmas anteriores"), com as notas do histórico. */
  async function listarTurmas(s: Sessao): Promise<TurmaListada[]> {
    const { historico } = await base(s);
    if (!s.turmas || Date.now() - s.turmas.at >= CACHE_SEMESTRES) {
      s.turmas = { dados: parseTurmasAnteriores(await s.client.turmasAnterioresHtml()), at: Date.now() };
    }
    // As notas entram na hora, do histórico mais recente: guardadas junto, uma falha nele duraria os 30 min do cache.
    return comNotas(s.turmas.dados, historico);
  }

  /** Semestres para o seletor do app: o atual usa as turmas do portal (com sala e avisos); os outros, a lista do SIGAA. */
  function agruparSemestres(d: Dados, lista: TurmaListada[]): Semestres {
    const atual = d.aluno.semestre;
    const grupos = new Map<string, Turma[]>();
    for (const x of lista) {
      if (x.semestre === atual) continue;
      if (!grupos.has(x.semestre)) grupos.set(x.semestre, []);
      grupos.get(x.semestre)!.push(x.turma);
    }
    if (atual) grupos.set(atual, [...d.turmas, ...(d.encerradas ?? [])]);
    const semestres = [...grupos.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([semestre, turmas]) => ({ semestre, turmas }));
    return { atual, semestres };
  }

  type RefTurma = { turma: Turma; abrir: () => Promise<string> };
  /** Turma do semestre atual: abre pelo portal (sempre do zero, o SIGAA guarda a "turma aberta"). */
  const refAtual = (s: Sessao, turma: Turma): RefTurma => ({
    turma, abrir: async () => s.client.abrirTurma(await s.client.portalDiscente(), turma.id),
  });
  /**
   * Acha uma turma do próprio aluno pelo id (do semestre atual ou de um anterior) e devolve como abri-la no SIGAA.
   * Turma de outro aluno ou id inventado: undefined. A turma é sempre reaberta do zero (o SIGAA guarda a "turma aberta").
   */
  async function acharTurma(s: Sessao, id: string): Promise<RefTurma | undefined> {
    const d = await base(s);
    const atual = d.turmas.find((t) => t.id === id);
    if (atual) return refAtual(s, atual);
    // de semestres anteriores e, do atual, só as encerradas (as em andamento abrem pelo portal, acima)
    const antiga = (await listarTurmas(s)).find((x) => x.turma.id === id && (x.semestre !== d.aluno.semestre || d.encerradas?.some((t) => t.id === id)));
    if (!antiga) return undefined;
    return {
      turma: antiga.turma,
      abrir: async () => {
        const pagina = await s.client.turmasAnterioresHtml();
        const onclick = parseTurmasAnteriores(pagina).find((x) => x.turma.id === id)?.onclick;
        if (!onclick) throw new SigaaError('Turma não encontrada no SIGAA', 404);
        return s.client.abrirTurmaAnterior(pagina, onclick);
      },
    };
  }
  /** Id de turma que esta sessão já sabe que é do aluno (para responder do cache sem entrar na fila). */
  const turmaConhecida = (s: Sessao, id: string) =>
    !!s.cache?.dados.turmas.some((t) => t.id === id) || !!s.cache?.dados.encerradas?.some((t) => t.id === id) || !!s.turmas?.dados.some((x) => x.turma.id === id);

  /** `?novo=1` (puxar para atualizar no app) ignora o cache; os limites por sessão continuam valendo. */
  const forcar = (q: unknown) => (q as { novo?: string } | undefined)?.novo === '1';

  app.get('/me', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'me', 30, MIN);
    if (!forcar(req.query) && s.cache && Date.now() - s.cache.at < CACHE) return s.cache.dados;
    // requisições simultâneas compartilham a mesma busca, em vez de enfileirar várias
    s.emVoo.me ??= serial(s, () => montarDados(s, forcar(req.query))).finally(() => { s.emVoo.me = undefined; });
    return s.emVoo.me;
  });

  /**
   * Professores da turma pela página "Participantes". Primeiro tenta pelo menu da página que já está aberta
   * (economiza reabrir a turma); se não vier ninguém, reabre a turma e tenta de novo. A lista completa fica
   * guardada para o GET /turma?secoes=participantes não precisar buscar outra vez.
   */
  async function professoresDa(s: Sessao, turmaId: string, reabrir: () => Promise<string>, paginaAtual: string): Promise<string[] | undefined> {
    const ler = async (html: string) => {
      const pagina = await s.client.menuTurma(html, 'Participantes');
      return { pagina, nomes: parseProfessores(pagina) };
    };
    try {
      let r = await ler(paginaAtual).catch(() => undefined);
      if (!r?.nomes.length) r = await ler(await reabrir());
      if (!r.nomes.length) return undefined;
      const atual = s.extras.get(turmaId);
      guardarExtras(s, turmaId, { ...(atual && Date.now() - atual.at < CACHE_EXTRAS ? atual.dados : {}), participantes: parseParticipantes(r.pagina) });
      return r.nomes;
    } catch (e) {
      app.log.warn({ msg: 'participantes indisponíveis', turma: turmaId, erro: (e as Error).message });
      return undefined;
    }
  }

  /** Sessão que acabou (a nossa ou a do SIGAA) não é "página indisponível": o app precisa do 401 para pedir o login. */
  const pararSeSessaoAcabou = (s: Sessao, e: unknown) => {
    if (s.client.encerrado) throw new ErroHttp('Sessão encerrada', 401);
    if (e instanceof SigaaError && e.status === 401) throw e;
  };

  /** Abre cada turma e lê frequência, AV1..AV3, andamento, postagens e professores (uma turma por vez). */
  async function detalhesDe(s: Sessao, refs: RefTurma[]): Promise<DetalheTurma[]> {
    const out: DetalheTurma[] = [];
    for (const { turma: t, abrir } of refs) {
      // preenchido aos poucos: se uma página falhar, o que já foi lido da turma continua na resposta
      const d: DetalheTurma = { turmaId: t.id };
      out.push(d);
      try {
        const ava = await abrir();
        d.andamento = parseAndamento(ava) ?? undefined;
        d.topicos = parseConteudoTurma(ava);
        d.novidades = parseNovidades(ava);
        const freqHtml = await s.client.menuTurma(ava, 'Frequência');
        d.frequencia = parseFrequencia(freqHtml) ?? undefined;
        const notasHtml = await s.client.menuTurma(freqHtml, 'Ver Notas');
        d.avaliacoes = parseNotasTurma(notasHtml) ?? undefined;
        d.professores = await professoresDa(s, t.id, abrir, notasHtml);
      } catch (e) {
        pararSeSessaoAcabou(s, e);
        app.log.warn({ msg: 'detalhe da turma indisponível', turma: t.id, erro: (e as Error).message });
      }
    }
    return out;
  }

  /** Nenhuma turma abriu (SIGAA fora do ar): a resposta sai, mas não fica em cache. */
  const nenhumaAbriu = (d: DetalheTurma[]) => d.length > 0 && d.every((x) => Object.keys(x).length === 1);

  /**
   * Frequência, AV1..AV3, andamento, postagens e professores: exigem abrir cada turma virtual.
   * `?semestre=2026.1` faz o mesmo com as turmas de um semestre anterior (cache de 30 min por semestre).
   */
  app.get<{ Querystring: { semestre?: string; novo?: string } }>('/detalhes', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'det', 6, MIN);
    const sem = req.query.semestre;
    if (sem !== undefined && (typeof sem !== 'string' || !SEMESTRE.test(sem))) throw new ErroHttp('Semestre inválido', 400);

    if (sem && sem !== s.cache?.dados.aluno.semestre) {
      const c = s.detSem.get(sem);
      if (!forcar(req.query) && c && Date.now() - c.at < CACHE_SEMESTRES) return c.dados;
      let p = s.emVoo.detSem.get(sem);
      if (!p) {
        p = serial(s, async () => {
          const d = await base(s);
          const doSemestre = (await listarTurmas(s)).filter((x) => x.semestre === sem && x.semestre !== d.aluno.semestre);
          if (!doSemestre.length) throw new ErroHttp('Semestre não encontrado', 404);
          const refs = (await Promise.all(doSemestre.map((x) => acharTurma(s, x.turma.id)))).filter((r): r is RefTurma => !!r);
          return detalhesDe(s, refs);
        }).then((d) => {
          if (nenhumaAbriu(d)) return d;
          s.detSem.set(sem, { dados: d, at: Date.now() });
          if (s.detSem.size > 8) s.detSem.delete(s.detSem.keys().next().value as string);
          return d;
        }).finally(() => { s.emVoo.detSem.delete(sem); });
        s.emVoo.detSem.set(sem, p);
      }
      return p;
    }

    if (!forcar(req.query) && s.det && Date.now() - s.det.at < CACHE_DET) return s.det.dados;
    s.emVoo.det ??= serial(s, async () => {
      const d = await base(s);
      const encerradas: RefTurma[] = [];
      try {
        // uma por vez: com a lista vencida, só a primeira vai ao SIGAA
        for (const t of d.encerradas ?? []) { const r = await acharTurma(s, t.id); if (r) encerradas.push(r); }
      } catch (e) {
        pararSeSessaoAcabou(s, e);
        app.log.warn({ msg: 'turmas encerradas indisponíveis', erro: (e as Error).message });
      }
      return detalhesDe(s, [...d.turmas.map((t) => refAtual(s, t)), ...encerradas]);
    }).then((d) => { if (!nenhumaAbriu(d)) s.det = { dados: d, at: Date.now() }; return d; }).finally(() => { s.emVoo.det = undefined; });
    return s.emVoo.det;
  });

  /** Semestres do aluno e as turmas de cada um, para o seletor de semestre do app. */
  app.get('/semestres', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'sem', 10, MIN);
    if (s.cache && s.turmas && Date.now() - s.turmas.at < CACHE_SEMESTRES) return agruparSemestres(s.cache.dados, comNotas(s.turmas.dados, s.cache.dados.historico));
    return serial(s, async () => agruparSemestres(await base(s), await listarTurmas(s)));
  });

  /** Cada seção: o item do menu da turma virtual e o parser da página que ele abre. */
  const SECOES: { [K in SecaoTurma]: { rotulo: string; ler: (html: string) => NonNullable<TurmaExtras[K]> } } = {
    participantes: { rotulo: 'Participantes', ler: parseParticipantes },
    plano: { rotulo: 'Plano de Ensino', ler: parsePlanoEnsino },
    avaliacoes: { rotulo: 'Avaliações', ler: parseDatasAvaliacoes },
    noticias: { rotulo: 'Notícias', ler: parseNoticias },
    tarefas: { rotulo: 'Tarefas', ler: parseTarefasTurma },
    programa: { rotulo: 'Visualizar Programa', ler: parsePrograma },
  };
  const lerSecao = <K extends SecaoTurma>(destino: TurmaExtras, k: K, html: string) => { destino[k] = SECOES[k].ler(html); };

  /**
   * Conteúdo de uma turma que o app só precisa quando o aluno abre a tela: participantes (com fotos),
   * plano de ensino, datas de avaliação, notícias e tarefas. `secoes` limita o que é buscado (cada seção
   * é uma ida ao SIGAA) e o resultado fica 10 min em cache por sessão.
   */
  app.get<{ Querystring: { id?: string; secoes?: string } }>('/turma', async (req, reply) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'turma', 20, MIN);
    const id = req.query.id ?? '';
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(id)) throw new ErroHttp('Turma inválida', 400);
    const pedidas = [...new Set(String(req.query.secoes ?? 'participantes,plano').split(',').map((x) => x.trim()).filter(Boolean))];
    // Object.hasOwn: "constructor" e "toString" estão em qualquer objeto e não podem passar como seção
    if (!pedidas.length || pedidas.length > 6 || !pedidas.every((x): x is SecaoTurma => Object.hasOwn(SECOES, x))) throw new ErroHttp('Seções inválidas', 400);
    const secoes = pedidas as SecaoTurma[];

    // Cache primeiro, fora da fila: o que já foi buscado responde na hora, mesmo com o /detalhes rodando.
    const emCache = () => {
      const g = s.extras.get(id);
      const vivo = g && Date.now() - g.at < CACHE_EXTRAS ? g.dados : {};
      return { vivo, faltam: secoes.filter((k) => vivo[k] === undefined) };
    };
    const antes = emCache();
    if (turmaConhecida(s, id) && !antes.faltam.length) return pick(antes.vivo, secoes);

    return serial(s, async () => {
      const ref = await acharTurma(s, id);
      if (!ref) throw new ErroHttp('Turma inválida', 400); // só turmas do próprio aluno
      const { vivo, faltam } = emCache(); // pode ter sido preenchido enquanto esperava na fila
      if (!faltam.length) return pick(vivo, secoes);

      const novo: TurmaExtras = { ...vivo };
      let ava = await ref.abrir();
      let falha: unknown;
      for (const k of faltam) {
        try {
          let html: string;
          try { html = await s.client.menuTurma(ava, SECOES[k].rotulo); } catch {
            // o SIGAA às vezes perde a "turma aberta": reabre uma vez e tenta de novo
            ava = await ref.abrir();
            html = await s.client.menuTurma(ava, SECOES[k].rotulo);
          }
          lerSecao(novo, k, html);
        } catch (e) {
          // uma seção que falha fica de fora (e é buscada de novo na próxima vez), sem derrubar as outras
          pararSeSessaoAcabou(s, e);
          falha = e;
          app.log.warn({ msg: 'seção da turma indisponível', turma: id, secao: k, erro: (e as Error).message });
        }
      }
      if (falha && secoes.every((k) => novo[k] === undefined)) throw falha;
      guardarExtras(s, id, novo);
      return pick(novo, secoes);
    }, sinalDoCliente(reply));
  });

  // Foto de perfil (aluno, colega ou professor) em miniatura. Só id numérico e chave de 8–64 caracteres.
  app.get<{ Querystring: { id?: string; key?: string } }>('/foto', async (req, reply) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'foto', 120, MIN);
    const { id = '', key = '' } = req.query;
    if (typeof id !== 'string' || typeof key !== 'string' || !/^\d{1,12}$/.test(id) || !/^[A-Za-z0-9]{8,64}$/.test(key)) throw new ErroHttp('Foto inválida', 400);
    const k = chaveFoto(id, key);
    let f = fotoEmCache(k);
    if (!f) {
      const sinal = sinalDoCliente(reply);
      f = await serial(s, async () => {
        const res = await s.client.foto(id, key);
        const tipo = res.headers.get('content-type') ?? '';
        if (!res.ok || !/^image\//i.test(tipo)) { await res.body?.cancel().catch(() => {}); throw new ErroHttp('Foto indisponível', 404); }
        const r = await reduzirFoto(k, await lerLimitado(res, 4 * 1024 * 1024), tipo);
        return { ...r, at: Date.now() };
      }, sinal);
    }
    reply.header('content-type', f.tipo);
    reply.header('cache-control', 'private, max-age=86400'); // o app guarda no aparelho
    return reply.send(f.buf);
  });

  // ---- Perfil e documentos do portal (nada é guardado em disco; só cache curto na sessão) ----
  const DOCS_PDF: Record<string, { bean: string; nome: string }> = {
    vinculo: { bean: 'declaracaoVinculo.emitirDeclaracao', nome: 'declaracao-de-vinculo.pdf' },
    frequencia: { bean: 'atestadoFrequencia.emitirAtestadoFrequencia', nome: 'atestado-de-frequencia.pdf' },
  };
  const MAX_DOC = 5 * 1024 * 1024;

  /** "Meus Dados Pessoais" (CPF, RG e semelhantes saem mascarados). */
  app.get('/perfil', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'perfil', 6, MIN);
    const c = s.misc.get('perfil');
    if (c && Date.now() - c.at < CACHE_DET) return c.dados;
    return serial(s, async () => {
      const dados = parseDadosPessoais(await s.client.dadosPessoaisHtml(await s.client.portalDiscente()));
      if (!dados.secoes.length) throw new ErroHttp('Dados pessoais indisponíveis no SIGAA', 404);
      s.misc.set('perfil', { dados, at: Date.now() });
      return dados;
    });
  });

  /**
   * Documentos do menu do portal. `vinculo` e `frequencia` já saem em PDF no SIGAA e são repassados;
   * `comprovante` (matrícula) é uma página HTML: devolvemos {html} limpo para o app imprimir em PDF no aparelho.
   * O histórico escolar o IFC não libera para alunos ("Usuário não autorizado") e por isso não é oferecido.
   */
  app.get<{ Querystring: { tipo?: string } }>('/documento', async (req, reply) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'doc', 6, MIN);
    const tipo = req.query.tipo ?? '';
    if (tipo !== 'comprovante' && !Object.hasOwn(DOCS_PDF, tipo)) throw new ErroHttp('Documento inválido', 400);
    const sinal = sinalDoCliente(reply);
    const r = await serial(s, () => vagasDownload.com(s.usuario, async (): Promise<{ html: string } | { pdf: Buffer; nome: string }> => {
      const portal = await s.client.portalDiscente();
      if (tipo === 'comprovante') {
        const res = await s.client.acaoMenu(portal, 'matriculaGraduacao.verComprovanteSolicitacoes');
        const html = decodificar(await lerLimitado(res, MAX_DOC));
        if (!/Comprovante de Solicita/i.test(html)) throw new ErroHttp(mensagemErro(html) ?? 'Comprovante indisponível no SIGAA', 404);
        return { html: sanitizarRelatorio(html) };
      }
      const doc = DOCS_PDF[tipo];
      const res = await s.client.acaoMenu(portal, doc.bean);
      const corpo = await lerLimitado(res, MAX_DOC);
      if (!/application\/pdf/i.test(res.headers.get('content-type') ?? '') || corpo.subarray(0, 5).toString('latin1') !== '%PDF-') {
        throw new ErroHttp(mensagemErro(decodificar(corpo)) ?? 'Documento indisponível no SIGAA', 403);
      }
      return { pdf: corpo, nome: doc.nome };
    }, AbortSignal.any([sinal, s.client.sinalFim])), sinal);
    if ('html' in r) return r;
    reply.header('content-type', 'application/pdf');
    reply.header('content-disposition', `attachment; filename="${r.nome}"`);
    return reply.send(r.pdf);
  });

  // Baixa um material da turma com a sessão do usuário e repassa ao app (o SIGAA exige o login).
  app.get<{ Querystring: { id?: string; turma?: string } }>('/arquivo', async (req, reply) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'arq', 20, MIN);
    const id = req.query.id ?? '';
    if (typeof id !== 'string' || !/^[A-Za-z0-9]{8,64}$/.test(id)) throw new ErroHttp('Arquivo inválido', 400);
    const sinal = sinalDoCliente(reply);
    const r = await serial(s, async () => {
      const turmaId = req.query.turma;
      const ref = typeof turmaId === 'string' && /^[a-z0-9-]{1,80}$/.test(turmaId) ? await acharTurma(s, turmaId) : undefined;
      if (!ref) throw new ErroHttp('Turma inválida', 400); // só turmas do próprio aluno (de qualquer semestre)
      // A vaga (1 por usuário) fica ocupada até o arquivo terminar de chegar ao app, ou até ele desistir.
      // esperando a vaga: desiste se o app desistir ou se a sessão acabar (logout)
      const sair = await vagasDownload.entrar(s.usuario, AbortSignal.any([sinal, s.client.sinalFim]));
      try {
        const ava = await ref.abrir();
        const res = await s.client.baixarArquivo(ava, id);
        const tipo = res.headers.get('content-type') ?? 'application/octet-stream';
        if (/text\/html|xhtml/i.test(tipo)) { await res.body?.cancel().catch(() => {}); throw new ErroHttp('Arquivo indisponível no SIGAA', 404); }
        // O fetch já descompacta: com content-encoding, o content-length é o do arquivo compactado e cortaria o download.
        const tamanho = res.headers.get('content-encoding') ? NaN : Number(res.headers.get('content-length') ?? NaN);
        if (tamanho > MAX_ARQUIVO) { await res.body?.cancel().catch(() => {}); throw new SigaaError('Arquivo grande demais', 502); }
        if (!res.body) throw new ErroHttp('Arquivo indisponível no SIGAA', 404);
        return { tipo, disp: res.headers.get('content-disposition'), tamanho, corpo: res.body, sair };
      } catch (e) { sair(); throw e; }
    }, sinal);

    // Repassa o arquivo enquanto chega do SIGAA, contando os bytes: passou de MAX_ARQUIVO, corta.
    let total = 0;
    const limitador = new Transform({
      transform(c: Buffer, _enc, feito) {
        total += c.length;
        if (total > MAX_ARQUIVO) feito(new SigaaError('Arquivo grande demais', 502)); else feito(null, c);
      },
    });
    const corpo = pipeline(Readable.fromWeb(r.corpo as unknown as WebReadableStream<Uint8Array>), limitador, (erro) => {
      r.sair();
      if (erro && !sinal.aborted) app.log.warn({ msg: 'download interrompido', erro: erro.message });
    });
    reply.raw.once('close', r.sair); // o app desistiu no meio: devolve a vaga na hora
    reply.header('content-type', r.tipo);
    if (Number.isFinite(r.tamanho)) reply.header('content-length', String(r.tamanho));
    // sempre como anexo: nunca é renderizado como página
    reply.header('content-disposition', r.disp ? r.disp.replace(/^\s*inline/i, 'attachment') : 'attachment');
    return reply.send(corpo);
  });

  app.post('/logout', async (req) => {
    sessoes.remover(tokenDe(req.headers.authorization)); // cancela também o que a sessão ainda estava fazendo
    return { ok: true };
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ erro: 'Não encontrado' }));
  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const status = err instanceof SigaaError || err instanceof ErroHttp ? err.status : err.statusCode ?? 500;
    // O SIGAA encerrou a sessão dele: a nossa não serve mais para nada, então sai da memória já.
    if (err instanceof SigaaError && status === 401 && req.url !== '/login') sessoes.remover(tokenDe(req.headers.authorization));
    if (status >= 500) app.log.error({ msg: err.message });
    const conhecido = err instanceof SigaaError || err instanceof ErroHttp || status < 500;
    reply.code(status).send({ erro: conhecido ? err.message : 'Erro interno' });
  });

  const limpeza = setInterval(() => { sessoes.varrer(); limites.varrer(); }, MIN);
  limpeza.unref();
  app.addHook('onClose', async () => { clearInterval(limpeza); if (vigia) vigia.parar(); });
  return app;
}
