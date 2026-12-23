// Diálogo "Relatório das ações estratégicas": escolhe o formato (PDF e/ou Word) e, para quem vê várias seções, o recorte.
// Busca as ações marcadas com a estrela (`GET /acoes?estrategica=1`), o detalhe de cada uma e o cabeçalho institucional; os geradores
// (`pdf-estrategicas.js`, `docx-estrategicas.js`) só são carregados ao confirmar.
import { get } from './api.js';
import { agora, est } from './estado.js';
import { abrirForm, esc, toast } from './ui.js';
import { doTopo, peloTopo } from './vocab.js';

// Concluídas e encerradas entram sempre, inclusive as já arquivadas: o relatório cobre toda ação marcada com a estrela.
const SITUACOES = ['abertas', 'concluidas', 'encerradas', 'arquivadas'];

async function cabecalhoDoDocumento() {
  const ehChefe = est.user?.perfil === 'chefe';
  return (await get(ehChefe ? '/reunioes-equipe/cabecalho' : '/config').catch(() => ({}))) || {};
}

/** Busca o detalhe das ações em lotes pequenos, para não abrir dezenas de conexões de uma vez. */
async function detalhes(ids) {
  const saida = [];
  for (let i = 0; i < ids.length; i += 5) saida.push(...await Promise.all(ids.slice(i, i + 5).map((id) => get(`/acoes/${id}`))));
  return saida;
}

export async function abrirRelatorioEstrategicas() {
  const todas = (await Promise.all(SITUACOES.map((s) => get(`/acoes?estrategica=1&situacao=${s}`)))).flat();
  const secoes = [...new Map(todas.map((a) => [a.secao_id, a.secao_sigla || a.secao_nome])).entries()];
  const emCurso = todas.filter((a) => a.status !== 'concluida' && !a.encerrada && !a.arquivada).length;
  const corpo = todas.length ? `
    <p class="suave">O relatório reúne só as ações marcadas com a estrela (★): <b>${emCurso}</b> em curso e <b>${todas.length - emCurso}</b> concluída${todas.length - emCurso === 1 ? '' : 's'}. Leva indicadores, leitura do cenário, o que pede atenção, panorama por seção, quadro-resumo e uma ficha por ação.</p>
    <fieldset class="grupo-opcoes"><legend>Formato</legend>
      <label class="opcao-marca"><input type="checkbox" name="pdf" value="1" checked><span>PDF</span></label>
      <label class="opcao-marca"><input type="checkbox" name="docx" value="1" checked><span>Word (.docx), para editar</span></label></fieldset>
    ${todas.length - emCurso ? `<fieldset class="grupo-opcoes"><legend>Fichas</legend>
      <label class="opcao-marca"><input type="checkbox" name="fichasConcluidas" value="1" checked><span>Incluir a ficha das ações concluídas</span></label></fieldset>` : ''}
    ${secoes.length > 1 ? `<div class="campo"><label for="rel-secao">Seção</label><select id="rel-secao" name="secao"><option value="">Todas as seções</option>${secoes.map(([id, nome]) => `<option value="${id}">${esc(nome)}</option>`).join('')}</select></div>` : ''}`
    : '<p>Não há ações estratégicas para mostrar. Marque a estrela (★) nas ações que mais importam e gere o relatório de novo.</p>';
  abrirForm({
    titulo: 'Relatório das ações estratégicas', corpo, rotulo: 'Gerar relatório', semEnvio: !todas.length,
    aoEnviar: async (d) => {
      if (!d.pdf && !d.docx) throw new Error('Escolha ao menos um formato: PDF ou Word.');
      const escolhidas = todas.filter((a) => (!d.secao || String(a.secao_id) === d.secao));
      if (!escolhidas.length) throw new Error('Nenhuma ação estratégica corresponde a essa escolha.');
      const [completas, cabecalho] = await Promise.all([detalhes(escolhidas.map((a) => a.id)), cabecalhoDoDocumento()]);
      const opcoes = {
        hoje: est.boot.hoje, geradoEm: agora().toISOString(), cabecalho, incluirConcluidas: true, fichasConcluidas: !!d.fichasConcluidas || emCurso === todas.length, termos: { peloTopo: peloTopo(), doTopo: doTopo() },
        escopo: d.secao ? secoes.find(([id]) => String(id) === d.secao)?.[1] : 'Todas as seções',
      };
      if (d.pdf) await (await import('./pdf-estrategicas.js')).baixarPdfEstrategicas(completas, opcoes);
      if (d.docx) await (await import('./docx-estrategicas.js')).baixarDocxEstrategicas(completas, opcoes);
      toast('Relatório gerado.');
    },
  });
}
