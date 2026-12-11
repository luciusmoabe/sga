// Modelos de ação, duplicar ação e mover tarefa pela tela (chefe do COF): criar a ação a partir de um modelo, duplicar pela ficha,
// salvar a ação como modelo, gerenciar a lista de modelos e mover uma tarefa para outra ação. Cada janela passa pelo axe.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, subir } from './ajuda.js';

const violacoes = (p, axe, raiz) => p.evaluate(async (js, r) => { eval(js); return (await window.axe.run(document.querySelector(r), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => `${v.id}: ${v.nodes[0].target}`); }, axe, raiz);
const enviar = (p, sel) => p.evaluate((s) => document.querySelector(s).closest('dialog').querySelector('button[type="submit"]').click(), sel);
const tarefasDe = async (app, id) => (await app.api(CHEFE_COF, 'GET', `/acoes/${id}`)).dados.checklist.map((c) => c.texto);

test('Chefe: cria a ação a partir de um modelo, com as tarefas, e ajusta antes de criar', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  await app.api(CHEFE_COF, 'POST', '/modelos-acao', { nome: 'Processo de licitação', titulo: 'Conduzir a licitação', detalhe: 'Passo a passo padrão', prioridade: 'alta', tarefas: ['Minuta do edital', 'Pesquisa de preços', 'Parecer jurídico'] });
  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes');
  await p.waitForSelector('#btn-nova-acao');
  await p.click('#btn-nova-acao');
  await p.waitForSelector('dialog[open] #na-modelo');
  await p.select('#na-modelo', (await p.$eval('#na-modelo option:nth-child(2)', (o) => o.value)));
  assert.equal(await p.$eval('#na-titulo', (e) => e.value), 'Conduzir a licitação');
  assert.equal(await p.$eval('#na-detalhe', (e) => e.value), 'Passo a passo padrão');
  assert.equal(await p.$eval('#na-prio', (e) => e.value), 'alta');
  assert.equal(await p.$eval('#na-tarefas', (e) => e.value), 'Minuta do edital\nPesquisa de preços\nParecer jurídico');
  assert.deepEqual(await violacoes(p, axe, 'dialog[open]'), [], 'a nova ação com modelo não tem violações de acessibilidade');
  // Ajusta: tira uma tarefa e muda o título.
  await p.$eval('#na-tarefas', (e) => { e.value = 'Minuta do edital\nParecer jurídico'; });
  await p.$eval('#na-titulo', (e) => { e.value = 'Licitação do almoxarifado'; });
  await enviar(p, '#na-titulo');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'));
  const lista = (await app.api(CHEFE_COF, 'GET', '/acoes')).dados;
  const nova = lista.find((a) => a.titulo === 'Licitação do almoxarifado');
  assert.ok(nova, 'a ação criada aparece na lista');
  assert.deepEqual(await tarefasDe(app, nova.id), ['Minuta do edital', 'Parecer jurídico']);
  assert.deepEqual(p.errosDaPagina, []);
});

test('Chefe: duplica pela ficha, salva como modelo, gerencia modelos e move uma tarefa', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  const a = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Plano de contratações', detalhe: 'Consolidar as demandas', prazo: '2026-12-31', prioridade: 'media' })).dados.id;
  for (const x of ['Levantar as demandas', 'Consolidar a planilha', 'Enviar ao Diretor']) await app.api(CHEFE_COF, 'POST', `/acoes/${a}/checklist`, { texto: x });
  const b = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Relatório trimestral', prazo: '2026-12-30' })).dados.id;

  const p = await app.abrir(CHEFE_COF, `#/acao/${a}`);
  await p.waitForSelector('dialog[open] [data-duplicar]');

  // Mover: a tarefa vai para a outra ação.
  await p.click('dialog[open] [data-mover-check]');
  await p.waitForSelector('#mv-destino');
  assert.deepEqual(await violacoes(p, axe, 'dialog[open]:last-of-type'), [], 'mover tarefa não tem violações de acessibilidade');
  await p.select('#mv-destino', String(b));
  await enviar(p, '#mv-destino');
  await p.waitForFunction(() => document.querySelectorAll('dialog[open] [data-mover-check]').length === 2, { timeout: 10000 });
  assert.deepEqual(await tarefasDe(app, b), ['Levantar as demandas']);
  assert.equal((await tarefasDe(app, a)).length, 2);

  // Duplicar: desmarca uma tarefa; a ficha da cópia abre no lugar.
  await p.click('dialog[open] [data-duplicar]');
  await p.waitForSelector('#du-titulo');
  assert.deepEqual(await violacoes(p, axe, 'dialog[open]:last-of-type'), [], 'duplicar não tem violações de acessibilidade');
  assert.equal(await p.$eval('#du-titulo', (e) => e.value), 'Cópia de Plano de contratações');
  await p.$eval('#du-titulo', (e) => { e.value = 'Plano de contratações 2027'; });
  await p.click('dialog[open]:last-of-type input[name="tarefas"]'); // desmarca a primeira
  await enviar(p, '#du-titulo');
  await p.waitForFunction(() => document.querySelector('dialog[open] h2')?.textContent.includes('Plano de contratações 2027') || document.querySelector('dialog[open]')?.textContent.includes('Plano de contratações 2027'), { timeout: 10000 });
  const copia = (await app.api(CHEFE_COF, 'GET', '/acoes')).dados.find((x) => x.titulo === 'Plano de contratações 2027');
  assert.ok(copia, 'a cópia existe');
  assert.deepEqual(await tarefasDe(app, copia.id), ['Enviar ao Diretor']);

  // Salvar como modelo (pela ficha da cópia, que já está aberta) e ver na lista de modelos.
  await p.waitForSelector('dialog[open] [data-salvar-modelo]');
  await p.click('dialog[open] [data-salvar-modelo]');
  await p.waitForSelector('#mo-nome');
  assert.equal(await p.$eval('#mo-tarefas', (e) => e.value), 'Enviar ao Diretor');
  assert.deepEqual(await violacoes(p, axe, 'dialog[open]:last-of-type'), [], 'salvar como modelo não tem violações de acessibilidade');
  await enviar(p, '#mo-nome');
  await p.waitForFunction(() => !document.querySelector('#mo-nome'));
  const modelos = (await app.api(CHEFE_COF, 'GET', '/modelos-acao')).dados;
  assert.equal(modelos.length, 1);
  assert.deepEqual(modelos[0].tarefas, ['Enviar ao Diretor']);

  // A lista de modelos pela nova ação: edita e exclui.
  const q = await app.abrir(CHEFE_COF, '#/minhas-acoes');
  await q.waitForSelector('#btn-nova-acao');
  await q.click('#btn-nova-acao');
  await q.waitForSelector('#na-modelos');
  await q.click('#na-modelos');
  await q.waitForSelector('[data-editar-modelo]');
  assert.deepEqual(await violacoes(q, axe, 'dialog[open]'), [], 'a lista de modelos não tem violações de acessibilidade');
  await q.click('[data-excluir-modelo]');
  await q.waitForFunction(() => document.querySelector('dialog[open] [data-novo-modelo]') && !document.querySelector('[data-excluir-modelo]'), { timeout: 10000 });
  assert.equal((await app.api(CHEFE_COF, 'GET', '/modelos-acao')).dados.length, 0);
  assert.deepEqual(q.errosDaPagina, []);
});

test('Chefe: cola uma lista na ficha e cada linha vira uma tarefa, a marcada com ✅ já concluída', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  const a = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Pagamentos', prazo: '2026-12-31' })).dados.id;
  const p = await app.abrir(CHEFE_COF, `#/acao/${a}`);
  await p.waitForSelector('dialog[open] [data-colar-lista]');
  await p.click('dialog[open] [data-colar-lista]');
  await p.waitForSelector('#cl-texto');
  const lista = ['* ✅📄 020.10550.2026.0022395-56 - Serviços SET26 (OK - LIQUIDADO)', '* ⚠️ 020.10550.2026.0026972-61 - Serviços NOV26 (Aguardando NF)', '* ❌ IDB NOV26 falta chegar NF'];
  await p.type('#cl-texto', lista.join('\n'));
  await p.waitForFunction(() => document.querySelector('#cl-previa').textContent.startsWith('3 tarefas serão criadas, 1 já concluída'));
  assert.deepEqual(await violacoes(p, axe, 'dialog[open]:last-of-type'), [], 'colar lista não tem violações de acessibilidade');
  await enviar(p, '#cl-texto');
  await p.waitForFunction(() => document.querySelectorAll('dialog[open] [data-mover-check]').length === 3, { timeout: 10000 });
  const t3 = (await app.api(CHEFE_COF, 'GET', `/acoes/${a}`)).dados.checklist;
  assert.deepEqual(t3.map((x) => [x.texto, x.concluido]), [
    ['020.10550.2026.0022395-56 - Serviços SET26 (OK - LIQUIDADO)', true],
    ['020.10550.2026.0026972-61 - Serviços NOV26 (Aguardando NF)', false],
    ['IDB NOV26 falta chegar NF', false],
  ]);
  assert.deepEqual(p.errosDaPagina, []);
});

test('Membro: cria um modelo só seu, usa na nova ação e o chefe não o vê', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  const MARINA = 60;
  await app.db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(MARINA, 'Marina Costa', 'marina@exemplo.invalid', 'membro', 2);
  const p = await app.abrir(MARINA, '#/minhas-acoes');
  await p.waitForSelector('#btn-nova-acao');
  await p.click('#btn-nova-acao');
  await p.waitForSelector('dialog[open] #na-modelos');
  await p.click('#na-modelos');
  await p.waitForSelector('dialog[open] [data-novo-modelo]');
  await p.click('[data-novo-modelo]');
  await p.waitForSelector('dialog[open] #mo-nome');
  assert.equal(await p.$('dialog[open] input[name="escopo"]'), null, 'o membro só cria modelo pessoal: sem escolha de escopo');
  await p.type('#mo-nome', 'Minha rotina');
  await p.type('#mo-titulo', 'Rotina semanal');
  await p.type('#mo-tarefas', 'Passo um\nPasso dois');
  assert.deepEqual(await violacoes(p, axe, 'dialog[open]'), [], 'o formulário do modelo pessoal não tem violações de acessibilidade');
  await enviar(p, '#mo-nome');
  await p.waitForFunction(() => document.querySelector('dialog[open] [data-editar-modelo]'), { timeout: 10000 });
  assert.match(await p.$eval('dialog[open]', (d) => d.textContent), /Meus modelos[\s\S]*Minha rotina[\s\S]*pessoal/);
  const meus = (await app.api(MARINA, 'GET', '/modelos-acao')).dados;
  assert.equal(meus.length, 1);
  assert.equal(meus[0].pessoal, true);
  assert.deepEqual(meus[0].tarefas, ['Passo um', 'Passo dois']);
  assert.deepEqual((await app.api(CHEFE_COF, 'GET', '/modelos-acao')).dados, [], 'o chefe não vê o modelo pessoal do membro');
  assert.deepEqual(p.errosDaPagina, []);
});
