import test from 'node:test';
import assert from 'node:assert/strict';
import { carregarHtml, decodificar, MAX_PROFUNDIDADE, profundidade, SigaaError, urlDoSigaa } from './util.js';

test('decodificar: aceita páginas em UTF-8 e em ISO-8859-1', () => {
  assert.equal(decodificar(Buffer.from('Matrícula: 2024 — Nível', 'utf8')), 'Matrícula: 2024 — Nível');
  assert.equal(decodificar(Buffer.from('Matrícula: 2024 Nível Avaliações', 'latin1')), 'Matrícula: 2024 Nível Avaliações');
  assert.equal(decodificar(Buffer.from('ascii puro')), 'ascii puro');
});

test('urlDoSigaa: redirecionamento http do próprio SIGAA segue por https; outro host ou porta é recusado', () => {
  const base = 'https://sig.exemplo.br';
  assert.equal(urlDoSigaa('http://sig.exemplo.br/sigaa/x.jsf?a=1', base), 'https://sig.exemplo.br/sigaa/x.jsf?a=1');
  assert.equal(urlDoSigaa('https://sig.exemplo.br/sigaa/', base), 'https://sig.exemplo.br/sigaa/');
  for (const ruim of ['https://outro.br/', 'http://outro.br/', 'http://sig.exemplo.br:8080/', 'https://sig.exemplo.br.outro.br/', 'http://sig.exemplo.br@outro.br/', 'ftp://sig.exemplo.br/']) {
    assert.equal(urlDoSigaa(ruim, base), null, ruim);
  }
});

test('carregarHtml: recusa página aninhada demais na hora, antes de qualquer busca (domutils 3 é recursivo e quadrático)', () => {
  const fundo = (n: number) => '<div>'.repeat(n) + 'x' + '</div>'.repeat(n);
  assert.equal(carregarHtml(fundo(400))('div').length, 400, 'aninhamento folgado passa');
  const t = performance.now();
  for (const n of [MAX_PROFUNDIDADE + 10, 100_000]) {
    assert.throws(() => carregarHtml(fundo(n)), (e: unknown) => e instanceof SigaaError && e.status === 502 && /formato inesperado/.test(e.message));
  }
  assert.ok(performance.now() - t < 2000, 'recusa rápido, sem travar a API');
  assert.equal(profundidade({ children: [{ children: [{}] }, {}] }), 2);
  const largo = '<table>' + '<tr><td>a</td><td>b</td></tr>'.repeat(50_000) + '</table>';
  assert.equal(carregarHtml(largo)('td').length, 100_000, 'página grande mas rasa passa');
});
