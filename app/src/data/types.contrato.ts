// Checagem só de tipos (não entra no app): o que a API devolve precisa caber no que o app espera.
// Se alguém mudar api/src/types.ts sem ajustar src/data/types.ts (ou o contrário), o `tsc --noEmit` do CI quebra aqui.
import type * as Api from '../../../api/src/types';
import type * as App from './types';

type Cabe<De, Em> = [De] extends [Em] ? true : false;
const verificar = <T extends true>(): T | undefined => undefined;

export const contrato = [
  verificar<Cabe<Api.Dados, App.Dados>>(),
  verificar<Cabe<Api.DetalheTurma, App.DetalheTurma>>(),
  verificar<Cabe<Api.TurmaExtras, App.TurmaExtras>>(),
  verificar<Cabe<Api.Semestres, App.Semestres>>(),
  verificar<Cabe<Api.StatusSigaa, App.StatusSigaa>>(),
];
