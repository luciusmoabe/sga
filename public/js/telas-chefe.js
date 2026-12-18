// Telas do chefe de seção: início, atualização semanal, ações e histórico.
import { aoTopo, oTopo, peloTopo } from './vocab.js';
import { del, get, patch, post, put } from './api.js';
import { abrirAlterarReuniao } from './reuniao-data.js';
import { agendaComoBoot } from './agenda-equipe.js';
import { agora, est } from './estado.js';
import {
  $, abrirForm, addDias, br, brCurto, confirmar, dataHora, diaSemana, esc, estrela, fmtMin, on, pilulaStatus, plural, PRIO, sem, seloNova, STATUS, tempoRestante, textoEtapa, toast, trilho, vazio,
} from './ui.js';
import { abrirNovaAcaoDaSecao, abrirPedirPrazo, aceitarAcao, abrirAcao, abrirEditarAcao, abrirNovoImpedimento, abrirNovoRegistro, aceitaImpedimento, baixarRelatorioDaAcao, devolverAcao, podeGerarRelatorio, validarAcao } from './acao-comum.js';
import { HORA_FECHAMENTO, TRANSICOES } from './regras.js';
import { nomeDaReuniao, reuniaoDaAcao } from './reuniao-da-acao.js';
import { haQuantoTempo, resumir, semRegistroRecente } from './diario.js';
import { calcularGestao } from './gestao-calculo.js';
import { radarHTML } from './gestao.js';
import { novaInterfaceLigada, temNovaInterface } from './nova-interface.js';
import { ATALHOS, FACETAS, FILTRO_VAZIO, ORDENS, ROTULO_FACETA, aplicarFiltros, contarAtalhos, contarAtivos, opcoesDe, ordenar } from './filtro-acoes.js';
import { dataNoFuso, diasEntre, instante } from './datas.js';
import { quadroHTML, reposicionar, destinosDe } from './quadro-acoes.js';
import { antesDeNoPonto, limparMarcas, ligarToque, marcarAlvo } from './quadro-toque.js';
import { relatoHTML } from './telas-diretor.js';

const semSecao = (raiz) => {
  raiz.innerHTML = `<div class="cabeca"><h1>Sem seção atribuída</h1></div><div class="cartao">${vazio(
    'Você ainda não está vinculado a uma seção', `Peça ${aoTopo()} para atribuí-lo a uma seção na tela Estrutura.`)}</div>`;
};

// ---------- Precisa de atenção ----------
/** Dias desde a última movimentação da ação (status, tempo, checklist, impedimento, comentário, prazo). */
const diasSemMovimento = (a) => diasEntre(dataNoFuso(instante(a.movimentada_em || a.criada_em)), est.boot.hoje);
const seloParada = (a) => (a.parada ? `<span class="pilula atencao-selo" title="Atualize o status ou registre o andamento">Sem atualização há ${diasSemMovimento(a)} dias</span>` : '');

/** Selos do cartão da ação: só os três mais importantes ficam à vista; o resto abre em "+N", para o cartão não virar um mural de etiquetas. */
const selosDaAcao = (a) => {
  const itens = [
    [a.nova ? 0 : null, seloNova(a)],
    [a.atrasada ? 1 : null, '<span class="pilula atraso">Atrasada</span>'],
    [a.impedimento_critico ? 2 : null, '<span class="pilula atraso">Impedimento crítico</span>'],
    [a.aguardando_validacao ? 3 : null, `<span class="pilula validacao">${esc(textoEtapa(a))}</span>`],
    [a.parada ? 4 : null, seloParada(a)],
    [5, `<span class="pilula prio-${a.prioridade}">Prioridade ${PRIO[a.prioridade].toLowerCase()}</span>`],
    [a.demandada_diretor ? 6 : null, `<span class="pilula diretor" title="Ações demandadas ${peloTopo()} não podem ser arquivadas nem excluídas pela seção">Demandada ${peloTopo()}</span>`],
    [a.demandada_chefe ? 6 : null, `<span class="pilula diretor" title="Ação direcionada pelo chefe da seção acima: quem a recebe não a arquiva nem a exclui">Demandada por ${esc(a.demandado_por_nome || 'o chefe da seção acima')}</span>`],
    [a.demandante_externo ? 7 : null, `<span class="pilula externa" title="Demanda de entidade fora da subordinação ${aoTopo()}">Demanda externa: ${esc(a.demandante_externo)}</span>`],
    [!a.impedimento_critico && a.impedimentos_abertos ? 8 : null, '<span class="pilula st-bloqueada">Impedimento aberto</span>'],
    [a.pedido_pendente ? 9 : null, '<span class="pilula">Pedido de prazo enviado</span>'],
    [a.checklist_total ? 10 : null, `<span class="pilula" title="Tarefas feitas">☑ ${a.checklist_feitos}/${a.checklist_total}</span>`],
    [a.responsavel_nome ? 11 : null, `<span class="pilula" title="Responsável pela execução">Responsável: ${esc(a.responsavel_nome)}</span>`],
    [a.arquivada ? 12 : null, '<span class="pilula enc">Arquivada</span>'],
    [a.encerrada ? 12 : null, '<span class="pilula enc" title="Concluída e aceita por quem demandou: não muda mais">Encerrada</span>'],
    [a.apresentada ? 13 : null, '<span class="pilula" title="Título e detalhamento não mudam mais; o prazo pode ser alterado">Apresentada em reunião</span>'],
  ].filter(([peso, html]) => peso !== null && html).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const MAX = 3;
  if (itens.length <= MAX + 1) return itens.join(' ');
  return `${itens.slice(0, MAX).join(' ')}<details class="selos-mais"><summary class="pilula" title="Mostrar os demais selos">+${itens.length - MAX}</summary><div class="selos-resto">${itens.slice(MAX).join(' ')}</div></details>`;
};

/** Dia da semana e data de uma reunião: "segunda, 23/11". O Início tem a reunião da organização (a do Diretor) e a da equipe;
 *  "a reunião" sozinha confundia, e a data pode ter sido alterada (Alterar a data). */
const diaEData = (data) => `${diaSemana(data)}, ${brCurto(data)}`;
/** Contexto que decide em qual reunião cada ação é tratada (ver `reuniao-da-acao.js`). */
const contextoDeReuniao = (semana, agendaEquipe) => ({ semana, semanaEquipe: agendaEquipe?.semana ?? null, hoje: est.boot.hoje, usuarioId: est.user.id, secaoId: est.user.secao_id });

/** Ações em aberto que pedem um gesto do chefe, cada uma pelo motivo mais urgente: atrasada, sem atualização
 *  há DIAS_SEM_MOVIMENTO dias ou mais, ou com prazo até o dia da reunião em que ela será tratada (a da organização ou a da equipe). */
function itensAtencao(abertas, ctx) {
  const hoje = est.boot.hoje;
  const motivo = (a) => {
    if (a.atrasada) return { ordem: 0, texto: `Atrasada desde ${br(a.prazo)}`, classe: 'ruim' };
    if (a.parada) return { ordem: 1, texto: `Sem atualização há ${diasSemMovimento(a)} dias`, classe: 'atencao' };
    const r = reuniaoDaAcao(a, ctx);
    if (a.prazo >= hoje && a.prazo <= r.data) return { ordem: 2, texto: `Vence em ${br(a.prazo)}, até a reunião ${nomeDaReuniao(r)} (${diaEData(r.data)})`, classe: 'atencao' };
    return null;
  };
  return abertas.map((a) => ({ a, m: motivo(a) })).filter((x) => x.m)
    .sort((x, y) => x.m.ordem - y.m.ordem || x.a.prazo.localeCompare(y.a.prazo));
}

/** Botões rápidos: os passos de status permitidos (sem voltar para "a fazer", que apaga o tempo), tempo e detalhe. */
const botoesRapidos = (a) => {
  const passos = { a_fazer: [['em_andamento', 'Iniciar']], em_andamento: [['concluida', 'Concluir'], ['bloqueada', 'Bloquear']], bloqueada: [['em_andamento', 'Retomar']] }[a.status] || [];
  return `${passos.filter(([s]) => TRANSICOES[a.status].includes(s) && (s !== 'concluida' || a.tempo_total > 0))
    .map(([s, rotulo]) => `<button type="button" class="btn btn-sec btn-mini" data-rapido-status="${s}">${rotulo}</button>`).join('')}
    ${a.status === 'concluida' ? '' : '<button type="button" class="btn btn-fantasma btn-mini" data-rapido-tempo>Registrar tempo</button>'}
    <button type="button" class="btn btn-fantasma btn-mini" data-rapido-abrir>Abrir</button>`;
};

function quadroAtencaoHTML(abertas, ctx) {
  const itens = itensAtencao(abertas, ctx);
  const MAX = 6;
  return `<aside class="atencao-quadro" aria-labelledby="atencao-titulo">
    <p class="atencao-sobre">Um momento para atualizar</p>
    <h2 id="atencao-titulo">Precisa de atenção</h2>
    ${itens.length ? `<p class="atencao-lead">Estas ações estão atrasadas, vencem até a reunião em que serão tratadas (${ctx.semanaEquipe ? `a da equipe, ${diaEData(ctx.semanaEquipe)}, ou a da organização, ${diaEData(ctx.semana)}` : `a da organização, ${diaEData(ctx.semana)}`}) ou estão há algum tempo sem andamento registrado. Atualizar o status mantém ${oTopo()} a par antes da reunião.</p>
      <ul class="atencao-lista">${itens.slice(0, MAX).map(({ a, m }) => `<li data-atencao="${a.id}">
        <div class="atencao-item-titulo">${estrela(a)}${esc(a.titulo)}</div>
        <div class="pequeno"><span class="${m.classe}">${m.texto}</span> · ${pilulaStatus(a)}</div>
        <div class="atencao-botoes">${botoesRapidos(a)}</div></li>`).join('')}</ul>
      ${itens.length > MAX ? `<p class="pequeno"><a href="#/minhas-acoes">E mais ${itens.length - MAX} em Minhas ações</a></p>` : ''}`
      : '<p class="atencao-lead">Tudo em dia. Nenhuma ação precisa da sua atenção agora.</p>'}
  </aside>`;
}

/** Liga os botões do quadro; `acoes` é a lista usada para desenhá-lo e `aoMudar` recarrega a tela. */
function ligarAtencao(raiz, acoes, aoMudar) {
  const acaoDe = (el) => acoes.find((a) => a.id === Number(el.closest('[data-atencao]').dataset.atencao));
  on(raiz, 'click', '[data-rapido-status]', async (el) => {
    try {
      await patch(`/acoes/${acaoDe(el).id}`, { status: el.dataset.rapidoStatus });
      toast(`Status atualizado para "${STATUS[el.dataset.rapidoStatus]}".`);
      await aoMudar();
    } catch (e) { toast(e.message, 'erro'); }
  });
  on(raiz, 'click', '[data-rapido-tempo]', (el) => {
    const a = acaoDe(el);
    abrirForm({
      titulo: 'Registrar tempo',
      corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
        <div class="campo"><label for="rt-min">Minutos gastos</label><input id="rt-min" name="minutos" type="number" min="1" max="1440" step="1" inputmode="numeric" required></div>`,
      rotulo: 'Registrar tempo',
      aoEnviar: async (d) => {
        await post(`/acoes/${a.id}/tempo`, { minutos: Number(d.minutos) });
        toast('Tempo registrado.');
        await aoMudar();
      },
    });
  });
  on(raiz, 'click', '[data-rapido-abrir]', (el) => abrirAcao(acaoDe(el).id, aoMudar).catch((e) => toast(e.message, 'erro')));
}

// ---------- Chegaram para você ----------
/** Ações direcionadas ou redirecionadas para a seção que esta pessoa ainda não abriu. Some ao abrir cada uma. */
function quadroNovasHTML(abertas) {
  const novas = abertas.filter((a) => a.nova).sort((x, y) => y.recebida_em.localeCompare(x.recebida_em));
  if (!novas.length) return '';
  return `<section class="cartao novas-quadro" aria-labelledby="novas-titulo">
    <div class="linha entre"><h2 id="novas-titulo">Chegaram para você</h2><span class="pilula nova">${plural(novas.length, 'ação nova', 'ações novas')}</span></div>
    <p class="suave pequeno" style="margin:2px 0 10px">Ações direcionadas à seção que você ainda não abriu. Abra cada uma para ver o que foi pedido; quem direcionou fica sabendo que você já viu.</p>
    <ul class="novas-lista">${novas.map((a) => `<li><button type="button" class="novas-item" data-acao="${a.id}">
      <span class="novas-item-titulo">${estrela(a)}${esc(a.titulo)}</span>
      <span class="pequeno suave">${a.secao_id !== est.user.secao_id ? `${esc(a.secao_sigla)} · ` : ''}Recebida em ${dataHora(a.recebida_em)}${a.demandado_por_nome ? ` · de ${esc(a.demandado_por_nome)}` : ''} · prazo <span class="num">${br(a.prazo)}</span></span>
    </button></li>`).join('')}</ul>
  </section>
  <div class="espaco"></div>`;
}

// ---------- Aguardando sua validação ----------
/** Ações concluídas que esperam o chefe: as que ele atribuiu a membros (valida) e as que ele direcionou às subseções (aceita); em
 *  qualquer caso, ele pode devolver para ajuste dizendo o que falta. */
function quadroValidarHTML(lista) {
  if (!lista.length) return '';
  return `<section class="cartao novas-quadro validar-quadro" aria-labelledby="validar-titulo">
    <div class="linha entre"><h2 id="validar-titulo">Aguardando sua validação</h2><span class="pilula validacao">${plural(lista.length, 'ação', 'ações')}</span></div>
    <p class="suave pequeno" style="margin:2px 0 10px">Ações que você atribuiu a membros da equipe ou direcionou às subseções e que foram concluídas. Valide ou aceite, ou devolva para ajuste dizendo o que falta.</p>
    <ul class="novas-lista">${lista.map((a) => `<li data-validar-item="${a.id}"><div class="novas-item novas-item-estatico">
      <span class="novas-item-titulo">${estrela(a)}${esc(a.titulo)}</span>
      <span class="pequeno suave">Concluída por ${esc(a.responsavel_nome || (a.aguardando_validacao === 'demandante' ? `${a.secao_sigla || a.secao_nome}` : 'um membro da equipe'))}${a.concluida_em ? ` em ${dataHora(a.concluida_em)}` : ''} · prazo <span class="num">${br(a.prazo)}</span></span>
      <span class="atencao-botoes">${a.aguardando_validacao === 'demandante' ? '<button type="button" class="btn btn-ok btn-mini" data-aceitar-q>Aceitar e encerrar</button>' : `<button type="button" class="btn btn-ok btn-mini" data-validar-q>${a.cadeia_aprovacao ? 'Aprovar' : 'Validar'}</button>`}
        <button type="button" class="btn btn-fantasma btn-mini" data-devolver-q>Devolver para ajuste</button>
        <button type="button" class="btn btn-fantasma btn-mini" data-abrir-q>Abrir</button></span></div></li>`).join('')}</ul>
  </section>
  <div class="espaco"></div>`;
}

// ---------- Sua semana ----------
/** O que falta fazer antes da reunião, num só lugar: cada item mostra se está em dia e leva ao que resolve. O de cima é o que vence primeiro. */
function suaSemanaHTML({ up, semana, abertas, aValidar, atrasadas, ctx }) {
  const veespera = addDias(semana, -1);
  const fechamento = instante(`${veespera}T${String(HORA_FECHAMENTO).padStart(2, '0')}:00:00`).getTime();
  const agoraMs = agora().getTime();
  const novas = abertas.filter((a) => a.nova).length;
  // Cada ação conta para a reunião em que será tratada (a da organização ou a da equipe).
  const antes = abertas.filter((a) => !a.atrasada).map((a) => ({ a, r: reuniaoDaAcao(a, ctx) })).filter(({ a, r }) => a.prazo < r.data);
  const deTipo = (tipo) => antes.filter(({ r }) => r.tipo === tipo).length;
  const antesDaReuniao = antes.length;
  const textoAntes = [['organizacao', semana], ['equipe', ctx.semanaEquipe]].filter(([tipo]) => deTipo(tipo))
    .map(([tipo, data]) => `${plural(deTipo(tipo), 'ação vence', 'ações vencem')} antes da reunião ${nomeDaReuniao({ tipo })} (${diaEData(data)})`).join(' · ');
  const prazo = `${diaSemana(veespera)}, ${br(veespera)}, às ${HORA_FECHAMENTO}h`;
  const itens = [
    { feito: !!up.atual,
      texto: up.atual ? `Atualização enviada em ${dataHora(up.atual.enviada_em)}${up.atual.usuario_nome && up.atual.usuario_nome !== est.user.nome ? ` por ${esc(up.atual.usuario_nome)}` : ''}`
        : agoraMs < fechamento ? `Enviar a atualização da semana (até ${prazo})` : 'Enviar a atualização da semana (o prazo regular terminou; ainda dá para enviar)',
      link: '#/atualizacao', rotulo: up.atual ? 'Enviar correção' : 'Registrar atualização', principal: !up.atual },
    { feito: !atrasadas, texto: atrasadas ? `${plural(atrasadas, 'ação atrasada', 'ações atrasadas')} para resolver` : 'Nenhuma ação atrasada', link: '#/minhas-acoes', rotulo: 'Ver ações' },
    { feito: !novas, texto: novas ? `${plural(novas, 'ação nova', 'ações novas')} ainda não aberta${novas === 1 ? '' : 's'}` : 'Nenhuma ação nova por abrir', link: '#/minhas-acoes', rotulo: 'Abrir' },
    { feito: !aValidar.length, texto: aValidar.length ? `${plural(aValidar.length, 'ação concluída', 'ações concluídas')} pela equipe para validar` : 'Nada aguardando a sua validação', link: '#/minhas-acoes', rotulo: 'Validar' },
    { feito: !antesDaReuniao, texto: antesDaReuniao ? textoAntes : 'Nada vence antes da reunião', link: '#/minhas-acoes', rotulo: 'Ver ações' },
  ];
  const emDia = itens.filter((i) => i.feito).length;
  const classe = !up.atual && agoraMs >= fechamento ? ' encerrado' : !up.atual && fechamento - agoraMs < 24 * 3600000 ? ' urgente' : '';
  const prazoTexto = up.atual ? '' : agoraMs < fechamento ? ` · o prazo termina em ${tempoRestante(fechamento - agoraMs)}` : ' · prazo regular encerrado';
  return `<section class="cartao sua-semana${classe}" aria-labelledby="sua-semana-titulo">
    <div class="linha entre"><h2 id="sua-semana-titulo">Sua semana</h2><span class="suave pequeno">${emDia} de ${itens.length} em dia${prazoTexto}</span></div>
    <ul class="semana-lista">${itens.map((i) => `<li class="${i.feito ? 'feito' : 'pendente'}">
      <span class="semana-marca" aria-hidden="true">${i.feito ? '✓' : ''}</span>
      <span class="semana-texto">${i.texto}<span class="sr-only">${i.feito ? ' — em dia.' : ' — pendente.'}</span></span>
      ${i.feito && !i.principal && i.rotulo !== 'Enviar correção' ? '' : `<a class="btn ${i.principal ? 'btn-primario' : 'btn-fantasma'} btn-mini" href="${i.link}">${i.rotulo}</a>`}</li>`).join('')}</ul>
  </section>`;
}

// ---------- Hoje (versão nova do Início) ----------
/** O cartão principal da tela Hoje: a atualização da semana, com o prazo e um só botão. */
function cartaoAtualizacaoHTML({ up, semana }) {
  const veespera = addDias(semana, -1);
  const fechamento = instante(`${veespera}T${String(HORA_FECHAMENTO).padStart(2, '0')}:00:00`).getTime();
  const agoraMs = agora().getTime();
  const prazo = `${diaSemana(veespera)}, ${br(veespera)}, às ${HORA_FECHAMENTO}h`;
  if (up.atual) {
    return `<section class="cartao hoje-atualizacao enviada" aria-labelledby="hoje-at-t"><div class="linha entre" style="align-items:center;gap:12px;flex-wrap:wrap">
      <div><h2 id="hoje-at-t">Atualização da semana enviada</h2><p class="suave pequeno" style="margin:2px 0 0">Enviada em ${dataHora(up.atual.enviada_em)}${up.atual.usuario_nome && up.atual.usuario_nome !== est.user.nome ? ` por ${esc(up.atual.usuario_nome)}` : ''}.</p></div>
      <a class="btn btn-sec" href="#/atualizacao">Rever ou corrigir</a></div></section>`;
  }
  const classe = agoraMs >= fechamento ? ' encerrado' : fechamento - agoraMs < 24 * 3600000 ? ' urgente' : '';
  const sub = agoraMs < fechamento ? `Prazo regular: ${prazo}. Faltam ${tempoRestante(fechamento - agoraMs)}.` : `O prazo regular terminou (${prazo}); ainda dá para enviar até a reunião.`;
  return `<section class="cartao hoje-atualizacao${classe}" aria-labelledby="hoje-at-t"><div class="linha entre" style="align-items:center;gap:12px;flex-wrap:wrap">
    <div><h2 id="hoje-at-t">Falta enviar a atualização da semana</h2><p class="suave pequeno" style="margin:2px 0 0">${sub}</p></div>
    <a class="btn btn-primario" href="#/atualizacao">Conferir e enviar</a></div></section>`;
}
/** A próxima reunião (da organização e, para quem tem, a da equipe) e quantas ações vencem antes de cada uma. */
function proximaReuniaoHTML({ abertas, semana, ctx }) {
  const antes = abertas.filter((a) => !a.atrasada).map((a) => ({ a, r: reuniaoDaAcao(a, ctx) })).filter(({ a, r }) => a.prazo < r.data);
  const linhas = [['organizacao', semana], ['equipe', ctx.semanaEquipe]].filter(([, data]) => data).map(([tipo, data]) => {
    const n = antes.filter(({ r }) => r.tipo === tipo).length;
    return `<li><b>Reunião ${nomeDaReuniao({ tipo })}</b> · ${diaEData(data)}: ${n ? `${plural(n, 'ação vence', 'ações vencem')} antes dela` : 'nada vence antes dela'}</li>`;
  });
  return `<section class="cartao" aria-labelledby="hoje-reuniao-t"><h2 id="hoje-reuniao-t">Próxima reunião</h2><ul class="hoje-reunioes">${linhas.join('')}</ul></section>`;
}

// ---------- Início ----------
/** Lembrete da atualização para a reunião do chefe da seção acima: enviada (e quando) ou pendente, com o prazo. */
function relatoEquipeHTML(d) {
  const enviada = !!d.atual;
  const prazo = `${br(addDias(d.semana, -1))}, às ${HORA_FECHAMENTO}h`;
  const vencido = !enviada && agora().getTime() > instante(d.fechamento).getTime();
  return `<section class="cartao" aria-label="Atualização para a reunião da equipe"><div class="linha entre" style="align-items:center;gap:12px;flex-wrap:wrap">
    <div><b>Atualização para a reunião da equipe${d.pai?.sigla ? ` (${esc(d.pai.sigla)})` : ''}</b><div class="suave pequeno">${enviada
      ? `Enviada em ${dataHora(d.atual.enviada_em)}.` : vencido ? `O prazo regular terminou (${prazo}); você ainda pode enviar até a reunião.` : `Prazo: ${prazo}.`}</div></div>
    <a class="btn ${enviada ? 'btn-sec' : 'btn-primario'}" href="#/atualizacao?i=equipe">${enviada ? 'Rever ou corrigir' : 'Enviar atualização'}</a></div></section>
  <div class="espaco"></div>`;
}

export async function inicio(raiz, { refresh }) {
  if (!est.user.secao_id) return semSecao(raiz);
  const semana = est.boot.semana;
  // Só a seção do usuário (e as subordinadas): para o Administrador da Diretoria Adjunta, restringe à própria seção.
  const [up, abertas, { aviso }, concluidas, agendaEquipe, relatoEquipe] = await Promise.all([
    get(`/atualizacao?semana=${semana}&resumo=1`), get(`/acoes?situacao=abertas&secao=${est.user.secao_id}&minhas=1`), get('/avisos/atual'),
    est.boot.acoes_a_validar ? get(`/acoes?situacao=concluidas&secao=${est.user.secao_id}&minhas=1`) : [], // minhas=1: também as de seção acima que este chefe é chamado a aprovar
    // A reunião da equipe tem agenda própria, com o mesmo trilho da reunião da instituição (só para o chefe da seção).
    est.user.perfil === 'chefe' ? get('/reunioes-equipe/agenda').catch(() => null) : null,
    // A seção que tem chefe acima relata também para a reunião dele (resumo: só o que já foi enviado).
    est.user.perfil === 'chefe' && est.boot.secao?.tipo === 'subsecao' ? get('/reunioes-equipe/atualizacao?resumo=1').catch(() => null) : null,
  ]);
  const ctx = contextoDeReuniao(semana, agendaEquipe);
  const aValidar = concluidas.filter((a) => (a.aguardando_validacao === 'chefe' && a.pode_validar_etapa !== false) || (a.aguardando_validacao === 'demandante' && a.pode_aceitar_demanda));
  const atrasadas = abertas.filter((a) => a.atrasada).length;
  const vencendo = abertas.filter((a) => !a.atrasada && a.prazo <= addDias(est.boot.hoje, 2)).length;
  const pedidos = abertas.filter((a) => a.pedido_pendente).length;
  const semRegistro = semRegistroRecente(abertas, est.boot.hoje); // lembrete suave: só informa
  // Versão nova (tela Hoje): no lugar dos quatro números e das próximas ações, o resumo do Painel de gestão ("Como está a equipe"),
  // com os itens mais graves do radar. A lista completa de ações fica na área Ações.
  const hoje = est.user.perfil === 'chefe' && novaInterfaceLigada();
  const g = hoje ? calcularGestao({ acoes: [...abertas, ...concluidas], hoje: est.boot.hoje, atualizacaoPendente: est.boot.atualizacao_enviada === false }) : null;
  const blocoNumeros = hoje ? `<section class="cartao" id="hoje-equipe" aria-labelledby="hoje-equipe-t">
      <div class="linha entre"><h2 id="hoje-equipe-t">Como está a equipe</h2><span class="gestao-situacao">${sem(g.cor)}</span></div>
      <p class="suave pequeno">O que mais precisa de você hoje. Os números completos estão no painel de gestão.</p>
      ${radarHTML(g, 3)}
      <p style="margin-top:12px"><a href="#/gestao">Ver o painel de gestão</a> · <a href="#/minhas-acoes">Ver todas as ações</a></p></section>` : `    <div class="grade" style="grid-template-columns:repeat(4,1fr)">
      <div class="cartao"><div class="suave pequeno">Ações abertas</div><div style="font-family:var(--head);font-weight:650;font-size:2rem" class="num">${abertas.length}</div></div>
      <div class="cartao"><div class="suave pequeno">Atrasadas</div><div style="font-family:var(--head);font-weight:650;font-size:2rem;color:${atrasadas ? 'var(--vermelho)' : 'inherit'}" class="num">${atrasadas}</div></div>
      <div class="cartao"><div class="suave pequeno">Vencem em até 2 dias</div><div style="font-family:var(--head);font-weight:650;font-size:2rem;color:${vencendo ? 'var(--amarelo)' : 'inherit'}" class="num">${vencendo}</div></div>
      <div class="cartao"><div class="suave pequeno">Pedidos de prazo</div><div style="font-family:var(--head);font-weight:650;font-size:2rem" class="num">${pedidos}</div></div>
    </div>
    <div class="espaco"></div>
    <div class="cartao"><div class="linha entre"><h2>Próximas ações</h2><a href="#/minhas-acoes">Ver todas</a></div>
      ${abertas.length ? `<table><tbody>${abertas.slice(0, 4).map((a) => `<tr class="clicavel" data-acao="${a.id}" tabindex="0">
        <td>${estrela(a)}<b>${esc(a.titulo)}</b>${a.demandada_diretor ? `<div class="suave pequeno" style="color:var(--verde);margin-top:2px">Demandada ${peloTopo()} em ${br(a.demandado_em || a.criada_em)}</div>` : a.demandada_chefe ? `<div class="suave pequeno" style="color:var(--verde);margin-top:2px">Demandada por ${esc(a.demandado_por_nome || 'o chefe da seção acima')} em ${br(a.demandado_em || a.criada_em)}</div>` : ''}</td>
        <td class="num">${br(a.prazo)}</td><td>${pilulaStatus(a)}</td></tr>`).join('')}</tbody></table>`
        : vazio('Nenhuma ação em aberto', `Quando ${oTopo()} direcionar algo, aparecerá aqui.`)}</div>`;
  raiz.innerHTML = `
    <div class="cabeca"><div><h1>${esc(est.boot.secao?.nome || 'Minha seção')}</h1><div class="sub">Olá, ${esc(est.user.nome)}. Aqui está o que precisa da sua atenção.</div></div></div>
    ${agendaEquipe ? trilho(agendaComoBoot(agendaEquipe)) : ''}
    ${relatoEquipe?.aplicavel ? relatoEquipeHTML(relatoEquipe) : ''}
    ${aviso ? `<div class="aviso-banner"><p class="aviso-banner-tag">Aviso</p><p class="aviso-banner-texto">${esc(aviso.texto)}</p></div>` : ''}
    ${quadroNovasHTML(abertas)}
    ${quadroValidarHTML(aValidar)}
    <div class="inicio-grade"><div class="inicio-principal">
    ${hoje ? `${cartaoAtualizacaoHTML({ up, semana })}<div class="espaco"></div>${proximaReuniaoHTML({ abertas, semana, ctx })}` : suaSemanaHTML({ up, semana, abertas, aValidar, atrasadas, ctx })}
    ${semRegistro.length ? `<p class="info" role="status" id="lembrete-diario">${plural(semRegistro.length, 'ação em andamento está', 'ações em andamento estão')} sem registro no diário há 7 dias ou mais. <a href="#/minhas-acoes">Ver ações</a> e use <b>+ Registrar andamento</b>.</p>` : ''}
    <div class="espaco"></div>
    ${blocoNumeros}
    </div>${quadroAtencaoHTML(abertas, ctx)}</div>`;
  ligarAtencao(raiz, abertas, refresh);
  if (agendaEquipe) {
    on(raiz, 'click', '[data-alterar-reuniao]', () => abrirAlterarReuniao(agendaComoBoot(agendaEquipe), () => refresh(), { salvar: (corpo) => put('/reunioes-equipe/agenda', corpo) }));
  }
  const abrir = (el) => abrirAcao(el.dataset.acao, refresh).catch((e) => toast(e.message, 'erro'));
  on(raiz, 'click', 'tr[data-acao], .novas-item[data-acao]', abrir);
  const itemDe = (el) => aValidar.find((a) => a.id === Number(el.closest('[data-validar-item]').dataset.validarItem));
  on(raiz, 'click', '[data-validar-q]', async (el) => { try { await validarAcao(itemDe(el).id); await refresh(); } catch (e) { toast(e.message, 'erro'); } });
  on(raiz, 'click', '[data-aceitar-q]', async (el) => { try { await aceitarAcao(itemDe(el).id); await refresh(); } catch (e) { toast(e.message, 'erro'); } });
  on(raiz, 'click', '[data-devolver-q]', (el) => devolverAcao(itemDe(el), refresh));
  on(raiz, 'click', '[data-abrir-q]', (el) => abrirAcao(itemDe(el).id, refresh).catch((e) => toast(e.message, 'erro')));
  on(raiz, 'keydown', 'tr[data-acao]', (el, ev) => { if (ev.key === 'Enter') abrir(el); });
}

// ---------- Minhas ações ----------
export async function minhasAcoes(raiz) {
  if (!est.user.secao_id) return semSecao(raiz);
  // Só a seção do usuário (e as subordinadas). Para o chefe é o mesmo que ele já enxerga; para o Administrador
  // da Diretoria Adjunta, que enxerga todas as seções, restringe a tela à própria seção.
  // `minhas=1`: junto com a seção, as ações atribuídas a mim que estão na seção-mãe (fora da minha árvore).
  const daSecao = `&secao=${est.user.secao_id}&minhas=1`;
  // As encerradas (concluídas e aceitas por quem demandou) ficam junto das concluídas, com a etiqueta "Encerrada" no cartão.
  const buscar = () => Promise.all([
    get(`/acoes?situacao=abertas${daSecao}`),
    Promise.all([get(`/acoes?situacao=concluidas${daSecao}`), get(`/acoes?situacao=encerradas${daSecao}`)]).then(([c, e]) => [...c, ...e]),
    get(`/acoes?situacao=arquivadas${daSecao}`),
  ]);
  let [abertasT, conclT, arqT] = await buscar();
  // Datas das reuniões (só o chefe tem a da equipe; o membro não vê as duas), para o filtro de prazo "até a reunião".
  const agendaEquipe = est.user.perfil === 'chefe' ? await get('/reunioes-equipe/agenda').catch(() => null) : null;
  // O membro vê, na aba "Minhas", as ações atribuídas a ele ou criadas por ele (as que ele executa) e, em outra aba, as
  // da seção só para leitura. O chefe vê todas as da seção.
  const ehMembro = est.user.perfil === 'membro';
  let escopo = 'minhas';
  const doEscopo = (l) => (ehMembro ? l.filter((a) => (escopo === 'minhas') === !!a.pode_executar) : l);
  const temMais = (a) => (ehMembro ? !!(a.pode_editar || a.pode_mudar_prazo || a.pode_excluir) : ((!a.demandada_diretor && !a.demandada_chefe) || a.pode_editar || a.pode_mudar_prazo));
  let aba = 'ativas';
  // Filtros desta tela: busca, atalhos de atenção e ordenação, sobre o que já foi carregado (ver `filtro-acoes.js`). Ficam só na
  // memória; a ordem escolhida é lembrada neste navegador.
  const CHAVE_ORDEM = 'agilis:ordem-acoes';
  const lerOrdem = () => { try { const v = localStorage.getItem(CHAVE_ORDEM); return ORDENS.some(([k]) => k === v) ? v : 'padrao'; } catch { return 'padrao'; } };
  const filtro = { ...FILTRO_VAZIO(), ordem: lerOrdem() };
  // "Ocultar concluídas" tira as concluídas da aba "Todas ativas"; a última escolha fica neste navegador.
  const CHAVE_OCULTAR = 'agilis:ocultar-concluidas';
  // Visão da lista: cartões ou quadro (kanban, uma coluna por status). A última escolha fica neste navegador.
  const CHAVE_VISAO = 'agilis:visao-acoes';
  // Ordem dos cartões dentro de cada coluna do quadro, escolhida à mão: { status: [ids] }, só neste navegador.
  const CHAVE_ORDEM_QUADRO = 'agilis:ordem-quadro';
  let ordemQuadro = (() => { try { const o = JSON.parse(localStorage.getItem(CHAVE_ORDEM_QUADRO) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } })();
  const guardarOrdemQuadro = (status, ids) => { ordemQuadro = { ...ordemQuadro, [status]: ids }; try { localStorage.setItem(CHAVE_ORDEM_QUADRO, JSON.stringify(ordemQuadro)); } catch { /* segue sem lembrar */ } };
  let visao = (() => { try { return localStorage.getItem(CHAVE_VISAO) === 'quadro' ? 'quadro' : 'lista'; } catch { return 'lista'; } })();
  let ocultarConcl = (() => { try { return localStorage.getItem(CHAVE_OCULTAR) === '1'; } catch { return false; } })();
  const ctxFiltro = {
    hoje: est.boot.hoje, usuarioId: est.user.id, secaoId: est.user.secao_id,
    semana: est.user.perfil === 'membro' ? null : est.boot.semana, semanaEquipe: agendaEquipe?.semana ?? null, rotuloDiretor: `Demandadas ${peloTopo()}`,
  };
  const filtrando = () => !!filtro.q.trim() || filtro.atalhos.length > 0 || contarAtivos(filtro) > 0;
  let adiar = null; // a busca redesenha com um pequeno atraso, enquanto a pessoa digita
  let painelAberto = false; // o painel "Filtros" (e, no celular, a ordenação) fica recolhido até a pessoa abrir

  const renderizar = () => {
    const abertas = doEscopo(abertasT), concl = doEscopo(conclT), arq = doEscopo(arqT), todasAtivas = ocultarConcl ? [...abertas] : [...abertas, ...concl];
    const f = (l) => aplicarFiltros(l, filtro, ctxFiltro);
    const abertasF = f(abertas), conclF = f(concl), arqF = f(arq), ativasF = ocultarConcl ? [...abertasF] : [...abertasF, ...conclF];
    // Guarda os minutos digitados e o foco, para que atualizar um cartão não apague o que está em outro.
    const digitado = new Map([...raiz.querySelectorAll('[data-min]')].filter((i) => i.value).map((i) => [i.closest('[data-id]').dataset.id, i.value]));
    const foco = raiz.contains(document.activeElement) ? document.activeElement.closest('[data-id]')?.dataset.id : null;
    // O mesmo para os controles de filtro: a busca mantém o foco e o cursor, os atalhos e a ordem mantêm o foco.
    const ativo = raiz.contains(document.activeElement) ? document.activeElement : null;
    const focoFiltro = !ativo ? null : ativo.id?.startsWith('ma-') ? `#${ativo.id}`
      : ativo.dataset?.atalho ? `[data-atalho="${ativo.dataset.atalho}"]` : ativo.dataset?.limpar !== undefined ? '[data-limpar]'
        : (ativo.dataset?.alternarPainel !== undefined || ativo.dataset?.remover !== undefined) ? '[data-alternar-painel]' : null;
    const selecao = ativo?.id === 'ma-busca' ? [ativo.selectionStart, ativo.selectionEnd] : null;
    const brutaDaAba = aba === 'abertas' ? abertas : aba === 'concluidas' ? concl : aba === 'arquivadas' ? arq : todasAtivas;
    const lista = ordenar(f(brutaDaAba), filtro.ordem);
    const contagens = contarAtalhos(brutaDaAba, filtro, ctxFiltro);
    const chips = ATALHOS.filter((t) => contagens[t.id] || filtro.atalhos.includes(t.id));
    // Filtros do painel: cada opção com a contagem considerando os outros filtros; opção sem ação some, a menos que esteja escolhida.
    const opcoes = Object.fromEntries(FACETAS.map((fa) => [fa, opcoesDe(brutaDaAba, fa, filtro, ctxFiltro)]));
    const campoFaceta = (fa) => {
      const ops = opcoes[fa].filter((o) => o.n > 0 || o.valor === filtro[fa]);
      if (!ops.length) return '';
      return `<div class="campo"><label for="ma-f-${fa}">${ROTULO_FACETA[fa]}</label><select id="ma-f-${fa}" data-faceta="${fa}"><option value="">Todos</option>${ops.map((o) =>
        `<option value="${esc(o.valor)}"${filtro[fa] === o.valor ? ' selected' : ''}>${esc(o.rotulo)} (${o.n})</option>`).join('')}</select></div>`;
    };
    const nAtivos = contarAtivos(filtro);
    const etiquetas = FACETAS.filter((fa) => filtro[fa]).map((fa) => {
      const op = opcoes[fa].find((o) => o.valor === filtro[fa]);
      const texto = fa === 'prazo' && filtro.prazo === 'intervalo' ? `Prazo: de ${filtro.prazoDe ? br(filtro.prazoDe) : '…'} a ${filtro.prazoAte ? br(filtro.prazoAte) : '…'}` : `${ROTULO_FACETA[fa]}: ${op?.rotulo ?? filtro[fa]}`;
      return { fa, texto };
    });
    const opcoesOrdem = ORDENS.map(([v, r]) => `<option value="${v}"${filtro.ordem === v ? ' selected' : ''}>${r}</option>`).join('');

    raiz.innerHTML = `
      <div class="cabeca linha entre" style="align-items:flex-start">
        <div>
          <h1>Minhas ações</h1>
          <div class="sub">${plural(abertas.length, 'ação aberta', 'ações abertas')}${concl.length ? ` · ${plural(concl.length, 'concluída', 'concluídas')}` : ''}${arq.length ? ` · ${plural(arq.length, 'arquivada', 'arquivadas')}` : ''}</div>
        </div>
        <div class="linha">${podeGerarRelatorio() ? '<button class="btn btn-sec" id="btn-rel-estrategicas">★ Relatório das estratégicas</button>' : ''}${novaInterfaceLigada() && temNovaInterface(est.user.perfil) ? '' : '<button class="btn btn-primario" id="btn-nova-acao">+ Nova ação</button>'}</div>
      </div>
      ${ehMembro ? `<div class="segmento" role="group" aria-label="Quais ações" style="margin-top:10px">
        <button type="button" data-escopo-ac="minhas" aria-pressed="${escopo === 'minhas'}">Minhas</button>
        <button type="button" data-escopo-ac="secao" aria-pressed="${escopo === 'secao'}">Da seção (só leitura)</button></div>` : ''}
      <div class="linha abas-lista" style="margin:10px 0 16px;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn ${aba === 'ativas' ? 'btn-sec' : 'btn-fantasma'} btn-mini" data-aba="ativas">Todas ativas (${ativasF.length})</button>
        <button type="button" class="btn ${aba === 'abertas' ? 'btn-sec' : 'btn-fantasma'} btn-mini" data-aba="abertas">Abertas (${abertasF.length})</button>
        <button type="button" class="btn ${aba === 'concluidas' ? 'btn-sec' : 'btn-fantasma'} btn-mini" data-aba="concluidas">Concluídas (${conclF.length})</button>
        <button type="button" class="btn ${aba === 'arquivadas' ? 'btn-sec' : 'btn-fantasma'} btn-mini" data-aba="arquivadas">Arquivadas (${arqF.length})</button>
        <span class="segmento ma-visao" role="group" aria-label="Como ver as ações"><button type="button" data-visao="lista" aria-pressed="${visao === 'lista'}">Lista</button><button type="button" data-visao="quadro" aria-pressed="${visao === 'quadro'}">Quadro</button></span>
        ${aba === 'ativas' ? `<label class="ma-ocultar"><input type="checkbox" id="ma-ocultar-concl" ${ocultarConcl ? 'checked' : ''}> Ocultar concluídas</label>` : ''}
      </div>
      <div class="ma-filtros" role="search" aria-label="Buscar, filtrar e ordenar as ações">
        <div class="ma-busca"><label class="sr" for="ma-busca">Buscar nas ações</label>
          <input id="ma-busca" type="search" value="${esc(filtro.q)}" placeholder="Buscar nas ações" title="Busca no título, no detalhe, no responsável e na seção; use várias palavras para refinar" autocomplete="off" enterkeyhint="search"></div>
        <div class="ma-ordem"><label for="ma-ordem">Ordenar por</label><select id="ma-ordem" data-ordem>${opcoesOrdem}</select></div>
        <button type="button" class="btn btn-sec ma-alternar" data-alternar-painel aria-expanded="${painelAberto}" aria-controls="ma-painel">Filtros${nAtivos ? ` (${nAtivos})` : ''}</button>
      </div>
      <div class="ma-painel" id="ma-painel"${painelAberto ? '' : ' hidden'}>
        <div class="ma-painel-grade">
          <div class="campo ma-ordem-painel"><label for="ma-ordem-painel">Ordenar por</label><select id="ma-ordem-painel" data-ordem>${opcoesOrdem}</select></div>
          ${campoFaceta('responsavel')}${campoFaceta('origem')}${campoFaceta('secao')}${campoFaceta('prazo')}${campoFaceta('status')}${campoFaceta('prioridade')}
          ${filtro.prazo === 'intervalo' ? `<div class="campo"><label for="ma-prazo-de">Prazo de</label><input id="ma-prazo-de" type="date" value="${esc(filtro.prazoDe)}"></div>
            <div class="campo"><label for="ma-prazo-ate">Prazo até</label><input id="ma-prazo-ate" type="date" value="${esc(filtro.prazoAte)}"></div>` : ''}
        </div>
      </div>
      ${etiquetas.length ? `<div class="ma-etiquetas" role="group" aria-label="Filtros ativos">${etiquetas.map((e) =>
        `<button type="button" class="ma-etiqueta" data-remover="${e.fa}" aria-label="Remover o filtro ${esc(e.texto)}">${esc(e.texto)} <span aria-hidden="true">✕</span></button>`).join('')}</div>` : ''}
      ${chips.length ? `<div class="ma-atalhos" role="group" aria-label="Atalhos de atenção (mostra as ações que tenham qualquer um dos marcados)"><span class="ma-atalhos-rotulo">Atenção</span>${chips.map((t) =>
        `<button type="button" class="ma-chip" data-atalho="${t.id}" aria-pressed="${filtro.atalhos.includes(t.id)}">${t.rotulo} <b class="num">${contagens[t.id]}</b></button>`).join('')}</div>` : ''}
      ${filtrando() ? `<p class="ma-resultado suave pequeno" role="status">Mostrando <b>${lista.length}</b> de ${brutaDaAba.length}. <button type="button" class="btn btn-fantasma btn-mini" data-limpar>Limpar filtros</button></p>` : ''}
      ${visao === 'quadro' && aba !== 'arquivadas' ? (lista.length ? quadroHTML(lista, { esc, br, estrela, selos: selosDaAcao, rotuloStatus: STATUS }, { ocultarConcluidas: ocultarConcl && aba === 'ativas', ordem: ordemQuadro }) : `<div class="cartao">${filtrando() && brutaDaAba.length ? vazio('Nenhuma ação com esses filtros', 'Tente outra busca ou limpe os filtros.') : vazio('Nenhuma ação nesta aba', 'Quando houver, as ações aparecem aqui.')}</div>`) : lista.length ? lista.map((a) => `<article class="cartao acao${a.atrasada ? ' atrasada' : ''}" data-id="${a.id}">
        <header class="acao-topo">
          <div>
            <h3>${estrela(a)}${esc(a.titulo)}</h3>
            <div class="acao-meta">Prazo <b class="num">${br(a.prazo)}</b> · ${esc(a.secao_sigla)}${a.interna ? ' · ação interna' : ''}${a.demandada_diretor || a.demandada_chefe ? ` · demandada em ${br(a.demandado_em || a.criada_em)}` : ''}</div>
            ${a.ultimo_registro_em ? `<div class="acao-ultimo-registro pequeno">Último registro ${haQuantoTempo(a.ultimo_registro_em, est.boot.hoje)}${a.ultimo_registro_por ? ` · ${esc(a.ultimo_registro_por)}` : ''}: “${esc(resumir(a.ultimo_registro_texto, 110))}”</div>` : ''}
          </div>
          <div class="acao-selos">${selosDaAcao(a)}
          </div>
        </header>
        ${a.detalhe ? `<p class="acao-detalhe">${esc(a.detalhe)}</p>` : ''}
        ${!a.arquivada && a.pode_executar ? `
          <div class="segmento" role="group" aria-label="Status da ação">${Object.entries(STATUS).map(([k, v]) =>
            `<button type="button" data-status="${k}" aria-pressed="${a.status === k}" ${a.status !== k && (!TRANSICOES[a.status].includes(k) || (k === 'a_fazer' && a.checklist_feitos > 0) || a.encerrada) ? 'disabled' : ''}>${v}</button>`).join('')}</div>
          <div class="tempo-linha"><span>Tempo gasto <b class="num">${fmtMin(a.tempo_total)}</b></span>
            ${a.status === 'concluida' ? '<span class="suave pequeno">Ação concluída: não recebe mais tempo nem andamento. Reabra para continuar.</span>' : `<input type="number" min="1" max="1440" step="1" inputmode="numeric" placeholder="minutos" aria-label="Minutos gastos" data-min>
            <button type="button" class="btn btn-sec btn-mini" data-tempo aria-label="Registrar tempo gasto">Registrar</button>`}</div>
        ` : ''}
        <footer class="acao-rodape">
          ${a.pode_registrar_diario && a.pode_executar ? '<button type="button" class="btn btn-sec btn-mini" data-registrar>+ Registrar andamento</button>' : ''}
          <button type="button" class="btn btn-fantasma btn-mini" data-detalhe>Detalhes e histórico</button>
          ${podeGerarRelatorio() ? '<button type="button" class="btn btn-fantasma btn-mini" data-relatorio>Relatório (PDF)</button>' : ''}
          ${!ehMembro && !a.arquivada && a.status !== 'concluida' && !a.pedido_pendente && !a.pode_mudar_prazo ? '<button type="button" class="btn btn-fantasma btn-mini" data-prazo>Pedir novo prazo</button>' : ''}
          ${aceitaImpedimento(a) && a.pode_executar ? '<button type="button" class="btn btn-fantasma btn-mini" data-impedimento>Impedimento</button>' : ''}
          ${a.aguardando_validacao === 'chefe' && a.pode_validar_etapa && !ehMembro ? `<button type="button" class="btn btn-ok btn-mini" data-validar>${a.cadeia_aprovacao ? 'Aprovar' : 'Validar'}</button><button type="button" class="btn btn-fantasma btn-mini" data-devolver>Devolver</button>` : ''}
          ${a.pode_aceitar_demanda ? '<button type="button" class="btn btn-ok btn-mini" data-aceitar>Aceitar e encerrar</button><button type="button" class="btn btn-fantasma btn-mini" data-devolver>Devolver</button>' : ''}
          ${temMais(a) ? `<details class="mais"><summary class="btn btn-fantasma btn-mini">Mais</summary>
            <div class="mais-itens">
              ${a.pode_editar || a.pode_mudar_demanda ? '<button type="button" class="btn btn-sec btn-mini" data-editar>Editar</button>' : a.pode_mudar_prazo ? '<button type="button" class="btn btn-sec btn-mini" data-editar>Alterar prazo</button>' : ''}
              ${a.demandada_diretor || a.demandada_chefe || ehMembro ? '' : a.arquivada ? '<button type="button" class="btn btn-sec btn-mini" data-desarquivar>Desarquivar</button>' : '<button type="button" class="btn btn-sec btn-mini" data-arquivar>Arquivar</button>'}
              ${a.pode_excluir ? '<button type="button" class="btn btn-sec btn-mini perigo-texto" data-excluir>Excluir ação</button>' : ''}
            </div></details>` : ''}
        </footer>
      </article>`).join('') : `<div class="cartao">${filtrando() && brutaDaAba.length ? vazio('Nenhuma ação com esses filtros', 'Tente outra busca ou limpe os filtros.') : vazio('Nenhuma ação nesta visão', aba === 'arquivadas' ? 'Nenhuma ação arquivada.' : ehMembro && escopo === 'minhas' ? 'Quando o chefe atribuir uma ação a você, ou você criar uma, ela aparecerá aqui.' : `Quando ${oTopo()} ou você criarem ações, elas aparecerão aqui.`)}</div>`}`;
    for (const [id, v] of digitado) { const i = raiz.querySelector(`[data-id="${id}"] [data-min]`); if (i) i.value = v; }
    if (foco) raiz.querySelector(`[data-id="${foco}"] [data-min]`)?.focus({ preventScroll: true });
    if (focoFiltro) {
      const alvo = raiz.querySelector(focoFiltro) ?? (focoFiltro === '[data-limpar]' ? raiz.querySelector('#ma-busca') : null); // "Limpar" some ao limpar
      alvo?.focus({ preventScroll: true });
      if (selecao && alvo?.setSelectionRange) alvo.setSelectionRange(selecao[0], selecao[1]);
    }
  };

  // Recarrega só os dados desta tela: a aba escolhida e os campos em edição continuam como estavam.
  const recarregar = async () => {
    [abertasT, conclT, arqT] = await buscar();
    renderizar();
  };

  renderizar();

  const acaoDe = (el) => {
    const id = Number(el.closest('[data-id]').dataset.id);
    return [...abertasT, ...conclT, ...arqT].find((a) => a.id === id);
  };
  const erro = (e) => toast(e.message, 'erro');

  on(raiz, 'click', '[data-aba]', (el) => {
    aba = el.dataset.aba;
    renderizar();
  });
  on(raiz, 'change', '#ma-ocultar-concl', (el) => {
    ocultarConcl = el.checked;
    try { localStorage.setItem(CHAVE_OCULTAR, ocultarConcl ? '1' : '0'); } catch { /* segue sem lembrar */ }
    renderizar();
  });
  on(raiz, 'click', '[data-escopo-ac]', (el) => { escopo = el.dataset.escopoAc; renderizar(); });
  // Filtros: a busca redesenha com um pequeno atraso (e devolve o foco e o cursor); atalhos, ordem e "Limpar", na hora.
  on(raiz, 'input', '#ma-busca', (el, ev) => {
    filtro.q = el.value;
    if (ev.isComposing) return; // acentos e teclados com composição
    clearTimeout(adiar);
    adiar = setTimeout(renderizar, 150);
  });
  on(raiz, 'keydown', '#ma-busca', (el, ev) => {
    if (ev.key === 'Escape' && el.value) { ev.preventDefault(); clearTimeout(adiar); filtro.q = ''; renderizar(); }
  });
  on(raiz, 'change', '[data-ordem]', (el) => {
    filtro.ordem = el.value;
    try { localStorage.setItem(CHAVE_ORDEM, el.value); } catch { /* segue sem lembrar */ }
    renderizar();
  });
  on(raiz, 'click', '[data-atalho]', (el) => {
    const id = el.dataset.atalho;
    filtro.atalhos = filtro.atalhos.includes(id) ? filtro.atalhos.filter((x) => x !== id) : [...filtro.atalhos, id];
    renderizar();
  });
  on(raiz, 'click', '[data-alternar-painel]', () => { painelAberto = !painelAberto; renderizar(); });
  // Filtros do painel: cada campo escolhe uma opção; as etiquetas tiram uma a uma; "Limpar filtros" tira tudo (menos a ordem).
  const limparPrazo = () => { filtro.prazoDe = ''; filtro.prazoAte = ''; };
  on(raiz, 'change', '[data-faceta]', (el) => {
    filtro[el.dataset.faceta] = el.value;
    if (el.dataset.faceta === 'prazo' && el.value !== 'intervalo') limparPrazo();
    renderizar();
  });
  on(raiz, 'change', '#ma-prazo-de', (el) => { filtro.prazoDe = el.value; renderizar(); });
  on(raiz, 'change', '#ma-prazo-ate', (el) => { filtro.prazoAte = el.value; renderizar(); });
  on(raiz, 'click', '[data-remover]', (el) => {
    filtro[el.dataset.remover] = '';
    if (el.dataset.remover === 'prazo') limparPrazo();
    renderizar();
  });
  on(raiz, 'click', '[data-limpar]', () => { clearTimeout(adiar); Object.assign(filtro, FILTRO_VAZIO()); renderizar(); });
  on(raiz, 'click', '[data-validar]', async (el) => { try { await validarAcao(acaoDe(el).id); await recarregar(); } catch (e) { erro(e); } });
  on(raiz, 'click', '[data-aceitar]', async (el) => { try { await aceitarAcao(acaoDe(el).id); await recarregar(); } catch (e) { erro(e); } });
  on(raiz, 'click', '[data-devolver]', (el) => devolverAcao(acaoDe(el), recarregar));

  on(raiz, 'click', '[data-impedimento]', (el) => abrirNovoImpedimento(acaoDe(el), recarregar));
  on(raiz, 'click', '[data-registrar]', (el) => abrirNovoRegistro(acaoDe(el), recarregar).catch(erro));
  on(raiz, 'click', '[data-editar]', (el) => abrirEditarAcao(acaoDe(el), recarregar));

  on(raiz, 'click', '[data-arquivar]', async (el) => {
    const a = acaoDe(el);
    try {
      await post(`/acoes/${a.id}/arquivar`);
      toast('Ação arquivada.');
      await recarregar();
    } catch (e) { erro(e); }
  });

  on(raiz, 'click', '[data-desarquivar]', async (el) => {
    const a = acaoDe(el);
    try {
      await post(`/acoes/${a.id}/desarquivar`);
      toast('Ação desarquivada.');
      await recarregar();
    } catch (e) { erro(e); }
  });

  on(raiz, 'click', '[data-excluir]', async (el) => {
    const a = acaoDe(el);
    const ok = await confirmar({
      titulo: 'Excluir ação',
      texto: `A ação <b>${esc(a.titulo)}</b> será excluída para sempre, com o tempo e os comentários registrados. Se quiser só tirá-la da lista, use Arquivar.`,
      rotulo: 'Excluir ação', perigo: true,
    });
    if (!ok) return;
    try {
      await del(`/acoes/${a.id}`);
      toast('Ação excluída.');
      await recarregar();
    } catch (e) { erro(e); }
  });

  on(raiz, 'click', '#btn-nova-acao', () => abrirNovaAcaoDaSecao(() => recarregar().catch(erro)));
  on(raiz, 'click', '#btn-rel-estrategicas', () => import('./relatorio-estrategicas-ui.js').then((m) => m.abrirRelatorioEstrategicas()).catch(erro));

  // Muda o status pelas mesmas regras do cartão, venha o pedido dos botões ou do quadro. Devolve true se mudou; `aoMudar` roda antes de recarregar.
  const mudarStatus = async (a, novo, foco, aoMudar) => {
    if (a.status === novo) return false;
    if (!(TRANSICOES[a.status] || []).includes(novo)) { toast(`Uma ação "${STATUS[a.status]}" não vai direto para "${STATUS[novo]}".`, 'erro'); return false; }
    if (novo === 'a_fazer' && a.checklist_feitos > 0) { toast('Uma ação com tarefas concluídas não volta para "a fazer".', 'erro'); return false; }
    if (novo === 'a_fazer' && a.tempo_total > 0) {
      const ok = await confirmar({
        titulo: 'Voltar para "a fazer"',
        texto: `O tempo já registrado nesta ação (<b>${fmtMin(a.tempo_total)}</b>) será excluído, porque a ação recomeça do zero.`,
        rotulo: 'Voltar e excluir o tempo', perigo: true,
      });
      if (!ok) return false;
    }
    try { await patch(`/acoes/${a.id}`, { status: novo }); toast(`Status: ${STATUS[novo]}.`); aoMudar?.(); await recarregar(); return true; }
    catch (e) {
      erro(e);
      if (e.status === 422) { if (foco) $('[data-min]', foco)?.focus(); else abrirAcao(a.id, recarregar).catch(erro); } // concluir pede tempo: no quadro, abre a ficha
      return false;
    }
  };
  on(raiz, 'click', '[data-status]', (el) => {
    if (el.getAttribute('aria-pressed') === 'true') return;
    return mudarStatus(acaoDe(el), el.dataset.status, el.closest('[data-id]'));
  });
  on(raiz, 'click', '[data-visao]', (el) => {
    visao = el.dataset.visao;
    try { localStorage.setItem(CHAVE_VISAO, visao); } catch { /* segue sem lembrar */ }
    renderizar();
  });
  on(raiz, 'click', '[data-abrir-quadro]', (el) => abrirAcao(acaoDe(el).id, recarregar).catch(erro));
  // Quadro: arrastar um cartão (mouse ou toque). Dentro da coluna muda a ordem; para outra coluna muda o status (e o cartão fica onde foi solto).
  const idsDaColuna = (col) => [...col.querySelectorAll('.quadro-cartao')].map((c) => Number(c.dataset.id));
  const cartaoDe = (id) => [...abertasT, ...conclT].find((x) => x.id === id);
  // Põe a ação `id` na coluna `status` antes de `antesDe`: muda o status se preciso e guarda a ordem.
  const colocarNoQuadro = async (id, status, antesDe, ids) => {
    const a = cartaoDe(id); if (!a) return;
    const nova = reposicionar(ids, id, antesDe);
    if (a.status === status) { guardarOrdemQuadro(status, nova); return renderizar(); }
    if (!destinosDe(a).includes(status)) { toast(destinosDe(a).length ? `Uma ação "${STATUS[a.status]}" não vai direto para "${STATUS[status]}".` : 'Só quem executa a ação muda o status dela.', 'erro'); return; }
    await mudarStatus(a, status, null, () => guardarOrdemQuadro(status, nova));
  };
  raiz.addEventListener('dragstart', (ev) => {
    const c = ev.target.closest?.('.quadro-cartao'); if (!c) return;
    ev.dataTransfer.setData('text/plain', c.dataset.id); ev.dataTransfer.effectAllowed = 'move'; c.classList.add('arrastando');
  });
  raiz.addEventListener('dragend', (ev) => { ev.target.closest?.('.quadro-cartao')?.classList.remove('arrastando'); limparMarcas(raiz); });
  raiz.addEventListener('dragover', (ev) => {
    const col = ev.target.closest?.('.quadro-coluna'); if (!col) return;
    ev.preventDefault();
    marcarAlvo(raiz, col, ev.target.closest?.('.quadro-cartao'), ev.clientY, Number(raiz.querySelector('.quadro-cartao.arrastando')?.dataset.id));
  });
  raiz.addEventListener('dragleave', (ev) => { const col = ev.target.closest?.('.quadro-coluna'); if (col && !col.contains(ev.relatedTarget)) limparMarcas(raiz); });
  raiz.addEventListener('drop', (ev) => {
    const col = ev.target.closest?.('.quadro-coluna'); if (!col) return;
    ev.preventDefault(); limparMarcas(raiz);
    const id = Number(ev.dataTransfer.getData('text/plain'));
    colocarNoQuadro(id, col.dataset.coluna, antesDeNoPonto(ev.target.closest?.('.quadro-cartao'), ev.clientY, id), idsDaColuna(col));
  });
  // No celular o navegador não arrasta por toque: segurar o cartão por um instante o pega (quadro-toque.js).
  ligarToque(raiz, (id, col, antesDe) => colocarNoQuadro(id, col.dataset.coluna, antesDe, idsDaColuna(col)));
  // Teclado: Alt + ↑/↓ muda a ordem na coluna; Alt + ←/→ passa a ação para a coluna vizinha (as regras de status valem).
  on(raiz, 'keydown', '[data-abrir-quadro]', async (el, ev) => {
    if (!ev.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    ev.preventDefault();
    const cartao = el.closest('.quadro-cartao'), col = el.closest('.quadro-coluna'), id = Number(cartao.dataset.id);
    const ids = idsDaColuna(col); const i = ids.indexOf(id);
    let status = col.dataset.coluna, nova = ids, antesDe = null;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      const j = i + (ev.key === 'ArrowUp' ? -1 : 1); if (j < 0 || j >= ids.length) return;
      antesDe = ids.filter((x) => x !== id)[j] ?? null; // a posição j da lista sem o cartão: antes de quem hoje ocupa o lugar de destino
    } else {
      const cols = [...raiz.querySelectorAll('.quadro-coluna')]; const k = cols.indexOf(col) + (ev.key === 'ArrowLeft' ? -1 : 1);
      if (!cols[k]) return; status = cols[k].dataset.coluna; nova = idsDaColuna(cols[k]);
    }
    await colocarNoQuadro(id, status, antesDe, nova);
    raiz.querySelector(`.quadro-cartao[data-id="${id}"] [data-abrir-quadro]`)?.focus();
  });

  on(raiz, 'click', '[data-tempo]', async (el) => {
    const a = acaoDe(el);
    const inp = $('[data-min]', el.closest('[data-id]'));
    try { await post(`/acoes/${a.id}/tempo`, { minutos: Number(inp.value) }); toast('Tempo registrado.'); await recarregar(); } catch (e) { erro(e); inp.focus(); }
  });
  on(raiz, 'keydown', '[data-min]', (el, ev) => { if (ev.key === 'Enter') $('[data-tempo]', el.closest('[data-id]')).click(); });
  on(raiz, 'click', '[data-detalhe]', (el) => abrirAcao(acaoDe(el).id, recarregar).catch(erro));
  // Relatório executivo (PDF) direto do cartão: busca a ação inteira e o cabeçalho; o gerador só carrega agora.
  on(raiz, 'click', '[data-relatorio]', async (el) => {
    el.disabled = true;
    try { await baixarRelatorioDaAcao(acaoDe(el).id); } catch (e) { toast(e.message || 'Não foi possível gerar o relatório.', 'erro'); } finally { el.disabled = false; }
  });
  on(raiz, 'click', '[data-prazo]', (el) => abrirPedirPrazo(acaoDe(el), () => recarregar().catch(erro)));
}

// ---------- Histórico ----------
export async function historico(raiz) {
  if (!est.user.secao_id) return semSecao(raiz);
  const h = await get('/historico');
  raiz.innerHTML = `
    <div class="cabeca"><div><h1>Histórico</h1><div class="sub">Suas atualizações semanais, da mais recente para a mais antiga.</div></div></div>
    ${h.length ? h.map((x, i) => `<details class="cartao" ${i === 0 ? 'open' : ''}><summary><b>Reunião de ${br(x.semana)}</b> <span class="suave pequeno">· enviada em ${dataHora(x.enviada_em)}</span></summary>
      <div style="padding-top:12px">${relatoHTML(x)}</div></details>`).join('') : `<div class="cartao">${vazio('Nenhuma atualização enviada', 'Depois da primeira atualização, o histórico aparece aqui.')}</div>`}`;
}
