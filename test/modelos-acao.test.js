// Duplicar ação, mover tarefa entre ações e modelos de ação (migração 39): só as descrições andam de um lugar para outro.
process.env.SGC_NOW = '2026-09-19T10:00:00';

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

const DIRETOR = 1, ANA_CPE = 3, BRUNO_COF = 4, GABRIELA_IND = 9;
const CPE = 1;
const LIA_CPE = 52, LEO_CPE = 53; // membros criados pelo teste
const PRAZO = '2026-12-31';

async function demo(t) {
  const db = openDb(':memory:');
  await seed(db);
  const ins = db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)');
  await ins.run(LIA_CPE, 'Lia Campos', 'lia@exemplo.invalid', 'membro', CPE);
  await ins.run(LEO_CPE, 'Leo Dias', 'leo@exemplo.invalid', 'membro', CPE);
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
  /** Ação do CPE, criada pela Ana, com as tarefas dadas. */
  const nova = async (titulo, tarefas = [], extra = {}) => {
    const r = await call(ANA_CPE, 'POST', '/acoes', { titulo, detalhe: `Detalhe de ${titulo}`, prazo: PRAZO, prioridade: 'alta', ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    for (const texto of tarefas) assert.equal((await call(ANA_CPE, 'POST', `/acoes/${r.data.id}/checklist`, { texto })).status, 201);
    return r.data.id;
  };
  return { db, call, nova };
}

test('duplicar: leva só as descrições (título, detalhe, prioridade e tarefas) e nada do andamento', async (t) => {
  const { db, call, nova } = await demo(t);
  const id = await nova('Preparar a licitação', ['Minuta do edital', 'Pesquisa de preços', 'Parecer jurídico'], { responsavel_id: LIA_CPE });
  const tarefas = await db.prepare('select id from acao_checklist where acao_id = ? order by ordem').all(id);
  await call(ANA_CPE, 'PATCH', `/acoes/${id}/checklist/${tarefas[0].id}`, { concluido: true, data: '2026-10-01', responsavel_id: LIA_CPE });
  await call(ANA_CPE, 'POST', `/acoes/${id}/comentarios`, { texto: 'Comentário que não deve ir' });
  await call(ANA_CPE, 'POST', `/acoes/${id}/diario`, { tipo: 'andamento', texto: 'Registro que não deve ir' });
  await call(ANA_CPE, 'POST', `/acoes/${id}/impedimentos`, { descricao: 'Impedimento que não deve ir', critico: false });

  const r = await call(ANA_CPE, 'POST', `/acoes/${id}/duplicar`, { titulo: 'Preparar a licitação (2º lote)', prazo: '2027-02-10' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.tarefas_copiadas, 3);
  const copia = await call(ANA_CPE, 'GET', `/acoes/${r.data.id}`);
  assert.equal(copia.data.titulo, 'Preparar a licitação (2º lote)');
  assert.equal(copia.data.detalhe, 'Detalhe de Preparar a licitação');
  assert.equal(copia.data.prazo, '2027-02-10');
  assert.equal(copia.data.prioridade, 'alta');
  assert.equal(copia.data.status, 'a_fazer');
  assert.equal(copia.data.responsavel_id, null, 'o responsável não vai junto');
  assert.deepEqual(copia.data.checklist.map((c) => c.texto), ['Minuta do edital', 'Pesquisa de preços', 'Parecer jurídico']);
  assert.ok(copia.data.checklist.every((c) => !c.concluido && !c.data && !c.responsavel_id), 'tarefas chegam abertas, sem data nem responsável');
  assert.equal(copia.data.diario.length, 0);
  assert.equal(copia.data.impedimentos.length, 0);
  assert.equal(copia.data.tempo_total, 0);
  assert.deepEqual(copia.data.comentarios.map((c) => c.texto.includes('não deve ir')), [false], 'só o comentário de criação');
  assert.match(copia.data.comentarios[0].texto, /cópia da ação nº/);
  // A original continua intacta.
  assert.equal((await db.prepare('select count(*) n from acao_checklist where acao_id = ?').get(id)).n, 3);
});

test('duplicar: escolhe as tarefas, exige título e prazo, e respeita quem pode', async (t) => {
  const { db, call, nova } = await demo(t);
  const id = await nova('Plano de trabalho', ['A', 'B', 'C']);
  const ids = (await db.prepare('select id from acao_checklist where acao_id = ? order by ordem').all(id)).map((x) => x.id);
  const so = await call(ANA_CPE, 'POST', `/acoes/${id}/duplicar`, { titulo: 'Só duas', prazo: PRAZO, tarefas: [ids[0], ids[2]] });
  assert.equal(so.status, 201);
  assert.deepEqual((await call(ANA_CPE, 'GET', `/acoes/${so.data.id}`)).data.checklist.map((c) => c.texto), ['A', 'C']);
  const nenhuma = await call(ANA_CPE, 'POST', `/acoes/${id}/duplicar`, { titulo: 'Sem tarefas', prazo: PRAZO, tarefas: [] });
  assert.equal(nenhuma.data.tarefas_copiadas, 0);
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/duplicar`, { prazo: PRAZO })).status, 400);
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/duplicar`, { titulo: 'x' })).status, 400);
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/duplicar`, { titulo: 'x', prazo: PRAZO, tarefas: 'A' })).status, 400);
  // Outra seção não enxerga a ação; Diretor e Consulta não duplicam; o membro só duplica o que executa.
  assert.equal((await call(BRUNO_COF, 'POST', `/acoes/${id}/duplicar`, { titulo: 'x', prazo: PRAZO })).status, 404);
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${id}/duplicar`, { titulo: 'x', prazo: PRAZO })).status, 403);
  assert.equal((await call(LEO_CPE, 'POST', `/acoes/${id}/duplicar`, { titulo: 'x', prazo: PRAZO })).status, 403, 'membro que não executa a ação');
  const daLia = (await call(LIA_CPE, 'POST', '/acoes', { titulo: 'Da Lia', prazo: PRAZO })).data.id;
  const d = await call(LIA_CPE, 'POST', `/acoes/${daLia}/duplicar`, { titulo: 'Da Lia, de novo', prazo: PRAZO });
  assert.equal(d.status, 201);
  assert.equal(d.data.criado_por, LIA_CPE);
});

test('duplicar: a cópia não herda a origem (demanda do Diretor) nem a reunião', async (t) => {
  const { db, call } = await demo(t);
  const r = await call(DIRETOR, 'POST', '/diretrizes', { titulo: 'Demanda do Diretor', prazo: PRAZO, destino: 'especificos', secoes: [CPE] });
  const original = (await db.prepare('select id from acoes where diretriz_id = ? and secao_id = ?').get(r.data.id, CPE)).id;
  const c = await call(ANA_CPE, 'POST', `/acoes/${original}/duplicar`, { titulo: 'Desdobramento', prazo: PRAZO });
  assert.equal(c.status, 201, JSON.stringify(c.data));
  const linha = await db.prepare('select diretriz_id, demanda_diretor, demandante_externo, acao_pai_id, apresentada_em, responsavel_id from acoes where id = ?').get(c.data.id);
  assert.equal(linha.diretriz_id, null);
  assert.equal(linha.demanda_diretor, 0);
  assert.equal(linha.demandante_externo, null);
  assert.equal(linha.apresentada_em, null);
});

test('mover tarefa: vai para outra ação que a pessoa executa, com comentário nas duas e sem apagar o estado', async (t) => {
  const { db, call, nova } = await demo(t);
  const a = await nova('Origem', ['Tarefa 1', 'Tarefa 2']);
  const b = await nova('Destino', ['Já tinha']);
  const [t1] = await db.prepare('select id from acao_checklist where acao_id = ? order by ordem').all(a);
  await call(ANA_CPE, 'PATCH', `/acoes/${a}/checklist/${t1.id}`, { concluido: true, data: '2026-10-05' });
  const destinos = await call(ANA_CPE, 'GET', `/acoes/${a}/destinos-de-tarefa`);
  assert.equal(destinos.status, 200);
  assert.ok(destinos.data.some((d) => d.id === b) && !destinos.data.some((d) => d.id === a), 'a própria ação não é destino');

  const m = await call(ANA_CPE, 'POST', `/acoes/${a}/checklist/${t1.id}/mover`, { acao_destino_id: b });
  assert.equal(m.status, 200, JSON.stringify(m.data));
  assert.equal(m.data.acao_id, b);
  assert.equal(m.data.concluido, true);
  assert.equal(m.data.data, '2026-10-05');
  const origem = (await call(ANA_CPE, 'GET', `/acoes/${a}`)).data;
  const destino = (await call(ANA_CPE, 'GET', `/acoes/${b}`)).data;
  assert.deepEqual(origem.checklist.map((c) => c.texto), ['Tarefa 2']);
  assert.deepEqual(destino.checklist.map((c) => c.texto).sort(), ['Já tinha', 'Tarefa 1']);
  assert.deepEqual((await db.prepare('select texto from acao_checklist where acao_id = ? order by ordem').all(b)).map((c) => c.texto), ['Já tinha', 'Tarefa 1'], 'chega no fim da lista');
  assert.ok(origem.comentarios.some((c) => /movida para a ação nº/.test(c.texto)));
  assert.ok(destino.comentarios.some((c) => /recebida da ação nº/.test(c.texto)));
});

test('mover tarefa: recusa destino de outra pessoa, concluído, o mesmo, e tarefa com registros no diário', async (t) => {
  const { db, call, nova } = await demo(t);
  const a = await nova('Origem', ['Com diário', 'Sem diário']);
  const [comDiario, semDiario] = await db.prepare('select id from acao_checklist where acao_id = ? order by ordem').all(a);
  const b = await nova('Destino');
  const mover = (uid, de, iid, para) => call(uid, 'POST', `/acoes/${de}/checklist/${iid}/mover`, { acao_destino_id: para });

  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${a}/diario`, { tipo: 'andamento', texto: 'Andei', tarefa_id: comDiario.id })).status, 201);
  const comReg = await mover(ANA_CPE, a, comDiario.id, b);
  assert.equal(comReg.status, 409);
  assert.match(comReg.data.erro, /diário de progresso/);

  assert.equal((await mover(ANA_CPE, a, semDiario.id, a)).status, 400, 'mesma ação');
  assert.equal((await mover(ANA_CPE, a, semDiario.id, 99999)).status, 404, 'destino inexistente');
  assert.equal((await mover(ANA_CPE, a, 99999, b)).status, 404, 'tarefa inexistente');
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${a}/checklist/${semDiario.id}/mover`, {})).status, 400);

  const doCof = (await call(BRUNO_COF, 'POST', '/acoes', { titulo: 'Do COF', prazo: PRAZO })).data.id;
  assert.equal((await mover(ANA_CPE, a, semDiario.id, doCof)).status, 404, 'ação de outra seção');
  assert.equal((await mover(BRUNO_COF, a, semDiario.id, doCof)).status, 404, 'tarefa de outra seção');
  assert.equal((await mover(DIRETOR, a, semDiario.id, b)).status, 403, 'o Diretor não executa');

  // Destino concluído ou arquivado não recebe.
  await call(ANA_CPE, 'PATCH', `/acoes/${b}`, { status: 'em_andamento' });
  await call(ANA_CPE, 'POST', `/acoes/${b}/tempo`, { minutos: 10 });
  await call(ANA_CPE, 'PATCH', `/acoes/${b}`, { status: 'concluida' });
  assert.equal((await mover(ANA_CPE, a, semDiario.id, b)).status, 409);
});

test('mover tarefa: o membro só move entre ações que executa e o responsável da seção continua', async (t) => {
  const { db, call, nova } = await demo(t);
  const daLia1 = (await call(LIA_CPE, 'POST', '/acoes', { titulo: 'Lia 1', prazo: PRAZO })).data.id;
  const daLia2 = (await call(LIA_CPE, 'POST', '/acoes', { titulo: 'Lia 2', prazo: PRAZO })).data.id;
  await call(LIA_CPE, 'POST', `/acoes/${daLia1}/checklist`, { texto: 'Minha tarefa' });
  const [tarefa] = await db.prepare('select id from acao_checklist where acao_id = ?').all(daLia1);
  const daAna = await nova('Da Ana', []);
  const mover = (uid, para) => call(uid, 'POST', `/acoes/${daLia1}/checklist/${tarefa.id}/mover`, { acao_destino_id: para });
  assert.equal((await mover(LIA_CPE, daAna)).status, 403, 'a ação da Ana não é dela');
  assert.deepEqual((await call(LIA_CPE, 'GET', `/acoes/${daLia1}/destinos-de-tarefa`)).data.map((d) => d.id), [daLia2]);
  assert.equal((await mover(LIA_CPE, daLia2)).status, 200);

  // O responsável da tarefa, quando é da seção da ação que recebe, continua.
  const outra = await nova('Outra da Ana', ['Com responsável']);
  const [comResp] = await db.prepare('select id from acao_checklist where acao_id = ?').all(outra);
  assert.equal((await call(ANA_CPE, 'PATCH', `/acoes/${outra}/checklist/${comResp.id}`, { responsavel_id: LEO_CPE })).status, 200);
  const m = await call(ANA_CPE, 'POST', `/acoes/${outra}/checklist/${comResp.id}/mover`, { acao_destino_id: daAna });
  assert.equal(m.status, 200, JSON.stringify(m.data));
  assert.equal(m.data.responsavel_id, LEO_CPE);
  assert.equal(m.data.responsavel_retirado, false);
});

test('modelos: o chefe cria, edita e exclui; o membro e as subseções usam; outras seções não enxergam', async (t) => {
  const { call } = await demo(t);
  const criar = await call(ANA_CPE, 'POST', '/modelos-acao', { nome: 'Licitação simples', titulo: 'Conduzir a licitação', detalhe: 'Passo a passo', prioridade: 'alta', tarefas: ['Minuta', ' ', 'Edital', 'Julgamento'] });
  assert.equal(criar.status, 201, JSON.stringify(criar.data));
  assert.deepEqual(criar.data.tarefas, ['Minuta', 'Edital', 'Julgamento'], 'linha vazia sai');
  assert.equal(criar.data.pode_gerir, true);
  const id = criar.data.id;

  assert.equal((await call(ANA_CPE, 'POST', '/modelos-acao', { nome: 'licitação SIMPLES', titulo: 'x' })).status, 409, 'nome repetido na seção');
  assert.equal((await call(ANA_CPE, 'POST', '/modelos-acao', { titulo: 'x' })).status, 400);
  assert.equal((await call(ANA_CPE, 'POST', '/modelos-acao', { nome: 'y' })).status, 400);
  assert.equal((await call(ANA_CPE, 'POST', '/modelos-acao', { nome: 'z', titulo: 'z', tarefas: Array(41).fill('t') })).status, 400);

  const lista = (uid) => call(uid, 'GET', '/modelos-acao');
  const lia = await lista(LIA_CPE);
  assert.equal(lia.status, 200);
  assert.deepEqual(lia.data.map((m) => m.id), [id]);
  assert.equal(lia.data[0].pode_gerir, false);
  assert.deepEqual((await lista(GABRIELA_IND)).data.map((m) => m.id), [id], 'a subseção usa o modelo da seção acima');
  assert.deepEqual((await lista(BRUNO_COF)).data, [], 'outra seção não enxerga');
  assert.equal((await call(DIRETOR, 'GET', '/modelos-acao')).status, 403);

  assert.equal((await call(LIA_CPE, 'POST', '/modelos-acao', { nome: 'a', titulo: 'a' })).status, 403, 'membro não grava modelo');
  assert.equal((await call(GABRIELA_IND, 'PUT', `/modelos-acao/${id}`, { nome: 'a', titulo: 'a' })).status, 403, 'a subseção usa mas não altera o da seção acima');
  assert.equal((await call(BRUNO_COF, 'PUT', `/modelos-acao/${id}`, { nome: 'a', titulo: 'a' })).status, 404);
  assert.equal((await call(BRUNO_COF, 'DELETE', `/modelos-acao/${id}`)).status, 404);

  const ed = await call(ANA_CPE, 'PUT', `/modelos-acao/${id}`, { nome: 'Licitação simples v2', titulo: 'Conduzir', tarefas: ['Só uma'] });
  assert.equal(ed.status, 200, JSON.stringify(ed.data));
  assert.deepEqual(ed.data.tarefas, ['Só uma']);
  assert.equal(ed.data.nome, 'Licitação simples v2');
  assert.equal((await call(ANA_CPE, 'DELETE', `/modelos-acao/${id}`)).status, 200);
  assert.deepEqual((await lista(ANA_CPE)).data, []);
});

test('criar ação a partir de um modelo: as tarefas vão em POST /acoes, só com o texto, e a lista é validada', async (t) => {
  const { db, call } = await demo(t);
  const r = await call(ANA_CPE, 'POST', '/acoes', { titulo: 'Licitação 2027', prazo: PRAZO, tarefas: ['Minuta', 'Edital', '  ', 'Julgamento'] });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const itens = await db.prepare('select texto, concluido, data, responsavel_id, ordem from acao_checklist where acao_id = ? order by ordem').all(r.data.id);
  assert.deepEqual(itens.map((i) => i.texto), ['Minuta', 'Edital', 'Julgamento']);
  assert.deepEqual(itens.map((i) => i.ordem), [1, 2, 3]);
  assert.equal((await call(ANA_CPE, 'POST', '/acoes', { titulo: 'x', prazo: PRAZO, tarefas: 'Minuta' })).status, 400);
  assert.equal((await call(ANA_CPE, 'POST', '/acoes', { titulo: 'x', prazo: PRAZO, tarefas: Array(41).fill('t') })).status, 400);
});

test('lista colada: cria várias tarefas de uma vez, algumas já concluídas, na ordem, e respeita quem pode', async (t) => {
  const { db, call, nova } = await demo(t);
  const id = await nova('Pagamentos de setembro', ['Já existia']);
  const r = await call(ANA_CPE, 'POST', `/acoes/${id}/checklist/lote`, { itens: [{ texto: 'Processo 1 (OK)', concluido: true }, { texto: '  ' }, { texto: 'Processo 2' }] });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.criadas, 2);
  const linhas = await db.prepare('select texto, concluido, concluido_por, ordem from acao_checklist where acao_id = ? order by ordem').all(id);
  assert.deepEqual(linhas.map((l) => [l.texto, l.concluido, l.ordem]), [['Já existia', 0, 1], ['Processo 1 (OK)', 1, 2], ['Processo 2', 0, 3]]);
  assert.equal(linhas[1].concluido_por, ANA_CPE);
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/checklist/lote`, { itens: [] })).status, 400);
  assert.equal((await call(ANA_CPE, 'POST', `/acoes/${id}/checklist/lote`, { itens: Array(101).fill({ texto: 'x' }) })).status, 400);
  assert.equal((await call(BRUNO_COF, 'POST', `/acoes/${id}/checklist/lote`, { itens: [{ texto: 'x' }] })).status, 404);
  assert.equal((await call(DIRETOR, 'POST', `/acoes/${id}/checklist/lote`, { itens: [{ texto: 'x' }] })).status, 403);
  assert.equal((await call(LEO_CPE, 'POST', `/acoes/${id}/checklist/lote`, { itens: [{ texto: 'x' }] })).status, 403, 'membro que não executa a ação');
});

test('modelos pessoais: só o dono vê, usa, altera e exclui; o membro também cria os seus; não aparecem para a seção', async (t) => {
  const { call } = await demo(t);
  const lista = (uid) => call(uid, 'GET', '/modelos-acao');
  // O membro cria um modelo pessoal (o da seção continua sendo do chefe).
  assert.equal((await call(LIA_CPE, 'POST', '/modelos-acao', { nome: 'Meu roteiro', titulo: 'x' })).status, 403, 'sem escopo, é modelo da seção: só o chefe');
  const dela = await call(LIA_CPE, 'POST', '/modelos-acao', { nome: 'Meu roteiro', titulo: 'Rotina da Lia', tarefas: ['Passo 1', 'Passo 2'], escopo: 'pessoal' });
  assert.equal(dela.status, 201, JSON.stringify(dela.data));
  assert.equal(dela.data.pessoal, true);
  assert.equal(dela.data.pode_gerir, true);
  assert.equal((await call(LIA_CPE, 'POST', '/modelos-acao', { nome: 'MEU roteiro', titulo: 'x', escopo: 'pessoal' })).status, 409, 'nome repetido entre os dela');

  // Ninguém mais o enxerga: nem o colega, nem o chefe, nem a subseção.
  assert.deepEqual((await lista(LIA_CPE)).data.map((m) => m.id), [dela.data.id]);
  for (const outro of [LEO_CPE, ANA_CPE, GABRIELA_IND]) assert.deepEqual((await lista(outro)).data, [], `usuário ${outro} não vê o modelo pessoal`);
  assert.equal((await call(ANA_CPE, 'PUT', `/modelos-acao/${dela.data.id}`, { nome: 'a', titulo: 'a' })).status, 404);
  assert.equal((await call(LEO_CPE, 'DELETE', `/modelos-acao/${dela.data.id}`)).status, 404);

  // O mesmo nome vale para outra pessoa e para a seção, sem conflito.
  assert.equal((await call(LEO_CPE, 'POST', '/modelos-acao', { nome: 'Meu roteiro', titulo: 'Rotina do Leo', escopo: 'pessoal' })).status, 201);
  const daSecao = await call(ANA_CPE, 'POST', '/modelos-acao', { nome: 'Meu roteiro', titulo: 'Da seção', escopo: 'secao' });
  assert.equal(daSecao.status, 201, 'a seção pode ter um modelo com o mesmo nome de um pessoal');
  assert.equal(daSecao.data.pessoal, false);
  assert.deepEqual((await lista(LIA_CPE)).data.map((m) => m.pessoal).sort(), [false, true], 'a Lia vê o da seção e o dela');
  // A chefe também tem os pessoais dela, que não vão para a equipe.
  const daAna = await call(ANA_CPE, 'POST', '/modelos-acao', { nome: 'Só meu', titulo: 'Da Ana', escopo: 'pessoal' });
  assert.equal(daAna.status, 201);
  assert.equal((await lista(LIA_CPE)).data.some((m) => m.id === daAna.data.id), false);

  // Edita e exclui o próprio; o de seção segue sendo só do chefe.
  assert.equal((await call(LIA_CPE, 'PUT', `/modelos-acao/${dela.data.id}`, { nome: 'Meu roteiro v2', titulo: 'y', tarefas: ['Só um'] })).status, 200);
  assert.equal((await call(LIA_CPE, 'PUT', `/modelos-acao/${daSecao.data.id}`, { nome: 'a', titulo: 'a' })).status, 403);
  assert.equal((await call(LIA_CPE, 'DELETE', `/modelos-acao/${daSecao.data.id}`)).status, 403);
  assert.equal((await call(LIA_CPE, 'DELETE', `/modelos-acao/${dela.data.id}`)).status, 200);
  assert.equal((await call(DIRETOR, 'POST', '/modelos-acao', { nome: 'd', titulo: 'd', escopo: 'pessoal' })).status, 403, 'o Diretor não cria ação por modelo');
});
