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

/** Linhas de uma tabela cujo cabeçalho (th) contém todos os rótulos pedidos, indexadas pelo texto do th. */
function tabelas($: $, rotulos: string[]): Record<string, string>[][] {
  const out: Record<string, string>[][] = [];
  $('table').each((_, t) => {
    const ths = $(t).find('tr').first().children('th').map((_, h) => limpa($(h).text())).get();
    if (!rotulos.every((r) => ths.some((h) => h.toLowerCase() === r.toLowerCase()))) return;
    const linhas: Record<string, string>[] = [];
    $(t).find('tr').slice(1).each((_, tr) => {
      const tds = $(tr).children('td');
      if (tds.length < 2) return;
      const o: Record<string, string> = {};
      ths.forEach((h, i) => { if (h) o[h] = limpa($(tds[i]).text()); });
      linhas.push(o);
    });
    out.push(linhas);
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
  const cron = tabelas($, ['Início', 'Fim', 'Descrição'])[0] ?? [];
  const aval = tabelas($, ['Data', 'Descrição']).find((t) => t.length && !('Início' in t[0])) ?? [];
  const refs = (tipo: RegExp): Referencia[] => {
    for (const t of $('table').filter((_, e) => /tipo de material/i.test($(e).find('th').first().text()) || /tipo de material/i.test($(e).text().slice(0, 40))).get()) {
      let alvo: El = $(t), achou = false;
      for (let i = 0; i < 4 && !achou; i++) {
        const ant = alvo.prevAll().filter((_, e) => /Refer[êe]ncias\s+(B[áa]sicas|Complementares)/i.test($(e).text()) && $(e).text().length < 80).first();
        if (ant.length) achou = tipo.test($(ant).text());
        else alvo = alvo.parent();
        if (ant.length) break;
      }
      if (achou) {
        return $(t).find('tr').slice(1).map((_, tr) => {
          const c = $(tr).children('td'); return { tipo: limpa($(c[0]).text()), descricao: limpa($(c[1]).text()) };
        }).get().filter((r) => r.descricao);
      }
    }
    return [];
  };
  return {
    metodologia: campo(/^Metodologia/i), avaliacao: campo(/^Procedimentos de Avalia/i), atendimento: campo(/^Hor[áa]rio de atendimento/i),
    cronograma: cron.map((r) => ({ inicio: r['Início'], fim: r['Fim'], descricao: r['Descrição'] })).filter((r) => r.descricao),
    avaliacoes: aval.map((r) => ({ data: r['Data'], descricao: r['Descrição'] })).filter((r) => r.data),
    basicas: refs(/B[áa]sicas/i), complementares: refs(/Complementares/i),
  };
}

export function parseDatasAvaliacoes(html: string): DataAvaliacao[] {
  const $ = cheerio.load(html);
  return (tabelas($, ['Data', 'Hora', 'Descrição'])[0] ?? []).map((r) => ({ data: r['Data'], hora: r['Hora'], descricao: r['Descrição'] })).filter((r) => r.data);
}
export function parseNoticias(html: string): Noticia[] {
  const $ = cheerio.load(html);
  return (tabelas($, ['Título', 'Data'])[0] ?? []).map((r) => ({ titulo: r['Título'], data: r['Data'] })).filter((r) => r.titulo);
}
export function parseTarefasTurma(html: string): TarefaTurma[] {
  const $ = cheerio.load(html);
  return (tabelas($, ['Título', 'Período de Entrega'])[0] ?? []).map((r) => ({
    titulo: r['Título'], periodo: r['Período de Entrega'], nota: /^sim/i.test(r['Possui Nota'] ?? ''), envios: Number(r['Envios']) || 0,
  })).filter((r) => r.titulo);
}
