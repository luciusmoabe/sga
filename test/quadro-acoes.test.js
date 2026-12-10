// Quadro (kanban) das ações: agrupamento por status e para onde cada ação pode ser movida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLUNAS, agruparPorStatus, destinosDe, ordenarManual, quadroHTML, reposicionar } from '../public/js/quadro-acoes.js';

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

test('o HTML escapa o título, deixa arrastar todo cartão (a ordem é de quem vê) e não tem mais o "Mover para"', () => {
  const ajudas = { esc: (s) => String(s).replace(/</g, '&lt;'), br: (d) => d, estrela: () => '', selos: () => '', rotuloStatus: { em_andamento: 'Em andamento' } };
  const h = quadroHTML([a(1, 'a_fazer', { titulo: '<b>x</b>' }), a(2, 'a_fazer', { pode_executar: false })], ajudas);
  assert.match(h, /&lt;b>x&lt;\/b>/);
  assert.equal((h.match(/draggable="true"/g) || []).length, 2);
  assert.equal((h.match(/data-mover/g) || []).length, 0);
  assert.match(h, /Nenhuma ação\./);
});

test('ordem escolhida à mão: quem está na lista vem primeiro; os demais seguem na ordem original', () => {
  const l = [a(1, 'a_fazer'), a(2, 'a_fazer'), a(3, 'a_fazer'), a(4, 'a_fazer')];
  assert.deepEqual(ordenarManual(l, [3, 1]).map((x) => x.id), [3, 1, 2, 4]);
  assert.deepEqual(ordenarManual(l, []).map((x) => x.id), [1, 2, 3, 4]);
  assert.deepEqual(ordenarManual(l, [99, 2]).map((x) => x.id), [2, 1, 3, 4], 'id que não está mais na lista é ignorado');
  const g = agruparPorStatus([...l, a(5, 'em_andamento')], { ordem: { a_fazer: [4, 3] } });
  assert.deepEqual(g[0].itens.map((x) => x.id), [4, 3, 1, 2]);
  assert.deepEqual(g[1].itens.map((x) => x.id), [5]);
});

test('reposicionar coloca o cartão antes de outro ou no fim', () => {
  assert.deepEqual(reposicionar([1, 2, 3], 3, 1), [3, 1, 2]);
  assert.deepEqual(reposicionar([1, 2, 3], 1, null), [2, 3, 1]);
  assert.deepEqual(reposicionar([1, 2, 3], 1, 3), [2, 1, 3]);
  assert.deepEqual(reposicionar([1, 2], 9, 2), [1, 9, 2], 'cartão que veio de outra coluna entra na posição');
  assert.deepEqual(reposicionar([1, 2, 3], 2, 2), [1, 2, 3], 'soltar sobre si mesmo não muda nada');
});
