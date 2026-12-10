// Minhas ações: "Ocultar concluídas" tira as concluídas da aba "Todas ativas", e a última escolha fica lembrada neste navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, subir } from './ajuda.js';

const titulos = (p) => p.$$eval('article.acao h3', (hs) => hs.map((h) => h.textContent));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

test('Minhas ações: ocultar concluídas na aba "Todas ativas", com a escolha lembrada', async (t) => {
  const app = await subir(t); if (!app) return;
  const id = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Entrega já feita', detalhe: 'x', prazo: '2026-12-31', prioridade: 'media' })).dados.id;
  await app.api(CHEFE_COF, 'PATCH', `/acoes/${id}`, { status: 'em_andamento' });
  await app.api(CHEFE_COF, 'POST', `/acoes/${id}/tempo`, { minutos: 30 });
  assert.equal((await app.api(CHEFE_COF, 'PATCH', `/acoes/${id}`, { status: 'concluida' })).status, 200);

  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes');
  await p.waitForSelector('article.acao');
  assert.ok((await titulos(p)).some((x) => x.includes('Entrega já feita')), 'começa mostrando as concluídas');
  assert.equal(await p.$eval('#ma-ocultar-concl', (c) => c.checked), false);

  await p.click('#ma-ocultar-concl');
  await pausa(300);
  assert.ok(!(await titulos(p)).some((x) => x.includes('Entrega já feita')), 'a concluída some de "Todas ativas"');
  assert.match(await p.$eval('[data-aba="ativas"]', (b) => b.textContent), /Todas ativas \(2\)/);
  await p.click('[data-aba="concluidas"]');
  assert.ok((await titulos(p)).some((x) => x.includes('Entrega já feita')), 'a aba Concluídas continua mostrando');
  assert.equal(await p.$('#ma-ocultar-concl'), null, 'a opção só aparece em "Todas ativas"');

  await p.reload({ waitUntil: 'networkidle0' }); // lembra a escolha
  await p.waitForSelector('article.acao, .cartao');
  assert.equal(await p.$eval('#ma-ocultar-concl', (c) => c.checked), true);
  assert.ok(!(await titulos(p)).some((x) => x.includes('Entrega já feita')));

  await p.click('#ma-ocultar-concl');
  await pausa(300);
  assert.ok((await titulos(p)).some((x) => x.includes('Entrega já feita')), 'desmarcar traz de volta');
  assert.deepEqual(p.errosDaPagina, []);
});
