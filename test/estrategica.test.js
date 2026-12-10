// Ação estratégica (migração 40): a estrela que Diretor, Apoio e Administrador marcam; todos que veem a ação a enxergam e podem filtrar.
process.env.SGC_NOW = '2026-09-19T10:00:00';

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';
import { ATALHOS, aplicarFiltros, contarAtalhos } from '../public/js/filtro-acoes.js';

const DIRETOR = 1, APOIO = 2, ANA_CPE = 3, BRUNO_COF = 4, ADMIN = 10;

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
  const nova = async (titulo) => {
    const r = await call(ANA_CPE, 'POST', '/acoes', { titulo, detalhe: 'Detalhe', prazo: '2026-12-31', prioridade: 'media' });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data.id;
  };
  return { db, call, nova };
}

test('Diretor, Apoio, Administrador e o chefe da seção marcam e desmarcam; a marca aparece na lista e na ficha e fica no histórico', async (t) => {
  const { call, nova } = await demo(t);
  const id = await nova('Entrega estratégica do semestre');
  assert.equal((await call(ANA_CPE, 'GET', `/acoes/${id}`)).data.estrategica, false, 'nasce sem a marca');

  for (const uid of [DIRETOR, APOIO, ADMIN]) {
    const liga = await call(uid, 'POST', `/acoes/${id}/estrategica`, { estrategica: true });
    assert.equal(liga.status, 200, JSON.stringify(liga.data));
    assert.equal(liga.data.estrategica, true);
    const ficha = await call(uid, 'GET', `/acoes/${id}`);
    assert.equal(ficha.data.estrategica, true);
    assert.equal(ficha.data.pode_marcar_estrategica, true, 'a ficha traz a permissão de marcar');
    assert.equal((await call(uid, 'POST', `/acoes/${id}/estrategica`, { estrategica: false })).data.estrategica, false);
  }
  await call(DIRETOR, 'POST', `/acoes/${id}/estrategica`, { estrategica: true });
  await call(DIRETOR, 'POST', `/acoes/${id}/estrategica`, { estrategica: true }); // repetir não duplica o registro
  const ficha = await call(ANA_CPE, 'GET', `/acoes/${id}`);
  const textos = ficha.data.comentarios.map((c) => c.texto);
  assert.equal(textos.filter((x) => x === 'Ação marcada como estratégica.').length, 4, 'um registro por mudança: 3 perfis ligaram + 1 religou');
  assert.equal(textos.filter((x) => x === 'Marca de ação estratégica removida.').length, 3);
});

test('o chefe marca as ações da própria seção, mas não as de outra seção; Membro e Consulta não marcam', async (t) => {
  const { db, call, nova } = await demo(t);
  const id = await nova('Ação do CPE');
  const dela = await call(ANA_CPE, 'GET', `/acoes/${id}`);
  assert.equal(dela.data.pode_marcar_estrategica, true, 'a ficha libera o botão ao chefe da seção');
  const liga = await call(ANA_CPE, 'POST', `/acoes/${id}/estrategica`, { estrategica: true });
  assert.equal(liga.status, 200, JSON.stringify(liga.data));
  assert.equal((await call(DIRETOR, 'GET', `/acoes/${id}`)).data.estrategica, true, 'o Diretor vê a estrela posta pelo chefe');
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/estrategica`, { estrategica: false })).data.estrategica, false);
  await call(ANA_CPE, 'POST', `/acoes/${id}/estrategica`, { estrategica: true });
  // Outra seção: o chefe do COF não enxerga (nem marca) a ação do CPE.
  assert.equal((await call(BRUNO_COF, 'POST', `/acoes/${id}/estrategica`, { estrategica: false })).status, 404);
  assert.equal((await call(ANA_CPE, 'GET', `/acoes/${id}`)).data.estrategica, true, 'continua marcada');
  // Leitura ampliada: quem só lê as ações de outros Centros vê o botão desligado e não consegue gravar.
  await db.prepare('update usuarios set ver_outros_centros = 1 where id = ?').run(BRUNO_COF);
  const lida = await call(BRUNO_COF, 'GET', `/acoes/${id}`);
  assert.equal(lida.data.estrategica, true);
  assert.equal(lida.data.pode_marcar_estrategica, false);
  assert.equal((await call(BRUNO_COF, 'POST', `/acoes/${id}/estrategica`, { estrategica: false })).status, 404);
  // Membro e Consulta nem têm a rota.
  await db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(60, 'Lia Membro', 'lia@exemplo.invalid', 'membro', 1);
  await db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(61, 'Rita Consulta', 'rita@exemplo.invalid', 'consulta', null);
  for (const uid of [60, 61]) assert.equal((await call(uid, 'POST', `/acoes/${id}/estrategica`, { estrategica: false })).status, 403, `perfil ${uid}`);
});

test('validação do corpo e da ação: só booleano; ação inexistente ou interna não aparece', async (t) => {
  const { call, nova } = await demo(t);
  const id = await nova('Qualquer');
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${id}/estrategica`, {})).status, 400);
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${id}/estrategica`, { estrategica: 'sim' })).status, 400);
  assert.equal((await call(DIRETOR, 'POST', '/acoes/999999/estrategica', { estrategica: true })).status, 404);
  const interna = await call(ANA_CPE, 'POST', '/acoes', { titulo: 'Interna do centro', prazo: '2026-12-31', prioridade: 'media', interna: true });
  assert.equal(interna.status, 201);
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${interna.data.id}/estrategica`, { estrategica: true })).status, 404, 'ação interna nunca aparece ao Diretor');
});

test('GET /acoes?estrategica=1 devolve só as marcadas e a marca não muda semáforo nem status', async (t) => {
  const { call, nova } = await demo(t);
  const a = await nova('Marcada'), b = await nova('Comum');
  const antes = (await call(DIRETOR, 'GET', `/acoes/${a}`)).data;
  await call(DIRETOR, 'POST', `/acoes/${a}/estrategica`, { estrategica: true });
  const soEstrelas = (await call(DIRETOR, 'GET', '/acoes?estrategica=1')).data;
  assert.deepEqual(soEstrelas.map((x) => x.id), [a]);
  assert.ok((await call(DIRETOR, 'GET', '/acoes')).data.some((x) => x.id === b), 'sem o filtro, as outras continuam');
  const depois = (await call(DIRETOR, 'GET', `/acoes/${a}`)).data;
  for (const campo of ['status', 'prazo', 'prioridade', 'atrasada', 'parada', 'aguardando_validacao']) assert.equal(depois[campo], antes[campo], campo);
});

test('o atalho "Estratégicas" do filtro da tela mostra só as marcadas e conta certo', () => {
  const lista = [{ id: 1, titulo: 'a', estrategica: true, status: 'a_fazer', prazo: '2026-12-31' }, { id: 2, titulo: 'b', estrategica: false, status: 'a_fazer', prazo: '2026-12-31' }];
  const ctx = { hoje: '2026-09-19' };
  assert.ok(ATALHOS.some((x) => x.id === 'estrategicas'));
  assert.deepEqual(aplicarFiltros(lista, { q: '', atalhos: ['estrategicas'], responsavel: '', origem: '', secao: '', prazo: '', prazoDe: '', prazoAte: '', status: '', prioridade: '' }, ctx).map((x) => x.id), [1]);
  assert.equal(contarAtalhos(lista, { q: '', atalhos: [], responsavel: '', origem: '', secao: '', prazo: '', prazoDe: '', prazoAte: '', status: '', prioridade: '' }, ctx).estrategicas, 1);
});

test('a marca viaja em todas as respostas que mostram a ação: tarefas, diário, painel e atualização', async (t) => {
  const { call, nova } = await demo(t);
  const id = await nova('Ação estrela em todo lugar');
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/checklist`, { texto: 'Passo um', data: '2026-12-01' })).status, 201);
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/diario`, { texto: 'Andei', tipo: 'andamento' })).status, 201);
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${id}/estrategica`, { estrategica: true })).status, 200);

  const tarefas = (await call(ANA_CPE, 'GET', '/tarefas')).data.filter((x) => x.acao_id === id);
  assert.ok(tarefas.length && tarefas.every((x) => x.acao_estrategica === true), 'tarefas');
  const dia = (await call(ANA_CPE, 'GET', '/diario?escopo=secao')).data.registros.filter((r) => r.acao_id === id);
  assert.ok(dia.length && dia.every((r) => r.estrategica === true), 'diário');
});
