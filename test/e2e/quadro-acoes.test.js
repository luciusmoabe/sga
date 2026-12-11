// Minhas ações em quadro (kanban): alternar a visão, lembrar a escolha, arrastar (de coluna e de posição) e respeitar as regras do status.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, subir } from './ajuda.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
// Simula o arrastar do HTML5: solta o cartão `id` sobre o cartão `sobre` (metade de cima ou de baixo) ou, sem `sobre`, no fim da coluna.
const arrastar = (p, id, status, sobre = null, metade = 'cima') => p.evaluate((i, st, so, m) => {
  const dt = new DataTransfer();
  const origem = document.querySelector(`.quadro-cartao[data-id="${i}"]`);
  const col = document.querySelector(`[data-coluna="${st}"]`);
  const alvo = so ? document.querySelector(`.quadro-cartao[data-id="${so}"]`) : col.querySelector('.quadro-itens');
  const r = alvo.getBoundingClientRect(); const y = m === 'cima' ? r.top + 2 : r.bottom - 2;
  origem.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
  alvo.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: y }));
  alvo.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: y }));
  origem.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
}, id, status, sobre, metade);
const ids = (p, s) => p.$$eval(`[data-coluna="${s}"] .quadro-cartao`, (cs) => cs.map((c) => Number(c.dataset.id)));
const coluna = (p, s) => p.$$eval(`[data-coluna="${s}"] .quadro-cartao h4`, (hs) => hs.map((h) => h.textContent.trim()));

test('Minhas ações: quadro por status, lembrado, com mover e a regra do tempo para concluir', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  const id = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Cartão do quadro', detalhe: 'x', prazo: '2026-12-31', prioridade: 'media' })).dados.id;
  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes');
  await p.waitForSelector('article.acao');
  assert.equal(await p.$('.quadro'), null, 'começa na lista');

  await p.click('[data-visao="quadro"]');
  await p.waitForSelector('.quadro');
  assert.equal((await p.$$('.quadro-coluna')).length, 4);
  assert.ok((await coluna(p, 'a_fazer')).some((x) => x.includes('Cartão do quadro')));

  await p.evaluate(axe);
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((x) => `${x.id}: ${x.nodes[0].html.slice(0, 80)}`));
  assert.deepEqual(v, [], 'o quadro passa no axe');

  await p.reload({ waitUntil: 'networkidle0' }); // lembra a escolha
  await p.waitForSelector('.quadro');

  // Ordenar dentro da coluna: arrastar o último cartão para antes do primeiro; a ordem fica lembrada depois de recarregar.
  const id2 = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Segundo cartão', detalhe: 'x', prazo: '2026-12-31', prioridade: 'media' })).dados.id;
  await p.reload({ waitUntil: 'networkidle0' });
  await p.waitForSelector('.quadro');
  const antes = await ids(p, 'a_fazer');
  assert.ok(antes.includes(id) && antes.includes(id2));
  const ultimo = antes[antes.length - 1], primeiro = antes[0];
  await arrastar(p, ultimo, 'a_fazer', primeiro, 'cima');
  await p.waitForFunction((x) => document.querySelector('[data-coluna="a_fazer"] .quadro-cartao')?.dataset.id === x, { timeout: 5000 }, String(ultimo));
  assert.equal((await ids(p, 'a_fazer'))[0], ultimo);
  assert.equal((await app.api(CHEFE_COF, 'GET', `/acoes/${ultimo}`)).dados.status, 'a_fazer', 'ordenar não muda o status');
  await p.reload({ waitUntil: 'networkidle0' });
  await p.waitForSelector('.quadro');
  assert.equal((await ids(p, 'a_fazer'))[0], ultimo, 'a ordem fica lembrada');
  // Teclado: Alt + seta para baixo desce o cartão uma posição.
  await p.focus(`.quadro-cartao[data-id="${ultimo}"] [data-abrir-quadro]`);
  await p.keyboard.down('Alt'); await p.keyboard.press('ArrowDown'); await p.keyboard.up('Alt');
  await p.waitForFunction((x) => document.querySelector('[data-coluna="a_fazer"] .quadro-cartao')?.dataset.id !== x, { timeout: 5000 }, String(ultimo));
  assert.equal((await ids(p, 'a_fazer'))[1], ultimo);

  // Arrastar para outra coluna: o cartão vira "em andamento".
  await arrastar(p, id, 'em_andamento');
  await p.waitForFunction((x) => document.querySelector(`[data-coluna="em_andamento"] [data-id="${x}"]`), { timeout: 8000 }, String(id));
  assert.equal((await app.api(CHEFE_COF, 'GET', `/acoes/${id}`)).dados.status, 'em_andamento');

  // Concluir sem tempo: o servidor recusa (422), a ação não muda e a ficha abre para registrar o tempo.
  await arrastar(p, id, 'concluida');
  await p.waitForSelector('dialog[open]', { timeout: 8000 });
  assert.equal((await app.api(CHEFE_COF, 'GET', `/acoes/${id}`)).dados.status, 'em_andamento');
  await p.keyboard.press('Escape');
  await pausa(300);

  await p.click('[data-visao="lista"]');
  await p.waitForSelector('article.acao');
  assert.equal(await p.$('.quadro'), null);
  assert.deepEqual(p.errosDaPagina, []);
});

test('Minhas ações no celular: segurar o cartão e arrastar com o dedo muda a coluna e a ordem; mexer logo é rolagem', async (t) => {
  const app = await subir(t); if (!app) return;
  const a1 = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Toque um', detalhe: 'x', prazo: '2026-12-31', prioridade: 'media' })).dados.id;
  const a2 = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Toque dois', detalhe: 'x', prazo: '2026-12-31', prioridade: 'media' })).dados.id;
  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes', { largura: 390, altura: 844, celular: true });
  await p.waitForSelector('article.acao');
  await p.evaluate(() => localStorage.setItem('agilis:visao-acoes', 'quadro'));
  await p.reload({ waitUntil: 'networkidle0' });
  await p.waitForSelector('.quadro');
  const centro = (sel) => p.$eval(sel, (e) => { e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });

  // Mexer o dedo logo de início não pega o cartão: é rolagem.
  let c = await centro(`.quadro-cartao[data-id="${a1}"]`);
  await p.touchscreen.touchStart(c.x, c.y); await p.touchscreen.touchMove(c.x, c.y + 40); await pausa(500); await p.touchscreen.touchEnd();
  assert.equal(await p.$('.quadro-fantasma'), null);
  assert.equal(await p.$('.quadro-cartao.arrastando'), null);

  // Segurar e arrastar para depois do outro cartão da mesma coluna: só a ordem muda.
  c = await centro(`.quadro-cartao[data-id="${a1}"]`);
  const antes = await ids(p, 'a_fazer');
  const alvo = await centro(`.quadro-cartao[data-id="${antes[antes.length - 1] === a1 ? a2 : antes[antes.length - 1]}"]`);
  await p.touchscreen.touchStart(c.x, c.y); await pausa(500);
  assert.ok(await p.$('.quadro-fantasma'), 'o cartão foi pego');
  await p.touchscreen.touchMove(alvo.x, alvo.y + 1); await pausa(100); await p.touchscreen.touchEnd();
  await pausa(300);
  assert.equal(await p.$('.quadro-fantasma'), null);
  assert.equal((await app.api(CHEFE_COF, 'GET', `/acoes/${a1}`)).dados.status, 'a_fazer');
  const depois = await ids(p, 'a_fazer');
  assert.notDeepEqual(depois, antes, 'a ordem mudou');
  assert.deepEqual(p.errosDaPagina, []);
});

test('Quadro: o selo com o nome do responsável quebra de linha e não passa da borda do cartão', async (t) => {
  const app = await subir(t); if (!app) return;
  await app.db.prepare('update usuarios set nome = ? where id = ?').run('Lucius Moabe Damásio Monteiro de Albuquerque Cavalcanti', CHEFE_COF);
  await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Aquisição de Mac Studio M3 Ultra/SGTO/Prossegur', detalhe: 'x', prazo: '2026-12-31', prioridade: 'alta', responsavel_id: CHEFE_COF });
  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes', { largura: 390, altura: 844, celular: true });
  await p.evaluate(() => localStorage.setItem('agilis:visao-acoes', 'quadro'));
  await p.reload({ waitUntil: 'networkidle0' });
  await p.waitForSelector('.quadro-cartao .pilula');
  const fora = await p.$$eval('.quadro-cartao', (cs) => cs.flatMap((c) => {
    const lim = c.getBoundingClientRect();
    return [...c.querySelectorAll('.pilula')].filter((x) => x.getBoundingClientRect().right > lim.right + 0.5).map((x) => x.textContent.trim());
  }));
  assert.deepEqual(fora, [], 'nenhum selo passa da borda do cartão');
  if (process.env.TELA_QUADRO) await p.screenshot({ path: process.env.TELA_QUADRO });
});
