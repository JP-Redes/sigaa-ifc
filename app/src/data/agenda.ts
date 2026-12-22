import * as FileSystem from 'expo-file-system/legacy';
import { Marcacao, sanear } from './agendaLogica';

// Tudo fica só neste aparelho, em um JSON pequeno no armazenamento do app (nunca sai do celular).
const ARQUIVO = `${FileSystem.documentDirectory ?? ''}agenda.json`;

const TMP = `${ARQUIVO}.tmp`;

/** Uma operação por vez: reabrir a aba durante uma gravação não pode ler o arquivo no meio da troca. */
let fila: Promise<unknown> = Promise.resolve();
function emFila<T>(fn: () => Promise<T>): Promise<T> {
  const p = fila.then(fn);
  fila = p.catch(() => undefined);
  return p;
}

async function ler(caminho: string): Promise<Marcacao[] | null> {
  try {
    const info = await FileSystem.getInfoAsync(caminho);
    if (!info.exists || (info.size ?? 0) > 1_000_000) return null;
    return sanear(JSON.parse(await FileSystem.readAsStringAsync(caminho)));
  } catch { return null; }
}

/** Se o app morreu entre apagar o arquivo antigo e renomear o novo, a agenda completa está no temporário. */
export const carregarAgenda = (): Promise<Marcacao[]> => emFila(async () => (await ler(ARQUIVO)) ?? (await ler(TMP)) ?? []);

export const salvarAgenda = (itens: Marcacao[]): Promise<void> => emFila(async () => {
  // grava num temporário e troca, para um corte de energia não corromper a agenda
  await FileSystem.writeAsStringAsync(TMP, JSON.stringify({ v: 1, itens }));
  await FileSystem.deleteAsync(ARQUIVO, { idempotent: true });
  await FileSystem.moveAsync({ from: TMP, to: ARQUIVO });
});
