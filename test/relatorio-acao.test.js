// Relatório executivo da ação: regras puras de public/js/relatorio-acao.js (o desenho do PDF fica em pdf-relatorio.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITES, dataBR, dataHoraBR, etapaDeValidacao, montarRelatorioAcao, nomeDoArquivoRelatorio, origemDaAcao, pontosDeDecisao, situacaoDaAcao, tempoBR, textoPorInteiro } from '../public/js/relatorio-acao.js';

const HOJE = '2026-09-22';
let n = 0;
const acao = (o = {}) => ({
  id: 12, titulo: 'Elaborar o plano de contratações', detalhe: 'Consolidar as demandas   das seções.', status: 'em_andamento',
  prazo: '2026-10-15', prazo_original: '2026-10-15', prioridade: 'alta', esforco: 'grande', criada_em: '2026-09-01T09:00:00', movimentada_em: '2026-09-21T10:00:00',
  secao_sigla: 'CPL', secao_nome: 'Centro de Licitações', responsavel_id: 5, responsavel_nome: 'Marta Souza',
  atrasada: false, impedimento_critico: false, impedimentos_abertos: 0, pedido_pendente: false, aguardando_validacao: null,
  tempo_total: 150, checklist_total: 0, checklist_feitos: 0, diario_total: 0,
  checklist: [], impedimentos: [], pontos_atencao: [], diario: [], prazos: [], pedidos: [], comentarios: [],
  ...o,
});
const tarefa = (o = {}) => ({ id: ++n, ordem: n, texto: `Tarefa ${n}`, concluido: false, atrasada: false, data: null, responsavel_nome: null, ...o });
const imp = (o = {}) => ({ id: ++n, descricao: 'Falta o termo de referência', critico: false, aberto: true, apoio: false, criado_em: '2026-09-18T08:00:00', ...o });

test('formatos: data, data e hora no fuso de Bahia e tempo', () => {
  assert.equal(dataBR('2026-09-22'), '22/09/2026');
  assert.equal(dataBR(''), '');
  // instante gravado em UTC: 22h30 de 17/12 na Bahia é 01h30 de 18/12 em UTC e continua sendo dia 17
  assert.equal(dataBR('2026-12-18T01:30:00.000Z'), '17/12/2026');
  assert.equal(dataBR('2026-12-17T22:30:00'), '17/12/2026');
  assert.equal(dataHoraBR('2026-09-22T09:30:00'), '22/09/2026 09:30');
  assert.equal(dataHoraBR('2026-09-22T12:30:00Z'), '22/09/2026 09:30', 'instante com offset volta para o fuso de negócio');
  assert.equal(tempoBR(45), '45 min');
  assert.equal(tempoBR(150), '2 h 30 min');
  assert.equal(tempoBR(120), '2 h');
});

test('situação: o tom segue atraso, impedimento crítico, bloqueio, prazo próximo e conclusão', () => {
  const s = (o) => situacaoDaAcao(acao(o), HOJE);
  assert.deepEqual([s({}).rotulo, s({}).tom], ['No prazo', 'verde']);
  assert.deepEqual([s({ status: 'a_fazer' }).rotulo, s({ status: 'a_fazer' }).tom], ['No prazo, a fazer', 'verde']);
  assert.deepEqual([s({ prazo: '2026-09-24' }).rotulo, s({ prazo: '2026-09-24' }).tom], ['Prazo próximo', 'amarelo']);
  assert.match(s({ prazo: '2026-09-22' }).texto, /vence hoje/);
  assert.deepEqual([s({ prazo: '2026-09-17', atrasada: true }).rotulo, s({ prazo: '2026-09-17', atrasada: true }).tom], ['Atrasada', 'vermelho']);
  assert.match(s({ prazo: '2026-09-17', atrasada: true }).texto, /há 5 dias/);
  assert.equal(s({ impedimento_critico: true, impedimentos_abertos: 1 }).tom, 'vermelho');
  assert.equal(s({ status: 'bloqueada' }).tom, 'amarelo');
  assert.equal(s({ impedimentos_abertos: 1 }).rotulo, 'Com impedimento');
  assert.deepEqual([s({ status: 'concluida' }).rotulo, s({ status: 'concluida' }).tom], ['Concluída', 'verde']);
  assert.equal(s({ status: 'concluida', aguardando_validacao: 'diretor' }).rotulo, 'Concluída, em validação');
  assert.equal(s({ encerrada: true, status: 'concluida' }).rotulo, 'Encerrada');
  assert.equal(s({ arquivada: true }).tom, 'neutro');
});

test('uma ação concluída com prazo vencido não aparece como atrasada', () => {
  const a = acao({ status: 'concluida', prazo: '2026-09-10', concluida_em: '2026-09-09T10:00:00' });
  assert.equal(situacaoDaAcao(a, HOJE).rotulo, 'Concluída');
  assert.deepEqual(pontosDeDecisao(a, HOJE), []);
});

test('origem usa o vocabulário da empresa e a ordem: chefe, topo, entidade externa, interna, própria', () => {
  assert.equal(origemDaAcao(acao({ demandada_diretor: true, demandado_por_nome: 'Cel. Lima' }), { peloTopo: 'pelo Secretário' }), 'Demandada pelo Secretário (Cel. Lima)');
  assert.equal(origemDaAcao(acao({ demandada_diretor: true })), 'Demandada pelo Diretor');
  assert.equal(origemDaAcao(acao({ demandada_chefe: true, demandado_por_nome: 'Ana' })), 'Demandada por Ana');
  assert.equal(origemDaAcao(acao({ demandante_externo: 'Tribunal de Contas' })), 'Demanda de Tribunal de Contas');
  assert.equal(origemDaAcao(acao({ interna: true })), 'Ação interna da seção');
  assert.equal(origemDaAcao(acao()), 'Criada pela própria seção');
});

test('etapa de validação: chefe, cadeia de aprovação, demandante e topo', () => {
  assert.equal(etapaDeValidacao(acao()), null);
  assert.equal(etapaDeValidacao(acao({ aguardando_validacao: 'chefe' })), 'Validação do chefe da seção');
  assert.match(etapaDeValidacao(acao({ aguardando_validacao: 'chefe', cadeia_aprovacao: true, aprovacao_secao_sigla: 'CPL', aprovacoes_total: 2, aprovacoes_pendentes: 1 })), /chefe de CPL \(etapa 2 de 2\), depois o aceite do Diretor/);
  assert.equal(etapaDeValidacao(acao({ aguardando_validacao: 'demandante', demandado_por_nome: 'Ana' })), 'Aceite de Ana');
  assert.equal(etapaDeValidacao(acao({ aguardando_validacao: 'diretor' }), { doTopo: 'do Secretário' }), 'Aceite do Secretário');
});

test('pontos de decisão: do mais grave ao menos grave, e vazio quando está tudo em ordem', () => {
  assert.deepEqual(pontosDeDecisao(acao(), HOJE), []);
  const grave = acao({
    prazo: '2026-09-17', atrasada: true, pedido_pendente: true, pedidos: [{ status: 'pendente', prazo_atual: '2026-09-17', novo_prazo: '2026-10-01' }],
    impedimentos: [imp({ critico: true, apoio: true }), imp()], movimentada_em: '2026-09-10T10:00:00', responsavel_id: null,
    checklist: [tarefa({ atrasada: true }), tarefa({ atrasada: true })],
  });
  const lista = pontosDeDecisao(grave, HOJE);
  assert.match(lista[0], /^Impedimento crítico em aberto desde 18\/09\/2026: Falta o termo de referência \(pede apoio\)/);
  assert.match(lista[1], /Prazo vencido há 5 dias \(17\/09\/2026\)/);
  assert.match(lista[2], /de 17\/09\/2026 para 01\/10\/2026/);
  assert.ok(lista.some((l) => /1 impedimento aberto/.test(l)));
  assert.ok(lista.some((l) => /Sem movimento há 12 dias/.test(l)));
  assert.ok(lista.some((l) => /Sem responsável/.test(l)));
  assert.ok(lista.some((l) => /2 tarefas atrasadas/.test(l)));
});

test('sem movimento só conta a partir de 7 dias e só em ação aberta', () => {
  assert.ok(!pontosDeDecisao(acao({ movimentada_em: '2026-09-16T10:00:00' }), HOJE).some((l) => /Sem movimento/.test(l)));
  assert.ok(pontosDeDecisao(acao({ movimentada_em: '2026-09-15T10:00:00' }), HOJE).some((l) => /Sem movimento há 7 dias/.test(l)));
  assert.ok(!pontosDeDecisao(acao({ movimentada_em: '2026-08-01T10:00:00', status: 'concluida' }), HOJE).some((l) => /Sem movimento/.test(l)));
});

test('relatório montado: resumo, ficha, prazo alterado e andamento', () => {
  const a = acao({
    prazo: '2026-10-30', prazo_original: '2026-10-15', demandada_diretor: true, demandado_em: '2026-09-02T09:00:00', iniciada_em: '2026-09-03',
    checklist: [tarefa({ concluido: true }), tarefa({ concluido: true }), tarefa()], checklist_total: 3, checklist_feitos: 2, diario_total: 4,
    prazos: [{ prazo_anterior: '2026-10-15', prazo_novo: '2026-10-30', origem: 'pedido', alterado_por_nome: 'Cel. Lima', alterado_em: '2026-09-15T14:05:00' }],
  });
  const r = montarRelatorioAcao(a, { hoje: HOJE, geradoEm: '2026-09-22T09:30:00' });
  assert.equal(r.titulo, 'Elaborar o plano de contratações');
  assert.equal(r.numero, 12);
  assert.equal(r.secao, 'CPL · Centro de Licitações');
  assert.equal(r.resumo[0], 'Demandada pelo Diretor, na seção CPL (Centro de Licitações), sob responsabilidade de Marta Souza. Situação: no prazo, com prazo em 30/10/2026 (original: 15/10/2026).');
  assert.match(r.resumo[1], /^2 de 3 tarefas feitas; 2 h 30 min de trabalho lançado; 4 registros no diário\.$/);
  assert.equal(r.resumo[2], 'Objeto: Consolidar as demandas das seções.', 'o detalhamento sai com espaços normalizados');
  const f = Object.fromEntries(r.ficha);
  assert.equal(f['Prazo'], '30/10/2026 (original: 15/10/2026)');
  assert.equal(f['Esforço estimado'], 'Grande');
  assert.equal(f['Iniciada em'], '03/09/2026');
  assert.equal(f['Tarefas'], '2 de 3 tarefas feitas');
  assert.equal(r.prazos[0], '15/10/2026 para 30/10/2026 (pedido aprovado por Cel. Lima em 15/09/2026 14:05)');
  assert.equal(r.geradoEm, '22/09/2026 09:30');
});

test('tarefas: pendentes primeiro, atrasadas à frente, e limite com "restantes"', () => {
  const itens = [tarefa({ concluido: true, texto: 'Feita' }), tarefa({ texto: 'Pendente' }), tarefa({ atrasada: true, texto: 'Atrasada', data: '2026-09-10', responsavel_nome: 'Ana' })];
  const r = montarRelatorioAcao(acao({ checklist: itens }), { hoje: HOJE });
  assert.deepEqual(r.tarefas.itens.map((t) => t.texto), ['Atrasada', 'Pendente', 'Feita']);
  assert.deepEqual([r.tarefas.itens[0].data, r.tarefas.itens[0].quem], ['10/09/2026', 'Ana']);
  const muitas = Array.from({ length: LIMITES.tarefas + 3 }, () => tarefa());
  const g = montarRelatorioAcao(acao({ checklist: muitas }), { hoje: HOJE });
  assert.equal(g.tarefas.itens.length, LIMITES.tarefas);
  assert.equal(g.tarefas.restantes, 3);
  assert.equal(g.tarefas.total, LIMITES.tarefas + 3);
});

test('impedimentos: abertos e críticos primeiro; resolvidos trazem a resolução', () => {
  const r = montarRelatorioAcao(acao({
    impedimentos: [
      imp({ descricao: 'Resolvido', aberto: false, resolvido_em: '2026-09-20T10:00:00', resolucao: 'Documento recebido' }),
      imp({ descricao: 'Aberto simples' }),
      imp({ descricao: 'Aberto crítico', critico: true }),
    ],
    pontos_atencao: [{ ativo: true, descricao: 'Troca de equipe em outubro' }, { ativo: false, descricao: 'Inativo' }],
  }), { hoje: HOJE });
  assert.deepEqual(r.impedimentos.itens.map((i) => i.texto), ['Aberto crítico', 'Aberto simples', 'Resolvido']);
  assert.equal(r.impedimentos.abertos, 2);
  assert.equal(r.impedimentos.itens[2].resolucao, 'Resolvido em 20/09/2026: Documento recebido');
  assert.deepEqual(r.pontosAtencao, ['Troca de equipe em outubro'], 'só os pontos de atenção ativos');
});

test('diário: os mais recentes, até o limite, com tipo por extenso e texto em uma linha', () => {
  const registros = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, data: `2026-09-${10 + i}`, tipo: i === 7 ? 'entrega' : 'andamento', texto: `Registro\n  ${i + 1}`, autor_nome: 'Marta', tarefa_nome: i === 7 ? 'Minuta' : null, minutos: i === 7 ? 90 : 0 }));
  const r = montarRelatorioAcao(acao({ diario: registros }), { hoje: HOJE });
  assert.equal(r.diario.total, 8);
  assert.equal(r.diario.itens.length, LIMITES.diario);
  assert.deepEqual(r.diario.itens[0], { data: '17/09/2026', tipo: 'Entrega', autor: 'Marta', tarefa: 'Minuta', texto: 'Registro\n8', referencia: '', minutos: 90 });
  assert.equal(r.diario.itens[4].texto, 'Registro\n4');
});

test('diário: o registro sai por inteiro, com as quebras de linha e a referência', () => {
  const longo = `*Resumo da reunião:*\r\n- ${'Item muito longo da pauta, com bastante texto. '.repeat(30)}\r\n\r\n\r\n\r\n- Segundo item   com   espaços`;
  const r = montarRelatorioAcao(acao({ diario: [{ id: 1, data: '2026-09-20', tipo: 'andamento', texto: longo, referencia: ' https://exemplo.invalid/ata ', autor_nome: 'Marta' }] }), { hoje: HOJE });
  const t = r.diario.itens[0].texto;
  assert.ok(t.length > 1300, 'nada é cortado');
  assert.ok(t.startsWith('*Resumo da reunião:*\n- Item muito longo'));
  assert.ok(t.endsWith('- Segundo item com espaços'));
  assert.ok(!t.includes('...'));
  assert.ok(!/\n{3,}/.test(t), 'linhas em branco em excesso viram uma só');
  assert.equal(r.diario.itens[0].referencia, 'https://exemplo.invalid/ata');
  assert.equal(textoPorInteiro(null), '');
});

test('o relatório não traz comentários nem dados de outras ações', () => {
  const r = montarRelatorioAcao(acao({ comentarios: [{ texto: 'Conversa interna da seção' }] }), { hoje: HOJE });
  assert.ok(!JSON.stringify(r).includes('Conversa interna da seção'));
});

test('exige a data de hoje e ação sem listas opcionais não quebra', () => {
  assert.throws(() => montarRelatorioAcao(acao(), {}), /data de hoje/);
  const minima = { id: 3, titulo: 'X', status: 'a_fazer', prazo: '2026-10-01', prazo_original: '2026-10-01', prioridade: 'media', criada_em: '2026-09-01', secao_nome: 'Seção' };
  const r = montarRelatorioAcao(minima, { hoje: HOJE });
  assert.equal(r.tarefas.total, 0);
  assert.equal(r.diario.total, 0);
  assert.equal(r.secao, 'Seção');
});

test('nome do arquivo: número, título sem acento e limite de tamanho', () => {
  assert.equal(nomeDoArquivoRelatorio({ id: 12, titulo: 'Elaborar o plano de contratações' }), 'relatorio-acao-12-elaborar-o-plano-de-contratacoes.pdf');
  assert.equal(nomeDoArquivoRelatorio({ id: 7, titulo: '   ' }), 'relatorio-acao-7.pdf');
  assert.ok(nomeDoArquivoRelatorio({ id: 1, titulo: 'a'.repeat(200) }).length < 70);
});
