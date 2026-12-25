// Cliente do SIGAA: login com cookies e leitura do portal do discente.
import * as cheerio from 'cheerio';
import { turmasDoPortal } from './parse.js';
import { BASE, decodificar, limpa, urlDoSigaa } from './util.js';
const UA = 'Mozilla/5.0 (compatible; sigaa-ifc-app/0.1)';

export class SigaaError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

if (process.env.NODE_ENV === 'production' && !BASE.startsWith('https://')) throw new Error('SIGAA_BASE precisa ser https em produção');

const MAX_HTML = 5 * 1024 * 1024;
const TURMAS_ANTERIORES = '/sigaa/portais/discente/turmas.jsf';
/** Cada ida ao SIGAA desiste depois disto. */
const TEMPO_REQ = 20_000;
/** Download de material: o arquivo é repassado ao app enquanto chega, então o celular lento também precisa caber aqui. */
export const TEMPO_DOWNLOAD = 5 * 60_000;
/** O login inteiro (tela de login + envio da senha + redirecionamentos) desiste depois disto: segura a vaga de login por menos tempo. */
export const PRAZO_LOGIN = 12_000;

/** Tempo esgotado e cancelamento viram erros conhecidos (com mensagem para o app), não "Erro interno". */
function traduzirAborto(e: unknown): unknown {
  const nome = (e as Error)?.name;
  if (nome === 'TimeoutError') return new SigaaError('O SIGAA demorou demais para responder. Tente de novo.', 504);
  if (nome === 'AbortError') return new SigaaError('Requisição cancelada', 499);
  return e;
}

/** Lê o corpo com limite de tamanho: uma resposta gigante (ou maliciosa) não esgota a memória. */
export async function lerLimitado(res: Response, max: number): Promise<Buffer> {
  if (Number(res.headers.get('content-length') ?? 0) > max) { await res.body?.cancel().catch(() => {}); throw new SigaaError('Resposta grande demais', 502); }
  if (!res.body) return Buffer.alloc(0);
  const partes: Buffer[] = [];
  let total = 0;
  try {
    for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
      total += c.length;
      if (total > max) throw new SigaaError('Resposta grande demais', 502);
      partes.push(Buffer.from(c));
    }
  } catch (e) { throw traduzirAborto(e); }
  return Buffer.concat(partes);
}
export const texto = async (res: Response) => decodificar(await lerLimitado(res, MAX_HTML));

export const MSG_FORA = 'O SIGAA está fora do ar ou em manutenção. Tente de novo mais tarde.';
const foraDoAr = () => new SigaaError(MSG_FORA, 503);
/** Ligado pela API ao vigia do SIGAA (status.ts): com o SIGAA fora, nenhuma ida a ele é tentada. */
let sigaaFora = () => false;
export const definirSigaaFora = (fn: () => boolean) => { sigaaFora = fn; };
/** Página do SIGAA. Resposta de erro (queda, manutenção) não pode seguir para os leitores: viraria uma página "vazia". */
async function pagina(res: Response): Promise<string> {
  if (!res.ok) { await res.body?.cancel().catch(() => {}); throw foraDoAr(); }
  return texto(res);
}
/** O menu do aluno só aparece com o login feito. */
const MENU_ALUNO = /Menu Discente|form_menu_discente/i;

export class SigaaClient {
  private jar = new Map<string, string>();
  /** Abortado quando a sessão acaba (logout, expulsa por outro login, expirada): tudo o que ela estava fazendo para. */
  private fim = new AbortController();
  /**
   * Sinal da operação em andamento (o app desconectou, prazo do login). As operações de uma sessão rodam uma de
   * cada vez (fila da sessão), então um campo só basta; use `comSinal`.
   */
  private sinalDaVez?: AbortSignal;
  /** Login já confirmado: só então a página de sessão expirada significa isso (antes, contaria como senha errada). */
  private logado = false;

  encerrar() { this.fim.abort(); }
  get encerrado() { return this.fim.signal.aborted; }
  /** Aborta quando a sessão acaba. */
  get sinalFim() { return this.fim.signal; }

  /** Roda `fn` cancelando as idas ao SIGAA se `sinal` abortar. */
  async comSinal<T>(sinal: AbortSignal | undefined, fn: () => Promise<T>): Promise<T> {
    const antes = this.sinalDaVez;
    this.sinalDaVez = sinal;
    try { return await fn(); } finally { this.sinalDaVez = antes; }
  }

  private guarda(res: Response) {
    for (const c of res.headers.getSetCookie()) {
      const [par] = c.split(';');
      const i = par.indexOf('=');
      if (i > 0) this.jar.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
    }
  }

  private async req(path: string, init: RequestInit = {}, depth = 0, tempoMs = TEMPO_REQ): Promise<Response> {
    const pedida = path.startsWith('http') ? path : BASE + path;
    const url = urlDoSigaa(pedida);
    // Só fala com o host configurado: nunca envia cookies/credenciais para outro lugar.
    if (!url) throw new SigaaError(`Redirecionamento para host inesperado (${new URL(pedida).origin})`);
    if (this.logado && new URL(url).pathname.endsWith('/expirada.jsp')) throw new SigaaError('Sessão expirada', 401);
    if (sigaaFora()) throw foraDoAr();
    const cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const sinais = [AbortSignal.timeout(tempoMs), this.fim.signal, ...(this.sinalDaVez ? [this.sinalDaVez] : [])];
    let res: Response;
    try {
      res = await fetch(url, {
        ...init, redirect: 'manual', signal: AbortSignal.any(sinais),
        headers: { 'user-agent': UA, ...(cookie ? { cookie } : {}), ...(init.headers as Record<string, string>) },
      });
    } catch (e) { throw traduzirAborto(e); }
    this.guarda(res);
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc && depth < 6) {
      await res.body?.cancel().catch(() => {}); // o corpo do redirecionamento não interessa: libera a conexão
      return this.req(new URL(loc, url).toString(), {}, depth + 1, tempoMs);
    }
    return res;
  }

  /**
   * Login no SIGAA com prazo total de PRAZO_LOGIN (todas as idas somadas) e cancelado se `sinal` abortar
   * (o app desistiu). Assim cada tentativa segura a vaga de login por pouco tempo.
   */
  async login(usuario: string, senha: string, sinal?: AbortSignal) {
    const prazo = AbortSignal.any([AbortSignal.timeout(PRAZO_LOGIN), ...(sinal ? [sinal] : [])]);
    await this.comSinal(prazo, async () => {
      const tela = await this.req('/sigaa/verTelaLogin.do');
      await tela.body?.cancel().catch(() => {});
      const body = new URLSearchParams({ 'user.login': usuario, 'user.senha': senha, entrar: 'Entrar' });
      const res = await this.req('/sigaa/logar.do?dispatch=logOn', {
        method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' },
      });
      const html = await texto(res);
      // no portal já aberto, "senha" e "inválido" podem ser só texto de um aviso ou de uma tarefa
      if (!MENU_ALUNO.test(html) && /inv[aá]lid/i.test(html) && /senha/i.test(html)) throw new SigaaError('Usuário ou senha inválidos', 401);
      if (!/sair|portais/i.test(html)) throw new SigaaError('Não foi possível confirmar o login no SIGAA');
      this.logado = true;
    });
  }

  async portalDiscente(): Promise<string> {
    const res = await this.req('/sigaa/portais/discente/discente.jsf');
    const html = await texto(res);
    if (/verTelaLogin|Entrar no Sistema/i.test(html) && !/Menu Discente/i.test(html)) {
      throw new SigaaError('Sessão expirada', 401);
    }
    if (!res.ok || !MENU_ALUNO.test(html)) throw foraDoAr();
    return html;
  }
  /**
   * Itens do menu do portal (Ensino, Relatórios…) são POSTs no formulário do menu com jscook_action apontando
   * para um bean JSF, ex.: #{relatorioNotasAluno.gerarRelatorio} (observado no portal real).
   */
  async acaoMenu(portalHtml: string, bean: string): Promise<Response> {
    const re = new RegExp(`menu_form_menu_discente_[A-Za-z0-9_]+_menu:A\\]#\\{\\s*${bean.replace('.', '\\.')}\\s*\\}`);
    const acao = portalHtml.match(re)?.[0];
    if (!acao) throw new SigaaError('Item não encontrado no menu do SIGAA', 404);
    const $ = cheerio.load(portalHtml);
    const form = $('input[name="menu:form_menu_discente"]').first().closest('form');
    if (!form.length) throw new SigaaError('Formulário do menu não encontrado');
    const body = new URLSearchParams();
    form.find('input[type="hidden"]').each((_, e) => { body.set($(e).attr('name') ?? '', $(e).attr('value') ?? ''); });
    body.set('jscook_action', acao);
    const alvo = new URL(form.attr('action') ?? '/sigaa/portais/discente/discente.jsf', BASE + '/sigaa/portais/discente/discente.jsf');
    return this.req(alvo.toString(), { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  }

  async notasHtml(portalHtml: string): Promise<string> {
    return pagina(await this.acaoMenu(portalHtml, 'relatorioNotasAluno.gerarRelatorio'));
  }

  /** "Meus Dados Pessoais" é um link jsfcljs do portal. */
  async dadosPessoaisHtml(portalHtml: string): Promise<string> {
    const $ = cheerio.load(portalHtml);
    const a = $('a').filter((_, e) => limpa($(e).text()) === 'Meus Dados Pessoais').first();
    const onclick = a.attr('onclick');
    if (!onclick) throw new SigaaError('Link de dados pessoais não encontrado', 404);
    return this.submeterJsf(portalHtml, onclick, '/sigaa/portais/discente/discente.jsf');
  }

  /**
   * Os links do SIGAA são "jsfcljs(form, {campo: valor}, '')": o navegador envia o formulário com
   * os campos escondidos mais esse par. Reproduzimos exatamente isso.
   */
  private async submeterJsf(html: string, onclick: string, base: string): Promise<string> {
    return pagina(await this.submeterJsfRaw(html, onclick, base));
  }

  private async submeterJsfRaw(html: string, onclick: string, base: string, tempoMs = TEMPO_REQ): Promise<Response> {
    const m = onclick.match(/jsfcljs\(document\.getElementById\('([^']+)'\),\{([^}]*)\}/);
    if (!m) throw new SigaaError('Link do SIGAA em formato inesperado');
    const $ = cheerio.load(html);
    const form = $(`form[id="${m[1]}"]`).first();
    if (!form.length) throw new SigaaError('Formulário do link não encontrado');
    const body = new URLSearchParams();
    form.find('input[type="hidden"]').each((_, e) => { body.set($(e).attr('name') ?? '', $(e).attr('value') ?? ''); });
    for (const [, k, v] of m[2].matchAll(/'([^']+)':'([^']*)'/g)) body.set(k, v);
    const alvo = new URL(form.attr('action') ?? base, BASE + base);
    return this.req(alvo.toString(), { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' } }, 0, tempoMs);
  }

  /**
   * Abre a turma virtual a partir do portal (clicando no nome da turma). Devolve a página inicial da turma.
   * Acha o link pelo mesmo id do parsePortal: duas turmas com o mesmo nome abrem cada uma a sua.
   */
  async abrirTurma(portalHtml: string, turmaId: string): Promise<string> {
    const $ = cheerio.load(portalHtml);
    const onclick = turmasDoPortal($).find((t) => t.id === turmaId)?.link.attr('onclick');
    if (!onclick) throw new SigaaError(`Turma não encontrada no portal: ${turmaId}`);
    return this.submeterJsf(portalHtml, onclick, '/sigaa/portais/discente/discente.jsf');
  }

  /** "Ver turmas anteriores": todas as turmas do aluno, agrupadas por semestre (link simples do portal). */
  async turmasAnterioresHtml(): Promise<string> {
    const html = await pagina(await this.req(TURMAS_ANTERIORES));
    if (/verTelaLogin|Entrar no Sistema/i.test(html) && !/listagem/i.test(html)) throw new SigaaError('Sessão expirada', 401);
    return html;
  }

  /** Abre a turma virtual pelo link "Acessar Turma Virtual" da página de turmas anteriores. */
  async abrirTurmaAnterior(paginaHtml: string, onclick: string): Promise<string> {
    return this.submeterJsf(paginaHtml, onclick, TURMAS_ANTERIORES);
  }

  /** Clica no material da turma (link jsfcljs com o id do arquivo) e devolve a resposta com o arquivo. */
  async baixarArquivo(avaHtml: string, id: string): Promise<Response> {
    const $ = cheerio.load(avaHtml);
    const a = $('a').filter((_, e) => ($(e).attr('onclick') ?? '').includes(`'id':'${id}'`)).first();
    const onclick = a.attr('onclick');
    if (!onclick) throw new SigaaError('Arquivo não encontrado na turma', 404);
    const res = await this.submeterJsfRaw(avaHtml, onclick, '/sigaa/ava/index.jsf', TEMPO_DOWNLOAD);
    if (!res.ok) { await res.body?.cancel().catch(() => {}); throw new SigaaError('Arquivo indisponível no SIGAA', 404); }
    return res;
  }

  /** Clica num item do menu da turma virtual ("Frequência", "Ver Notas", ...). */
  async menuTurma(avaHtml: string, rotulo: string): Promise<string> {
    const $ = cheerio.load(avaHtml);
    const a = $('a').filter((_, e) => limpa($(e).text()) === rotulo).first();
    const onclick = a.attr('onclick');
    if (!onclick) throw new SigaaError(`Item de menu não encontrado: ${rotulo}`);
    return this.submeterJsf(avaHtml, onclick, '/sigaa/ava/index.jsf');
  }

  /** Foto de perfil (/shared/verFoto). Quem chama valida id e key; o SIGAA exige a sessão. */
  async foto(id: string, key: string): Promise<Response> {
    return this.req(`/shared/verFoto?idFoto=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}`);
  }
}
