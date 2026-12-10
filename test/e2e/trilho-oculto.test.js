// Linha do tempo da reunião no Início e no Painel: dá para ocultar, e a última escolha fica lembrada neste navegador.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, DIRETOR, subir } from './ajuda.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const visivel = (p) => p.$('#trilho .trilho');
const rotulo = (p) => p.$eval('[data-alternar-trilho]', (b) => b.textContent);

test('linha do tempo: oculta e mostra no Início do chefe e no Painel do Diretor, lembrando a última escolha', async (t) => {
  const app = await subir(t); if (!app) return;
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  for (const [perfil, rota] of [[CHEFE_COF, '#/inicio'], [DIRETOR, '#/painel']]) {
    const p = await app.abrir(perfil, rota);
    assert.ok(await visivel(p), 'começa à mostra');
    assert.equal(await p.$eval('[data-alternar-trilho]', (b) => b.getAttribute('aria-expanded')), 'true');

    await p.click('[data-alternar-trilho]');
    await pausa(600);
    assert.equal(await visivel(p), null, 'oculta a linha do tempo');
    assert.match(await rotulo(p), /Mostrar/);
    assert.equal(await p.$eval('[data-alternar-trilho]', (b) => b.getAttribute('aria-expanded')), 'false');

    await p.reload({ waitUntil: 'networkidle0' }); // lembra a escolha
    await pausa(300);
    assert.equal(await visivel(p), null, 'continua oculta depois de recarregar');

    await p.evaluate(axe);
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((x) => x.id));
    assert.deepEqual(v, [], 'sem violações de acessibilidade');

    await p.click('[data-alternar-trilho]');
    await pausa(600);
    assert.ok(await visivel(p), 'volta a mostrar');
    await p.reload({ waitUntil: 'networkidle0' });
    await pausa(300);
    assert.ok(await visivel(p), 'a escolha "mostrar" também fica');
    assert.deepEqual(p.errosDaPagina, []);
  }
});

test('linha do tempo: nas outras telas continua a linha compacta, sem o botão', async (t) => {
  const app = await subir(t); if (!app) return;
  const p = await app.abrir(CHEFE_COF, '#/agenda');
  assert.ok(await visivel(p));
  assert.equal(await p.$('[data-alternar-trilho]'), null);
});
