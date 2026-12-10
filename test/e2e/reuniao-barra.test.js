// Barra do Modo Reunião: os mesmos botões nos mesmos lugares (organização e equipe) e "Atas anteriores", que lista as atas da
// mais recente para a mais antiga e abre a escolhida em PDF, em outra aba.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRETOR, clicarTexto, subir } from './ajuda.js';

const textos = (p, sel) => p.$$eval(sel, (bs) => bs.map((b) => b.textContent.trim()));

test('Modo Reunião: barra em grupos, rodapé fixo e atas anteriores abertas em PDF, da mais recente para a mais antiga', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  // Duas reuniões já encerradas, com ata, e uma em andamento.
  const ids = [];
  for (const data of ['2026-11-03', '2026-11-10']) {
    const ini = await app.api(DIRETOR, 'POST', '/reunioes/iniciar', {});
    assert.equal(ini.status < 300, true, JSON.stringify(ini.dados));
    const id = ini.dados.reuniao.id;
    await app.api(DIRETOR, 'PUT', `/reunioes/${id}/participantes`, { usuarios: [DIRETOR] });
    await app.api(DIRETOR, 'POST', `/reunioes/${id}/encerrar`, {});
    await app.db.prepare('update reunioes set data = ? where id = ?').run(data, id);
    ids.push(id);
  }
  const p = await app.abrir(DIRETOR, '#/reuniao');
  await clicarTexto(p, 'button', 'Iniciar reunião');
  await p.waitForSelector('.tv-app .tv-barra');

  // Topo em três grupos, na ordem registrar · consultar · sair.
  assert.deepEqual(await textos(p, '.tv-barra .tv-grupo:nth-child(1) button').then((x) => x.map((s) => s.replace(/\d+/, 'N'))), ['Presença (N)', 'Registrar informe']);
  assert.deepEqual(await textos(p, '.tv-barra .tv-grupo:nth-child(2) button'), ['Combinados', 'Atas anteriores']);
  assert.deepEqual(await textos(p, '.tv-barra .tv-grupo:nth-child(3) button'), ['Sair sem encerrar', 'Encerrar reunião']);

  // Rodapé: registrar à esquerda, andar à direita.
  await p.evaluate(() => document.querySelector('[data-a="visao"]').click());
  await p.waitForSelector('.tv-rodape');
  assert.deepEqual(await textos(p, '.tv-rodape .tv-grupo:first-child button'), ['Registrar decisão geral', 'Nova ação']);
  assert.match((await textos(p, '.tv-rodape .tv-grupo:last-child button'))[0], /Começar pelas seções/);

  // Atas anteriores: a mais recente vem primeiro; "Abrir em PDF" abre outra aba.
  await clicarTexto(p, '.tv-barra button', 'Atas anteriores');
  await p.waitForSelector('dialog[open] #ata-ant');
  const opcoes = await p.$$eval('#ata-ant option', (os) => os.map((o) => o.textContent));
  assert.ok(opcoes.length >= 2, 'lista as reuniões encerradas e não a que está em andamento');
  const datas = opcoes.map((o) => o.match(/(\d\d)\/(\d\d)\/(\d{4})/).slice(1).reverse().join('-'));
  assert.deepEqual(datas, [...datas].sort().reverse(), 'da última reunião para a primeira');
  const novaAba = new Promise((ok) => app.navegador.once('targetcreated', ok));
  await clicarTexto(p, 'dialog[open] button', 'Abrir em PDF');
  const alvo = await Promise.race([novaAba, new Promise((_, no) => setTimeout(() => no(new Error('o PDF não abriu em outra aba')), 15000))]);
  await p.waitForFunction(() => !document.querySelector('dialog[open]') || !document.querySelector('dialog[open] .erro-form.oculto'), { timeout: 15000, polling: 200 });
  assert.equal(await p.$('dialog[open]'), null, await p.$eval('dialog[open] .erro-form', (e) => e.textContent).catch(() => ''));
  assert.ok(alvo, 'abriu outra aba');
  assert.deepEqual(p.errosDaPagina, []);

  await p.evaluate(axe);
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((x) => `${x.id}: ${x.nodes[0].html.slice(0, 80)}`));
  assert.deepEqual(v, [], 'o Modo Reunião passa no axe');
  if (process.env.TELA_REUNIAO) await p.screenshot({ path: process.env.TELA_REUNIAO });
});
