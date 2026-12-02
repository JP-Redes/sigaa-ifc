import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { SigaaClient, SigaaError, lerLimitado } from './sigaa.js';
import { ErroHttp, Sessoes, Tentativas, hmac, usuarioPermitido, validarCredenciais } from './seguranca.js';
import { parseAndamento, parseConteudoTurma, parseFrequencia, parseNotas, parseNotasTurma, parseNovidades, parsePortal, parseProfessores } from './parse.js';
import { Dados, DetalheTurma } from './types.js';

type Sessao = {
  client: SigaaClient; fila: Promise<unknown>;
  cache?: { dados: Dados; at: number };
  det?: { dados: DetalheTurma[]; at: number };
  emVoo: { me?: Promise<Dados>; det?: Promise<DetalheTurma[]> };
  uso: Map<string, { n: number; ate: number }>;
};

const MIN = 60_000;
const CACHE = 2 * MIN;
const CACHE_DET = 10 * MIN;
const MAX_ARQUIVO = 30 * 1024 * 1024;
const num = (v: string | undefined, padrao: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : padrao; };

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
    reply.header('cache-control', 'no-store');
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
    const token = sessoes.criar(hmac(cred.usuario.toLowerCase()), { client, fila: Promise.resolve(), emVoo: {}, uso: new Map() });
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
