// Funções pequenas usadas por todos os parsers e pelo cliente do SIGAA.

/** Endereço do SIGAA (lido uma vez, ao carregar o módulo). */
export const BASE = process.env.SIGAA_BASE ?? 'https://sig.ifc.edu.br';
/** Host do SIGAA, para reconhecer links internos (ex.: sig.ifc.edu.br). */
export const HOST_SIGAA = new URL(BASE).host;

/** Junta espaços e quebras de linha num espaço só. */
export const limpa = (s: string) => s.replace(/\s+/g, ' ').trim();

const utf8 = new TextDecoder('utf-8', { fatal: true });
const latin1 = new TextDecoder('windows-1252');
/**
 * O SIGAA mistura páginas em UTF-8 e ISO-8859-1 (e nem sempre o cabeçalho diz a verdade).
 * Texto em ISO-8859-1 com acentos quase nunca é UTF-8 válido, então: tenta UTF-8 estrito e, se falhar, Latin-1.
 */
export function decodificar(buf: Buffer | Uint8Array): string {
  try { return utf8.decode(buf); } catch { return latin1.decode(buf); }
}

/**
 * Endereço para onde o cliente pode ir: só o SIGAA configurado; null para qualquer outro host ou porta.
 * O SIGAA fica atrás de um proxy e às vezes redireciona para http:// no mesmo host: seguimos por https, para
 * cookies e senha nunca saírem sem criptografia.
 */
export function urlDoSigaa(url: string, base = BASE): string | null {
  const u = new URL(url), b = new URL(base);
  if (u.protocol === 'http:' && b.protocol === 'https:') u.protocol = 'https:';
  return u.origin === b.origin ? u.toString() : null;
}
