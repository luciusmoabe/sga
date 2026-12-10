// Quadro (kanban) das ações: uma coluna por status. Só desenha e agrupa; quem muda o status é a tela, pelas mesmas regras do
// cartão (TRANSICOES, tempo para concluir, confirmação ao voltar para "A fazer"). Pura nas funções de agrupamento (sem DOM).
import { TRANSICOES } from './regras.js';

export const COLUNAS = [
  ['a_fazer', 'A fazer'],
  ['em_andamento', 'Em andamento'],
  ['bloqueada', 'Bloqueada'],
  ['concluida', 'Concluída'],
];

/** Agrupa a lista (já filtrada e ordenada) por status, na ordem das colunas. `ocultarConcluidas` tira a última coluna. */
export function agruparPorStatus(lista, { ocultarConcluidas = false } = {}) {
  return COLUNAS.filter(([k]) => !(ocultarConcluidas && k === 'concluida')).map(([status, rotulo]) => ({
    status, rotulo, itens: lista.filter((a) => a.status === status),
  }));
}

/** Para onde a ação pode ir (a própria coluna fica de fora). Quem não executa a ação não a move. */
export const destinosDe = (a) => (a.pode_executar && !a.arquivada ? (TRANSICOES[a.status] || []) : []);

/**
 * HTML do quadro. `ajudas`: { esc, br, estrela, selos, rotuloStatus } vindas da tela (o módulo não importa a interface).
 * Cada cartão é arrastável quando a pessoa pode mover a ação; o "Mover para" é a alternativa do teclado e do celular.
 */
export function quadroHTML(lista, ajudas, opcoes = {}) {
  const { esc, br, estrela, selos, rotuloStatus } = ajudas;
  const colunas = agruparPorStatus(lista, opcoes);
  return `<div class="quadro" role="group" aria-label="Quadro de ações por status">${colunas.map((c) => `
    <section class="quadro-coluna" data-coluna="${c.status}" aria-labelledby="qc-${c.status}">
      <h3 id="qc-${c.status}" class="quadro-titulo">${esc(c.rotulo)} <span class="quadro-conta num">${c.itens.length}</span></h3>
      <div class="quadro-itens">${c.itens.length ? c.itens.map((a) => {
        const destinos = destinosDe(a);
        return `<article class="quadro-cartao${a.atrasada ? ' atrasada' : ''}" data-id="${a.id}" ${destinos.length ? 'draggable="true"' : ''}>
          <h4>${estrela(a)}<button type="button" class="quadro-titulo-acao" data-abrir-quadro>${esc(a.titulo)}</button></h4>
          <div class="acao-meta">Prazo <b class="num">${br(a.prazo)}</b> · ${esc(a.secao_sigla || '')}${a.responsavel_nome ? ` · ${esc(a.responsavel_nome)}` : ''}</div>
          <div class="acao-selos">${selos(a)}</div>
          ${destinos.length ? `<label class="quadro-mover"><span class="sr">Mover ${esc(a.titulo)} para</span>
            <select data-mover aria-label="Mover a ação ${esc(a.titulo)} para"><option value="">Mover para…</option>${destinos.map((d) => `<option value="${d}">${esc(rotuloStatus[d])}</option>`).join('')}</select></label>` : ''}
        </article>`;
      }).join('') : '<p class="suave pequeno quadro-vazio">Nenhuma ação.</p>'}</div>
    </section>`).join('')}</div>`;
}
