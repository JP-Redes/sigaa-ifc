import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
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

test('tentativas: bloqueia após o limite e libera ao zerar', () => {
  const t = new Tentativas(3, 60_000);
  for (let i = 0; i < 2; i++) t.falha('k');
  assert.equal(t.bloqueado('k'), false);
  t.falha('k');
  assert.equal(t.bloqueado('k'), true);
  assert.equal(t.bloqueado('outra'), false);
  t.zerar('k');
  assert.equal(t.bloqueado('k'), false);
});

test('tentativas: memória limitada', () => {
  const t = new Tentativas(1, 60_000, 5);
  for (let i = 0; i < 100; i++) t.falha(`k${i}`);
  let bloqueadas = 0;
  for (let i = 0; i < 100; i++) if (t.bloqueado(`k${i}`)) bloqueadas++;
  assert.ok(bloqueadas <= 5);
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
let fake: http.Server; let app: Awaited<ReturnType<typeof import('./app.js').criarApp>>;
before(async () => {
  fake = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', () => {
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

test('API: limite de 5 logins por minuto por IP', async () => {
  const codigos: number[] = [];
  for (let i = 0; i < 7; i++) codigos.push((await login(`ip.limite${i}`, 'certa', '4.4.4.4')).statusCode);
  assert.deepEqual(codigos.slice(0, 5), [200, 200, 200, 200, 200]);
  assert.equal(codigos[5], 429);
});

test('API: id de arquivo e turma são validados', async () => {
  const { token } = (await login('quem.baixa', 'certa', '5.5.5.5')).json();
  const h = { authorization: `Bearer ${token}` };
  assert.equal((await app.inject({ method: 'GET', url: '/arquivo?id=../../etc/passwd&turma=x', headers: h })).statusCode, 400);
  assert.equal((await app.inject({ method: 'GET', url: '/arquivo', headers: h })).statusCode, 400);
});
