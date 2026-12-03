import * as FileSystem from 'expo-file-system/legacy';
import { Marcacao, sanear } from './agendaLogica';

// Tudo fica só neste aparelho, em um JSON pequeno no armazenamento do app (nunca sai do celular).
const ARQUIVO = `${FileSystem.documentDirectory ?? ''}agenda.json`;

export async function carregarAgenda(): Promise<Marcacao[]> {
  try {
    const info = await FileSystem.getInfoAsync(ARQUIVO);
    if (!info.exists || (info.size ?? 0) > 1_000_000) return [];
    return sanear(JSON.parse(await FileSystem.readAsStringAsync(ARQUIVO)));
  } catch { return []; }
}

export async function salvarAgenda(itens: Marcacao[]): Promise<void> {
  // grava num temporário e troca, para um corte de energia não corromper a agenda
  const tmp = `${ARQUIVO}.tmp`;
  await FileSystem.writeAsStringAsync(tmp, JSON.stringify({ v: 1, itens }));
  await FileSystem.deleteAsync(ARQUIVO, { idempotent: true });
  await FileSystem.moveAsync({ from: tmp, to: ARQUIVO });
}
