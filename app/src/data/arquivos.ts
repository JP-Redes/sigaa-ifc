import { Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { API_URL, expirar, lerToken } from './api';
import { ItemTopico } from './types';

const PREFIXO = 'sigaa-';
const MAX_IDADE_MS = 60 * 60_000;

/** Apaga os arquivos baixados pelo app. Sem `tudo`, só os com mais de 1 hora (os que ainda podem estar abertos ficam). */
export async function limparCache(tudo = false) {
  try {
    const dir = FileSystem.cacheDirectory;
    if (!dir) return;
    for (const nome of await FileSystem.readDirectoryAsync(dir)) {
      if (!nome.startsWith(PREFIXO)) continue;
      const criado = Number(nome.slice(PREFIXO.length).split('-')[0]);
      if (tudo || !Number.isFinite(criado) || Date.now() - criado > MAX_IDADE_MS) await FileSystem.deleteAsync(dir + nome, { idempotent: true });
    }
    // comprovantes gerados pelo expo-print (hoje são movidos para o prefixo; versões antigas do app deixavam aqui)
    await FileSystem.deleteAsync(`${dir}Print`, { idempotent: true });
  } catch { /* limpeza é só uma precaução */ }
}

/** Só abre links http(s) vindos do SIGAA: nada de intent:, file:, javascript: ou tel:. */
function urlSegura(u: string): string {
  const p = new URL(u);
  if (p.protocol !== 'https:' && p.protocol !== 'http:') throw new Error('Link não suportado.');
  return p.toString();
}

export type Visual = { uri: string; tipo: 'imagem' | 'video'; titulo: string; mime?: string };

const MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/mp4',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip', txt: 'text/plain', csv: 'text/csv',
};
/** Extensão no fim do nome. "1. Introdução" e "Aula 1.2" não têm: o ponto ali é numeração. */
const ext = (nome: string) => nome.trim().match(/\.([a-z][a-z0-9]{0,4}|7z|3gp)$/i)?.[1].toLowerCase() ?? '';
const EXT_DO_MIME = Object.fromEntries(Object.entries(MIME).map(([e, m]) => [m, e]));

/**
 * Tipo do arquivo: pela extensão do título; sem extensão, pelo content-type que o SIGAA mandou
 * ou pela extensão do nome original (content-disposition).
 */
function tipoDe(titulo: string, cabecalhos: Record<string, string> = {}): string | undefined {
  const porNome = MIME[ext(titulo)];
  if (porNome) return porNome;
  const cab = (nome: string) => Object.entries(cabecalhos).find(([k]) => k.toLowerCase() === nome)?.[1] ?? '';
  const ct = cab('content-type').split(';')[0].trim().toLowerCase();
  if (ct && ct !== 'application/octet-stream') return ct;
  const original = cab('content-disposition').match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1];
  if (!original) return undefined;
  try { return MIME[ext(decodeURIComponent(original))]; } catch { return MIME[ext(original)]; }
}

export type Baixado = { uri: string; mime?: string };

/** Baixa o arquivo pelo backend (que usa a sessão do SIGAA) para o cache do aparelho. */
export async function baixar(it: ItemTopico, turmaId: string): Promise<Baixado> {
  if (!API_URL || !it.arquivo) throw new Error('Arquivo indisponível');
  const token = await lerToken();
  const nome = it.titulo.replace(/[^\w.\- ()À-ÿ]/g, '_').slice(0, 120) || 'arquivo';
  const destino = `${FileSystem.cacheDirectory}${PREFIXO}${Date.now()}-${nome}`;
  const url = `${API_URL}/arquivo?id=${encodeURIComponent(it.arquivo)}&turma=${encodeURIComponent(turmaId)}`;
  const r = await FileSystem.downloadAsync(url, destino, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (r.status !== 200) {
    await FileSystem.deleteAsync(destino, { idempotent: true }).catch(() => {});
    if (r.status === 401) throw await expirar(token);
    throw new Error('Não foi possível baixar o arquivo.');
  }
  const mime = tipoDe(it.titulo, r.headers);
  // sem extensão no nome, o leitor do celular não sabe o que abrir: acrescenta a do tipo recebido
  if (!ext(it.titulo) && mime && EXT_DO_MIME[mime]) {
    const comExt = `${destino}.${EXT_DO_MIME[mime]}`;
    await FileSystem.moveAsync({ from: r.uri, to: comExt });
    return { uri: comExt, mime };
  }
  return { uri: r.uri, mime };
}

/** Salvar/compartilhar: abre a folha do sistema (Salvar em arquivos, WhatsApp, Drive, etc.). */
export async function compartilhar(uri: string, titulo: string, mime?: string) {
  const mimeType = mime ?? MIME[ext(titulo)];
  if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhamento indisponível neste aparelho.');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: titulo });
}

/**
 * Abre conforme o tipo: link externo no navegador; imagem e vídeo no visualizador do app;
 * PDF no leitor do celular (Android) ou na folha do sistema; outros tipos na folha do sistema.
 */
export async function abrir(it: ItemTopico, turmaId: string): Promise<Visual | null> {
  if (it.url) { await Linking.openURL(urlSegura(it.url)); return null; }
  const { uri, mime } = await baixar(it, turmaId);
  if (mime?.startsWith('image/') && mime !== 'image/svg+xml') return { uri, tipo: 'imagem', titulo: it.titulo, mime };
  if (mime?.startsWith('video/')) return { uri, tipo: 'video', titulo: it.titulo, mime };
  await abrirArquivoLocal(uri, it.titulo, mime);
  return null;
}

/** Abre um arquivo já no aparelho: leitor do celular no Android; senão, a folha de compartilhamento. */
export async function abrirArquivoLocal(uri: string, titulo: string, mime?: string) {
  const tipo = mime ?? MIME[ext(titulo)];
  if (Platform.OS === 'android') {
    try {
      const data = await FileSystem.getContentUriAsync(uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data, flags: 1, type: tipo ?? '*/*' });
      return;
    } catch { /* sem app para abrir: cai na folha de compartilhamento */ }
  }
  await compartilhar(uri, titulo, tipo);
}
