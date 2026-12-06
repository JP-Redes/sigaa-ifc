// Proteções reutilizáveis: validação de credenciais, limites de tentativas e armazenamento de sessões.
import { createHmac, randomBytes } from 'node:crypto';

export class ErroHttp extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Chave aleatória por processo: usuários viram HMACs em memória, nunca texto puro. */
const CHAVE = randomBytes(32);
export const hmac = (texto: string) => createHmac('sha256', CHAVE).update(texto).digest('hex');

const USUARIO = /^[A-Za-z0-9._@-]{3,64}$/;
// eslint-disable-next-line no-control-regex
const CONTROLE = /[\u0000-\u001f\u007f]/;

/** Aceita só strings com formato plausível. Nada de objetos/arrays/números vindos do JSON. */
export function validarCredenciais(corpo: unknown): { usuario: string; senha: string } | null {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return null;
  const { usuario, senha } = corpo as Record<string, unknown>;
  if (typeof usuario !== 'string' || typeof senha !== 'string') return null;
  const u = usuario.trim();
  if (!USUARIO.test(u)) return null;
  if (senha.length < 1 || senha.length > 128 || CONTROLE.test(senha)) return null;
  return { usuario: u, senha };
}

/** Lista de usuários liberados (opcional). Vazia = qualquer aluno do SIGAA pode entrar. */
export function usuarioPermitido(usuario: string, lista: string | undefined): boolean {
  const permitidos = (lista ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  return permitidos.length === 0 || permitidos.includes(usuario.toLowerCase());
}

/** Contador de falhas com janela de tempo; protege contra tentativa-e-erro de senhas e limita memória. */
export class Tentativas {
  private m = new Map<string, { n: number; ate: number }>();
  constructor(private max: number, private janelaMs: number, private maxChaves = 10_000) {}

  restante(chave: string): number {
    const e = this.m.get(chave);
    if (!e || e.ate < Date.now()) return 0;
    return e.n >= this.max ? e.ate - Date.now() : 0;
  }
  falha(chave: string) {
    const agora = Date.now();
    const e = this.m.get(chave);
    if (!e || e.ate < agora) {
      this.m.delete(chave);
      if (this.m.size >= this.maxChaves) this.varrer();
      // Cheio: sai a chave mais antiga. Parar de contar desligaria o bloqueio para todo mundo.
      if (this.m.size >= this.maxChaves) this.m.delete(this.m.keys().next().value as string);
      this.m.set(chave, { n: 1, ate: agora + this.janelaMs });
    } else e.n++;
  }
  zerar(chave: string) { this.m.delete(chave); }
  private varrer() { const n = Date.now(); for (const [k, e] of this.m) if (e.ate < n) this.m.delete(k); }
}

type Entrada<T> = { valor: T; usuario: string; criado: number; ate: number };
/** Sessões em memória com limite total, limite por usuário, expiração por inatividade e vida máxima. */
export class Sessoes<T> {
  private m = new Map<string, Entrada<T>>();
  /** `aoRemover` é chamado sempre que uma sessão sai (logout, expulsa por outra, expirada): é onde o trabalho dela é cancelado. */
  constructor(private o: { max: number; porUsuario: number; ociosoMs: number; absolutoMs: number; aoRemover?: (valor: T) => void }) {}

  private tirar(token: string) {
    const e = this.m.get(token);
    if (!e) return;
    this.m.delete(token);
    try { this.o.aoRemover?.(e.valor); } catch { /* cancelar nunca pode impedir a remoção */ }
  }

  criar(usuario: string, valor: T): string {
    this.varrer();
    const doUsuario = [...this.m.entries()].filter(([, e]) => e.usuario === usuario).sort((a, b) => a[1].criado - b[1].criado);
    while (doUsuario.length >= this.o.porUsuario) this.tirar(doUsuario.shift()![0]); // a mais antiga sai
    if (this.m.size >= this.o.max) throw new ErroHttp('Servidor ocupado. Tente novamente em alguns minutos.', 503);
    const token = randomBytes(32).toString('hex');
    const agora = Date.now();
    this.m.set(token, { valor, usuario, criado: agora, ate: agora + this.o.ociosoMs });
    return token;
  }
  obter(token: string | undefined): T | undefined {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return undefined;
    const e = this.m.get(token);
    const agora = Date.now();
    if (!e) return undefined;
    if (e.ate < agora || e.criado + this.o.absolutoMs < agora) { this.tirar(token); return undefined; }
    e.ate = agora + this.o.ociosoMs;
    return e.valor;
  }
  remover(token: string | undefined) { if (token) this.tirar(token); }
  varrer() {
    const n = Date.now();
    for (const [k, e] of this.m) if (e.ate < n || e.criado + this.o.absolutoMs < n) this.tirar(k);
  }
}

/**
 * Limites de uso (requisições por janela) contados por USUÁRIO, não por sessão: entrar de novo não zera o limite.
 * Memória: só guarda janelas vivas; `varrer()` tira as vencidas.
 */
export class Limites {
  private m = new Map<string, Map<string, { n: number; ate: number }>>();
  usar(usuario: string, nome: string, max: number, janelaMs: number) {
    const agora = Date.now();
    let u = this.m.get(usuario);
    if (!u) { u = new Map(); this.m.set(usuario, u); }
    const e = u.get(nome);
    if (!e || e.ate < agora) { u.set(nome, { n: 1, ate: agora + janelaMs }); return; }
    if (++e.n > max) throw new ErroHttp('Muitas requisições. Aguarde um instante.', 429);
  }
  varrer() {
    const agora = Date.now();
    for (const [k, u] of this.m) {
      for (const [n, e] of u) if (e.ate < agora) u.delete(n);
      if (!u.size) this.m.delete(k);
    }
  }
}

type Espera = { chave: string; liberar: (sair: () => void) => void; falhar: (e: Error) => void; timer: NodeJS.Timeout; sinal?: AbortSignal; aoAbortar?: () => void };
/**
 * Vagas compartilhadas (logins no SIGAA, downloads) com divisão justa: cada chave (usuário ou IP) usa no máximo
 * `porChave` vagas ao mesmo tempo, e quem chega com tudo cheio espera numa fila curta (até `esperaMs`) em vez de
 * receber "ocupado" na hora. A fila atende por ordem de chegada, pulando quem já está no limite da própria chave,
 * então uma pessoa só não consegue segurar todas as vagas nem entupir a fila (`filaPorChave`).
 */
export class Vagas {
  private ativos = 0;
  private porChaveAtivos = new Map<string, number>();
  private porChaveNaFila = new Map<string, number>();
  private fila: Espera[] = [];
  constructor(private o: { max: number; porChave: number; filaMax: number; filaPorChave: number; esperaMs: number; mensagem: string }) {}

  get emUso() { return this.ativos; }
  get esperando() { return this.fila.length; }

  private soma(m: Map<string, number>, k: string, d: number) {
    const n = (m.get(k) ?? 0) + d;
    if (n > 0) m.set(k, n); else m.delete(k);
  }
  private cabe(chave: string) { return this.ativos < this.o.max && (this.porChaveAtivos.get(chave) ?? 0) < this.o.porChave; }
  private ocupar(chave: string): () => void {
    this.ativos++;
    this.soma(this.porChaveAtivos, chave, 1);
    let livre = false;
    return () => {
      if (livre) return;
      livre = true;
      this.ativos--;
      this.soma(this.porChaveAtivos, chave, -1);
      this.atender();
    };
  }
  private atender() {
    for (let i = 0; i < this.fila.length && this.ativos < this.o.max; i++) {
      const e = this.fila[i];
      if (!this.cabe(e.chave)) continue;
      this.fila.splice(i--, 1);
      this.sairDaFila(e);
      e.liberar(this.ocupar(e.chave));
    }
  }
  private sairDaFila(e: Espera) {
    clearTimeout(e.timer);
    if (e.aoAbortar) e.sinal?.removeEventListener('abort', e.aoAbortar);
    this.soma(this.porChaveNaFila, e.chave, -1);
  }
  private ocupado() { return new ErroHttp(this.o.mensagem, 503); }

  /** Pega uma vaga (esperando na fila se preciso). Devolve a função que a devolve; chame sempre, num finally. */
  entrar(chave: string, sinal?: AbortSignal): Promise<() => void> {
    if (sinal?.aborted) return Promise.reject(new ErroHttp('Requisição cancelada', 499));
    // Quem está na fila e cabe já foi atendido em atender(); então "cabe agora" nunca fura a fila de ninguém.
    if (this.cabe(chave)) return Promise.resolve(this.ocupar(chave));
    if (this.fila.length >= this.o.filaMax || (this.porChaveNaFila.get(chave) ?? 0) >= this.o.filaPorChave) return Promise.reject(this.ocupado());
    return new Promise((resolve, reject) => {
      const e: Espera = {
        chave, sinal, liberar: resolve, falhar: reject,
        timer: setTimeout(() => this.desistir(e, this.ocupado()), this.o.esperaMs),
      };
      if (sinal) { e.aoAbortar = () => this.desistir(e, new ErroHttp('Requisição cancelada', 499)); sinal.addEventListener('abort', e.aoAbortar, { once: true }); }
      this.soma(this.porChaveNaFila, chave, 1);
      this.fila.push(e);
    });
  }
  private desistir(e: Espera, erro: Error) {
    const i = this.fila.indexOf(e);
    if (i < 0) return;
    this.fila.splice(i, 1);
    this.sairDaFila(e);
    e.falhar(erro);
  }

  /** Roda `fn` com uma vaga e devolve a vaga ao terminar (com sucesso ou erro). */
  async com<T>(chave: string, fn: () => Promise<T>, sinal?: AbortSignal): Promise<T> {
    const sair = await this.entrar(chave, sinal);
    try { return await fn(); } finally { sair(); }
  }
}

/** Marca "já tem uma operação em andamento para esta chave" (ex.: um login por usuário de cada vez). */
export class EmAndamento {
  private s = new Set<string>();
  tentar(chave: string): (() => void) | undefined {
    if (this.s.has(chave)) return undefined;
    this.s.add(chave);
    return () => { this.s.delete(chave); };
  }
}
