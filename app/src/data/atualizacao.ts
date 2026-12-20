// Verifica se há uma versão mais nova do app publicada nas Releases do GitHub.
//
// O workflow de release (.github/workflows/android-apk.yml) publica, junto com o APK, um `versao.json`:
//   { "versao": "0.7.0", "apk": "https://github.com/<repo>/releases/download/v0.7.0/sigaa-ifc-v0.7.0.apk", "notas": ["..."] }
// O app baixa esse arquivo pelo link "releases/latest/download", que não passa pela API do GitHub (a API limita
// 60 consultas por hora por IP, e no Wi-Fi do campus a turma inteira sai pelo mesmo IP).
import * as SecureStore from 'expo-secure-store';

// A versão deste app vem do app.json (o workflow grava nele o número da tag antes de compilar).
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const VERSAO_APP: string = require('../../app.json').expo.version;

const REPO = (process.env.EXPO_PUBLIC_REPO ?? 'JP-Redes/sigaa-ifc').trim();
const BASE = `https://github.com/${REPO}/releases`;
const CHAVE_ADIADA = 'atualizacao_adiada';
const CHAVE_VISTA = 'novidades_vistas';
/** "Agora não" esconde o aviso daquela versão por um dia. */
const ADIAR_MS = 24 * 60 * 60 * 1000;
/** Ao voltar para o app, verifica de novo só depois disto. */
export const INTERVALO_VERIFICACAO_MS = 6 * 60 * 60 * 1000;

export type Atualizacao = { versao: string; url: string; notas: string[] };

/** "0.10.1" > "0.9.3". Partes que não são número contam como 0. */
export function compararVersoes(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

const VERSAO = /^\d+\.\d+\.\d+$/;
/** Só abre links das Releases deste repositório (nunca um endereço qualquer vindo da rede). */
const linkConfiavel = (url: unknown): url is string => typeof url === 'string' && url.startsWith(`${BASE}/`);

async function buscar(url: string, limiteMs = 10_000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), limiteMs);
  try { return await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json, text/html' } }); } finally { clearTimeout(t); }
}

/** Até 6 novidades de até 300 caracteres ("**trecho**" vira negrito no app). */
const lerNotas = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string' && !!n.trim()).map((n) => n.trim().slice(0, 300)).slice(0, 6) : [];

/** Página da Release de uma versão (só deste repositório). */
export const paginaDaVersao = (versao: string) => `${BASE}/tag/v${versao}`;

/** Novidades de uma versão, pelo versao.json publicado na Release dela. null: sem internet ou release sem o arquivo. */
export async function notasDaVersao(versao: string): Promise<string[] | null> {
  if (!VERSAO.test(versao)) return null;
  try {
    const res = await buscar(`${BASE}/download/v${versao}/versao.json`);
    if (!res.ok) return null;
    return lerNotas(((await res.json()) as { notas?: unknown }).notas);
  } catch { return null; }
}

/**
 * Depois de atualizar, mostra uma vez o que mudou: devolve as novidades desta versão se o aluno ainda não as viu.
 * A versão só é marcada como vista quando o aviso fecha (marcarNovidadesVistas).
 */
export async function novidadesNaoVistas(): Promise<string[] | null> {
  const vista = await SecureStore.getItemAsync(CHAVE_VISTA).catch(() => null);
  if (vista === VERSAO_APP) return null;
  const notas = await notasDaVersao(VERSAO_APP);
  if (notas && !notas.length) await marcarNovidadesVistas(); // versão sem novidades: não pergunta de novo
  return notas?.length ? notas : null;
}

export async function marcarNovidadesVistas() {
  await SecureStore.setItemAsync(CHAVE_VISTA, VERSAO_APP).catch(() => {});
}

/** Última versão publicada, ou null se não deu para saber (sem internet, release sem versao.json…). */
export async function ultimaVersao(): Promise<Atualizacao | null> {
  try {
    const res = await buscar(`${BASE}/latest/download/versao.json`);
    if (res.ok) {
      const j = (await res.json()) as { versao?: unknown; apk?: unknown; notas?: unknown };
      const versao = typeof j.versao === 'string' ? j.versao.replace(/^v/i, '') : '';
      if (VERSAO.test(versao)) {
        return { versao, url: linkConfiavel(j.apk) ? j.apk : `${BASE}/tag/v${versao}`, notas: lerNotas(j.notas) };
      }
    }
  } catch { /* tenta o outro jeito */ }
  // Releases antigas não têm versao.json: o link "latest" redireciona para a página da tag (".../tag/v0.6.0").
  try {
    const res = await buscar(`${BASE}/latest`);
    await res.text().catch(() => '');
    const versao = res.url.match(/\/tag\/v?(\d+\.\d+\.\d+)$/)?.[1];
    if (versao) return { versao, url: `${BASE}/tag/v${versao}`, notas: [] };
  } catch { /* sem internet: tenta de novo mais tarde */ }
  return null;
}

/** A atualização a mostrar agora: há versão mais nova e o aluno não pediu "Agora não" para ela há menos de um dia. */
export async function verificarAtualizacao(): Promise<Atualizacao | null> {
  const ultima = await ultimaVersao();
  if (!ultima || compararVersoes(ultima.versao, VERSAO_APP) <= 0) return null;
  try {
    const adiada = JSON.parse((await SecureStore.getItemAsync(CHAVE_ADIADA)) ?? 'null') as { versao: string; ate: number } | null;
    if (adiada && adiada.versao === ultima.versao && adiada.ate > Date.now()) return null;
  } catch { /* valor estragado: ignora */ }
  return ultima;
}

export async function adiarAtualizacao(versao: string) {
  await SecureStore.setItemAsync(CHAVE_ADIADA, JSON.stringify({ versao, ate: Date.now() + ADIAR_MS })).catch(() => {});
}
