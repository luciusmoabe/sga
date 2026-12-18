// Checklist de itens dentro da ação: apoio visual, sem efeito no status nem na regra de concluir.
process.env.SGC_NOW = '2026-09-19T10:00:00';

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

const DIRETOR = 1, APOIO = 2, ADMIN = 10;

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
  const chefes = await db.prepare(`select u.id, u.secao_id from usuarios u join secoes s on s.id = u.secao_id
    where u.perfil = 'chefe' and s.pai_id is null order by u.id`).all();
  const nova = async (chefe, titulo = 'Ação para checklist') =>
    (await call(chefe.id, 'POST', '/acoes', { titulo, prazo: '2026-12-31' })).data.id;
  return { db, call, chefes, nova };
}

test('o chefe adiciona, marca, edita e exclui itens do checklist; a contagem aparece na ação', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const [c1, c2] = chefes;
  const id = await nova(c1);

  assert.equal((await call(c1.id, 'POST', `/acoes/${id}/checklist`, { texto: '   ' })).status, 400, 'texto obrigatório');
  const i1 = await call(c1.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Levantar os dados' });
  assert.equal(i1.status, 201);
  assert.equal(i1.data.concluido, false);
  assert.equal(i1.data.pode_marcar, true, 'a tarefa recém-criada já volta com a marca de que pode ser marcada (a tela não a desenha desabilitada)');
  const i2 = await call(c1.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Redigir a minuta' });
  assert.equal(i2.status, 201);

  // Outro Centro não enxerga a ação: nem adiciona, nem marca, nem exclui.
  assert.equal((await call(c2.id, 'POST', `/acoes/${id}/checklist`, { texto: 'x' })).status, 404);
  assert.equal((await call(c2.id, 'PATCH', `/acoes/${id}/checklist/${i1.data.id}`, { concluido: true })).status, 404);
  assert.equal((await call(c2.id, 'DELETE', `/acoes/${id}/checklist/${i1.data.id}`)).status, 404);

  const marcado = await call(c1.id, 'PATCH', `/acoes/${id}/checklist/${i1.data.id}`, { concluido: true });
  assert.equal(marcado.data.pode_marcar, true, 'e a tarefa marcada continua podendo ser desmarcada');
  assert.equal(marcado.status, 200);
  assert.equal(marcado.data.concluido, true);
  assert.ok(marcado.data.concluido_em);

  const editado = await call(c1.id, 'PATCH', `/acoes/${id}/checklist/${i2.data.id}`, { texto: 'Redigir e revisar a minuta' });
  assert.equal(editado.status, 200);
  assert.equal(editado.data.texto, 'Redigir e revisar a minuta');
  assert.equal((await call(c1.id, 'PATCH', `/acoes/${id}/checklist/${i2.data.id}`, { texto: '' })).status, 400);

  // A contagem aparece na própria ação (para o selo "1/2" nas listas).
  const acao = (await call(c1.id, 'GET', `/acoes/${id}`)).data;
  assert.equal(acao.checklist_total, 2);
  assert.equal(acao.checklist_feitos, 1);
  assert.deepEqual(acao.checklist.map((it) => it.texto).sort(), ['Levantar os dados', 'Redigir e revisar a minuta'].sort());

  // Desmarcar limpa quem/quando concluiu; excluir remove e atualiza a contagem.
  const desmarcado = await call(c1.id, 'PATCH', `/acoes/${id}/checklist/${i1.data.id}`, { concluido: false });
  assert.equal(desmarcado.data.concluido, false);
  assert.equal(desmarcado.data.concluido_em, null);
  assert.equal((await call(c1.id, 'DELETE', `/acoes/${id}/checklist/${i2.data.id}`)).status, 200);
  assert.equal((await call(c1.id, 'DELETE', `/acoes/${id}/checklist/999999`)).status, 404);
  const depois = (await call(c1.id, 'GET', `/acoes/${id}`)).data;
  assert.equal(depois.checklist_total, 1);
  assert.equal(depois.checklist_feitos, 0);
});

test('a primeira tarefa inicia a ação; concluir exige tarefas feitas e tempo', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const c = chefes[0];
  const id = await nova(c);
  const item1 = await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Item 1' });
  assert.equal((await call(c.id, 'GET', `/acoes/${id}`)).data.status, 'em_andamento', 'cadastrar a primeira tarefa inicia a ação');
  const item = await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Item 2' });
  await call(c.id, 'PATCH', `/acoes/${id}/checklist/${item.data.id}`, { concluido: true });
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' })).status, 409, 'tarefa em aberto impede concluir');
  await call(c.id, 'PATCH', `/acoes/${id}/checklist/${item1.data.id}`, { concluido: true });
  // Ambos os itens marcados, mas sem tempo registrado: continua recusando concluir.
  await call(c.id, 'PATCH', `/acoes/${id}/checklist/999999999`, {}); // no-op, não deveria quebrar nada
  const acaoAntes = (await call(c.id, 'GET', `/acoes/${id}`)).data;
  assert.equal(acaoAntes.status, 'em_andamento', 'marcar itens não muda o status sozinho');
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' })).status, 422, 'ainda exige tempo, mesmo com checklist completo');
  await call(c.id, 'POST', `/acoes/${id}/tempo`, { minutos: 10 });
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' })).status, 200);
});

test('Diretor, Apoio e Administrador só consultam; Diretor e Apoio nem veem ações internas', async (t) => {
  const { db, call, chefes, nova } = await demo(t);
  const id = await nova(chefes[0]);
  const item = await call(chefes[0].id, 'POST', `/acoes/${id}/checklist`, { texto: 'Item' });
  for (const uid of [DIRETOR, APOIO]) {
    assert.equal((await call(uid, 'POST', `/acoes/${id}/checklist`, { texto: 'x' })).status, 403);
    assert.equal((await call(uid, 'PATCH', `/acoes/${id}/checklist/${item.data.id}`, { concluido: true })).status, 403);
    assert.equal((await call(uid, 'GET', `/acoes/${id}`)).data.checklist.length, 1, `${uid} consulta o checklist`);
  }
  assert.equal((await call(ADMIN, 'POST', `/acoes/${id}/checklist`, { texto: 'Do Administrador' })).status, 201);

  const interna = await db.prepare(`select id from acoes where interna = 1 and compartilhada = 0 and status != 'concluida' and encerrada = 0 and arquivada = 0 limit 1`).get();
  assert.ok(interna);
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${interna.id}/checklist`, { texto: 'x' })).status, 404);
  assert.equal((await call(ADMIN, 'POST', `/acoes/${interna.id}/checklist`, { texto: 'x' })).status, 201);
});

test('ação encerrada não aceita mais mudanças no checklist; excluir a ação apaga os itens', async (t) => {
  const { db, call, chefes, nova } = await demo(t);
  const c = chefes[0];
  const id = await nova(c);
  const item = await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Item' });
  await call(c.id, 'PATCH', `/acoes/${id}/checklist/${item.data.id}`, { concluido: true });
  await call(c.id, 'POST', `/acoes/${id}/tempo`, { minutos: 5 });
  await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' });
  await db.prepare('update acoes set demanda_diretor = 1 where id = ?').run(id); // só a demanda do Diretor pede o aceite dele
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${id}/encerrar`, {})).status, 200);
  assert.equal((await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Tarde demais' })).status, 409);
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}/checklist/${item.data.id}`, { concluido: false })).status, 409);
  assert.equal((await call(c.id, 'DELETE', `/acoes/${id}/checklist/${item.data.id}`)).status, 409);

  const outra = await nova(c, 'Outra ação');
  await call(c.id, 'POST', `/acoes/${outra}/checklist`, { texto: 'Vai sumir com a ação' });
  assert.equal((await db.prepare('select count(*) n from acao_checklist where acao_id = ?').get(outra)).n, 1);
  assert.equal((await call(c.id, 'DELETE', `/acoes/${outra}`)).status, 200);
  assert.equal((await db.prepare('select count(*) n from acao_checklist where acao_id = ?').get(outra)).n, 0);
});

test('excluir usuário com itens de checklist registrados é recusado', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const c = chefes[0];
  const id = await nova(c);
  await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Fica no histórico' });
  const r = await call(ADMIN, 'DELETE', `/usuarios/${c.id}`);
  assert.equal(r.status, 409);
  assert.match(r.data.erro, /itens de checklist/);
});

test('tarefas têm data e responsável opcionais e saem ordenadas por data, as sem data no fim', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const ana = chefes[0]; // CPE; a subseção IND tem a chefe Gabriela (9)
  const GABRIELA_IND = 9;
  const id = await nova(ana);

  const resp = (await call(ana.id, 'GET', `/acoes/${id}/responsaveis`)).data;
  assert.deepEqual(resp.map((u) => u.id).sort(), [ana.id, GABRIELA_IND].sort(), 'titular da seção e chefe da subseção');
  assert.equal((await call(DIRETOR, 'GET', `/acoes/${id}/responsaveis`)).status, 403, 'só quem gere as tarefas');

  const semData = await call(ana.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Sem data' });
  assert.equal(semData.status, 201);
  assert.equal(semData.data.data, null);
  assert.equal(semData.data.responsavel_id, null);
  const depois = await call(ana.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Depois', data: '2026-10-05', responsavel_id: GABRIELA_IND });
  assert.equal(depois.data.responsavel_nome, 'Gabriela Sena');
  const antes = await call(ana.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Antes', data: '2026-09-15', responsavel_id: ana.id });
  assert.equal(antes.data.atrasada, true, 'data passada e não feita');

  assert.equal((await call(ana.id, 'POST', `/acoes/${id}/checklist`, { texto: 'X', data: '15/09/2026' })).status, 400);
  assert.equal((await call(ana.id, 'POST', `/acoes/${id}/checklist`, { texto: 'X', responsavel_id: chefes[1].id })).status, 400, 'chefe de outro Centro');
  assert.equal((await call(ana.id, 'POST', `/acoes/${id}/checklist`, { texto: 'X', responsavel_id: DIRETOR })).status, 400);

  const ordem = async () => (await call(ana.id, 'GET', `/acoes/${id}`)).data.checklist.map((x) => x.texto);
  assert.deepEqual(await ordem(), ['Antes', 'Depois', 'Sem data']);

  // Mudar a data reordena; limpar data e responsável manda a tarefa para o fim.
  await call(ana.id, 'PATCH', `/acoes/${id}/checklist/${semData.data.id}`, { data: '2026-09-01' });
  assert.deepEqual(await ordem(), ['Sem data', 'Antes', 'Depois']);
  const limpa = await call(ana.id, 'PATCH', `/acoes/${id}/checklist/${depois.data.id}`, { data: '', responsavel_id: null });
  assert.equal(limpa.data.data, null);
  assert.equal(limpa.data.responsavel_nome, null);
  assert.deepEqual(await ordem(), ['Sem data', 'Antes', 'Depois']);

  const feita = await call(ana.id, 'PATCH', `/acoes/${id}/checklist/${antes.data.id}`, { concluido: true });
  assert.equal(feita.data.atrasada, false, 'feita não fica atrasada');
  assert.equal((await call(ana.id, 'PATCH', `/acoes/${id}/checklist/${antes.data.id}`, { responsavel_id: chefes[1].id })).status, 400);
});

test('excluir usuário responsável por tarefa é recusado', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const id = await nova(chefes[0]);
  await call(chefes[0].id, 'POST', `/acoes/${id}/checklist`, { texto: 'Com a subseção', responsavel_id: 9 });
  const r = await call(ADMIN, 'DELETE', '/usuarios/9');
  assert.equal(r.status, 409);
  assert.match(r.data.erro, /tarefas sob sua responsabilidade/);
});

test('tarefas iniciam a ação ao serem cadastradas (uma a uma, em lista colada ou na criação); sem tarefa, diário e tempo esperam o início', async (t) => {
  const { call, chefes } = await demo(t);
  const c = chefes[0];
  const status = async (id) => (await call(c.id, 'GET', `/acoes/${id}`)).data.status;
  const criar = async (corpo = {}) => (await call(c.id, 'POST', '/acoes', { titulo: 'Ação', prazo: '2026-12-31', ...corpo })).data.id;

  const semTarefa = await criar();
  assert.equal(await status(semTarefa), 'a_fazer');
  const diario = await call(c.id, 'POST', `/acoes/${semTarefa}/diario`, { texto: 'Algo' });
  assert.equal(diario.status, 409);
  assert.match(diario.data.erro, /em andamento/);
  assert.equal((await call(c.id, 'POST', `/acoes/${semTarefa}/tempo`, { minutos: 10 })).status, 409);
  assert.equal((await call(c.id, 'GET', `/acoes/${semTarefa}`)).data.pode_registrar_diario, false);

  const lote = await criar();
  await call(c.id, 'POST', `/acoes/${lote}/checklist/lote`, { itens: [{ texto: 'A' }, { texto: 'B' }] });
  assert.equal(await status(lote), 'em_andamento');
  assert.equal((await call(c.id, 'POST', `/acoes/${lote}/diario`, { texto: 'Agora vai' })).status, 201);

  const comTarefas = await criar({ tarefas: ['Primeira'] });
  assert.equal(await status(comTarefas), 'em_andamento');

  // Ação já bloqueada ou concluída não volta para "em andamento" por ganhar tarefa.
  const bloqueada = await criar();
  await call(c.id, 'PATCH', `/acoes/${bloqueada}`, { status: 'em_andamento' });
  await call(c.id, 'POST', `/acoes/${bloqueada}/impedimentos`, { descricao: 'Parada', bloquear: true });
  await call(c.id, 'POST', `/acoes/${bloqueada}/checklist`, { texto: 'Item' });
  assert.equal(await status(bloqueada), 'bloqueada');
});

test('não conclui com tarefa em aberto: marque todas ou exclua a desnecessária', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const c = chefes[0];
  const id = await nova(c);
  const i1 = (await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Feita' })).data.id;
  const i2 = (await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Dispensável' })).data.id;
  await call(c.id, 'POST', `/acoes/${id}/tempo`, { minutos: 10 });
  await call(c.id, 'PATCH', `/acoes/${id}/checklist/${i1}`, { concluido: true });
  const recusa = await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' });
  assert.equal(recusa.status, 409);
  assert.match(recusa.data.erro, /1 tarefa não concluída/);
  await call(c.id, 'DELETE', `/acoes/${id}/checklist/${i2}`);
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' })).status, 200);
});

test('ação concluída não admite tarefa desmarcada nem nova em aberto: reabra a ação antes', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const c = chefes[0];
  const id = await nova(c);
  const i1 = (await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Feita' })).data.id;
  await call(c.id, 'PATCH', `/acoes/${id}/checklist/${i1}`, { concluido: true });
  await call(c.id, 'POST', `/acoes/${id}/tempo`, { minutos: 10 });
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'concluida' })).status, 200);

  const desmarcar = await call(c.id, 'PATCH', `/acoes/${id}/checklist/${i1}`, { concluido: false });
  assert.equal(desmarcar.status, 409);
  assert.match(desmarcar.data.erro, /Reabra a ação/);
  assert.equal((await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Nova' })).status, 409);
  assert.equal((await call(c.id, 'POST', `/acoes/${id}/checklist/lote`, { itens: [{ texto: 'Aberta' }] })).status, 409);
  assert.equal((await call(c.id, 'POST', `/acoes/${id}/checklist/lote`, { itens: [{ texto: 'Já feita', concluido: true }] })).status, 409, 'nem tarefa já marcada entra em ação concluída');
  const pedido = await call(c.id, 'POST', `/acoes/${id}/pedido-prazo`, { novo_prazo: '2027-12-31', justificativa: 'Motivo' });
  assert.equal(pedido.status, 409);
  assert.match(pedido.data.erro, /Reabra a ação/);
  const ponto = await call(c.id, 'POST', `/acoes/${id}/pontos-atencao`, { descricao: 'Algo a observar' });
  assert.equal(ponto.status, 409);
  assert.match(ponto.data.erro, /Reabra a ação/);
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}/checklist/${i1}`, { texto: 'Feita (texto ajustado)' })).status, 200, 'editar o texto segue permitido');

  await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'em_andamento' });
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}/checklist/${i1}`, { concluido: false })).status, 200, 'reaberta, a tarefa se desmarca');
});

test('ação com tarefa concluída não volta para "a fazer"', async (t) => {
  const { call, chefes, nova } = await demo(t);
  const c = chefes[0];
  const id = await nova(c);
  const item = (await call(c.id, 'POST', `/acoes/${id}/checklist`, { texto: 'Primeira' })).data;
  assert.equal((await call(c.id, 'GET', `/acoes/${id}`)).data.status, 'em_andamento', 'a tarefa inicia a ação');
  assert.equal((await call(c.id, 'PATCH', `/acoes/${id}/checklist/${item.id ?? item.item?.id}`, { concluido: true })).status, 200);
  const r = await call(c.id, 'PATCH', `/acoes/${id}`, { status: 'a_fazer' });
  assert.equal(r.status, 409);
  assert.match(r.data.erro, /tarefa conclu/);
  assert.equal((await call(c.id, 'GET', `/acoes/${id}`)).data.status, 'em_andamento');
});

