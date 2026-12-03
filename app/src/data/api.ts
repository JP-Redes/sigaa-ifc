import * as SecureStore from 'expo-secure-store';
import { Dados, DadosPessoais, DetalheTurma, TurmaExtras } from './types';
import { mock, mockDetalhes, mockExtras, mockPerfil } from './mock';

// Defina em .env: EXPO_PUBLIC_API_URL=https://api.exemplo.com  (sem ela, o app roda em modo demonstração)
const BRUTA: string | undefined = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
// Em produção a senha só trafega por HTTPS. HTTP puro só é aceito durante o desenvolvimento.
export const API_URL: string | undefined = BRUTA && (BRUTA.startsWith('https://') || (__DEV__ && BRUTA.startsWith('http://'))) ? BRUTA : undefined;
if (BRUTA && !API_URL) console.warn('EXPO_PUBLIC_API_URL ignorada: use https://');
const KEY = 'sigaa_token';
const GUARDA: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export class SessaoExpirada extends Error {}

export const temApi = () => !!API_URL;
export const lerToken = () => SecureStore.getItemAsync(KEY);

export async function chamar(path: string, init: RequestInit = {}, limiteMs = 30_000) {
  const token = await lerToken();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), limiteMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init, signal: ctl.signal,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers as object) },
    });
    if (res.status === 401 && path !== '/login') { await SecureStore.deleteItemAsync(KEY); throw new SessaoExpirada(); }
    const corpo = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof corpo?.erro === 'string' ? corpo.erro.slice(0, 200) : `Erro ${res.status}`);
    return corpo;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('O servidor demorou para responder. Tente novamente.');
    if (e instanceof TypeError) throw new Error('Sem conexão com o servidor.');
    throw e;
  } finally { clearTimeout(timer); }
}

/** A senha vai só nesta chamada e nunca é guardada; só o token da sessão fica no cofre do aparelho. */
export async function entrar(usuario: string, senha: string): Promise<void> {
  if (!API_URL) return; // modo demonstração: nada é enviado a lugar nenhum
  const { token } = await chamar('/login', { method: 'POST', body: JSON.stringify({ usuario, senha }) });
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Resposta inesperada do servidor.');
  await SecureStore.setItemAsync(KEY, token, GUARDA);
}

export async function sair(): Promise<void> {
  if (API_URL) await chamar('/logout', { method: 'POST' }).catch(() => {});
  await SecureStore.deleteItemAsync(KEY);
}

export async function carregarDados(): Promise<Dados> {
  if (!API_URL) return mock;
  return (await chamar('/me')) as Dados;
}

/** Frequência, AV1..AV3 e andamento por turma (o servidor abre cada turma virtual; pode levar alguns segundos). */
export async function carregarDetalhes(): Promise<DetalheTurma[]> {
  if (!API_URL) return mockDetalhes;
  return (await chamar('/detalhes', {}, 100_000)) as DetalheTurma[];
}

/** Plano de ensino e programa (ementa, objetivos, conteúdo) de uma turma; o servidor guarda 10 min em cache. */
export async function carregarExtras(turmaId: string): Promise<TurmaExtras> {
  if (!API_URL) return mockExtras;
  return (await chamar(`/turma?id=${encodeURIComponent(turmaId)}&secoes=plano,programa`, {}, 60_000)) as TurmaExtras;
}

/** "Meus Dados Pessoais" (CPF/RG já chegam mascarados). */
export async function carregarPerfil(): Promise<DadosPessoais> {
  if (!API_URL) return mockPerfil;
  return (await chamar('/perfil', {}, 40_000)) as DadosPessoais;
}
