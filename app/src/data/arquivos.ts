import { Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { API_URL, lerToken } from './api';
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
  } catch { /* limpeza é só uma precaução */ }
}

/** Só abre links http(s) vindos do SIGAA: nada de intent:, file:, javascript: ou tel:. */
function urlSegura(u: string): string {
  const p = new URL(u);
  if (p.protocol !== 'https:' && p.protocol !== 'http:') throw new Error('Link não suportado.');
  return p.toString();
}

export type Visual = { uri: string; tipo: 'imagem' | 'video'; titulo: string };

const MIME: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/mp4',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip', txt: 'text/plain', csv: 'text/csv',
};
const ext = (nome: string) => nome.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';

/** Baixa o arquivo pelo backend (que usa a sessão do SIGAA) para o cache do aparelho. */
export async function baixar(it: ItemTopico, turmaId: string): Promise<string> {
  if (!API_URL || !it.arquivo) throw new Error('Arquivo indisponível');
  const token = await lerToken();
  const nome = it.titulo.replace(/[^\w.\- ()À-ÿ]/g, '_').slice(0, 120) || 'arquivo';
  const destino = `${FileSystem.cacheDirectory}${PREFIXO}${Date.now()}-${nome}`;
  const url = `${API_URL}/arquivo?id=${encodeURIComponent(it.arquivo)}&turma=${encodeURIComponent(turmaId)}`;
  const r = await FileSystem.downloadAsync(url, destino, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (r.status !== 200) throw new Error(r.status === 401 ? 'Sessão expirada. Entre novamente.' : 'Não foi possível baixar o arquivo.');
  return r.uri;
}

/** Salvar/compartilhar: abre a folha do sistema (Salvar em arquivos, WhatsApp, Drive, etc.). */
export async function compartilhar(uri: string, titulo: string) {
  const mimeType = MIME[ext(titulo)];
  if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhamento indisponível neste aparelho.');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: titulo });
}

/**
 * Abre conforme o tipo: link externo no navegador; imagem e vídeo no visualizador do app;
 * PDF no leitor do celular (Android) ou na folha do sistema; outros tipos na folha do sistema.
 */
export async function abrir(it: ItemTopico, turmaId: string): Promise<Visual | null> {
  if (it.url) { await Linking.openURL(urlSegura(it.url)); return null; }
  const uri = await baixar(it, turmaId);
  const e = ext(it.titulo);
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(e)) return { uri, tipo: 'imagem', titulo: it.titulo };
  if (['mp4', 'mov', 'webm', 'm4v'].includes(e)) return { uri, tipo: 'video', titulo: it.titulo };
  await abrirArquivoLocal(uri, it.titulo);
  return null;
}

/** Abre um arquivo já no aparelho: leitor do celular no Android; senão, a folha de compartilhamento. */
export async function abrirArquivoLocal(uri: string, titulo: string) {
  if (Platform.OS === 'android') {
    try {
      const data = await FileSystem.getContentUriAsync(uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data, flags: 1, type: MIME[ext(titulo)] ?? '*/*' });
      return;
    } catch { /* sem app para abrir: cai na folha de compartilhamento */ }
  }
  await compartilhar(uri, titulo);
}
