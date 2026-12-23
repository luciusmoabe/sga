// Relatório das ações estratégicas: regras puras de public/js/relatorio-estrategicas.js (o desenho fica em pdf-estrategicas.js e docx-estrategicas.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { montarRelatorioEstrategicas, nomeDoArquivoEstrategicas, ordenarParaRelatorio } from '../public/js/relatorio-estrategicas.js';

const HOJE = '2026-09-22';
let n = 0;
const acao = (o = {}) => ({
  id: ++n, titulo: `Ação estratégica ${n}`, detalhe: '', status: 'em_andamento', estrategica: true,
  prazo: '2026-10-30', prazo_original: '2026-10-30', prioridade: 'alta', criada_em: '2026-09-01T09:00:00', movimentada_em: '2026-09-21T10:00:00',
  secao_id: 1, secao_sigla: 'CPL', secao_nome: 'Centro de Licitações', responsavel_id: 5, responsavel_nome: 'Marta Souza',
  atrasada: false, parada: false, impedimento_critico: false, impedimentos_abertos: 0, aguardando_validacao: null, tempo_total: 60,
  checklist: [], impedimentos: [], pontos_atencao: [], diario: [], prazos: [], ...o,
});
const montar = (lista, o = {}) => montarRelatorioEstrategicas(lista, { hoje: HOJE, ...o });

test('só entram ações com a estrela: as comuns ficam de fora; as concluídas, mesmo arquivadas, entram', () => {
  const r = montar([acao(), acao({ estrategica: false }), acao({ id: 2, status: 'concluida', arquivada: true, concluida_em: '2026-09-01T10:00:00' })]);
  assert.equal(r.indicadores.total, 2);
  assert.equal(r.indicadores.concluidas, 1);
  assert.equal(r.fichas.length, 2);
  assert.equal(r.quadro.length, 2);
});

test('indicadores: concluídas, em curso, atrasadas, bloqueadas, vencem em breve e sem movimento', () => {
  const r = montar([
    acao({ status: 'concluida', concluida_em: '2026-09-10T10:00:00' }),
    acao({ status: 'a_fazer' }),
    acao({ prazo: '2026-09-17', atrasada: true }),
    acao({ status: 'bloqueada', impedimento_critico: true, impedimentos_abertos: 1 }),
    acao({ prazo: '2026-09-25', parada: true }),
  ]);
  const i = r.indicadores;
  assert.deepEqual([i.total, i.concluidas, i.aFazer, i.emAndamento, i.bloqueadas], [5, 1, 1, 2, 1]);
  assert.equal(i.atrasadas, 1);
  assert.equal(i.impedimentoCritico, 1);
  assert.equal(i.vencemEmBreve, 1);
  assert.equal(i.semMovimento, 1);
  assert.equal(i.conclusaoPct, 20);
  assert.equal(i.criticas, 2, 'atraso e impedimento crítico pedem atenção imediata');
});

test('a ordem põe o que pede atenção primeiro e as concluídas por último', () => {
  const r = montar([
    acao({ titulo: 'Em dia', prazo: '2026-12-01' }),
    acao({ titulo: 'Concluída', status: 'concluida', concluida_em: '2026-09-10T10:00:00' }),
    acao({ titulo: 'Atrasada', prazo: '2026-09-10', atrasada: true }),
    acao({ titulo: 'Prazo próximo', prazo: '2026-09-23' }),
  ]);
  assert.deepEqual(r.quadro.map((q) => q.titulo), ['Atrasada', 'Prazo próximo', 'Em dia', 'Concluída']);
  assert.deepEqual(r.atencao.map((a) => a.titulo), ['Atrasada', 'Prazo próximo']);
  assert.ok(r.atencao[0].motivos.length, 'cada ação em atenção traz o motivo');
});

test('sem a ficha das concluídas, elas seguem nos indicadores e no quadro, mas sem ficha', () => {
  const lista = [acao(), acao({ status: 'concluida' }), acao({ encerrada: true, status: 'concluida' })];
  const r = montar(lista, { fichasConcluidas: false });
  assert.equal(r.fichas.length, 1);
  assert.equal(r.quadro.length, 3);
  assert.equal(r.indicadores.total, 3);
  assert.equal(montar(lista).fichas.length, 3, 'por padrão todas têm ficha');
});

test('sem as concluídas, só as em curso entram', () => {
  const lista = [acao(), acao({ status: 'concluida' }), acao({ encerrada: true, status: 'concluida' })];
  assert.equal(montar(lista, { incluirConcluidas: false }).indicadores.total, 1);
  assert.equal(montar(lista).indicadores.total, 3);
});

test('panorama por seção e próximos prazos', () => {
  const r = montar([
    acao({ secao_nome: 'Centro A', secao_sigla: 'CA', prazo: '2026-09-10', atrasada: true }),
    acao({ secao_nome: 'Centro A', secao_sigla: 'CA' }),
    acao({ secao_nome: 'Centro B', secao_sigla: 'CB', status: 'concluida' }),
  ]);
  assert.equal(r.panorama[0].secao, 'CA · Centro A');
  assert.deepEqual([r.panorama[0].total, r.panorama[0].atrasadas], [2, 1]);
  assert.equal(r.proximos[0].quando, 'venceu há 12 dias');
  assert.equal(r.proximos.length, 2, 'só as em curso aparecem nos próximos prazos');
});

test('sem ações o relatório diz isso, sem quebrar', () => {
  const r = montar([]);
  assert.equal(r.indicadores.total, 0);
  assert.match(r.leitura[0], /Não há ações estratégicas/);
  assert.deepEqual(r.fichas, []);
});

test('a leitura do cenário usa os números do relatório', () => {
  const r = montar([acao({ prazo: '2026-09-17', atrasada: true }), acao({ status: 'concluida' })], { escopo: 'CPL' });
  const texto = r.leitura.join(' ');
  assert.match(texto, /2 ações estratégicas/);
  assert.match(texto, /1 está concluída \(50%\)/);
  assert.match(texto, /1 exige atenção imediata/);
});

test('exige a data de hoje e nomeia o arquivo', () => {
  assert.throws(() => montarRelatorioEstrategicas([]), /data de hoje/);
  assert.equal(nomeDoArquivoEstrategicas('2026-09-22', 'docx'), 'relatorio-acoes-estrategicas-2026-09-22.docx');
  assert.deepEqual(ordenarParaRelatorio([]), []);
});
