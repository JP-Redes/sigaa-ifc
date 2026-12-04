// Lógica pura da agenda (sem React nem Expo), para poder ser testada com `node --test`.
export type TipoMarcacao = 'prova' | 'trabalho' | 'lembrete' | 'outro';
export type Marcacao = { id: string; titulo: string; data: string; hora?: string; tipo: TipoMarcacao; turmaId?: string; feito: boolean };

export const TIPOS: { id: TipoMarcacao; label: string }[] = [
  { id: 'lembrete', label: 'Lembrete' }, { id: 'prova', label: 'Prova' }, { id: 'trabalho', label: 'Trabalho' }, { id: 'outro', label: 'Outro' },
];
export const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MAX_MARCACOES = 500;

const dois = (n: number) => String(n).padStart(2, '0');
/** Data local como "AAAA-MM-DD" (nunca via UTC, para não virar o dia à noite). */
export const iso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
export const deIso = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const somarDias = (d: Date, n: number) => { const r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); return r; };
/** Segunda-feira da semana de `d`. */
export const inicioSemana = (d: Date) => somarDias(d, -((d.getDay() + 6) % 7));
export const dm = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;

/** "Ter e Sáb noite" -> [2, 6] (getDay: Dom=0). */
export function diasDaTurma(dias: string): number[] {
  const achados = [...dias.matchAll(/\b(Dom|Seg|Ter|Qua|Qui|Sex|Sáb)\b/g)].map((m) => DIAS_SEMANA.indexOf(m[1]));
  return [...new Set(achados)];
}
export const turnoDaTurma = (dias: string) => dias.match(/(manhã|tarde|noite)/i)?.[1]?.toLowerCase() ?? '';

/** Turno da aula num dia: "Seg manhã · Qua tarde" na quarta -> "tarde" (getDay: Dom=0). */
export function turnoNoDia(dias: string, dia: number): string {
  const grupo = dias.split(' · ').find((g) => diasDaTurma(g).includes(dia));
  return turnoDaTurma(grupo ?? dias);
}

/**
 * A turma tem aula nesta data? Fora do período dela ("03/08 – 18/12", sem ano) não tem: férias e semestre encerrado.
 * Sem período conhecido, vale qualquer data.
 */
export function noPeriodo(periodo: string, d: Date): boolean {
  const m = periodo.match(/(\d{2})\/(\d{2})\D+(\d{2})\/(\d{2})/);
  if (!m) return true;
  const ini = Number(m[2]) * 100 + Number(m[1]), fim = Number(m[4]) * 100 + Number(m[3]);
  const x = (d.getMonth() + 1) * 100 + d.getDate();
  return ini <= fim ? x >= ini && x <= fim : x >= ini || x <= fim; // período que vira o ano (ex.: 01/12 – 28/02)
}

/** Turmas com aula nesta data: o dia da semana bate e a data está dentro do período da turma. */
export const temAulaNoDia = (t: { dias: string; periodo: string }, d: Date) => diasDaTurma(t.dias).includes(d.getDay()) && noPeriodo(t.periodo, d);

/** O prazo do SIGAA vem como "30/11 23:59", "01/12" ou "30/11/2026"; compara dia e mês (e o ano, se vier). */
export function prazoNoDia(prazo: string, d: Date): boolean {
  const m = prazo.match(/(\d{2})\/(\d{2})(?:\/(\d{2,4}))?/);
  if (!m) return false;
  if (Number(m[1]) !== d.getDate() || Number(m[2]) !== d.getMonth() + 1) return false;
  if (!m[3]) return true;
  const ano = Number(m[3]);
  return (ano < 100 ? 2000 + ano : ano) === d.getFullYear();
}

export const horaValida = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
/** Aceita "1930", "19:30", "19h30", "9:5" etc. e devolve "HH:MM" (ou undefined se não der). */
export function normalizarHora(txt: string): string | undefined {
  const t = txt.trim().toLowerCase().replace('h', ':');
  if (!t) return undefined;
  let h: string, m: string;
  if (t.includes(':')) [h, m = '00'] = t.split(':');
  else if (/^\d{3,4}$/.test(t)) { h = t.slice(0, -2); m = t.slice(-2); } else if (/^\d{1,2}$/.test(t)) { h = t; m = '00'; } else return undefined;
  const r = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
  return horaValida(r) ? r : undefined;
}

export const novoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Lê o arquivo salvo com desconfiança: descarta tudo que não tiver o formato esperado. */
export function sanear(bruto: unknown): Marcacao[] {
  const lista = Array.isArray((bruto as { itens?: unknown })?.itens) ? (bruto as { itens: unknown[] }).itens : [];
  const ok: Marcacao[] = [];
  for (const x of lista) {
    const o = x as Partial<Marcacao> | null;
    if (!o || typeof o !== 'object') continue;
    if (typeof o.id !== 'string' || typeof o.titulo !== 'string' || !o.titulo.trim()) continue;
    if (typeof o.data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.data)) continue;
    ok.push({
      id: o.id.slice(0, 40), titulo: o.titulo.trim().slice(0, 120), data: o.data,
      hora: typeof o.hora === 'string' && horaValida(o.hora) ? o.hora : undefined,
      tipo: TIPOS.some((t) => t.id === o.tipo) ? (o.tipo as TipoMarcacao) : 'outro',
      turmaId: typeof o.turmaId === 'string' ? o.turmaId.slice(0, 80) : undefined, feito: o.feito === true,
    });
    if (ok.length >= MAX_MARCACOES) break;
  }
  return ok;
}

/** Sem hora primeiro; depois por hora. */
export const ordenar = (ms: Marcacao[]) => [...ms].sort((a, b) => (a.hora ?? '99:99').localeCompare(b.hora ?? '99:99') || a.titulo.localeCompare(b.titulo));
