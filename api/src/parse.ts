import * as cheerio from 'cheerio';
import { parseFoto } from './parse-turma.js';
import { HOST_SIGAA, limpa, carregarHtml } from './util.js';
import { Aluno, Andamento, Avaliacoes, Dados, Disciplina, Frequencia, ItemTopico, Novidade, Periodo, Tarefa, Topico, Turma } from './types.js';

const DIAS: Record<string, Turma['diaSemana']> = { '2': 'Seg', '3': 'Ter', '4': 'Qua', '5': 'Qui', '6': 'Sex', '7': 'Sáb' };
const TURNOS: Record<string, string> = { M: 'manhã', T: 'tarde', N: 'noite' };
const CORES = ['#0E7C86', '#17713D', '#12301F', '#8A5A00', '#4B3FA0', '#A23B72'];

const pega = (txt: string, re: RegExp) => limpa(txt.match(re)?.[1] ?? '');
const chave = (s: string) => limpa(s).toUpperCase();
const slug = (s: string) => chave(s).normalize('NFD').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
// Preposições só no meio do nome; lookarounds porque \b não reconhece letras acentuadas ("À", "Às").
export const titulo = (s: string) =>
  s.toLowerCase().replace(/(^|\s|–|-)(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/(?<=\s)(Da|De|Do|Das|Dos|E|Em|Ao|À|Às)(?=\s)/gu, (m) => m.toLowerCase())
    .replace(/\bIot\b/g, 'IoT').replace(/\b(Ii|Iii)\b/g, (m) => m.toUpperCase());

/**
 * "3N1234 7N12" -> { dias: "Ter e Sáb noite", diaSemana: "Ter" }
 * Turnos diferentes ficam separados: "2M12 4T34" -> "Seg manhã · Qua tarde".
 */
export function parseHorario(codigos: string[]) {
  const porTurno = new Map<string, Turma['diaSemana'][]>();
  let primeiro: Turma['diaSemana'] | undefined;
  for (const c of codigos) {
    const m = c.match(/^([2-7]+)([MTN])\d+$/);
    if (!m) continue;
    const turno = TURNOS[m[2]];
    const dias = porTurno.get(turno) ?? [];
    for (const d of m[1]) {
      primeiro ??= DIAS[d];
      if (!dias.includes(DIAS[d])) dias.push(DIAS[d]);
    }
    porTurno.set(turno, dias);
  }
  if (!primeiro) return { dias: '', diaSemana: 'Seg' as const };
  return { dias: [...porTurno].map(([turno, dias]) => `${dias.join(' e ')} ${turno}`).join(' · '), diaSemana: primeiro };
}

const HORARIO = /\b[2-7]+[MTN]\d+\b/;

/** Id curto, legível e único na lista: repetido ganha "-t2", "-t3"… e sempre cabe nos 80 caracteres que a API aceita. */
function idUnico(base: string, usados: Set<string>): string {
  const b = base.slice(0, 74) || 'turma';
  let id = b;
  for (let k = 2; usados.has(id); k++) id = `${b}-t${k}`;
  usados.add(id);
  return id;
}

/**
 * Linhas de turma do portal: <tr> com <td class="descricao"> (nome no <a>) e um código de horário em outra célula.
 * Turma sem horário (TCC, EAD) também conta, se tiver o link de abrir e as duas células td.info (local e horário).
 * Os ids saem daqui tanto para montar as turmas quanto para achar o link certo ao abrir uma delas.
 */
export function turmasDoPortal($: cheerio.CheerioAPI) {
  const usados = new Set<string>();
  return $('tr').toArray().flatMap((tr) => {
    const tds = $(tr).children('td').toArray();
    const desc = tds.find((td) => $(td).hasClass('descricao'));
    if (!desc) return [];
    const link = $(desc).find('a').first();
    const nome = limpa(link.text());
    let i = tds.findIndex((td) => td !== desc && HORARIO.test($(td).text()));
    if (i < 0 && /jsfcljs/.test(link.attr('onclick') ?? '')) {
      const info = tds.filter((td) => $(td).hasClass('info'));
      if (info.length >= 2) i = tds.indexOf(info[1]);
    }
    if (!nome || i < 1) return [];
    return [{ id: idUnico(slug(nome), usados), nome, link, tds, i }];
  });
}

const nota = (s: string) => { const v = limpa(s); return v === '--' ? '' : v; };

const SEMESTRE_TXT = /\b\d{4}\.\d\b/g;
const ultimoSemestre = (txt: string) => txt.match(SEMESTRE_TXT)?.at(-1);

/**
 * Página "Relatório de Notas do Aluno(a)": uma table.tabelaRelatorio por semestre (a primeira é a atual).
 * O semestre de cada tabela é o da legenda dela ou, sem legenda, o último "AAAA.N" escrito antes dela;
 * outros semestres soltos na página ("Entrada: 2025.1") não deslocam os rótulos.
 */
export function parseNotas(html: string): Periodo[] {
  const $ = carregarHtml(html);
  const periodos: Periodo[] = [];
  const inicios = [...html.matchAll(/<table\b[^>]*\btabelaRelatorio\b/gi)].map((m) => m.index);
  const antesDa = (i: number) => {
    if (inicios[i] === undefined) return undefined;
    const trecho = html.slice(i > 0 ? inicios[i - 1] : 0, inicios[i]).replace(/<[^>]*>/g, ' ');
    return ultimoSemestre(trecho);
  };
  $('table.tabelaRelatorio').each((i, t) => {
    const disciplinas: Disciplina[] = [];
    $(t).find('tr').each((_, tr) => {
      const c = $(tr).children('td');
      if (c.length < 8) return;
      disciplinas.push({
        codigo: limpa($(c[0]).text()), nome: titulo(limpa($(c[1]).text())),
        u1: nota($(c[2]).text()), u2: nota($(c[3]).text()), rec: nota($(c[4]).text()),
        resultado: nota($(c[5]).text()), faltas: nota($(c[6]).text()), situacao: nota($(c[7]).text()),
      });
    });
    const legenda = ultimoSemestre(limpa($(t).find('caption').text() || $(t).find('tr').first().text()));
    periodos.push({ semestre: legenda ?? antesDa(i) ?? `[período ${i + 1}]`, disciplinas });
  });
  return periodos;
}

export function parsePortal(html: string, historico: Periodo[] = []): Dados {
  const $ = carregarHtml(html);
  const texto = limpa($('body').text());

  const aluno: Aluno = {
    nome: titulo(pega(texto, /Meus Dados Pessoais\s+(.+?)\s+Organização Didática/i)) || '[nome não encontrado]',
    matricula: pega(texto, /Matrícula:\s*(\d+)/i),
    curso: titulo(pega(texto, /Curso:\s*(.+?)\s*(?:\/|Nível:)/i)),
    campus: titulo(pega(texto, /(CAMPUS [A-ZÀ-Ú ]+?)\s*\(/i)),
    nivel: titulo(pega(texto, /Nível:\s*(\S+)/i)),
    status: titulo(pega(texto, /Status:\s*(\S+)/i)),
    entrada: pega(texto, /Entrada:\s*([\d.]+)/i),
    mc: pega(texto, /\bMC:\s*([\d.,]+)/).replace('.', ','),
    ira: pega(texto, /\bIRA:\s*([\d.,]+)/).replace('.', ','),
    semestre: pega(texto, /Semestre atual:\s*([\d.]+)/i),
    integralizado: pega(texto, /(\d+)%\s*Integralizado/i),
    chPendente: String(
      ['Obrigatória', 'Optativa', 'Complementar'].reduce(
        (soma, k) => soma + Number(pega(texto, new RegExp(`CH\\. ${k} Pendente\\s+(\\d+)`, 'i')) || 0), 0),
    ),
  };

  // --- turmas: <tr> com <td class="descricao"> (nome em <a>), depois local e horário em <td class="info"> ---
  const turmas: Turma[] = [];
  const chaves = new Map<string, Turma>();
  for (const { id, nome: nomeTurma, tds, i } of turmasDoPortal($)) {
    const horarioTxt = limpa($(tds[i]).text());
    const codigos = horarioTxt.match(new RegExp(HORARIO, 'g')) ?? [];
    const periodo = horarioTxt.match(/\((\d{2}\/\d{2})\/\d{4}\s*-\s*(\d{2}\/\d{2})\/\d{4}\)/);
    const { dias, diaSemana } = parseHorario(codigos);
    const t: Turma = {
      id, nome: titulo(nomeTurma), codigo: codigos.join(' · '), dias, diaSemana,
      local: limpa($(tds[i - 1]).text()), periodo: periodo ? `${periodo[1]} – ${periodo[2]}` : '',
      cor: CORES[turmas.length % CORES.length],
    };
    turmas.push(t);
    if (!chaves.has(chave(nomeTurma))) chaves.set(chave(nomeTurma), t);
  }

  // --- avisos: div.rotator, uma <table> por aviso (linha 1: "data - TURMA (semestre)"; linha 2: texto) ---
  $('div.rotator table').each((_, tb) => {
    const linhas = $(tb).find('tr');
    const cab = limpa($(linhas[0]).text()).match(/^(\d{2}\/\d{2})\/\d{4}\s*-\s*(.+?)\s*\(\d{4}\.\d\)$/);
    const msg = limpa($(linhas[1]).text());
    const t = cab && chaves.get(chave(cab[2]));
    if (cab && t && msg && !t.aviso) t.aviso = { data: cab[1], texto: msg };
  });

  // --- notas do semestre atual, coladas nas turmas ---
  // No começo do semestre o relatório pode ainda não ter a tabela dele: a primeira seria a do semestre passado.
  const primeira = historico[0];
  const doAtual = historico.find((p) => p.semestre === aluno.semestre)
    ?? (aluno.semestre && primeira && ultimoSemestre(primeira.semestre) ? undefined : primeira);
  const atual = doAtual?.disciplinas ?? [];
  for (const d of atual) {
    const t = chaves.get(chave(d.nome)) ?? turmas.find((x) => chave(x.nome) === chave(d.nome));
    if (t) t.notas = { u1: d.u1, u2: d.u2, rec: d.rec, resultado: d.resultado, faltas: d.faltas, situacao: d.situacao };
  }

  // --- minhas atividades: #avaliacao-portal; linhas de 3 células [ícone, data, atividade] ---
  const tarefas: Tarefa[] = [];
  const linhas = $('#avaliacao-portal tr').length ? $('#avaliacao-portal tr') : $('tr');
  linhas.each((_, tr) => {
    const tds = $(tr).children('td');
    if (tds.length < 2) return;
    const m = limpa($(tds[tds.length - 2]).text()).match(/^(\d{2}\/\d{2})\/\d{4}(?:\s+(\d{2}:\d{2}))?(?:\s*\(.*\))?$/);
    if (!m) return;
    const bloco = $(tds[tds.length - 1]);
    const full = limpa(bloco.text());
    const rotulo = limpa(bloco.find('strong').first().text()); // "Tarefa:" / "Avaliação:"
    let turmaNome = '', tipo = '', nome = '';
    if (rotulo && full.includes(rotulo)) {
      const i = full.indexOf(rotulo);
      turmaNome = limpa(full.slice(0, i));
      tipo = rotulo.replace(/:$/, '');
      nome = limpa(full.slice(i + rotulo.length));
    } else {
      const d = full.match(/^(.+?)\s+([A-Za-zÀ-ú]+):\s*(.+)$/);
      if (!d) return;
      [, turmaNome, tipo, nome] = d;
    }
    if (!turmaNome || !nome) return;
    const t = chaves.get(chave(turmaNome));
    tarefas.push({
      id: `a${tarefas.length + 1}`, turmaId: t?.id ?? '', turma: titulo(turmaNome),
      tipo, nome, prazo: m[2] ? `${m[1]} ${m[2]}` : m[1],
    });
  });

  aluno.foto = parseFoto($('img[src*="verFoto"]').first().attr('src'));
  return { aluno, turmas, tarefas, historico };
}

/** Uma turma da página "Ver turmas anteriores"; `onclick` é o link do SIGAA para abrir a turma virtual (fica só no servidor). */
export type TurmaListada = { semestre: string; componente: string; turma: Turma; onclick?: string };

/**
 * Página "Ver turmas anteriores" (/sigaa/portais/discente/turmas.jsf): table.listagem com uma linha td.periodo por
 * semestre ("2026.1") e, abaixo, uma linha por turma: [CÓDIGO - NOME, turma, CH, horário (datas), link "Acessar Turma Virtual"].
 * As notas vêm do histórico (relatório de notas), casadas pelo código do componente ou pelo nome.
 */
export function parseTurmasAnteriores(html: string, historico: Periodo[] = []): TurmaListada[] {
  const $ = carregarHtml(html);
  const out: TurmaListada[] = [];
  const usados = new Set<string>();
  let semestre = '';
  let n = 0;
  $('table.listagem tr').each((_, tr) => {
    const per = $(tr).children('td.periodo');
    if (per.length) { semestre = limpa(per.text()).match(/\d{4}\.\d/)?.[0] ?? ''; n = 0; return; }
    const tds = $(tr).children('td');
    if (!semestre || tds.length < 4) return;
    const disc = limpa($(tds[0]).text());
    const m = disc.match(/^([A-Z0-9.]+)\s*-\s*(.+)$/i);
    const componente = m ? m[1] : '';
    const nomeBruto = m ? m[2] : disc;
    if (!nomeBruto) return;
    const horarioTxt = limpa($(tds[3]).text());
    const codigos = horarioTxt.match(/\b[2-7]+[MTN]\d+\b/g) ?? [];
    const periodo = horarioTxt.match(/\((\d{2}\/\d{2})\/\d{4}\s*-\s*(\d{2}\/\d{2})\/\d{4}\)/);
    const { dias, diaSemana } = parseHorario(codigos);
    // id estável e legível: nome + semestre ("banco-de-dados-2026-1")
    const id = idUnico(`${slug(nomeBruto)}-${semestre.replace('.', '-')}`, usados);
    const turma: Turma = {
      id, nome: titulo(nomeBruto), codigo: codigos.join(' · '), dias, diaSemana, local: '',
      periodo: periodo ? `${periodo[1]} – ${periodo[2]}` : '', cor: CORES[n++ % CORES.length],
    };
    const onclick = $(tr).find('a[title="Acessar Turma Virtual"]').attr('onclick') ?? $(tr).find('a[onclick*="frontEndIdTurma"]').attr('onclick');
    out.push({ semestre, componente, turma, ...(onclick ? { onclick } : {}) });
  });
  return comNotas(out, historico);
}

/** Cola nas turmas as notas do histórico, sem alterar a lista recebida (que fica em cache na sessão). */
export function comNotas(lista: TurmaListada[], historico: Periodo[]): TurmaListada[] {
  return lista.map((x) => {
    const d = historico.find((p) => p.semestre === x.semestre)?.disciplinas
      // pelo código do componente; o nome só vale quando falta código (duas turmas podem ter o mesmo nome)
      .find((y) => (x.componente && y.codigo ? y.codigo.toUpperCase() === x.componente.toUpperCase() : chave(y.nome) === chave(x.turma.nome)));
    return d ? { ...x, turma: { ...x.turma, notas: { u1: d.u1, u2: d.u2, rec: d.rec, resultado: d.resultado, faltas: d.faltas, situacao: d.situacao } } } : x;
  });
}

/**
 * Turmas do semestre atual que já encerraram: o SIGAA tira a turma do portal assim que ela acaba (mesmo com
 * outras matérias ainda correndo) e ela só continua em "Ver turmas anteriores". Lá também aparecem as turmas
 * ainda em andamento, então fica de fora tudo o que o portal ainda mostra (comparado pelo nome).
 */
export function turmasEncerradas(portal: Turma[], lista: TurmaListada[], semestre: string): TurmaListada[] {
  if (!semestre) return [];
  const ativas = new Set(portal.map((t) => chave(t.nome)));
  return lista
    .filter((x) => x.semestre === semestre && !ativas.has(chave(x.turma.nome)))
    .map((x) => ({ ...x, turma: { ...x.turma, encerrada: true } }));
}

/** "Mapa de Frequências" da turma virtual. */
export function parseFrequencia(html: string): Frequencia | null {
  const $ = carregarHtml(html);
  const texto = limpa($('body').text());
  const dias: Frequencia['dias'] = [];
  $('tr').each((_, tr) => {
    const tds = $(tr).children('td');
    if (tds.length !== 2) return;
    const d = limpa($(tds[0]).text());
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(d)) return;
    const situacao = limpa($(tds[1]).text());
    dias.push({ data: d.slice(0, 5), situacao, faltas: Number(situacao.match(/(\d+)\s*Falta/i)?.[1] ?? 0) });
  });
  const f: Frequencia = {
    presencas: pega(texto, /Presenças Registradas:\s*(\d+)/i),
    aulasRegistradas: pega(texto, /Número de Aulas com Registro de Frequência:\s*(\d+)/i),
    pctRegistradas: pega(texto, /Aulas com Registro de Frequência:\s*([\d.,]+)%/i),
    aulasCH: pega(texto, /definidas pela CH do Componente:\s*(\d+)/i),
    pctCH: pega(texto, /em relação a CH:\s*([\d.,]+)%/i),
    dias,
  };
  return dias.length || f.aulasCH ? f : null;
}

/** "Ver Notas" da turma: colunas AV1 AV2 AV3 Nota | Reposição | Resultado | Faltas | Sit. */
export function parseNotasTurma(html: string): Avaliacoes | null {
  const $ = carregarHtml(html);
  let out: Avaliacoes | null = null;
  $('tr').each((_, tr) => {
    const tds = $(tr).children('td');
    if (out || tds.length < 10 || !/^\d{8,}$/.test(limpa($(tds[0]).text()))) return;
    const v = (i: number) => nota($(tds[i]).text());
    out = { av1: v(2), av2: v(3), av3: v(4), nota: v(5), reposicao: v(6) };
  });
  return out;
}

/** Barra lateral da turma virtual: "Aulas (Ministradas/Total): 76 / 72 106%". */
export function parseAndamento(html: string): Andamento | null {
  const texto = limpa(carregarHtml(html)('body').text());
  const m = texto.match(/Aulas \(Ministradas\/Total\):\s*(\d+)\s*\/\s*(\d+)\s*(\d+)%/i);
  return m ? { ministradas: m[1], total: m[2], pct: m[3] } : null;
}

const ehDoSigaa = (href: string) => { try { return new URL(href).host === HOST_SIGAA; } catch { return false; } };

// "5. HTTP (02/09/2026 - 02/09/2026)" e "17 - Avaliação 03 (03/12/2026 - 03/12/2026)": a numeração sai do título.
// Aviso de aula cancelada vem com uma data só: "Não Haverá Aula (15/12/2026)".
const CAB_TOPICO = /^(?:\d+\s*[.\-–]\s*)?(.+?)\s*\((\d{2}\/\d{2})\/\d{4}(?:\s*-\s*(\d{2}\/\d{2})\/\d{4})?\)$/;
/** Cada material fica num div.item (link + div.descricao-item): o texto dele vai com o item, não com o tópico. */
const FORA_DO_TEXTO = '.item, .itemMenu, #menu, #menuLateral';
const MAX_DESCRICAO = 2000;
const BLOCO = /^(p|div|br|li|ul|ol|tr|td|table|h[1-6]|blockquote|pre|hr|center)$/i;

/** Junta espaços dentro das linhas, tira linhas vazias repetidas e limita o tamanho. */
function textoComLinhas(bruto: string): string {
  const t = bruto.split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n').replace(/\n{2,}/g, '\n').trim();
  return t.length > MAX_DESCRICAO ? `${t.slice(0, MAX_DESCRICAO - 1).trimEnd()}…` : t;
}

/**
 * O que o professor escreveu em cada tópico: o texto que vem depois do cabeçalho e antes do próximo, em ordem de
 * documento, sem os links (que já viram itens) nem o menu. As quebras de bloco (<p>, <br>, <li>…) viram linhas.
 * Só olha dentro do menor elemento que contém todos os cabeçalhos, para não pegar o rodapé ou a barra lateral.
 */
function descricoesDosTopicos($: cheerio.CheerioAPI, cabs: No[]): string[] {
  const textos = cabs.map(() => '');
  const indice = new Map(cabs.map((c, i) => [c, i]));
  const raiz = menorAncestralComum(cabs);
  let atual = -1;
  const visitar = (no: ReturnType<cheerio.CheerioAPI>[number]) => {
    if (no.type === 'text') { if (atual >= 0) textos[atual] += $(no).text(); return; }
    if (no.type !== 'tag') return; // comentários, scripts e estilos não entram
    const k = indice.get(no);
    if (k !== undefined) { atual = k; return; } // o cabeçalho em si não faz parte do texto
    const nome = 'name' in no ? String(no.name) : '';
    if (/^(a|script|style|noscript)$/i.test(nome) || $(no).is(FORA_DO_TEXTO)) return;
    const bloco = BLOCO.test(nome);
    if (bloco && atual >= 0) textos[atual] += '\n';
    for (const f of $(no).contents().toArray()) visitar(f);
    if (bloco && atual >= 0) textos[atual] += '\n';
  };
  for (const f of $(raiz).contents().toArray()) visitar(f);
  return textos.map(textoComLinhas);
}

/** `temArquivo`: o link traz o id de um material da turma (baixável mesmo sem extensão no título). */
function tipoItem(titulo: string, href: string, temArquivo: boolean, ehTarefa: boolean): ItemTopico['tipo'] {
  if (ehTarefa) return 'tarefa';
  if (temArquivo) return 'arquivo';
  if (/\(Link Externo\)/i.test(titulo) || /^https?:\/\//i.test(href)) return /v[ií]deo/i.test(titulo) ? 'video' : 'link';
  if (/v[ií]deo/i.test(titulo)) return 'video';
  if (/\.(pdf|docx?|pptx?|xlsx?|odt|ods|odp|zip|rar|7z|txt|csv|mp4|mov|webm|m4v|png|jpe?g|gif|webp)$/i.test(titulo)) return 'arquivo';
  return 'outro';
}

type No = ReturnType<cheerio.CheerioAPI>[number];
/** Limites do que se lê de uma turma virtual (um semestre real fica bem abaixo disso). */
const MAX_TOPICOS = 500;
const MAX_ITENS = 2000;
/** Cabeçalho de tópico é curto: elemento com mais texto que isso nunca é cabeçalho. */
const MAX_TEXTO_CAB = 400;

/**
 * O mesmo que $(el).text() para cada elemento, numa passada só de baixo para cima, mas só para os elementos de
 * texto curto: os de texto longo (e todos os seus ancestrais) ficam null, sem montar strings grandes. Assim achar
 * os cabeçalhos custa tempo linear no tamanho da página, mesmo com milhares de elementos aninhados.
 */
function textosCurtos(todos: No[]): Map<No, string | null> {
  const m = new Map<No, string | null>();
  const teto = MAX_TEXTO_CAB * 4; // folga para espaços e quebras de linha que o limpa() junta
  for (let i = todos.length - 1; i >= 0; i--) { // ordem de documento invertida: filhos antes dos pais
    const el = todos[i];
    let t: string | null = '';
    for (const f of ('children' in el ? el.children : []) as No[]) {
      let parte: string | null;
      if (f.type === 'text') parte = (f as unknown as { data: string }).data;
      else if (m.has(f)) parte = m.get(f)!;
      else continue; // comentários
      if (parte === null || t.length + parte.length > teto) { t = null; break; }
      t += parte;
    }
    m.set(el, t);
  }
  return m;
}

/** Menor elemento que contém (ou é) todos os nós da lista. Linear: cada ancestral é visitado uma vez só. */
function menorAncestralComum(nos: No[]): No {
  const cadeia: No[] = [];
  for (let x: No | null = nos[0].parent ?? nos[0]; x; x = x.parent as No | null) cadeia.push(x);
  const pos = new Map<No, number>(cadeia.map((n, i) => [n, i]));
  let max = 0;
  for (const c of nos) {
    const caminho: No[] = [];
    let x: No | null = c;
    while (x && !pos.has(x)) { caminho.push(x); x = x.parent as No | null; }
    if (!x) return cadeia[cadeia.length - 1];
    const p = pos.get(x)!;
    for (const y of caminho) pos.set(y, p); // quem passar por aqui chega no mesmo ancestral
    if (p > max) max = p;
  }
  return cadeia[max];
}

/** Um link da turma virtual vira item do tópico (ou undefined, se for o rodapé com a versão do SIGAA). */
function itemDoLink($: cheerio.CheerioAPI, a: No): ItemTopico | undefined {
  const bruto = limpa($(a).text());
  if (!bruto || /^v?\d+(\.\d+){2,}$/.test(bruto)) return undefined; // ignora o rodapé (versão do SIGAA)
  const href = $(a).attr('href') ?? '';
  const onclick = $(a).attr('onclick') ?? '';
  const arquivo = idArquivo(onclick);
  const externo = /^https?:\/\//i.test(href) && !ehDoSigaa(href);
  // tarefa: o link abre o envio da tarefa no SIGAA, não baixa nada ("idEnviarMaterialTarefa")
  const ehTarefa = /Tarefa/.test(`${$(a).attr('id') ?? ''} ${onclick}`);
  const tipo = tipoItem(bruto, href, !!arquivo, ehTarefa);
  const descricao = descricaoItem(limpa($(a).closest('.item').find('.descricao-item').first().text()));
  return {
    titulo: bruto.replace(/\s*\(Link Externo\)\s*$/i, ''),
    tipo,
    ...(descricao ? { descricao } : {}),
    ...(externo ? { url: href } : {}),
    ...(tipo === 'arquivo' && arquivo ? { arquivo } : {}),
  };
}

/**
 * Página inicial da turma virtual: tópicos de aula ("5. HTTP (02/09/2026 - 02/09/2026)"), o texto que o professor
 * escreveu em cada um e os materiais postados dentro dele. Não depende de classes CSS: acha os cabeçalhos pelo texto
 * e agrupa o que vem depois de cada um, em ordem de documento.
 *
 * Tudo em tempo linear (o conteúdo é escrito por professores e chega a 5 MB): o texto dos elementos é calculado
 * uma vez só, e os links são distribuídos entre os tópicos numa passada só, em ordem de documento.
 */
export function parseConteudoTurma(html: string): Topico[] {
  const $ = carregarHtml(html);
  const todos = $('*').toArray();
  const textos = textosCurtos(todos);
  const ehCab = new Set<No>();
  for (const el of todos) {
    const t = textos.get(el);
    if (t == null) continue;
    const l = limpa(t);
    if (l.length <= MAX_TEXTO_CAB && CAB_TOPICO.test(l)) ehCab.add(el);
  }
  // o cabeçalho é o elemento mais de dentro que casa (não o div que o envolve), e nunca um link
  const cabsTodos: No[] = [];
  for (const el of todos) {
    if (cabsTodos.length > MAX_TOPICOS) break;
    if (ehCab.has(el) && !$(el).children().toArray().some((c) => ehCab.has(c)) && !$(el).closest('a').length) cabsTodos.push(el);
  }
  if (!cabsTodos.length) return [];
  // um a mais que o limite: o seguinte só marca onde o último tópico termina
  const cabs = cabsTodos.slice(0, MAX_TOPICOS);
  const ordem = new Map(todos.map((el, i) => [el, i]));
  const indices = cabsTodos.map((c) => ordem.get(c)!);
  const descricoes = descricoesDosTopicos($, cabsTodos);

  const itens: ItemTopico[][] = cabs.map(() => []);
  let k = -1;
  let total = 0;
  for (const a of $('a').toArray()) {
    const pos = ordem.get(a)!;
    while (k + 1 < indices.length && indices[k + 1] < pos) k++;
    if (k < 0) continue; // antes do primeiro tópico
    if (k >= cabs.length || total >= MAX_ITENS) break; // depois do último tópico lido
    if ($(a).closest('.itemMenu, #menu, #menuLateral').length || $(a).find('.itemMenu').length) continue;
    const item = itemDoLink($, a);
    if (item) { itens[k].push(item); total++; }
  }

  return cabs.map((c, i) => {
    const m = limpa(textos.get(c)!).match(CAB_TOPICO)!;
    return { titulo: limpa(m[1]), inicio: m[2], fim: m[3] ?? m[2], ...(descricoes[i] ? { descricao: descricoes[i] } : {}), itens: itens[i] };
  });
}

const hora = (h: string, m: string) => `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
/**
 * Texto que acompanha um material. O prazo da tarefa vem como "Inicia em 30/11/2026 às 0h 0 e finaliza em
 * 30/11/2026 às 23h 59" e vira "30/11/2026 às 00:00 até 30/11/2026 às 23:59".
 */
function descricaoItem(txt: string): string | undefined {
  if (!txt) return undefined;
  const p = txt.match(/^Inicia em (\d{2}\/\d{2}\/\d{4}) às (\d{1,2})h\s*(\d{1,2}) e finaliza em (\d{2}\/\d{2}\/\d{4}) às (\d{1,2})h\s*(\d{1,2})$/i);
  if (p) return `${p[1]} às ${hora(p[2], p[3])} até ${p[4]} às ${hora(p[5], p[6])}`;
  return txt.length > 500 ? `${txt.slice(0, 499).trimEnd()}…` : txt;
}

/** Id do arquivo num link da lista de materiais: jsfcljs(formAva, {..., 'id':'HEX'}). */
export function idArquivo(onclick: string): string | undefined {
  if (!/formAva/.test(onclick) || !/listaMateriais/.test(onclick)) return undefined;
  return onclick.match(/'id'\s*:\s*'([A-Za-z0-9]{8,64})'/)?.[1];
}

/** Página "Participantes": tabela.participantes logo depois da legenda "Docentes (N)", nome em strong > a. */
export function parseProfessores(html: string): string[] {
  const $ = carregarHtml(html);
  const leg = $('legend').filter((_, e) => /^(docentes?|professor(es)?)\s*(\(\d+\))?$/i.test(limpa($(e).text()))).first();
  if (!leg.length) return [];
  const nomes: string[] = [];
  let tab = leg.closest('fieldset').nextAll('table').first();
  if (!tab.length) tab = leg.closest('fieldset').find('table').first();
  tab.find('strong a, strong').each((_, e) => {
    const t = limpa($(e).text());
    if (t && !nomes.includes(t) && !$(e).find('a').length) nomes.push(t);
  });
  return nomes;
}

/** Barra lateral "Atividades": "28/10 Novo conteúdo adicionado", "14/10 Novo Tópico de Aula: ...". */
export function parseNovidades(html: string): Novidade[] {
  const texto = limpa(carregarHtml(html)('body').text());
  // Procura o começo e o fim do bloco separadamente (sem uma regex com .+? sobre a página toda, que fica
  // quadrática quando "Atividades" se repete sem um "Avaliações" depois).
  const ini = texto.match(/\bAtividades\s+(?=\d{2}\/\d{2}\s)/);
  if (!ini || ini.index === undefined) return [];
  const resto = texto.slice(ini.index + ini[0].length);
  const fim = resto.search(/\s+Avaliações\b/);
  const bloco = fim > 0 ? resto.slice(0, Math.min(fim, 20_000)) : '';
  return bloco.split(/(?=\b\d{2}\/\d{2}\s)/).map((x) => limpa(x)).filter(Boolean)
    .map((x) => ({ data: x.slice(0, 5), texto: x.slice(6) })).filter((x) => x.texto);
}
