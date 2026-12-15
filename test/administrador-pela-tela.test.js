// Conceder e retirar o perfil Administrador pela tela de usuários (PATCH /api/usuarios/:id): o Diretor e o Administrador fazem,
// o vínculo com a Diretoria Adjunta (Diretor Adjunto) vai na mesma edição e o sistema nunca fica sem Administrador ativo.
process.env.SGC_NOW = '2026-09-19T10:00:00';

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

const DIRETOR = 1, APOIO = 2, CPE = 3, COF = 4, ADMIN = 10;

async function demo(t) {
  const db = openDb(':memory:');
  await seed(db);
  const server = createApp(db, { auth: { mode: 'demo' } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise((ok) => server.close(ok)); await db.close(); });
  const call = async (uid, method, caminho, body) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api${caminho}`, {
      method, headers: { 'x-user-id': String(uid), 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  return { db, call };
}

test('o Administrador e o Diretor tornam qualquer pessoa Administrador, e o novo age como tal', async (t) => {
  const { call } = await demo(t);
  const a = await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'administrador' }); // era chefe de seção
  assert.equal(a.status, 200);
  assert.equal(a.data.perfil, 'administrador');
  assert.equal(a.data.secao_id, null, 'a seção de chefe não vale para o Administrador');
  assert.equal((await call(CPE, 'GET', '/usuarios')).status, 200, 'o novo Administrador gere contas');
  const b = await call(DIRETOR, 'PATCH', `/usuarios/${APOIO}`, { perfil: 'administrador' }); // o Diretor também concede
  assert.equal(b.status, 200);
  assert.equal(b.data.perfil, 'administrador');
  assert.equal((await call(DIRETOR, 'PATCH', `/usuarios/${ADMIN}`, { nome: 'Administradora Geral' })).status, 200, 'o Diretor altera um Administrador');
  assert.equal((await call(COF, 'PATCH', `/usuarios/${CPE}`, { perfil: 'chefe' })).status, 403, 'o chefe não mexe em perfis');
});

test('o Administrador pode ser rebaixado ou desativado enquanto restar outro ativo', async (t) => {
  const { call } = await demo(t);
  assert.equal((await call(ADMIN, 'PATCH', `/usuarios/${ADMIN}`, { perfil: 'apoio' })).status, 409, 'o único Administrador não se rebaixa');
  assert.equal((await call(DIRETOR, 'PATCH', `/usuarios/${ADMIN}`, { ativo: false })).status, 409, 'nem o Diretor deixa o sistema sem Administrador');
  assert.equal((await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'administrador' })).status, 200);
  const rebaixa = await call(CPE, 'PATCH', `/usuarios/${ADMIN}`, { perfil: 'consulta' }); // o novo substitui o antigo
  assert.equal(rebaixa.status, 200);
  assert.equal(rebaixa.data.perfil, 'consulta');
  assert.equal((await call(ADMIN, 'GET', '/usuarios')).status, 403, 'quem foi rebaixado perde o acesso de gestão');
  assert.equal((await call(CPE, 'PATCH', `/usuarios/${CPE}`, { ativo: false })).status, 409, 'o último não se desativa');
  assert.equal((await call(DIRETOR, 'PATCH', `/usuarios/${ADMIN}`, { perfil: 'administrador' })).status, 200, 'e dá para devolver o perfil');
});

test('Diretor Adjunto: o vínculo com a Diretoria Adjunta vai na mesma edição e só vale para ela', async (t) => {
  const { call } = await demo(t);
  const da = (await call(ADMIN, 'POST', '/secoes', { nome: 'Diretoria Adjunta', tipo: 'diretoria_adjunta' })).data.id;
  assert.ok(da, 'a Diretoria Adjunta foi criada');
  const promovido = await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'administrador', secao_id: da });
  assert.equal(promovido.status, 200);
  assert.equal(promovido.data.secao_id, da, 'vinculado à Diretoria Adjunta');
  // outra seção não vale para o Administrador
  assert.equal((await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { secao_id: 2 })).status, 400);
  // desvincular: continua Administrador, sem seção
  const solto = await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { secao_id: null });
  assert.equal(solto.data.secao_id, null);
  assert.equal(solto.data.perfil, 'administrador');
  // ao voltar a ser membro, a Diretoria Adjunta não fica gravada
  const volta = await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'membro', secao_id: 2 });
  assert.equal(volta.status, 200);
  assert.equal(volta.data.secao_id, 2);
  // sem informar a seção, sair do perfil Administrador não herda a Diretoria Adjunta
  await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'administrador', secao_id: da });
  assert.equal((await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'membro' })).status, 400, 'membro precisa de uma seção ativa');
});

test('conta inativa não vira Administrador', async (t) => {
  const { call } = await demo(t);
  await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { ativo: false });
  assert.equal((await call(ADMIN, 'PATCH', `/usuarios/${CPE}`, { perfil: 'administrador' })).status, 400);
});
