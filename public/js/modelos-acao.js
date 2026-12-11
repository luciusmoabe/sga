// Modelos de ação, duplicar ação e mover tarefa: formulários da interface. Só as descrições (título, detalhe, prioridade e texto das tarefas)
// andam de um lugar para outro; datas, responsável, tempo e histórico ficam de fora. As regras estão no servidor (server/rotas-modelos.js e
// as rotas "duplicar" e "mover" de server/rotas-acoes.js).
import { del, get, post, put } from './api.js';
import { est } from './estado.js';
import { abrirForm, addDias, br, esc, on, toast } from './ui.js';
import { LIMITE_LOTE, tarefasDaLista } from './lista-tarefas.js';

/** Tarefas escritas numa caixa de texto, uma por linha: tira o espaço das pontas, as linhas vazias e as repetidas. */
export function tarefasDoTexto(texto) {
  const vistas = new Set();
  return String(texto ?? '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => {
    if (!l || vistas.has(l.toLowerCase())) return false;
    vistas.add(l.toLowerCase());
    return true;
  });
}

const prioridadeHTML = (valor) => ['alta', 'media', 'baixa'].map((p) => `<option value="${p}"${p === valor ? ' selected' : ''}>${{ alta: 'Alta', media: 'Média', baixa: 'Baixa' }[p]}</option>`).join('');

/** Os modelos que a pessoa pode usar (os da sua seção e das seções acima). Lista vazia se a busca falhar: o formulário segue sem modelo. */
export const carregarModelos = () => get('/modelos-acao').catch(() => []);

/** Quem pode criar modelos da seção (os outros só têm os pessoais). */
const criaDaSecao = () => ['chefe', 'administrador'].includes(est.user.perfil);

/** Formulário de um modelo, novo ou em edição. `modelo` traz os campos de partida (também ao salvar uma ação como modelo). */
export function abrirFormModelo({ modelo = {}, secaoId = null, aoSalvar }) {
  const editando = !!modelo.id;
  const escolheEscopo = !editando && criaDaSecao(); // o modelo existente não troca de dono; o membro só cria pessoal
  abrirForm({
    titulo: editando ? 'Editar modelo de ação' : 'Novo modelo de ação',
    corpo: `
      ${escolheEscopo ? `<fieldset class="campo" style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:6px">Quem pode usar</legend>
        <div class="escolha"><label><input type="radio" name="escopo" value="secao" checked> A minha seção (a equipe e as subseções usam)</label></div>
        <div class="escolha"><label><input type="radio" name="escopo" value="pessoal"> Só eu (um modelo pessoal)</label></div></fieldset>` : editando ? `<p class="suave pequeno">${modelo.pessoal ? 'Modelo pessoal: só você o vê e usa.' : 'Modelo da seção.'}</p>` : '<p class="suave pequeno">Modelo pessoal: só você o vê e usa.</p>'}
      <div class="campo"><label for="mo-nome">Nome do modelo</label><input id="mo-nome" name="nome" required maxlength="80" value="${esc(modelo.nome || '')}" placeholder="Ex.: Processo de licitação"><div class="dica">É o nome que aparece na lista ao criar uma ação.</div></div>
      <div class="campo"><label for="mo-titulo">Título da ação</label><input id="mo-titulo" name="titulo" required maxlength="140" value="${esc(modelo.titulo || '')}"></div>
      <div class="campo"><label for="mo-detalhe">Detalhamento (opcional)</label><textarea id="mo-detalhe" name="detalhe">${esc(modelo.detalhe || '')}</textarea></div>
      <div class="campo"><label for="mo-prio">Prioridade</label><select id="mo-prio" name="prioridade">${prioridadeHTML(modelo.prioridade || 'media')}</select></div>
      <div class="campo"><label for="mo-tarefas">Tarefas (uma por linha)</label><textarea id="mo-tarefas" name="tarefas" rows="6" placeholder="Uma tarefa em cada linha">${esc((modelo.tarefas || []).join('\n'))}</textarea>
        <div class="dica">Só a descrição. A data e o responsável de cada tarefa são definidos em cada ação criada.</div></div>`,
    rotulo: editando ? 'Salvar modelo' : 'Criar modelo',
    aoEnviar: async (d) => {
      const corpo = { nome: d.nome, titulo: d.titulo, detalhe: d.detalhe, prioridade: d.prioridade, tarefas: tarefasDoTexto(d.tarefas) };
      if (editando) await put(`/modelos-acao/${modelo.id}`, corpo);
      else await post('/modelos-acao', { ...corpo, escopo: escolheEscopo ? d.escopo : 'pessoal', ...(secaoId ? { secao_id: secaoId } : {}) });
      toast(editando ? 'Modelo salvo.' : 'Modelo criado.');
      aoSalvar?.();
    },
  });
}

/** Lista dos modelos da pessoa: os pessoais (só dela) e os da seção. Cada um cria, edita e exclui os seus; os da seção, só o chefe e o Administrador. `aoFechar` roda quando a lista fecha. */
export async function abrirModelos({ aoFechar } = {}) {
  const modelos = await carregarModelos();
  const linha = (m) => `<li class="modelo-linha">
      <div><b>${esc(m.nome)}</b> <span class="suave pequeno">${m.pessoal ? '· pessoal ' : ''}${m.tarefas.length ? `· ${m.tarefas.length} ${m.tarefas.length === 1 ? 'tarefa' : 'tarefas'}` : '· sem tarefas'}${!m.pessoal && m.secao_sigla && m.secao_id !== est.user.secao_id ? ` · de ${esc(m.secao_sigla)}` : ''}</span>
        <div class="suave pequeno">${esc(m.titulo)}</div></div>
      ${m.pode_gerir ? `<div class="linha" style="gap:6px"><button type="button" class="btn btn-sec btn-mini" data-editar-modelo="${m.id}" aria-label="Editar o modelo ${esc(m.nome)}">Editar</button>
        <button type="button" class="btn btn-perigo btn-mini" data-excluir-modelo="${m.id}" aria-label="Excluir o modelo ${esc(m.nome)}">Excluir</button></div>` : ''}</li>`;
  const grupo = (titulo, lista) => (lista.length ? `<h3 style="margin:12px 0 0;font-size:1rem">${titulo}</h3><ul class="modelo-lista" style="list-style:none;padding:0;margin:8px 0;display:grid;gap:10px">${lista.map(linha).join('')}</ul>` : '');
  const dlg = abrirForm({
    titulo: 'Modelos de ação',
    corpo: `<p class="suave pequeno">Um modelo guarda o título, o detalhamento e as tarefas de uma ação que se repete. Ao criar uma ação, escolha o modelo e ajuste o que precisar.</p>
      ${modelos.length ? `${grupo('Meus modelos', modelos.filter((m) => m.pessoal))}${grupo('Modelos da seção', modelos.filter((m) => !m.pessoal))}`
        : '<p class="suave">Ainda não há modelos. Crie o primeiro abaixo, ou abra uma ação e use “Salvar como modelo”.</p>'}
      <button type="button" class="btn btn-primario" data-novo-modelo>+ Novo modelo</button>`,
    cancelar: 'Fechar', semEnvio: true,
    aoAbrir: (d) => {
      const depois = () => abrirModelos({ aoFechar });
      d.addEventListener('close', () => { if (!d.dataset.reabrir) aoFechar?.(); });
      const trocar = (fn) => { d.dataset.reabrir = '1'; d.close(); fn(); };
      on(d, 'click', '[data-novo-modelo]', () => trocar(() => abrirFormModelo({ aoSalvar: depois })));
      on(d, 'click', '[data-editar-modelo]', (el) => trocar(() => abrirFormModelo({ modelo: modelos.find((m) => m.id === Number(el.dataset.editarModelo)), aoSalvar: depois })));
      on(d, 'click', '[data-excluir-modelo]', async (el) => {
        const m = modelos.find((x) => x.id === Number(el.dataset.excluirModelo));
        try { await del(`/modelos-acao/${m.id}`); toast('Modelo excluído. As ações já criadas por ele não mudam.'); trocar(depois); } catch (e) { toast(e.message, 'erro'); }
      });
    },
  });
  return dlg;
}

/** "Salvar como modelo": parte da ação aberta (título, detalhe, prioridade e o texto das tarefas). */
export function salvarComoModelo(a) {
  abrirFormModelo({
    modelo: { nome: a.titulo.slice(0, 80), titulo: a.titulo, detalhe: a.detalhe, prioridade: a.prioridade, tarefas: (a.checklist || []).map((t) => t.texto) },
    secaoId: a.secao_id,
  });
}

/** "Duplicar ação": título, prazo e prioridade novos e a escolha das tarefas a levar (só as descrições). `aoCriar(novaAcao)` recebe a cópia. */
export function abrirDuplicar(a, aoCriar) {
  const tarefas = a.checklist || [];
  abrirForm({
    titulo: 'Duplicar ação',
    corpo: `
      <p class="suave pequeno">Cria uma ação nova com o mesmo detalhamento e as tarefas que você escolher. Prazo, responsável, tempo, andamento, comentários e impedimentos <b>não</b> vão junto.</p>
      <div class="campo"><label for="du-titulo">Título da nova ação</label><input id="du-titulo" name="titulo" required maxlength="140" value="${esc(`Cópia de ${a.titulo}`.slice(0, 140))}"></div>
      <div class="grade" style="grid-template-columns:1fr 1fr;gap:12px">
        <div class="campo"><label for="du-prazo">Prazo</label><input id="du-prazo" type="date" name="prazo" required min="${est.boot.hoje}" value="${addDias(est.boot.hoje, 7)}"></div>
        <div class="campo"><label for="du-prio">Prioridade</label><select id="du-prio" name="prioridade">${prioridadeHTML(a.prioridade)}</select></div>
      </div>
      ${tarefas.length ? `<fieldset class="campo" style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:6px">Tarefas a copiar</legend>
        ${tarefas.map((t) => `<div class="escolha"><label><input type="checkbox" name="tarefas" value="${t.id}" checked> ${esc(t.texto)}</label></div>`).join('')}</fieldset>` : '<p class="suave pequeno">Esta ação não tem tarefas.</p>'}`,
    rotulo: 'Duplicar ação',
    aoEnviar: async (d, form) => {
      const escolhidas = new FormData(form).getAll('tarefas').map(Number);
      const nova = await post(`/acoes/${a.id}/duplicar`, { titulo: d.titulo, prazo: d.prazo, prioridade: d.prioridade, tarefas: escolhidas });
      toast(`Ação duplicada${nova.tarefas_copiadas ? ` com ${nova.tarefas_copiadas} ${nova.tarefas_copiadas === 1 ? 'tarefa' : 'tarefas'}` : ''}.`);
      aoCriar?.(nova);
    },
  });
}

/** "Mover tarefa": escolhe, entre as ações que a pessoa executa, para onde a tarefa vai. `aoMover(tarefa)` recebe a tarefa já na ação nova. */
export async function abrirMoverTarefa(a, tarefa, aoMover) {
  const destinos = await get(`/acoes/${a.id}/destinos-de-tarefa`);
  if (!destinos.length) { toast('Você não tem outra ação em andamento para receber a tarefa.', 'erro'); return; }
  const aviso = tarefa.diario_total ? `<p class="dica" role="note">Esta tarefa tem ${tarefa.diario_total} ${tarefa.diario_total === 1 ? 'registro' : 'registros'} no diário de progresso e não pode ser movida. Crie a tarefa na outra ação e conclua esta.</p>` : '';
  abrirForm({
    titulo: 'Mover tarefa para outra ação',
    corpo: `<p class="suave pequeno">Tarefa: <b>${esc(tarefa.texto)}</b></p>${aviso}
      <div class="campo"><label for="mv-destino">Ação que vai receber a tarefa</label>
        <select id="mv-destino" name="acao_destino_id" required><option value="">Escolha…</option>${destinos.map((d) => `<option value="${d.id}">${esc(d.titulo)} · prazo ${br(d.prazo)}${d.secao_sigla ? ` · ${esc(d.secao_sigla)}` : ''}</option>`).join('')}</select>
        <div class="dica">A tarefa vai para o fim da lista, com o mesmo estado. Se o responsável dela não for da seção da outra ação, ele é retirado.</div></div>`,
    rotulo: 'Mover tarefa',
    aoEnviar: async (d) => {
      if (!d.acao_destino_id) throw new Error('Escolha a ação que vai receber a tarefa.');
      const r = await post(`/acoes/${a.id}/checklist/${tarefa.id}/mover`, { acao_destino_id: Number(d.acao_destino_id) });
      toast(r.responsavel_retirado ? 'Tarefa movida. O responsável foi retirado porque não é da seção da outra ação.' : 'Tarefa movida.');
      aoMover?.(r);
    },
  });
}

/** "Colar lista": cola uma lista (e-mail, WhatsApp, anotações) e cada linha vira uma tarefa da ação; a linha com ✅ entra já concluída. `aoCriar(tarefas)` recebe as criadas. */
export function abrirColarLista(a, aoCriar) {
  abrirForm({
    titulo: 'Colar lista de tarefas',
    corpo: `<p class="suave pequeno">Ação: <b>${esc(a.titulo)}</b></p>
      <div class="campo"><label for="cl-texto">Lista (uma tarefa por linha)</label><textarea id="cl-texto" name="lista" rows="8" placeholder="Cole aqui a lista"></textarea>
        <div class="dica">Marcadores e emojis são retirados; o resto do texto fica como está. A linha marcada com ✅ entra como tarefa já concluída. Data e responsável você define depois.</div></div>
      <div class="campo"><div id="cl-previa" class="suave pequeno" aria-live="polite">Nenhuma tarefa ainda.</div></div>`,
    rotulo: 'Criar tarefas',
    aoAbrir: (dlg) => {
      const caixa = dlg.querySelector('#cl-texto');
      const previa = dlg.querySelector('#cl-previa');
      const atualizar = () => {
        const itens = tarefasDaLista(caixa.value);
        const feitas = itens.filter((i) => i.concluido).length;
        previa.textContent = !itens.length ? 'Nenhuma tarefa ainda.'
          : `${itens.length} ${itens.length === 1 ? 'tarefa será criada' : 'tarefas serão criadas'}${feitas ? `, ${feitas} já ${feitas === 1 ? 'concluída' : 'concluídas'}` : ''}.${itens.length > LIMITE_LOTE ? ` O limite é ${LIMITE_LOTE} de cada vez.` : ''}`;
      };
      caixa.addEventListener('input', atualizar);
    },
    aoEnviar: async (d) => {
      const itens = tarefasDaLista(d.lista);
      if (!itens.length) throw new Error('Cole ao menos uma tarefa.');
      if (itens.length > LIMITE_LOTE) throw new Error(`Cole até ${LIMITE_LOTE} tarefas de cada vez.`);
      const r = await post(`/acoes/${a.id}/checklist/lote`, { itens });
      toast(`${r.criadas} ${r.criadas === 1 ? 'tarefa criada' : 'tarefas criadas'}.`);
      aoCriar?.(r.tarefas);
    },
  });
}
