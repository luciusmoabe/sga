import { FREQUENCIAS, HORA_PADRAO, INTERVALOS_REUNIAO, LIMITE_COMBINADOS, addDays, agora, br, cicloDe, ehDiaReuniao, ehISO, parseISO, refReuniao, reuniaoSeguinte } from './logic.js';
import { arvoresDosCentros, cartoesReuniao, falha, h, json, permit, permitConfiguracao, permitGestaoOuConfiguracao, texto } from './helpers.js';
import { registrosReuniao } from './reuniao-registros.js';
import { empresaAtual } from './empresa.js';
import { TIPOS_OPCIONAIS, completarVocabulario, todasAs, validarVocabulario } from '../public/js/vocabulario.js';

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const PRIO = { alta: 'alta', media: 'média', baixa: 'baixa' };

export function rotasReunioes(app, { db, q, q1, run, hoje, agoraISO, criarDiretriz, cfg, vocabularioAtual }) {
  const gestao = permit('diretor', 'apoio', 'administrador');
  const fmt = (r) => (r ? { ...r, combinados_snapshot: json(r.combinados_snapshot, []) } : null);
  const avisoLimite = async () => {
    const n = (await q1('select count(*) n from combinados where ativo = 1 and arquivado = 0 and empresa_id = ?', empresaAtual()))?.n ?? 0;
    return n > LIMITE_COMBINADOS
      ? `Há ${n} combinados ativos. Recomendamos de 5 a ${LIMITE_COMBINADOS} para que a abertura da reunião continue rápida.`
      : null;
  };
  /** Lê dia e hora da reunião a partir da config salva, com fallback para os padrões. */
  const cfgAoVivo = async () => {
    const c = await cfg();
    const { intervalo, proxima } = cicloDe(c);
    return {
      dia: c.reuniao_dia != null ? Number(c.reuniao_dia) : 2,
      hora: c.reuniao_hora || HORA_PADRAO,
      intervalo,
      proxima,
    };
  };

  // Serializa abertura/reabertura e mutações da reunião entre instâncias.
  // A trava de linha também coordena decisões de prazo feitas em app.js.
  const travarCiclo = async () => {
    if (db.isPg) await q1('select pg_advisory_xact_lock(7319, 2)');
  };
  const comReuniao = (id, fn) => db.transaction(async () => {
    await travarCiclo();
    const r = await q1(`select * from reunioes where id = ? and empresa_id = ?${db.isPg ? ' for update' : ''}`, Number(id), empresaAtual());
    if (!r) throw falha(404, 'Reunião não encontrada.');
    return fn(r);
  });
  const { complemento, registrarVersao } = registrosReuniao(app, { q, q1, run, agoraISO, comReuniao });

  // ---------- Combinados da reunião ----------
  app.get('/api/combinados', h(async (req) => {
    const gere = !['chefe', 'membro'].includes(req.user.perfil);
    const inativos = gere && req.query.todos === '1';
    const arquivados = gere && req.query.arquivados === '1';
    const itens = (await q(
      `select * from combinados where empresa_id = ? ${arquivados ? '' : 'and arquivado = 0'} ${inativos || arquivados ? '' : 'and ativo = 1'} order by arquivado, ordem, id`, empresaAtual(),
    )).map((c) => ({ ...c, ativo: !!c.ativo, arquivado: !!c.arquivado }));
    const ativosRow = await q1('select count(*) n from combinados where ativo = 1 and arquivado = 0 and empresa_id = ?', empresaAtual());
    return { itens, ativos: ativosRow?.n ?? 0, limite: LIMITE_COMBINADOS, aviso: await avisoLimite() };
  }));

  app.post('/api/combinados', gestao, h(async (req, res) => {
    const t = texto(req.body?.texto, 240);
    if (!t) throw falha(400, 'Escreva o combinado.');
    const ordem = ((await q1('select coalesce(max(ordem), 0) + 1 o from combinados where empresa_id = ?', empresaAtual()))?.o) ?? 1;
    const id = (await run('insert into combinados (texto, ordem, ativo, arquivado, criado_por, criado_em, alterado_em, empresa_id) values (?,?,?,?,?,?,?,?)',
      t, ordem, 1, 0, req.user.id, agoraISO(), agoraISO(), empresaAtual())).lastInsertRowid;
    res.status(201);
    return { combinado: await q1('select * from combinados where id = ? and empresa_id = ?', id, empresaAtual()), aviso: await avisoLimite() };
  }));

  app.patch('/api/combinados/:id', gestao, h(async (req) => {
    const id = Number(req.params.id);
    const c = await q1('select * from combinados where id = ? and empresa_id = ?', id, empresaAtual());
    if (!c) throw falha(404, 'Combinado não encontrado.');
    const b = req.body || {};
    if ('texto' in b) {
      const t = texto(b.texto, 240);
      if (!t) throw falha(400, 'O combinado não pode ficar vazio.');
      await run('update combinados set texto = ? where id = ? and empresa_id = ?', t, id, empresaAtual());
    }
    if ('ativo' in b) await run('update combinados set ativo = ? where id = ? and empresa_id = ?', b.ativo ? 1 : 0, id, empresaAtual());
    if ('arquivado' in b) await run('update combinados set arquivado = ?, ativo = case when ? = 1 then 0 else ativo end where id = ? and empresa_id = ?', b.arquivado ? 1 : 0, b.arquivado ? 1 : 0, id, empresaAtual());
    if (b.mover === 'cima' || b.mover === 'baixo') {
      const lista = await q('select id from combinados where arquivado = 0 and empresa_id = ? order by ordem, id', empresaAtual());
      for (let i = 0; i < lista.length; i++) {
        await run('update combinados set ordem = ? where id = ? and empresa_id = ?', i + 1, lista[i].id, empresaAtual());
      }
      const i = lista.findIndex((r) => r.id === id);
      const j = b.mover === 'cima' ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < lista.length) {
        await run('update combinados set ordem = ? where id = ? and empresa_id = ?', j + 1, id, empresaAtual());
        await run('update combinados set ordem = ? where id = ? and empresa_id = ?', i + 1, lista[j].id, empresaAtual());
      }
    }
    await run('update combinados set alterado_em = ? where id = ? and empresa_id = ?', agoraISO(), id, empresaAtual());
    const novo = await q1('select * from combinados where id = ? and empresa_id = ?', id, empresaAtual());
    return { combinado: { ...novo, ativo: !!novo.ativo, arquivado: !!novo.arquivado }, aviso: await avisoLimite() };
  }));

  app.get('/api/config', h(async () => await cfg()));
  app.put('/api/config', permitGestaoOuConfiguracao, h(async (req) => {
    const f = req.body?.combinados_frequencia;
    if (!FREQUENCIAS.includes(f)) throw falha(400, 'Escolha quando os combinados aparecem: sempre, na primeira reunião do mês ou quando mudarem.');
    const valores = [['combinados_frequencia', f]];
    if (req.body?.reuniao_dia != null) {
      const valor = req.body.reuniao_dia;
      const dia = Number(valor);
      if (!['string', 'number'].includes(typeof valor) || String(valor).trim() === '' || !Number.isInteger(dia) || dia < 0 || dia > 6) {
        throw falha(400, 'O dia da reunião deve ser um número entre 0 (domingo) e 6 (sábado).');
      }
      valores.push(['reuniao_dia', String(dia)]);
    }
    if (req.body?.reuniao_hora != null) {
      const hora = String(req.body.reuniao_hora).trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw falha(400, 'O horário da reunião deve estar no formato HH:MM (ex.: 10:00).');
      valores.push(['reuniao_hora', hora]);
    }
    if (req.body?.reuniao_intervalo != null) {
      const intervalo = Number(req.body.reuniao_intervalo);
      if (!INTERVALOS_REUNIAO.includes(intervalo)) throw falha(400, 'A reunião é semanal (7 dias) ou quinzenal (14 dias).');
      valores.push(['reuniao_intervalo', String(intervalo)]);
    }
    // Data da próxima reunião: a série passa a contar dela (as seguintes vêm a cada 7 ou 14 dias, no dia da semana configurado).
    // `null` ou texto vazio desfaz a alteração e volta ao dia da semana configurado.
    const apagarProxima = req.body && 'reuniao_proxima' in req.body && (req.body.reuniao_proxima === null || req.body.reuniao_proxima === '');
    if (req.body?.reuniao_proxima) {
      const d = req.body.reuniao_proxima;
      if (!ehISO(d)) throw falha(400, 'Informe a data da próxima reunião (AAAA-MM-DD).');
      if (d < hoje()) throw falha(400, 'A data da próxima reunião não pode ser anterior a hoje.');
      const aberta = await q1(`select 1 as ok from reunioes where status = 'em_andamento' and empresa_id = ?`, empresaAtual());
      if (aberta) throw falha(409, 'Há uma reunião em andamento. Encerre-a antes de mudar a data da próxima.');
      valores.push(['reuniao_proxima', d]);
    }
    // Quinzenal precisa saber de que data contar: sem uma data marcada, a série começa na próxima reunião prevista.
    if (valores.some(([k, v]) => k === 'reuniao_intervalo' && v === '14') && !valores.some(([k]) => k === 'reuniao_proxima') && !apagarProxima) {
      const atual = await cfgAoVivo();
      if (!atual.proxima) valores.push(['reuniao_proxima', refReuniao(agora(), { dia: valores.find(([k]) => k === 'reuniao_dia') ? Number(valores.find(([k]) => k === 'reuniao_dia')[1]) : atual.dia, horaCorte: 12 })]);
    }
    return db.transaction(async () => {
      // Ordem fixa das chaves para serializar mudanças concorrentes no PostgreSQL.
      if (apagarProxima) await run(`delete from config where chave = 'reuniao_proxima' and empresa_id = ?`, empresaAtual());
      for (const [chave, valor] of valores) {
        await run('insert into config (chave, valor, empresa_id) values (?, ?, ?) on conflict(empresa_id, chave) do update set valor = excluded.valor', chave, valor, empresaAtual());
      }
      return cfg();
    });
  }));

  // Nomes dos tipos de unidade e do topo, próprios de cada empresa (o Diretor e o Administrador editam em Configuração).
  app.put('/api/config/vocabulario', permitConfiguracao, h(async (req) => {
    let v;
    try { v = validarVocabulario(req.body?.vocabulario); } catch (e) { throw falha(400, e.message); }
    // Não dá para reduzir os níveis abaixo da profundidade que a árvore já tem.
    const todas = await q('select id, pai_id from secoes where empresa_id = ?', empresaAtual());
    const paiDe = new Map(todas.map((s) => [s.id, s.pai_id]));
    const fundura = (id) => { let n = 1; for (let p = paiDe.get(id); p; p = paiDe.get(p)) n++; return n; };
    const atual = Math.max(0, ...todas.map((s) => fundura(s.id)));
    if (v.niveis < atual) throw falha(409, `A estrutura atual tem ${atual} níveis. Reorganize as unidades antes de limitar a ${v.niveis}.`);
    // Não dá para deixar de usar um tipo que ainda tem unidade ativa: ela ficaria escondida das telas.
    for (const tipo of TIPOS_OPCIONAIS) {
      if (v.tipos[tipo].usa) continue;
      const n = (await q1('select count(*) n from secoes where tipo = ? and ativa = 1 and empresa_id = ?', tipo, empresaAtual())).n;
      if (Number(n) > 0) throw falha(409, `Há ${n} unidade(s) ativa(s) do tipo "${v.tipos[tipo].singular}". Desative-as antes de deixar de usar este tipo.`);
    }
    await run('insert into config (chave, valor, empresa_id) values (?, ?, ?) on conflict(empresa_id, chave) do update set valor = excluded.valor',
      'vocabulario', JSON.stringify(v), empresaAtual());
    return { vocabulario: completarVocabulario(v) };
  }));

  // ---------- Reunião ----------
  const mostrarCombinados = async () => {
    const configObj = await cfg();
    const freq = configObj.combinados_frequencia || 'sempre';
    if (freq === 'sempre') return true;
    const ultima = await q1('select iniciada_em from reunioes where empresa_id = ? order by iniciada_em desc limit 1', empresaAtual());
    if (freq === 'primeira_do_mes') return !(await q1('select 1 from reunioes where substr(data, 1, 7) = ? and empresa_id = ?', hoje().slice(0, 7), empresaAtual()));
    const alterado = (await q1('select max(alterado_em) m from combinados where empresa_id = ?', empresaAtual()))?.m;
    return !ultima || (alterado && alterado > ultima.iniciada_em);
  };

  app.post('/api/reunioes/iniciar', gestao, h(async (req, res) => {
    return db.transaction(async () => {
      await travarCiclo();
      const aberta = await q1(`select * from reunioes where status = 'em_andamento' and empresa_id = ? order by id desc limit 1`, empresaAtual());
      if (aberta) return { reuniao: fmt(aberta), retomada: true, mostrar_combinados: false };
      const mostrar = await mostrarCombinados();
      const snapshot = await q('select id, texto, ordem from combinados where ativo = 1 and arquivado = 0 and empresa_id = ? order by ordem, id', empresaAtual());
      const { dia, intervalo, proxima } = await cfgAoVivo();
      // Iniciada no próprio dia da reunião, ela trata das atualizações de hoje, mesmo depois do corte do meio-dia
      // (que só serve para o painel virar para a semana seguinte). Em outro dia, vale a próxima reunião.
      // Numa semana sem reunião (quinzenal), "hoje" não é dia de reunião: vale a próxima da série.
      const semana = refReuniao(agora(), { dia, intervalo, proxima, horaCorte: 24 });
      const id = (await run(
        `insert into reunioes (data, semana, iniciada_em, status, combinados_snapshot, criada_por, empresa_id) values (?,?,?,?,?,?,?)`,
        hoje(), semana, agoraISO(), 'em_andamento', JSON.stringify(snapshot), req.user.id, empresaAtual(),
      )).lastInsertRowid;
      res.status(201);
      return { reuniao: fmt(await q1('select * from reunioes where id = ? and empresa_id = ?', id, empresaAtual())), retomada: false, mostrar_combinados: mostrar };
    });
  }));

  app.get('/api/reunioes', h(async (req) => {
    const gere = !['chefe', 'membro'].includes(req.user.perfil);
    return await q(
      `select r.id, r.data, r.semana, r.status, r.iniciada_em, r.encerrada_em, r.enviada_em,
         (select count(*) from decisoes d where d.reuniao_id = r.id) decisoes,
         (select count(*) from diretrizes g where g.reuniao_id = r.id and g.empresa_id = r.empresa_id) novas_acoes,
         (select count(*) from reuniao_informacoes i where i.reuniao_id = r.id) informacoes,
         (select count(*) from reuniao_participantes p where p.reuniao_id = r.id) participantes
       from reunioes r where r.empresa_id = ? ${gere ? '' : `and r.status = 'enviada'`} order by r.data desc, r.id desc limit 40`, empresaAtual(),
    );
  }));

  const reuniaoOuErro = async (id) => {
    const r = await q1('select * from reunioes where id = ? and empresa_id = ?', Number(id), empresaAtual());
    if (!r) throw falha(404, 'Reunião não encontrada.');
    return r;
  };
  const emAndamento = (r) => {
    if (r.status !== 'em_andamento') throw falha(409, 'Esta reunião já foi encerrada.');
  };

  app.get('/api/reunioes/:id', h(async (req) => {
    const r = await reuniaoOuErro(req.params.id);
    if (['chefe', 'membro'].includes(req.user.perfil)) {
      if (r.status !== 'enviada') throw falha(404, 'Reunião não encontrada.');
      return { id: r.id, data: r.data, semana: r.semana, status: r.status, enviada_em: r.enviada_em, ata_texto: r.ata_texto, combinados_snapshot: json(r.combinados_snapshot, []), ...await complemento(req.user, r) };
    }
    return {
      ...fmt(r),
      ...await complemento(req.user, r),
      decisoes: await q(`select d.*, s.sigla secao_sigla, s.nome secao_nome from decisoes d left join secoes s on s.id = d.secao_id where d.reuniao_id = ? order by d.id`, r.id),
      novas_acoes: await q(`select g.*, (select count(*) from acoes a where a.diretriz_id = g.id and a.empresa_id = g.empresa_id) total_acoes from diretrizes g where g.reuniao_id = ? and g.empresa_id = ? order by g.id`, r.id, empresaAtual()),
      pedidos_decididos: await q(
        `select p.*, a.titulo acao_titulo, s.sigla secao_sigla from pedidos_prazo p join acoes a on a.id = p.acao_id join secoes s on s.id = a.secao_id where p.reuniao_id = ? and (a.interna = 0 or a.compartilhada = 1) order by p.decidido_em`, r.id),
    };
  }));

  app.get('/api/reunioes/:id/cartoes', gestao, h(async (req) => {
    const r = await reuniaoOuErro(req.params.id);
    return { reuniao: fmt(r), cartoes: await cartoesReuniao(db, r.semana, hoje()) };
  }));

  app.post('/api/reunioes/:id/decisoes', gestao, h(async (req, res) => {
    return comReuniao(req.params.id, async (r) => {
      emAndamento(r);
      const t = texto(req.body?.texto, 600);
      if (!t) throw falha(400, 'Escreva a decisão.');
      let secaoId = null;
      if (req.body?.secao_id) {
        secaoId = (await q1('select id from secoes where id = ? and empresa_id = ?', Number(req.body.secao_id), empresaAtual()))?.id;
        if (!secaoId) throw falha(400, 'Seção inválida.');
      }
      await run('insert into decisoes (reuniao_id, secao_id, texto, criada_em, criada_por) values (?,?,?,?,?)', r.id, secaoId, t, agoraISO(), req.user.id);
      res.status(201);
      return { ok: true };
    });
  }));
  app.patch('/api/reunioes/:id/decisoes/:decisaoId', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      emAndamento(r);
      const t = texto(req.body?.texto, 600);
      if (!t) throw falha(400, 'Escreva a decisão.');
      const d = await q1('select id from decisoes where id = ? and reuniao_id = ?', Number(req.params.decisaoId), r.id);
      if (!d) throw falha(404, 'Decisão não encontrada.');
      await run('update decisoes set texto = ? where id = ?', t, d.id);
      return { ok: true };
    });
  }));
  app.delete('/api/reunioes/:id/decisoes/:decisaoId', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      emAndamento(r);
      await run('delete from decisoes where id = ? and reuniao_id = ?', Number(req.params.decisaoId), r.id);
      return { ok: true };
    });
  }));

  app.post('/api/reunioes/:id/acoes', gestao, h(async (req, res) => {
    const resultado = await criarDiretriz(req.user, req.body || {}, Number(req.params.id));
    res.status(201);
    return resultado;
  }));

  async function gerarAta(r) {
    const { dia, hora } = await cfgAoVivo();
    const d = parseISO(r.data);
    const linhas = [`ATA DA REUNIÃO SEMANAL — ${br(r.data)} (${DIAS[d.getUTCDay()]})`, ''];
    if (r.data !== r.semana) linhas.push(`Data prevista / referência semanal: ${br(r.semana)}. Reunião ${r.data < r.semana ? 'antecipada' : 'realizada após a data prevista'} para ${br(r.data)}.`, '');
    const presentes = await q('select nome, secao_nome from reuniao_participantes where reuniao_id = ? order by ordem, usuario_id', r.id);
    linhas.push('Participantes:');
    if (presentes.length) presentes.forEach((p) => linhas.push(`- ${p.nome}${p.secao_nome ? ` (${p.secao_nome})` : ''}`));
    else linhas.push('- Presença não registrada.');
    linhas.push('');
    const informacoes = await q('select texto from reuniao_informacoes where reuniao_id = ? order by id', r.id);
    // Os combinados vigentes já ficam guardados em `combinados_snapshot` e aparecem à parte na tela da
    // reunião; não entram no texto da ata para não duplicar o que já está registrado ali.
    const dec = await q(`select d.texto, s.sigla from decisoes d left join secoes s on s.id = d.secao_id where d.reuniao_id = ? order by d.id`, r.id);
    linhas.push('Decisões:');
    if (dec.length) dec.forEach((x) => linhas.push(`- [${x.sigla || 'Geral'}] ${x.texto}`));
    else linhas.push('- Nenhuma decisão registrada.');
    linhas.push('');
    const novas = await q(`select g.*, (select count(*) from acoes a where a.diretriz_id = g.id and a.empresa_id = g.empresa_id) n from diretrizes g where g.reuniao_id = ? and g.empresa_id = ? order by g.id`, r.id, empresaAtual());
    linhas.push('Novas ações:');
    if (novas.length) {
      for (const g of novas) {
        let alvo;
        if (g.destino === 'todos') {
          alvo = todasAs(await vocabularioAtual(), 'centro');
        } else {
          const secoesAcao = await q(`select s.sigla from acoes a join secoes s on s.id = a.secao_id where a.diretriz_id = ? and a.empresa_id = ?`, g.id, empresaAtual());
          alvo = secoesAcao.map((s) => s.sigla).join(', ');
        }
        linhas.push(`- [${alvo}] ${g.titulo} — prazo ${br(g.prazo)} — prioridade ${PRIO[g.prioridade] || g.prioridade}`);
      }
    } else linhas.push('- Nenhuma ação nova.');
    linhas.push('');
    linhas.push('Informes:');
    if (informacoes.length) informacoes.forEach(i => linhas.push(`- ${i.texto}`));
    else linhas.push('- Nenhum informe registrado.');
    linhas.push('');
    const ped = await q(`select p.*, a.titulo, s.sigla from pedidos_prazo p join acoes a on a.id = p.acao_id join secoes s on s.id = a.secao_id where p.reuniao_id = ? and (a.interna = 0 or a.compartilhada = 1) order by p.decidido_em`, r.id);
    if (ped.length) {
      linhas.push('Pedidos de novo prazo decididos:');
      ped.forEach((p) => linhas.push(`- [${p.sigla}] "${p.titulo}": novo prazo ${br(p.novo_prazo)} ${p.status === 'aprovado' ? 'aprovado' : 'recusado'}.`));
      linhas.push('');
    }
    // Impedimentos críticos ainda abertos (só de ações visíveis ao Diretor e de seções que aparecem na reunião):
    // ficam registrados na ata para a próxima reunião.
    const naReuniao = new Set([...(await arvoresDosCentros(db, { reuniao: true })).values()].flat());
    const criticos = (await q(`select i.descricao, i.apoio, a.titulo, a.secao_id, s.sigla from impedimentos i join acoes a on a.id = i.acao_id
      join secoes s on s.id = a.secao_id where i.resolvido_em is null and i.critico = 1 and a.status != 'concluida' and a.empresa_id = ?
        and a.arquivada = 0 and a.encerrada = 0 and (a.interna = 0 or a.compartilhada = 1) order by s.ordem, s.id, i.id`, empresaAtual()))
      .filter((c) => naReuniao.has(c.secao_id));
    if (criticos.length) {
      linhas.push('Impedimentos críticos em aberto:');
      criticos.forEach((c) => linhas.push(`- [${c.sigla}] "${c.titulo}": ${c.descricao}${c.apoio ? ` (apoio solicitado: ${c.apoio})` : ''}`));
      linhas.push('');
    }
    const { dia: diaAta, intervalo: intAta, proxima: proxAta } = await cfgAoVivo();
    // Se a data da próxima reunião já foi marcada (depois desta), ela vale; senão, segue a periodicidade.
    const proximaData = proxAta && proxAta > r.semana ? proxAta : reuniaoSeguinte(r.semana, { dia: diaAta, intervalo: intAta });
    linhas.push(`Próxima reunião: ${DIAS[dia]}, ${br(proximaData)}, às ${hora}.`);
    return linhas.join('\n');
  }

  app.post('/api/reunioes/:id/encerrar', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      emAndamento(r);
      // A ata diz quem participou: sem a presença registrada, a reunião não se encerra.
      if (!(await q1('select 1 as ok from reuniao_participantes where reuniao_id = ?', r.id))) throw falha(422, 'Registre a presença antes de encerrar: marque quem participou da reunião.');
      const ataTexto = await gerarAta(r);
      await run(`update reunioes set status = 'rascunho', encerrada_em = ?, ata_texto = ? where id = ? and empresa_id = ?`, agoraISO(), ataTexto, r.id, empresaAtual());
      // As ações que estavam nos cartões foram apresentadas: título e detalhamento não mudam mais e elas não são
      // excluídas (o prazo continua podendo mudar). Guarda a data da primeira reunião; reabrir e encerrar de novo não altera.
      const apresentadas = (await cartoesReuniao(db, r.semana, hoje())).flatMap((c) => c.acoes.map((a) => a.id));
      for (let i = 0; i < apresentadas.length; i += 500) {
        const lote = apresentadas.slice(i, i + 500);
        await run(`update acoes set apresentada_em = ? where apresentada_em is null and empresa_id = ? and id in (${lote.map(() => '?').join(',')})`, r.data, empresaAtual(), ...lote);
      }
      return fmt(await q1('select * from reunioes where id = ? and empresa_id = ?', r.id, empresaAtual()));
    });
  }));
  app.post('/api/reunioes/:id/reabrir', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      if (r.status !== 'rascunho') throw falha(409, 'Só é possível reabrir uma reunião cuja ata ainda está em rascunho.');
      if (await q1(`select 1 from reunioes where status = 'em_andamento' and empresa_id = ?`, empresaAtual())) throw falha(409, 'Já existe outra reunião em andamento.');
      await run(`update reunioes set status = 'em_andamento', encerrada_em = null where id = ? and empresa_id = ?`, r.id, empresaAtual());
      return fmt(await q1('select * from reunioes where id = ? and empresa_id = ?', r.id, empresaAtual()));
    });
  }));
  app.put('/api/reunioes/:id/ata', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      if (r.status === 'em_andamento') throw falha(409, 'A ata só existe depois que a reunião é encerrada.');
      const t = texto(req.body?.ata_texto, 20000);
      if (!t) throw falha(400, 'A ata não pode ficar vazia.');
      if (req.body?.ata_base !== undefined && req.body.ata_base !== r.ata_texto) throw falha(409, 'A ata foi alterada por outra pessoa. Recarregue antes de salvar.');
      if (r.status === 'enviada' && t !== r.ata_texto) {
        if (!(await q1('select id from ata_revisoes where reuniao_id = ? limit 1', r.id))) await registrarVersao(r, req.user, r.ata_texto);
        await registrarVersao(r, req.user, t);
      }
      await run('update reunioes set ata_texto = ? where id = ? and empresa_id = ?', t, r.id, empresaAtual());
      return fmt(await q1('select * from reunioes where id = ? and empresa_id = ?', r.id, empresaAtual()));
    });
  }));
  // Exclui a reunião e a ata. Ações criadas na reunião permanecem: só perdem o vínculo com ela.
  app.delete('/api/reunioes/:id', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      if (r.status === 'em_andamento') {
        if (req.body?.excluir_teste !== true) throw falha(409, 'Encerre a reunião antes de excluir a ata.');
        for (const tabela of ['decisoes', 'diretrizes', 'pedidos_prazo', 'ata_sugestoes', 'ata_revisoes', 'reuniao_informacoes', 'reuniao_participantes']) {
          if (await q1(`select 1 /*global*/ from ${tabela} where reuniao_id = ? limit 1`, r.id)) throw falha(409, 'Esta reunião possui registros e não pode ser excluída como teste. Encerre a reunião para revisar a ata.');
        }
        if (r.ata_texto?.trim()) throw falha(409, 'Esta reunião já possui texto de ata e não pode ser excluída como teste.');
      }
      await run('delete from decisoes where reuniao_id = ?', r.id);
      for (const tabela of ['ata_sugestoes', 'ata_revisoes', 'reuniao_informacoes', 'reuniao_participantes']) await run(`delete from ${tabela} where reuniao_id = ?`, r.id);
      await run('update diretrizes set reuniao_id = null where reuniao_id = ? and empresa_id = ?', r.id, empresaAtual());
      await run('update pedidos_prazo set reuniao_id = null where reuniao_id = ?', r.id);
      await run('delete from reunioes where id = ? and empresa_id = ?', r.id, empresaAtual());
      return { ok: true, id: r.id };
    });
  }));
  app.post('/api/reunioes/:id/enviar-ata', gestao, h(async (req) => {
    return comReuniao(req.params.id, async (r) => {
      if (r.status !== 'rascunho') throw falha(409, 'A ata precisa estar em rascunho para ser enviada.');
      // Protótipo: não há envio de e-mail. A ata passa a ficar visível aos chefes na tela "Atas".
      await registrarVersao(r, req.user, r.ata_texto);
      await run(`update reunioes set status = 'enviada', enviada_em = ? where id = ? and empresa_id = ?`, agoraISO(), r.id, empresaAtual());
      return fmt(await q1('select * from reunioes where id = ? and empresa_id = ?', r.id, empresaAtual()));
    });
  }));
}
