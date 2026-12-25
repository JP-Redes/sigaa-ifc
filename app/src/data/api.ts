import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import { AvisoMural, Dados, DetalheTurma, Semestres, StatusSigaa, TurmaExtras } from './types';
import { mock, mockDetalhes, mockDetalhesAnteriores, mockExtras, mockSemestres, mockStatus } from './mock';

// Defina em .env: EXPO_PUBLIC_API_URL=https://api.exemplo.com  (sem ela, o app roda em modo demonstração)
const BRUTA: string | undefined = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
// Em produção a senha só trafega por HTTPS. HTTP puro só é aceito durante o desenvolvimento.
export const API_URL: string | undefined = BRUTA && (BRUTA.startsWith('https://') || (__DEV__ && BRUTA.startsWith('http://'))) ? BRUTA : undefined;
if (BRUTA && !API_URL) console.warn('EXPO_PUBLIC_API_URL ignorada: use https://');
const KEY = 'sigaa_token';
const GUARDA: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export class SessaoExpirada extends Error { constructor() { super('Sessão expirada. Entre novamente.'); } }
/** Erro já traduzido para o aluno: pode ser mostrado como está. */
export class ErroApi extends Error {}

const porStatus = (st: number): string => {
  if (st === 429) return 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.';
  if (st === 502 || st === 503 || st === 504) return 'O servidor do app está fora do ar ou reiniciando. Tente de novo em alguns minutos.';
  if (st === 403) return 'Acesso não permitido para este usuário.';
  if (st >= 500) return 'O SIGAA ou o servidor do app teve um problema. Tente de novo daqui a pouco.';
  return 'Não foi possível concluir a ação. Tente de novo.';
};

export const temApi = () => !!API_URL;

const txt = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
/**
 * O SIGAA está no ar? Há aviso de manutenção? (GET /status, público, sem token). null: o servidor do app não respondeu
 * ou é uma versão antiga da API, sem a rota. A resposta é conferida campo a campo: nada da rede vai cru para a tela.
 */
export async function carregarStatus(): Promise<StatusSigaa | null> {
  if (!API_URL) return mockStatus;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8_000);
  try {
    const res = await fetch(`${API_URL}/status`, { signal: ctl.signal });
    if (!res.ok) return null;
    const j = (await res.json()) as Record<string, unknown>;
    const sigaa = j.sigaa === 'fora' || j.sigaa === 'no-ar' ? j.sigaa : 'desconhecido';
    const avisos: AvisoMural[] = (Array.isArray(j.avisos) ? j.avisos : []).slice(0, 5).flatMap((a: Record<string, unknown>) => {
      const titulo = txt(a?.titulo, 80), texto = txt(a?.texto, 800);
      return titulo && texto ? [{ titulo, texto, previsao: txt(a.previsao, 80), inicio: txt(a.inicio, 40), fim: txt(a.fim, 40), ativo: a.ativo !== false, bloqueiaLogin: a.bloqueiaLogin === true }] : [];
    });
    return { sigaa, desde: txt(j.desde, 40), verificadoEm: txt(j.verificadoEm, 40), loginBloqueado: j.loginBloqueado === true, avisos };
  } catch { return null; } finally { clearTimeout(t); }
}
export const lerToken = () => SecureStore.getItemAsync(KEY);

let aoExpirar: (() => void) | undefined;
/** Avisa quando a sessão acaba, venha a recusa de que tela vier (turma, documento, download…). Devolve como parar de ouvir. */
export const ouvirExpiracao = (fn: () => void) => { aoExpirar = fn; return () => { if (aoExpirar === fn) aoExpirar = undefined; }; };
/** O servidor recusou `token` (401). Só derruba a sessão atual se for o token dela: a resposta pode ser de uma anterior. */
export async function expirar(token: string | null): Promise<SessaoExpirada> {
  if ((await lerToken()) === token) { await SecureStore.deleteItemAsync(KEY); aoExpirar?.(); }
  return new SessaoExpirada();
}

export async function chamar(path: string, init: RequestInit = {}, limiteMs = 30_000) {
  const token = await lerToken();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), limiteMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init, signal: ctl.signal,
      // content-type só quando há corpo: um POST vazio com "application/json" é recusado pelo servidor
      headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers as object) },
    });
    if (res.status === 401 && path !== '/login') throw await expirar(token);
    const corpo = await res.json().catch(() => ({}));
    // 503 e 429 com mensagem vêm da própria API ("Servidor ocupado", "login em andamento"); sem mensagem, são do proxy
    const daApi = typeof corpo?.erro === 'string' && (res.status < 500 || res.status === 503);
    if (!res.ok) throw new ErroApi(daApi ? corpo.erro.slice(0, 200) : porStatus(res.status));
    return corpo;
  } catch (e) {
    if (e instanceof SessaoExpirada || e instanceof ErroApi) throw e;
    const m = String((e as Error)?.message ?? '');
    if ((e as Error)?.name === 'AbortError' || /cancel|abort|timeout/i.test(m)) throw new ErroApi('O SIGAA está demorando para responder. Tente de novo em instantes.');
    throw new ErroApi('Não foi possível falar com o servidor. Verifique sua internet e tente de novo.');
  } finally { clearTimeout(timer); }
}

// ---- Cópia local dos últimos dados: o app abre na hora com eles e atualiza por trás ----
// Fica na pasta privada do app (sem backup: allowBackup=false) e é apagada ao sair.
const LOCAL = `${FileSystem.documentDirectory ?? ''}ultimos-dados.json`;
type Local = { v: 1; dono: string; dados?: Dados; detalhes?: DetalheTurma[] };
const DONO = 'sigaa_dono';
let local: Local | null = null;

export async function lerLocal(): Promise<Local | null> {
  if (!API_URL) return null;
  try {
    const info = await FileSystem.getInfoAsync(LOCAL);
    if (!info.exists || (info.size ?? 0) > 2_000_000) return null;
    const l = JSON.parse(await FileSystem.readAsStringAsync(LOCAL)) as Local;
    if (l?.v !== 1 || l.dono !== ((await SecureStore.getItemAsync(DONO)) ?? '')) return null; // de outro usuário: ignora
    local = l;
    return l;
  } catch { return null; }
}

/** Muda ao entrar e ao sair: resposta pedida pela conta anterior não é gravada na cópia local. */
let conta = 0;
let gravando: Promise<void> = Promise.resolve();
/** Uma gravação de cada vez (dados e detalhes chegam quase juntos e usam o mesmo arquivo). */
function guardarLocal(parte: Pick<Local, 'dados'> | Pick<Local, 'detalhes'>) {
  gravando = gravando.then(() => gravarLocal(parte));
  return gravando;
}
async function gravarLocal(parte: Pick<Local, 'dados'> | Pick<Local, 'detalhes'>) {
  try {
    const dono = (await SecureStore.getItemAsync(DONO)) ?? '';
    local = { ...(local?.dono === dono ? local : {}), ...parte, v: 1, dono };
    const tmp = `${LOCAL}.tmp`;
    await FileSystem.writeAsStringAsync(tmp, JSON.stringify(local));
    await FileSystem.deleteAsync(LOCAL, { idempotent: true });
    await FileSystem.moveAsync({ from: tmp, to: LOCAL });
  } catch { /* é só uma cópia para abrir mais rápido */ }
}

async function apagarLocal() {
  await gravando; // não deixa uma gravação pendente recriar o arquivo depois de apagado
  local = null;
  await FileSystem.deleteAsync(LOCAL, { idempotent: true }).catch(() => {});
}

// ---- "Salvar senha" (opcional, escolhido pelo aluno na tela de login) ----
// Fica só no cofre do aparelho (Android Keystore / Keychain), legível só com o aparelho desbloqueado,
// sem backup e sem sair do celular. Desligar a chave apaga na hora; sair da conta NÃO apaga
// (é justamente para entrar de novo sem digitar).
const CREDENCIAIS = 'sigaa_credenciais';
export type Credenciais = { usuario: string; senha: string };

export async function lerCredenciais(): Promise<Credenciais | null> {
  try {
    const c = JSON.parse((await SecureStore.getItemAsync(CREDENCIAIS)) ?? 'null');
    return typeof c?.usuario === 'string' && typeof c?.senha === 'string' ? { usuario: c.usuario, senha: c.senha } : null;
  } catch { return null; }
}
export const salvarCredenciais = (c: Credenciais) => SecureStore.setItemAsync(CREDENCIAIS, JSON.stringify(c), GUARDA);
export const esquecerCredenciais = () => SecureStore.deleteItemAsync(CREDENCIAIS).catch(() => {});

/** A senha vai só nesta chamada; o app só a guarda se o aluno ligar "Salvar senha" (veja acima). */
export async function entrar(usuario: string, senha: string): Promise<void> {
  if (!API_URL) return; // modo demonstração: nada é enviado a lugar nenhum
  const { token } = await chamar('/login', { method: 'POST', body: JSON.stringify({ usuario, senha }) });
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Resposta inesperada do servidor.');
  conta++;
  await SecureStore.setItemAsync(KEY, token, GUARDA);
  const dono = usuario.trim().toLowerCase();
  if ((await SecureStore.getItemAsync(DONO)) !== dono) { await apagarLocal(); await SecureStore.setItemAsync(DONO, dono, GUARDA); }
}

export async function sair(): Promise<void> {
  conta++;
  if (API_URL) await chamar('/logout', { method: 'POST' }).catch(() => {});
  await SecureStore.deleteItemAsync(KEY);
  await SecureStore.deleteItemAsync(DONO).catch(() => {});
  await apagarLocal();
}

/** `novo`: ignora o cache do servidor (puxar para atualizar). */
export async function carregarDados(novo = false): Promise<Dados> {
  if (!API_URL) return mock;
  const minha = conta;
  const d = (await chamar(novo ? '/me?novo=1' : '/me')) as Dados;
  if (minha === conta) guardarLocal({ dados: d });
  return d;
}

/** Frequência, AV1..AV3 e andamento por turma (o servidor abre cada turma virtual; pode levar alguns segundos). */
export async function carregarDetalhes(novo = false): Promise<DetalheTurma[]> {
  if (!API_URL) return mockDetalhes;
  const minha = conta;
  const d = (await chamar(novo ? '/detalhes?novo=1' : '/detalhes', {}, 100_000)) as DetalheTurma[];
  if (minha === conta) guardarLocal({ detalhes: d });
  return d;
}

/** Plano de ensino e programa (ementa, objetivos, conteúdo) de uma turma; o servidor guarda 10 min em cache. */
export async function carregarExtras(turmaId: string): Promise<TurmaExtras> {
  if (!API_URL) return mockExtras;
  return (await chamar(`/turma?id=${encodeURIComponent(turmaId)}&secoes=plano,programa`, {}, 60_000)) as TurmaExtras;
}


/** Semestres do aluno (atual e anteriores) com as turmas de cada um, para o seletor de semestre. */
export async function carregarSemestres(): Promise<Semestres> {
  if (!API_URL) return mockSemestres;
  return (await chamar('/semestres', {}, 60_000)) as Semestres;
}

/** Postagens, frequência e professores das turmas de um semestre anterior (o servidor abre cada turma; demora um pouco). */
export async function carregarDetalhesSemestre(semestre: string, novo = false): Promise<DetalheTurma[]> {
  if (!API_URL) return mockDetalhesAnteriores.filter((d) => mockSemestres.semestres.find((s) => s.semestre === semestre)?.turmas.some((t) => t.id === d.turmaId));
  const q = `semestre=${encodeURIComponent(semestre)}${novo ? '&novo=1' : ''}`;
  return (await chamar(`/detalhes?${q}`, {}, 100_000)) as DetalheTurma[];
}
