// Funções pequenas usadas por todos os parsers e pelo cliente do SIGAA.
import * as cheerio from 'cheerio';

/** Erro com status HTTP e mensagem que pode ir para o app. */
export class SigaaError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

/**
 * Mais níveis de tag dentro de tag que isso não existe numa página real do SIGAA (elas têm algumas dezenas).
 * O domutils 3, usado pelo cheerio, é recursivo e quadrático em documentos muito aninhados (alertas Dependabot
 * #11 a #16, sem correção que o cheerio aceite): 10 mil níveis estouram a pilha e 100 mil travam a API por segundos
 * a cada busca. Por isso a profundidade é medida antes de qualquer busca ou leitura de texto.
 */
export const MAX_PROFUNDIDADE = 500;

type No = { children?: No[] };
/** Maior profundidade da árvore, sem recursão (a pilha é explícita). */
export function profundidade(raiz: No): number {
  let max = 0;
  const pilha: [No, number][] = [[raiz, 0]];
  while (pilha.length) {
    const [no, d] = pilha.pop()!;
    if (d > max) max = d;
    if (no.children) for (const f of no.children) pilha.push([f, d + 1]);
  }
  return max;
}

/** cheerio.load que recusa páginas aninhadas demais (ver MAX_PROFUNDIDADE). Use sempre esta, nunca cheerio.load. */
export function carregarHtml(html: string): cheerio.CheerioAPI {
  const $ = cheerio.load(html);
  if (profundidade($.root()[0] as unknown as No) > MAX_PROFUNDIDADE) throw new SigaaError('O SIGAA devolveu uma página em formato inesperado.', 502);
  return $;
}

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
