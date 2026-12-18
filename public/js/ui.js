// Utilidades de interface: formatação, diálogos, avisos e o Trilho da Semana.
import { aoTopo, doTopo, oTopo } from './vocab.js';
import { agora, isoDe } from './estado.js';
import { dataNoFuso, instante, parseData, partesNoFuso, somarDias } from './datas.js';
import { HORA_FECHAMENTO } from './regras.js';
export { porNecessidade } from './regras.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export const parseISO = parseData;
export const addDias = somarDias;
// Instante (com hora, gravado em UTC) passa antes para o fuso de negócio; data civil só se reordena.
const diaCivil = (s) => {
  const t = String(s);
  if (t.length <= 10) return t;
  try { return dataNoFuso(instante(t)); } catch { return t.slice(0, 10); }
};
export const br = (s) => (s ? diaCivil(s).slice(0, 10).split('-').reverse().join('/') : '');
export const brCurto = (s) => (s ? diaCivil(s).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
export const dataHora = (s) => {
  if (!s) return '';
  const d = instante(s);
  const p = partesNoFuso(d);
  return `${br(isoDe(d))} ${p.hour}:${p.minute}`;
};
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const diaSemana = (s) => DIAS[parseISO(s).getUTCDay()];
export const fmtMin = (m) => {
  m = Number(m) || 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
};
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export const STATUS = { a_fazer: 'A fazer', em_andamento: 'Em andamento', bloqueada: 'Bloqueada', concluida: 'Concluída' };
export const PRIO = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
export const COR = { verde: 'Em dia', amarelo: 'Atenção', vermelho: 'Crítico' };

/** Quem a ação concluída espera: o chefe da seção (validação), quem a demandou (chefe que direcionou) ou o Diretor (aceite). */
export const textoEtapa = (a) => (a.aguardando_validacao === 'chefe' ? (a.cadeia_aprovacao ? `Aguardando aprovação do chefe de ${a.aprovacao_secao_sigla || a.aprovacao_secao_nome}` : 'Aguardando validação do chefe')
  : a.aguardando_validacao === 'demandante' ? `Aguardando aceite de ${a.demandado_por_nome || 'quem demandou'}` : `Aguardando aceite ${doTopo()}`);

export const sem = (cor) => `<span class="sem sem-${cor}">${COR[cor]}</span>`;
// `nova`: ação recebida que quem consulta ainda não abriu (o servidor só marca para quem a recebeu).
/** A estrela das ações estratégicas: grande e dourada, com o nome para leitor de tela (a cor não é a única pista). */
export const estrela = (a) => (a?.estrategica ? '<span class="estrela-acao" role="img" aria-label="Ação estratégica" title="Ação estratégica">★</span> ' : '');
export const seloNova = (a) => (a.nova ? '<span class="pilula nova" title="Recebida e ainda não aberta por você">● Nova</span> ' : '');
export const pilulaStatus = (a) =>
  `${seloNova(a)}<span class="pilula st-${a.status}">${STATUS[a.status]}</span>` +
  (a.atrasada ? ' <span class="pilula atraso">Atrasada</span>' : '') +
  (a.impedimento_critico ? ' <span class="pilula atraso">Impedimento crítico</span>' : a.impedimentos_abertos ? ' <span class="pilula st-bloqueada">Impedimento aberto</span>' : '') +
  (a.checklist_total ? ` <span class="pilula" title="Tarefas feitas">☑ ${a.checklist_feitos}/${a.checklist_total}</span>` : '') +
  (a.aguardando_validacao ? ` <span class="pilula validacao" title="A ação foi concluída e espera a conferência de quem a delegou">${esc(textoEtapa(a))}</span>` : '') +
  (a.demandante_externo ? ` <span class="pilula externa" title="Demanda de entidade fora da subordinação ${aoTopo()}">Demanda externa: ${esc(a.demandante_externo)}</span>` : '') +
  (a.encerrada ? ' <span class="pilula enc">Encerrada</span>' : '');
export const vazio = (titulo, texto = '') => `<div class="vazio"><b>${esc(titulo)}</b>${esc(texto)}</div>`;

export function toast(msg, tipo = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${tipo === 'erro' ? 'erro' : ''}`;
  el.textContent = msg;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  $('#toasts').append(el);
  setTimeout(() => el.remove(), tipo === 'erro' ? 6000 : 3200);
}

/** Abre um diálogo com formulário. `aoEnviar(dados, form)` pode lançar erro: a mensagem aparece no diálogo. */
// `semEnvio`: diálogo só para ler, com o rodapé reduzido ao botão de fechar.
export function abrirForm({ titulo, corpo, rotulo = 'Salvar', cancelar = 'Cancelar', aoEnviar, perigo = false, aoAbrir, semRodape = false, semEnvio = false }) {
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `<form class="dlg" novalidate><h2>${esc(titulo)}</h2><div class="erro-form oculto" role="alert"></div>${corpo}
    ${semRodape ? '' : `<div class="rodape"><button type="button" class="btn btn-sec" data-fechar>${esc(cancelar)}</button>
    ${semEnvio ? '' : `<button class="btn ${perigo ? 'btn-perigo' : 'btn-primario'}" type="submit">${esc(rotulo)}</button>`}</div>`}</form>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
  const form = $('form', dlg);
  const erro = $('.erro-form', dlg);
  $('[data-fechar]', dlg)?.addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    if (btn) btn.disabled = true;
    erro.classList.add('oculto');
    try {
      await aoEnviar?.(Object.fromEntries(new FormData(form)), form);
      dlg.close();
    } catch (ex) {
      erro.textContent = ex.message;
      erro.classList.remove('oculto');
      if (btn) btn.disabled = false;
    }
  });
  aoAbrir?.(dlg, form);
  $('input:not([type=hidden]), textarea, select', form)?.focus();
  return dlg;
}

export function confirmar({ titulo, texto, rotulo = 'Confirmar', cancelar = 'Cancelar', perigo = false }) {
  return new Promise((resolver) => {
    let ok = false;
    const dlg = abrirForm({ titulo, corpo: `<p>${texto}</p>`, rotulo, cancelar, perigo, aoEnviar: async () => { ok = true; } });
    dlg.addEventListener('close', () => resolver(ok));
  });
}

/** Delegação de eventos: on(raiz, 'click', '[data-x]', (el, ev) => ...) */
export function on(raiz, tipo, seletor, fn) {
  raiz.addEventListener(tipo, (ev) => {
    const el = ev.target.closest(seletor);
    if (el && raiz.contains(el)) fn(el, ev);
  });
}

/** Trilho da Semana: mostra onde estamos entre uma reunião e a seguinte. */
/** "2 dias e 3 h", "5 h", "40 min": o tempo que falta para um instante, em palavras curtas. */
export function tempoRestante(ms) {
  if (ms < 2 * 3600000) return `${Math.max(1, Math.round(ms / 60000))} min`;
  const h = Math.max(0, Math.round(ms / 3600000));
  const d = Math.floor(h / 24);
  const r = h % 24;
  return d ? `${plural(d, 'dia', 'dias')}${r ? ` e ${r} h` : ''}` : `${h} h`;
}

/**
 * Faixa de aviso para quem envia a atualização da unidade e ainda não enviou: aparece da sexta 15h (o lembrete) até a reunião,
 * nas telas com o trilho, menos onde o assunto já está na tela (Início e Atualização). Some sozinha quando a atualização é enviada.
 * Quem não envia atualização (`atualizacao_enviada` nulo) nunca a vê.
 */
export function faixaPendente(boot, rota) {
  if (boot.atualizacao_enviada !== false || rota === 'inicio' || rota === 'atualizacao') return '';
  const dia = boot.reuniao_dia ?? 2;
  const hora = boot.reuniao_hora || '10:00';
  const agoraMs = agora().getTime();
  const lembrete = instante(`${somarDias(boot.semana, -4)}T15:00:00`).getTime();
  const reuniao = instante(`${boot.semana}T${hora}:00`).getTime();
  if (agoraMs < lembrete || agoraMs >= reuniao) return '';
  const veespera = somarDias(boot.semana, -1);
  const fechamento = instante(`${veespera}T${String(HORA_FECHAMENTO).padStart(2, '0')}:00:00`).getTime();
  const texto = agoraMs < fechamento
    ? `A atualização da sua seção ainda não foi enviada. O prazo termina ${diaSemana(veespera)}, ${br(veespera)}, às ${HORA_FECHAMENTO}h (faltam ${tempoRestante(fechamento - agoraMs)}).`
    : 'O prazo regular terminou e a atualização da sua seção ainda não foi enviada. Você ainda pode enviá-la até a reunião.';
  return `<div class="faixa-pendente${agoraMs >= fechamento ? ' encerrado' : ''}" role="status"><span class="faixa-texto">${texto}</span>
    <a class="btn btn-primario btn-mini" href="#/atualizacao">Registrar atualização</a></div>`;
}

/** `compacto`: uma linha só (sem a pista), para as telas em que o trilho completo só repete o que já se sabe. */
export function trilho(boot, { compacto = false } = {}) {
  const semana = boot.semana;
  const diaConfig = boot.reuniao_dia ?? 2;   // dia da semana configurado (0 = dom … 6 = sáb)
  const intervalo = boot.reuniao_intervalo === 14 ? 14 : 7;
  const horaReuniao = boot.reuniao_hora || '10:00'; // horário da reunião (HH:MM)
  const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const NOMES_DIA_COMPLETO = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const diaDe = (data) => parseData(data).getUTCDay(); // dia da semana da data real (a reunião pode ter sido adiantada ou adiada)
  const diaSemana = diaDe(semana);
  const nomeDia = NOMES_DIA[diaSemana];
  const alterada = diaSemana !== diaConfig;
  const ts = (dia, hora) => instante(`${dia}T${hora}:00`).getTime();
  const anterior = boot.reuniao_anterior || addDias(semana, -intervalo);
  const ini = ts(anterior, horaReuniao);
  const fim = ts(semana, horaReuniao);
  const pos = (t) => Math.min(1, Math.max(0, (t - ini) / (fim - ini)));
  const agoraMs = agora().getTime();
  // Fechamento = dia anterior à reunião, 18h
  const diaAntes = addDias(semana, -1);
  const fechamento = ts(diaAntes, `${String(HORA_FECHAMENTO).padStart(2, '0')}:00`);
  // Lembrete = 4 dias antes da reunião (ex.: se reunião é terça, lembrete é na sexta anterior)
  const marcos = [
    { t: ini, rot: 'Reunião anterior', sub: `${NOMES_DIA[diaDe(anterior)]} ${br(anterior).slice(0, 5)}`, marco: true },
    { t: ts(addDias(semana, -4), '15:00'), rot: 'Lembrete', sub: `${NOMES_DIA[diaDe(addDias(semana, -4))]} 15h` },
    { t: ts(diaAntes, '09:00'), rot: '', sub: '' },
    { t: fechamento, rot: 'Fechamento', sub: `${NOMES_DIA[diaDe(diaAntes)]} ${HORA_FECHAMENTO}h`, marco: true, perto: true },
    { t: fim, rot: 'Reunião', sub: `${nomeDia} ${br(semana).slice(0, 5)} ${horaReuniao}`, marco: true },
  ];
  const falta = tempoRestante;
  let estado;
  if (agoraMs < fechamento) estado = `Atualizações abertas até ${NOMES_DIA_COMPLETO[diaDe(diaAntes)]}, ${br(diaAntes)}, às ${HORA_FECHAMENTO}h · faltam ${falta(fechamento - agoraMs)}`;
  else if (agoraMs < fim) estado = `Prazo regular encerrado; correções disponíveis · reunião em ${falta(fim - agoraMs)}`;
  else estado = 'Hoje é dia de reunião';
  const p = pos(agoraMs) * 100;
  const gere = ['diretor', 'apoio', 'administrador'].includes(boot.user?.perfil) || !!boot.alteravel; // `alteravel`: o trilho da reunião da seção, do próprio chefe
  return `<section class="trilho${compacto ? ' compacto' : ''}" aria-label="Trilho da reunião">
    <div class="trilho-topo"><b>${esc(boot.rotulo_trilho || 'Reunião')}${intervalo === 14 ? ' quinzenal' : ''} de ${nomeDia}, ${br(semana)}, às ${horaReuniao}${alterada ? ' (data alterada)' : ''}</b><span class="suave">${estado}${gere && !compacto ? ` · <button type="button" class="btn btn-fantasma btn-mini" data-alterar-reuniao="${boot.alteravel ? 'equipe' : ''}">Alterar a data</button>` : ''}</span></div>
    <div class="trilho-pista${marcos.some((m) => m.perto && pos(fim) - pos(m.t) < 0.25) ? ' dois-niveis' : ''}" role="img" aria-label="Posição de hoje entre uma reunião e a seguinte">
      <div class="trilho-feito" style="width:${p}%"></div>
      ${marcos.map((m) => `<span class="trilho-ponto ${m.marco ? 'marco' : ''} ${m.t <= agoraMs ? 'passou' : ''}" style="left:${pos(m.t) * 100}%"></span>
        ${m.rot ? `<span class="trilho-rotulo ${pos(m.t) >= 0.99 ? 'fim' : pos(m.t) > 0.05 ? 'meio' : ''}${m.perto && pos(fim) - pos(m.t) < 0.25 ? ' baixo' : ''}" style="left:${pos(m.t) >= 0.99 ? 100 : Math.min(96, Math.max(4, pos(m.t) * 100))}%"><b>${m.rot}</b>${m.sub}</span>` : ''}`).join('')}
      <span class="trilho-agora" style="left:${Math.min(97, Math.max(3, p))}%">hoje</span>
    </div>
  </section>`;
}

