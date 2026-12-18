// Quadro (kanban) das ações: uma coluna por status. Só desenha e agrupa; quem muda o status é a tela, pelas mesmas regras do
// cartão (TRANSICOES, tempo para concluir, confirmação ao voltar para "A fazer"). Pura nas funções de agrupamento (sem DOM).
import { TRANSICOES } from './regras.js';

export const COLUNAS = [
  ['a_fazer', 'A fazer'],
  ['em_andamento', 'Em andamento'],
  ['bloqueada', 'Bloqueada'],
  ['concluida', 'Concluída'],
];

/** Agrupa a lista (já filtrada e ordenada) por status, na ordem das colunas. `ocultarConcluidas` tira a última coluna; `ordem` ({status: [ids]}) é a ordem escolhida à mão dentro de cada coluna. */
export function agruparPorStatus(lista, { ocultarConcluidas = false, ordem = {} } = {}) {
  return COLUNAS.filter(([k]) => !(ocultarConcluidas && k === 'concluida')).map(([status, rotulo]) => ({
    status, rotulo, itens: ordenarManual(lista.filter((a) => a.status === status), ordem[status]),
  }));
}

/** Aplica a ordem escolhida à mão (lista de ids): quem está nela vem primeiro, na ordem guardada; os demais seguem depois, na ordem da lista. */
export function ordenarManual(itens, ids = []) {
  const pos = new Map(ids.map((id, i) => [Number(id), i]));
  const com = itens.filter((a) => pos.has(a.id)).sort((x, y) => pos.get(x.id) - pos.get(y.id));
  return [...com, ...itens.filter((a) => !pos.has(a.id))];
}

/** Nova ordem dos ids de uma coluna com `id` colocado antes de `antesDe` (ou no fim, se `antesDe` for nulo ou desconhecido). */
export function reposicionar(ids, id, antesDe = null) {
  if (antesDe != null && Number(antesDe) === Number(id)) return ids.map(Number);
  const resto = ids.map(Number).filter((x) => x !== Number(id));
  const i = antesDe == null ? -1 : resto.indexOf(Number(antesDe));
  resto.splice(i < 0 ? resto.length : i, 0, Number(id));
  return resto;
}

/** Para onde a ação pode ir (a própria coluna fica de fora). Quem não executa a ação não a move. */
export const destinosDe = (a) => (a.pode_executar && !a.arquivada && !a.encerrada ? (TRANSICOES[a.status] || []).filter((s) => s !== 'a_fazer' || !(a.checklist_feitos > 0)) : []);

/**
 * HTML do quadro. `ajudas`: { esc, br, estrela, selos } vindas da tela (o módulo não importa a interface).
 * Todo cartão é arrastável: dentro da coluna muda a ordem (só na visão de quem arrasta); para outra coluna muda o status, se a
 * pessoa executa a ação. No teclado: Alt + setas no título do cartão (↑↓ ordem, ←→ status).
 */
export function quadroHTML(lista, ajudas, opcoes = {}) {
  const { esc, br, estrela, selos } = ajudas;
  const colunas = agruparPorStatus(lista, opcoes);
  return `<div class="quadro" role="group" aria-label="Quadro de ações por status">${colunas.map((c) => `
    <section class="quadro-coluna" data-coluna="${c.status}" aria-labelledby="qc-${c.status}">
      <h3 id="qc-${c.status}" class="quadro-titulo">${esc(c.rotulo)} <span class="quadro-conta num">${c.itens.length}</span></h3>
      <div class="quadro-itens">${c.itens.length ? c.itens.map((a) => {
        return `<article class="quadro-cartao${a.atrasada ? ' atrasada' : ''}" data-id="${a.id}" draggable="true">
          <h4>${estrela(a)}<button type="button" class="quadro-titulo-acao" data-abrir-quadro>${esc(a.titulo)}</button></h4>
          <div class="acao-meta">Prazo <b class="num">${br(a.prazo)}</b> · ${esc(a.secao_sigla || '')}${a.responsavel_nome ? ` · ${esc(a.responsavel_nome)}` : ''}</div>
          <div class="acao-selos">${selos(a)}</div>
        </article>`;
      }).join('') : '<p class="suave pequeno quadro-vazio">Nenhuma ação.</p>'}</div>
    </section>`).join('')}</div>`;
}
