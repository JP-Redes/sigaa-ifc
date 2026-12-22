import test from 'node:test';
import assert from 'node:assert/strict';
import { decodificar, urlDoSigaa } from './util.js';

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
