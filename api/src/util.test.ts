import test from 'node:test';
import assert from 'node:assert/strict';
import { decodificar } from './util.js';

test('decodificar: aceita páginas em UTF-8 e em ISO-8859-1', () => {
  assert.equal(decodificar(Buffer.from('Matrícula: 2024 — Nível', 'utf8')), 'Matrícula: 2024 — Nível');
  assert.equal(decodificar(Buffer.from('Matrícula: 2024 Nível Avaliações', 'latin1')), 'Matrícula: 2024 Nível Avaliações');
  assert.equal(decodificar(Buffer.from('ascii puro')), 'ascii puro');
});
