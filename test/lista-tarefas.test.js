import test from 'node:test';
import assert from 'node:assert/strict';
import { tarefasDaLista } from '../public/js/lista-tarefas.js';

const LISTA = `* ✅📄 020.10550.2026.0022395-56 - Serviços Estratégicos SET26 (OK - LIQUIDADO)
* ✅ 020.10550.2026.0026047-85 - IDB SET26 (21a24) (OK - Enviado à DERI para TRD)
* ⚠️ 020.10550.2026.0026972-61 - Serviços Estratégicos NOV26 (Aguardando reemisão de NF pela PRODEB)
* ❌ IDB NOV26 falta chegar NF

* ❌ Rede Governo NOV26 falta ser reemitida NF`;

test('lista colada: tira marcador e emoji, mantém o texto e marca como concluída só a linha com ✅', () => {
  const t = tarefasDaLista(LISTA);
  assert.deepEqual(t, [
    { texto: '020.10550.2026.0022395-56 - Serviços Estratégicos SET26 (OK - LIQUIDADO)', concluido: true },
    { texto: '020.10550.2026.0026047-85 - IDB SET26 (21a24) (OK - Enviado à DERI para TRD)', concluido: true },
    { texto: '020.10550.2026.0026972-61 - Serviços Estratégicos NOV26 (Aguardando reemisão de NF pela PRODEB)', concluido: false },
    { texto: 'IDB NOV26 falta chegar NF', concluido: false },
    { texto: 'Rede Governo NOV26 falta ser reemitida NF', concluido: false },
  ]);
});

test('lista colada: outros marcadores, numeração, linhas vazias e texto longo', () => {
  assert.deepEqual(tarefasDaLista('- um\n• dois\n3) três\n  \n4. quatro').map((i) => i.texto), ['um', 'dois', 'três', 'quatro']);
  assert.deepEqual(tarefasDaLista(''), []);
  assert.deepEqual(tarefasDaLista(null), []);
  assert.equal(tarefasDaLista('x'.repeat(300))[0].texto.length, 200);
  assert.equal(tarefasDaLista('✔ feito')[0].concluido, true);
  assert.equal(tarefasDaLista('sem marca ✅ no meio')[0].concluido, false, 'só vale a marca no começo da linha');
});
