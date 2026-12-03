import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { SigaaClient, SigaaError, lerLimitado } from './sigaa.js';
import { ErroHttp, Sessoes, Tentativas, hmac, usuarioPermitido, validarCredenciais } from './seguranca.js';
import { parseDatasAvaliacoes, parseNoticias, parseParticipantes, parsePlanoEnsino, parseTarefasTurma } from './parse-turma.js';
import { parseDadosPessoais, parsePrograma, sanitizarRelatorio } from './parse-docs.js';
import { chaveFoto, fotoEmCache, reduzirFoto } from './foto.js';
import { parseAndamento, parseConteudoTurma, parseFrequencia, parseNotas, parseNotasTurma, parseNovidades, parsePortal, parseProfessores } from './parse.js';
import { Dados, DetalheTurma, SecaoTurma, TurmaExtras } from './types.js';

type Sessao = {
  client: SigaaClient; fila: Promise<unknown>;
  cache?: { dados: Dados; at: number };
  det?: { dados: DetalheTurma[]; at: number };
  extras: Map<string, { dados: TurmaExtras; at: number }>;
  misc: Map<string, { dados: unknown; at: number }>;
  emVoo: { me?: Promise<Dados>; det?: Promise<DetalheTurma[]> };
  uso: Map<string, { n: number; ate: number }>;
};

const MIN = 60_000;
const CACHE = 2 * MIN;
const CACHE_DET = 10 * MIN;
const MAX_ARQUIVO = 30 * 1024 * 1024;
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

export async function criarApp() {
  const sessoes = new Sessoes<Sessao>({
    max: num(process.env.MAX_SESSOES, 300), porUsuario: 3, ociosoMs: 30 * MIN, absolutoMs: 8 * 60 * MIN,
  });
  // Falhas de senha: por usuário (evita adivinhar a senha de alguém) e por IP (evita varrer vários usuários).
  const falhasUsuario = new Tentativas(5, 15 * MIN);
  const falhasIp = new Tentativas(20, 15 * MIN);
  let loginsAtivos = 0;
  let downloadsAtivos = 0;

  // Só confia no cabeçalho X-Forwarded-For vindo do nginx (rede Docker privada), nunca de qualquer cliente.
  const trust = (process.env.TRUST_PROXY ?? '127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16').split(',').map((x) => x.trim()).filter(Boolean);
  const app = Fastify({
    trustProxy: trust,
    bodyLimit: 2048,
    logger: {
      level: 'info',
      redact: ['req.headers.authorization', 'req.headers.cookie'],
      // log mínimo: sem query string, sem corpo, sem cabeçalhos
      serializers: { req: (r) => ({ method: r.method, url: r.url.split('?')[0], ip: r.ip }) },
    },
  });

  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });

  app.addHook('onSend', async (_req, reply) => {
    if (!reply.getHeader('cache-control')) reply.header('cache-control', 'no-store');
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('content-security-policy', "default-src 'none'; frame-ancestors 'none'; sandbox");
    reply.header('cross-origin-resource-policy', 'same-origin');
  });

  const limite = (s: Sessao, nome: string, max: number, janelaMs: number) => {
    const agora = Date.now();
    const e = s.uso.get(nome);
    if (!e || e.ate < agora) { s.uso.set(nome, { n: 1, ate: agora + janelaMs }); return; }
    if (++e.n > max) throw new ErroHttp('Muitas requisições. Aguarde um instante.', 429);
  };

  // O SIGAA guarda a "turma aberta" na sessão: as chamadas de uma mesma sessão rodam uma de cada vez.
  const serial = <T>(s: Sessao, fn: () => Promise<T>): Promise<T> => {
    const p = s.fila.then(fn, fn);
    s.fila = p.catch(() => undefined);
    return p;
  };

  const tokenDe = (auth?: string) => (auth && auth.startsWith('Bearer ') ? auth.slice(7) : undefined);
  function sessao(auth?: string): Sessao {
    const s = sessoes.obter(tokenDe(auth));
    if (!s) throw new ErroHttp('Sessão inválida', 401);
    return s;
  }

  app.get('/health', { config: { rateLimit: false } }, async () => ({ ok: true }));

  app.post('/login', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const cred = validarCredenciais(req.body);
    if (!cred) return reply.code(400).send({ erro: 'Usuário ou senha em formato inválido' });
    if (!usuarioPermitido(cred.usuario, process.env.ALLOWED_USERS)) return reply.code(403).send({ erro: 'Acesso restrito a usuários autorizados' });

    const chaveU = `u:${hmac(cred.usuario.toLowerCase())}`;
    const chaveI = `ip:${req.ip}`;
    const espera = Math.max(falhasUsuario.restante(chaveU), falhasIp.restante(chaveI));
    if (espera > 0) {
      reply.header('retry-after', String(Math.ceil(espera / 1000)));
      return reply.code(429).send({ erro: 'Muitas tentativas. Tente novamente em alguns minutos.' });
    }
    if (loginsAtivos >= 5) return reply.code(503).send({ erro: 'Servidor ocupado. Tente novamente.' });

    const client = new SigaaClient();
    loginsAtivos++;
    try {
      await client.login(cred.usuario, cred.senha); // a senha não é guardada em lugar nenhum
    } catch (e) {
      if (e instanceof SigaaError && e.status === 401) { falhasUsuario.falha(chaveU); falhasIp.falha(chaveI); }
      throw e;
    } finally { loginsAtivos--; }
    falhasUsuario.zerar(chaveU);
    const token = sessoes.criar(hmac(cred.usuario.toLowerCase()), { client, fila: Promise.resolve(), emVoo: {}, extras: new Map(), misc: new Map(), uso: new Map() });
    return { token };
  });

  async function montarDados(s: Sessao): Promise<Dados> {
    const portal = await s.client.portalDiscente();
    let historico: ReturnType<typeof parseNotas> = [];
    try { historico = parseNotas(await s.client.notasHtml(portal)); }
    catch (e) { app.log.warn({ msg: 'notas indisponíveis', erro: (e as Error).message }); }
    return parsePortal(portal, historico);
  }

  app.get('/me', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'me', 30, MIN);
    if (s.cache && Date.now() - s.cache.at < CACHE) return s.cache.dados;
    // requisições simultâneas compartilham a mesma busca, em vez de enfileirar várias
    s.emVoo.me ??= serial(s, () => montarDados(s)).then((d) => { s.cache = { dados: d, at: Date.now() }; return d; }).finally(() => { s.emVoo.me = undefined; });
    return s.emVoo.me;
  });

  /** Frequência, AV1..AV3, andamento, postagens e professores: exigem abrir cada turma virtual. */
  app.get('/detalhes', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'det', 6, MIN);
    if (s.det && Date.now() - s.det.at < CACHE_DET) return s.det.dados;
    s.emVoo.det ??= serial(s, async () => {
      const base = s.cache?.dados ?? (await montarDados(s));
      const out: DetalheTurma[] = [];
      for (const t of base.turmas) {
        try {
          // Professores primeiro, direto da página inicial da turma; depois reabre a turma para o resto.
          let professores: string[] | undefined;
          try {
            const ava0 = await s.client.abrirTurma(await s.client.portalDiscente(), t.nome);
            professores = parseProfessores(await s.client.menuTurma(ava0, 'Participantes'));
          } catch (e) { app.log.warn({ msg: 'participantes indisponíveis', turma: t.id, erro: (e as Error).message }); }
          const portal = await s.client.portalDiscente();
          const ava = await s.client.abrirTurma(portal, t.nome);
          const freqHtml = await s.client.menuTurma(ava, 'Frequência');
          const notasHtml = await s.client.menuTurma(freqHtml, 'Ver Notas');
          out.push({
            turmaId: t.id,
            professores: professores?.length ? professores : undefined,
            andamento: parseAndamento(ava) ?? undefined,
            topicos: parseConteudoTurma(ava),
            novidades: parseNovidades(ava),
            frequencia: parseFrequencia(freqHtml) ?? undefined,
            avaliacoes: parseNotasTurma(notasHtml) ?? undefined,
          });
        } catch (e) {
          app.log.warn({ msg: 'detalhe da turma indisponível', turma: t.id, erro: (e as Error).message });
          out.push({ turmaId: t.id });
        }
      }
      return out;
    }).then((d) => { s.det = { dados: d, at: Date.now() }; return d; }).finally(() => { s.emVoo.det = undefined; });
    return s.emVoo.det;
  });


  const SECOES: Record<SecaoTurma, string> = {
    participantes: 'Participantes', plano: 'Plano de Ensino', avaliacoes: 'Avaliações', noticias: 'Notícias', tarefas: 'Tarefas', programa: 'Visualizar Programa',
  };
  const CACHE_EXTRAS = 10 * MIN;

  /**
   * Conteúdo de uma turma que o app só precisa quando o aluno abre a tela: participantes (com fotos),
   * plano de ensino, datas de avaliação, notícias e tarefas. `secoes` limita o que é buscado (cada seção
   * é uma ida ao SIGAA) e o resultado fica 10 min em cache por sessão.
   */
  app.get<{ Querystring: { id?: string; secoes?: string } }>('/turma', async (req) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'turma', 20, MIN);
    const id = req.query.id ?? '';
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(id)) throw new ErroHttp('Turma inválida', 400);
    const pedidas = [...new Set(String(req.query.secoes ?? 'participantes,plano').split(',').map((x) => x.trim()).filter(Boolean))];
    if (!pedidas.length || pedidas.length > 6 || !pedidas.every((x): x is SecaoTurma => x in SECOES)) throw new ErroHttp('Seções inválidas', 400);
    const secoes = pedidas as SecaoTurma[];

    return serial(s, async () => {
      const base = s.cache?.dados ?? (await montarDados(s));
      const turma = base.turmas.find((t) => t.id === id);
      if (!turma) throw new ErroHttp('Turma inválida', 400); // só turmas do próprio aluno
      const guardado = s.extras.get(id);
      const vivo = guardado && Date.now() - guardado.at < CACHE_EXTRAS ? guardado.dados : {};
      const faltam = secoes.filter((k) => vivo[k] === undefined);
      if (!faltam.length) return pick(vivo, secoes);

      const novo: TurmaExtras = { ...vivo };
      let ava = await s.client.abrirTurma(await s.client.portalDiscente(), turma.nome);
      for (const k of faltam) {
        let html: string;
        try { html = await s.client.menuTurma(ava, SECOES[k]); } catch {
          // o SIGAA às vezes perde a "turma aberta": reabre uma vez e tenta de novo
          ava = await s.client.abrirTurma(await s.client.portalDiscente(), turma.nome);
          html = await s.client.menuTurma(ava, SECOES[k]);
        }
        if (k === 'participantes') novo.participantes = parseParticipantes(html);
        else if (k === 'plano') novo.plano = parsePlanoEnsino(html);
        else if (k === 'avaliacoes') novo.avaliacoes = parseDatasAvaliacoes(html);
        else if (k === 'noticias') novo.noticias = parseNoticias(html);
        else if (k === 'programa') novo.programa = parsePrograma(html);
        else novo.tarefas = parseTarefasTurma(html);
      }
      s.extras.set(id, { dados: novo, at: Date.now() });
      if (s.extras.size > 30) s.extras.delete(s.extras.keys().next().value as string);
      return pick(novo, secoes);
    });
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
      f = await serial(s, async () => {
        const res = await s.client.foto(id, key);
        const tipo = res.headers.get('content-type') ?? '';
        if (!res.ok || !/^image\//i.test(tipo)) { await res.body?.cancel().catch(() => {}); throw new ErroHttp('Foto indisponível', 404); }
        const r = await reduzirFoto(k, await lerLimitado(res, 4 * 1024 * 1024), tipo);
        return { ...r, at: Date.now() };
      });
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
    if (downloadsAtivos >= 3) throw new ErroHttp('Servidor ocupado. Tente novamente.', 503);
    downloadsAtivos++;
    try {
      const r = await serial(s, async (): Promise<{ html: string } | { pdf: Buffer; nome: string }> => {
        const portal = await s.client.portalDiscente();
        if (tipo === 'comprovante') {
          const res = await s.client.acaoMenu(portal, 'matriculaGraduacao.verComprovanteSolicitacoes');
          const html = (await lerLimitado(res, MAX_DOC)).toString('latin1');
          if (!/Comprovante de Solicita/i.test(html)) throw new ErroHttp(mensagemErro(html) ?? 'Comprovante indisponível no SIGAA', 404);
          return { html: sanitizarRelatorio(html) };
        }
        const doc = DOCS_PDF[tipo];
        const res = await s.client.acaoMenu(portal, doc.bean);
        const corpo = await lerLimitado(res, MAX_DOC);
        if (!/application\/pdf/i.test(res.headers.get('content-type') ?? '') || corpo.subarray(0, 5).toString('latin1') !== '%PDF-') {
          throw new ErroHttp(mensagemErro(corpo.toString('latin1')) ?? 'Documento indisponível no SIGAA', 403);
        }
        return { pdf: corpo, nome: doc.nome };
      });
      if ('html' in r) return r;
      reply.header('content-type', 'application/pdf');
      reply.header('content-disposition', `attachment; filename="${r.nome}"`);
      return reply.send(r.pdf);
    } finally { downloadsAtivos--; }
  });

  // Baixa um material da turma com a sessão do usuário e repassa ao app (o SIGAA exige o login).
  app.get<{ Querystring: { id?: string; turma?: string } }>('/arquivo', async (req, reply) => {
    const s = sessao(req.headers.authorization);
    limite(s, 'arq', 20, MIN);
    const id = req.query.id ?? '';
    if (typeof id !== 'string' || !/^[A-Za-z0-9]{8,64}$/.test(id)) throw new ErroHttp('Arquivo inválido', 400);
    if (downloadsAtivos >= 3) throw new ErroHttp('Servidor ocupado. Tente novamente.', 503);
    downloadsAtivos++;
    try {
      const r = await serial(s, async () => {
        const base = s.cache?.dados ?? (await montarDados(s));
        const nome = base.turmas.find((t) => t.id === req.query.turma)?.nome; // só turmas do próprio aluno
        if (!nome) throw new ErroHttp('Turma inválida', 400);
        const ava = await s.client.abrirTurma(await s.client.portalDiscente(), nome);
        const res = await s.client.baixarArquivo(ava, id);
        const tipo = res.headers.get('content-type') ?? 'application/octet-stream';
        if (/text\/html|xhtml/i.test(tipo)) { await res.body?.cancel().catch(() => {}); throw new ErroHttp('Arquivo indisponível no SIGAA', 404); }
        return { tipo, disp: res.headers.get('content-disposition'), corpo: await lerLimitado(res, MAX_ARQUIVO) };
      });
      reply.header('content-type', r.tipo);
      // sempre como anexo: nunca é renderizado como página
      reply.header('content-disposition', r.disp ? r.disp.replace(/^\s*inline/i, 'attachment') : 'attachment');
      return reply.send(r.corpo);
    } finally { downloadsAtivos--; }
  });

  app.post('/logout', async (req) => {
    sessoes.remover(tokenDe(req.headers.authorization));
    return { ok: true };
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ erro: 'Não encontrado' }));
  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    const status = err instanceof SigaaError || err instanceof ErroHttp ? err.status : err.statusCode ?? 500;
    if (status >= 500) app.log.error({ msg: err.message });
    const conhecido = err instanceof SigaaError || err instanceof ErroHttp || status < 500;
    reply.code(status).send({ erro: conhecido ? err.message : 'Erro interno' });
  });

  const limpeza = setInterval(() => sessoes.varrer(), MIN);
  limpeza.unref();
  app.addHook('onClose', async () => clearInterval(limpeza));
  return app;
}
