// Minhas ações em quadro (kanban): alternar a visão, lembrar a escolha, mover pelo "Mover para…" e respeitar as regras do status.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, subir } from './ajuda.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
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

  // "Mover para" em andamento: o cartão muda de coluna.
  await p.select(`.quadro-cartao[data-id="${id}"] [data-mover]`, 'em_andamento');
  await p.waitForFunction((x) => document.querySelector(`[data-coluna="em_andamento"] [data-id="${x}"]`), { timeout: 8000 }, String(id));
  assert.equal((await app.api(CHEFE_COF, 'GET', `/acoes/${id}`)).dados.status, 'em_andamento');

  // Concluir sem tempo: o servidor recusa (422), a ação não muda e a ficha abre para registrar o tempo.
  await p.select(`.quadro-cartao[data-id="${id}"] [data-mover]`, 'concluida');
  await p.waitForSelector('dialog[open]', { timeout: 8000 });
  assert.equal((await app.api(CHEFE_COF, 'GET', `/acoes/${id}`)).dados.status, 'em_andamento');
  await p.keyboard.press('Escape');
  await pausa(300);

  await p.click('[data-visao="lista"]');
  await p.waitForSelector('article.acao');
  assert.equal(await p.$('.quadro'), null);
  assert.deepEqual(p.errosDaPagina, []);
});
