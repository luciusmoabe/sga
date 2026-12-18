// Detalhe de uma ação, compartilhado por Diretor, Apoio e Chefe.
import { aoTopo, doTopo, oTopo, peloTopo } from './vocab.js';
import { del, get, patch, post } from './api.js';
import { agora, ehAdmin, ehDiretor, est, podeOperar } from './estado.js';
import { abrirForm, addDias, br, confirmar, dataHora, esc, estrela, fmtMin, on, pilulaStatus, PRIO, toast } from './ui.js';

/** Avisa a casca que as contagens dos selos do menu mudaram (ex.: ação nova aberta). */
export const selosMudaram = () => window.dispatchEvent(new Event('sgc:selos'));
import { ROTULO_ESFORCO, TIPOS_DE_DIRETRIZ_GERAL, porDataDaTarefa } from './regras.js';
import { FONTES_DA_LINHA, TIPOS_DIARIO, agruparPorDia, contagemPorFonte, contagens, ehLink, eventosDaLinhaDoTempo, filtrarDiario, filtrarEventos, resumir, rotuloDoDia, rotuloTipo } from './diario.js';
import { novaInterfaceLigada, temNovaInterface } from './nova-interface.js';
import { proximoPasso } from './acao-proximo-passo.js';
import { abrirColarLista, abrirDuplicar, abrirModelos, abrirMoverTarefa, carregarModelos, salvarComoModelo, tarefasDoTexto } from './modelos-acao.js';

// ---------- Nova ação da seção e pedido de novo prazo (formulários usados pelas telas e pela ficha) ----------
/** O chefe cria uma ação para a própria seção (atribuída a alguém da equipe, se quiser); o membro cria só para si. `aoCriar` recarrega a tela de quem chamou. */
export async function abrirNovaAcaoDaSecao(aoCriar) {
    // O chefe já cria a ação atribuída a um membro da equipe; o membro cria só para si.
    const podeAtribuir = ['chefe', 'administrador'].includes(est.user.perfil);
    const equipe = podeAtribuir ? (await get('/equipe').catch(() => [])).filter((m) => m.ativo) : [];
    const modelos = await carregarModelos();
    abrirForm({
      titulo: 'Nova ação da seção',
      corpo: `
        ${`<div class="campo"><label for="na-modelo">Começar de um modelo (opcional)</label>
          <div class="linha" style="gap:8px;align-items:center"><select id="na-modelo" style="flex:1"><option value="">Sem modelo</option>${modelos.map((m) => `<option value="${m.id}">${esc(m.nome)}${m.pessoal ? ' (pessoal)' : ''}</option>`).join('')}</select>
          <button type="button" class="btn btn-sec btn-mini" id="na-modelos">Gerenciar modelos</button></div>
          <div class="dica" id="na-modelo-dica">O modelo preenche o título, o detalhamento, a prioridade e as tarefas. Você ajusta o que precisar antes de criar. Em <b>Gerenciar modelos</b> você cria modelos só seus e, sendo chefe, os da seção.</div></div>`}
        <div class="campo"><label for="na-titulo">Título da ação</label><input id="na-titulo" name="titulo" required maxlength="140" placeholder="Ex.: Mapear processos internos"></div>
        <div class="campo"><label for="na-detalhe">Detalhamento (opcional)</label><textarea id="na-detalhe" name="detalhe" placeholder="Orientações e contexto"></textarea></div>
        <div class="grade" style="grid-template-columns:1fr 1fr;gap:12px">
          <div class="campo"><label for="na-prazo">Prazo</label><input id="na-prazo" type="date" name="prazo" required min="${est.boot.hoje}" value="${addDias(est.boot.hoje, 7)}"></div>
          <div class="campo"><label for="na-prio">Prioridade</label><select id="na-prio" name="prioridade"><option value="alta">Alta</option><option value="media" selected>Média</option><option value="baixa">Baixa</option></select></div>
        </div>
        <div class="campo"><label for="na-esf">Esforço estimado (opcional)</label><select id="na-esf" name="esforco"><option value="">Não estimado</option><option value="pequena">Pequeno</option><option value="media">Médio</option><option value="grande">Grande</option></select><div class="dica">Pesa a entrega nos indicadores de produtividade. Sem estimativa, vale médio.</div></div>
        ${equipe.length ? `<div class="campo"><label for="na-resp">Responsável pela execução</label>
          <select id="na-resp" name="responsavel_id"><option value="">Eu mesmo (sem delegar)</option>${equipe.map((m) => `<option value="${m.id}">${esc(m.nome)}</option>`).join('')}</select>
          <div class="dica">Ao concluir, a ação de um membro da equipe aguarda a sua validação.</div></div>` : ''}
        <div class="campo"><label>De onde veio esta demanda?</label><div class="dica" style="margin-bottom:6px">Deixe em branco se foi uma decisão da própria seção.</div>${origemCamposHTML()}</div>
        <div class="campo"><label for="na-tarefas">Tarefas iniciais (opcional, uma por linha)</label><textarea id="na-tarefas" name="tarefas" rows="3" placeholder="Uma tarefa em cada linha"></textarea><div class="dica">Data e responsável de cada tarefa você define depois, na ficha da ação.</div></div>
        ${est.user.perfil === 'chefe' ? `<div class="escolha" style="margin-top:8px"><label><input type="checkbox" name="interna" value="1"> Ação interna da subseção (não exibida na pauta executiva ${doTopo()})</label></div>` : ''}`,
      rotulo: 'Criar ação',
      aoAbrir: (dlg) => {
        ligarOrigem(dlg);
        const campo = (n) => dlg.querySelector(`[name="${n}"]`);
        dlg.querySelector('#na-modelo')?.addEventListener('change', (ev) => {
          const m = modelos.find((x) => x.id === Number(ev.target.value));
          if (!m) return;
          campo('titulo').value = m.titulo;
          campo('detalhe').value = m.detalhe || '';
          campo('prioridade').value = m.prioridade;
          campo('tarefas').value = m.tarefas.join('\n');
          campo('tarefas').rows = Math.min(8, Math.max(3, m.tarefas.length));
        });
        // A lista de modelos é outra janela: fecha esta e volta a ela quando a lista fechar.
        dlg.querySelector('#na-modelos')?.addEventListener('click', () => { dlg.close(); abrirModelos({ aoFechar: () => abrirNovaAcaoDaSecao(aoCriar) }).catch((e) => toast(e.message, 'erro')); });
      },
      aoEnviar: async (d) => {
        const origem = lerOrigem(d);
        await post('/acoes', {
          secao_id: est.user.secao_id, // o chefe e o membro sempre criam na própria seção; o Administrador informa qual
          titulo: d.titulo,
          detalhe: d.detalhe,
          prazo: d.prazo,
          prioridade: d.prioridade,
          interna: d.interna === '1',
          ...(d.esforco ? { esforco: d.esforco } : {}),
          ...(tarefasDoTexto(d.tarefas).length ? { tarefas: tarefasDoTexto(d.tarefas) } : {}),
          ...origem,
          ...(d.responsavel_id ? { responsavel_id: Number(d.responsavel_id) } : {}),
        });
        toast('Ação criada com sucesso.');
        aoCriar?.();
      },
    });
}

/** O chefe pede ao Diretor um novo prazo para uma ação demandada por outra pessoa. `a` precisa de id, titulo e prazo. */
export function abrirPedirPrazo(a, aoConcluir) {
    abrirForm({
      titulo: 'Pedir novo prazo',
      corpo: `<p class="suave">${esc(a.titulo)}<br>Prazo atual: <b>${br(a.prazo)}</b></p>
        <div class="campo"><label for="np">Novo prazo</label><input id="np" type="date" name="novo_prazo" min="${addDias(a.prazo, 1)}" value="${addDias(a.prazo, 7)}"></div>
        <div class="campo"><label for="jp">Motivo</label><textarea id="jp" name="justificativa" placeholder="Explique o que justifica o novo prazo"></textarea></div>`,
      rotulo: 'Enviar pedido',
      aoEnviar: async (d) => { await post(`/acoes/${a.id}/pedido-prazo`, d); toast(`Pedido enviado ${aoTopo()}.`); aoConcluir?.(); },
    });
}

// ---------- Impedimentos (formulários usados também pela atualização semanal e por Minhas ações) ----------
/** Ação em que ainda faz sentido registrar impedimento. */
export const aceitaImpedimento = (a) => !a.encerrada && !a.arquivada && a.status !== 'concluida';

/** `a` precisa de id, titulo e status. `aoConcluir` recarrega a tela de quem chamou. */
export function abrirNovoImpedimento(a, aoConcluir) {
  abrirForm({
    titulo: 'Registrar impedimento',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
      <div class="campo"><label for="ni-desc">O que está impedindo?</label><textarea id="ni-desc" name="descricao" required maxlength="600"></textarea></div>
      <div class="campo"><label for="ni-apoio">Apoio de que você precisa (opcional)</label><textarea id="ni-apoio" name="apoio" maxlength="600" placeholder="O que ${oTopo()} pode fazer para ajudar?"></textarea></div>
      <div class="escolha"><label><input type="checkbox" name="critico" value="1"> Impedimento crítico (coloca a seção em vermelho)</label></div>
      ${a.status === 'em_andamento' ? '<div class="escolha"><label><input type="checkbox" name="bloquear" value="1"> A ação está bloqueada (o status muda para "Bloqueada")</label></div>'
        : '<p class="suave pequeno">Para marcar a ação como bloqueada, ela precisa estar em andamento.</p>'}`,
    rotulo: 'Registrar impedimento',
    aoEnviar: async (d) => {
      await post(`/acoes/${a.id}/impedimentos`, { descricao: d.descricao, apoio: d.apoio, critico: d.critico === '1', bloquear: d.bloquear === '1' });
      toast('Impedimento registrado.');
      await aoConcluir?.();
    },
  });
}

/** `imp` precisa de id e descricao. Se a ação está bloqueada, oferece retomá-la. */
export function abrirResolverImpedimento(a, imp, aoConcluir) {
  abrirForm({
    titulo: 'Resolver impedimento',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p><p>${esc(imp.descricao)}</p>
      <div class="campo"><label for="ri-res">Como foi resolvido? (opcional)</label><textarea id="ri-res" name="resolucao" maxlength="600"></textarea></div>
      ${a.status === 'bloqueada' ? '<div class="escolha"><label><input type="checkbox" name="retomar" value="1" checked> Retomar a ação (volta para "Em andamento")</label></div>' : ''}`,
    rotulo: 'Resolver impedimento',
    aoEnviar: async (d) => {
      await post(`/acoes/${a.id}/impedimentos/${imp.id}/resolver`, { resolucao: d.resolucao, retomar: d.retomar === '1' });
      toast('Impedimento resolvido.');
      await aoConcluir?.();
    },
  });
}

const impedimentoHTML = (i, podeResolver = true) => `<div class="impedimento ${i.aberto ? '' : 'resolvido'}">
  <div class="linha" style="gap:6px;flex-wrap:wrap;align-items:center">
    <span class="pilula ${i.aberto ? 'st-bloqueada' : 'st-concluida'}">${i.aberto ? 'Aberto' : 'Resolvido'}</span>
    ${i.critico ? '<span class="pilula atraso">Crítico</span>' : ''}
    <span class="suave pequeno">${dataHora(i.criado_em)} · ${esc(i.criado_por_nome || '')}</span>
    ${i.aberto && podeResolver ? `<button type="button" class="btn btn-fantasma btn-mini" data-resolver-imp="${i.id}" style="margin-left:auto">Resolver</button>` : ''}
  </div>
  <div>${esc(i.descricao)}</div>
  ${i.apoio ? `<div class="pequeno"><b>Apoio solicitado:</b> ${esc(i.apoio)}</div>` : ''}
  ${!i.aberto ? `<div class="suave pequeno">Resolvido em ${dataHora(i.resolvido_em)}${i.resolvido_por_nome ? ` por ${esc(i.resolvido_por_nome)}` : ''}${i.resolucao ? `: ${esc(i.resolucao)}` : ''}</div>` : ''}
</div>`;

// ---------- Pontos de atenção (registro livre, ativo ou inativo; não muda status nem semáforo) ----------
export function abrirNovoPontoAtencao(a, aoConcluir) {
  abrirForm({
    titulo: 'Registrar ponto de atenção',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
      <div class="campo"><label for="np-desc">O que merece atenção?</label><textarea id="np-desc" name="descricao" required maxlength="600"></textarea></div>
      <p class="suave pequeno">A data, a hora e o seu nome entram sozinhos. O ponto de atenção não muda a situação da ação.</p>`,
    rotulo: 'Registrar ponto de atenção',
    aoEnviar: async (d) => {
      await post(`/acoes/${a.id}/pontos-atencao`, { descricao: d.descricao });
      toast('Ponto de atenção registrado.');
      await aoConcluir?.();
    },
  });
}

const pontoAtencaoHTML = (p, podeAlterar) => `<div class="impedimento ${p.ativo ? '' : 'resolvido'}">
  <div class="linha" style="gap:6px;flex-wrap:wrap;align-items:center">
    <span class="pilula ${p.ativo ? 'st-bloqueada' : 'st-concluida'}">${p.ativo ? 'Ativo' : 'Inativo'}</span>
    <span class="suave pequeno">${dataHora(p.criado_em)} · ${esc(p.criado_por_nome || '')}</span>
    ${podeAlterar ? `<button type="button" class="btn btn-fantasma btn-mini" data-alternar-ponto="${p.id}" data-ativo="${p.ativo ? '0' : '1'}" style="margin-left:auto">${p.ativo ? 'Inativar' : 'Reativar'}</button>` : ''}
  </div>
  <div>${esc(p.descricao)}</div>
  ${p.situacao_em ? `<div class="suave pequeno">${p.ativo ? 'Reativado' : 'Inativado'} em ${dataHora(p.situacao_em)}${p.situacao_por_nome ? ` por ${esc(p.situacao_por_nome)}` : ''}</div>` : ''}
</div>`;

// ---------- Diário de progresso (registro histórico; aponta a tarefa; não muda status nem semáforo) ----------
/**
 * Formulário de um registro no diário. Busca o detalhe da ação quando preciso (a lista não traz as tarefas). `tarefaId` já escolhe a
 * tarefa (botão "Registrar" da própria tarefa); `retifica` é o registro que o novo corrige (ele continua no diário, marcado como retificado).
 * A tarefa não se escolhe no formulário: ela aparece fixa, como rótulo, no cabeçalho, depois do nome da ação. O "+ Registrar andamento" do cartão e da ficha
 * registra sobre a ação toda ("Geral da ação", só quem a executa); o registro de uma tarefa nasce do "+ Registrar" da própria tarefa, na ficha.
 */
export async function abrirNovoRegistro(a, aoConcluir, { tarefaId = null, retifica = null } = {}) {
  const d = a.checklist ? a : await get(`/acoes/${a.id}`);
  const executa = !!d.pode_executar;
  const daTarefa = retifica ? (retifica.tarefa_id ? { id: retifica.tarefa_id, texto: retifica.tarefa_nome } : null) : (tarefaId ? (d.checklist || []).find((c) => c.id === tarefaId) : null);
  if (!daTarefa && !executa) throw new Error('Para registrar o andamento de uma tarefa, abra a ação e use o botão "+ Registrar" da própria tarefa.');
  const hojeISO = est.boot.hoje;
  abrirForm({
    titulo: retifica ? 'Retificar registro' : 'Registrar andamento',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(d.titulo)}</b> · Tarefa: <b>${daTarefa ? esc(daTarefa.texto) : 'Geral da ação'}</b></p>
      <input type="hidden" name="tarefa_id" value="${daTarefa ? daTarefa.id : ''}">
      ${retifica ? `<div class="info">Você está retificando o registro de ${br(retifica.data)}: “${esc(resumir(retifica.texto, 140))}”. Ele continua no diário, marcado como retificado.</div>` : ''}
      <div class="campo"><label for="dr-texto">O que aconteceu</label><textarea id="dr-texto" name="texto" required maxlength="1000" placeholder="Ex.: Enviei o ofício ao jurídico e aguardo o parecer."></textarea></div>
      <div class="dois">
        <div class="campo"><label for="dr-tipo">Tipo</label><select id="dr-tipo" name="tipo">${TIPOS_DIARIO.map(([v, r]) => `<option value="${v}">${r}</option>`).join('')}</select></div>
      </div>
      <p class="suave pequeno oculto" id="dr-dica-imp">Este registro só documenta o impedimento. Para travar a ação de verdade (status Bloqueada, semáforo), use <b>Impedimento</b> no cartão da ação.</p>
      <div class="dois">
        ${executa ? '<div class="campo"><label for="dr-min">Tempo gasto (minutos, opcional)</label><input id="dr-min" name="minutos" type="number" min="1" max="1440" step="1" inputmode="numeric"></div>' : ''}
        <div class="campo"><label for="dr-data">Data do trabalho</label><input id="dr-data" name="data" type="date" max="${hojeISO}" value="${hojeISO}"></div>
      </div>
      <div class="campo"><label for="dr-ref">Referência (nº do SEI ou link, opcional)</label><input id="dr-ref" name="referencia" maxlength="200" autocomplete="off"></div>
      ${daTarefa && !retifica ? '<label class="marcar"><input type="checkbox" id="dr-concluir" name="concluir_tarefa"> Concluir a tarefa</label>' : ''}
      <p class="suave pequeno">A data e a hora do registro e o seu nome entram sozinhos. ${executa ? 'O tempo informado também entra no tempo gasto da ação.' : ''}</p>`,
    rotulo: retifica ? 'Registrar retificação' : 'Registrar no diário',
    aoAbrir: (dlg) => {
      const tipo = dlg.querySelector('#dr-tipo');
      const ajustar = () => dlg.querySelector('#dr-dica-imp').classList.toggle('oculto', tipo.value !== 'impedimento');
      tipo.addEventListener('change', ajustar);
      ajustar();
    },
    aoEnviar: async (f) => {
      const corpo = { texto: f.texto, tipo: f.tipo || 'andamento', data: f.data || hojeISO };
      if (f.tarefa_id) corpo.tarefa_id = Number(f.tarefa_id);
      if (f.minutos) corpo.minutos = Number(f.minutos);
      if (f.referencia?.trim()) corpo.referencia = f.referencia.trim();
      if (f.concluir_tarefa) corpo.concluir_tarefa = true;
      if (retifica) corpo.retifica_id = retifica.id;
      await post(`/acoes/${d.id}/diario`, corpo);
      toast(f.concluir_tarefa ? 'Registro salvo e tarefa concluída.' : 'Registro salvo no diário.');
      selosMudaram();
      await aoConcluir?.();
    },
  });
}

const diarioReferenciaHTML = (ref) => (ehLink(ref) ? `<a href="${esc(ref.trim())}" target="_blank" rel="noopener noreferrer">${esc(ref.trim())}</a>` : esc(ref));
const diarioItemHTML = (r, podeRetificar) => `<article class="diario-item tipo-${esc(r.tipo)}" data-registro="${r.id}">
  <header class="diario-cab">
    <span class="pilula">${esc(rotuloTipo(r.tipo))}</span>
    ${r.tarefa_nome ? `<span class="pilula diario-tarefa" title="Tarefa a que o registro se refere">Tarefa: ${esc(r.tarefa_nome)}${r.tarefa_id ? '' : ' (excluída)'}</span>` : '<span class="suave pequeno">Geral da ação</span>'}
    ${r.minutos ? `<span class="pequeno num">${fmtMin(r.minutos)}</span>` : ''}
    ${r.retificado ? '<span class="pilula" title="Há um registro posterior que corrige este">Retificado</span>' : ''}
  </header>
  <p class="diario-texto">${esc(r.texto)}</p>
  ${r.referencia ? `<p class="pequeno suave">Referência: ${diarioReferenciaHTML(r.referencia)}</p>` : ''}
  <footer class="pequeno suave">${esc(r.autor_nome || '')} · registrado em ${dataHora(r.criado_em)}${r.retifica_id ? ' · retifica um registro anterior' : ''}
    ${podeRetificar ? `<button type="button" class="btn btn-fantasma btn-mini" data-retificar="${r.id}">Retificar</button>` : ''}
    ${r.pode_excluir ? `<button type="button" class="btn btn-fantasma btn-mini" data-excluir-registro="${r.id}" aria-label="Excluir o registro de ${esc(dataHora(r.criado_em))}">Excluir</button>` : ''}</footer>
</article>`;
/** A linha do tempo do diário, com os filtros por tipo e por tarefa (só o que existe). `filtro` vive no diálogo da ficha. */
const diarioBlocoHTML = (a, filtro) => {
  const todos = a.diario || [];
  const pode = !!a.pode_registrar_diario;
  const poderGeral = pode && !!a.pode_executar; // o registro geral da ação é de quem a executa; quem só tem tarefa registra pelo "+ Registrar" dela
  const c = contagens(todos);
  const tipos = TIPOS_DIARIO.filter(([v]) => c.porTipo[v]);
  const temTarefas = c.porTarefa.size > 0 || c.excluidas > 0;
  const lista = filtrarDiario(todos, filtro);
  const hoje = est.boot.hoje;
  return `
    ${poderGeral ? '<div class="linha" style="margin:2px 0 8px"><button type="button" class="btn btn-sec btn-mini" data-novo-registro>+ Registrar andamento</button></div>' : ''}
    ${todos.length > 1 && (tipos.length > 1 || temTarefas) ? `<div class="diario-filtros">
      ${tipos.length > 1 ? `<div class="ma-atalhos" role="group" aria-label="Filtrar o diário por tipo"><button type="button" class="ma-chip" data-diario-tipo="" aria-pressed="${!filtro.tipo}">Tudo <b class="num">${todos.length}</b></button>${tipos.map(([v, r]) =>
        `<button type="button" class="ma-chip" data-diario-tipo="${v}" aria-pressed="${filtro.tipo === v}">${r} <b class="num">${c.porTipo[v]}</b></button>`).join('')}</div>` : ''}
      ${temTarefas ? `<div class="campo"><label for="diario-tarefa">Tarefa</label><select id="diario-tarefa"><option value="">Todas as tarefas</option>
        ${c.geral ? `<option value="geral"${filtro.tarefa === 'geral' ? ' selected' : ''}>Geral da ação (${c.geral})</option>` : ''}
        ${[...c.porTarefa].map(([id, x]) => `<option value="${id}"${String(filtro.tarefa) === String(id) ? ' selected' : ''}>${esc(x.nome)} (${x.n})</option>`).join('')}
        ${c.excluidas ? `<option value="excluida"${filtro.tarefa === 'excluida' ? ' selected' : ''}>Tarefas excluídas (${c.excluidas})</option>` : ''}</select></div>` : ''}
    </div>` : ''}
    ${lista.length ? agruparPorDia(lista).map((g) => `<section class="diario-dia" aria-label="${esc(rotuloDoDia(g.data, hoje))}">
      <h4>${esc(rotuloDoDia(g.data, hoje))}</h4>${g.registros.map((r) => diarioItemHTML(r, pode && (poderGeral || !!r.tarefa_id))).join('')}</section>`).join('')
    : todos.length ? '<p class="suave pequeno">Nenhum registro com esses filtros.</p>' : '<p class="suave pequeno">Nenhum registro no diário ainda.</p>'}`;
};

// ---------- Linha do tempo (versão nova da ficha): registros, impedimentos, pontos de atenção e comentários numa só lista ----------
// Cada item é desenhado pelo mesmo código de antes, com os mesmos botões; só a ordem e o agrupamento por dia mudam.
const comentarioExcluirHTML = (c, a) => (c.pode_excluir && !a.encerrada && !a.arquivada
  ? ` <button type="button" class="btn btn-fantasma btn-mini" data-excluir-comentario="${c.id}" aria-label="Excluir o comentário de ${esc(c.usuario_nome || '')}, ${esc(dataHora(c.criado_em))}">Excluir</button>` : '');
const eventoHTML = (e, a, podeImp) => {
  if (e.fonte === 'registro') return diarioItemHTML(e.item, !!a.pode_registrar_diario && (!!a.pode_executar || !!e.item.tarefa_id));
  if (e.fonte === 'impedimento') return impedimentoHTML(e.item, podeImp);
  if (e.fonte === 'ponto') return pontoAtencaoHTML(e.item, podeImp && !a.encerrada && !a.arquivada);
  return `<div class="comentario"><span class="pilula">Comentário</span> <b>${esc(e.item.usuario_nome || '')}</b>
    <span class="suave pequeno"> · ${dataHora(e.item.criado_em)}</span>${comentarioExcluirHTML(e.item, a)}<br>${esc(e.item.texto)}</div>`;
};
/** A lista com os filtros por fonte e por tarefa (só o que existe). `filtro` vive no diálogo da ficha. */
const linhaDoTempoListaHTML = (a, filtro, podeImp) => {
  const todos = eventosDaLinhaDoTempo({ diario: a.diario, impedimentos: a.impedimentos, pontos: a.pontos_atencao, comentarios: a.comentarios });
  const n = contagemPorFonte(todos);
  const fontes = FONTES_DA_LINHA.filter(([v]) => n[v]);
  const c = contagens(a.diario || []);
  const temTarefas = c.porTarefa.size > 0 || c.excluidas > 0;
  const lista = filtrarEventos(todos, filtro);
  const hoje = est.boot.hoje;
  const ativoTudo = !filtro.fonte && !filtro.tarefa;
  return `
    ${todos.length > 1 && (fontes.length > 1 || temTarefas) ? `<div class="diario-filtros">
      ${fontes.length > 1 ? `<div class="ma-atalhos" role="group" aria-label="Filtrar a linha do tempo"><button type="button" class="ma-chip" data-lt-fonte="" aria-pressed="${ativoTudo}">Tudo <b class="num">${todos.length}</b></button>${fontes.map(([v, r]) =>
        `<button type="button" class="ma-chip" data-lt-fonte="${v}" aria-pressed="${filtro.fonte === v && !filtro.tarefa}">${r} <b class="num">${n[v]}</b></button>`).join('')}</div>` : ''}
      ${temTarefas ? `<div class="campo"><label for="lt-tarefa">Tarefa</label><select id="lt-tarefa"><option value="">Todas as tarefas</option>
        ${c.geral ? `<option value="geral"${filtro.tarefa === 'geral' ? ' selected' : ''}>Geral da ação (${c.geral})</option>` : ''}
        ${[...c.porTarefa].map(([id, x]) => `<option value="${id}"${String(filtro.tarefa) === String(id) ? ' selected' : ''}>${esc(x.nome)} (${x.n})</option>`).join('')}
        ${c.excluidas ? `<option value="excluida"${filtro.tarefa === 'excluida' ? ' selected' : ''}>Tarefas excluídas (${c.excluidas})</option>` : ''}</select></div>` : ''}
    </div>` : ''}
    ${lista.length ? agruparPorDia(lista).map((g) => `<section class="diario-dia" aria-label="${esc(rotuloDoDia(g.data, hoje))}">
      <h4>${esc(rotuloDoDia(g.data, hoje))}</h4>${g.registros.map((e) => eventoHTML(e, a, podeImp)).join('')}</section>`).join('')
    : todos.length ? '<p class="suave pequeno">Nada com esses filtros.</p>' : '<p class="suave pequeno">Nada registrado ainda.</p>'}`;
};
/** O que a pessoa pode registrar nesta ação (uma escolha só: o tipo vem antes do formulário). */
const opcoesDeRegistro = (a, { leitura, podeImp }) => [
  a.pode_registrar_diario && a.pode_executar && { id: 'registro', rotulo: 'Andamento, entrega ou observação', dica: 'O que foi feito, com a tarefa e o tempo, se quiser.' },
  aceitaImpedimento(a) && podeImp && { id: 'impedimento', rotulo: 'Impedimento', dica: 'Algo trava a ação. Um impedimento crítico deixa a seção em vermelho.' },
  podeImp && !a.encerrada && !a.arquivada && { id: 'ponto', rotulo: 'Ponto de atenção', dica: 'Algo que merece atenção, sem travar a ação.' },
  !leitura && a.pode_comentar && { id: 'comentario', rotulo: 'Comentário', dica: 'Conversa sobre a ação.' },
].filter(Boolean);
const linhaDoTempoSecaoHTML = (a, filtro, { leitura, podeImp }) => `
  <section id="linha-tempo" aria-labelledby="lt-titulo">
    <div class="linha entre" style="align-items:center;margin-top:12px"><h3 id="lt-titulo" style="margin:0">Linha do tempo</h3>
      ${opcoesDeRegistro(a, { leitura, podeImp }).length ? '<button type="button" class="btn btn-primario btn-mini" data-registrar-escolher>Registrar</button>' : ''}</div>
    ${leitura || !a.pode_comentar ? '' : '<div class="campo" style="margin-top:10px"><label for="novo-coment">Novo comentário</label><textarea id="novo-coment" name="texto" style="min-height:60px"></textarea></div>'}
    <div id="lt-bloco">${linhaDoTempoListaHTML(a, filtro, podeImp)}</div>
  </section>`;

// ---------- Tarefas da ação (apoio ao chefe; quem registra tempo e muda status também mexe aqui) ----------
/** Quem executa a ação (o chefe da seção, o Administrador e o membro a quem ela foi atribuída ou que a criou) cria, edita
 *  e exclui tarefas. Marcar como feita vale também para o membro dono da tarefa: o servidor diz em `pode_marcar`. */
const gereChecklist = (a) => !!a.pode_executar && !a.encerrada && !a.somente_leitura;
const opcoesResponsavel = (responsaveis, escolhido) => `<option value="">Sem responsável</option>${responsaveis.map((u) =>
  `<option value="${u.id}" ${u.id === escolhido ? 'selected' : ''}>${esc(u.nome)}${u.secao_sigla ? ` (${esc(u.secao_sigla)})` : ''}</option>`).join('')}`;
/** Data e responsável da tarefa, sempre em texto (não só cor): "Atrasada" quando a data passou e ela não foi feita. */
const tarefaMetaHTML = (it) => `<div class="tarefa-meta">
  ${it.data ? `<span class="${it.atrasada ? 'tarefa-atrasada' : ''}">${it.atrasada ? 'Atrasada · ' : ''}<span class="num">${br(it.data)}</span></span>` : '<span>Sem data</span>'}
  <span aria-hidden="true">·</span><span>${it.responsavel_nome ? esc(it.responsavel_nome) : 'Sem responsável'}</span></div>`;
const checklistItemHTML = (it, editavel, podeRegistrar = false) => `<div class="item previsto tarefa" data-checklist-id="${it.id}">
  <input type="checkbox" aria-label="${it.concluido ? 'Reabrir' : 'Concluir'} tarefa: ${esc(it.texto)}" data-marcar-check="${it.id}" ${it.concluido ? 'checked' : ''} ${it.pode_marcar ? '' : 'disabled'}>
  <div class="tarefa-corpo">
    ${editavel ? `<button type="button" class="checklist-texto" data-editar-check="${it.id}" title="Editar tarefa" style="${it.concluido ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(it.texto)}</button>` : `<span style="${it.concluido ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(it.texto)}</span>`}
    ${tarefaMetaHTML(it)}
    ${it.diario_total || podeRegistrar ? `<div class="tarefa-diario">${it.diario_total ? `<button type="button" class="btn btn-fantasma btn-mini" data-ver-diario="${it.id}">${it.diario_total} registro${it.diario_total === 1 ? '' : 's'} no diário</button>` : ''}
      ${podeRegistrar ? `<button type="button" class="btn btn-fantasma btn-mini" data-registrar-tarefa="${it.id}" aria-label="Registrar andamento da tarefa: ${esc(it.texto)}">+ Registrar</button>` : ''}</div>` : ''}
  </div>
  ${editavel ? `<button type="button" class="btn btn-fantasma btn-mini" data-mover-check="${it.id}" aria-label="Mover para outra ação a tarefa: ${esc(it.texto)}">Mover</button>
  <button type="button" class="btn btn-fantasma btn-mini" data-excluir-check="${it.id}" aria-label="Excluir tarefa: ${esc(it.texto)}">Excluir</button>` : ''}
</div>`;
/** Formulário de uma tarefa (nova ou em edição): texto, data de execução e responsável. */
const tarefaCamposHTML = (responsaveis, it = {}) => `
  <input data-texto-check maxlength="200" aria-label="Tarefa" placeholder="Nova tarefa" value="${esc(it.texto || '')}">
  <input type="date" data-data-check aria-label="Data de execução" value="${esc(it.data || '')}">
  <select data-resp-check aria-label="Responsável">${opcoesResponsavel(responsaveis, it.responsavel_id)}</select>`;
/** Badges do topo e bloco das tarefas: extraídos para poder atualizar só essas partes do diálogo
 *  (marcar/adicionar/excluir tarefa não fecha e reabre a tela toda). */
const badgesHTML = (a) => `${pilulaStatus(a)}
  ${a.demandada_diretor ? `<span class="pilula diretor">Demandada ${peloTopo()}</span>` : ''}
  ${a.demandada_chefe ? `<span class="pilula diretor">Demandada por ${esc(a.demandado_por_nome || 'o chefe da seção acima')}</span>` : ''}
  ${a.apresentada ? `<span class="pilula" title="Título e detalhamento não mudam mais; o prazo pode ser alterado">Apresentada em reunião (${br(a.apresentada_em)})</span>` : ''}
  <span class="pilula prio-${a.prioridade}">Prioridade ${PRIO[a.prioridade]}</span>
  ${a.esforco ? `<span class="pilula" title="Estimativa de esforço, usada nos indicadores de produtividade">Esforço ${ROTULO_ESFORCO[a.esforco]}</span>` : ''}
  <span class="suave pequeno">${esc(a.secao_sigla)} · ${esc(a.secao_nome)}</span>`;
const checklistBlocoHTML = (a, responsaveis) => `
  <h3 style="margin:12px 0 6px">Tarefas${a.checklist.length ? ` <span class="suave pequeno">(${a.checklist_feitos}/${a.checklist_total} feitas)</span>` : ''}</h3>
  ${a.checklist.length ? `<div class="itens">${a.checklist.map((it) => checklistItemHTML(it, gereChecklist(a), !!a.pode_registrar_diario && !a.encerrada && !a.arquivada && !it.concluido && (!!a.pode_executar || it.responsavel_id === est.user?.id))).join('')}</div>` : '<p class="suave pequeno">Nenhuma tarefa.</p>'}
  ${gereChecklist(a) && a.status !== 'concluida' ? `<div class="tarefa-form" data-nova-tarefa>${tarefaCamposHTML(responsaveis)}<button type="button" class="btn btn-sec" data-add-check>Adicionar tarefa</button> <button type="button" class="btn btn-fantasma" data-colar-lista>Colar lista</button></div>` : ''}`;

// ---------- Ao direcionar: ações já planejadas para o mesmo prazo ----------
/** Antes de direcionar, mostra as ações em aberto com o mesmo prazo nas seções alvo (e nas subseções delas),
 *  para o Diretor ou o Diretor Adjunto decidir se direciona mesmo assim. Devolve true para seguir.
 *  `secoes` são os ids escolhidos; com `todos`, valem os Centros e as Coordenações, onde estiverem na árvore (sem a Diretoria Adjunta). */
export async function confirmarPrazoNasSecoes({ todos, secoes, prazo }) {
  if (!prazo) return true;
  const [todasSecoes, acoes] = await Promise.all([get('/secoes'), get(`/acoes?situacao=abertas&prazo=${encodeURIComponent(prazo)}`)]);
  if (!acoes.length) return true;
  const alvos = todos ? todasSecoes.filter((s) => s.ativa && TIPOS_DE_DIRETRIZ_GERAL.includes(s.tipo)).map((s) => s.id) : secoes;
  // Cada seção da árvore aponta para o alvo acima dela (o alvo aponta para si mesmo).
  const alvoDe = new Map();
  const marcar = (id, alvo) => { alvoDe.set(id, alvo); todasSecoes.filter((s) => s.pai_id === id && s.tipo === 'subsecao').forEach((f) => marcar(f.id, alvo)); };
  alvos.forEach((id) => marcar(id, id));
  const porAlvo = new Map();
  for (const a of acoes) {
    const alvo = alvoDe.get(a.secao_id);
    if (alvo === undefined) continue;
    if (!porAlvo.has(alvo)) porAlvo.set(alvo, []);
    porAlvo.get(alvo).push(a);
  }
  if (!porAlvo.size) return true;
  const nome = (id) => { const s = todasSecoes.find((x) => x.id === id); return s?.sigla || s?.nome || ''; };
  const total = [...porAlvo.values()].reduce((n, l) => n + l.length, 0);
  const lista = [...porAlvo.entries()].map(([alvo, l]) => `<li><b>${esc(nome(alvo))}</b>: ${l.map((a) =>
    `${esc(a.titulo)}${a.secao_id !== alvo ? ` <span class="suave">(${esc(a.secao_sigla)})</span>` : ''}`).join('; ')}</li>`).join('');
  return confirmar({
    titulo: 'Ações já planejadas para este prazo',
    texto: `${total === 1 ? 'Já existe 1 ação em aberto' : `Já existem ${total} ações em aberto`} com prazo em <b>${br(prazo)}</b> nas seções escolhidas:</p>
      <ul style="margin:6px 0 12px;padding-left:18px">${lista}</ul><p>Deseja direcionar mesmo assim?`,
    rotulo: 'Direcionar mesmo assim',
    cancelar: 'Voltar e revisar',
  });
}

// ---------- Origem da ação: demanda do Diretor ou de entidade fora da subordinação a ele ----------
/** Uma origem só: nunca as duas. O nome da entidade é obrigatório quando a marcação está ligada. */
export const origemCamposHTML = ({ diretor = false, externo = '' } = {}) => `
  <div class="escolha"><label><input type="checkbox" name="demanda_diretor" value="1" ${diretor ? 'checked' : ''}> Demanda ${doTopo()}</label></div>
  <div class="escolha" style="margin-top:8px"><label><input type="checkbox" name="demanda_externa" value="1" ${externo ? 'checked' : ''}> Demanda de entidade fora da subordinação ${aoTopo()}</label></div>
  <div class="campo origem-externa" style="margin-top:8px" ${externo ? '' : 'hidden'}><label for="origem-externo">Quem demandou</label>
    <input id="origem-externo" name="demandante_externo" maxlength="120" value="${esc(externo)}" placeholder="Ex.: Tribunal de Contas do Estado"></div>`;
/** Liga as duas marcações entre si (marcar uma desmarca a outra) e mostra o campo do nome só quando preciso. */
export function ligarOrigem(raiz) {
  const dir = raiz.querySelector('[name="demanda_diretor"]');
  const ext = raiz.querySelector('[name="demanda_externa"]');
  const campo = raiz.querySelector('.origem-externa');
  if (!dir || !ext || !campo) return;
  dir.addEventListener('change', () => { if (dir.checked) ext.checked = false; campo.hidden = !ext.checked; });
  ext.addEventListener('change', () => {
    if (ext.checked) dir.checked = false;
    campo.hidden = !ext.checked;
    if (ext.checked) campo.querySelector('input').focus();
  });
}
/** Lê a origem escolhida no formulário. */
export function lerOrigem(d) {
  const externa = d.demanda_externa === '1';
  const nome = (d.demandante_externo || '').trim();
  if (externa && !nome) throw new Error('Informe o nome da entidade que demandou a ação.');
  if (externa && d.demanda_diretor === '1') throw new Error(`Escolha uma origem só: demanda ${doTopo()} ou de entidade externa.`);
  return { demanda_diretor: d.demanda_diretor === '1', demandante_externo: externa ? nome : null };
}

// ---------- Validação de quem delegou ----------
/** O chefe confere o que o membro concluiu. */
export async function validarAcao(id) {
  await post(`/acoes/${id}/validar`);
  toast('Ação validada.');
  selosMudaram();
}
/** Quem demandou (o Diretor, ou o chefe que direcionou às subseções) aceita a ação concluída e a encerra. */
export async function aceitarAcao(id) {
  await post(`/acoes/${id}/encerrar`);
  toast('Ação aceita e encerrada.');
  selosMudaram();
}
/** Devolve a ação concluída para ajuste, com o motivo (o chefe, na etapa dele; o Diretor, na dele). */
export function devolverAcao(a, aoConcluir) {
  abrirForm({
    titulo: 'Devolver para ajuste',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
      <div class="campo"><label for="dev">O que falta para a ação ser aceita?</label><textarea id="dev" name="comentario" required></textarea></div>`,
    rotulo: 'Devolver',
    aoEnviar: async (d) => {
      await post(`/acoes/${a.id}/devolver`, { comentario: d.comentario });
      toast(`Ação devolvida${a.responsavel_nome ? ` a ${a.responsavel_nome}` : ''}.`);
      selosMudaram();
      await aoConcluir?.();
    },
  });
}

// ---------- Editar a ação (título, detalhamento, prazo) ----------
/** Só quem criou a ação edita (o servidor confere e informa em `pode_editar` e `pode_mudar_prazo`): o chefe, as
 *  que ele ou o suplente criou; o Diretor e o Diretor Adjunto, as que direcionaram. Ação já apresentada em reunião
 *  preserva título/detalhamento e permite corrigir a origem. Toda mudança de prazo guarda o anterior no histórico. */
export function abrirEditarAcao(a, aoConcluir) {
  const soPrazo = !a.pode_editar;
  abrirForm({
    titulo: soPrazo && !a.pode_mudar_demanda ? 'Alterar prazo' : 'Editar ação',
    corpo: `${soPrazo ? `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
      <div class="info">O título e o detalhamento desta ação estão preservados.${a.pode_mudar_prazo ? ' O prazo pode ser alterado, e o anterior fica guardado.' : ''}${a.pode_mudar_demanda ? ` Você pode corrigir a marcação de demanda ${doTopo()}.` : ''}</div>`
      : `<div class="campo"><label for="ea-titulo">Título da ação</label><input id="ea-titulo" name="titulo" required maxlength="160" value="${esc(a.titulo)}"></div>
      <div class="campo"><label for="ea-detalhe">Detalhamento (opcional)</label><textarea id="ea-detalhe" name="detalhe" maxlength="2000">${esc(a.detalhe || '')}</textarea></div>`}
      <div class="campo"><label for="ea-prazo">Prazo</label><input id="ea-prazo" type="date" name="prazo" required value="${esc(a.prazo)}" ${a.pode_mudar_prazo ? '' : 'disabled'}>
        <div class="dica">${a.prazo !== a.prazo_original ? `Prazo original: ${br(a.prazo_original)}. ` : ''}A mudança de prazo fica registrada no histórico da ação.</div></div>
      ${a.pode_mudar_demanda ? `${origemCamposHTML({ diretor: !!a.demanda_diretor || !!a.demandada_diretor, externo: a.demandante_externo || '' })}<p class="suave pequeno">${a.diretriz_id ? `Esta ação veio de um direcionamento ${doTopo()}: desmarcar a demanda a desvincula dele, e ela deixa de aguardar o aceite ${doTopo()}. ` : 'A origem será informada pela seção e a alteração ficará no histórico.'}${a.interna ? ` Ao marcar uma origem, esta ação deixará de ser interna e ficará visível ${aoTopo()}.` : ''}</p>` : ''}`,
    aoAbrir: (dlg) => ligarOrigem(dlg),
    rotulo: soPrazo && !a.pode_mudar_demanda ? 'Alterar prazo' : 'Salvar alterações',
    aoEnviar: async (d) => {
      const mudancas = {};
      if (!soPrazo && d.titulo.trim() !== a.titulo) mudancas.titulo = d.titulo;
      if (!soPrazo && d.detalhe.trim() !== (a.detalhe || '')) mudancas.detalhe = d.detalhe;
      if (a.pode_mudar_prazo && d.prazo !== a.prazo) mudancas.prazo = d.prazo;
      if (a.pode_mudar_demanda) {
        const origem = lerOrigem(d);
        if (origem.demanda_diretor !== (!!a.demanda_diretor || !!a.demandada_diretor)) mudancas.demanda_diretor = origem.demanda_diretor;
        if (origem.demandante_externo !== (a.demandante_externo || null)) mudancas.demandante_externo = origem.demandante_externo;
      }
      if (!Object.keys(mudancas).length) { toast('Nada foi alterado.'); return; }
      await patch(`/acoes/${a.id}`, mudancas);
      toast('Ação atualizada.');
      await aoConcluir?.();
    },
  });
}

/** Ação cadastrada sem detalhamento: quem a executa ou responde por ela a descreve depois (o servidor confere `pode_descrever`). */
function abrirDescrever(a, aoConcluir) {
  abrirForm({
    titulo: 'Descrever a ação',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
      <div class="campo"><label for="ds-detalhe">Detalhamento</label><textarea id="ds-detalhe" name="detalhe" required maxlength="2000" rows="6"></textarea></div>
      <p class="suave pequeno">Depois de salvo, o detalhamento só muda por quem criou a ação, e o registro fica no histórico.</p>`,
    rotulo: 'Salvar descrição',
    aoEnviar: async (d) => {
      if (!d.detalhe.trim()) throw new Error('Escreva a descrição da ação.');
      await patch(`/acoes/${a.id}`, { detalhe: d.detalhe });
      toast('Descrição salva.');
      await aoConcluir?.();
    },
  });
}

// ---------- Redirecionar para outra seção ----------
/** Ação em aberto pode mudar de seção: Diretor, Apoio e Administrador para qualquer seção ativa;
 *  o chefe, dentro da própria árvore (o servidor confere; `/secoes` já devolve só a árvore dele). */
const aceitaRedirecionar = (a) => !a.encerrada && !a.arquivada && a.status !== 'concluida' && !a.somente_leitura
  && (podeOperar() || est.user?.perfil === 'chefe');

async function abrirRedirecionar(a, aoConcluir) {
  const secoes = (await get('/secoes')).filter((s) => s.ativa && s.id !== a.secao_id);
  if (!secoes.length) { toast('Não há outra seção ativa para receber esta ação.', 'erro'); return; }
  const opcoes = secoes.map((s) => `<option value="${s.id}">${'  '.repeat((s.nivel || 1) - 1)}${esc(s.sigla ? `${s.sigla} · ${s.nome}` : s.nome)}</option>`).join('');
  abrirForm({
    titulo: 'Redirecionar ação',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b> · hoje com ${esc(a.secao_sigla || a.secao_nome)}</p>
      <div class="campo"><label for="rd-secao">Nova seção responsável</label><select id="rd-secao" name="secao_id" required><option value="">Escolha a seção</option>${opcoes}</select></div>
      <div class="campo"><label for="rd-motivo">Motivo (opcional)</label><textarea id="rd-motivo" name="motivo" maxlength="600" placeholder="Por que a ação muda de seção?"></textarea></div>
      <p class="suave pequeno">A ação leva consigo o status, o prazo, o tempo registrado, o checklist, os impedimentos e os comentários.</p>`,
    rotulo: 'Redirecionar ação',
    aoEnviar: async (d) => {
      if (!d.secao_id) throw new Error('Escolha a seção que vai receber a ação.');
      const r = await post(`/acoes/${a.id}/redirecionar`, { secao_id: Number(d.secao_id), motivo: d.motivo });
      toast(`Ação redirecionada para ${r.secao_sigla || r.secao_nome}.`);
      await aoConcluir?.();
    },
  });
}

// Ação que chegou à seção: quando chegou e quem dela já tomou ciência (abrindo o detalhe).
const cienciaHTML = (a) => {
  if (!a.recebida_em) return '';
  const quem = [...a.vistas.map((v) => `${esc(v.usuario_nome)} em ${dataHora(v.vista_em)}`), ...(a.nova ? ['você, agora'] : [])];
  return `<p class="pequeno suave">Recebida pela seção em ${dataHora(a.recebida_em)}. ${quem.length ? `Aberta por ${quem.join('; ')}.` : 'Ainda não foi aberta por quem a recebeu.'}</p>`;
};

/** Quem executa a ação e a quem ela foi atribuída; o chefe (e o Administrador) pode atribuir ou trocar. */
const responsavelHTML = (a) => `<div class="responsavel" id="acao-responsavel">
  <span class="suave pequeno">Responsável pela execução:</span>
  <b>${a.responsavel_nome ? esc(a.responsavel_nome) : '<span class="suave">ninguém atribuído (a seção responde)</span>'}</b>
  ${a.responsavel_id && a.atribuido_por_nome ? `<span class="suave pequeno">· atribuída por ${esc(a.atribuido_por_nome)} em ${dataHora(a.atribuida_em)}</span>` : ''}
  ${a.pode_atribuir ? '<button type="button" class="btn btn-fantasma btn-mini" data-atribuir>Alterar</button>' : ''}
</div>`;

/** Etapa de validação depois da conclusão: primeiro o chefe (se atribuiu a um membro), depois o Diretor (se for demanda dele). */
const validacaoHTML = (a) => {
  const chefeAgindo = a.pode_executar && ['chefe', 'administrador'].includes(est.user?.perfil);
  if (a.aguardando_validacao === 'chefe') {
    // Cadeia de aprovação (demanda do Diretor): um chefe de cada vez, do mais próximo de quem executou para cima; só o que está na vez age.
    if (a.cadeia_aprovacao) {
      const etapa = a.aprovacoes_total - a.aprovacoes_pendentes + 1;
      return `<div class="aviso-validacao"><b>Aguardando a aprovação do chefe de ${esc(a.aprovacao_secao_nome || a.aprovacao_secao_sigla)}.</b>
        <span class="suave pequeno"> ${a.responsavel_nome ? `${esc(a.responsavel_nome)} concluiu a ação. ` : ''}${a.aprovacoes_total > 1 ? `Etapa ${etapa} de ${a.aprovacoes_total}; depois ` : 'Depois, '}o aceite ${doTopo()}.</span>
        ${a.pode_validar_etapa ? '<div class="linha" style="margin-top:8px"><button type="button" class="btn btn-ok" data-validar>Aprovar</button><button type="button" class="btn btn-perigo" data-devolver>Devolver para ajuste</button></div>' : ''}</div>`;
    }
    return `<div class="aviso-validacao"><b>Aguardando a validação do chefe da seção.</b>
      ${a.responsavel_nome ? `<span class="suave pequeno"> ${esc(a.responsavel_nome)} concluiu a ação.</span>` : ''}
      ${chefeAgindo ? '<div class="linha" style="margin-top:8px"><button type="button" class="btn btn-ok" data-validar>Validar</button><button type="button" class="btn btn-perigo" data-devolver>Devolver para ajuste</button></div>' : ''}</div>`;
  }
  if (a.aguardando_validacao === 'demandante') {
    return `<div class="aviso-validacao"><b>Aguardando o aceite de ${esc(a.demandado_por_nome || 'quem demandou')}.</b>${a.validada_chefe ? ` <span class="suave pequeno">O chefe da seção já validou${a.validada_chefe_por_nome ? ` (${esc(a.validada_chefe_por_nome)})` : ''}.</span>` : ''}
      ${a.pode_aceitar_demanda || ehAdmin() ? '<div class="linha" style="margin-top:8px"><button type="button" class="btn btn-ok" data-encerrar>Aceitar e encerrar</button><button type="button" class="btn btn-perigo" data-devolver>Devolver para ajuste</button></div>' : ''}</div>`;
  }
  if (a.aguardando_validacao === 'diretor') {
    return `<div class="aviso-validacao"><b>Aguardando o aceite ${doTopo()}.</b>${a.validada_chefe ? ` <span class="suave pequeno">O chefe já validou${a.validada_chefe_por_nome ? ` (${esc(a.validada_chefe_por_nome)})` : ''}.</span>` : ''}
      ${ehDiretor() ? '<div class="linha" style="margin-top:8px"><button type="button" class="btn btn-ok" data-encerrar>Aceitar e encerrar</button><button type="button" class="btn btn-perigo" data-devolver>Devolver para ajuste</button></div>' : ''}</div>`;
  }
  return a.validada_chefe && a.status === 'concluida' ? `<p class="pequeno suave">Validada pelo chefe${a.validada_chefe_por_nome ? ` (${esc(a.validada_chefe_por_nome)})` : ''} em ${dataHora(a.validada_chefe_em)}.</p>` : '';
};

// ---------- Endereço da ficha ----------
// A ficha aberta vai na URL (`?acao=ID`, sem criar entrada no histórico): dá para copiar o link, recarregar a página e
// continuar na mesma ação. Fechar a ficha tira o parâmetro. `#/acao/ID` é o link neutro, que cada perfil leva à sua lista.
let acaoAberta = null;   // id da ficha aberta agora
let reabrindo = false;   // a ficha fecha e reabre sozinha ao recarregar; a URL não pode piscar
let fichaAtual = 0;       // número da ficha que está valendo: o fechamento de uma ficha antiga (o evento chega depois) não apaga o endereço da nova
export const acaoEstaAberta = () => acaoAberta !== null;
const urlComAcao = (id) => {
  const [caminho, qs = ''] = (location.hash || '#/').slice(1).split('?');
  const p = new URLSearchParams(qs);
  if (id) p.set('acao', String(id)); else p.delete('acao');
  const resto = p.toString();
  return `#${caminho}${resto ? `?${resto}` : ''}`;
};
export const tirarAcaoDaUrl = () => history.replaceState(null, '', urlComAcao(null));
const copiarTexto = async (texto) => {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch { // sem permissão da área de transferência (http ou navegador antigo): seleção temporária
    const t = document.createElement('textarea');
    t.value = texto; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select();
    const ok = document.execCommand?.('copy');
    t.remove();
    return !!ok;
  }
};
/** Seção da ficha que o usuário recolhe (Impedimentos, Comentários…). Abre sozinha quando há o que agir ou ler. */
const secaoRecolhivel = (titulo, quantidade, html, aberta) => `
  <details class="secao-rec"${aberta ? ' open' : ''}><summary><h3>${titulo}${quantidade != null ? ` <span class="suave pequeno">(${quantidade})</span>` : ''}</h3></summary>${html}</details>`;

/** Quem vê o botão do relatório executivo (a rota do cabeçalho não está nas listas fechadas de Consulta e Membro). */
export const podeGerarRelatorio = () => ['diretor', 'apoio', 'chefe', 'administrador'].includes(est.user?.perfil);

/** Gera e baixa o relatório executivo (PDF) da ação. `acao` pode ser o id ou a ação já carregada; o gerador só é carregado aqui. */
export async function baixarRelatorioDaAcao(acao) {
  const id = typeof acao === 'object' ? acao.id : acao;
  // O cabeçalho é o das atas: o da seção da ação (ou da mais próxima acima) quando ela tem um, senão o da instituição.
  const [{ baixarPdfRelatorioAcao }, completa, cabecalho] = await Promise.all([
    import('./pdf-relatorio.js'), typeof acao === 'object' ? acao : get(`/acoes/${id}`), get(`/acoes/${id}/cabecalho`)]);
  await baixarPdfRelatorioAcao(completa, { hoje: est.boot.hoje, geradoEm: agora().toISOString(), cabecalho, termos: { peloTopo: peloTopo(), doTopo: doTopo() } });
}

export async function abrirAcao(id, aoMudar) {
  const a = await get(`/acoes/${id}`);
  const diarioFiltro = { tipo: '', tarefa: '', fonte: '' }; // filtros do diário e da linha do tempo (só enquanto a ficha está aberta)
  // Quem executa a ação escolhe, na lista de responsáveis possíveis, o responsável de cada tarefa; para os demais, vazia.
  const responsaveis = a.pode_executar ? await get(`/acoes/${id}/responsaveis`).catch(() => []) : [];
  // Ação recebida e ainda não aberta por quem a abre agora: registra a ciência e atualiza a lista e os selos.
  if (a.nova) post(`/acoes/${a.id}/vista`).then(() => { selosMudaram(); aoMudar?.(); }).catch(() => { /* fica nova; registra na próxima abertura */ });
  const diretor = ehDiretor();
  const prazoAlterado = a.prazo !== a.prazo_original;
  // Ação que a pessoa só lê (perfil Consulta, chefe vendo outra seção, membro numa ação de outra pessoa): nenhum controle.
  const leitura = !!a.somente_leitura;
  const ehMembro = est.user?.perfil === 'membro';
  const podeImp = !leitura && (!ehMembro || a.pode_executar);
  // A ficha é montada em peças: a versão atual as junta na ordem de sempre; a versão nova agrupa a situação no topo, as tarefas no meio e uma
  // só linha do tempo (registros, impedimentos, pontos de atenção e comentários) no fim. O conteúdo e os controles de cada peça são os mesmos.
  // O relatório executivo lê o cabeçalho pela rota `GET /acoes/:id/cabecalho`, que as listas fechadas de Consulta e Membro não incluem; por isso o botão é só dos demais perfis.
  const podeRelatorio = ['diretor', 'apoio', 'chefe', 'administrador'].includes(est.user?.perfil);
  const pCopiar = `
    <div class="linha" style="justify-content:flex-end;margin:-6px 0 4px;gap:8px;flex-wrap:wrap">${a.pode_marcar_estrategica && !leitura ? `<button type="button" class="btn btn-fantasma btn-mini" data-estrategica aria-pressed="${a.estrategica}">${a.estrategica ? '★ Remover marca de estratégica' : '☆ Marcar como estratégica'}</button>` : ''}${podeRelatorio ? '<button type="button" class="btn btn-fantasma btn-mini" data-relatorio-pdf>Relatório executivo (PDF)</button>' : ''}<button type="button" class="btn btn-fantasma btn-mini" data-copiar-link>Copiar link da ação</button></div>
`;
  const pInfo = `
    ${leitura ? '<div class="info">Somente leitura: você acompanha esta ação, mas quem a altera é a seção responsável.</div>'
    : ehMembro && !a.pode_executar ? '<div class="info">Esta ação é de outra pessoa da equipe. Você marca como feitas as tarefas atribuídas a você e pode comentar; o resto fica com quem a executa.</div>' : ''}
`;
  const pOrigem = `
    ${a.demandada_chefe ? `
      <div class="banner-origem diretor">
        <span class="banner-origem-icone">🎯</span>
        <div>
          <strong>Demandada por ${esc(a.demandado_por_nome || 'o chefe da seção acima')}</strong>
          <div class="detalhes">Direcionada em ${dataHora(a.demandado_em || a.criada_em)} · quem demandou aceita ou devolve a ação depois de concluída</div>
        </div>
      </div>` : ''}
    ${a.demandada_diretor ? `
      <div class="banner-origem diretor">
        <span class="banner-origem-icone">🎯</span>
        <div>
          <strong>Demandada ${peloTopo()}</strong>
          ${a.demanda_diretor && !a.diretriz_id ? '<div class="detalhes">Origem informada pela seção.</div>' : ''}
          <div class="detalhes">Determinada em ${dataHora(a.demandado_em || a.criada_em)}${a.demandado_por_nome ? ` por ${esc(a.demandado_por_nome)}` : ''}${a.reuniao_semana ? ` · Reunião de ${br(a.reuniao_semana)}` : ''}</div>
        </div>
      </div>` : a.demandante_externo ? `
      <div class="banner-origem externa">
        <span class="banner-origem-icone">🏛️</span>
        <div>
          <strong>Demanda de ${esc(a.demandante_externo)}</strong>
          <div class="detalhes">Entidade fora da subordinação ${aoTopo()} · a ação fica visível a ele</div>
        </div>
      </div>` : (a.interna ? `
      <div class="banner-origem">
        <span class="banner-origem-icone">🏢</span>
        <div>
          <strong>Ação interna da seção</strong>
          <div class="detalhes">Criada em ${dataHora(a.criada_em)} · Âmbito interno da seção</div>
        </div>
      </div>` : '')}
`;
  const pDesc = `
    <p>${a.detalhe ? esc(a.detalhe) : `<span class="suave">Sem detalhamento.</span>${!leitura && a.pode_descrever ? ' <button type="button" class="btn btn-sec btn-mini" data-descrever>Descrever a ação</button>' : ''}`}</p>
`;
  const pBadges = `
    <div class="linha" id="acao-badges" style="margin-bottom:10px;align-items:center;flex-wrap:wrap;gap:8px">${badgesHTML(a)}</div>
`;
  const pResp = `
    ${a.responsavel_id || a.pode_atribuir ? responsavelHTML(a) : ''}
`;
  const pPrio = `
    ${!leitura && (a.pode_executar || a.pode_editar) ? `    <div class="linha" style="margin-bottom:10px;align-items:center">
      <label for="sel-prio" class="suave pequeno" style="margin:0"><b>Alterar prioridade:</b></label>
      <select id="sel-prio" data-mudar-prio style="width:auto;padding:3px 8px;font-size:0.84rem;margin-left:6px">
        <option value="alta" ${a.prioridade === 'alta' ? 'selected' : ''}>Alta</option>
        <option value="media" ${a.prioridade === 'media' ? 'selected' : ''}>Média</option>
        <option value="baixa" ${a.prioridade === 'baixa' ? 'selected' : ''}>Baixa</option>
      </select>
      <label for="sel-esforco" class="suave pequeno" style="margin:0 0 0 14px"><b>Esforço:</b></label>
      <select id="sel-esforco" data-mudar-esforco style="width:auto;padding:3px 8px;font-size:0.84rem;margin-left:6px">
        <option value="" ${!a.esforco ? 'selected' : ''}>Não estimado</option>
        ${Object.entries(ROTULO_ESFORCO).map(([v, r]) => `<option value="${v}" ${a.esforco === v ? 'selected' : ''}>${r}</option>`).join('')}
      </select>
    </div>` : ''}
`;
  const pCiencia = `
    ${cienciaHTML(a)}
`;
  const pPrazo = `
    <p><b>Prazo:</b> <span class="num">${br(a.prazo)}</span>${prazoAlterado ? ` <span class="suave pequeno">(original: ${br(a.prazo_original)})</span>` : ''}</p>
`;
  const pHistPrazos = `
    ${a.prazos?.length ? `<details class="pequeno" style="margin:-4px 0 10px"><summary class="suave">Histórico de prazos (${a.prazos.length})</summary><ul class="suave" style="margin:6px 0 0;padding-left:18px">${a.prazos.map((h) =>
      `<li class="num">${br(h.prazo_anterior)} → <b>${br(h.prazo_novo)}</b> · ${h.origem === 'pedido' ? 'pedido aprovado' : 'alterado'}${h.alterado_por_nome ? ` por ${esc(h.alterado_por_nome)}` : ''} em ${dataHora(h.alterado_em)}</li>`).join('')}</ul></details>` : ''}
`;
  const pTempo = `
    <p><b>Tempo gasto:</b> <span class="num">${fmtMin(a.tempo_total)}</span></p>
`;
  const pLanc = `
    ${a.lancamentos.length ? `<ul class="pequeno suave" style="margin:0 0 10px;padding-left:18px">${a.lancamentos.map((t) =>
      `<li class="num">${br(t.data)} · ${fmtMin(t.minutos)} · ${esc(t.usuario_nome || '')}</li>`).join('')}</ul>` : ''}
`;
  const pPedidos = `
    ${a.pedidos.length ? `<h3 style="margin:10px 0 6px">Pedidos de novo prazo</h3>${a.pedidos.map((p) => `<div class="comentario pequeno">
      ${br(p.prazo_atual)} → <b>${br(p.novo_prazo)}</b> · ${esc(p.status)} <br><span class="suave">${esc(p.justificativa)}</span></div>`).join('')}` : ''}
`;
  const pCheck = `
    <div id="acao-checklist-bloco">${checklistBlocoHTML(a, responsaveis)}</div>
`;
  const pDiario = `
    ${secaoRecolhivel('Diário de progresso', (a.diario || []).length, `<div id="diario-bloco">${diarioBlocoHTML(a, diarioFiltro)}</div>`, (a.diario || []).length > 0)}
`;
  const pImp = `
    ${secaoRecolhivel('Impedimentos', a.impedimentos.length, `
      ${a.impedimentos.length ? a.impedimentos.map((i) => impedimentoHTML(i, podeImp)).join('') : '<p class="suave pequeno">Nenhum impedimento registrado.</p>'}
      ${aceitaImpedimento(a) && podeImp ? '<button type="button" class="btn btn-sec btn-mini" data-novo-imp>Registrar impedimento</button>' : ''}`,
      a.impedimentos.some((i) => i.aberto))}
`;
  const pPontos = `
    ${secaoRecolhivel('Pontos de atenção', a.pontos_atencao.length, `
      ${a.pontos_atencao.length ? a.pontos_atencao.map((p) => pontoAtencaoHTML(p, podeImp && !a.encerrada && !a.arquivada)).join('') : '<p class="suave pequeno">Nenhum ponto de atenção registrado.</p>'}
      ${podeImp && !a.encerrada && !a.arquivada && a.status !== 'concluida' ? '<button type="button" class="btn btn-sec btn-mini" data-novo-ponto>Registrar ponto de atenção</button>' : ''}`,
      a.pontos_atencao.some((p) => p.ativo))}
`;
  const pComent = `
    ${secaoRecolhivel('Comentários', a.comentarios.length, `
      ${a.comentarios.length ? a.comentarios.map((c) => `<div class="comentario"><b>${esc(c.usuario_nome || '')}</b>
        <span class="suave pequeno"> · ${dataHora(c.criado_em)}</span>${comentarioExcluirHTML(c, a)}<br>${esc(c.texto)}</div>`).join('') : '<p class="suave pequeno">Nenhum comentário ainda.</p>'}
      ${leitura || !a.pode_comentar ? '' : '<div class="campo" style="margin-top:10px"><label for="novo-coment">Novo comentário</label><textarea id="novo-coment" name="texto" style="min-height:60px"></textarea></div>'}`,
      true)}
`;
  const pValid = `
    ${validacaoHTML(a)}
`;
  // Rodapé da ficha: uma só faixa "Gerenciar a ação", separada do conteúdo. À esquerda o que se faz com a ação (editar, redirecionar, arquivar),
  // por último, em vermelho, o que apaga (Excluir). Fechar e Comentar ficam no rodapé do diálogo, abaixo.
  const botaoEditar = a.pode_editar || a.pode_mudar_demanda ? '<button type="button" class="btn btn-sec btn-mini" data-editar-acao>Editar ação</button>'
    : a.pode_mudar_prazo ? '<button type="button" class="btn btn-sec btn-mini" data-editar-acao>Alterar prazo</button>' : '';
  const botaoRedirecionar = aceitaRedirecionar(a) ? '<button type="button" class="btn btn-sec btn-mini" data-redirecionar>Redirecionar para outra seção</button>' : '';
  const podeArquivar = !(leitura || ehMembro) && ((!a.demandada_diretor && !a.demandada_chefe) || (a.demanda_diretor && !a.diretriz_id) || ehAdmin());
  const botaoArquivar = podeArquivar
    ? (a.arquivada ? '<button type="button" class="btn btn-sec btn-mini" data-desarquivar>Desarquivar ação</button>' : '<button type="button" class="btn btn-sec btn-mini" data-arquivar>Arquivar ação</button>') : '';
  const podeCopiar = a.pode_executar && !leitura && ['chefe', 'membro', 'administrador'].includes(est.user.perfil);
  const botaoDuplicar = podeCopiar ? '<button type="button" class="btn btn-sec btn-mini" data-duplicar>Duplicar ação</button>' : '';
  const botaoModelo = podeCopiar ? '<button type="button" class="btn btn-sec btn-mini" data-salvar-modelo>Salvar como modelo</button>' : '';
  const botaoExcluir = a.pode_excluir ? '<button type="button" class="btn btn-perigo btn-mini" data-excluir>Excluir ação</button>' : '';
  const avisoSemArquivar = !(leitura || ehMembro) && !podeArquivar
    ? `<p class="suave pequeno ficha-gestao-aviso"><i>${a.demandada_chefe ? 'Esta ação foi direcionada pelo chefe da seção acima e não pode ser arquivada por quem a recebeu.' : `Esta ação foi demandada ${peloTopo()} e não pode ser excluída nem arquivada pela seção.`}</i></p>` : '';
  const pRodape = botaoEditar || botaoRedirecionar || botaoArquivar || botaoDuplicar || botaoExcluir || avisoSemArquivar ? `
    <div class="ficha-gestao" role="group" aria-label="Gerenciar a ação">
      ${botaoEditar || botaoRedirecionar || botaoArquivar || botaoDuplicar || botaoExcluir ? `<div class="ficha-gestao-acoes">${botaoEditar}${botaoDuplicar}${botaoModelo}${botaoRedirecionar}${botaoArquivar}${botaoExcluir}</div>` : ''}
      ${avisoSemArquivar}
    </div>` : '';
  const novaFicha = temNovaInterface(est.user?.perfil) && novaInterfaceLigada();
  // Situação (versão nova): o próximo passo sugerido, com os botões do que a pessoa pode fazer agora.
  const passo = novaFicha ? proximoPasso(a, { leitura, hoje: est.boot.hoje }) : null;
  const podePedirPrazo = !leitura && ['chefe', 'administrador'].includes(est.user?.perfil) && !a.arquivada && !a.encerrada && a.status !== 'concluida' && !a.pedido_pendente && !a.pode_mudar_prazo;
  const pSituacao = passo ? `<div class="situacao-passo" role="status"><p style="margin:0"><b>Próximo passo:</b> ${esc(passo.texto)}</p>
    <div class="linha" style="margin-top:8px;gap:8px;flex-wrap:wrap">
      ${opcoesDeRegistro(a, { leitura, podeImp }).length ? '<button type="button" class="btn btn-primario btn-mini" data-registrar-escolher>Registrar</button>' : ''}
      ${podePedirPrazo ? '<button type="button" class="btn btn-sec btn-mini" data-pedir-prazo>Pedir novo prazo</button>' : !leitura && a.pode_mudar_prazo && a.status !== 'concluida' ? '<button type="button" class="btn btn-sec btn-mini" data-editar-acao>Alterar prazo</button>' : ''}
    </div></div>` : '';
  const corpoAtual = [pCopiar, pInfo, pOrigem, pDesc, pBadges, pResp, pPrio, pCiencia, pPrazo, pHistPrazos, pTempo, pLanc, pPedidos, pCheck, pDiario, pImp, pPontos, pComent, pValid, pRodape].join('\n');
  const corpoNovo = [pCopiar, pInfo, pOrigem, pDesc, pBadges, pResp, pSituacao, pPrazo, pTempo, pValid,
    `<details class="secao-rec"${a.pedidos.some((x) => x.status === 'pendente') ? ' open' : ''}><summary><h3>Mais detalhes</h3></summary>${pPrio}${pCiencia}${pHistPrazos}${pLanc}${pPedidos}</details>`,
    pCheck, linhaDoTempoSecaoHTML(a, diarioFiltro, { leitura, podeImp }), pRodape].join('\n');
  const corpo = novaFicha ? corpoNovo : corpoAtual;
  const dlgFicha = abrirForm({
    titulo: a.titulo,
    corpo,
    rotulo: 'Comentar',
    cancelar: 'Fechar',
    semEnvio: leitura,
    aoEnviar: async (d) => {
      await post(`/acoes/${a.id}/comentarios`, { texto: d.texto });
      toast('Comentário registrado.');
      aoMudar?.();
    },
    aoAbrir: (dlg) => {
      // Depois de registrar ou resolver, reabre o detalhe já com o histórico novo.
      const recarregar = async () => { reabrindo = true; dlg.close(); aoMudar?.(); try { await abrirAcao(a.id, aoMudar); } finally { reabrindo = false; } };
      // A estrela de ação estratégica (só quem tem `pode_marcar_estrategica`): grava, e redesenha a estrela do título e o botão.
      const pintarEstrela = () => { dlg.querySelector('h2').innerHTML = `${estrela(a)}${esc(a.titulo)}`; };
      pintarEstrela();
      on(dlg, 'click', '[data-estrategica]', async (el) => {
        el.disabled = true;
        try {
          const r = await post(`/acoes/${a.id}/estrategica`, { estrategica: !a.estrategica });
          a.estrategica = !!r.estrategica;
          el.textContent = a.estrategica ? '★ Remover marca de estratégica' : '☆ Marcar como estratégica';
          el.setAttribute('aria-pressed', String(a.estrategica));
          pintarEstrela();
          toast(a.estrategica ? 'Ação marcada como estratégica.' : 'Marca de estratégica removida.');
          aoMudar?.();
        } catch (e) { toast(e.message, 'erro'); } finally { el.disabled = false; }
      });
      on(dlg, 'click', '[data-copiar-link]', async () => {
        toast(await copiarTexto(`${location.origin}/#/acao/${a.id}`) ? 'Link da ação copiado.' : 'Não foi possível copiar o link.');
      });
      // Relatório executivo da demanda em PDF: o gerador e o cabeçalho com os brasões só são carregados quando o botão é usado.
      on(dlg, 'click', '[data-relatorio-pdf]', async (el) => {
        el.disabled = true;
        try {
          await baixarRelatorioDaAcao(a);
        } catch (e) { toast(e.message || 'Não foi possível gerar o relatório.', 'erro'); } finally { el.disabled = false; }
      });
      // Atualiza só o topo (contador embutido no selo de status) e o bloco das tarefas: marcar, adicionar,
      // editar ou excluir uma tarefa não fecha e reabre a tela toda (o resto do diálogo — comentários,
      // impedimentos, rolagem — continua exatamente onde estava). A lista volta à ordem por data.
      const atualizarChecklist = () => {
        a.checklist.sort(porDataDaTarefa);
        dlg.querySelector('#acao-badges').innerHTML = badgesHTML(a);
        dlg.querySelector('#acao-checklist-bloco').innerHTML = checklistBlocoHTML(a, responsaveis);
        aoMudar?.(); // atualiza a lista de quem chamou (ex.: selo na tela de Minhas ações) em segundo plano
      };
      /** Lê texto, data e responsável de um formulário de tarefa (a linha em edição ou o de nova tarefa). */
      const camposDe = (caixa) => ({
        texto: caixa.querySelector('[data-texto-check]').value.trim(),
        data: caixa.querySelector('[data-data-check]').value || null,
        responsavel_id: Number(caixa.querySelector('[data-resp-check]').value) || null,
      });
      on(dlg, 'click', '[data-editar-check]', (el) => {
        if (a.encerrada) return;
        const id = Number(el.dataset.editarCheck);
        const item = a.checklist.find((x) => x.id === id);
        const linha = el.closest('[data-checklist-id]');
        linha.classList.add('tarefa-editando');
        linha.innerHTML = `<div class="tarefa-form">${tarefaCamposHTML(responsaveis, item)}
          <button type="button" class="btn btn-sec btn-mini" data-salvar-check="${id}">Salvar</button><button type="button" class="btn btn-fantasma btn-mini" data-cancelar-check>Cancelar</button></div>`;
        linha.querySelector('[data-texto-check]').focus();
      });
      on(dlg, 'click', '[data-cancelar-check]', atualizarChecklist);
      // Enter salva (ou adiciona, no formulário de nova tarefa) sem enviar o diálogo; Esc cancela a edição.
      on(dlg, 'keydown', '[data-texto-check], [data-data-check]', (el, ev) => {
        const nova = el.closest('[data-nova-tarefa]');
        if (ev.key === 'Enter') { ev.preventDefault(); (nova ? dlg.querySelector('[data-add-check]') : el.closest('.tarefa-form').querySelector('[data-salvar-check]')).click(); }
        if (ev.key === 'Escape' && !nova) { ev.preventDefault(); ev.stopPropagation(); atualizarChecklist(); }
      });
      on(dlg, 'click', '[data-salvar-check]', async (el) => {
        const id = Number(el.dataset.salvarCheck);
        el.disabled = true;
        try {
          const item = await patch(`/acoes/${a.id}/checklist/${id}`, camposDe(el.closest('.tarefa-form')));
          a.checklist[a.checklist.findIndex((x) => x.id === id)] = item;
          atualizarChecklist();
        } catch (e) { el.disabled = false; toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-add-check]', async (el) => {
        const campos = camposDe(el.closest('[data-nova-tarefa]'));
        if (!campos.texto) { dlg.querySelector('[data-nova-tarefa] [data-texto-check]').focus(); return; }
        try {
          const item = await post(`/acoes/${a.id}/checklist`, campos);
          a.checklist.push(item);
          a.checklist_total++;
          atualizarChecklist();
          dlg.querySelector('[data-nova-tarefa] [data-texto-check]')?.focus();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-colar-lista]', () => abrirColarLista(a, (novas) => {
        a.checklist.push(...novas);
        a.checklist_total += novas.length;
        a.checklist_feitos += novas.filter((t) => t.concluido).length;
        atualizarChecklist();
      }));
      on(dlg, 'change', '[data-marcar-check]', async (el) => {
        const id = Number(el.dataset.marcarCheck);
        try {
          const item = await patch(`/acoes/${a.id}/checklist/${id}`, { concluido: el.checked });
          const i = a.checklist.findIndex((x) => x.id === id);
          if (i >= 0) a.checklist[i] = item;
          a.checklist_feitos += el.checked ? 1 : -1;
          atualizarChecklist();
        } catch (e) { toast(e.message, 'erro'); el.checked = !el.checked; }
      });
      on(dlg, 'click', '[data-excluir-check]', async (el) => {
        const id = Number(el.dataset.excluirCheck);
        try {
          const tarefa = a.checklist.find((x) => x.id === id);
          const n = tarefa?.diario_total || 0;
          // Os registros do diário que apontam a tarefa saem junto com ela: avisa e pede a confirmação.
          if (n && !await confirmar({
            titulo: 'Excluir a tarefa e os registros do diário',
            texto: `A tarefa <b>${esc(tarefa.texto)}</b> tem <b>${n} registro${n === 1 ? '' : 's'} no diário de progresso</b>. Se você excluir a tarefa, ${n === 1 ? 'esse registro será excluído' : 'esses registros serão excluídos'} também, e isso não pode ser desfeito. O tempo já lançado continua no total da ação.`,
            rotulo: 'Excluir tarefa e registros', perigo: true,
          })) return;
          await del(`/acoes/${a.id}/checklist/${id}`);
          const i = a.checklist.findIndex((x) => x.id === id);
          if (i >= 0) { if (a.checklist[i].concluido) a.checklist_feitos--; a.checklist.splice(i, 1); }
          a.checklist_total--;
          if (n) {
            a.diario = (a.diario || []).filter((r) => r.tarefa_id !== id);
            a.diario_total = Math.max(0, (a.diario_total || 0) - n);
            atualizarDiario();
          }
          atualizarChecklist();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-excluir-registro]', async (el) => {
        const r = (a.diario || []).find((x) => x.id === Number(el.dataset.excluirRegistro));
        if (!r) return;
        if (!await confirmar({
          titulo: 'Excluir o registro do diário',
          texto: `Excluir o registro de <b>${esc(dataHora(r.criado_em))}</b>${r.autor_nome ? ` (${esc(r.autor_nome)})` : ''}? Isso não pode ser desfeito.${r.minutos ? ' O tempo lançado nele continua no total da ação.' : ''}`,
          rotulo: 'Excluir registro', perigo: true,
        })) return;
        try {
          await del(`/acoes/${a.id}/diario/${r.id}`);
          toast('Registro excluído.');
          await recarregar();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-excluir-comentario]', async (el) => {
        const c = a.comentarios.find((x) => x.id === Number(el.dataset.excluirComentario));
        if (!c) return;
        if (!await confirmar({
          titulo: 'Excluir o comentário',
          texto: `Excluir o comentário de <b>${esc(c.usuario_nome || '')}</b> de ${esc(dataHora(c.criado_em))}? Isso não pode ser desfeito.`,
          rotulo: 'Excluir comentário', perigo: true,
        })) return;
        try {
          await del(`/acoes/${a.id}/comentarios/${c.id}`);
          toast('Comentário excluído.');
          await recarregar();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-novo-imp]', () => abrirNovoImpedimento(a, recarregar));
      on(dlg, 'click', '[data-atribuir]', async () => {
        try {
          const executores = await get(`/acoes/${a.id}/executores`);
          abrirForm({
            titulo: 'Responsável pela execução',
            corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
              <div class="campo"><label for="at-resp">Quem executa</label><select id="at-resp" name="responsavel_id">
                <option value="">Ninguém (a seção responde)</option>${executores.map((u) => `<option value="${u.id}" ${u.id === a.responsavel_id ? 'selected' : ''}>${esc(u.nome)}${u.perfil === 'membro' ? ' (membro da equipe)' : ''}${u.secao_sigla ? ` · ${esc(u.secao_sigla)}` : ''}</option>`).join('')}</select></div>
              <p class="suave pequeno">Ao concluir, a ação de um membro da equipe aguarda a sua validação.</p>`,
            rotulo: 'Salvar responsável',
            aoEnviar: async (d) => {
              await patch(`/acoes/${a.id}`, { responsavel_id: d.responsavel_id ? Number(d.responsavel_id) : null });
              toast('Responsável atualizado.');
              await recarregar();
            },
          });
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-validar]', async () => {
        try { await validarAcao(a.id); dlg.close(); aoMudar?.(); } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-editar-acao]', () => abrirEditarAcao(a, recarregar));
      // A cópia é outra ação: depois de criada, a ficha dela abre no lugar desta.
      on(dlg, 'click', '[data-duplicar]', () => abrirDuplicar(a, (nova) => { dlg.close(); aoMudar?.(); abrirAcao(nova.id, aoMudar); }));
      on(dlg, 'click', '[data-salvar-modelo]', () => salvarComoModelo(a));
      on(dlg, 'click', '[data-mover-check]', (el) => {
        const tarefa = a.checklist.find((x) => x.id === Number(el.dataset.moverCheck));
        if (tarefa) abrirMoverTarefa(a, tarefa, recarregar).catch((e) => toast(e.message, 'erro'));
      });
      on(dlg, 'click', '[data-descrever]', () => abrirDescrever(a, recarregar));
      // Quem redireciona continua vendo a ação (o chefe só move dentro da própria árvore).
      on(dlg, 'click', '[data-redirecionar]', () => abrirRedirecionar(a, recarregar).catch((e) => toast(e.message, 'erro')));
      on(dlg, 'click', '[data-novo-ponto]', () => abrirNovoPontoAtencao(a, recarregar));
      on(dlg, 'click', '[data-pedir-prazo]', () => abrirPedirPrazo(a, recarregar));
      // Diário de progresso: registrar (geral ou numa tarefa), retificar, filtrar e, a partir da tarefa, ver só os registros dela.
      const atualizarDiario = () => {
        if (novaFicha) dlg.querySelector('#lt-bloco').innerHTML = linhaDoTempoListaHTML(a, diarioFiltro, podeImp);
        else dlg.querySelector('#diario-bloco').innerHTML = diarioBlocoHTML(a, diarioFiltro);
      };
      const registrarNovo = (opcoes) => abrirNovoRegistro(a, recarregar, opcoes).catch((e) => toast(e.message, 'erro'));
      on(dlg, 'click', '[data-novo-registro]', () => registrarNovo());
      on(dlg, 'click', '[data-registrar-tarefa]', (el) => registrarNovo({ tarefaId: Number(el.dataset.registrarTarefa) }));
      on(dlg, 'click', '[data-retificar]', (el) => registrarNovo({ retifica: a.diario.find((r) => r.id === Number(el.dataset.retificar)) }));
      // Linha do tempo (versão nova): filtros e o botão único "Registrar", que pergunta o tipo antes de abrir o formulário certo.
      on(dlg, 'click', '[data-lt-fonte]', (el) => { diarioFiltro.fonte = el.dataset.ltFonte; diarioFiltro.tarefa = ''; atualizarDiario(); });
      on(dlg, 'change', '#lt-tarefa', (el) => { diarioFiltro.tarefa = el.value; diarioFiltro.fonte = ''; atualizarDiario(); });
      on(dlg, 'click', '[data-registrar-escolher]', () => {
        const opcoes = opcoesDeRegistro(a, { leitura, podeImp });
        abrirForm({
          titulo: 'Registrar',
          corpo: `<p class="suave pequeno">O que você quer registrar nesta ação?</p><div class="lt-escolha">${opcoes.map((o) =>
            `<button type="button" class="btn btn-sec" data-escolha="${o.id}"><b>${esc(o.rotulo)}</b><span class="suave pequeno">${esc(o.dica)}</span></button>`).join('')}</div>`,
          semEnvio: true, cancelar: 'Fechar',
          aoAbrir: (d) => on(d, 'click', '[data-escolha]', (el) => {
            d.close();
            const tipo = el.dataset.escolha;
            if (tipo === 'registro') registrarNovo();
            else if (tipo === 'impedimento') abrirNovoImpedimento(a, recarregar);
            else if (tipo === 'ponto') abrirNovoPontoAtencao(a, recarregar);
            else { const c = dlg.querySelector('#novo-coment'); c?.scrollIntoView({ block: 'center' }); c?.focus(); }
          }),
        });
      });
      on(dlg, 'click', '[data-diario-tipo]', (el) => { diarioFiltro.tipo = el.dataset.diarioTipo; atualizarDiario(); });
      on(dlg, 'change', '#diario-tarefa', (el) => { diarioFiltro.tarefa = el.value; atualizarDiario(); });
      on(dlg, 'click', '[data-ver-diario]', (el) => {
        diarioFiltro.tipo = ''; diarioFiltro.fonte = ''; diarioFiltro.tarefa = el.dataset.verDiario; atualizarDiario();
        if (novaFicha) { dlg.querySelector('#linha-tempo').scrollIntoView({ block: 'start' }); return; }
        const secao = dlg.querySelector('#diario-bloco').closest('details');
        secao.open = true;
        secao.scrollIntoView({ block: 'start' });
      });
      on(dlg, 'click', '[data-alternar-ponto]', async (el) => {
        try {
          await patch(`/acoes/${a.id}/pontos-atencao/${el.dataset.alternarPonto}`, { ativo: el.dataset.ativo === '1' });
          await recarregar();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-resolver-imp]', (el) => {
        const imp = a.impedimentos.find((i) => i.id === Number(el.dataset.resolverImp));
        if (imp) abrirResolverImpedimento(a, imp, recarregar);
      });
      on(dlg, 'change', '[data-mudar-prio]', async (el) => {
        try {
          await patch(`/acoes/${a.id}`, { prioridade: el.value });
          toast(`Prioridade atualizada para ${PRIO[el.value]}.`);
          aoMudar?.();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'change', '[data-mudar-esforco]', async (el) => {
        try {
          await patch(`/acoes/${a.id}`, { esforco: el.value || null });
          toast(el.value ? `Esforço estimado: ${ROTULO_ESFORCO[el.value]}.` : 'Estimativa de esforço removida.');
          aoMudar?.();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-arquivar]', async () => {
        try {
          await post(`/acoes/${a.id}/arquivar`);
          toast('Ação arquivada.');
          dlg.close();
          aoMudar?.();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-desarquivar]', async () => {
        try {
          await post(`/acoes/${a.id}/desarquivar`);
          toast('Ação desarquivada.');
          dlg.close();
          aoMudar?.();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-excluir]', async () => {
        if (!confirm(`Deseja realmente excluir a ação "${a.titulo}"? Os comentários, tempos e pedidos de prazo dessa ação também serão excluídos. Esta operação não pode ser desfeita.`)) return;
        try {
          await del(`/acoes/${a.id}`);
          toast('Ação excluída com sucesso.');
          dlg.close();
          aoMudar?.();
        } catch (e) { toast(e.message, 'erro'); }
      });
      on(dlg, 'click', '[data-encerrar]', async () => {
        await post(`/acoes/${a.id}/encerrar`).then(() => { toast('Ação encerrada.'); dlg.close(); aoMudar?.(); }).catch((e) => toast(e.message, 'erro'));
      });
      on(dlg, 'click', '[data-devolver]', () => devolverAcao(a, async () => { dlg.close(); aoMudar?.(); }));
    },
  });
  // A ficha passa a ter endereço (?acao=ID) enquanto estiver aberta; ao fechar, o endereço volta ao que era.
  const minhaFicha = ++fichaAtual;
  acaoAberta = a.id;
  history.replaceState(null, '', urlComAcao(a.id));
  dlgFicha.addEventListener('close', () => {
    if (minhaFicha !== fichaAtual || acaoAberta !== a.id || reabrindo) return;
    acaoAberta = null;
    tirarAcaoDaUrl();
  });
}
