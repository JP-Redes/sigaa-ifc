import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import { API_URL, chamar, expirar, lerToken } from './api';
import { compartilhar, abrirArquivoLocal } from './arquivos';
import { TipoDocumento } from './types';

const NOMES: Record<TipoDocumento, string> = {
  vinculo: 'Declaração de vínculo.pdf', frequencia: 'Atestado de frequência.pdf', comprovante: 'Comprovante de matrícula.pdf',
};

/**
 * Segunda barreira no aparelho: o HTML do comprovante já vem limpo do servidor, mas antes de imprimir ganha uma
 * política que proíbe scripts e qualquer acesso à rede no visualizador (vale mesmo se algo escapar da limpeza).
 */
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`;
export const comPoliticaSegura = (html: string) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + CSP) : CSP + html);

/** Gera o documento no aparelho (PDF) e devolve o caminho do arquivo. */
export async function gerarDocumento(tipo: TipoDocumento): Promise<{ uri: string; nome: string }> {
  const nome = NOMES[tipo];
  if (!API_URL) throw new Error('Documentos só estão disponíveis com o servidor configurado.');
  // com o prefixo do app: é por ele que limparCache apaga os documentos no logout e depois de 1 h
  const destino = `${FileSystem.cacheDirectory}sigaa-${Date.now()}-${nome}`;
  if (tipo === 'comprovante') {
    const { html } = (await chamar('/documento?tipo=comprovante', {}, 60_000)) as { html: string };
    if (typeof html !== 'string' || html.length < 50) throw new Error('Resposta inesperada do servidor.');
    const { uri } = await Print.printToFileAsync({ html: comPoliticaSegura(html) });
    await FileSystem.moveAsync({ from: uri, to: destino });
    return { uri: destino, nome };
  }
  const token = await lerToken();
  const r = await FileSystem.downloadAsync(`${API_URL}/documento?tipo=${tipo}`, destino, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (r.status !== 200) {
    const msg = await FileSystem.readAsStringAsync(destino).then((t) => { try { return (JSON.parse(t) as { erro?: string }).erro; } catch { return undefined; } }).catch(() => undefined);
    await FileSystem.deleteAsync(destino, { idempotent: true });
    if (r.status === 401) throw await expirar(token);
    throw new Error(msg?.slice(0, 160) ?? 'Não foi possível emitir o documento.');
  }
  return { uri: r.uri, nome };
}

/** Emite o documento e abre no leitor de PDF (Android) ou na folha de compartilhamento. */
export async function emitirDocumento(tipo: TipoDocumento) {
  const { uri, nome } = await gerarDocumento(tipo);
  await abrirArquivoLocal(uri, nome);
}
export { compartilhar };
