// Barra do Modo Reunião (organização e equipe): os mesmos botões, nos mesmos lugares, nas duas telas.
//   Topo, em três grupos: Registrar (presença, informe, próxima reunião) · Consultar (combinados, atas anteriores) · Sair (sair, encerrar).
//   Rodapé: à esquerda o que se registra no passo (decisão, ação nova); à direita, andar entre os passos.
import { abrirForm, br, diaSemana, esc, toast } from './ui.js';
import { carregarCabecalhoAta } from './ata-cabecalho.js';
import { abrirPdfAta } from './pdf-ata.js';

/** Barra de ferramentas do topo. `presencaAcao` é o `data-a` do botão de presença; `proxima` (rótulo) só existe na reunião da equipe. */
export function barraDoTopo({ presencaAcao, presentes, proxima = null }) {
  const b = (a, texto, extra = '') => `<button type="button" class="btn btn-sec" data-a="${a}"${extra}>${texto}</button>`;
  return `<div class="tv-barra" role="toolbar" aria-label="Ferramentas da reunião">
    <div class="tv-grupo" role="group" aria-label="Registrar">${b(presencaAcao, `Presença (${presentes})`)}${b('informacao', 'Registrar informe')}${proxima ? b('proxima', esc(proxima)) : ''}</div>
    <div class="tv-grupo" role="group" aria-label="Consultar">${b('combinados', 'Combinados')}${b('atas', 'Atas anteriores')}</div>
    <div class="tv-grupo tv-grupo-fim" role="group" aria-label="Sair da reunião"><button type="button" class="btn btn-fantasma" data-a="sair">Sair sem encerrar</button>${b('encerrar', 'Encerrar reunião')}</div>
  </div>`;
}

/** Rodapé: `registrar` e `navegar` são HTML de botões; os dois lados ficam sempre no mesmo lugar. */
export const rodape = (registrar, navegar) => `<footer class="tv-rodape"><div class="tv-grupo" role="group" aria-label="Registrar">${registrar}</div><div class="tv-grupo" role="group" aria-label="Navegar">${navegar}</div></footer>`;

/**
 * Janela "Atas anteriores": escolhe uma ata (da mais recente para a mais antiga) e a abre em PDF, em outra aba.
 * `buscarLista()` devolve as reuniões ({id, data, status, secao_sigla?}); `buscarAta(id)` devolve {ata_texto, data, cabecalho?};
 * `atualId` fica de fora (a reunião em andamento ainda não tem ata).
 */
export async function abrirAtasAnteriores({ buscarLista, buscarAta, atualId }) {
  let lista;
  try { lista = (await buscarLista()).filter((r) => r.status !== 'em_andamento' && r.id !== atualId); } catch (e) { toast(e.message, 'erro'); return; }
  lista.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id)); // da última reunião para a primeira
  if (!lista.length) { toast('Ainda não há atas de reuniões anteriores.', 'erro'); return; }
  const rotulo = (r) => `${br(r.data)} (${diaSemana(r.data)})${r.secao_sigla ? ` · ${r.secao_sigla}` : ''} · ${r.status === 'enviada' ? 'ata enviada' : 'ata em rascunho'}`;
  abrirForm({
    titulo: 'Atas anteriores',
    corpo: `<p class="suave pequeno">Da reunião mais recente para a mais antiga. A ata abre em PDF, em outra aba.</p>
      <div class="campo"><label for="ata-ant">Ata</label><select id="ata-ant" name="id">${lista.map((r) => `<option value="${r.id}">${esc(rotulo(r))}</option>`).join('')}</select></div>`,
    rotulo: 'Abrir em PDF',
    aoEnviar: async (d) => {
      const janela = window.open('', '_blank'); // abre já, no clique, para o navegador não bloquear; o PDF entra depois
      try {
        const [ata, padrao] = await Promise.all([buscarAta(Number(d.id)), carregarCabecalhoAta()]);
        if (!ata.ata_texto?.trim()) throw new Error('Esta reunião ainda não tem texto de ata.');
        await abrirPdfAta(ata.ata_texto, { dataReuniao: ata.data, cabecalho: ata.cabecalho || padrao }, janela);
      } catch (e) { janela?.close(); throw e; }
    },
  });
}
