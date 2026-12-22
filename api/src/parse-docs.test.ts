import test from 'node:test';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { mascarar, parseDadosPessoais, parsePrograma, sanitizarRelatorio } from './parse-docs.js';

test('comprovante: url( sem fechar também sai do style', () => {
  assert.doesNotMatch(sanitizarRelatorio('<body><p style="background:url(http://x/y.png">a</p></body>'), /http:/);
});

test('mascarar: só os 2 últimos dígitos aparecem', () => {
  assert.equal(mascarar('123.456.789-20'), '*********20');
  assert.equal(mascarar('12'), '12');
});

const PERFIL = `<body><table class="formulario"><tbody>
<tr><th>Matrícula:</th><td>2024000001</td></tr>
<tr><th>Nome:</th><td>MARIA SOUZA LIMA</td></tr>
<tr><th>Sexo:</th><td>F</td><th>Estado civil:</th><td>Solteiro(a)</td></tr>
<tr><th>Tipo Sanguíneo:</th><td></td></tr>
<tr><td colspan="4" class="subFormulario">Documentos</td></tr>
<tr><th>CPF:</th><td>123.456.789-20</td></tr>
<tr><th>RG:</th><td>1.234.567 - SSP/SC</td><th>Data de Expedição:</th><td>08/01/2025</td></tr>
<tr><td colspan="4" class="subFormulario">Endereço</td></tr>
<tr><th>Cidade:</th><td>(clique na lupa para buscar)</td></tr>
<tr><th>Bairro:</th><td>Centro</td></tr>
</tbody></table></body>`;

test('dados pessoais: seções, pares rótulo/valor, vazios omitidos e documentos mascarados', () => {
  const p = parseDadosPessoais(PERFIL);
  assert.deepEqual(p.secoes.map((s) => s.titulo), ['Dados gerais', 'Documentos', 'Endereço']);
  assert.deepEqual(p.secoes[0].campos.map((c) => c.rotulo), ['Matrícula', 'Nome', 'Sexo', 'Estado civil']);
  const docs = p.secoes[1].campos;
  assert.equal(docs[0].valor, '*********20');
  assert.match(docs[1].valor, /^\*+67$/);
  assert.doesNotMatch(JSON.stringify(p), /123\.456|1\.234\.567/);
  assert.deepEqual(p.secoes[2].campos, [{ rotulo: 'Bairro', valor: 'Centro' }]);
  assert.deepEqual(parseDadosPessoais('<body>nada</body>'), { secoes: [] });
});

test('programa: campos do relatório, com quebras de linha preservadas', () => {
  const html = `<body><table class="visualizacao">
  <tr><th>Componente Curricular:</th><td>XYZ1721 - CABEAMENTO ESTRUTURADO</td></tr>
  <tr><th>Carga Horária:</th><td>90 horas</td></tr>
  <tr><th>Unidade Responsável:</th><td>CAMPUS SOMBRIO</td></tr>
  <tr><th>Tipo do Componente:</th><td>DISCIPLINA</td></tr>
  <tr><th>Ementa:</th><td> Conceitos básicos de cabeamento. </td></tr>
  <tr><th>Modalidade:</th><td>Presencial</td></tr></table>
  <table class="programaRelatorio"><tr><td> Ano-Período: 2026.2 </td></tr>
  <tr><th>Objetivos:</th></tr><tr><td> Implementar cabeamento. </td></tr>
  <tr><th>Conteúdo:</th><td>UNIDADE 1 - Meios<br>1.1 Cabos<br><br><br>UNIDADE 2 - Normas</td></tr></table></body>`;
  const p = parsePrograma(html);
  assert.equal(p.componente, 'XYZ1721 - CABEAMENTO ESTRUTURADO');
  assert.deepEqual([p.cargaHoraria, p.modalidade, p.periodo], ['90 horas', 'Presencial', '2026.2']);
  assert.equal(p.ementa, 'Conceitos básicos de cabeamento.');
  assert.equal(p.conteudo, 'UNIDADE 1 - Meios\n1.1 Cabos\n\nUNIDADE 2 - Normas');
});

test('sanitizar relatório: sem scripts, imagens, links, formulários nem url() externa', () => {
  const out = sanitizarRelatorio(`<html><head><link rel="stylesheet" href="http://x/a.css"><style>@import url(http://x/b.css); p{color:red;background:url(http://x/c.png)}</style><script>roubar()</script></head>
  <body onload="x()"><div id="conteudo"><p onclick="y()">Olá <a href="javascript:z()">link</a></p><img src="/a.png"><form action="/x"><input name="a"></form><iframe src="http://x"></iframe></div><div>fora</div></body></html>`);
  assert.match(out, /Olá/);
  assert.doesNotMatch(out, /color:red/, 'a folha de estilo do SIGAA é descartada (fica só a nossa)');
  assert.doesNotMatch(out, /roubar|onload|onclick|javascript:|<img|<form|<input|<iframe|<link|@import|http:\/\/x|fora/i);
  assert.match(out, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">/);
});

/** Conta as tags de verdade no resultado, relendo com o mesmo parser (não regex no texto). */
const tagsNoResultado = (out: string) => {
  const $ = cheerio.load(out);
  return {
    perigosas: $('img, script, iframe, svg, math, object, embed, link').length,
    comOn: $('*').toArray().filter((e) => Object.keys((e as unknown as { attribs?: Record<string, string> }).attribs ?? {}).some((a) => /^on/i.test(a))).length,
    estilos: $('style').length,
  };
};

test('sanitizar relatório: texto de <style> não consegue fechar a tag e injetar HTML', () => {
  const payloads = [
    '<style></sty</stylele><img src=x onerror=alert(1)></style>', // a remoção em uma passada remontava "</style>"
    '<style>\\3c\\3c/style/style><img src=x onerror=alert(1)></style>', // o mesmo com escape de CSS (\3c é "<")
    '<math><style>&lt;/sty&lt;/stylele&gt;&lt;img src=x onerror=alert(1)&gt;</style></math>', // <style> do MathML decodifica entidades
    '<svg><style>&lt;/style&gt;&lt;img src=x onerror=alert(1)&gt;</style></svg>',
  ];
  for (const p of payloads) {
    const out = sanitizarRelatorio(`<html><head>${p}</head><body><div id="conteudo">${p}<p>ok</p></div></body></html>`);
    assert.match(out, /ok/, p);
    assert.doesNotMatch(out, /onerror|alert\(/i, p);
    assert.deepEqual(tagsNoResultado(out), { perigosas: 0, comOn: 0, estilos: 1 }, p);
  }
});

test('sanitizar relatório: image-set() e src() em style="" também não buscam nada', () => {
  const out = sanitizarRelatorio(`<html><body><div id="conteudo"><p style="background-image:image-set('http://x/a.png' 1x);color:navy">A</p><p style="background:-webkit-image-set(&quot;http://x/b.png&quot; 1x)">B</p><p style="background:src('http://x/c.png')">C</p></div></body></html>`);
  assert.match(out, /color:navy/);
  assert.doesNotMatch(out, /image-set|src\(/i);
});

test('sanitizar relatório: atributos que carregam recursos externos também saem', () => {
  const out = sanitizarRelatorio(`<html><body><div id="conteudo"><table background="http://x/fundo.png"><tr><td style="color:blue;background:url(http://x/rastreio.png)">Matrícula</td></tr></table><img srcset="http://x/a.png 2x"></div></body></html>`);
  assert.match(out, /Matrícula/);
  assert.match(out, /color:blue/);
  assert.doesNotMatch(out, /http:\/\/x|background="/i);
});

test('sanitizar relatório: url() escrita com escapes de CSS também sai', () => {
  const out = sanitizarRelatorio(`<html><head><style>p{background:u\\72l(http://x/a.png)} h1{background:\\75rl(http://x/b.png)}</style></head>
  <body><div id="conteudo"><p style="background:u\\72 l(http://x/c.png);color:green">Texto</p></div></body></html>`);
  assert.match(out, /Texto/);
  assert.match(out, /color:green/);
  assert.doesNotMatch(out, /http:\/\/x/i);
});
