import * as cheerio from 'cheerio';
import type { Docente, Discente, DataAvaliacao, FotoRef, Noticia, Participantes, PlanoEnsino, Referencia, TarefaTurma } from './types.js';

const limpa = (s: string) => s.replace(/\s+/g, ' ').trim();

/** /shared/verFoto?idFoto=1234567&key=<32 hex>  ->  { id, key } (só aceita o formato esperado). */
export function parseFoto(src: string | undefined): FotoRef | undefined {
  if (!src || !/verFoto/.test(src)) return undefined;
  const q = new URLSearchParams(src.split('?')[1]?.replace(/&amp;/g, '&') ?? '');
  const id = q.get('idFoto') ?? '', key = q.get('key') ?? '';
  return /^\d{1,12}$/.test(id) && /^[A-Za-z0-9]{8,64}$/.test(key) ? { id, key } : undefined;
}

type $ = cheerio.CheerioAPI;
type El = ReturnType<$>;

/**
 * Tabelas que têm uma linha de cabeçalho (th) com todos os rótulos pedidos; as linhas seguintes são os dados,
 * indexadas pelo texto do th. O SIGAA às vezes põe um título ("Referências Básicas") numa linha acima do cabeçalho.
 */
function tabelas($: $, rotulos: string[]): { texto: string; linhas: Record<string, string>[] }[] {
  const out: { texto: string; linhas: Record<string, string>[] }[] = [];
  $('table').each((_, t) => {
    const trs = $(t).find('tr').get();
    const idx = trs.findIndex((tr) => {
      const ths = $(tr).children('th').map((_, h) => limpa($(h).text()).toLowerCase()).get();
      return rotulos.every((r) => ths.includes(r.toLowerCase()));
    });
    if (idx < 0) return;
    const ths = $(trs[idx]).children('th').map((_, h) => limpa($(h).text())).get();
    const linhas: Record<string, string>[] = [];
    for (const tr of trs.slice(idx + 1)) {
      const tds = $(tr).children('td');
      if (tds.length < 2) continue;
      const o: Record<string, string> = {};
      ths.forEach((h, i) => { if (h) o[h] = limpa($(tds[i]).text()); });
      linhas.push(o);
    }
    out.push({ texto: limpa($(t).text()).slice(0, 80), linhas });
  });
  return out;
}

const rotulo = (txt: string, nome: string, proximos: string[]) => {
  const re = new RegExp(`${nome}:\\s*(.*?)(?=\\s*(?:${proximos.join('|')}):|$)`, 'i');
  return limpa(txt.match(re)?.[1] ?? '') || undefined;
};

function pessoa($: $, info: El) {
  const txt = limpa(info.text());
  const nome = limpa(info.find('strong').first().text());
  const foto = parseFoto(info.prev('td').find('img[src*="verFoto"]').attr('src'));
  const L = ['Departamento', 'Formação', 'Curso', 'Matrícula', 'Usuário', 'E-?mail'];
  return { nome, foto, txt, L };
}

/** Página "Participantes": fieldsets "Docentes (N)" e "Discentes (N)", cada um seguido de table.participantes. */
export function parseParticipantes(html: string): Participantes {
  const $ = cheerio.load(html);
  const lista = (re: RegExp) => {
    const leg = $('legend').filter((_, e) => re.test(limpa($(e).text()))).first();
    if (!leg.length) return [] as El[];
    let tab = leg.closest('fieldset').nextAll('table').first();
    if (!tab.length) tab = leg.closest('fieldset').find('table').first();
    return tab.find('td').filter((_, td) => $(td).find('strong').length > 0 && /Usu[áa]rio:/i.test($(td).text())).map((_, td) => $(td)).get();
  };
  const docentes: Docente[] = lista(/^(docentes?|professor(es)?)\b/i).map((td) => {
    const { nome, foto, txt, L } = pessoa($, td);
    return { nome, foto, departamento: rotulo(txt, 'Departamento', L), formacao: rotulo(txt, 'Formação', L), usuario: rotulo(txt, 'Usuário', L), email: rotulo(txt, 'E-?mail', L) };
  }).filter((d) => d.nome);
  const discentes: Discente[] = lista(/^(discentes?|alunos?)\b/i).map((td) => {
    const { nome, foto, txt, L } = pessoa($, td);
    return { nome, foto, curso: rotulo(txt, 'Curso', L), matricula: rotulo(txt, 'Matrícula', L), usuario: rotulo(txt, 'Usuário', L), email: rotulo(txt, 'E-?mail', L) };
  }).filter((d) => d.nome);
  return { docentes, discentes };
}

/** "Plano de Ensino": metodologia/avaliação/atendimento (th+td), cronograma, avaliações e referências. */
export function parsePlanoEnsino(html: string): PlanoEnsino {
  const $ = cheerio.load(html);
  const campo = (re: RegExp) => {
    const th = $('th').filter((_, e) => re.test(limpa($(e).text()))).first();
    return limpa(th.next('td').text()) || undefined;
  };
  const cron = tabelas($, ['Início', 'Fim', 'Descrição'])[0]?.linhas ?? [];
  const aval = tabelas($, ['Data', 'Descrição']).find((t) => t.linhas.length && !('Início' in t.linhas[0]))?.linhas ?? [];
  const refs = (tipo: RegExp): Referencia[] =>
    (tabelas($, ['Tipo de material', 'Descrição']).find((t) => /^Refer[êe]ncias/i.test(t.texto) && tipo.test(t.texto))?.linhas ?? [])
      .map((r) => ({ tipo: r['Tipo de material'], descricao: r['Descrição'] })).filter((r) => r.descricao);
  return {
    metodologia: campo(/^Metodologia/i), avaliacao: campo(/^Procedimentos de Avalia/i), atendimento: campo(/^Hor[áa]rio de atendimento/i),
    cronograma: cron.map((r) => ({ inicio: r['Início'], fim: r['Fim'], descricao: r['Descrição'] })).filter((r) => r.descricao),
    avaliacoes: aval.map((r) => ({ data: r['Data'], descricao: r['Descrição'] })).filter((r) => r.data),
    basicas: refs(/B[áa]sicas/i), complementares: refs(/Complementares/i),
  };
}

export function parseDatasAvaliacoes(html: string): DataAvaliacao[] {
  const $ = cheerio.load(html);
  return (tabelas($, ['Data', 'Hora', 'Descrição'])[0]?.linhas ?? []).map((r) => ({ data: r['Data'], hora: r['Hora'], descricao: r['Descrição'] })).filter((r) => r.data);
}
export function parseNoticias(html: string): Noticia[] {
  const $ = cheerio.load(html);
  return (tabelas($, ['Título', 'Data'])[0]?.linhas ?? []).map((r) => ({ titulo: r['Título'], data: r['Data'] })).filter((r) => r.titulo);
}
export function parseTarefasTurma(html: string): TarefaTurma[] {
  const $ = cheerio.load(html);
  return (tabelas($, ['Título', 'Período de Entrega'])[0]?.linhas ?? []).map((r) => ({
    titulo: r['Título'], periodo: r['Período de Entrega'], nota: /^sim/i.test(r['Possui Nota'] ?? ''), envios: Number(r['Envios']) || 0,
  })).filter((r) => r.titulo);
}
