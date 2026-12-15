// Tornar alguém Administrador (e Diretor Adjunto) pela tela de Configuração, sem comando no servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_CPE, DIRETOR, subir } from './ajuda.js';

test('o Diretor torna um chefe Administrador, na Diretoria Adjunta, pela edição do usuário', async (t) => {
  const app = await subir(t); if (!app) return;
  const da = (await app.db.prepare("insert into secoes (nome, sigla, tipo, pai_id, ordem, criada_em, empresa_id) values ('Diretoria Adjunta', 'DA', 'diretoria_adjunta', null, 9, '2026-01-01T00:00:00', 1)").run()).lastInsertRowid;
  const p = await app.abrir(DIRETOR, '#/estrutura');
  await p.waitForSelector('[data-painel="usuarios"]');
  await p.click('[data-painel="usuarios"]');
  await p.waitForSelector(`[data-editar-u="${CHEFE_CPE}"]`, { visible: true });
  await p.evaluate((id) => document.querySelector(`[data-editar-u="${id}"]`).click(), CHEFE_CPE);
  await p.waitForSelector('dialog[open] #eu-perfil', );
  // Sem escolher o perfil Administrador, o campo da Diretoria Adjunta fica escondido.
  assert.equal(await p.$eval('#eu-secao-adm', (e) => e.closest('.campo').hidden), true);
  await p.select('#eu-perfil', 'administrador');
  assert.equal(await p.$eval('#eu-secao-adm', (e) => e.closest('.campo').hidden), false);
  assert.equal(await p.$eval('#eu-secao', (e) => e.closest('.campo').hidden), true, 'o campo da seção de chefe some');
  await p.select('#eu-secao-adm', String(da));
  await p.click('dialog[open] button[type=submit]');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'));
  const u = await app.db.prepare('select perfil, secao_id from usuarios where id = ?').get(CHEFE_CPE);
  assert.equal(u.perfil, 'administrador');
  assert.equal(u.secao_id, Number(da));
  assert.deepEqual(p.errosDaPagina, []);
});
