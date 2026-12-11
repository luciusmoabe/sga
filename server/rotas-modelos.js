// Modelos de ação (tabelas `acao_modelos` e `acao_modelo_tarefas`, migração 39): moldes da seção, só com descrições (nome, título, detalhe,
// prioridade e o texto das tarefas). Quem cria uma ação pode começar de um modelo; a interface lê o modelo daqui e preenche o formulário
// (a ação nasce por `POST /api/acoes`, com as regras de sempre). O chefe e o Administrador cuidam dos modelos da própria seção; o membro usa.
// Cada seção enxerga os seus e os das seções acima dela (o modelo do Centro serve às subseções).
// Migração 41: cada pessoa (chefe, membro ou Administrador) também tem modelos **pessoais** (`pessoal = 1`, dono em `criado_por`): só o dono
// os vê, usa, altera e exclui, e não aparecem para a seção.
import { PRIORIDADES } from './logic.js';
import { ancestrais } from './db.js';
import { falha, h, permit, texto } from './helpers.js';
import { empresaAtual } from './empresa.js';

export const TAREFAS_POR_MODELO = 40;

export function rotasModelos(app, { db, q, q1, run, agoraISO }) {
  /** Seções cujos modelos a pessoa vê: a dela e as acima. Sem seção (Administrador da empresa): todas. */
  const secoesVisiveis = async (user) => {
    if (!user.secao_id) return null;
    return [user.secao_id, ...(await ancestrais(db, user.secao_id))];
  };
  /** Os modelos da seção (nas seções `ids`; todas se nulo) e os pessoais de `usuarioId`. */
  const carregar = async (ids, usuarioId) => {
    const daSecao = ids ? `m.secao_id in (${ids.map(() => '?').join(',') || 'null'}) and ` : '';
    const modelos = await q(`select m.id, m.secao_id, m.nome, m.titulo, m.detalhe, m.prioridade, m.criado_em, m.criado_por, m.pessoal, s.sigla as secao_sigla
      from acao_modelos m join secoes s on s.id = m.secao_id
      where ((m.pessoal = 0 and ${daSecao}s.empresa_id = ?) or (m.pessoal = 1 and m.criado_por = ? and s.empresa_id = ?)) order by m.nome, m.id`,
    ...(ids || []), empresaAtual(), usuarioId ?? 0, empresaAtual());
    if (!modelos.length) return [];
    const tarefas = await q(`select t.modelo_id, t.texto from acao_modelo_tarefas t where t.modelo_id in (${modelos.map(() => '?').join(',')}) order by t.ordem, t.id`, ...modelos.map((m) => m.id));
    return modelos.map((m) => ({ ...m, pessoal: !!Number(m.pessoal), tarefas: tarefas.filter((t) => t.modelo_id === m.id).map((t) => t.texto) }));
  };
  const comMarcas = (user, m) => ({ ...m, pode_gerir: m.pessoal ? m.criado_por === user.id : user.perfil === 'administrador' || (user.perfil === 'chefe' && user.secao_id === m.secao_id) });

  /** Lê e confere o corpo: nome, título, detalhe, prioridade e tarefas (só texto). */
  const lerCorpo = (b) => {
    const nome = texto(b.nome, 80);
    if (!nome) throw falha(400, 'Dê um nome ao modelo.');
    const titulo = texto(b.titulo, 140);
    if (!titulo) throw falha(400, 'Informe o título que as ações criadas por este modelo vão ter.');
    if (b.tarefas !== undefined && !Array.isArray(b.tarefas)) throw falha(400, 'Informe as tarefas como uma lista.');
    const tarefas = (b.tarefas || []).map((t) => texto(t, 200)).filter(Boolean);
    if (tarefas.length > TAREFAS_POR_MODELO) throw falha(400, `Um modelo leva até ${TAREFAS_POR_MODELO} tarefas.`);
    return { nome, titulo, detalhe: texto(b.detalhe, 2000) || null, prioridade: PRIORIDADES.includes(b.prioridade) ? b.prioridade : 'media', tarefas };
  };
  /** O nome é único entre os modelos da seção ou, se for pessoal, entre os da própria pessoa. */
  const nomeLivre = async (user, secaoId, pessoal, nome, exceto = 0) => {
    const igual = pessoal
      ? await q1('select id from acao_modelos where pessoal = 1 and criado_por = ? and lower(nome) = lower(?) and id <> ?', user.id, nome, exceto)
      : await q1('select id from acao_modelos where pessoal = 0 and secao_id = ? and lower(nome) = lower(?) and id <> ?', secaoId, nome, exceto);
    if (igual) throw falha(409, pessoal ? 'Você já tem um modelo pessoal com esse nome. Escolha outro nome.' : 'Já existe um modelo com esse nome na sua seção. Escolha outro nome.');
  };
  const secaoDeQuemGrava = async (user, b) => {
    const secaoId = user.secao_id || Number(b.secao_id);
    if (!secaoId || !(await q1('select id from secoes where id = ? and ativa = 1 and empresa_id = ?', secaoId, empresaAtual()))) {
      throw falha(400, 'Escolha a seção do modelo.');
    }
    return secaoId;
  };
  const gravarTarefas = async (modeloId, tarefas) => {
    await run('delete from acao_modelo_tarefas where modelo_id = ?', modeloId);
    for (const [i, t] of tarefas.entries()) await run('insert into acao_modelo_tarefas (modelo_id, texto, ordem) values (?,?,?)', modeloId, t, i + 1);
  };
  /** Cria o modelo (com as tarefas) e devolve o id. */
  const criar = async (user, secaoId, c, pessoal) => {
    await nomeLivre(user, secaoId, pessoal, c.nome);
    return db.transaction(async () => {
      const id = (await run('insert into acao_modelos (secao_id, nome, titulo, detalhe, prioridade, criado_em, criado_por, pessoal) values (?,?,?,?,?,?,?,?)',
        secaoId, c.nome, c.titulo, c.detalhe, c.prioridade, agoraISO(), user.id, pessoal ? 1 : 0)).lastInsertRowid;
      await gravarTarefas(id, c.tarefas);
      return id;
    });
  };
  const doModelo = async (user, id) => {
    const m = (await carregar(await secoesVisiveis(user), user.id)).find((x) => x.id === id);
    if (!m) throw falha(404, 'Modelo não encontrado.');
    return m;
  };

  app.get('/api/modelos-acao', permit('chefe', 'membro', 'administrador'), h(async (req) => (await carregar(await secoesVisiveis(req.user), req.user.id)).map((m) => comMarcas(req.user, m))));

  // `escopo`: 'pessoal' (só do dono) ou 'secao' (da seção, só chefe e Administrador). O membro só tem modelos pessoais.
  app.post('/api/modelos-acao', permit('chefe', 'membro', 'administrador'), h(async (req, res) => {
    const c = lerCorpo(req.body || {});
    const pessoal = req.body?.escopo === 'pessoal';
    if (!pessoal && req.user.perfil === 'membro') throw falha(403, 'Só o chefe da seção cria modelos da seção. Crie um modelo pessoal.');
    const secaoId = await secaoDeQuemGrava(req.user, req.body || {});
    const id = await criar(req.user, secaoId, c, pessoal);
    res.status(201);
    return comMarcas(req.user, (await carregar(null, req.user.id)).find((x) => x.id === id));
  }));

  app.put('/api/modelos-acao/:id', permit('chefe', 'membro', 'administrador'), h(async (req) => {
    const m = await doModelo(req.user, Number(req.params.id));
    if (!comMarcas(req.user, m).pode_gerir) throw falha(403, 'Só o chefe da seção que criou o modelo pode alterá-lo.');
    const c = lerCorpo(req.body || {});
    await nomeLivre(req.user, m.secao_id, m.pessoal, c.nome, m.id);
    await db.transaction(async () => {
      await run('update acao_modelos set nome = ?, titulo = ?, detalhe = ?, prioridade = ? where id = ?', c.nome, c.titulo, c.detalhe, c.prioridade, m.id);
      await gravarTarefas(m.id, c.tarefas);
    });
    return comMarcas(req.user, await doModelo(req.user, m.id));
  }));

  app.delete('/api/modelos-acao/:id', permit('chefe', 'membro', 'administrador'), h(async (req) => {
    const m = await doModelo(req.user, Number(req.params.id));
    if (!comMarcas(req.user, m).pode_gerir) throw falha(403, 'Só o chefe da seção que criou o modelo pode excluí-lo.');
    await db.transaction(async () => {
      await run('delete from acao_modelo_tarefas where modelo_id = ?', m.id);
      await run('delete from acao_modelos where id = ?', m.id);
    });
    return { ok: true, id: m.id };
  }));
}
