// Arrastar dos cartões do quadro: o cálculo de onde o cartão cai (mouse e dedo) e o arrastar por toque, que o navegador não faz
// sozinho. No celular, segurar o cartão por um instante o "pega"; mover o dedo antes disso continua rolando a tela.

const MARCAS = '.quadro-coluna.alvo, .quadro-cartao.solta-antes, .quadro-cartao.solta-depois, .quadro-itens.solta-fim';

export const limparMarcas = (raiz) => raiz.querySelectorAll(MARCAS).forEach((x) => x.classList.remove('alvo', 'solta-antes', 'solta-depois', 'solta-fim'));

/** Id do cartão diante do qual o `id` deve entrar: o cartão sob o ponteiro (metade de cima) ou o seguinte (metade de baixo); nulo = fim. */
export function antesDeNoPonto(cartao, y, id) {
  if (!cartao || Number(cartao.dataset.id) === id) return null;
  const r = cartao.getBoundingClientRect();
  if (y < r.top + r.height / 2) return Number(cartao.dataset.id);
  return Number(cartao.nextElementSibling?.dataset.id) || null;
}

/** Mostra a coluna alvo e a linha de onde o cartão vai cair. */
export function marcarAlvo(raiz, col, cartao, y, id) {
  limparMarcas(raiz); col.classList.add('alvo');
  if (cartao && Number(cartao.dataset.id) !== id) {
    const r = cartao.getBoundingClientRect();
    cartao.classList.add(y < r.top + r.height / 2 ? 'solta-antes' : 'solta-depois');
  } else if (!cartao) col.querySelector('.quadro-itens')?.classList.add('solta-fim');
}

/**
 * Liga o arrastar por toque em `raiz`. `aoSoltar(id, coluna, antesDe)` recebe o cartão solto, a coluna (elemento) e o id diante do
 * qual ele entra (nulo = fim). Só atua com toque; o mouse continua no arrastar do navegador.
 */
export function ligarToque(raiz, aoSoltar, { espera = 350, tolerancia = 10 } = {}) {
  let t = null;
  const sob = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return { col: el?.closest?.('.quadro-coluna') || null, cartao: el?.closest?.('.quadro-cartao') || null };
  };
  const encerrar = () => {
    if (!t) return;
    clearTimeout(t.timer); t.fantasma?.remove(); t.cartao.classList.remove('arrastando');
    document.body.classList.remove('arrastando-toque'); limparMarcas(raiz); t = null;
  };
  raiz.addEventListener('touchstart', (ev) => {
    const cartao = ev.target.closest?.('.quadro-cartao');
    if (!cartao || ev.touches.length !== 1 || t) return;
    const { clientX: x, clientY: y } = ev.touches[0];
    t = { cartao, id: Number(cartao.dataset.id), x0: x, y0: y, ativo: false };
    t.timer = setTimeout(() => {
      if (!t) return;
      t.ativo = true; cartao.classList.add('arrastando'); document.body.classList.add('arrastando-toque');
      const r = cartao.getBoundingClientRect();
      t.dx = t.x0 - r.left; t.dy = t.y0 - r.top;
      t.fantasma = cartao.cloneNode(true); t.fantasma.classList.add('quadro-fantasma'); t.fantasma.removeAttribute('data-id');
      t.fantasma.style.width = `${r.width}px`; document.body.appendChild(t.fantasma);
      t.fantasma.style.left = `${t.x0 - t.dx}px`; t.fantasma.style.top = `${t.y0 - t.dy}px`;
      navigator.vibrate?.(15);
    }, espera);
  }, { passive: true });
  raiz.addEventListener('touchmove', (ev) => {
    if (!t) return;
    const { clientX: x, clientY: y } = ev.touches[0];
    if (!t.ativo) { if (Math.hypot(x - t.x0, y - t.y0) > tolerancia) encerrar(); return; } // mexeu antes da hora: é rolagem
    ev.preventDefault();
    t.fantasma.style.left = `${x - t.dx}px`; t.fantasma.style.top = `${y - t.dy}px`;
    const quadro = raiz.querySelector('.quadro');
    if (quadro) { // perto da borda, rola o quadro para o lado
      if (x < 40) quadro.scrollLeft -= 14; else if (x > window.innerWidth - 40) quadro.scrollLeft += 14;
    }
    const { col, cartao } = sob(x, y);
    if (col) marcarAlvo(raiz, col, cartao, y, t.id); else limparMarcas(raiz);
  }, { passive: false });
  raiz.addEventListener('touchend', (ev) => {
    if (!t) return;
    if (t.ativo) {
      ev.preventDefault();
      const p = ev.changedTouches[0]; const { col, cartao } = sob(p.clientX, p.clientY);
      const id = t.id; encerrar();
      if (col) aoSoltar(id, col, antesDeNoPonto(cartao, p.clientY, id));
    } else encerrar();
  });
  raiz.addEventListener('touchcancel', encerrar);
  raiz.addEventListener('contextmenu', (ev) => { if (t && ev.target.closest?.('.quadro-cartao')) ev.preventDefault(); }); // o menu de segurar do Android
}
