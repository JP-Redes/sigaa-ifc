import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDatasAvaliacoes, parseFoto, parseNoticias, parseParticipantes, parsePlanoEnsino, parseTarefasTurma } from './parse-turma.js';

const KEY = '0123456789abcdef0123456789abcdef';

test('foto: só aceita /shared/verFoto com id numérico e chave alfanumérica', () => {
  assert.deepEqual(parseFoto(`/shared/verFoto?idFoto=1234567&amp;key=${KEY}`), { id: '1234567', key: KEY });
  assert.deepEqual(parseFoto(`/shared/verFoto?idFoto=1234567&key=${KEY}`), { id: '1234567', key: KEY });
  for (const ruim of [undefined, '', '/outra?idFoto=1&key=' + KEY, '/shared/verFoto?idFoto=abc&key=' + KEY, '/shared/verFoto?idFoto=1&key=../x']) {
    assert.equal(parseFoto(ruim), undefined, String(ruim));
  }
});

const PARTICIPANTES = `<body>
<fieldset><legend> Docentes (1)</legend></fieldset>
<table class="participantes"><tbody><tr class="odd">
 <td><img src="/shared/verFoto?idFoto=1000001&amp;key=${KEY}"></td>
 <td><img src="/sigaa/img/portal_turma/offline.png"><strong><a href="#">PROFESSOR EXEMPLO DA SILVA</a></strong><br>
  Departamento: <em>CAMPUS SOMBRIO</em><br>Formação: <em>MESTRE</em><br>Usuário: <em>prof.exemplo</em><br>E-Mail: <em>prof@exemplo.org</em><br></td>
 <td><a><img src="/sigaa/img/email_go.png"></a></td></tr></tbody></table>
<fieldset><legend>Discentes (2)</legend></fieldset>
<table class="participantes"><tbody>
 <tr><td colspan="6">cabeçalho</td></tr>
 <tr class="odd">
  <td><img src="/shared/verFoto?idFoto=2000001&amp;key=${KEY}"></td>
  <td><img src="/sigaa/img/portal_turma/offline.png"><strong>MARIA SOUZA LIMA <a><img src="/sigaa/img/comprovante.png"></a></strong><br>
   Curso: <em>REDES/CAMPUS SOMBRIO</em><br>Matrícula: <em>2024000001</em><br>Usuário: <em>maria.lima</em><br>E-mail: <em>maria@exemplo.org</em></td>
  <td><a><img src="/sigaa/img/email_go.png"></a></td>
  <td><img src="/shared/verFoto?idFoto=2000002&amp;key=${KEY}"></td>
  <td><img src="/sigaa/img/portal_turma/offline.png"><strong>JOÃO TESTE PEREIRA</strong><br>
   Curso: <em>REDES/CAMPUS SOMBRIO</em><br>Matrícula: <em>2024000002</em><br>Usuário: <em>joao.pereira</em><br>E-mail: <em>joao@exemplo.org</em></td>
  <td><a><img src="/sigaa/img/email_go.png"></a></td></tr>
</tbody></table></body>`;

test('participantes: docentes e discentes (2 por linha) com foto, matrícula e e-mail', () => {
  const p = parseParticipantes(PARTICIPANTES);
  assert.equal(p.docentes.length, 1);
  assert.deepEqual(p.docentes[0], {
    nome: 'PROFESSOR EXEMPLO DA SILVA', departamento: 'CAMPUS SOMBRIO', formacao: 'MESTRE', usuario: 'prof.exemplo',
    email: 'prof@exemplo.org', foto: { id: '1000001', key: KEY },
  });
  assert.equal(p.discentes.length, 2);
  assert.deepEqual(p.discentes[0], {
    nome: 'MARIA SOUZA LIMA', curso: 'REDES/CAMPUS SOMBRIO', matricula: '2024000001', usuario: 'maria.lima',
    email: 'maria@exemplo.org', foto: { id: '2000001', key: KEY },
  });
  assert.equal(p.discentes[1].matricula, '2024000002');
  assert.equal(p.discentes[1].foto?.id, '2000002');
  assert.deepEqual(parseParticipantes('<body>nada</body>'), { docentes: [], discentes: [] });
});

const PLANO = `<body><h2>Plano de Ensino</h2>
<table class="listagem"><tr><th>Metodologia:</th><td> Aulas expositivas e práticas. </td></tr>
 <tr><th>Procedimentos de Avaliação da Aprendizagem:</th><td>Duas provas e um trabalho.</td></tr>
 <tr><th>Horário de atendimento:</th><td>Terças, das 17h às 18h45.</td></tr></table>
<h3>Cronograma de Aulas</h3>
<table class="listagem"><tr><th> Início </th><th> Fim </th><th>Descrição</th></tr>
 <tr><td> 04/08/2026 </td><td> 04/08/2026 </td><td> Introdução </td></tr>
 <tr><td> 11/08/2026 </td><td> 11/08/2026 </td><td> Cabeamento metálico </td></tr></table>
<h3>Avaliações</h3>
<table class="listagem"><tr><th>Data</th><th>Descrição</th></tr><tr><td>29/09/2026</td><td>Avaliação 01</td></tr></table>
<div>
<table class="listagem"><tr><th colspan="2">Referências Básicas</th></tr><tr><th>Tipo de material</th><th>Descrição</th></tr><tr><td>Livro</td><td>AUTOR, A. Redes. 2006.</td></tr></table></div>
<div>
<table class="listagem"><tr><th colspan="2">Referências Complementares</th></tr><tr><th>Tipo de material</th><th>Descrição</th></tr><tr><td>Livro</td><td>OUTRO, B. Cabos. 2010.</td></tr><tr><td>Artigo</td><td>TERCEIRO, C. Fibras.</td></tr></table></div>
</body>`;

test('plano de ensino: metodologia, cronograma, avaliações e referências', () => {
  const p = parsePlanoEnsino(PLANO);
  assert.equal(p.metodologia, 'Aulas expositivas e práticas.');
  assert.equal(p.avaliacao, 'Duas provas e um trabalho.');
  assert.equal(p.atendimento, 'Terças, das 17h às 18h45.');
  assert.deepEqual(p.cronograma.map((c) => [c.inicio, c.descricao]), [['04/08/2026', 'Introdução'], ['11/08/2026', 'Cabeamento metálico']]);
  assert.deepEqual(p.avaliacoes, [{ data: '29/09/2026', descricao: 'Avaliação 01' }]);
  assert.deepEqual(p.basicas, [{ tipo: 'Livro', descricao: 'AUTOR, A. Redes. 2006.' }]);
  assert.equal(p.complementares.length, 2);
  assert.equal(p.complementares[1].tipo, 'Artigo');
});

test('datas de avaliação, notícias e tarefas da turma', () => {
  const av = parseDatasAvaliacoes(`<table class="listing"><tr><th>Data</th><th>Hora</th><th>Descrição</th><th></th></tr>
    <tr><td>29/09/2026</td><td>19h00</td><td>Avaliação 01</td><td><a>ver</a></td></tr></table>`);
  assert.deepEqual(av, [{ data: '29/09/2026', hora: '19h00', descricao: 'Avaliação 01' }]);
  const nt = parseNoticias(`<table class="listing"><tr><th>Título</th><th>Data</th><th></th></tr><tr><td>Viagem Técnica</td><td>03/11/2026</td><td><a>ver</a></td></tr></table>`);
  assert.deepEqual(nt, [{ titulo: 'Viagem Técnica', data: '03/11/2026' }]);
  const tf = parseTarefasTurma(`<table class="listing"><tr><th></th><th>Título</th><th>Período de Entrega</th><th>Possui Nota</th><th>Envios</th><th></th></tr>
    <tr><td></td><td>Trabalho final</td><td>de 30/11/2026 às 00h00 a 30/11/2026 às 23h59</td><td>Não</td><td>4</td><td></td></tr>
    <tr><td></td><td>Lista 2</td><td>de 01/10/2026 a 05/10/2026</td><td>Sim</td><td>0</td><td></td></tr></table>`);
  assert.deepEqual(tf.map((t) => [t.titulo, t.nota, t.envios]), [['Trabalho final', false, 4], ['Lista 2', true, 0]]);
  assert.deepEqual(parseNoticias('<body>Nenhum item foi encontrado</body>'), []);
});
