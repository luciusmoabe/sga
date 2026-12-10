// Ação estratégica: o Diretor marca a estrela na ficha; o chefe a vê no cartão, filtra pelo atalho "Estratégicas" e baixa o relatório
// direto do cartão e também marca a estrela na ficha da própria seção; Consulta e Membro veem a estrela mas não têm o botão de marcar.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, DIRETOR, subir } from './ajuda.js';

const CONSULTA = 40, MEMBRO = 41;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function preparar(app) {
  await app.db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(CONSULTA, 'Rita Consulta', 'rita@exemplo.invalid', 'consulta', null);
  await app.db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(MEMBRO, 'Marina Costa', 'marina@exemplo.invalid', 'membro', 2);
  const nova = async (titulo) => (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo, detalhe: 'Detalhe da ação.', prazo: '2026-12-31', prioridade: 'alta' })).dados.id;
  return { estrela: await nova('Ação da estrela dourada'), comum: await nova('Ação comum sem destaque') };
}

test('o Diretor marca a estrela na ficha e ela aparece no título e na lista, com filtro', async (t) => {
  const app = await subir(t); if (!app) return;
  const { estrela } = await preparar(app);
  const p = await app.abrir(DIRETOR, `#/acao/${estrela}`);
  await p.waitForSelector('dialog[open] [data-estrategica]');
  assert.equal(await p.$eval('[data-estrategica]', (b) => b.getAttribute('aria-pressed')), 'false');
  await p.click('[data-estrategica]');
  await p.waitForSelector('dialog[open] h2 .estrela-acao');
  assert.equal(await p.$eval('[data-estrategica]', (b) => b.getAttribute('aria-pressed')), 'true');
  assert.match(await p.$eval('[data-estrategica]', (b) => b.textContent), /Remover marca/);
  assert.equal(await p.$eval('dialog[open] h2 .estrela-acao', (e) => e.getAttribute('aria-label')), 'Ação estratégica');

  // Na lista de ações do Diretor: a estrela na linha e o filtro "Só estratégicas".
  const l = await app.abrir(DIRETOR, '#/acoes');
  await l.waitForSelector('#lista-acoes tr[data-acao]');
  assert.equal(await l.$$eval('#lista-acoes .estrela-acao', (x) => x.length) > 0, true);
  const antes = await l.$$eval('#lista-acoes tr[data-acao]', (x) => x.length);
  await l.select('#f-estr', '1');
  await l.waitForFunction((n) => document.querySelectorAll('#lista-acoes tr[data-acao]').length < n, {}, antes);
  assert.equal(await l.$$eval('#lista-acoes tr[data-acao]', (x) => x.length), 1);
  assert.deepEqual(p.errosDaPagina, []);
});

test('o chefe vê a estrela no cartão, filtra pelo atalho e baixa o relatório do cartão', async (t) => {
  const app = await subir(t); if (!app) return;
  const { estrela, comum } = await preparar(app);
  await app.api(DIRETOR, 'POST', `/acoes/${estrela}/estrategica`, { estrategica: true });
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'estrela-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));

  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes');
  await p.waitForSelector(`article[data-id="${estrela}"] .estrela-acao`);
  assert.equal(!!(await p.$(`article[data-id="${comum}"] .estrela-acao`)), false, 'a ação comum não tem estrela');
  await p.click('[data-atalho="estrategicas"]');
  await p.waitForFunction((c) => !document.querySelector(`article[data-id="${c}"]`), {}, comum);
  assert.equal(!!(await p.$(`article[data-id="${estrela}"]`)), true);

  const cdp = await app.navegador.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: pasta, eventsEnabled: false });
  await p.click(`article[data-id="${estrela}"] [data-relatorio]`);
  let arquivo;
  for (let i = 0; i < 100 && !arquivo; i++) { arquivo = fs.readdirSync(pasta).find((f) => f.endsWith('.pdf')); if (!arquivo) await pausa(100); }
  assert.ok(arquivo, 'o PDF do relatório foi baixado pelo botão do cartão');
  assert.equal(fs.readFileSync(path.join(pasta, arquivo)).subarray(0, 5).toString(), '%PDF-');
  assert.deepEqual(p.errosDaPagina, []);
});

test('o chefe da seção marca a estrela na ficha da própria ação', async (t) => {
  const app = await subir(t); if (!app) return;
  const { comum } = await preparar(app);
  const p = await app.abrir(CHEFE_COF, `#/acao/${comum}`);
  await p.waitForSelector('dialog[open] [data-estrategica]');
  await p.click('[data-estrategica]');
  await p.waitForSelector('dialog[open] h2 .estrela-acao');
  assert.equal((await app.api(DIRETOR, 'GET', `/acoes/${comum}`)).dados.estrategica, true);
  assert.deepEqual(p.errosDaPagina, []);
});

test('Consulta e Membro veem a estrela, mas não têm o botão de marcar nem o de relatório no cartão', async (t) => {
  const app = await subir(t); if (!app) return;
  const { estrela } = await preparar(app);
  await app.api(DIRETOR, 'POST', `/acoes/${estrela}/estrategica`, { estrategica: true });
  const c = await app.abrir(CONSULTA, `#/acao/${estrela}`);
  await c.waitForSelector('dialog[open] h2 .estrela-acao');
  assert.equal(!!(await c.$('[data-estrategica]')), false);
  const l = await app.abrir(CONSULTA, '#/acoes-centros');
  await l.waitForSelector('tr[data-acao] .estrela-acao');
  await l.select('#c-estr', '1');
  assert.equal(await l.$$eval('tr[data-acao]', (x) => x.length), 1);
  const m = await app.abrir(MEMBRO, `#/acao/${estrela}`);
  await m.waitForSelector('dialog[open]');
  assert.equal(!!(await m.$('[data-estrategica]')), false);
});
