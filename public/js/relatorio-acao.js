// Relatório executivo de uma ação: regras puras que transformam o detalhe da ação (`GET /api/acoes/:id`) num documento
// de leitura rápida para quem decide. Sem DOM nem rede, com teste em `test/relatorio-acao.test.js`; o desenho do PDF fica em `pdf-relatorio.js`.
//
// O que entra: situação, resumo em poucas linhas, o que pede decisão, a ficha, o prazo, as tarefas, os impedimentos e os últimos registros do
// diário. Não entram comentários nem o histórico completo (a ficha da ação tem tudo). A "situação" é só o tom do relatório: não é o semáforo
// da seção e não o altera. "Sem movimento" e pontos de atenção informam; não mudam o tom.
import { dataNoFuso, diasEntre, instante, partesNoFuso } from './datas.js';
import { DIAS_SEM_MOVIMENTO, ROTULO_ESFORCO } from './regras.js';
import { rotuloTipo } from './diario.js';

const STATUS = { a_fazer: 'A fazer', em_andamento: 'Em andamento', bloqueada: 'Bloqueada', concluida: 'Concluída' };
const PRIORIDADE = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
/** Quantos registros do diário aparecem (os mais recentes) e quantas tarefas e impedimentos cabem antes de "e mais N". */
export const LIMITES = { diario: 5, tarefas: 12, impedimentos: 6 };
const DIAS_PARA_VENCER = 2; // o mesmo "vence em até 2 dias" do semáforo, só para o tom do relatório

// Data civil (AAAA-MM-DD) só se reordena; instante (com hora) passa antes para o fuso de negócio: gravado em UTC, 22h30 de 17/12 em
// Bahia é 01h30 de 18/12 e fatiar o texto mostraria o dia seguinte.
export const dataBR = (s) => {
  if (!s) return '';
  let t = String(s);
  if (t.length > 10) { try { t = dataNoFuso(instante(t)); } catch { /* texto fora do padrão: usa o que vier */ } }
  return t.slice(0, 10).split('-').reverse().join('/');
};
export const dataHoraBR = (s) => {
  if (!s) return '';
  const p = partesNoFuso(instante(s));
  return `${dataBR(dataNoFuso(instante(s)))} ${p.hour}:${p.minute}`;
};
export const tempoBR = (m) => {
  m = Number(m) || 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
};
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const dias = (n) => plural(n, 'dia', 'dias');
/** Texto de um registro por inteiro, só com os espaços arrumados: as quebras de linha ficam (listas e parágrafos do autor se mantêm). */
export const textoPorInteiro = (s) => String(s ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();

/** Quem demandou a ação, em uma frase. `termos` traz o vocabulário da empresa (`peloTopo`: "pelo Diretor"). */
export function origemDaAcao(a, termos = {}) {
  const pelo = termos.peloTopo || 'pelo Diretor';
  if (a.demandada_chefe) return `Demandada por ${a.demandado_por_nome || 'o chefe da seção acima'}`;
  if (a.demandada_diretor) return `Demandada ${pelo}${a.demandado_por_nome ? ` (${a.demandado_por_nome})` : ''}`;
  if (a.demandante_externo) return `Demanda de ${a.demandante_externo}`;
  if (a.interna) return 'Ação interna da seção';
  return 'Criada pela própria seção';
}

/** Quem a ação concluída espera, ou null. */
export function etapaDeValidacao(a, termos = {}) {
  if (!a.aguardando_validacao) return null;
  const doTopo = termos.doTopo || 'do Diretor';
  if (a.aguardando_validacao === 'chefe') {
    if (a.cadeia_aprovacao) return `Aprovação do chefe de ${a.aprovacao_secao_sigla || a.aprovacao_secao_nome || 'uma seção'}${a.aprovacoes_total > 1 ? ` (etapa ${a.aprovacoes_total - a.aprovacoes_pendentes + 1} de ${a.aprovacoes_total})` : ''}, depois o aceite ${doTopo}`;
    return 'Validação do chefe da seção';
  }
  if (a.aguardando_validacao === 'demandante') return `Aceite de ${a.demandado_por_nome || 'quem demandou'}`;
  return `Aceite ${doTopo}`;
}

/** Situação da ação: rótulo, tom (`verde`, `amarelo`, `vermelho` ou `neutro`) e a frase que a explica. */
export function situacaoDaAcao(a, hoje, termos = {}) {
  const falta = diasEntre(hoje, a.prazo);
  if (a.arquivada) return { rotulo: 'Arquivada', tom: 'neutro', texto: 'A ação foi arquivada e não conta mais nos acompanhamentos.' };
  if (a.encerrada) return { rotulo: 'Encerrada', tom: 'verde', texto: `Ação concluída e encerrada${a.concluida_em ? ` em ${dataBR(a.concluida_em)}` : ''}.` };
  const etapa = etapaDeValidacao(a, termos);
  if (a.status === 'concluida') {
    return etapa ? { rotulo: 'Concluída, em validação', tom: 'amarelo', texto: `Concluída${a.concluida_em ? ` em ${dataBR(a.concluida_em)}` : ''}; aguarda: ${etapa}.` }
      : { rotulo: 'Concluída', tom: 'verde', texto: `Concluída${a.concluida_em ? ` em ${dataBR(a.concluida_em)}` : ''}.` };
  }
  if (a.impedimento_critico) return { rotulo: 'Impedimento crítico', tom: 'vermelho', texto: 'Há impedimento crítico em aberto, que pede decisão.' };
  if (a.atrasada || falta < 0) return { rotulo: 'Atrasada', tom: 'vermelho', texto: `O prazo venceu há ${dias(Math.abs(falta))}.` };
  if (a.status === 'bloqueada') return { rotulo: 'Bloqueada', tom: 'amarelo', texto: 'A ação está bloqueada.' };
  if (a.impedimentos_abertos) return { rotulo: 'Com impedimento', tom: 'amarelo', texto: `${plural(a.impedimentos_abertos, 'impedimento aberto', 'impedimentos abertos')}.` };
  if (falta <= DIAS_PARA_VENCER) return { rotulo: 'Prazo próximo', tom: 'amarelo', texto: falta === 0 ? 'O prazo vence hoje.' : `O prazo vence em ${dias(falta)}.` };
  return { rotulo: a.status === 'a_fazer' ? 'No prazo, a fazer' : 'No prazo', tom: 'verde', texto: `Faltam ${dias(falta)} para o prazo.` };
}

/** O que pede a atenção de quem decide, do mais grave ao menos grave. Vazio quando não há nada. */
export function pontosDeDecisao(a, hoje, termos = {}) {
  const lista = [];
  const aberta = a.status !== 'concluida' && !a.encerrada && !a.arquivada;
  const falta = diasEntre(hoje, a.prazo);
  for (const i of (a.impedimentos || []).filter((x) => x.aberto && x.critico)) {
    lista.push(`Impedimento crítico em aberto desde ${dataBR(i.criado_em)}: ${i.descricao}${i.apoio ? ' (pede apoio)' : ''}`);
  }
  if (aberta && falta < 0) lista.push(`Prazo vencido há ${dias(Math.abs(falta))} (${dataBR(a.prazo)}).`);
  if (a.pedido_pendente) {
    const p = (a.pedidos || []).find((x) => x.status === 'pendente');
    lista.push(p ? `Pedido de novo prazo aguardando decisão: de ${dataBR(p.prazo_atual)} para ${dataBR(p.novo_prazo)}.` : 'Pedido de novo prazo aguardando decisão.');
  }
  const etapa = etapaDeValidacao(a, termos);
  if (etapa) lista.push(`Aguardando: ${etapa}.`);
  const naoCriticos = (a.impedimentos || []).filter((x) => x.aberto && !x.critico);
  if (naoCriticos.length) lista.push(`${plural(naoCriticos.length, 'impedimento aberto', 'impedimentos abertos')}${a.status === 'bloqueada' ? '; a ação está bloqueada' : ''}.`);
  else if (aberta && a.status === 'bloqueada' && !a.impedimento_critico) lista.push('A ação está bloqueada.');
  if (aberta && falta >= 0 && falta <= DIAS_PARA_VENCER) lista.push(falta === 0 ? 'O prazo vence hoje.' : `O prazo vence em ${dias(falta)}.`);
  if (aberta && a.movimentada_em) {
    const parado = diasEntre(String(a.movimentada_em).slice(0, 10), hoje);
    if (parado >= DIAS_SEM_MOVIMENTO) lista.push(`Sem movimento há ${dias(parado)}.`);
  }
  if (aberta && !a.responsavel_id) lista.push('Sem responsável atribuído; a seção responde pela ação.');
  const atrasadas = (a.checklist || []).filter((t) => t.atrasada);
  if (atrasadas.length) lista.push(`${plural(atrasadas.length, 'tarefa atrasada', 'tarefas atrasadas')}.`);
  return lista;
}

/** Resumo executivo: duas ou três frases com o essencial, sempre a partir dos dados da ação. */
export function resumoDaAcao(a, hoje, termos = {}) {
  const partes = [];
  const quem = a.responsavel_nome ? `sob responsabilidade de ${a.responsavel_nome}` : 'sem responsável atribuído';
  partes.push(`${origemDaAcao(a, termos)}, na seção ${a.secao_sigla ? `${a.secao_sigla} (${a.secao_nome})` : a.secao_nome}, ${quem}. Situação: ${situacaoDaAcao(a, hoje, termos).rotulo.toLowerCase()}, com prazo em ${dataBR(a.prazo)}${a.prazo !== a.prazo_original ? ` (original: ${dataBR(a.prazo_original)})` : ''}.`);
  const total = Number(a.checklist_total ?? (a.checklist || []).length) || 0;
  const feitas = Number(a.checklist_feitos ?? (a.checklist || []).filter((t) => t.concluido).length) || 0;
  const andamento = [];
  if (total) andamento.push(`${feitas} de ${plural(total, 'tarefa feita', 'tarefas feitas')}`);
  if (Number(a.tempo_total)) andamento.push(`${tempoBR(a.tempo_total)} de trabalho lançado`);
  if (Number(a.diario_total)) andamento.push(plural(a.diario_total, 'registro no diário', 'registros no diário'));
  if (andamento.length) partes.push(`${andamento.join('; ')}.`.replace(/^./, (c) => c.toUpperCase()));
  if (a.detalhe) partes.push(`Objeto: ${String(a.detalhe).replace(/\s+/g, ' ').trim()}`);
  return partes;
}

/** Monta o relatório inteiro. `hoje` é a data civil de hoje (ISO); `geradoEm` o instante da geração (ISO, opcional).
 *  @param {any} a detalhe da ação, como devolve `GET /api/acoes/:id`
 *  @param {{ hoje?: string, geradoEm?: string, termos?: { peloTopo?: string, doTopo?: string } }} [opcoes] */
export function montarRelatorioAcao(a, opcoes = {}) {
  const { hoje, geradoEm, termos = {} } = opcoes;
  if (!hoje) throw new Error('Informe a data de hoje (`hoje`).');
  const situacao = situacaoDaAcao(a, hoje, termos);
  const tarefas = [...(a.checklist || [])];
  const feitas = tarefas.filter((t) => t.concluido).length;
  // Pendentes primeiro (as atrasadas à frente), depois as feitas; dentro de cada grupo vale a ordem da ficha.
  const ordemTarefas = [...tarefas].sort((x, y) => (x.concluido - y.concluido) || ((y.atrasada ? 1 : 0) - (x.atrasada ? 1 : 0)));
  const impedimentos = [...(a.impedimentos || [])].sort((x, y) => (y.aberto ? 1 : 0) - (x.aberto ? 1 : 0) || (y.critico ? 1 : 0) - (x.critico ? 1 : 0));
  const diario = [...(a.diario || [])].sort((x, y) => String(y.data).localeCompare(String(x.data)) || y.id - x.id);

  const ficha = [
    ['Seção', a.secao_sigla ? `${a.secao_sigla} · ${a.secao_nome}` : a.secao_nome],
    ['Origem', origemDaAcao(a, termos) + (a.demandado_em ? `, em ${dataBR(a.demandado_em)}` : '')],
    ['Responsável', a.responsavel_nome || 'Ninguém atribuído (a seção responde)'],
    ['Prioridade', PRIORIDADE[a.prioridade] || a.prioridade],
    ['Esforço estimado', a.esforco ? ROTULO_ESFORCO[a.esforco] : 'Não estimado'],
    ['Situação do andamento', STATUS[a.status] || a.status],
    ['Criada em', dataBR(a.criada_em)],
    ['Prazo', dataBR(a.prazo) + (a.prazo !== a.prazo_original ? ` (original: ${dataBR(a.prazo_original)})` : '')],
    ['Tempo lançado', tempoBR(a.tempo_total)],
    ['Tarefas', tarefas.length ? `${feitas} de ${plural(tarefas.length, 'tarefa feita', 'tarefas feitas')}` : 'Nenhuma tarefa'],
  ];
  if (a.iniciada_em) ficha.splice(8, 0, ['Iniciada em', dataBR(a.iniciada_em)]);
  if (a.concluida_em) ficha.splice(a.iniciada_em ? 9 : 8, 0, ['Concluída em', dataBR(a.concluida_em)]);
  const etapa = etapaDeValidacao(a, termos);
  if (a.estrategica) ficha.push(['Destaque', 'Ação estratégica']);
  if (etapa) ficha.push(['Aguardando', etapa]);
  else if (a.validada_chefe && a.status === 'concluida') ficha.push(['Validação', `Validada pelo chefe${a.validada_chefe_por_nome ? ` (${a.validada_chefe_por_nome})` : ''}`]);

  return {
    titulo: a.titulo,
    numero: a.id,
    secao: a.secao_sigla ? `${a.secao_sigla} · ${a.secao_nome}` : a.secao_nome,
    situacao,
    resumo: resumoDaAcao(a, hoje, termos),
    decisao: pontosDeDecisao(a, hoje, termos),
    ficha,
    prazos: (a.prazos || []).map((h) => `${dataBR(h.prazo_anterior)} para ${dataBR(h.prazo_novo)} (${h.origem === 'pedido' ? 'pedido aprovado' : 'alterado'}${h.alterado_por_nome ? ` por ${h.alterado_por_nome}` : ''} em ${dataHoraBR(h.alterado_em)})`),
    tarefas: {
      total: tarefas.length, feitas,
      itens: ordemTarefas.slice(0, LIMITES.tarefas).map((t) => ({
        texto: t.texto, feita: !!t.concluido, atrasada: !!t.atrasada, data: t.data ? dataBR(t.data) : '', quem: t.responsavel_nome || '',
      })),
      restantes: Math.max(0, tarefas.length - LIMITES.tarefas),
    },
    impedimentos: {
      total: impedimentos.length, abertos: impedimentos.filter((i) => i.aberto).length,
      itens: impedimentos.slice(0, LIMITES.impedimentos).map((i) => ({
        texto: i.descricao, aberto: !!i.aberto, critico: !!i.critico, desde: dataBR(i.criado_em),
        resolucao: i.aberto ? '' : `Resolvido em ${dataBR(i.resolvido_em)}${i.resolucao ? `: ${i.resolucao}` : ''}`,
      })),
      restantes: Math.max(0, impedimentos.length - LIMITES.impedimentos),
    },
    pontosAtencao: (a.pontos_atencao || []).filter((p) => p.ativo).map((p) => p.descricao),
    diario: {
      total: diario.length,
      itens: diario.slice(0, LIMITES.diario).map((d) => ({
        data: dataBR(d.data), tipo: rotuloTipo(d.tipo), autor: d.autor_nome || '', tarefa: d.tarefa_nome || '',
        texto: textoPorInteiro(d.texto), referencia: String(d.referencia || '').trim(), minutos: Number(d.minutos) || 0,
      })),
    },
    geradoEm: geradoEm ? dataHoraBR(geradoEm) : dataBR(hoje),
  };
}

/** Nome do arquivo baixado: `relatorio-acao-12-titulo-resumido.pdf`. */
export function nomeDoArquivoRelatorio(a) {
  const slug = String(a.titulo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return `relatorio-acao-${a.id}${slug ? `-${slug}` : ''}.pdf`;
}
