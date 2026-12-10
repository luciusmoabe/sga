import { DIAS_SEM_MOVIMENTO, addDays, agora, atualizacaoPendente, cicloDe, semaforo } from './logic.js';
import { porNecessidade as compararNecessidade } from '../public/js/regras.js';
import { dataNoFuso, diasEntre, instante } from '../public/js/datas.js';
import { empresaAtual } from './empresa.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const falha = (status, message) => new HttpError(status, message);

/** Envolve um handler (síncrono ou assíncrono): o retorno vira JSON e exceções vão para o middleware de erro. */
export const h = (fn) => (req, res, next) => {
  Promise.resolve()
    .then(() => fn(req, res))
    .then((r) => {
      if (r !== undefined && !res.headersSent) res.json(r);
    })
    .catch(next);
};

export const permit = (...perfis) => (req, res, next) =>
  perfis.includes(req.user.perfil)
    ? next()
    : next(falha(403, 'Seu perfil não tem acesso a esta ação.'));

/** Configuração da estrutura (seções, reunião, ata e nomes das unidades): o Diretor e o Administrador, e o Apoio ou o Chefe que eles
 *  assinalaram (`usuarios.acesso_configuracao`). Contas e perfis continuam só com o Diretor e o Administrador. */
export const temAcessoConfiguracao = (user) => ['diretor', 'administrador'].includes(user?.perfil)
  || (['apoio', 'chefe'].includes(user?.perfil) && Number(user.acesso_configuracao) === 1);
export const permitConfiguracao = (req, res, next) => (
  temAcessoConfiguracao(req.user) ? next() : next(falha(403, 'Seu perfil não tem acesso à configuração. Peça {topo:ao} para liberar.')));

/** A configuração da reunião e do cabeçalho da ata da instituição: a gestão (Diretor, Apoio e Administrador) e quem recebeu o acesso à Configuração. */
export const permitGestaoOuConfiguracao = (req, res, next) => (
  ['diretor', 'apoio', 'administrador'].includes(req.user.perfil) || temAcessoConfiguracao(req.user)
    ? next() : next(falha(403, 'Seu perfil não tem acesso a esta ação.')));

export const json = (s, padrao) => {
  try {
    return s ? JSON.parse(s) : padrao;
  } catch {
    return padrao;
  }
};

export const marks = (ids) => ids.map(() => '?').join(',');
export const texto = (v, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function atualizacaoDe(row) {
  if (!row) return null;
  return {
    ...row,
    feito: json(row.feito, { previstos: [], extras: [] }),
    proximo: json(row.proximo, []),
    impedimentos: json(row.impedimentos, []),
    critico: !!row.critico,
  };
}

export const ultimaAtualizacao = async (db, secaoId, semana) => {
  const row = await db
    .prepare(`select a.*, u.nome as usuario_nome from atualizacoes a left join usuarios u on u.id = a.usuario_id
      where a.secao_id = ? and a.semana = ? and a.empresa_id = ? order by a.versao desc limit 1`)
    .get(secaoId, semana, empresaAtual());
  return atualizacaoDe(row);
};

/** Ids de cada unidade de acompanhamento ativa (Diretoria Adjunta, Centro e Coordenação, onde estiverem na árvore) e das
 *  subseções abaixo dela, numa única consulta recursiva. A recursão só desce por Subseções: Centro ou Coordenação abaixo da
 *  Adjunta é outra unidade, com cartão próprio. `union` descarta repetições e protege contra ciclos.
 *  Com `reuniao`, só o que aparece na reunião: uma seção fora dela leva junto as subseções abaixo. */
export async function arvoresDosCentros(db, { reuniao = false } = {}) {
  const filtro = reuniao ? ' and na_reuniao = 1' : '';
  const emp = empresaAtual();
  const rows = await db.prepare(
    `with recursive t(centro_id, id) as (
       select id, id from secoes where tipo in ('centro','coordenacao','diretoria_adjunta') and ativa = 1 and empresa_id = ?${filtro}
       union select t.centro_id, s.id from secoes s join t on s.pai_id = t.id where s.tipo = 'subsecao' and s.empresa_id = ?${reuniao ? ' and s.na_reuniao = 1' : ''}
     ) select centro_id, id from t order by centro_id, id`,
  ).all(emp, emp);
  const arvores = new Map();
  for (const r of rows) {
    if (!arvores.has(r.centro_id)) arvores.set(r.centro_id, []);
    arvores.get(r.centro_id).push(r.id);
  }
  return arvores;
}

/** Painel da semana: uma linha por unidade de acompanhamento (Adjunta, Centro, Coordenação), somando as subseções abaixo.
 *  Poucas consultas e todas independentes rodam em paralelo: com o banco distante, o tempo da tela
 *  é o número de idas em série (não de consultas). `arvoresPre` evita repetir a árvore quando o chamador já a tem;
 *  as seções do primeiro nível fora dela (fora da reunião, por exemplo) não entram. */
/** Periodicidade da reunião da empresa em curso, em dias (7 ou 14): define a janela do que foi feito desde a reunião anterior. */
export async function intervaloReuniao(db) {
  const r = await db.prepare(`select valor from config where chave = 'reuniao_intervalo' and empresa_id = ?`).get(empresaAtual());
  return cicloDe({ reuniao_intervalo: r?.valor }).intervalo;
}

export async function painelSemana(db, semana, hoje, arvoresPre = null, intervaloPre = null) {
  const intervalo = intervaloPre ?? await intervaloReuniao(db);
  const [todosCentros, arvores] = await Promise.all([
    db.prepare(
      `select s.*, u.nome as chefe_nome from secoes s left join usuarios u on u.id = s.chefe_id
       where s.tipo in ('centro','coordenacao','diretoria_adjunta') and s.ativa = 1 and s.empresa_id = ?`,
    ).all(empresaAtual()),
    arvoresPre ?? arvoresDosCentros(db),
  ]);
  // Ordem de leitura: a unidade vem antes das que ficam abaixo dela (a Diretoria Adjunta, antes dos seus Centros). O pai de uma
  // unidade de acompanhamento é sempre outra unidade de acompanhamento (a Adjunta) ou nada, então a ordem sai das próprias linhas.
  const porId = new Map(todosCentros.map((c) => [c.id, c]));
  const chave = (c) => { const pai = c.pai_id != null ? porId.get(c.pai_id) : null; return pai ? [pai.ordem, pai.id, 1, c.ordem, c.id] : [c.ordem, c.id, 0, 0, 0]; };
  const comparar = (a, b) => { const x = chave(a), y = chave(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const centros = todosCentros.filter((c) => arvores.has(c.id)).sort(comparar);
  if (!centros.length) return [];

  const ate = addDays(hoje, 2);
  const limiteParada = addDays(hoje, -(DIAS_SEM_MOVIMENTO - 1)); // sem movimentação antes deste dia = parada há 7+ dias
  // Todos os ids de seções (raízes + descendentes), achatados com mapeamento para o centro raiz
  const todosIds = [];
  const idParaCentro = new Map();
  for (const c of centros) {
    for (const id of arvores.get(c.id) ?? [c.id]) {
      todosIds.push(id);
      idParaCentro.set(id, c.id);
    }
  }
  const semanaInicio = addDays(semana, -intervalo);
  const semanaFim = addDays(semana, -1);

  const [statsRows, atualizacaoRows, tempoRows, pedidosRows, criticosRows] = await Promise.all([
    // 1: estatísticas de ações agrupadas por secao_id
    db.prepare(
      `select
         secao_id,
         coalesce(sum(case when status != 'concluida' and prazo < ? then 1 end), 0) atrasadas,
         coalesce(sum(case when status != 'concluida' and prazo >= ? and prazo <= ? then 1 end), 0) vencendo,
         coalesce(sum(case when status != 'concluida' then 1 end), 0) abertas,
         coalesce(sum(case when status != 'concluida' and prazo < ? and interna = 1 and compartilhada = 0 then 1 end), 0) atrasadas_internas,
         coalesce(sum(case when status != 'concluida' and (interna = 0 or compartilhada = 1) and coalesce(movimentada_em, criada_em) < ? then 1 end), 0) paradas,
         min(case when status != 'concluida' and prazo < ? then prazo end) prazo_mais_antigo
       from acoes
       where encerrada = 0 and arquivada = 0 and empresa_id = ? and secao_id in (${marks(todosIds)})
       group by secao_id`,
    ).all(hoje, hoje, ate, hoje, limiteParada, hoje, empresaAtual(), ...todosIds),
    // 2: última atualização de cada seção, incluindo subseções
    db.prepare(
      `select a.*
       from atualizacoes a
       where a.secao_id in (${marks(todosIds)}) and a.semana = ? and a.empresa_id = ?
         and a.versao = (
           select max(b.versao) from atualizacoes b
           where b.secao_id = a.secao_id and b.semana = a.semana and b.empresa_id = a.empresa_id
         )`,
    ).all(...todosIds, semana, empresaAtual()),
    // 3: tempo na semana, agrupado por seção
    db.prepare(
      `select a.secao_id, coalesce(sum(t.minutos), 0) minutos
       from tempo t
       join acoes a on a.id = t.acao_id
       where a.secao_id in (${marks(todosIds)}) and t.data >= ? and t.data <= ?
       group by a.secao_id`,
    ).all(...todosIds, semanaInicio, semanaFim),
    // 4: pedidos pendentes por seção
    db.prepare(
      `select a.secao_id, count(*) n
       from pedidos_prazo p
       join acoes a on a.id = p.acao_id
       where p.status = 'pendente' and a.arquivada = 0 and a.encerrada = 0 and a.secao_id in (${marks(todosIds)})
       group by a.secao_id`,
    ).all(...todosIds),
    // 5: impedimentos críticos ainda abertos em ações em curso, por seção (deixam a seção em vermelho)
    db.prepare(
      `select a.secao_id, count(*) n
       from impedimentos i
       join acoes a on a.id = i.acao_id
       where i.resolvido_em is null and i.critico = 1
         and a.status != 'concluida' and a.arquivada = 0 and a.encerrada = 0 and a.secao_id in (${marks(todosIds)})
       group by a.secao_id`,
    ).all(...todosIds),
  ]);

  // Agrega resultados por centroId
  const statsMap    = new Map();
  const tempoMap    = new Map();
  const pedidosMap  = new Map();
  const criticosMap = new Map();
  const atMap       = new Map(atualizacaoRows.map((r) => [r.secao_id, atualizacaoDe(r)]));

  for (const row of statsRows) {
    const cId = idParaCentro.get(row.secao_id);
    if (cId == null) continue;
    const prev = statsMap.get(cId) ?? { atrasadas: 0, vencendo: 0, abertas: 0, atrasadas_internas: 0, paradas: 0, prazo_mais_antigo: null };
    statsMap.set(cId, {
      // O prazo mais antigo entre as ações atrasadas da unidade e das subseções (só uma data agregada, nunca o título).
      prazo_mais_antigo: [prev.prazo_mais_antigo, row.prazo_mais_antigo].filter(Boolean).sort()[0] ?? null,
      atrasadas:          prev.atrasadas          + Number(row.atrasadas),
      vencendo:           prev.vencendo           + Number(row.vencendo),
      abertas:            prev.abertas            + Number(row.abertas),
      atrasadas_internas: prev.atrasadas_internas + Number(row.atrasadas_internas),
      paradas: prev.paradas + Number(row.paradas),
    });
  }
  for (const row of tempoRows) {
    const cId = idParaCentro.get(row.secao_id);
    if (cId == null) continue;
    tempoMap.set(cId, (tempoMap.get(cId) ?? 0) + Number(row.minutos));
  }
  for (const row of pedidosRows) {
    const cId = idParaCentro.get(row.secao_id);
    if (cId == null) continue;
    pedidosMap.set(cId, (pedidosMap.get(cId) ?? 0) + Number(row.n));
  }
  for (const row of criticosRows) {
    const cId = idParaCentro.get(row.secao_id);
    if (cId == null) continue;
    criticosMap.set(cId, (criticosMap.get(cId) ?? 0) + Number(row.n));
  }

  const now = agora();
  return centros.map((c) => {
    const st  = statsMap.get(c.id)   ?? { atrasadas: 0, vencendo: 0, abertas: 0, atrasadas_internas: 0, paradas: 0, prazo_mais_antigo: null };
    const at  = atMap.get(c.id)      ?? null;
    const impedimentosCriticos = criticosMap.get(c.id) ?? 0;
    // Crítico = impedimento crítico aberto em ação em curso. A marca da atualização semanal antigo ainda vale
    // enquanto a atualização da semana a trouxer (transição: some quando a tela da atualização deixar de oferecê-la).
    const critico = impedimentosCriticos > 0 || arvores.get(c.id).some(id => atMap.get(id)?.critico);
    const pendente = atualizacaoPendente(!!at, semana, now);
    const cor = semaforo({ pendente, atrasadas: st.atrasadas, vencendo: st.vencendo, critico });
    return {
      secao: { id: c.id, nome: c.nome, sigla: c.sigla, tipo: c.tipo, chefe_nome: c.chefe_nome, na_reuniao: !!c.na_reuniao },
      cor,
      enviada:            !!at,
      atualizacao_pendente: pendente,
      enviada_em:         at?.enviada_em ?? null,
      critico,
      impedimentos_criticos: impedimentosCriticos,
      atrasadas:          st.atrasadas,
      pior_atraso_dias:   st.atrasadas && st.prazo_mais_antigo ? diasEntre(st.prazo_mais_antigo, hoje) : null, // há quantos dias está a ação mais atrasada
      vencendo:           st.vencendo,
      abertas:            st.abertas,
      atrasadas_internas: st.atrasadas_internas,
      paradas:            st.paradas, // ações visíveis ao Diretor sem atualização há DIAS_SEM_MOVIMENTO dias ou mais
      pedidos_pendentes:  pedidosMap.get(c.id) ?? 0,
      tempo_semana:       tempoMap.get(c.id)   ?? 0,
      subsecoes:          (arvores.get(c.id)?.length ?? 1) - 1,
    };
  });
}

export const porNecessidade = (lista) => [...lista].sort(compararNecessidade);

/** Cartões do Modo Reunião: painel + relato da semana + ações visíveis ao Diretor + pedidos de prazo.
 *  Consultas agrupadas para todos os Centros de uma vez (antes eram três por Centro). */
export async function cartoesReuniao(db, semana, hoje) {
  const intervalo = await intervaloReuniao(db);
  const arvores = await arvoresDosCentros(db, { reuniao: true });
  const painel = await painelSemana(db, semana, hoje, arvores, intervalo);
  const itens = porNecessidade(painel);
  const todosIds = itens.flatMap((p) => arvores.get(p.secao.id) ?? [p.secao.id]);
  const centroDe = new Map(itens.flatMap((p) => (arvores.get(p.secao.id) ?? [p.secao.id]).map((id) => [id, p.secao.id])));
  const raizes = itens.map((p) => p.secao.id);
  const [acoesRaw, pedidosRaw, atRaw, impedimentosRaw] = todosIds.length ? await Promise.all([
    db.prepare(
      `select a.id, a.secao_id, a.titulo, a.prazo, a.status, a.prioridade, a.estrategica, a.encerrada, a.concluida_em,
              coalesce((select sum(minutos) from tempo where acao_id = a.id), 0) tempo_total,
              s.sigla secao_sigla
       from acoes a join secoes s on s.id = a.secao_id
       where a.empresa_id = ? and a.secao_id in (${marks(todosIds)}) and (a.interna = 0 or a.compartilhada = 1)
         and ((a.status != 'concluida' and a.encerrada = 0 and a.arquivada = 0)
           or (a.status = 'concluida' and substr(a.concluida_em, 1, 10) >= ? and substr(a.concluida_em, 1, 10) <= ?))
       order by case a.status when 'concluida' then 1 else 0 end, a.prazo`,
    ).all(empresaAtual(), ...todosIds, addDays(semana, -intervalo - 1), semana),
    db.prepare(
      `select p.id, p.acao_id, a.secao_id, p.novo_prazo, p.prazo_atual, p.justificativa, a.titulo acao_titulo
       from pedidos_prazo p join acoes a on a.id = p.acao_id
       where p.status = 'pendente' and a.arquivada = 0 and a.encerrada = 0 and (a.interna = 0 or a.compartilhada = 1)
         and a.secao_id in (${marks(todosIds)}) order by p.criado_em`,
    ).all(...todosIds),
    db.prepare(
      `select a.*, u.nome as usuario_nome from atualizacoes a left join usuarios u on u.id = a.usuario_id
       where a.secao_id in (${marks(raizes)}) and a.semana = ? and a.empresa_id = ?
         and a.versao = (select max(b.versao) from atualizacoes b where b.secao_id = a.secao_id and b.semana = a.semana and b.empresa_id = a.empresa_id)`,
    ).all(...raizes, semana, empresaAtual()),
    // Impedimentos abertos em ações em curso, só de ações visíveis ao Diretor: o quadro da reunião mostra o estado de agora.
    db.prepare(
      `select i.id, i.acao_id, i.descricao, i.critico, i.apoio, i.criado_em, a.titulo acao_titulo, a.secao_id, s.sigla secao_sigla
       from impedimentos i join acoes a on a.id = i.acao_id join secoes s on s.id = a.secao_id
       where i.resolvido_em is null and a.status != 'concluida' and a.arquivada = 0 and a.encerrada = 0
         and (a.interna = 0 or a.compartilhada = 1) and a.secao_id in (${marks(todosIds)})
       order by i.critico desc, i.criado_em, i.id`,
    ).all(...todosIds),
  ]) : [[], [], [], []];
  const porCentro = (linhas) => {
    const m = new Map();
    for (const l of linhas) {
      const c = centroDe.get(l.secao_id);
      if (!m.has(c)) m.set(c, []);
      m.get(c).push(l);
    }
    return m;
  };
  const acoesPor = porCentro(acoesRaw.filter((a) => {
    if (a.status !== 'concluida') return true;
    if (!a.concluida_em) return false;
    const dia = dataNoFuso(instante(a.concluida_em));
    return dia >= addDays(semana, -intervalo) && dia <= addDays(semana, -1);
  }));
  const pedidosPor = porCentro(pedidosRaw);
  const impedimentosPor = porCentro(impedimentosRaw);
  const atPor = new Map(atRaw.map((r) => [r.secao_id, atualizacaoDe(r)]));
  return itens.map((p) => ({
    ...p,
    atualizacao: atPor.get(p.secao.id) ?? null,
    acoes: (acoesPor.get(p.secao.id) ?? []).map(({ secao_id, ...a }) => ({ ...a, estrategica: !!a.estrategica, atrasada: a.status !== 'concluida' && a.prazo < hoje })),
    pedidos: (pedidosPor.get(p.secao.id) ?? []).map(({ secao_id, ...x }) => x),
    impedimentos: (impedimentosPor.get(p.secao.id) ?? []).map(({ secao_id, ...i }) => ({ ...i, critico: !!i.critico })),
  }));
}
