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

test('bootstrap vencido (30 s) não segura a troca de tela: a tela abre com o que já tem e o bootstrap renova por trás', async (t) => {
  const app = await subir(t); if (!app) return;
  const p = await app.abrir(CHEFE_COF, '#/inicio');
  await p.waitForSelector('#conteudo h1');
  // A verificação de lembretes (uma gravação) roda ao entrar e invalida o bootstrap uma vez: uma troca de tela depois dela assenta o bootstrap.
  await new Promise((r) => setTimeout(r, 1500));
  await p.evaluate(() => { location.hash = '#/combinados'; });
  await p.waitForFunction(() => location.hash === '#/combinados' && !document.body.classList.contains('carregando'));
  // Passam 40 s (relógio do navegador) e o /bootstrap passa a demorar 3 s.
  await p.evaluate(() => { const real = Date.now.bind(Date); const salto = 40_000; Date.now = () => real() + salto; });
  await p.setRequestInterception(true);
  let bootstrapPedido = false;
  p.on('request', (req) => { if (req.url().includes('/api/bootstrap')) { bootstrapPedido = true; setTimeout(() => req.continue(), 3000); } else req.continue(); });
  const t0 = Date.now();
  await p.evaluate(() => { location.hash = '#/atas'; });
  await p.waitForFunction(() => location.hash === '#/atas' && !document.body.classList.contains('carregando') && !document.querySelector('#conteudo .esqueleto'), { timeout: 2500 });
  assert.ok(Date.now() - t0 < 2500, 'a tela abriu sem esperar o bootstrap lento');
  assert.ok(bootstrapPedido, 'o bootstrap foi pedido (por trás)');
  assert.deepEqual(p.errosDaPagina, []);
});
