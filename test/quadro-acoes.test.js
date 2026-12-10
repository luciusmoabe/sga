// Quadro (kanban) das ações: agrupamento por status e para onde cada ação pode ser movida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLUNAS, agruparPorStatus, destinosDe, quadroHTML } from '../public/js/quadro-acoes.js';

const a = (id, status, extra = {}) => ({ id, status, titulo: `Ação ${id}`, prazo: '2026-10-01', pode_executar: true, ...extra });

test('agrupa por status na ordem das colunas e mantém a ordem da lista', () => {
  const g = agruparPorStatus([a(1, 'concluida'), a(2, 'a_fazer'), a(3, 'em_andamento'), a(4, 'a_fazer')]);
  assert.deepEqual(g.map((c) => c.status), COLUNAS.map(([k]) => k));
  assert.deepEqual(g.find((c) => c.status === 'a_fazer').itens.map((x) => x.id), [2, 4]);
  assert.equal(g.find((c) => c.status === 'bloqueada').itens.length, 0);
});

test('ocultar concluídas tira a última coluna', () => {
  assert.deepEqual(agruparPorStatus([a(1, 'concluida')], { ocultarConcluidas: true }).map((c) => c.status), ['a_fazer', 'em_andamento', 'bloqueada']);
});

test('os destinos seguem as transições; quem não executa ou ação arquivada não se move', () => {
  assert.deepEqual(destinosDe(a(1, 'a_fazer')), ['em_andamento']);
  assert.deepEqual(destinosDe(a(2, 'em_andamento')), ['bloqueada', 'concluida', 'a_fazer']);
  assert.deepEqual(destinosDe(a(3, 'bloqueada')), ['em_andamento']);
  assert.deepEqual(destinosDe(a(4, 'concluida')), ['em_andamento']);
  assert.deepEqual(destinosDe(a(5, 'a_fazer', { pode_executar: false })), []);
  assert.deepEqual(destinosDe(a(6, 'a_fazer', { arquivada: true })), []);
});

test('o HTML escapa o título, só deixa arrastar quem pode mover e oferece o "Mover para"', () => {
  const ajudas = { esc: (s) => String(s).replace(/</g, '&lt;'), br: (d) => d, estrela: () => '', selos: () => '', rotuloStatus: { em_andamento: 'Em andamento' } };
  const h = quadroHTML([a(1, 'a_fazer', { titulo: '<b>x</b>' }), a(2, 'a_fazer', { pode_executar: false })], ajudas);
  assert.match(h, /&lt;b>x&lt;\/b>/);
  assert.equal((h.match(/draggable="true"/g) || []).length, 1);
  assert.equal((h.match(/data-mover/g) || []).length, 1);
  assert.match(h, /Nenhuma ação\./);
});
