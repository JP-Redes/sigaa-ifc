import * as cheerio from 'cheerio';
import { limpa } from './util.js';
import type { DadosPessoais, Programa, SecaoPerfil } from './types.js';


/** Texto com quebras de linha preservadas (<br>, <p>, <li>), sem espaços sobrando. */
function comQuebras($: cheerio.CheerioAPI, el: ReturnType<cheerio.CheerioAPI>): string {
  const c = el.clone();
  c.find('br').replaceWith('\n');
  c.find('p, div, li, tr').each((_, e) => { $(e).append('\n'); });
  return c.text().split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const DOCUMENTO = /^(cpf|rg|t[íi]tulo de eleitor|certificado militar|passaporte|n[úu]mero do documento)/i;
/** Mantém só os 2 últimos dígitos, sem a pontuação: 123.456.789-20 -> *********20 */
export function mascarar(valor: string): string {
  const d = valor.replace(/\D/g, '');
  if (d.length < 4) return valor;
  const fim = d.slice(-2);
  return `${'*'.repeat(Math.max(d.length - 2, 3))}${fim}`;
}

/** "Meus Dados Pessoais": tabela de pares "Rótulo:" valor, com linhas de uma célula como títulos de seção. */
export function parseDadosPessoais(html: string): DadosPessoais {
  const $ = cheerio.load(html);
  const tab = $('table.formulario').filter((_, t) => $(t).find('tr').length > 5).first();
  const secoes: SecaoPerfil[] = [];
  let atual: SecaoPerfil = { titulo: 'Dados gerais', campos: [] };
  tab.find('tr').each((_, tr) => {
    const cel = $(tr).children('td, th').get().map((c) => limpa($(c).text()));
    if (!cel.some(Boolean)) return;
    if (cel.filter(Boolean).length === 1 && !cel[0].endsWith(':')) {
      if (atual.campos.length) secoes.push(atual);
      atual = { titulo: cel[0], campos: [] };
      return;
    }
    for (let i = 0; i < cel.length; i++) {
      if (!cel[i].endsWith(':')) continue;
      const rotulo = cel[i].slice(0, -1).trim();
      let valor = cel[i + 1] && !cel[i + 1].endsWith(':') ? cel[i + 1] : '';
      if (!valor || /^\(clique/i.test(valor)) continue; // campos vazios e dicas não entram
      if (DOCUMENTO.test(rotulo)) valor = mascarar(valor);
      atual.campos.push({ rotulo, valor });
    }
  });
  if (atual.campos.length) secoes.push(atual);
  return { secoes };
}

/** "Visualizar Programa" (relatório da turma): componente, carga horária, ementa, objetivos, conteúdo. */
export function parsePrograma(html: string): Programa {
  const $ = cheerio.load(html);
  const campo = (re: RegExp) => {
    const th = $('th').filter((_, e) => re.test(limpa($(e).text()))).first();
    const v = comQuebras($, th.next('td'));
    return v || undefined;
  };
  const periodo = limpa($('body').text()).match(/Ano-Per[íi]odo:\s*(\d{4}\.\d)/i)?.[1];
  return {
    componente: campo(/^Componente Curricular/i), cargaHoraria: campo(/^Carga Hor[áa]ria/i), unidade: campo(/^Unidade Respons[áa]vel/i),
    tipo: campo(/^Tipo do Componente/i), modalidade: campo(/^Modalidade/i), periodo,
    ementa: campo(/^Ementa/i), objetivos: campo(/^Objetivos/i), conteudo: campo(/^Conte[úu]do/i),
  };
}

/**
 * Relatórios do SIGAA (comprovante etc.) viram HTML autônomo para o app imprimir em PDF no aparelho:
 * sem scripts, formulários, imagens, links ou referências externas.
 */
/**
 * CSS sem nada que busque recurso de fora (imagens, fontes, outras folhas de estilo).
 * Os escapes de CSS são decodificados antes ("u\72l(" é "url("): senão o url( passaria pelas regex.
 */
const semEscapes = (css: string) => css
  .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h: string) => { const n = parseInt(h, 16); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; })
  .replace(/\\([\s\S])/g, '$1').replace(/\\/g, '');
const semRecursos = (css: string) => semEscapes(css).replace(/@import[^;]*;?/gi, '').replace(/url\s*\([^)]*\)/gi, 'none').replace(/expression\s*\(/gi, '(');

export function sanitizarRelatorio(html: string): string {
  const $ = cheerio.load(html);
  $('script, link, iframe, frame, object, embed, form, noscript, base, meta, img, svg, video, audio, input, button, select, textarea').remove();
  $('*').each((_, e) => {
    const el = $(e);
    for (const nome of Object.keys((e as unknown as { attribs: Record<string, string> }).attribs ?? {})) {
      // on*, links e atributos que carregam recursos externos (background, srcset, poster, xlink:href…)
      if (/^on/i.test(nome) || /^(href|src|srcset|action|formaction|background|poster|lowsrc|dynsrc|data|xlink:href|ping)$/i.test(nome)) el.removeAttr(nome);
    }
    const estilo = el.attr('style');
    if (estilo) el.attr('style', semRecursos(estilo));
  });
  const estilos = $('style').map((_, s) => semRecursos($(s).text())).get().join('\n').replace(/<\/style/gi, '');
  $('style').remove();
  const corpo = ($('#conteudo').length ? $('#conteudo') : $('body')).html() ?? '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:12px;color:#000}table{border-collapse:collapse;width:100%}${estilos}</style></head><body>${corpo}</body></html>`;
}
