import test from 'node:test';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { parseAndamento, parseConteudoTurma, parseFrequencia, parseHorario, parseNotas, parseNotasTurma, parseNovidades, parsePortal, parseProfessores, parseTurmasAnteriores, idArquivo, titulo, turmasDoPortal, turmasEncerradas } from './parse.js';

// Turmas e avisos seguem o HTML real do portal (trecho verificado); as atividades seguem o HTML real (#avaliacao-portal).
const portal = `<body>Semestre atual: 2026.2
<a>Meus Dados Pessoais</a> MARIA SOUZA LIMA <a>Organização Didática dos Cursos</a>
Matrícula: 2024000001 Curso: REDES DE COMPUTADORES/CAMAV/SOMB - SOMBRIO - TECNOLOGIA - N Nível: GRADUAÇÃO Status: ATIVO Entrada: 2025.1
MC: 7.5000 IRA: 7.5000 CH. Obrigatória Pendente 960 CH. Optativa Pendente 120 CH. Complementar Pendente 0 51% Integralizado
<div class="rotator">
<table><tr><td>30/11/2026 - <a href="#">CABEAMENTO ESTRUTURADO (2026.2)</a></td></tr><tr><td>Nova tarefa: Envio do trabalho Final</td></tr></table>
<table><tr><td>06/11/2026 - <a href="#">DESENVOLVIMENTO WEB I (2026.2)</a></td></tr><tr><td>Novo Tópico de Aula: Não Haverá Aula</td></tr></table>
</div>
<table>
<tr class=""><td class="descricao"><form><a href="#">CABEAMENTO ESTRUTURADO</a></form></td><td class="info">Laborat&#243;rio 35</td><td class="info"><center>3N1234 7N12 (03/08/2026 - 18/12/2026)</center></td><td> </td></tr>
<tr><td colspan="5" style="display: none;"></td></tr>
<tr class=""><td class="descricao"><form><a href="#">DESENVOLVIMENTO WEB I</a></form></td><td class="info">Laborat&#243;rio 35</td><td class="info"><center>6N1234 (03/08/2026 - 18/12/2026)</center></td><td> </td></tr>
<tr class=""><td class="descricao"><form><a href="#">FUNDAMENTOS DA INTERNET DAS COISAS - IOT</a></form></td><td class="info">Laborat&#243;rio 35</td><td class="info"><center>2N1234 (03/08/2026 - 18/12/2026)</center></td><td> </td></tr>
</table>
<div id="avaliacao-portal"><table><tbody>
<tr><td colspan="5">2026.2</td></tr>
<tr class="odd"><td style="text-align:center;"> </td><td><font color="gray">
 30/11/2026
 23:59
</font></td><td><small><font color="gray">
 FUNDAMENTOS DA INTERNET DAS COISAS - IOT<br>
 <strong>Tarefa:</strong>
 <a href="#">Enviar Arquivo</a></font></small></td></tr>
<tr class="even"><td> </td><td><font color="gray">01/12/2026</font></td><td><small>CABEAMENTO ESTRUTURADO<br><strong>Avaliação:</strong> <a href="#">Apresentação - Trabalho Final</a></small></td></tr>
<tr class="odd"><td> </td><td>03/12/2026 (1 dia)</td><td><small>DESENVOLVIMENTO WEB I<br><strong>Avaliação:</strong> Avaliação 02</small></td></tr>
</tbody></table></div></body>`;

const notas = `<body>2026.2<table class="tabelaRelatorio">
<tr><th>Código</th></tr>
<tr><td>RCC1721</td><td>CABEAMENTO ESTRUTURADO</td><td>9,1</td><td></td><td></td><td>--</td><td>0</td><td>--</td></tr>
<tr><td>RCC1718</td><td>DESENVOLVIMENTO WEB I</td><td></td><td></td><td></td><td>--</td><td>0</td><td>--</td></tr></table>
2026.1<table class="tabelaRelatorio">
<tr><td>RCC1712</td><td>ADMINISTRAÇÃO DE SISTEMAS OPERACIONAIS</td><td>9,2</td><td>9,2</td><td></td><td>9,2</td><td>8</td><td>APROVADO</td></tr></table></body>`;

test('horário SIGAA', () => {
  assert.deepEqual(parseHorario(['3N1234', '7N12']), { dias: 'Ter e Sáb noite', diaSemana: 'Ter' });
  assert.equal(parseHorario(['4N1234']).dias, 'Qua noite');
  assert.deepEqual(parseHorario(['2M12', '4T34']), { dias: 'Seg manhã · Qua tarde', diaSemana: 'Seg' }, 'cada dia com o seu turno');
  assert.equal(parseHorario(['2M1234', '2T12']).dias, 'Seg manhã · Seg tarde', 'sem "Seg e Seg"');
  assert.equal(parseHorario(['24M12', '2M34']).dias, 'Seg e Qua manhã', 'dia repetido no mesmo turno aparece uma vez');
});

test('nomes: preposições em minúsculas, inclusive com acento', () => {
  assert.equal(titulo('INTRODUÇÃO À PROGRAMAÇÃO'), 'Introdução à Programação');
  assert.equal(titulo('PRÁTICAS ÀS SEXTAS E SÁBADOS'), 'Práticas às Sextas e Sábados');
});

test('notas por semestre', () => {
  const h = parseNotas(notas);
  assert.equal(h.length, 2);
  assert.equal(h[0].semestre, '2026.2');
  assert.equal(h[1].semestre, '2026.1');
  assert.equal(h[0].disciplinas[0].u1, '9,1');
  assert.equal(h[0].disciplinas[0].resultado, '');
  assert.equal(h[1].disciplinas[0].situacao, 'APROVADO');
});

test('notas: outro semestre escrito na página (ex.: entrada) não desloca os rótulos', () => {
  const h = parseNotas(`<body>Entrada: 2025.1 ${notas.slice('<body>'.length)}`);
  assert.deepEqual(h.map((p) => p.semestre), ['2026.2', '2026.1']);
  const comLegenda = parseNotas('<body>2024.1 2024.2<table class="tabelaRelatorio"><caption>2026.2</caption><tr><td>A</td></tr></table></body>');
  assert.equal(comLegenda[0].semestre, '2026.2', 'a legenda da própria tabela tem prioridade');
});

test('portal: turmas com o mesmo nome ou nome longo ganham ids únicos que a API aceita', () => {
  const html = `<body><table>
  <tr><td class="descricao"><a>REDES</a></td><td>Sala 1</td><td>3N12</td></tr>
  <tr><td class="descricao"><a>SEM HORÁRIO</a></td><td>EAD</td><td>-</td></tr>
  <tr><td class="descricao"><a>REDES</a></td><td>Sala 2</td><td>5N12</td></tr>
  <tr><td class="descricao"><a>${'A'.repeat(90)}</a></td><td>Sala 3</td><td>2N12</td></tr></table></body>`;
  const ids = parsePortal(html).turmas.map((t) => t.id);
  assert.deepEqual(ids.slice(0, 2), ['redes', 'redes-t2']);
  assert.ok(ids.every((id) => /^[a-z0-9-]{1,80}$/.test(id)), ids.join(' '));
  assert.deepEqual(turmasDoPortal(cheerio.load(html)).map((t) => t.id), ids, 'abrir a turma usa os mesmos ids');
});

test('portal: aluno, turmas, avisos, atividades e notas coladas', () => {
  const d = parsePortal(portal, parseNotas(notas));
  assert.equal(d.aluno.nome, 'Maria Souza Lima');
  assert.equal(d.aluno.matricula, '2024000001');
  assert.equal(d.aluno.curso, 'Redes de Computadores');
  assert.equal(d.aluno.integralizado, '51');
  assert.equal(d.aluno.chPendente, '1080');
  assert.equal(d.turmas.length, 3);
  assert.equal(d.turmas[2].nome, 'Fundamentos da Internet das Coisas - IoT');
  assert.equal(d.turmas[0].aviso?.texto, 'Nova tarefa: Envio do trabalho Final');
  assert.equal(d.turmas[1].aviso?.texto, 'Novo Tópico de Aula: Não Haverá Aula');
  assert.equal(d.turmas[0].local, 'Laboratório 35');
  assert.equal(d.turmas[0].dias, 'Ter e Sáb noite');
  assert.equal(d.turmas[0].notas?.u1, '9,1');
  assert.deepEqual(d.tarefas.map((t) => [t.tipo, t.prazo]), [['Tarefa', '30/11 23:59'], ['Avaliação', '01/12'], ['Avaliação', '03/12']]);
});

test('portal: sem a tabela do semestre atual no relatório, as notas do semestre passado não são coladas', () => {
  const soAnterior = [{ semestre: '2026.1', disciplinas: [{ codigo: 'RCC1721', nome: 'Cabeamento Estruturado', u1: '3,0', u2: '2,0', rec: '', resultado: '2,5', faltas: '20', situacao: 'REPROVADO' }] }];
  assert.equal(parsePortal(portal, soAnterior).turmas[0].notas, undefined);
  const semRotulo = [{ ...soAnterior[0], semestre: '[período 1]' }];
  assert.equal(parsePortal(portal, semRotulo).turmas[0].notas?.u1, '3,0', 'tabela sem semestre conhecido: vale a primeira');
});

test('portal: turma sem horário (TCC, EAD) está em andamento, não encerrada', () => {
  const html = `<body>Semestre atual: 2026.2<table><tr><td class="descricao"><a onclick="jsfcljs(document.getElementById('f'),{'a':'b'},'')">TCC</a></td><td class="info">EAD</td><td class="info"><center></center></td><td></td></tr></table></body>`;
  const d = parsePortal(html);
  assert.deepEqual(d.turmas.map((t) => [t.id, t.dias, t.codigo, t.local]), [['tcc', '', '', 'EAD']]);
  const lista = parseTurmasAnteriores('<table class="listagem"><tr><td class="periodo">2026.2</td></tr><tr><td>X1 - TCC</td><td>01</td><td>60h</td><td></td><td></td></tr></table>');
  assert.deepEqual(turmasEncerradas(d.turmas, lista, '2026.2'), []);
});

test('frequência da turma virtual (texto real do portal)', () => {
  const html = `<body>Aulas (Ministradas/Total): 76 / 72 <div>106%</div>
  <table><tr><td>Data</td><td>Situação</td></tr>
  <tr><td>21/10/2026</td><td>Presente</td></tr><tr><td>28/10/2026</td><td>4 Falta(s)</td></tr></table>
  Presenças Registradas: 72 Número de Aulas com Registro de Frequência: 76
  Porcentagem de Frequência em relação as Aulas com Registro de Frequência: 100%
  Número de Aulas definidas pela CH do Componente: 72 Porcentagem de Frequência em relação a CH: 100%</body>`;
  const f = parseFrequencia(html)!;
  assert.equal(f.presencas, '72');
  assert.equal(f.aulasRegistradas, '76');
  assert.equal(f.pctCH, '100');
  assert.deepEqual(f.dias.map((d) => [d.data, d.faltas]), [['21/10', 0], ['28/10', 4]]);
  assert.deepEqual(parseAndamento(html), { ministradas: '76', total: '72', pct: '106' });
});

test('notas por avaliação da turma', () => {
  const html = `<table><tr><th>Matrícula</th></tr><tr><td>2024000001</td><td>ALUNO</td><td>10,0</td><td>9,0</td><td></td><td></td><td></td><td></td><td>4</td><td>--</td></tr></table>`;
  assert.deepEqual(parseNotasTurma(html), { av1: '10,0', av2: '9,0', av3: '', nota: '', reposicao: '' });
});

// Estrutura das tags é uma suposição; o texto (títulos, datas, nomes de arquivo) é o do portal real.
test('tópicos de aula e novidades da turma', () => {
  const html = `<body><div id="menu"><a><div class="itemMenu">Frequência</div></a></div>
  <div>Atividades 28/10 Novo conteúdo adicionado 14/10 Novo Tópico de Aula: Viagem Técnica 05/08 Novo Tópico de Aula: 1. Introdução Avaliações 09/09 19:00 1ª Avaliação</div>
  <div id="conteudo">
   <div class="topico"><h3>1. Introdução (05/08/2026 - 05/08/2026)</h3><div><a href="#">Aula_01_Introducao.pdf</a></div></div>
   <div class="topico"><h3>3. DHCP (19/08/2026 - 19/08/2026)</h3>
     <div><a href="#">Aula_3_DHCP_2026.pdf</a></div>
     <div><a href="https://exemplo.org/video">Video de Apoio (Link Externo)</a></div></div>
   <div class="topico"><h3>6. Avaliação 1 - AV1 (09/09/2026 - 09/09/2026)</h3></div>
  </div></body>`;
  const t = parseConteudoTurma(html);
  assert.equal(t.length, 3);
  assert.deepEqual([t[0].titulo, t[0].inicio], ['Introdução', '05/08']);
  assert.deepEqual(t[1].itens.map((i) => [i.titulo, i.tipo]), [['Aula_3_DHCP_2026.pdf', 'arquivo'], ['Video de Apoio', 'video']]);
  assert.equal(t[1].itens[1].url, 'https://exemplo.org/video');
  assert.equal(t[2].itens.length, 0);
  const n = parseNovidades(html);
  assert.deepEqual(n.map((x) => x.data), ['28/10', '14/10', '05/08']);
});

test('tópicos: o texto que o professor escreveu vem junto, com as quebras de linha, sem links nem rodapé', () => {
  // texto do portal real ("17 - Avaliação 03"); estrutura das tags em dois formatos possíveis
  const comDivs = `<body><div id="menu"><a><div class="itemMenu">Frequência</div></a></div>
  <div id="conteudo">
   <div class="topico"><div class="titulo">16 - Revisão (26/11/2026 - 26/11/2026)</div>
     <div class="conteudo"><p>Exercícios de revisão.</p><a href="#">Lista_revisao.pdf</a></div></div>
   <div class="topico"><div class="titulo">17 - Avaliação 03 (03/12/2026 - 03/12/2026)</div>
     <div class="conteudo"><p><b>Avaliação teórica e sem consulta.</b></p><h4>Conteúdo</h4><p>- Todo o conteúdo visto até agora.</p></div></div>
  </div><div id="rodape">SIGAA | 3.5.12 Copyright</div></body>`;
  const t = parseConteudoTurma(comDivs);
  assert.deepEqual(t.map((x) => x.titulo), ['Revisão', 'Avaliação 03'], 'numeração "17 - " sai do título');
  assert.equal(t[0].descricao, 'Exercícios de revisão.');
  assert.deepEqual(t[0].itens.map((i) => i.titulo), ['Lista_revisao.pdf']);
  assert.equal(t[1].descricao, 'Avaliação teórica e sem consulta.\nConteúdo\n- Todo o conteúdo visto até agora.');

  const comTabela = `<body><table id="conteudo"><tr><td><h3>17 - Avaliação 03 (03/12/2026 - 03/12/2026)</h3>
   Avaliação teórica e sem consulta.<br><br>Conteúdo<br>- Todo o conteúdo visto até agora.</td></tr></table>Rodapé</body>`;
  assert.equal(parseConteudoTurma(comTabela)[0].descricao, 'Avaliação teórica e sem consulta.\nConteúdo\n- Todo o conteúdo visto até agora.');

  const semTexto = parseConteudoTurma('<body><div><h3>1. Intro (05/08/2026 - 05/08/2026)</h3><a href="#">Aula1.pdf</a></div></body>');
  assert.equal(semTexto[0].descricao, undefined, 'tópico só com material não ganha descrição vazia');
  const longo = parseConteudoTurma(`<body><div><h3>1. Intro (05/08/2026 - 05/08/2026)</h3><p>${'x'.repeat(5000)}</p></div></body>`);
  assert.ok(longo[0].descricao!.length <= 2000, 'texto enorme é cortado');
});

test('tópicos com a estrutura real (div.topico-aula): tarefa com prazo e aula cancelada com uma data só', () => {
  const tarefa = `jsfcljs(document.getElementById('formAva'),{'formAva:x:31:listaMateriais:0:idEnviarMaterialTarefa':'formAva:x:31:listaMateriais:0:idEnviarMaterialTarefa','id':'36286093'},'');`;
  const html = `<body><div id="conteudo">
  <div class="topico-aula"><div class="titulo">Apresentação do Trabalho Final (01/12/2026 - 01/12/2026) <small><i></i></small></div>
   <div class="conteudotopico"><p><span>Apresentação do Trabalho Final e encerramento da disciplina.</span></p>
    <div class="item"><img src="/sigaa/img/porta_arquivos/icones/tarefa.png">&nbsp;<a id="formAva:x:31:listaMateriais:0:idEnviarMaterialTarefa" href="#" onclick="${tarefa}"> Envio do trabalho Final</a>
     <div class="descricao-item"><span>Inicia em 30/11/2026 &agrave;s 0h 0 e finaliza em 30/11/2026 &agrave;s 23h 59</span></div></div></div></div>
  <div class="topico-aula"><div class="titulo"><span style="color:red">N&atilde;o Haver&aacute; Aula</span><span style="color:red"> (15/12/2026) </span></div>
   <div class="conteudotopico"><p>Data prevista para aplica&ccedil;&atilde;o do exame final, portanto n&atilde;o haver&aacute; aula.</p></div></div>
  </div></body>`;
  const t = parseConteudoTurma(html);
  assert.deepEqual(t.map((x) => [x.titulo, x.inicio, x.fim]), [['Apresentação do Trabalho Final', '01/12', '01/12'], ['Não Haverá Aula', '15/12', '15/12']]);
  assert.equal(t[0].descricao, 'Apresentação do Trabalho Final e encerramento da disciplina.', 'o prazo da tarefa não entra no texto do tópico');
  assert.deepEqual(t[0].itens, [{ titulo: 'Envio do trabalho Final', tipo: 'tarefa', descricao: '30/11/2026 às 00:00 até 30/11/2026 às 23:59' }], 'tarefa não vira arquivo para baixar');
  assert.equal(t[1].descricao, 'Data prevista para aplicação do exame final, portanto não haverá aula.');
});

test('id do arquivo vem do link jsfcljs da lista de materiais (HTML real)', () => {
  const oc = "if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('formAva'),{'formAva:j_id_jsp_1_323:0:listaMateriais:0:j_id_jsp_1_386':'formAva:j_id_jsp_1_323:0:listaMateriais:0:j_id_jsp_1_386','id':'C237324C4A249C5B8CA1'},'_blank');}return false";
  assert.equal(idArquivo(oc), 'C237324C4A249C5B8CA1');
  assert.equal(idArquivo("jsfcljs(document.getElementById('menu'),{'a':'b'},'')"), undefined);
  const html = `<body><div><h3>1. Introdução (05/08/2026 - 05/08/2026)</h3><span><a href="#" onclick="${oc}">Aula 1.1 - Intro.pdf</a></span></div></body>`;
  assert.equal(parseConteudoTurma(html)[0].itens[0].arquivo, 'C237324C4A249C5B8CA1');
  // material sem extensão no título (ou com "vídeo" no nome) continua baixável
  const semExt = `<body><div><h3>1. Introdução (05/08/2026 - 05/08/2026)</h3><span><a href="#" onclick="${oc}">Slides da aula 1</a></span><span><a href="#" onclick="${oc}">Vídeo da aula gravada</a></span></div></body>`;
  assert.deepEqual(parseConteudoTurma(semExt)[0].itens.map((i) => [i.tipo, i.arquivo]), [['arquivo', 'C237324C4A249C5B8CA1'], ['arquivo', 'C237324C4A249C5B8CA1']]);
});

test('professores: legenda "Docentes (N)" + table.participantes (HTML real)', () => {
  const html = `<body><fieldset><legend> Docentes (1)</legend></fieldset><table class="participantes"><tbody><tr><td><img></td><td><strong><a href="#/x" title="Acesse a página pública deste docente">PROFESSOR EXEMPLO DA SILVA</a></strong><br>Departamento: <em>CAMPUS SOMBRIO</em></td></tr></tbody></table><br>
  <fieldset><legend>Discentes (7)</legend></fieldset><table class="participantes"><tr><td><strong><a>ALUNO UM</a></strong></td></tr></table></body>`;
  assert.deepEqual(parseProfessores(html), ['PROFESSOR EXEMPLO DA SILVA']);
});

test('turmas anteriores: agrupa por semestre, monta ids estáveis, guarda o link e cola as notas do histórico', () => {
  const link = (id: string) => `<a href="#" title="Acessar Turma Virtual" onclick="if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('j_id_jsp_1_2'),{'j_id_jsp_1_2:j_id_jsp_1_4':'j_id_jsp_1_2:j_id_jsp_1_4','frontEndIdTurma':'${id}','inciadoPelaBusca':'true'},'');}return false"><img src="/sigaa/img/avancar.gif"></a>`;
  const html = `<body><form id="j_id_jsp_1_2" action="/sigaa/portais/discente/turmas.jsf"><input type="hidden" name="javax.faces.ViewState" value="j_id2"></form>
  <table class="listagem"><thead><tr><th>Disciplina</th><th>Turma</th><th>CH Total</th><th>Horário</th><th></th></tr></thead><tbody>
  <tr class="destaque no-hover"><td class="periodo" colspan="6">2026.2</td></tr>
  <tr class="linhaPar"><td>RCC0001 - CABEAMENTO ESTRUTURADO</td><td>01</td><td>90h</td><td>3N1234 7N12 (03/08/2026 - 18/12/2026)</td><td>${link('A1')}</td></tr>
  <tr class="destaque no-hover"><td class="periodo" colspan="6">2026.1</td></tr>
  <tr class="linhaImpar"><td>RCC0002 - BANCO DE DADOS</td><td>01</td><td>60h</td><td>4N1234 7N4 (19/02/2026 - 29/05/2026)</td><td>${link('B2')}</td></tr>
  <tr class="linhaPar"><td>RCC0003 - BANCO DE DADOS</td><td>02</td><td>60h</td><td>5N12 (19/02/2026 - 29/05/2026)</td><td>${link('C3')}</td></tr>
  </tbody></table></body>`;
  const historico = [{ semestre: '2026.1', disciplinas: [{ codigo: 'RCC0002', nome: 'Banco de Dados', u1: '9,0', u2: '8,0', rec: '', resultado: '8,5', faltas: '2', situacao: 'APROVADO' }] }];
  const l = parseTurmasAnteriores(html, historico);
  assert.deepEqual(l.map((x) => [x.semestre, x.turma.id]), [
    ['2026.2', 'cabeamento-estruturado-2026-2'], ['2026.1', 'banco-de-dados-2026-1'], ['2026.1', 'banco-de-dados-2026-1-t2'],
  ]);
  assert.equal(l[0].turma.nome, 'Cabeamento Estruturado');
  assert.equal(l[0].turma.dias, 'Ter e Sáb noite');
  assert.equal(l[1].turma.periodo, '19/02 – 29/05');
  assert.equal(l[1].componente, 'RCC0002');
  assert.equal(l[1].turma.notas?.resultado, '8,5', 'notas do histórico pelo código do componente');
  assert.equal(l[2].turma.notas, undefined);
  assert.match(l[1].onclick ?? '', /'frontEndIdTurma':'B2'/);
  assert.equal(l[2].turma.cor !== l[1].turma.cor, true);
});

test('turmas encerradas: as do semestre atual que saíram do portal, sem repetir as em andamento', () => {
  const t = (nome: string) => ({ id: nome, nome, codigo: '', dias: '', diaSemana: 'Seg' as const, local: '', periodo: '', cor: '' });
  const lista = [
    { semestre: '2026.2', componente: 'A', turma: t('Cabeamento Estruturado') },
    { semestre: '2026.2', componente: 'B', turma: { ...t('Serviços de Redes'), periodo: '03/08 – 14/11' } },
    { semestre: '2026.1', componente: 'C', turma: t('Banco de Dados') },
  ];
  const portal = [t('CABEAMENTO ESTRUTURADO'), t('Desenvolvimento Web I')];
  const r = turmasEncerradas(portal, lista, '2026.2');
  assert.deepEqual(r.map((x) => x.turma.nome), ['Serviços de Redes'], 'em andamento (mesmo com caixa diferente) e de outro semestre ficam de fora');
  assert.equal(r[0].turma.encerrada, true);
  assert.equal(r[0].turma.periodo, '03/08 – 14/11');
  assert.equal((lista[1].turma as { encerrada?: boolean }).encerrada, undefined, 'não altera a lista original (cache da sessão)');
  assert.deepEqual(turmasEncerradas(portal, lista, ''), [], 'sem semestre atual: nada');
});

test('conteúdo da turma: página enorme (milhares de tópicos e links) é lida em tempo linear e com limite', () => {
  const pagina = (n: number) => `<html><body><div>${'<p>t (01/01/2026)</p><a href="#">x.pdf</a>'.repeat(n)}</div></body></html>`;
  const tempo = (n: number) => { const t = performance.now(); const r = parseConteudoTurma(pagina(n)); return { ms: performance.now() - t, r }; };
  tempo(500); // aquece
  const a = tempo(4000), b = tempo(16000);
  // 4x mais conteúdo: linear ~4x; o código antigo (tópicos × links) levava ~16x
  assert.ok(b.ms < a.ms * 9 + 50, `4000: ${a.ms.toFixed(0)} ms, 16000: ${b.ms.toFixed(0)} ms`);
  assert.ok(b.ms < 5000, `16000 tópicos em ${b.ms.toFixed(0)} ms`);
  assert.equal(b.r.length, 500, 'no máximo 500 tópicos');
  assert.ok(b.r.every((t) => t.itens.length <= 1));
  // aninhamento folgado é lido; aninhamento absurdo é recusado na hora (domutils 3 é recursivo e quadrático)
  const fundo = (n: number) => `<html><body>${'<div>'.repeat(n)}<h3>1. A (01/01/2026)</h3><a href="#">a.pdf</a>${'</div>'.repeat(n)}</body></html>`;
  assert.deepEqual(parseConteudoTurma(fundo(300)).map((x) => [x.titulo, x.itens.length]), [['A', 1]]);
  const t = performance.now();
  assert.throws(() => parseConteudoTurma(fundo(3000)), /formato inesperado/);
  assert.ok(performance.now() - t < 3000);
});

test('novidades: "Atividades" repetido sem "Avaliações" não trava (sem regex quadrática)', () => {
  const t = performance.now();
  assert.deepEqual(parseNovidades(`<body>${'Atividades 01/01 x '.repeat(40000)}</body>`), []);
  assert.ok(performance.now() - t < 2000, `${(performance.now() - t).toFixed(0)} ms`);
});
