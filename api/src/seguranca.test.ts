import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { Sessoes, Tentativas, usuarioPermitido, validarCredenciais } from './seguranca.js';

test('credenciais: só strings no formato esperado', () => {
  assert.deepEqual(validarCredenciais({ usuario: ' joao.pedro ', senha: 'abc' }), { usuario: 'joao.pedro', senha: 'abc' });
  for (const ruim of [null, [], 'x', 5, {}, { usuario: 'ab', senha: 'x' }, { usuario: 'ok_user', senha: '' },
    { usuario: { a: 1 }, senha: 'x' }, { usuario: 'ok_user', senha: ['x'] }, { usuario: 'a b c', senha: 'x' },
    { usuario: 'ok_user', senha: 'a\nb' }, { usuario: 'ok_user', senha: 'x'.repeat(129) }, { usuario: 'u'.repeat(65), senha: 'x' }]) {
    assert.equal(validarCredenciais(ruim), null, JSON.stringify(ruim));
  }
});

test('lista de usuários permitidos é opcional e ignora maiúsculas', () => {
  assert.equal(usuarioPermitido('qualquer', undefined), true);
  assert.equal(usuarioPermitido('Ana', 'ana, bia'), true);
  assert.equal(usuarioPermitido('carlos', 'ana,bia'), false);
});

const bloqueado = (t: Tentativas, k: string) => t.restante(k) > 0;

test('tentativas: bloqueia após o limite e libera ao zerar', () => {
  const t = new Tentativas(3, 60_000);
  for (let i = 0; i < 2; i++) t.falha('k');
  assert.equal(bloqueado(t, 'k'), false);
  t.falha('k');
  assert.equal(bloqueado(t, 'k'), true);
  assert.equal(bloqueado(t, 'outra'), false);
  t.zerar('k');
  assert.equal(bloqueado(t, 'k'), false);
});

test('tentativas: memória limitada, e cheia continua bloqueando (sai a chave mais antiga)', () => {
  const t = new Tentativas(1, 60_000, 5);
  for (let i = 0; i < 100; i++) t.falha(`k${i}`);
  let bloqueadas = 0;
  for (let i = 0; i < 100; i++) if (bloqueado(t, `k${i}`)) bloqueadas++;
  assert.equal(bloqueadas, 5);
  assert.equal(bloqueado(t, 'k99'), true, 'a falha mais recente sempre conta');
  assert.equal(bloqueado(t, 'k0'), false);
});

test('sessões: limite total, limite por usuário, formato do token e vida máxima', async () => {
  const s = new Sessoes<number>({ max: 3, porUsuario: 2, ociosoMs: 60_000, absolutoMs: 60_000 });
  const a1 = s.criar('a', 1); const a2 = s.criar('a', 2); const a3 = s.criar('a', 3);
  assert.match(a1, /^[a-f0-9]{64}$/);
  assert.equal(s.obter(a1), undefined, 'a mais antiga do usuário sai');
  assert.equal(s.obter(a2), 2); assert.equal(s.obter(a3), 3);
  s.criar('b', 4);
  assert.throws(() => s.criar('c', 5), /ocupado/);
  assert.equal(s.obter('lixo'), undefined);
  assert.equal(s.obter(undefined), undefined);
  const curta = new Sessoes<number>({ max: 5, porUsuario: 5, ociosoMs: 60_000, absolutoMs: 5 });
  const t = curta.criar('x', 1);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(curta.obter(t), undefined, 'vida máxima vale mesmo com uso contínuo');
});

// ---- API de ponta a ponta contra um SIGAA falso (sem rede externa) ----
// páginas da turma virtual no SIGAA falso (só o necessário para os parsers)
const MENU_AVA = ['Frequência', 'Ver Notas', 'Participantes', 'Plano de Ensino']
  .map((m) => `<a onclick="jsfcljs(document.getElementById('formAva'),{'menu':'${m}'},'');">${m}</a>`).join(' ');
const PAGINAS_AVA: Record<string, string> = {
  'Frequência': '<table><tr><td>05/08/2026</td><td>Presente</td></tr><tr><td>12/08/2026</td><td>2 Faltas</td></tr></table>Número de Aulas definidas pela CH do Componente: 80',
  'Ver Notas': '<table><tr><td>20240001</td><td>ALUNO</td><td>8,0</td><td>7,5</td><td></td><td>7,7</td><td></td><td></td><td></td><td></td></tr></table>',
  'Participantes': '<fieldset><legend>Docentes (1)</legend></fieldset><table class="participantes"><tr><td></td><td><strong>PROF FULANO</strong><br>Departamento: CAMPUS SOMBRIO Usuário: fulano</td></tr></table>',
  'Plano de Ensino': '<table><tr><th>Metodologia</th><td>Aulas práticas</td></tr></table>',
};
const pedidos = { abrirTurma: 0, ava: 0, abrirAntiga: 0 };
const TURMAS_ANTERIORES = `<html><body><form id="j_id_jsp_9_2" action="/sigaa/portais/discente/turmas.jsf"><input type="hidden" name="javax.faces.ViewState" value="j_id3"></form>
<table class="listagem"><tr><th>Disciplina</th><th>Turma</th><th>CH Total</th><th>Horário</th><th></th></tr>
<tr><td class="periodo" colspan="6">2026.2</td></tr>
<tr><td>RCC0001 - REDES DE COMPUTADORES</td><td>01</td><td>60h</td><td>3N12 (01/08/2026 - 01/12/2026)</td><td><a href="#" title="Acessar Turma Virtual" onclick="jsfcljs(document.getElementById('j_id_jsp_9_2'),{'j_id_jsp_9_2:x':'j_id_jsp_9_2:x','frontEndIdTurma':'AAAA1111','inciadoPelaBusca':'true'},'');return false">&gt;</a></td></tr>
<tr><td class="periodo" colspan="6">2026.1</td></tr>
<tr><td>RCC0002 - BANCO DE DADOS</td><td>01</td><td>60h</td><td>4N1234 (19/02/2026 - 29/05/2026)</td><td><a href="#" title="Acessar Turma Virtual" onclick="jsfcljs(document.getElementById('j_id_jsp_9_2'),{'j_id_jsp_9_2:x':'j_id_jsp_9_2:x','frontEndIdTurma':'BBBB2222','inciadoPelaBusca':'true'},'');return false">&gt;</a></td></tr>
</table></body></html>`;
let fake: http.Server; let png: Buffer; let app: Awaited<ReturnType<typeof import('./app.js').criarApp>>;
before(async () => {
  // "foto" grande, como as do SIGAA (ruído não comprime bem)
  png = await sharp({ create: { width: 900, height: 900, channels: 3, background: 0, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toBuffer();
  fake = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', () => {
      if (req.url?.startsWith('/shared/verFoto')) { res.setHeader('content-type', 'image/png'); res.end(png); return; }
      if (req.url?.startsWith('/sigaa/portais/discente/discente.jsf')) {
        if (req.method === 'POST') {
          if (new URLSearchParams(corpo).get('abrir') === 'redes') {
            pedidos.abrirTurma++;
            res.setHeader('content-type', 'text/html; charset=utf-8');
            res.end(`<html><body><form id="formAva" action="/sigaa/ava/index.jsf"></form>${MENU_AVA}<div><h3>1. Introdução (05/08/2026 - 05/08/2026)</h3></div></body></html>`);
            return;
          }
          const acao = new URLSearchParams(corpo).get('jscook_action') ?? '';
          if (acao.includes('declaracaoVinculo')) { res.setHeader('content-type', 'application/pdf'); res.end(Buffer.from('%PDF-1.4 fictício')); return; }
          res.setHeader('content-type', 'text/html; charset=iso-8859-1');
          if (acao.includes('matriculaGraduacao')) {
            res.end(Buffer.from('<html><head><style>h3{color:red} body{background:url(http://x/y.png)}</style><script>roubar()</script></head><body onload="x()"><div id="conteudo"><h3>Comprovante de Solicitação de Matrícula N° 1</h3><a href="javascript:x()">link</a><img src="/a.png"><table><tr><td>Discente: MARIA SOUZA LIMA</td></tr></table></div></body></html>', 'latin1'));
          } else res.end(Buffer.from('<div id="painel-erros"><ul><li>Usuário não autorizado a realizar esta operação.</li></ul></div>', 'latin1'));
          return;
        }
        res.setHeader('content-type', 'text/html; charset=iso-8859-1');
        res.end(`<html><body>Menu Discente Semestre atual: 2026.2<form id="form_turma" action="/sigaa/portais/discente/discente.jsf"></form><table><tr><td class="descricao"><a onclick="jsfcljs(document.getElementById('form_turma'),{'abrir':'redes'},'');">REDES DE COMPUTADORES</a></td><td>Sala 5</td><td>3N12 (01/08/2026 - 01/12/2026)</td></tr></table><form action="/sigaa/portais/discente/discente.jsf"><input name="menu:form_menu_discente" value="menu:form_menu_discente"><input type="hidden" name="javax.faces.ViewState" value="j_id1"></form><script>var m='menu_form_menu_discente_j_id_jsp_1_99_menu:A]#{declaracaoVinculo.emitirDeclaracao}'; var n='menu_form_menu_discente_j_id_jsp_1_99_menu:A]#{matriculaGraduacao.verComprovanteSolicitacoes}'; var o='menu_form_menu_discente_j_id_jsp_1_99_menu:A]#{atestadoFrequencia.emitirAtestadoFrequencia}';</script></body></html>`);
        return;
      }
      if (req.url?.startsWith('/sigaa/portais/discente/turmas.jsf')) {
        res.setHeader('content-type', 'text/html; charset=iso-8859-1');
        if (req.method === 'POST' && new URLSearchParams(corpo).get('frontEndIdTurma') === 'BBBB2222') {
          pedidos.abrirAntiga++;
          res.end(Buffer.from(`<html><body><form id="formAva" action="/sigaa/ava/index.jsf"></form>${MENU_AVA}<div><h3>1. Modelagem (19/02/2026 - 19/02/2026)</h3></div></body></html>`, 'latin1'));
        } else res.end(Buffer.from(TURMAS_ANTERIORES, 'latin1'));
        return;
      }
      if (req.url?.startsWith('/sigaa/ava/index.jsf')) {
        pedidos.ava++;
        res.setHeader('content-type', 'text/html; charset=iso-8859-1');
        const pagina = PAGINAS_AVA[new URLSearchParams(corpo).get('menu') ?? ''] ?? '';
        res.end(Buffer.from(`<html><body><form id="formAva" action="/sigaa/ava/index.jsf"></form>${MENU_AVA}${pagina}</body></html>`, 'latin1'));
        return;
      }
      res.setHeader('content-type', 'text/html; charset=utf-8');
      if (req.url?.startsWith('/sigaa/logar.do')) {
        res.end(new URLSearchParams(corpo).get('user.senha') === 'certa' ? '<a>Sair</a> portais' : 'Usuário e/ou senha inválidos');
      } else res.end('ok');
    });
  });
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r));
  process.env.SIGAA_BASE = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  process.env.ALLOWED_USERS = '';
  app = await (await import('./app.js')).criarApp();
});
after(async () => { await app.close(); fake.close(); });

const login = (usuario: unknown, senha: unknown, ip = '9.9.9.9') =>
  app.inject({ method: 'POST', url: '/login', headers: { 'x-forwarded-for': ip }, payload: { usuario, senha } });

test('API: cabeçalhos de segurança em todas as respostas', async () => {
  const r = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.match(String(r.headers['content-security-policy']), /default-src 'none'/);
});

test('API: rotas protegidas exigem token válido', async () => {
  for (const auth of [undefined, 'Bearer', 'Bearer abc', `Bearer ${'0'.repeat(64)}`, "Bearer ' OR 1=1"]) {
    const r = await app.inject({ method: 'GET', url: '/me', headers: auth ? { authorization: auth } : {} });
    assert.equal(r.statusCode, 401, String(auth));
  }
  assert.equal((await app.inject({ method: 'GET', url: '/arquivo?id=AAAAAAAAAA&turma=x' })).statusCode, 401);
});

test('API: entrada inválida no login é recusada antes de falar com o SIGAA', async () => {
  assert.equal((await login({ $ne: 1 }, 'x', '1.1.1.1')).statusCode, 400);
  assert.equal((await login('abc', ['x'], '1.1.1.2')).statusCode, 400);
  const lixo = await app.inject({ method: 'POST', url: '/login', payload: '[1,2]', headers: { 'content-type': 'application/json' } });
  assert.equal(lixo.statusCode, 400);
  const grande = await app.inject({ method: 'POST', url: '/login', payload: { usuario: 'abc', senha: 'x'.repeat(5000) } });
  assert.equal(grande.statusCode, 413);
});

test('API: login correto devolve token e logout o invalida', async () => {
  const r = await login('aluno.teste', 'certa', '2.2.2.2');
  assert.equal(r.statusCode, 200);
  const { token } = r.json();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal((await app.inject({ method: 'POST', url: '/logout', headers: { authorization: `Bearer ${token}` } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${token}` } })).statusCode, 401);
});

test('API: 5 senhas erradas bloqueiam o usuário, mesmo vindo de IPs diferentes', async () => {
  for (let i = 0; i < 5; i++) {
    const r = await login('alvo.ataque', 'errada', `3.3.3.${i}`);
    assert.equal(r.statusCode, 401, `tentativa ${i}`);
    assert.equal(r.json().erro, 'Usuário ou senha inválidos');
  }
  const bloqueado = await login('alvo.ataque', 'certa', '3.3.3.99');
  assert.equal(bloqueado.statusCode, 429);
  assert.ok(Number(bloqueado.headers['retry-after']) > 0);
  assert.equal((await login('outro.aluno', 'certa', '3.3.3.100')).statusCode, 200, 'outros usuários não são afetados');
});

test('API: sem limite por IP — a turma inteira pode entrar do mesmo IP, e erros de outros não bloqueiam ninguém', async () => {
  const codigos: number[] = [];
  for (let i = 0; i < 40; i++) codigos.push((await login(`mesmo.ip${i}`, 'certa', '4.4.4.4')).statusCode);
  assert.ok(codigos.every((c) => c === 200), String(codigos));
  // muitos erros de usuários diferentes no mesmo IP: cada um só conta para o próprio usuário
  for (let i = 0; i < 30; i++) assert.equal((await login(`errou${i}`, 'errada', '4.4.4.5')).statusCode, 401);
  assert.equal((await login('colega.do.lado', 'certa', '4.4.4.5')).statusCode, 200);
  // muitas requisições seguidas do mesmo IP também passam
  for (let i = 0; i < 150; i++) assert.equal((await app.inject({ method: 'GET', url: '/health', headers: { 'x-forwarded-for': '4.4.4.6' } })).statusCode, 200);
});

test('API: logout aceita JSON vazio (como o app antigo manda) e JSON quebrado continua sendo recusado', async () => {
  const { token } = (await login('quem.sai', 'certa', '2.2.2.3')).json();
  const h = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  assert.equal((await app.inject({ method: 'POST', url: '/logout', headers: h })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${token}` } })).statusCode, 401);
  assert.equal((await app.inject({ method: 'POST', url: '/login', headers: { 'content-type': 'application/json' }, payload: '{"usuario":' })).statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: '/login', headers: { 'content-type': 'application/json' }, payload: '{"__proto__":{"x":1},"usuario":"a.b.c","senha":"x"}' })).statusCode, 400);
});

test('API: campus — muitas senhas erradas no mesmo IP não tiram o login de quem acerta', async () => {
  for (let i = 0; i < 80; i++) assert.equal((await login(`chute${i}`, 'errada', '4.4.4.7')).statusCode, 401, `tentativa ${i}`);
  assert.equal((await login('aluno.legitimo', 'certa', '4.4.4.7')).statusCode, 200);
});

test('API: campus — uma turma inteira entrando ao mesmo tempo não recebe "servidor ocupado"', async () => {
  const r = await Promise.all(Array.from({ length: 15 }, (_, i) => login(`turma.junta${i}`, 'certa', '4.4.4.9')));
  assert.deepEqual(r.map((x) => x.statusCode), Array(15).fill(200));
});

test('API: id de arquivo e turma são validados', async () => {
  const { token } = (await login('quem.baixa', 'certa', '5.5.5.5')).json();
  const h = { authorization: `Bearer ${token}` };
  assert.equal((await app.inject({ method: 'GET', url: '/arquivo?id=../../etc/passwd&turma=x', headers: h })).statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/arquivo', headers: h })).statusCode, 400);
  // id de arquivo válido, mas turma que não é do aluno (ou nenhuma): recusado antes de abrir qualquer coisa no SIGAA
  for (const url of ['/arquivo?id=AAAAAAAAAA&turma=turma-de-outro-aluno', '/arquivo?id=AAAAAAAAAA', '/arquivo?id=AAAAAAAAAA&turma=banco-de-dados-2025-1']) {
    assert.equal((await app.inject({ method: 'GET', url, headers: h })).statusCode, 400, url);
  }
});

test('API: /turma e /foto exigem sessão e validam os parâmetros', async () => {
  assert.equal((await app.inject({ method: 'GET', url: '/turma?id=x' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/foto?id=1&key=abcdefgh' })).statusCode, 401);
  const { token } = (await login('quem.consulta', 'certa', '6.6.6.6')).json();
  const h = { authorization: `Bearer ${token}` };
  for (const url of ['/turma', '/turma?id=../x', '/turma?id=ok&secoes=nada', '/turma?id=ok&secoes=plano,plano,x',
    '/turma?id=ok&secoes=constructor', '/turma?id=ok&secoes=toString,__proto__',
    '/foto', '/foto?id=abc&key=abcdefgh', '/foto?id=123&key=../../x', '/foto?id=123&key=curta']) {
    assert.equal((await app.inject({ method: 'GET', url, headers: h })).statusCode, 400, url);
  }
});

test('API: /foto devolve miniatura leve, em cache e com cabeçalho de cache do aparelho', async () => {
  const { token } = (await login('quem.ve.foto', 'certa', '7.7.7.7')).json();
  const h = { authorization: `Bearer ${token}` };
  const url = '/foto?id=1234567&key=0123456789abcdef0123456789abcdef';
  const r = await app.inject({ method: 'GET', url, headers: h });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['content-type'], 'image/jpeg');
  assert.match(String(r.headers['cache-control']), /private, max-age=\d+/);
  const meta = await sharp(r.rawPayload).metadata();
  assert.deepEqual([meta.width, meta.height], [160, 160]);
  assert.ok(r.rawPayload.length < png.length / 5, `miniatura ${r.rawPayload.length} bytes vs original ${png.length}`);
  const de2 = await app.inject({ method: 'GET', url, headers: h });
  assert.equal(de2.statusCode, 200);
  assert.deepEqual(de2.rawPayload, r.rawPayload);
});

test('API: /perfil e /documento exigem sessão e validam o tipo', async () => {
  assert.equal((await app.inject({ method: 'GET', url: '/perfil' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/documento?tipo=vinculo' })).statusCode, 401);
  const { token } = (await login('quem.pede.doc', 'certa', '8.8.8.8')).json();
  const h = { authorization: `Bearer ${token}` };
  for (const url of ['/documento', '/documento?tipo=historico', '/documento?tipo=../x', '/documento?tipo=__proto__', '/documento?tipo=constructor']) {
    assert.equal((await app.inject({ method: 'GET', url, headers: h })).statusCode, 400, url);
  }
});

test('API: documentos do portal — PDF repassado, comprovante sanitizado, recusa do SIGAA vira erro claro', async () => {
  const { token } = (await login('quem.baixa.doc', 'certa', '8.8.4.4')).json();
  const h = { authorization: `Bearer ${token}` };
  const pdf = await app.inject({ method: 'GET', url: '/documento?tipo=vinculo', headers: h });
  assert.equal(pdf.statusCode, 200);
  assert.equal(pdf.headers['content-type'], 'application/pdf');
  assert.match(String(pdf.headers['content-disposition']), /attachment; filename="declaracao-de-vinculo\.pdf"/);
  assert.ok(pdf.rawPayload.subarray(0, 5).toString() === '%PDF-');

  const comp = await app.inject({ method: 'GET', url: '/documento?tipo=comprovante', headers: h });
  assert.equal(comp.statusCode, 200);
  const { html } = comp.json();
  assert.match(html, /Comprovante de Solicita/);
  assert.match(html, /MARIA SOUZA LIMA/);
  assert.doesNotMatch(html, /roubar|<script|onload|javascript:|<img|http:\/\/x/i);

  const negado = await app.inject({ method: 'GET', url: '/documento?tipo=frequencia', headers: h });
  assert.equal(negado.statusCode, 403);
  assert.match(negado.json().erro, /não autorizado/i);
});

test('API: /detalhes abre cada turma uma vez só e /turma reaproveita os participantes do cache', async () => {
  const { token } = (await login('quem.ve.turma', 'certa', '9.9.9.1')).json();
  const h = { authorization: `Bearer ${token}` };
  const me = await app.inject({ method: 'GET', url: '/me', headers: h });
  assert.equal(me.statusCode, 200);
  const turma = me.json().turmas[0];
  assert.equal(turma.id, 'redes-de-computadores');

  pedidos.abrirTurma = 0;
  const det = await app.inject({ method: 'GET', url: '/detalhes', headers: h });
  assert.equal(det.statusCode, 200);
  const [d] = det.json();
  assert.deepEqual(d.professores, ['PROF FULANO']);
  assert.equal(d.frequencia.dias.length, 2, 'página em ISO-8859-1 lida com acentos');
  assert.equal(d.avaliacoes.av1, '8,0');
  assert.equal(pedidos.abrirTurma, 1, 'participantes vêm pelo menu da página já aberta, sem reabrir a turma');

  const antes = pedidos.ava + pedidos.abrirTurma;
  const part = await app.inject({ method: 'GET', url: `/turma?id=${turma.id}&secoes=participantes`, headers: h });
  assert.equal(part.statusCode, 200);
  assert.equal(part.json().participantes.docentes[0].nome, 'PROF FULANO');
  assert.equal(pedidos.ava + pedidos.abrirTurma, antes, 'veio do cache, sem ir ao SIGAA');

  const plano = await app.inject({ method: 'GET', url: `/turma?id=${turma.id}&secoes=plano`, headers: h });
  assert.equal(plano.json().plano.metodologia, 'Aulas práticas');
  assert.equal((await app.inject({ method: 'GET', url: '/turma?id=outra-turma&secoes=plano', headers: h })).statusCode, 400);
});

test('API: /semestres lista o semestre atual e os anteriores; turma antiga abre pela página de turmas anteriores', async () => {
  const { token } = (await login('quem.ve.antigas', 'certa', '9.9.9.2')).json();
  const h = { authorization: `Bearer ${token}` };
  const r = await app.inject({ method: 'GET', url: '/semestres', headers: h });
  assert.equal(r.statusCode, 200);
  const { atual, semestres } = r.json();
  assert.equal(atual, '2026.2');
  assert.deepEqual(semestres.map((x: { semestre: string }) => x.semestre), ['2026.2', '2026.1']);
  assert.equal(semestres[0].turmas[0].id, 'redes-de-computadores', 'semestre atual usa as turmas do portal (mesmos ids)');
  const antiga = semestres[1].turmas[0];
  assert.equal(antiga.id, 'banco-de-dados-2026-1');
  assert.equal(JSON.stringify(r.json()).includes('BBBB2222'), false, 'o link interno do SIGAA não vai para o app');

  pedidos.abrirAntiga = 0;
  const det = await app.inject({ method: 'GET', url: '/detalhes?semestre=2026.1', headers: h });
  assert.equal(det.statusCode, 200);
  assert.deepEqual(det.json().map((d: { turmaId: string }) => d.turmaId), ['banco-de-dados-2026-1']);
  assert.deepEqual(det.json()[0].professores, ['PROF FULANO']);
  assert.equal(det.json()[0].topicos[0].titulo, 'Modelagem');
  assert.equal(pedidos.abrirAntiga, 1);

  const plano = await app.inject({ method: 'GET', url: `/turma?id=${antiga.id}&secoes=plano`, headers: h });
  assert.equal(plano.statusCode, 200);
  assert.equal(plano.json().plano.metodologia, 'Aulas práticas');

  for (const url of ['/detalhes?semestre=2026', '/detalhes?semestre=../x', '/turma?id=banco-de-dados-2025-1&secoes=plano'])
    assert.equal((await app.inject({ method: 'GET', url, headers: h })).statusCode, 400, url);
  assert.equal((await app.inject({ method: 'GET', url: '/detalhes?semestre=2019.1', headers: h })).statusCode, 404);
  assert.equal((await app.inject({ method: 'GET', url: '/semestres' })).statusCode, 401);
});
