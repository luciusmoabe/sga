// Telas do Diretor e do Apoio: painel, Centro, direcionar ação, ações, prazos e pauta impressa.
import { esteTipo, nomePlural, oTipo, oTopo, todasAs, usaTipo } from './vocab.js';
import { del, get, post } from './api.js';
import { ehAdmin, ehDiretor, est, hoje } from './estado.js';
import {
  $, abrirForm, addDias, br, confirmar, dataHora, diaSemana, esc, estrela, fmtMin, on, pilulaStatus, plural, porNecessidade, PRIO, sem, STATUS, toast, vazio,
} from './ui.js';
import { abrirAcao, confirmarPrazoNasSecoes } from './acao-comum.js';
import { itensDoRelato, resumoInternas } from './relato-vista.js';
import { agruparPorDiretriz, partesDoResumo } from './agrupar-acoes.js';
import { DIAS_SEM_MOVIMENTO, DIRETORIA_ADJUNTA, ehUnidadeDeAcompanhamento } from './regras.js';
import { parseData } from './datas.js';
import { pontosParaDecidir } from './decisao-painel.js';
import { novaInterfaceLigada, temNovaInterface } from './nova-interface.js';

const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const nomeDiaReuniao = (data) => NOMES_DIA[data ? parseData(data).getUTCDay() : (est.boot?.reuniao_dia ?? 2)]; // a reunião pode ter sido adiada para outro dia
const horaReuniao = () => est.boot?.reuniao_hora || '10:00';

/** Relato de uma atualização semanal (feito, próximo, impedimentos, apoio).
 *  `permitirExcluir`: só o Administrador vê o botão — exclusão de versão da atualização é exceção
 *  deliberada à regra de que o histórico é mantido (server/rotas-semana.js explica o porquê). */
export function relatoHTML(at, { permitirExcluir = false } = {}) {
  if (!at) return '<p class="suave">Nenhuma atualização enviada para esta semana.</p>';
  const r = itensDoRelato(at);
  const lista = (arr, vazioTxt = 'Nada informado.') => (arr.length
    ? `<ul>${arr.map((x) => `<li>${esc(x.texto)}${x.detalhe ? ` <span class="suave pequeno">${esc(x.detalhe)}</span>` : ''}${x.critico && r.formato === 2 ? ' <span class="sem sem-vermelho">Crítico</span>' : ''}</li>`).join('')}</ul>`
    : `<p class="suave pequeno">${vazioTxt}</p>`);
  const critico = r.impedimentos.some((i) => i.critico);
  return `<div class="dois">
    <div><h3>Feito</h3>${lista(r.feitos)}</div>
    <div><h3>Próximo</h3>${lista(r.proximo)}</div>
    ${r.formato === 2 ? `<div><h3>Atrasadas</h3>${lista(r.atrasadas, 'Nenhuma ação atrasada.')}</div>` : ''}
    <div><h3>Impedimentos ${critico && r.formato === 1 ? '<span class="sem sem-vermelho">Crítico</span>' : ''}</h3>${lista(r.impedimentos, 'Nenhum impedimento.')}</div>
    <div><h3>Apoio necessário</h3>${r.apoios.length ? `<ul>${r.apoios.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p class="suave pequeno">Nada informado.</p>'}</div>
    ${r.observacoes ? `<div><h3>Observações</h3><p>${esc(r.observacoes)}</p></div>` : ''}
  </div>${resumoInternas(r.internas) ? `<p class="suave pequeno">${esc(resumoInternas(r.internas))}</p>` : ''}
  <p class="suave pequeno">Enviada em ${dataHora(at.enviada_em)}${at.usuario_nome ? ` por ${esc(at.usuario_nome)}` : ''} · versão ${at.versao}
    ${permitirExcluir ? `<button type="button" class="btn btn-perigo btn-mini" data-excluir-relato="${at.id}" style="margin-left:10px">Excluir esta versão</button>` : ''}</p>`;
}

function navSemana(rota, semana) {
  const passo = est.boot.reuniao_intervalo === 14 ? 14 : 7;
  return `<a class="btn btn-sec" href="#/${rota}?semana=${addDias(semana, -passo)}" aria-label="Semana anterior">←</a>
    <a class="btn btn-sec" href="#/${rota}?semana=${est.boot.semana}">Semana atual</a>
    <a class="btn btn-sec" href="#/${rota}?semana=${addDias(semana, passo)}" aria-label="Próxima semana">→</a>`;
}

/** A razão mais importante da cor da unidade, em uma linha. A ordem é a da gravidade: impedimento crítico, atraso, atualização pendente, prazo chegando. */
function motivoPrincipal(i) {
  if (i.impedimentos_criticos) return { chave: 'critico', classe: 'ruim', texto: plural(i.impedimentos_criticos, 'impedimento crítico aberto', 'impedimentos críticos abertos') };
  if (i.critico) return { chave: 'critico', classe: 'ruim', texto: 'Impedimento crítico informado' };
  if (i.atrasadas) return { chave: 'atrasada', classe: 'ruim', texto: `${plural(i.atrasadas, 'ação atrasada', 'ações atrasadas')}${i.pior_atraso_dias ? ` · a pior há ${plural(i.pior_atraso_dias, 'dia', 'dias')}` : ''}` };
  if (i.atualizacao_pendente) return { chave: 'pendente', classe: 'atencao', texto: 'Atualização pendente' };
  if (i.vencendo) return { chave: 'vencendo', classe: 'atencao', texto: `${plural(i.vencendo, 'ação vence', 'ações vencem')} em até 2 dias` };
  if (!i.enviada) return { chave: 'aguardando', classe: 'suave', texto: 'Atualização ainda não enviada' };
  return { chave: 'ok', classe: 'ok', texto: 'Sem pendências' };
}

// ---------- Painel da semana ----------
export async function painel(raiz, { q }) {
  const semana = q.get('semana') || est.boot.semana;
  const d = await get(`/painel?semana=${semana}`);
  const itens = [...d.itens].sort(porNecessidade);
  const r = d.resumo;
  const pct = (n) => (itens.length ? (n / itens.length) * 100 : 0);
  // Versão nova: o Modo Reunião a um clique e, no topo, o que pede a decisão do Diretor antes da reunião.
  const nova = novaInterfaceLigada() && temNovaInterface(est.user.perfil);
  const pontos = nova ? pontosParaDecidir(itens, semana) : [];
  const decisaoHTML = nova ? `<section class="cartao decisao-painel${pontos.length ? ' pede' : ''}" aria-labelledby="decisao-t">
      <h2 id="decisao-t">${pontos.length ? `Reunião de ${nomeDiaReuniao(semana)}: ${plural(pontos.length, 'ponto pede', 'pontos pedem')} a sua decisão` : `Reunião de ${nomeDiaReuniao(semana)}: nada pede a sua decisão agora`}</h2>
      ${pontos.length ? `<ul>${pontos.map((p) => `<li><span>${p.chave === 'critico' ? `<b>${esc(p.secao)}</b>: ${plural(p.n, 'impedimento crítico aberto', 'impedimentos críticos abertos')}` : `${plural(p.n, 'pedido', 'pedidos')} de novo prazo aguardando resposta`}</span>
        <a class="btn btn-sec btn-mini" href="${p.href}">${p.rotulo}</a></li>`).join('')}</ul>` : '<p class="suave pequeno">Sem impedimento crítico aberto e sem pedido de prazo pendente.</p>'}</section><div class="espaco"></div>` : '';
  raiz.innerHTML = `
    <div class="cabeca">
      <div><h1>Painel da semana</h1><div class="sub">Reunião de ${nomeDiaReuniao(semana)}, ${br(semana)} · ${plural(itens.length, 'seção', 'seções')} acompanhadas</div></div>
      <div class="acoes-topo">${navSemana('painel', semana)}${nova ? '<a class="btn btn-primario" href="#/reuniao">Iniciar reunião</a>' : ''}<a class="btn btn-sec" href="#/pauta?semana=${semana}">Pauta impressa</a></div>
    </div>
    ${decisaoHTML}
    <div class="cartao">
      <div class="regua" role="img" aria-label="Distribuição do semáforo: ${r.vermelho} críticas, ${r.amarelo} em atenção, ${r.verde} em dia">
        <i class="r-vermelho" style="width:${pct(r.vermelho)}%"></i><i class="r-amarelo" style="width:${pct(r.amarelo)}%"></i><i class="r-verde" style="width:${pct(r.verde)}%"></i></div>
      <div class="legenda">
        <span>${sem('vermelho')} <b class="num">${r.vermelho}</b></span><span>${sem('amarelo')} <b class="num">${r.amarelo}</b></span><span>${sem('verde')} <b class="num">${r.verde}</b></span>
        <span class="suave">·</span><span><b class="num">${r.pendentes}</b> sem atualização</span>
        <span><b class="num">${r.pedidos}</b> ${r.pedidos === 1 ? 'pedido' : 'pedidos'} de novo prazo</span>
      </div>
    </div>
    <div class="espaco"></div>
    <div class="grade">${itens.map((i) => {
      const motivo = motivoPrincipal(i);
      // Só o que não está no motivo nem nos números aparece em letra pequena.
      const detalhes = [
        i.enviada ? `<span>Atualização enviada em ${dataHora(i.enviada_em)}</span>` : i.atualizacao_pendente && motivo.chave !== 'pendente' ? '<span class="atencao">Atualização pendente</span>' : '',
        motivo.chave !== 'critico' && (i.impedimentos_criticos || i.critico)
          ? `<span class="ruim">${i.impedimentos_criticos ? plural(i.impedimentos_criticos, 'impedimento crítico aberto', 'impedimentos críticos abertos') : 'Impedimento crítico informado'}</span>` : '',
        i.atrasadas_internas ? `<span class="suave">Resumo: ${i.atrasadas_internas} atrasada(s) em subseções (detalhe é da seção)</span>` : '',
        `<span class="suave num">Tempo registrado na semana: ${fmtMin(i.tempo_semana)}</span>`,
      ].join('');
      // Quatro números sempre no mesmo lugar: o olho compara as unidades sem ler. Zero fica apagado; acima de zero ganha a cor e o texto do rótulo.
      const numero = (rotulo, n, classe) => `<div class="${n ? classe : 'zero'}"><dd class="num">${n}</dd><dt>${rotulo}</dt></div>`;
      return `<article class="cartao centro cor-${i.cor}">
        <div class="linha entre"><h3>${esc(i.secao.nome)}</h3>${sem(i.cor)}</div>
        <div class="meta">${esc(i.secao.sigla || '')} · ${i.secao.tipo === DIRETORIA_ADJUNTA ? 'Diretoria Adjunta' : esc(i.secao.chefe_nome || 'sem chefe atribuído')}${i.secao.na_reuniao ? '' : ' · fora da reunião'}${i.subsecoes ? ` · ${plural(i.subsecoes, 'subseção', 'subseções')}` : ''}</div>
        <p class="motivo ${motivo.classe}">${motivo.texto}</p>
        <dl class="numeros" aria-label="Números da unidade">${numero('Atrasadas', i.atrasadas, 'ruim')}${numero('Vencem em 2 dias', i.vencendo, 'atencao')}${numero(i.pedidos_pendentes === 1 ? 'Pedido de prazo' : 'Pedidos de prazo', i.pedidos_pendentes, 'atencao')}${numero(`Paradas ${DIAS_SEM_MOVIMENTO}+ dias`, i.paradas, 'atencao')}</dl>
        <div class="fatos">${detalhes}</div>
        <div><a class="btn btn-sec btn-mini ver-detalhe" href="#/centro/${i.secao.id}?semana=${semana}">Ver atualização e ações</a></div>
      </article>`;
    }).join('')}</div>`;
}

// ---------- Detalhe do Centro ----------
export async function centro(raiz, { id, q, refresh }) {
  const semana = q.get('semana') || est.boot.semana;
  const d = await get(`/secoes/${id}/detalhe?semana=${semana}`);
  const it = d.item;
  const atual = d.historico.find((h) => h.semana === semana) || null;
  const anteriores = d.historico.filter((h) => h.semana !== semana);
  raiz.innerHTML = `
    <div class="cabeca">
      <div><a href="#/painel?semana=${semana}" class="pequeno">← Painel da semana</a>
        <h1>${esc(it.secao.nome)}</h1>
        <div class="sub">${esc(it.secao.sigla || '')} · ${esc(it.secao.chefe_nome || 'sem chefe atribuído')} · reunião de ${nomeDiaReuniao(semana)}, ${br(semana)}</div></div>
      <div class="acoes-topo">${sem(it.cor)}</div>
    </div>
    <div class="cartao"><h2>Relato da semana</h2>${relatoHTML(atual, { permitirExcluir: ehAdmin() })}</div>
    <div class="cartao"><div class="linha entre"><h2>Ações abertas e recentes</h2>
      <span class="suave num">Tempo total registrado: <b>${fmtMin(d.tempo_total)}</b></span></div>
      ${d.acoes.length ? `<div class="tabela-rolagem"><table class="tabela-lista"><thead><tr><th>Ação</th><th>Prazo</th><th>Situação</th><th>Tempo</th></tr></thead><tbody>
      ${d.acoes.map((a) => `<tr class="clicavel" data-acao="${a.id}" tabindex="0"><td>${estrela(a)}<b>${esc(a.titulo)}</b><br><span class="suave pequeno">${esc(a.secao_sigla)} · prioridade ${PRIO[a.prioridade].toLowerCase()}</span></td>
        <td class="num" data-rotulo="Prazo">${br(a.prazo)}</td><td data-rotulo="Situação">${pilulaStatus(a)}</td><td class="num" data-rotulo="Tempo">${fmtMin(a.tempo_total)}</td></tr>`).join('')}</tbody></table></div>`
        : vazio('Nenhuma ação em aberto', `As ações direcionadas a ${esteTipo('centro')} aparecerão aqui.`)}
      <p class="suave pequeno" style="margin-top:10px">${d.acoes_internas_visiveis ? 'Como Administrador, você vê também as ações internas das subseções.' : `Ações internas das subseções não aparecem aqui: ${oTopo()} vê só o resumo, salvo se o chefe compartilhar.`}</p></div>
    <div class="cartao"><h2>Semanas anteriores</h2>${anteriores.length ? anteriores.map((h) => `<details style="margin-bottom:8px"><summary><b>Reunião de ${br(h.semana)}</b>
      <span class="suave pequeno"> · enviada em ${dataHora(h.enviada_em)}</span></summary><div style="padding-top:10px">${relatoHTML(h, { permitirExcluir: ehAdmin() })}</div></details>`).join('')
      : '<p class="suave">Ainda não há histórico.</p>'}</div>`;
  const abrir = (el) => abrirAcao(el.dataset.acao, refresh).catch((e) => toast(e.message, 'erro'));
  on(raiz, 'click', 'tr[data-acao]', abrir);
  on(raiz, 'click', '[data-excluir-relato]', async (el) => {
    const ok = await confirmar({
      titulo: 'Excluir esta versão da atualização',
      texto: 'Isso apaga permanentemente esta versão da atualização semanal. Se houver uma versão anterior, ela passa a valer; senão, a seção volta a aparecer como pendente. Ações, tempo e impedimentos da seção não são afetados.',
      rotulo: 'Excluir versão', perigo: true,
    });
    if (!ok) return;
    try {
      await del(`/atualizacoes/${el.dataset.excluirRelato}`);
      toast('Versão da atualização excluída.');
      refresh();
    } catch (e) { toast(e.message, 'erro'); }
  });
  on(raiz, 'keydown', 'tr[data-acao]', (el, ev) => { if (ev.key === 'Enter') abrir(el); });
}

// ---------- Direcionar ação ----------
/** Ciência de cada seção: se alguém da seção já abriu a ação direcionada (só as registradas desde que existe a marcação). */
const cienciaSecoes = (x) => {
  const comRegistro = (x.secoes || []).filter((c) => c.recebida_em);
  if (!comRegistro.length) return '';
  return `<div class="ciencia-lista">${comRegistro.map((c) => (c.vista_em
    ? `<span class="ciencia vista" title="Aberta por ${esc(c.vista_por || '')} em ${dataHora(c.vista_em)}">✓ ${esc(c.sigla || c.nome)} viu em ${dataHora(c.vista_em)}</span>`
    : `<span class="ciencia" title="Ninguém da seção abriu a ação ainda">○ ${esc(c.sigla || c.nome)} ainda não viu</span>`)).join('')}</div>`;
};
export async function direcionar(raiz, { refresh }) {
  const [secoes, dirs] = await Promise.all([get('/secoes'), get('/diretrizes')]);
  // O chefe direciona às subseções da própria árvore ("todas" = as que ficam diretamente abaixo da seção dele); a gestão, às
  // unidades de acompanhamento. O Diretor Adjunto não direciona ações para a própria seção: as dela ele cria em "Minhas ações".
  const ehChefe = est.user.perfil === 'chefe';
  const centros = ehChefe
    ? secoes.filter((s) => s.tipo === 'subsecao' && s.ativa && s.id !== est.user.secao_id)
    : secoes.filter((s) => ehUnidadeDeAcompanhamento(s.tipo) && s.ativa && !(ehAdmin() && s.id === est.user.secao_id));
  const diretas = ehChefe ? centros.filter((s) => s.pai_id === est.user.secao_id) : [];
  const todosRotulo = ehChefe ? todasAs('subsecao') : todasAs('centro');
  const subsecoes = nomePlural('subsecao').toLowerCase();
  raiz.innerHTML = `
    <div class="cabeca"><div><h1>Direcionar ação</h1><div class="sub">${ehChefe
    ? `Para ${todasAs('subsecao', true).toLowerCase()} diretamente abaixo da sua seção, quando o assunto é comum, ou para ${subsecoes} específicas. Todo pedido tem prazo e, depois de concluído, volta a você para aceite.`
    : `Para ${todasAs('centro', true)}, quando o assunto é comum, ou para seções específicas. Todo pedido tem prazo.`}</div></div></div>
    <div class="dois" style="align-items:start">
      <form class="cartao" id="form-dir" novalidate>
        <div class="erro-form oculto" role="alert"></div>
        <div class="campo"><label for="d-titulo">O que precisa ser feito</label><input id="d-titulo" name="titulo" maxlength="160" placeholder="Ex.: Enviar o relatório de execução do trimestre" required></div>
        <div class="campo"><label for="d-detalhe">Detalhes (opcional)</label><textarea id="d-detalhe" name="detalhe" placeholder="Formato esperado, referências, quem acionar…"></textarea></div>
        <div class="campo"><label>Para quem</label>
          <div class="escolha"><label><input type="radio" name="destino" value="todos" checked> ${todosRotulo}</label>
          <label><input type="radio" name="destino" value="especificos"> Escolher ${ehChefe ? subsecoes : 'seções'}</label></div></div>
        <div class="campo oculto" id="alvos"><div class="escolha">${centros.map((c) => `<label><input type="checkbox" name="secao" value="${c.id}"> ${esc(c.sigla || c.nome)}</label>`).join('')}</div>
          <div class="dica">Cada seção escolhida recebe a sua própria ação, com acompanhamento individual. ${ehChefe ? `"${todosRotulo}" são as que ficam diretamente abaixo da sua seção; as dos níveis seguintes recebem pelo chefe de cada uma.` : usaTipo('diretoria_adjunta') ? `"${todasAs('centro')}" não inclui ${oTipo('diretoria_adjunta')}.` : ''}</div></div>
        <div class="dois">
          <div class="campo"><label for="d-prazo">Prazo</label><input id="d-prazo" type="date" name="prazo" min="${hoje()}" value="${addDias(hoje(), 7)}" required></div>
          <div class="campo"><label for="d-prio">Prioridade</label><select id="d-prio" name="prioridade"><option value="alta">Alta</option><option value="media" selected>Média</option><option value="baixa">Baixa</option></select></div>
        </div>
        <div class="campo"><label for="d-esf">Esforço estimado (opcional)</label><select id="d-esf" name="esforco"><option value="">Não estimado</option><option value="pequena">Pequeno</option><option value="media">Médio</option><option value="grande">Grande</option></select><div class="dica">Pesa a entrega nos indicadores de produtividade. Sem estimativa, vale médio.</div></div>
        <button class="btn btn-primario" type="submit">Direcionar ação</button>
      </form>
      <div class="cartao"><h2>Últimas ações direcionadas</h2>
        ${dirs.length ? dirs.slice(0, 8).map((x) => `<div style="margin-bottom:14px"><div class="linha entre" style="flex-wrap:nowrap;align-items:flex-start;gap:12px"><b>${esc(x.titulo)}</b><span class="pilula prio-${x.prioridade}" style="flex-shrink:0">${PRIO[x.prioridade]}</span></div>
          <div class="suave pequeno">${x.destino === 'todos' ? todosRotulo : x.secoes?.length ? `Para ${esc(x.secoes.map((c) => c.sigla || c.nome).join(', '))}` : 'Nenhuma seção (ações excluídas)'} · prazo ${br(x.prazo)} · criada por ${esc(x.criado_por_nome || '')}</div>
          ${cienciaSecoes(x)}
          <div class="linha"><div class="progresso" style="flex:1"><i style="width:${x.total ? (x.concluidas / x.total) * 100 : 0}%"></i></div><span class="pequeno num">${x.concluidas}/${x.total} concluídas</span></div>
          <button type="button" class="btn btn-fantasma btn-mini" data-acrescentar="${x.id}">Acrescentar seções</button></div>`).join('')
          : vazio('Nenhuma ação direcionada ainda', 'Use o formulário ao lado para criar a primeira.')}
      </div>
    </div>`;
  // Acrescentar seções a um direcionamento já feito: as novas recebem a mesma ação, com o prazo escolhido aqui.
  on(raiz, 'click', '[data-acrescentar]', (el) => {
    const x = dirs.find((d) => d.id === Number(el.dataset.acrescentar));
    const jaTem = new Set((x.secoes || []).map((c) => c.id));
    const livres = centros.filter((c) => !jaTem.has(c.id));
    if (!livres.length) { toast('Todas as seções disponíveis já receberam esta ação.', 'erro'); return; }
    const vencido = x.prazo < hoje();
    abrirForm({
      titulo: 'Acrescentar seções',
      corpo: `<p class="suave pequeno">Ação: <b>${esc(x.titulo)}</b>${x.secoes?.length ? ` · hoje com ${esc(x.secoes.map((c) => c.sigla || c.nome).join(', '))}` : ''}</p>
        <div class="campo"><label>Seções a acrescentar</label><div class="escolha">${livres.map((c) => `<label><input type="checkbox" name="secao" value="${c.id}"> ${esc(c.sigla || c.nome)}</label>`).join('')}</div>
          <div class="dica">Cada seção acrescentada recebe a mesma ação (título, detalhamento e prioridade). As que já a receberam não mudam.</div></div>
        <div class="campo"><label for="ac-prazo">Prazo para as seções acrescentadas</label><input id="ac-prazo" type="date" name="prazo" min="${hoje()}" value="${vencido ? addDias(hoje(), 7) : x.prazo}" required>
          ${vencido ? `<div class="dica">O prazo original (${br(x.prazo)}) já passou: escolha um novo.</div>` : ''}</div>`,
      rotulo: 'Acrescentar seções',
      aoEnviar: async (d, f) => {
        const secoes = [...f.querySelectorAll('input[name=secao]:checked')].map((c) => Number(c.value));
        if (!secoes.length) throw new Error('Escolha ao menos uma seção para acrescentar.');
        if (!(await confirmarPrazoNasSecoes({ todos: false, secoes, prazo: d.prazo }))) {
          throw new Error('Não confirmado. Revise o prazo ou as seções e tente de novo.');
        }
        const r = await post(`/diretrizes/${x.id}/secoes`, { secoes, prazo: d.prazo });
        toast(`Ação acrescentada a ${plural(r.acoes_criadas, 'seção', 'seções')}.`);
        refresh();
      },
    });
  });
  const form = $('#form-dir', raiz);
  on(form, 'change', 'input[name=destino]', () => $('#alvos', raiz).classList.toggle('oculto', form.destino.value !== 'especificos'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = $('.erro-form', form);
    erro.classList.add('oculto');
    const corpo = {
      titulo: form.titulo.value, detalhe: form.detalhe.value, destino: form.destino.value, prazo: form.prazo.value, prioridade: form.prioridade.value,
      ...(form.esforco.value ? { esforco: form.esforco.value } : {}),
      secoes: [...form.querySelectorAll('input[name=secao]:checked')].map((c) => Number(c.value)),
    };
    try {
      // Antes de criar, mostra o que as seções alvo já têm planejado para o mesmo prazo.
      const todasAsSecoes = corpo.destino === 'todos';
      // Para o chefe, "todas" são as subseções diretas dele (não os Centros): o aviso de prazo olha só para elas.
      if (!(await confirmarPrazoNasSecoes(ehChefe && todasAsSecoes
        ? { todos: false, secoes: diretas.map((s) => s.id), prazo: corpo.prazo }
        : { todos: todasAsSecoes, secoes: corpo.secoes, prazo: corpo.prazo }))) return;
      const r = await post('/diretrizes', corpo);
      toast(`Ação direcionada a ${plural(r.acoes_criadas, 'seção', 'seções')}.`);
      refresh();
    } catch (ex) {
      erro.textContent = ex.message;
      erro.classList.remove('oculto');
    }
  });
}

// ---------- Ações ----------
export async function acoes(raiz, _p) {
  const secoes = (await get('/secoes')).filter((s) => ehUnidadeDeAcompanhamento(s.tipo) && s.ativa);
  raiz.innerHTML = `
    <div class="cabeca"><div><h1>Ações</h1><div class="sub">Todas as ações direcionadas às seções. Abra uma ação para ver o detalhe.</div></div><button class="btn btn-sec" id="btn-rel-estrategicas">★ Relatório das estratégicas</button></div>
    <div class="cartao"><div class="linha filtros-acoes" style="margin-bottom:12px">
      <div class="filtro-busca" style="flex:1;min-width:200px"><label for="f-q">Buscar</label><input id="f-q" type="search" placeholder="Título ou detalhe"></div>
      <label class="agrupar-opcao"><input type="checkbox" id="f-agrupar" checked> Agrupar por diretriz</label>
      <button type="button" class="btn btn-sec filtros-alternar" aria-expanded="false" aria-controls="filtros-extra">Filtros</button>
      <div class="filtros-extra linha" id="filtros-extra" style="margin:0">
      <div style="min-width:170px"><label for="f-secao">Seção</label><select id="f-secao"><option value="">Todas</option>${secoes.map((s) => `<option value="${s.id}">${esc(s.sigla || s.nome)}</option>`).join('')}</select></div>
      <div style="min-width:170px"><label for="f-sit">Situação</label><select id="f-sit"><option value="abertas">Abertas</option><option value="atrasadas">Atrasadas</option><option value="concluidas">Concluídas</option><option value="encerradas">Encerradas</option></select></div>
      <div style="min-width:170px"><label for="f-estr">Destaque</label><select id="f-estr"><option value="">Todas as ações</option><option value="1">★ Só estratégicas</option></select></div>
      <div style="min-width:170px"><label for="f-origem">Origem</label><select id="f-origem"><option value="">Qualquer</option><option value="externa">Demanda externa</option></select></div>
      <div style="min-width:170px"><label for="f-status">Status</label><select id="f-status"><option value="">Qualquer</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      </div></div>
      <div class="tabela-rolagem" id="lista-acoes"></div></div>`;
  // No celular os filtros ficam recolhidos atrás do botão "Filtros"; no computador ficam sempre à vista.
  on(raiz, 'click', '.filtros-alternar', (el) => {
    const aberto = $('.filtros-acoes', raiz).classList.toggle('filtros-abertos');
    el.setAttribute('aria-expanded', String(aberto));
  });
  on(raiz, 'click', '#btn-rel-estrategicas', (el) => {
    el.disabled = true;
    import('./relatorio-estrategicas-ui.js').then((m) => m.abrirRelatorioEstrategicas()).catch((e) => toast(e.message || 'Não foi possível abrir o relatório.', 'erro')).finally(() => { el.disabled = false; });
  });
  const gruposAbertos = new Set(); // grupos expandidos (só em memória; sobrevive ao recarregar a lista)
  const carregar = async () => {
    const p = new URLSearchParams();
    for (const [k, id] of [['secao', 'f-secao'], ['situacao', 'f-sit'], ['status', 'f-status'], ['origem', 'f-origem'], ['estrategica', 'f-estr'], ['q', 'f-q']]) if ($(`#${id}`, raiz).value) p.set(k, $(`#${id}`, raiz).value);
    const lista = await get(`/acoes?${p}`);
    // Dentro de um grupo o título já está no cabeçalho: a linha mostra a seção (e a prioridade), não o título repetido.
    const linha = (a, filha = false) => `<tr class="clicavel${filha ? ' filha' : ''}" data-acao="${a.id}" tabindex="0"><td>${estrela(a)}<b>${esc(filha ? (a.secao_nome || a.secao_sigla) : a.titulo)}</b> ${a.demandada_diretor && !filha ? '<span class="pilula diretor">Diretriz</span> ' : ''}<span class="pilula prio-${a.prioridade}">${PRIO[a.prioridade]}</span></td>
        <td data-rotulo="Seção">${esc(a.secao_sigla)}</td><td class="num" data-rotulo="Prazo">${br(a.prazo)}</td><td data-rotulo="Situação">${pilulaStatus(a)}${a.pedido_pendente ? ' <span class="pilula">Pediu novo prazo</span>' : ''}</td>
        <td class="num" data-rotulo="Tempo">${fmtMin(a.tempo_total)}</td></tr>`;
    // Resumo do grupo: contagens por situação, cada uma com texto (a cor nunca é a única pista).
    const CLASSE_RESUMO = { atrasadas: 'atraso', bloqueadas: 'st-bloqueada', emAndamento: 'st-em_andamento', aFazer: 'st-a_fazer', concluidas: 'st-concluida' };
    const prazoDoGrupo = (r) => (r.prazoMin === r.prazoMax ? `prazo ${br(r.prazoMin)}` : `prazos de ${br(r.prazoMin)} a ${br(r.prazoMax)}`);
    const grupo = (g) => {
      const aberto = gruposAbertos.has(g.diretrizId);
      return `<tbody class="grupo" data-grupo="${g.diretrizId}">
        <tr class="grupo-cab"><td colspan="5"><button type="button" class="grupo-alternar" data-alternar-grupo="${g.diretrizId}" aria-expanded="${aberto}">
          <span class="seta" aria-hidden="true">▸</span><b>${esc(g.titulo)}</b> <span class="pilula diretor">Diretriz</span>
          <span class="suave pequeno">${plural(g.resumo.total, 'seção', 'seções')} · ${prazoDoGrupo(g.resumo)}</span>
          <span class="grupo-resumo">${partesDoResumo(g.resumo).map((x) => `<span class="pilula ${CLASSE_RESUMO[x.chave]}">${x.texto}</span>`).join(' ')}</span>
          <span class="sr-only">${aberto ? 'Recolher' : 'Expandir'} as ações desta diretriz</span></button></td></tr>
        ${g.acoes.map((a) => linha(a, true).replace('<tr class="clicavel filha"', `<tr class="clicavel filha${aberto ? '' : ' oculto'}"`)).join('')}
      </tbody>`;
    };
    const itens = $('#f-agrupar', raiz).checked ? agruparPorDiretriz(lista) : lista.map((acao) => ({ tipo: 'acao', acao }));
    $('#lista-acoes', raiz).innerHTML = lista.length ? `<table class="tabela-lista"><thead><tr><th>Ação</th><th>Seção</th><th>Prazo</th><th>Situação</th><th>Tempo</th></tr></thead>
      ${itens.map((x) => (x.tipo === 'grupo' ? grupo(x) : `<tbody>${linha(x.acao)}</tbody>`)).join('')}</table>` : vazio('Nenhuma ação encontrada', 'Ajuste os filtros ou direcione uma nova ação.');
  };
  for (const id of ['f-secao', 'f-sit', 'f-status', 'f-origem', 'f-estr', 'f-agrupar']) $(`#${id}`, raiz).addEventListener('change', carregar);
  on(raiz, 'click', '[data-alternar-grupo]', (el) => {
    const id = Number(el.dataset.alternarGrupo);
    const abrir = !gruposAbertos.has(id);
    if (abrir) gruposAbertos.add(id); else gruposAbertos.delete(id);
    el.setAttribute('aria-expanded', String(abrir));
    for (const tr of el.closest('tbody').querySelectorAll('tr.filha')) tr.classList.toggle('oculto', !abrir);
    $('.sr-only', el).textContent = `${abrir ? 'Recolher' : 'Expandir'} as ações desta diretriz`;
  });
  let t;
  $('#f-q', raiz).addEventListener('input', () => { clearTimeout(t); t = setTimeout(carregar, 250); });
  const abrir = (el) => abrirAcao(el.dataset.acao, () => { carregar(); }).catch((e) => toast(e.message, 'erro'));
  on(raiz, 'click', 'tr[data-acao]', abrir);
  on(raiz, 'keydown', 'tr[data-acao]', (el, ev) => { if (ev.key === 'Enter') abrir(el); });
  await carregar();
}

// ---------- Pedidos de novo prazo ----------
export async function prazos(raiz, { refresh }) {
  const lista = await get('/pedidos-prazo');
  const diretor = ehDiretor();
  raiz.innerHTML = `
    <div class="cabeca"><div><h1>Pedidos de novo prazo</h1><div class="sub">${lista.length ? plural(lista.length, 'pedido aguarda', 'pedidos aguardam') + ' decisão' : 'Nenhum pedido pendente'}</div></div></div>
    ${diretor ? '' : `<div class="info">Somente ${oTopo()} decide pedidos de prazo. Durante a reunião, o Apoio pode registrar a decisão no Modo Reunião.</div>`}
    ${lista.length ? lista.map((p) => `<div class="cartao"><div class="linha entre"><h3>${estrela({ estrategica: p.estrategica })}${esc(p.acao_titulo)}</h3><span class="pilula">${esc(p.secao_sigla)}</span></div>
      <p class="suave" style="margin:4px 0 8px">Pedido de ${esc(p.usuario_nome || '')} em ${dataHora(p.criado_em)}</p>
      <p><b class="num">${br(p.prazo_atual)}</b> → <b class="num">${br(p.novo_prazo)}</b></p><p>${esc(p.justificativa)}</p>
      ${diretor ? `<div class="linha"><button class="btn btn-ok" data-decidir="${p.id}" data-aprovar="1">Aprovar novo prazo</button><button class="btn btn-perigo" data-decidir="${p.id}" data-aprovar="0">Recusar</button></div>` : ''}</div>`).join('')
      : `<div class="cartao">${vazio('Tudo em dia', 'Quando um chefe pedir novo prazo, o pedido aparece aqui.')}</div>`}`;
  on(raiz, 'click', '[data-decidir]', async (el) => {
    try {
      const r = await post(`/pedidos-prazo/${el.dataset.decidir}/decidir`, { aprovar: el.dataset.aprovar === '1' });
      toast(r.status === 'aprovado' ? 'Novo prazo aprovado.' : 'Pedido recusado.');
      refresh();
    } catch (e) { toast(e.message, 'erro'); }
  });
}

// ---------- Pauta para impressão (plano B da TV) ----------
export async function pauta(raiz, { q }) {
  const semana = q.get('semana') || est.boot.semana;
  const d = await get(`/pauta?semana=${semana}`);
  const lista = (arr) => (arr.length ? `<ul style="margin:2px 0 6px;padding-left:18px">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<div class="suave" style="margin:2px 0 6px">nada informado</div>');
  const rotulo = (x) => (x.detalhe ? `${x.texto} (${x.detalhe})` : x.texto);
  raiz.innerHTML = `
    <div class="cabeca"><div><a href="#/painel?semana=${semana}" class="pequeno nao-imprimir">← Painel da semana</a>
      <h1>Pauta da reunião de ${diaSemana(semana)}, ${br(semana)}</h1><div class="sub">Pauta impressa, em ordem de necessidade. Tempo registrado e ações internas não constam.</div></div>
      <div class="acoes-topo"><button class="btn btn-primario" id="imprimir">Imprimir</button></div></div>
    <div class="pauta">${d.cartoes.map((c) => {
      const at = c.atualizacao;
      // Feito e próximo como foram reportados; impedimentos e apoio como estão agora (abertos hoje).
      const r = itensDoRelato(at, c.impedimentos);
      const impedimentos = (c.impedimentos.length || r?.formato === 2 ? c.impedimentos.map((i) => ({ texto: `${i.acao_titulo}: ${i.descricao}`, critico: i.critico })) : r?.impedimentos) || [];
      const apoios = c.impedimentos.length || r?.formato === 2 ? c.impedimentos.filter((i) => i.apoio).map((i) => `${i.acao_titulo}: ${i.apoio}`) : r?.apoios || [];
      return `<section class="secao-pauta" style="border-left-color:var(--${c.cor === 'verde' ? 'verde' : c.cor === 'amarelo' ? 'amarelo' : 'vermelho'})">
        <div class="linha entre"><h3>${esc(c.secao.nome)} (${esc(c.secao.sigla || '')})</h3>${sem(c.cor)}</div>
        ${at ? `<div><b>Feito:</b>${lista(r.feitos.map(rotulo))}<b>Próximo:</b>${lista(r.proximo.map(rotulo))}
          ${r.formato === 2 ? `<b>Atrasadas:</b>${lista(r.atrasadas.map(rotulo))}` : ''}
          <b>Impedimentos${impedimentos.some((i) => i.critico) ? ' (com crítico)' : ''}:</b>${lista(impedimentos.map((i) => (i.critico ? `${i.texto} [CRÍTICO]` : i.texto)))}
          ${apoios.length ? `<b>Apoio necessário:</b>${lista(apoios)}` : ''}
          ${r.observacoes ? `<b>Observações:</b> ${esc(r.observacoes)}<br>` : ''}
          ${resumoInternas(r.internas) ? `<span class="suave">${esc(resumoInternas(r.internas))}</span>` : ''}</div>`
        : (c.impedimentos.length ? `<p class="suave">Atualização pendente.</p><div><b>Impedimentos abertos:</b>${lista(c.impedimentos.map((i) => `${i.acao_titulo}: ${i.descricao}${i.critico ? ' [CRÍTICO]' : ''}`))}</div>` : '<p class="suave">Atualização pendente.</p>')}
        ${c.acoes.filter((a) => a.status !== 'concluida').length ? `<div><b>Ações abertas:</b>${lista(c.acoes.filter((a) => a.status !== 'concluida').map((a) => `${a.titulo} — prazo ${br(a.prazo)}${a.atrasada ? ' (atrasada)' : ''}`))}</div>` : ''}
        ${c.pedidos.length ? `<div><b>Pedidos de novo prazo:</b>${lista(c.pedidos.map((p) => `${p.acao_titulo}: ${br(p.prazo_atual)} → ${br(p.novo_prazo)}`))}</div>` : ''}
      </section>`;
    }).join('')}</div>`;
  $('#imprimir', raiz).addEventListener('click', () => window.print());
}
