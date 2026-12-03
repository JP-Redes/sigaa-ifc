import test from 'node:test';
import assert from 'node:assert/strict';
import { deIso, diasDaTurma, inicioSemana, iso, normalizarHora, ordenar, prazoNoDia, sanear, somarDias, turnoDaTurma } from './agendaLogica.js';

test('datas locais: iso/deIso, semana começa na segunda e vira mês/ano', () => {
  const qui = deIso('2026-12-03'); // quinta
  assert.equal(iso(qui), '2026-12-03');
  assert.equal(iso(inicioSemana(qui)), '2026-11-30');
  assert.equal(iso(inicioSemana(deIso('2026-11-29'))), '2026-11-23'); // domingo pertence à semana anterior
  assert.equal(iso(somarDias(deIso('2026-12-31'), 1)), '2027-01-01');
  assert.equal(iso(somarDias(deIso('2026-03-01'), -1)), '2026-02-28');
});

test('turmas: dias da semana e turno', () => {
  assert.deepEqual(diasDaTurma('Ter e Sáb noite'), [2, 6]);
  assert.deepEqual(diasDaTurma('Seg noite'), [1]);
  assert.deepEqual(diasDaTurma('sem dia'), []);
  assert.equal(turnoDaTurma('Ter e Sáb noite'), 'noite');
});

test('prazos do SIGAA batem com o dia (ano só se vier)', () => {
  assert.ok(prazoNoDia('30/11 23:59', deIso('2026-11-30')));
  assert.ok(prazoNoDia('01/12', deIso('2026-12-01')));
  assert.ok(prazoNoDia('30/11/2026 às 00h00', deIso('2026-11-30')));
  assert.ok(!prazoNoDia('30/11/2025', deIso('2026-11-30')));
  assert.ok(!prazoNoDia('30/11 23:59', deIso('2026-11-29')));
  assert.ok(!prazoNoDia('sem data', deIso('2026-11-30')));
});

test('hora: formatos comuns viram HH:MM e lixo é recusado', () => {
  for (const [e, s] of [['1930', '19:30'], ['19:30', '19:30'], ['19h30', '19:30'], ['9', '09:00'], ['9:5', '09:05'], ['0800', '08:00']] as const) assert.equal(normalizarHora(e), s, e);
  for (const ruim of ['25:00', '12:60', 'abc', '123456', '-1']) assert.equal(normalizarHora(ruim), undefined, ruim);
  assert.equal(normalizarHora('  '), undefined);
});

test('arquivo salvo: descarta itens inválidos, limita tamanhos e corrige tipo/hora', () => {
  const ok = sanear({ itens: [
    { id: 'a', titulo: '  Prova de Redes  ', data: '2026-12-10', hora: '19:00', tipo: 'prova', turmaId: 'red', feito: true },
    { id: 'b', titulo: 'x'.repeat(500), data: '2026-12-11', hora: '99:99', tipo: 'hack' },
    { id: 'c', titulo: '', data: '2026-12-11' }, { id: 'd', titulo: 'sem data' }, { id: 'e', titulo: 'data ruim', data: '11/12/2026' }, null, 5, 'x',
  ] });
  assert.equal(ok.length, 2);
  assert.deepEqual(ok[0], { id: 'a', titulo: 'Prova de Redes', data: '2026-12-10', hora: '19:00', tipo: 'prova', turmaId: 'red', feito: true });
  assert.equal(ok[1].titulo.length, 120);
  assert.deepEqual([ok[1].hora, ok[1].tipo, ok[1].feito], [undefined, 'outro', false]);
  assert.deepEqual(sanear(null), []); assert.deepEqual(sanear({ itens: 'x' }), []); assert.deepEqual(sanear([1]), []);
  const muitos = sanear({ itens: Array.from({ length: 900 }, (_, i) => ({ id: `i${i}`, titulo: 't', data: '2026-12-01' })) });
  assert.equal(muitos.length, 500);
});

test('ordenação: com hora por hora, sem hora no fim', () => {
  const m = (titulo: string, hora?: string) => ({ id: titulo, titulo, data: '2026-12-01', hora, tipo: 'outro' as const, feito: false });
  assert.deepEqual(ordenar([m('c'), m('b', '19:00'), m('a', '08:00')]).map((x) => x.titulo), ['a', 'b', 'c']);
});
