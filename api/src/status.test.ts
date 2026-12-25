import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { lerAvisos, sigaaRespondendo, VigiaSigaa } from './status.js';

test('vigia: só marca fora depois de 2 falhas seguidas, desde a primeira, e volta no primeiro sucesso', async () => {
  let t = 1_000_000, ok = true;
  const v = new VigiaSigaa({ verificar: async () => ok, intervaloMs: 60_000, agora: () => t });
  assert.equal(v.estado().sigaa, 'desconhecido');
  await v.checar();
  assert.equal(v.estado().sigaa, 'no-ar');
  ok = false; t += 60_000; await v.checar();
  assert.equal(v.fora(), false, 'uma falha só não basta');
  t += 60_000; await v.checar();
  assert.equal(v.fora(), true);
  assert.equal(v.estado().desde, new Date(1_060_000).toISOString(), 'fora desde a primeira falha');
  assert.equal(v.voltouEm(), undefined, 'o primeiro "no ar" depois de ligar não é uma volta');
  ok = true; t += 60_000; await v.checar();
  assert.equal(v.fora(), false);
  assert.equal(v.estado().sigaa, 'no-ar');
  assert.equal(v.voltouEm(), t, 'voltou da queda');
});

test('vigia: estado velho (vigia parado) não conta como fora', async () => {
  let t = 0;
  const v = new VigiaSigaa({ verificar: async () => false, intervaloMs: 60_000, agora: () => t });
  await v.checar(); await v.checar();
  assert.equal(v.fora(), true);
  t += 10 * 60_000;
  assert.equal(v.fora(), false);
  assert.equal(v.estado().sigaa, 'desconhecido');
});

test('sigaaRespondendo: no ar só com a tela de login; erro, manutenção e conexão recusada contam como fora', async () => {
  let modo = 'login';
  const srv = http.createServer((_req, res) => {
    if (modo === 'login') res.end('<form action="/sigaa/logar.do?dispatch=logOn"><input name="user.login"></form>');
    else if (modo === '503') { res.statusCode = 503; res.end('fora'); }
    else res.end('<h1>Sistema em manutenção</h1>');
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  try {
    assert.equal(await sigaaRespondendo(base), true);
    modo = '503'; assert.equal(await sigaaRespondendo(base), false);
    modo = 'manutencao'; assert.equal(await sigaaRespondendo(base), false);
  } finally { srv.close(); }
  assert.equal(await sigaaRespondendo(base, 2000), false, 'servidor desligado');
});

test('avisos: valida campos, some depois do fim e só bloqueia o login depois do início', () => {
  const agora = Date.parse('2026-12-23T12:00:00-03:00');
  const avisos = lerAvisos(JSON.stringify([
    { titulo: 'Manutenção', texto: 'Datacenter desligado.', previsao: 'Após o Natal', inicio: '2026-12-24T14:30:00-03:00', bloquearLogin: true },
    { titulo: 'Antigo', texto: 'Já passou.', fim: '2026-12-01T00:00:00-03:00' },
    { titulo: '', texto: 'sem título' },
    { titulo: 'x'.repeat(200), texto: 'y'.repeat(2000) },
    'lixo',
  ]), agora);
  assert.equal(avisos.length, 2);
  assert.deepEqual(avisos[0], { titulo: 'Manutenção', texto: 'Datacenter desligado.', previsao: 'Após o Natal', inicio: '2026-12-24T17:30:00.000Z', fim: undefined, ativo: false, bloqueiaLogin: false });
  assert.equal(avisos[1].titulo.length, 80);
  assert.equal(avisos[1].texto.length, 800);
  const depois = lerAvisos(JSON.stringify({ titulo: 'Manutenção', texto: 'x', inicio: '2026-12-24T14:30:00-03:00', bloquearLogin: true }), Date.parse('2026-12-25T10:00:00-03:00'));
  assert.equal(depois[0].ativo, true);
  assert.equal(depois[0].bloqueiaLogin, true);
  assert.deepEqual(lerAvisos('{não é json'), []);
});

test('avisos: somem quando o SIGAA volta depois do início, a menos que liberarQuandoVoltar seja false', () => {
  const inicio = Date.parse('2026-12-24T14:30:00-03:00');
  const agora = Date.parse('2026-12-26T10:00:00-03:00');
  const aviso = { titulo: 'Manutenção', texto: 'x', inicio: '2026-12-24T14:30:00-03:00', bloquearLogin: true };
  assert.equal(lerAvisos(JSON.stringify(aviso), agora).length, 1, 'sem volta vista: continua');
  assert.equal(lerAvisos(JSON.stringify(aviso), agora, inicio - 3_600_000).length, 1, 'voltou antes do início (queda anterior): continua');
  assert.deepEqual(lerAvisos(JSON.stringify(aviso), agora, inicio + 3_600_000), [], 'voltou depois do início: some');
  assert.equal(lerAvisos(JSON.stringify({ ...aviso, liberarQuandoVoltar: false }), agora, inicio + 3_600_000)[0].bloqueiaLogin, true);
  const semInicio = JSON.stringify({ titulo: 'Manutenção', texto: 'x', bloquearLogin: true });
  assert.equal(lerAvisos(semInicio, agora, agora - 1000, agora - 500).length, 1, 'voltou antes de o arquivo ser salvo: continua');
  assert.deepEqual(lerAvisos(semInicio, agora, agora - 500, agora - 1000), [], 'sem início: conta a partir do arquivo');
});
