/**
 * Fotos do SIGAA chegam como PNG de ~700 KB. Para o app ficar rápido, a API devolve uma miniatura
 * (160×160 JPEG, ~6 KB) e guarda as últimas em memória. A chave `key` do SIGAA funciona como a "senha"
 * da foto, então o cache pode ser compartilhado sem expor nada a quem não a conhece.
 */
type Sharp = typeof import('sharp').default;
let sharp: Sharp | null | undefined;
async function carregar(): Promise<Sharp | null> {
  if (sharp !== undefined) return sharp;
  try { sharp = (await import('sharp')).default; } catch { sharp = null; }
  return sharp;
}

const MAX = 400;
const TTL = 6 * 60 * 60 * 1000;
const cache = new Map<string, { buf: Buffer; tipo: string; at: number }>();

export const chaveFoto = (id: string, key: string) => `${id}:${key}`;
export const fotoEmCache = (k: string) => {
  const e = cache.get(k);
  if (!e) return undefined;
  if (Date.now() - e.at > TTL) { cache.delete(k); return undefined; }
  cache.delete(k); cache.set(k, e); // mais recente por último
  return e;
};

export async function reduzirFoto(k: string, original: Buffer, tipoOriginal: string) {
  const s = await carregar();
  if (s) {
    try {
      const buf = await s(original, { limitInputPixels: 40_000_000 }).rotate().resize(160, 160, { fit: 'cover' }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
      const tipo = 'image/jpeg';
      cache.set(k, { buf, tipo, at: Date.now() });
      while (cache.size > MAX) cache.delete(cache.keys().next().value as string);
      return { buf, tipo };
    } catch { /* imagem inválida: devolve como veio */ }
  }
  // Sem miniatura não entra no cache: 400 originais (até 4 MB cada) passariam da memória do contêiner.
  return { buf: original, tipo: tipoOriginal };
}
