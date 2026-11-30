// Cabeçalho do relatório executivo da ação (GET /api/acoes/:id/cabecalho): o mesmo das atas. Vale o da seção da ação, ou o da mais próxima
// acima dela que tenha um; sem nenhum, o da instituição. Só quem enxerga a ação o recebe, e Consulta e Membro não alcançam a rota.
process.env.SGC_NOW = '2026-09-19T10:00:00';

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

const DIRETOR = 1, APOIO = 2, ANA_CPE = 3, BRUNO_COF = 4;
const CPE = 1;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function demo(t) {
  const db = openDb(':memory:');
  await seed(db);
  const novo = async (nome, perfil, secao) => (await db.prepare('insert into usuarios (nome, email, perfil, secao_id) values (?, ?, ?, ?)')
    .run(nome, `${nome.toLowerCase().replace(/ /g, '.')}@exemplo.invalid`, perfil, secao)).lastInsertRowid;
  const membro = await novo('Marta Lima', 'membro', CPE);
  const consulta = await novo('Rita Consulta', 'consulta', null);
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
  return { db, call, membro, consulta };
}

test('sem cabeçalho próprio, vale o da instituição; com o da seção, vale o da seção', async (t) => {
  const { db, call } = await demo(t);
  await db.prepare("insert into config (chave, valor, empresa_id) values ('ata_cabecalho', 'Instituição\nUnidade', 1)").run();
  const id = (await call(ANA_CPE, 'POST', '/acoes', { titulo: 'Plano de contratações', prazo: '2026-12-31' })).data.id;

  const inst = await call(DIRETOR, 'GET', `/acoes/${id}/cabecalho`);
  assert.equal(inst.status, 200);
  assert.equal(inst.data.origem, 'instituicao');
  assert.equal(inst.data.ata_cabecalho, 'Instituição\nUnidade');
  assert.equal(inst.data.ata_brasao, '');
  assert.ok(!('ata_brasao_esq' in inst.data), 'sem brasão da esquerda cadastrado, a tela aplica o padrão da empresa');

  await call(ANA_CPE, 'PUT', '/reunioes-equipe/cabecalho', { ata_cabecalho: 'Centro de Planejamento\nAta da equipe', ata_brasao: PNG, ata_brasao_esq: PNG });
  for (const uid of [DIRETOR, APOIO, ANA_CPE]) {
    const c = (await call(uid, 'GET', `/acoes/${id}/cabecalho`)).data;
    assert.equal(c.origem, 'secao', `perfil ${uid} recebe o cabeçalho da seção da ação`);
    assert.equal(c.ata_cabecalho, 'Centro de Planejamento\nAta da equipe');
    assert.equal(c.ata_brasao, PNG);
    assert.equal(c.ata_brasao_esq, PNG);
  }
  // Uma ação de outra seção, que não tem cabeçalho próprio, continua com o da instituição.
  const outra = (await call(BRUNO_COF, 'POST', '/acoes', { titulo: 'Fechamento do mês', prazo: '2026-12-31' })).data.id;
  assert.equal((await call(DIRETOR, 'GET', `/acoes/${outra}/cabecalho`)).data.origem, 'instituicao');
});

test('uma ação de subseção usa o cabeçalho da seção mais próxima acima dela que tenha um', async (t) => {
  const { db, call } = await demo(t);
  const sub = (await db.prepare("insert into secoes (nome, sigla, tipo, pai_id, criada_em) values ('Subseção de Teste', 'SUB', 'subsecao', ?, '2026-09-01')").run(CPE)).lastInsertRowid;
  const id = (await db.prepare(`insert into acoes (secao_id, titulo, prazo, prazo_original, criada_em) values (?, 'Ação da subseção', '2026-12-31', '2026-12-31', '2026-09-01T09:00:00')`).run(sub)).lastInsertRowid;
  assert.equal((await call(DIRETOR, 'GET', `/acoes/${id}/cabecalho`)).data.origem, 'instituicao', 'ninguém acima tem cabeçalho próprio');
  await call(ANA_CPE, 'PUT', '/reunioes-equipe/cabecalho', { ata_cabecalho: 'Centro de Planejamento', ata_brasao: PNG, ata_brasao_esq: '' });
  const c = (await call(DIRETOR, 'GET', `/acoes/${id}/cabecalho`)).data;
  assert.equal(c.origem, 'secao');
  assert.equal(c.secao_id, CPE);
  assert.equal(c.ata_brasao_esq, '', 'o brasão da esquerda vazio da seção significa "sem brasão", não o padrão da empresa');
});

test('o cabeçalho respeita quem enxerga a ação; Consulta e Membro não alcançam a rota; ação inexistente dá 404', async (t) => {
  const { call, membro, consulta } = await demo(t);
  const id = (await call(ANA_CPE, 'POST', '/acoes', { titulo: 'Plano de contratações', prazo: '2026-12-31' })).data.id;
  const interna = (await call(ANA_CPE, 'POST', '/acoes', { titulo: 'Assunto interno', prazo: '2026-12-31', interna: true })).data.id;
  assert.equal((await call(consulta, 'GET', `/acoes/${id}/cabecalho`)).status, 403);
  assert.equal((await call(membro, 'GET', `/acoes/${id}/cabecalho`)).status, 403);
  assert.equal((await call(BRUNO_COF, 'GET', `/acoes/${id}/cabecalho`)).status, 404, 'o chefe de outra seção não lê o cabeçalho de uma ação que não enxerga');
  assert.equal((await call(DIRETOR, 'GET', `/acoes/${interna}/cabecalho`)).status, 404, 'ação interna nunca chega ao Diretor');
  assert.equal((await call(DIRETOR, 'GET', '/acoes/999999/cabecalho')).status, 404);
});
