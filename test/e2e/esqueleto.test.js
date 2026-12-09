// Troca de tela lenta: a pessoa vê um esqueleto na hora (e não a tela antiga parada); telas rápidas não piscam nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, subir } from './ajuda.js';

test('tela que demora mostra o esqueleto e depois o conteúdo', async (t) => {
  const app = await subir(t); if (!app) return;
  const p = await app.abrir(CHEFE_COF, '#/inicio');
  await p.waitForSelector('#conteudo h1');
  await p.setRequestInterception(true);
  p.on('request', (req) => { if (req.url().includes('/api/acoes')) setTimeout(() => req.continue(), 900); else req.continue(); });
  await p.evaluate(() => { location.hash = '#/minhas-acoes'; });
  await p.waitForSelector('#conteudo .esqueleto', { timeout: 5000 });
  assert.equal(await p.$eval('#conteudo', (e) => e.getAttribute('aria-busy')), 'true');
  await p.waitForSelector('#conteudo article.acao, #conteudo .vazio, #conteudo h1', { timeout: 10000 });
  await p.waitForFunction(() => !document.querySelector('#conteudo .esqueleto'), { timeout: 10000 });
  assert.deepEqual(p.errosDaPagina, []);
});
