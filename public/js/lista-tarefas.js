// Transforma uma lista colada (de e-mail, WhatsApp, planilha ou anotações) em tarefas: uma por linha, sem marcador nem emoji.
// A linha marcada com ✅ (ou ☑, ✔) entra como tarefa já concluída; o resto entra aberta. O texto que vem depois (inclusive o que está
// entre parênteses) fica como está. Regra pura, sem DOM: usada pela ficha da ação e testada em test/lista-tarefas.test.js.

export const LIMITE_LOTE = 100;
export const LIMITE_TEXTO = 200;

const FEITO = /^(?:\s|\u200d|\ufe0f)*(?:[-*•·▪◦]\s*)?(?:✅|☑|✔)/u;
const MARCADOR = /^\s*(?:[-*•·▪◦]|\d{1,3}[.)])\s+/;
// Emoji e símbolos de status (figuras, setas e dingbats), os seletores de variação e o juntador de emoji.
const SIMBOLOS = /\p{Extended_Pictographic}|\u200d|\ufe0f|\u20e3/gu;

/**
 * @param {string} texto a lista colada
 * @returns {{ texto: string, concluido: boolean }[]} as tarefas na ordem, sem linhas vazias
 */
export function tarefasDaLista(texto) {
  const itens = [];
  for (const bruta of String(texto ?? '').split(/\r?\n/)) {
    const concluido = FEITO.test(bruta);
    let linha = bruta.replace(MARCADOR, '').replace(SIMBOLOS, ' ');
    linha = linha.replace(MARCADOR, '').replace(/\s+/g, ' ').trim();
    if (!linha) continue;
    itens.push({ texto: linha.slice(0, LIMITE_TEXTO), concluido });
  }
  return itens;
}
