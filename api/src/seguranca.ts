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
  constructor(private o: { max: number; porUsuario: number; ociosoMs: number; absolutoMs: number }) {}


  criar(usuario: string, valor: T): string {
    this.varrer();
    const doUsuario = [...this.m.entries()].filter(([, e]) => e.usuario === usuario).sort((a, b) => a[1].criado - b[1].criado);
    while (doUsuario.length >= this.o.porUsuario) this.m.delete(doUsuario.shift()![0]); // a mais antiga sai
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
    if (e.ate < agora || e.criado + this.o.absolutoMs < agora) { this.m.delete(token); return undefined; }
    e.ate = agora + this.o.ociosoMs;
    return e.valor;
  }
  remover(token: string | undefined) { if (token) this.m.delete(token); }
  varrer() {
    const n = Date.now();
    for (const [k, e] of this.m) if (e.ate < n || e.criado + this.o.absolutoMs < n) this.m.delete(k);
  }
}
