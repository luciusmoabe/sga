// Relatório das ações estratégicas: regras puras que reúnem as ações marcadas com a estrela num documento de leitura executiva
// (indicadores, leitura do cenário, o que pede atenção, panorama por seção, quadro-resumo, próximos prazos e uma ficha por ação).
// Sem DOM nem rede, com teste em `test/relatorio-estrategicas.test.js`. Os dois desenhos usam este mesmo modelo: `pdf-estrategicas.js`
// (PDF) e `docx-estrategicas.js` (Word). Cada ficha é a do relatório executivo da ação (`relatorio-acao.js`), sem repetir regra.
// A "situação" é só o tom do documento: não é o semáforo da seção e não o altera.
import { diasEntre } from './datas.js';
import { DIAS_SEM_MOVIMENTO } from './regras.js';
import { dataBR, dataHoraBR, montarRelatorioAcao, tempoBR } from './relatorio-acao.js';

export { dataBR, tempoBR };
const STATUS = { a_fazer: 'A fazer', em_andamento: 'Em andamento', bloqueada: 'Bloqueada', concluida: 'Concluída' };
const GRAVIDADE = { vermelho: 0, amarelo: 1, verde: 2, neutro: 3 };
/** Janela do "vencem em breve" do relatório, em dias. */
export const DIAS_PROXIMOS = 7;
/** Quantos itens aparecem em "Próximos prazos". */
export const LIMITE_PROXIMOS = 10;

const CAMPOS_DA_FICHA = ['Seção', 'Responsável', 'Situação do andamento', 'Criada em', 'Prazo', 'Iniciada em', 'Concluída em', 'Aguardando', 'Validação'];
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const pct = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);
// Arquivada é uma ação já concluída (ou encerrada) guardada fora das listas: continua sendo conclusão e entra no relatório.
const estaConcluida = (a) => a.status === 'concluida' || !!a.encerrada || !!a.arquivada;
const estaAberta = (a) => !estaConcluida(a);

/** Lista de ações na ordem do relatório: o que exige mais atenção primeiro (vermelho, amarelo, verde), depois por prazo; concluídas ao fim. */
export function ordenarParaRelatorio(itens) {
  return [...itens].sort((x, y) => {
    const cx = estaConcluida(x.acao) ? 1 : 0, cy = estaConcluida(y.acao) ? 1 : 0;
    if (cx !== cy) return cx - cy;
    if (!cx) {
      const g = GRAVIDADE[x.rel.situacao.tom] - GRAVIDADE[y.rel.situacao.tom];
      if (g) return g;
      return String(x.acao.prazo).localeCompare(String(y.acao.prazo)) || x.acao.id - y.acao.id;
    }
    return String(y.acao.concluida_em || '').localeCompare(String(x.acao.concluida_em || '')) || x.acao.id - y.acao.id;
  });
}

/**
 * Monta o relatório. `acoes` são os detalhes (`GET /api/acoes/:id`) das ações estratégicas; as que não tiverem a estrela são ignoradas, de
 * modo que o documento nunca leva ação comum. `hoje` é a data civil (ISO); `escopo` descreve o recorte ("Todas as seções", "CPE"...).
 * @param {any[]} acoes
 * @param {{ hoje?: string, geradoEm?: string, escopo?: string, incluirConcluidas?: boolean, fichasConcluidas?: boolean, termos?: { peloTopo?: string, doTopo?: string } }} [opcoes]
 */
export function montarRelatorioEstrategicas(acoes, opcoes = {}) {
  const { hoje, geradoEm, escopo = 'Todas as seções', incluirConcluidas = true, fichasConcluidas = true, termos = {} } = opcoes;
  if (!hoje) throw new Error('Informe a data de hoje (`hoje`).');
  const considerar = (acoes || []).filter((a) => a.estrategica && (incluirConcluidas || !estaConcluida(a)));
  const itens = ordenarParaRelatorio(considerar.map((acao) => ({ acao, rel: montarRelatorioAcao(acao, { hoje, geradoEm, termos }) })));
  const abertas = itens.filter((i) => estaAberta(i.acao));
  const concluidas = itens.filter((i) => estaConcluida(i.acao));
  const tom = (t) => abertas.filter((i) => i.rel.situacao.tom === t);
  const diasPara = (a) => diasEntre(hoje, a.prazo);

  const tarefasTotal = itens.reduce((s, i) => s + i.rel.tarefas.total, 0);
  const tarefasFeitas = itens.reduce((s, i) => s + i.rel.tarefas.feitas, 0);
  const vencemLogo = abertas.filter((i) => diasPara(i.acao) >= 0 && diasPara(i.acao) <= DIAS_PROXIMOS);
  const semMovimento = abertas.filter((i) => i.acao.parada);
  const indicadores = {
    total: itens.length,
    concluidas: concluidas.length,
    emAndamento: abertas.filter((i) => i.acao.status === 'em_andamento').length,
    aFazer: abertas.filter((i) => i.acao.status === 'a_fazer').length,
    bloqueadas: abertas.filter((i) => i.acao.status === 'bloqueada').length,
    atrasadas: abertas.filter((i) => i.acao.atrasada || diasPara(i.acao) < 0).length,
    impedimentoCritico: abertas.filter((i) => i.acao.impedimento_critico).length,
    vencemEmBreve: vencemLogo.length,
    semMovimento: semMovimento.length,
    semResponsavel: abertas.filter((i) => !i.acao.responsavel_id).length,
    criticas: tom('vermelho').length,
    emAtencao: tom('amarelo').length,
    emDia: tom('verde').length,
    tarefasTotal, tarefasFeitas, tarefasPct: pct(tarefasFeitas, tarefasTotal),
    conclusaoPct: pct(concluidas.length, itens.length),
    minutos: itens.reduce((s, i) => s + (Number(i.acao.tempo_total) || 0), 0),
  };

  // Leitura do cenário: frases curtas, sempre a partir dos números acima.
  const leitura = [];
  if (!itens.length) {
    leitura.push('Não há ações estratégicas neste recorte.');
  } else {
    leitura.push(`Este relatório reúne ${plural(itens.length, 'ação estratégica', 'ações estratégicas')} (${escopo.toLowerCase().startsWith('todas') ? escopo.toLowerCase() : `recorte: ${escopo}`}), com a situação registrada em ${dataBR(hoje)}.`);
    leitura.push(`${indicadores.concluidas} ${indicadores.concluidas === 1 ? 'está concluída' : 'estão concluídas'} (${indicadores.conclusaoPct}%); `
      + `${plural(indicadores.emAndamento, 'está em andamento', 'estão em andamento')}, ${indicadores.aFazer} a fazer e ${plural(indicadores.bloqueadas, 'bloqueada', 'bloqueadas')}.`);
    if (abertas.length) {
      leitura.push(`Entre as ${plural(abertas.length, 'ação em curso', 'ações em curso')}, ${indicadores.criticas} ${indicadores.criticas === 1 ? 'exige' : 'exigem'} atenção imediata (atraso ou impedimento crítico), `
        + `${indicadores.emAtencao} ${indicadores.emAtencao === 1 ? 'pede' : 'pedem'} acompanhamento e ${indicadores.emDia} ${indicadores.emDia === 1 ? 'segue' : 'seguem'} em dia.`);
      if (indicadores.vencemEmBreve) leitura.push(`${plural(indicadores.vencemEmBreve, 'ação vence', 'ações vencem')} nos próximos ${DIAS_PROXIMOS} dias.`);
      if (indicadores.semMovimento) leitura.push(`${plural(indicadores.semMovimento, 'ação está', 'ações estão')} sem movimento há ${DIAS_SEM_MOVIMENTO} dias ou mais.`);
    }
    if (tarefasTotal) leitura.push(`As tarefas somam ${tarefasTotal}, das quais ${tarefasFeitas} concluídas (${indicadores.tarefasPct}%).`);
  }

  // O que pede atenção: as ações em vermelho e amarelo, com os motivos de cada uma.
  const atencao = abertas.filter((i) => i.rel.situacao.tom === 'vermelho' || i.rel.situacao.tom === 'amarelo').map((i) => ({
    numero: i.acao.id, titulo: i.acao.titulo, secao: i.rel.secao, tom: i.rel.situacao.tom, situacao: i.rel.situacao.rotulo,
    prazo: dataBR(i.acao.prazo), responsavel: i.acao.responsavel_nome || '', motivos: i.rel.decisao,
  }));

  // Panorama por seção.
  const porSecao = new Map();
  for (const i of itens) {
    const nome = i.rel.secao;
    const s = porSecao.get(nome) || { secao: nome, total: 0, concluidas: 0, emAndamento: 0, aFazer: 0, bloqueadas: 0, atrasadas: 0 };
    s.total++;
    if (estaConcluida(i.acao)) s.concluidas++;
    else {
      if (i.acao.status === 'em_andamento') s.emAndamento++;
      else if (i.acao.status === 'a_fazer') s.aFazer++;
      else if (i.acao.status === 'bloqueada') s.bloqueadas++;
      if (i.acao.atrasada || diasPara(i.acao) < 0) s.atrasadas++;
    }
    porSecao.set(nome, s);
  }
  const panorama = [...porSecao.values()].sort((a, b) => b.atrasadas - a.atrasadas || b.total - a.total || a.secao.localeCompare(b.secao, 'pt-BR'));

  // Quadro-resumo: uma linha por ação, na ordem do relatório.
  const quadro = itens.map((i, k) => ({
    ordem: k + 1, numero: i.acao.id, titulo: i.acao.titulo, secao: i.acao.secao_sigla || i.acao.secao_nome || '', responsavel: i.acao.responsavel_nome || 'Sem responsável',
    prazo: dataBR(i.acao.prazo), status: STATUS[i.acao.status] || i.acao.status, situacao: i.rel.situacao.rotulo, tom: i.rel.situacao.tom,
    progresso: i.rel.tarefas.total ? `${i.rel.tarefas.feitas}/${i.rel.tarefas.total}` : '—',
  }));

  // Próximos prazos: as ações em curso por data de vencimento (as vencidas primeiro).
  const proximos = [...abertas].sort((x, y) => String(x.acao.prazo).localeCompare(String(y.acao.prazo)) || x.acao.id - y.acao.id).slice(0, LIMITE_PROXIMOS).map((i) => {
    const f = diasPara(i.acao);
    return {
      numero: i.acao.id, titulo: i.acao.titulo, secao: i.acao.secao_sigla || '', prazo: dataBR(i.acao.prazo),
      quando: f < 0 ? `venceu há ${plural(Math.abs(f), 'dia', 'dias')}` : f === 0 ? 'vence hoje' : `em ${plural(f, 'dia', 'dias')}`, tom: i.rel.situacao.tom,
    };
  });

  return {
    titulo: 'Relatório das Ações Estratégicas',
    subtitulo: escopo,
    geradoEm: geradoEm ? dataHoraBR(geradoEm) : dataBR(hoje),
    dataBase: dataBR(hoje),
    incluiConcluidas: !!incluirConcluidas,
    indicadores, leitura, atencao, panorama, quadro, proximos,
    // A ficha de cada ação leva só o essencial (a origem já está no resumo); a ficha completa fica na ficha da ação e no relatório executivo dela.
    // `fichasConcluidas: false` tira só a ficha das concluídas; elas seguem nos indicadores e no quadro-resumo.
    fichas: itens.filter((i) => fichasConcluidas || estaAberta(i.acao)).map((i) => ({ ...i.rel, ficha: i.rel.ficha.filter(([rotulo]) => CAMPOS_DA_FICHA.includes(rotulo)) })),
    nota: 'A situação de cada ação segue os critérios do sistema na data indicada e não substitui o semáforo das seções. Este documento é uma fotografia do momento em que foi gerado.',
  };
}

/** Nome do arquivo baixado: `relatorio-acoes-estrategicas-2026-12-12.pdf` (ou `.docx`). */
export const nomeDoArquivoEstrategicas = (hoje, extensao) => `relatorio-acoes-estrategicas-${hoje}.${extensao}`;
