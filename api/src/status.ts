// Estado do SIGAA para o app avisar antes de o aluno tentar entrar:
// - VigiaSigaa consulta a tela de login do SIGAA de tempos em tempos e sabe se ele está no ar;
// - lerAvisos lê o aviso escrito à mão (manutenção anunciada pelo IFC), de um arquivo JSON no servidor.
import { readFile, stat } from 'node:fs/promises';
import { lerLimitado } from './sigaa.js';
import type { AvisoMural, StatusSigaa } from './types.js';
import { BASE, decodificar } from './util.js';

export type { AvisoMural, StatusSigaa };

export type EstadoSigaa = StatusSigaa['sigaa'];
export type Vigia = {
  estado(): { sigaa: EstadoSigaa; desde?: string; verificadoEm?: string }; fora(): boolean; parar(): void;
  /** Quando o SIGAA voltou da última queda que o vigia viu (ms), se viu alguma. */
  voltouEm?(): number | undefined;
};
const UA = 'Mozilla/5.0 (compatible; sigaa-ifc-app/0.1)';

/** No ar = a tela de login respondeu e tem o formulário de login (página de manutenção ou erro não conta). */
export async function sigaaRespondendo(base = BASE, tempoMs = 10_000): Promise<boolean> {
  try {
    const res = await fetch(`${base}/sigaa/verTelaLogin.do`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(tempoMs) });
    if (!res.ok) { await res.body?.cancel().catch(() => {}); return false; }
    return /logar\.do|user\.login/i.test(decodificar(await lerLimitado(res, 2 * 1024 * 1024)));
  } catch { return false; }
}

/**
 * Consulta o SIGAA a cada `intervaloMs`. Só marca "fora" depois de `falhasParaFora` falhas seguidas (uma lentidão
 * passageira não bloqueia o login de ninguém) e volta a "no ar" no primeiro sucesso. Estado velho (o vigia parou de
 * conseguir rodar) não conta como fora.
 */
export class VigiaSigaa implements Vigia {
  private sigaa: EstadoSigaa = 'desconhecido';
  private desde?: number;
  private verificadoEm?: number;
  private falhas = 0;
  private primeiraFalha?: number;
  private voltou?: number;
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(private opcoes: { verificar?: () => Promise<boolean>; intervaloMs?: number; falhasParaFora?: number; agora?: () => number } = {}) {}

  private get intervalo() { return this.opcoes.intervaloMs ?? 60_000; }
  private agora() { return this.opcoes.agora?.() ?? Date.now(); }

  iniciar() {
    void this.checar();
    this.timer = setInterval(() => { void this.checar(); }, this.intervalo);
    this.timer.unref();
    return this;
  }
  parar() { clearInterval(this.timer); }

  async checar() {
    if (this.rodando) return;
    this.rodando = true;
    try {
      const ok = await (this.opcoes.verificar ?? sigaaRespondendo)();
      const t = this.agora();
      this.verificadoEm = t;
      if (ok) {
        this.falhas = 0; this.primeiraFalha = undefined;
        if (this.sigaa === 'fora') this.voltou = t; // voltou de uma queda (o primeiro "no ar" depois de ligar não conta)
        if (this.sigaa !== 'no-ar') { this.sigaa = 'no-ar'; this.desde = t; }
      } else {
        this.primeiraFalha ??= t;
        if (++this.falhas >= (this.opcoes.falhasParaFora ?? 2) && this.sigaa !== 'fora') { this.sigaa = 'fora'; this.desde = this.primeiraFalha; }
      }
    } finally { this.rodando = false; }
  }

  private recente() { return this.verificadoEm !== undefined && this.agora() - this.verificadoEm < this.intervalo * 5; }
  fora() { return this.sigaa === 'fora' && this.recente(); }
  voltouEm() { return this.voltou; }
  estado() {
    const sigaa: EstadoSigaa = this.recente() ? this.sigaa : 'desconhecido';
    const iso = (n?: number) => (n === undefined ? undefined : new Date(n).toISOString());
    return { sigaa, desde: sigaa === 'desconhecido' ? undefined : iso(this.desde), verificadoEm: iso(this.verificadoEm) };
  }
}

const curto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const data = (v: unknown) => { if (typeof v !== 'string') return undefined; const n = Date.parse(v); return Number.isFinite(n) ? n : undefined; };

/**
 * Avisos do arquivo (um objeto ou uma lista):
 *   { "titulo": "...", "texto": "...", "previsao": "Após o Natal", "inicio": "2026-12-24T14:30:00-03:00",
 *     "fim": "2026-12-28T08:00:00-03:00", "bloquearLogin": true }
 * Sem `inicio`: já vale. Depois do `fim`: some. `bloquearLogin` só vale entre o início e o fim.
 * O SIGAA voltou (`voltouEm`, do vigia) depois do início: o aviso some sozinho e o login libera, sem esperar o `fim`
 * nem alguém apagar o arquivo. `"liberarQuandoVoltar": false` desliga isso (aviso que só sai no `fim`).
 * Sem `inicio`, conta a partir de `criadoEm` (quando o arquivo foi salvo).
 * JSON inválido ou campo errado: o aviso é ignorado (nunca derruba o /status).
 */
export function lerAvisos(json: string, agora = Date.now(), voltouEm?: number, criadoEm?: number): AvisoMural[] {
  let bruto: unknown;
  try { bruto = JSON.parse(json); } catch { return []; }
  const lista = (Array.isArray(bruto) ? bruto : [bruto]).slice(0, 5);
  const out: AvisoMural[] = [];
  for (const a of lista) {
    if (!a || typeof a !== 'object') continue;
    const o = a as Record<string, unknown>;
    const titulo = curto(o.titulo, 80), texto = curto(o.texto, 800);
    if (!titulo || !texto) continue;
    const inicio = data(o.inicio), fim = data(o.fim);
    if (fim !== undefined && agora >= fim) continue;
    const desde = inicio ?? criadoEm;
    if (o.liberarQuandoVoltar !== false && voltouEm !== undefined && desde !== undefined && voltouEm >= desde) continue;
    const ativo = inicio === undefined || agora >= inicio;
    out.push({
      titulo, texto, previsao: curto(o.previsao, 80),
      inicio: inicio === undefined ? undefined : new Date(inicio).toISOString(),
      fim: fim === undefined ? undefined : new Date(fim).toISOString(),
      ativo, bloqueiaLogin: ativo && o.bloquearLogin === true,
    });
  }
  return out;
}

/** Lê o arquivo de avisos de novo só quando ele muda (editar o arquivo no servidor vale na hora, sem reiniciar). */
export function avisosDoArquivo(caminho: string | undefined) {
  let cache: { mtime: number; json: string } | undefined;
  return async (agora = Date.now(), voltouEm?: number): Promise<AvisoMural[]> => {
    if (!caminho) return [];
    try {
      const { mtimeMs, size } = await stat(caminho);
      if (size > 64 * 1024) return [];
      if (!cache || cache.mtime !== mtimeMs) cache = { mtime: mtimeMs, json: await readFile(caminho, 'utf8') };
      return lerAvisos(cache.json, agora, voltouEm, mtimeMs);
    } catch { cache = undefined; return []; } // sem arquivo: sem aviso
  };
}
