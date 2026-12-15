// Estrutura da organização: seções em árvore e cadastro de usuários e acessos.
import { subarvore, nivel } from './db.js';
import { DIRETORIA_ADJUNTA, TAM_SENHA, TIPOS_SECAO } from './logic.js';

const SEM_CHEFE = 'A Diretoria Adjunta não tem chefe: quem faz parte dela é Administrador, cadastrado pelo servidor.';
import { falha, h, marks, permit, permitConfiguracao, temAcessoConfiguracao, texto } from './helpers.js';
import { empresaAtual } from './empresa.js';
import { oTipo, usaTipo } from '../public/js/vocabulario.js';

const NAO_USADO = 'Esta empresa não usa este tipo de unidade. Escolha outro tipo ou ative-o em Configuração, "Nomes das unidades".';
import { editarHierarquia, excluirCadastro } from './crud-cadastros.js';
import { administradorAuth, cadastrarChefe } from './cadastro-chefes.js';

export function rotasEstrutura(app, { db, q, q1, run, agoraISO, auth, adminAuth, vocabularioAtual }) {
  // ---------- Seções (estrutura em árvore) ----------
  const listaSecoes = async (user, { todas = false } = {}) => {
    let rows = await q(`select s.*, u.nome as chefe_nome from secoes s left join usuarios u on u.id = s.chefe_id where s.empresa_id = ? order by s.ordem, s.id`, empresaAtual());
    if (['chefe', 'membro'].includes(user.perfil) && !todas) {
      const ids = new Set(user.secao_id ? await subarvore(db, user.secao_id) : []);
      rows = rows.filter((r) => ids.has(r.id));
    }
    const porId = new Map(rows.map((r) => [r.id, r]));
    const nv = (r) => (r.pai_id && porId.has(r.pai_id) ? nv(porId.get(r.pai_id)) + 1 : 1);
    // A Diretoria Adjunta não tem chefe: a tela mostra os Administradores vinculados a ela.
    const membros = rows.some((r) => r.tipo === DIRETORIA_ADJUNTA)
      ? await q(`select id, nome, secao_id from usuarios where empresa_id = ? and perfil = 'administrador' and ativo = 1 and secao_id is not null order by nome`, empresaAtual())
      : [];
    return rows.map((r) => ({
      ...r, ativa: !!r.ativa, na_reuniao: !!r.na_reuniao, nivel: nv(r),
      ...(r.tipo === DIRETORIA_ADJUNTA ? { membros: membros.filter((m) => m.secao_id === r.id).map(({ id, nome }) => ({ id, nome })) } : {}),
    }));
  };
  // `?todas=1` (tela de Configuração) devolve a estrutura inteira a quem tem acesso a ela; os demais chefes veem só a própria árvore.
  app.get('/api/secoes', h(async (req) => await listaSecoes(req.user, { todas: req.query.todas === '1' && temAcessoConfiguracao(req.user) })));

  const validarChefe = async (chefeId) => {
    if (chefeId == null || chefeId === '') return null;
    const u = await q1('select * from usuarios where id = ? and ativo = 1 and perfil = ? and empresa_id = ?', Number(chefeId), 'chefe', empresaAtual());
    if (!u) throw falha(400, 'O chefe escolhido não existe ou não tem o perfil de chefe.');
    return u.id;
  };
  const atribuirChefe = async (secaoId, chefeId) => {
    const atual = (await q1('select chefe_id from secoes where id = ? and empresa_id = ?', secaoId, empresaAtual()))?.chefe_id;
    if (atual && atual !== chefeId) await run('update usuarios set secao_id = null where id = ? and secao_id = ? and empresa_id = ?', atual, secaoId, empresaAtual());
    if (chefeId) {
      await run('update secoes set chefe_id = null where chefe_id = ? and id != ? and empresa_id = ?', chefeId, secaoId, empresaAtual());
      await run('update usuarios set secao_id = ? where id = ? and empresa_id = ?', secaoId, chefeId, empresaAtual());
    }
    await run('update secoes set chefe_id = ? where id = ? and empresa_id = ?', chefeId, secaoId, empresaAtual());
  };

  app.post('/api/secoes', permitConfiguracao, h(async (req, res) => db.transaction(async () => {
    if (db.isPg) await db.prepare('select pg_advisory_xact_lock(7319, 2)').get();
    const b = req.body || {};
    const nome = texto(b.nome, 120);
    if (!nome) throw falha(400, 'Informe o nome da seção.');
    if (!TIPOS_SECAO.includes(b.tipo)) throw falha(400, 'Escolha o tipo da unidade.');
    if (!usaTipo(await vocabularioAtual(), b.tipo)) throw falha(400, NAO_USADO);
    if (b.tipo === DIRETORIA_ADJUNTA) {
      if (await q1('select id from secoes where tipo = ? and empresa_id = ?', DIRETORIA_ADJUNTA, empresaAtual())) throw falha(409, 'A Diretoria Adjunta já está cadastrada.');
      if (b.chefe_id) throw falha(400, SEM_CHEFE);
    }
    const voc = await vocabularioAtual();
    let pai = null;
    if (b.tipo === 'subsecao') {
      pai = await q1('select * from secoes where id = ? and ativa = 1 and empresa_id = ?', Number(b.pai_id), empresaAtual());
      if (!pai) throw falha(400, 'Escolha a seção à qual a subseção ficará ligada.');
    } else if (b.pai_id) {
      // Centro e Coordenação ficam no primeiro nível ou diretamente sob a Diretoria Adjunta; esta fica sempre no primeiro nível.
      if (b.tipo === DIRETORIA_ADJUNTA) throw falha(400, 'Este tipo de unidade fica no primeiro nível.');
      pai = await q1('select * from secoes where id = ? and ativa = 1 and empresa_id = ?', Number(b.pai_id), empresaAtual());
      if (!pai || pai.tipo !== DIRETORIA_ADJUNTA) throw falha(400, `Este tipo de unidade fica no primeiro nível ou diretamente sob ${oTipo(voc, DIRETORIA_ADJUNTA)}.`);
    }
    if (pai && await nivel(db, pai.id) + 1 > voc.niveis) throw falha(400, `A estrutura aceita até ${voc.niveis} níveis.`);
    const chefe = await validarChefe(b.chefe_id);
    const ordemRow = pai
      ? await q1('select coalesce(max(ordem), 0) + 1 o from secoes where pai_id = ? and empresa_id = ?', pai.id, empresaAtual())
      : await q1('select coalesce(max(ordem), 0) + 1 o from secoes where pai_id is null and empresa_id = ?', empresaAtual());
    const ordem = ordemRow?.o ?? 1;
    const id = (await run(
      'insert into secoes (nome, sigla, tipo, pai_id, ordem, na_reuniao, criada_em, empresa_id) values (?,?,?,?,?,?,?,?)',
      nome, texto(b.sigla, 12).toUpperCase() || null, b.tipo, pai?.id ?? null, ordem, b.na_reuniao === false ? 0 : 1, agoraISO(), empresaAtual(),
    )).lastInsertRowid;
    if (chefe) await atribuirChefe(id, chefe);
    res.status(201);
    return (await listaSecoes(req.user, { todas: true })).find((s) => s.id === id);
  })));

  app.patch('/api/secoes/:id', permitConfiguracao, h(async (req) => db.transaction(async () => {
    if (db.isPg) await db.prepare('select pg_advisory_xact_lock(7319, 2)').get();
    const id = Number(req.params.id);
    const s = await q1('select * from secoes where id = ? and empresa_id = ?', id, empresaAtual());
    if (!s) throw falha(404, 'Seção não encontrada.');
    const b = req.body || {};
    if ('tipo' in b || 'pai_id' in b) {
      if ('tipo' in b && b.tipo !== s.tipo && !usaTipo(await vocabularioAtual(), b.tipo)) throw falha(400, NAO_USADO);
      const voc = await vocabularioAtual();
      await editarHierarquia(db,id,b,{ niveis: voc.niveis, nomeAdjunta: oTipo(voc, DIRETORIA_ADJUNTA) });
      Object.assign(s, await q1('select * from secoes where id=? and empresa_id=?',id,empresaAtual()));
    }
    if ('nome' in b) {
      const nome = texto(b.nome, 120);
      if (!nome) throw falha(400, 'O nome da seção não pode ficar vazio.');
      await run('update secoes set nome = ? where id = ? and empresa_id = ?', nome, id, empresaAtual());
    }
    if ('sigla' in b) await run('update secoes set sigla = ? where id = ? and empresa_id = ?', texto(b.sigla, 12).toUpperCase() || null, id, empresaAtual());
    if ('na_reuniao' in b) {
      if (typeof b.na_reuniao !== 'boolean') throw falha(400, 'Informe se a seção aparece na reunião (sim ou não).');
      await run('update secoes set na_reuniao = ? where id = ? and empresa_id = ?', b.na_reuniao ? 1 : 0, id, empresaAtual());
    }
    if ('chefe_id' in b) {
      const chefe = await validarChefe(b.chefe_id);
      if (chefe && s.tipo === DIRETORIA_ADJUNTA) throw falha(400, SEM_CHEFE);
      await atribuirChefe(id, chefe);
    }
    if (b.mover === 'cima' || b.mover === 'baixo') {
      const irmas = s.pai_id == null
        ? await q('select id from secoes where pai_id is null and empresa_id = ? order by ordem, id', empresaAtual())
        : await q('select id from secoes where pai_id = ? and empresa_id = ? order by ordem, id', s.pai_id, empresaAtual());
      for (let i = 0; i < irmas.length; i++) {
        await run('update secoes set ordem = ? where id = ? and empresa_id = ?', i + 1, irmas[i].id, empresaAtual());
      }
      const i = irmas.findIndex((r) => r.id === id);
      const j = b.mover === 'cima' ? i - 1 : i + 1;
      if (j >= 0 && j < irmas.length) {
        await run('update secoes set ordem = ? where id = ? and empresa_id = ?', j + 1, id, empresaAtual());
        await run('update secoes set ordem = ? where id = ? and empresa_id = ?', i + 1, irmas[j].id, empresaAtual());
      }
    }
    if ('ativa' in b) {
      if (b.ativa) {
        if (s.pai_id && !(await q1('select 1 from secoes where id = ? and ativa = 1 and empresa_id = ?', s.pai_id, empresaAtual()))) throw falha(409, 'Reative primeiro a seção acima desta.');
        await run('update secoes set ativa = 1 where id = ? and empresa_id = ?', id, empresaAtual());
      } else {
        if (await q1('select 1 from secoes where pai_id = ? and ativa = 1 and empresa_id = ?', id, empresaAtual())) throw falha(409, 'Desative antes as subseções que ficam abaixo desta seção.');
        const abertas = (await q1(`select count(*) n from acoes where secao_id = ? and empresa_id = ? and status != 'concluida' and encerrada = 0 and arquivada = 0`, id, empresaAtual()))?.n ?? 0;
        if (abertas > 0) {
          if (b.reatribuir && s.pai_id && s.tipo === 'subsecao') {
            await run(`update acoes set secao_id = ? where secao_id = ? and empresa_id = ? and status != 'concluida' and encerrada = 0 and arquivada = 0`, s.pai_id, id, empresaAtual());
          } else {
            const e = falha(409, s.pai_id && s.tipo === 'subsecao'
              ? `Esta seção tem ${abertas} ação(ões) aberta(s). Reatribua-as à seção acima para desativar.`
              : `Esta seção tem ${abertas} ação(ões) aberta(s). Conclua ou encerre antes de desativar.`);
            e.extra = { acoes_abertas: abertas, pode_reatribuir: !!s.pai_id && s.tipo === 'subsecao' };
            throw e;
          }
        }
        await run('update secoes set ativa = 0 where id = ? and empresa_id = ?', id, empresaAtual());
      }
    }
    return (await listaSecoes(req.user, { todas: true })).find((x) => x.id === id);
  })));

  // ---------- Usuários (cadastro mínimo) ----------
  app.post('/api/usuarios/chefes', permit('diretor', 'administrador'), h(async (req, res) => {
    if (auth.mode !== 'supabase') throw falha(400, 'Criação de login disponível somente com Supabase Auth.');
    const usuario = await cadastrarChefe(db, auth, adminAuth || administradorAuth(auth), req.body || {});
    res.status(201);
    return usuario;
  }));
  // Cria conta de login com senha inicial provisória. Diretor: Chefe, Apoio e Consulta. Administrador: também Diretor.
  app.post('/api/usuarios/acesso', permit('diretor', 'administrador'), h(async(req,res)=>{
    if(auth.mode!=='supabase') throw falha(400,'Login requer Supabase Auth.');
    const permitidos = req.user.perfil === 'administrador' ? ['diretor', 'apoio', 'chefe', 'membro', 'consulta'] : ['chefe', 'apoio', 'membro', 'consulta'];
    const u=await cadastrarChefe(db,auth,adminAuth || administradorAuth(auth),req.body || {},req.body?.perfil,{ permitidos, suplente: !!req.body?.suplente });
    res.status(201); return u;
  }));
  app.patch('/api/usuarios/:id/login', permit('diretor', 'administrador', 'chefe'), h(async(req)=>{
    if(auth.mode!=='supabase') throw falha(400,'Login requer Supabase Auth.');
    const id=Number(req.params.id), b=req.body || {};
    if(req.user.perfil==='chefe') {
      // O chefe só redefine a senha de quem é da sua equipe (membros, suplentes e chefes das subseções); e-mail fica com o Diretor.
      if(!req.user.secao_id || !(await alvoDaEquipe(req.user,id))) throw falha(403,'Você redefine o acesso apenas de quem é da sua equipe.');
      if(b.email) throw falha(403,'Para trocar o e-mail de um membro da equipe, peça {topo:ao}. Você pode redefinir a senha.');
    }
    const conta=await q1('select * from auth_contas where usuario_id=? and projeto=?',id,auth.supabaseUrl);
    if(!conta) throw falha(404,'Usuário sem login vinculado.');
    const alvo=await q1('select perfil from usuarios where id=? and empresa_id=?',id,empresaAtual());
    if(req.user.perfil!=='administrador' && ['diretor','administrador'].includes(alvo?.perfil)) throw falha(403,'Somente o Administrador altera o acesso {topo:do} e de outros Administradores.');
    const dados={};
    if(b.email) {
      const email=String(b.email).trim().toLowerCase();
      if(email.length>160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw falha(400,'E-mail inválido.');
      if(await q1('select id /*global*/ from usuarios where lower(email)=? and id!=?',email,id)) throw falha(409,'E-mail já cadastrado.');
      dados.email=email; dados.email_confirm=true;
    }
    if(b.senha) {
      if(typeof b.senha!=='string' || b.senha.length<TAM_SENHA.min || b.senha.length>TAM_SENHA.max) throw falha(400,`A senha deve ter entre ${TAM_SENHA.min} e ${TAM_SENHA.max} caracteres.`);
      dados.password=b.senha;
    }
    if(!Object.keys(dados).length) throw falha(400,'Informe novo e-mail ou senha.');
    await (adminAuth || administradorAuth(auth)).atualizar(conta.subject,dados);
    await db.transaction(async()=>{
      if(dados.email) await run('update usuarios set email=? where id=? and empresa_id=?',dados.email,id,empresaAtual());
      // Quem define a senha a conhece: a pessoa precisa trocá-la no próximo acesso.
      if(dados.password) await run('update usuarios set trocar_senha=1 where id=? and empresa_id=?',id,empresaAtual());
      await run('delete from auth_sessoes_senha where conta_id=?',conta.id);
    });
    return {ok:true};
  }));
  app.get('/api/usuarios', (req, res, next) => (['diretor', 'apoio', 'administrador'].includes(req.user.perfil) || temAcessoConfiguracao(req.user) ? next() : next(falha(403, 'Seu perfil não tem acesso a esta ação.'))), h(async () =>
    (await q(`select u.*, s.nome as secao_nome, s.chefe_id as secao_chefe_id, (select count(*) from auth_contas c where c.usuario_id=u.id) as tem_login
       from usuarios u left join secoes s on s.id = u.secao_id where u.empresa_id = ? order by u.ativo desc, u.perfil, u.nome`, empresaAtual()))
      // Suplente: Chefe com seção atribuída que não é o titular (secoes.chefe_id) daquela seção.
      .map(({ secao_chefe_id, ...u }) => ({ ...u, suplente: u.perfil === 'chefe' && !!u.secao_id && secao_chefe_id !== u.id }))));
  app.post('/api/usuarios', permit('diretor', 'administrador'), h(async (req, res) => {
    const b = req.body || {};
    const nome = texto(b.nome, 120);
    if (!nome) throw falha(400, 'Informe o nome.');
    if (!['chefe', 'apoio', 'consulta'].includes(b.perfil)) throw falha(400, 'Escolha o perfil: Chefe, Apoio ou Consulta. Membros da equipe se cadastram com acesso.');
    const id = (await run('insert into usuarios (nome, email, perfil, empresa_id) values (?,?,?,?)', nome, texto(b.email, 160) || null, b.perfil, empresaAtual())).lastInsertRowid;
    res.status(201);
    return await q1('select * from usuarios where id = ? and empresa_id = ?', id, empresaAtual());
  }));
  app.patch('/api/usuarios/:id', permit('diretor', 'administrador'), h(async (req) => db.transaction(async () => {
    const id = Number(req.params.id), b=req.body || {};
    const u = await q1('select * from usuarios where id = ? and empresa_id = ?' + (db.isPg ? ' for update' : ''), id, empresaAtual());
    if (!u) throw falha(404, 'Usuário não encontrado.');
    const porAdmin = req.user.perfil === 'administrador';
    const muda = 'perfil' in b || 'ativo' in b || 'secao_id' in b;
    if (u.perfil === 'diretor' && !porAdmin && muda) throw falha(400, 'Perfil e acesso {topo:do} são protegidos: peça ao Administrador.');
    const perfil=b.perfil ?? u.perfil;
    // Administrador: o Diretor e o Administrador concedem e retiram o perfil por aqui (a trava é nunca ficar sem Administrador ativo, abaixo).
    const permitidos = porAdmin ? ['diretor','administrador','chefe','apoio','membro','consulta'] : ['administrador','chefe','apoio','membro','consulta'];
    if (perfil !== u.perfil && !permitidos.includes(perfil)) throw falha(400, porAdmin ? 'Escolha Diretor, Administrador, Apoio {topo:do}, Chefe de seção, Membro da equipe ou Consulta.' : 'Escolha Administrador, Chefe, Apoio, Membro da equipe ou Consulta.');
    // Leitura das ações de todos os Centros: só faz sentido para o chefe (a gestão já vê tudo; a Consulta existe para isso).
    if ('ver_outros_centros' in b && typeof b.ver_outros_centros !== 'boolean') throw falha(400, 'Informe se a pessoa pode consultar as ações de todos os Centros.');
    if (b.ver_outros_centros === true && perfil !== 'chefe') throw falha(400, 'A consulta às ações de todos os Centros vale só para o perfil Chefe de seção.');
    // Acesso à Configuração: só o Diretor e o Administrador assinalam (esta rota é deles), e só vale para o Apoio e o Chefe.
    if ('acesso_configuracao' in b && typeof b.acesso_configuracao !== 'boolean') throw falha(400, 'Informe se a pessoa terá acesso à Configuração.');
    if (b.acesso_configuracao === true && !['apoio', 'chefe'].includes(perfil)) throw falha(400, 'O acesso à Configuração vale só para os perfis Apoio e Chefe de seção.');
    const acessoConfig = ['apoio', 'chefe'].includes(perfil) ? ('acesso_configuracao' in b ? Number(b.acesso_configuracao) : Number(u.acesso_configuracao || 0)) : 0;
    const verOutros = perfil === 'chefe' ? ('ver_outros_centros' in b ? Number(b.ver_outros_centros) : u.ver_outros_centros) : 0;
    if ('nome' in b) {
      const nome=texto(b.nome,120);
      if(!nome) throw falha(400,'Informe o nome.');
      await run('update usuarios set nome=? where id=? and empresa_id=?',nome,id,empresaAtual());
    }
    if ('email' in b) {
      const email=texto(b.email,160).toLowerCase();
      if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw falha(400,'E-mail inválido.');
      if(email && await q1('select id /*global*/ from usuarios where lower(email)=? and id!=?',email,id)) throw falha(409,'E-mail já cadastrado.');
      const conta=await q1('select id from auth_contas where usuario_id=?',id);
      if(conta && email !== u.email) throw falha(409,'Para uma conta vinculada, altere o e-mail pelo botão Login.');
      await run('update usuarios set email=? where id=? and empresa_id=?',email || null,id,empresaAtual());
    }
    if ('ativo' in b && typeof b.ativo !== 'boolean') throw falha(400,'Estado inválido.');
    const ativo='ativo' in b ? Number(b.ativo) : u.ativo;
    // Ao entrar ou sair do perfil Administrador, a seção anterior não vale (o Administrador só se vincula à Diretoria Adjunta).
    const trocaAdmin = (perfil === 'administrador') !== (u.perfil === 'administrador');
    const secao='secao_id' in b ? (b.secao_id ? Number(b.secao_id) : null) : (trocaAdmin ? null : u.secao_id);
    if (u.perfil === 'diretor' && (perfil !== 'diretor' || !ativo)) {
      const outros = (await q1(`select count(*) n from usuarios where perfil = 'diretor' and ativo = 1 and id != ? and empresa_id = ?`, id, empresaAtual())).n;
      if (!outros) throw falha(409, 'O sistema precisa de ao menos um Diretor ativo. Cadastre outro Diretor antes de trocar ou desativar este.');
    }
    if (u.perfil === 'administrador' && (perfil !== 'administrador' || !ativo)) {
      const outros = (await q1(`select count(*) n from usuarios where perfil = 'administrador' and ativo = 1 and id != ? and empresa_id = ?`, id, empresaAtual())).n;
      if (!outros) throw falha(409, 'O sistema precisa de ao menos um Administrador ativo. Torne outra pessoa Administrador antes de trocar ou desativar este.');
    }
    if (perfil === 'administrador' && !ativo) throw falha(400, 'Reative a conta antes de torná-la Administrador.');
    if (perfil === 'administrador' && secao) {
      const s = await q1('select ativa, tipo from secoes where id=? and empresa_id=?', secao, empresaAtual());
      if (!s?.ativa || s.tipo !== DIRETORIA_ADJUNTA) throw falha(400, 'O Administrador só se vincula à Diretoria Adjunta. Deixe sem seção ou escolha a Diretoria Adjunta.');
    }
    if(perfil==='chefe' && ativo && secao) {
      const s=await q1('select * from secoes where id=? and empresa_id=?',secao,empresaAtual());
      if(!s?.ativa) throw falha(400,'Escolha uma seção ativa.');
      if(s.tipo===DIRETORIA_ADJUNTA) throw falha(400,SEM_CHEFE);
      if(s.chefe_id && s.chefe_id!==id) throw falha(409,'A seção já possui outro chefe. Use o botão Chefe para substituir.');
    }
    if(perfil==='membro' && ativo) {
      const s=secao ? await q1('select ativa from secoes where id=? and empresa_id=?',secao,empresaAtual()) : null;
      if(!s?.ativa) throw falha(400,'Escolha a seção ativa do membro da equipe.');
    }
    await run('update secoes set chefe_id=null where chefe_id=? and empresa_id=?',id,empresaAtual());
    await run('update usuarios set perfil=?,ativo=?,secao_id=?,ver_outros_centros=?,acesso_configuracao=? where id=? and empresa_id=?',perfil,ativo,['chefe','membro','administrador'].includes(perfil) && ativo ? secao : null,verOutros,acessoConfig,id,empresaAtual());
    if(perfil==='chefe' && ativo && secao) {
      const r=await run('update secoes set chefe_id=? where id=? and chefe_id is null and ativa=1 and empresa_id=?',id,secao,empresaAtual());
      if(r.changes!==1) throw falha(409,'Seção alterada por outra operação. Atualize a página.');
    }
    return await q1('select * from usuarios where id = ? and empresa_id = ?', id, empresaAtual());
  })));
  // ---------- Equipe: membros da própria seção ----------
  // O chefe (e o Administrador vinculado a uma seção) cadastra, consulta, muda o perfil, redefine a senha e desativa quem está
  // na sua equipe: os membros da seção e das subseções, os chefes das subseções abaixo e, para o titular, os suplentes da própria
  // seção. Excluir conta e criar chefe de subseção continuam com o Diretor e o Administrador.
  const semSecao = () => { throw falha(409, 'Você ainda não está vinculado a uma seção. Peça {topo:ao} para atribuí-lo a uma seção.'); };
  const MEMBRO_DA_EQUIPE = `select u.id, u.nome, u.email, u.ativo, u.trocar_senha, u.secao_id, u.perfil, s.sigla as secao_sigla,
      s.chefe_id as secao_chefe_id, s.tipo as secao_tipo,
      (select count(*) from acoes a where a.responsavel_id = u.id and a.empresa_id = u.empresa_id and a.status != 'concluida' and a.encerrada = 0 and a.arquivada = 0) as acoes_abertas,
      (select count(*) from auth_contas c where c.usuario_id = u.id) as tem_login
    from usuarios u join secoes s on s.id = u.secao_id`;
  /** O papel da pessoa na equipe de `user`: `membro`, `suplente` (chefe a mais, que não é o titular da seção) ou `titular`
   *  (titular de uma subseção abaixo). Sem papel (null) = não é da equipe de quem consulta. */
  const papelNaEquipe = (user, a, ids) => {
    if (!a || a.id === user.id || !ids.includes(a.secao_id)) return null;
    if (a.perfil === 'membro') return 'membro';
    if (a.perfil !== 'chefe') return null;
    const titular = a.secao_chefe_id === a.id;
    if (a.secao_id === user.secao_id) {
      // Na própria seção, só o titular (e o Administrador) cuida dos suplentes; ninguém cuida do titular por aqui.
      if (titular) return null;
      return user.perfil === 'administrador' || a.secao_chefe_id === user.id ? 'suplente' : null;
    }
    return titular ? 'titular' : 'suplente';
  };
  const alvoDaEquipe = async (user, id) => {
    const a = await q1(`${MEMBRO_DA_EQUIPE} where u.id = ? and u.empresa_id = ?`, id, empresaAtual());
    const papel = papelNaEquipe(user, a, await subarvore(db, user.secao_id));
    return papel ? { ...a, papel } : null;
  };
  const membroOut = (m) => {
    const papel = m.perfil === 'membro' ? 'membro' : m.secao_chefe_id === m.id ? 'titular' : 'suplente';
    return { id: m.id, nome: m.nome, email: m.email, ativo: !!m.ativo, trocar_senha: !!m.trocar_senha, secao_id: m.secao_id, secao_sigla: m.secao_sigla,
      perfil: m.perfil, papel, suplente: papel === 'suplente', chefe_subsecao: papel === 'titular', acoes_abertas: Number(m.acoes_abertas), tem_login: Number(m.tem_login) > 0 };
  };
  // O chefe escolhe entre dois perfis: Membro da equipe (padrão) e Suplente (chefe a mais na seção, com os poderes do titular).
  const perfilDaEquipe = (v) => {
    if (v == null || v === 'membro') return 'membro';
    if (v === 'suplente') return 'suplente';
    throw falha(400, 'Escolha o perfil: Membro da equipe ou Suplente do chefe.');
  };
  app.get('/api/equipe', permit('chefe', 'administrador'), h(async (req) => {
    if (!req.user.secao_id) semSecao();
    const ids = await subarvore(db, req.user.secao_id);
    const linhas = await q(`${MEMBRO_DA_EQUIPE} where u.empresa_id = ? and u.secao_id in (${marks(ids)}) and u.perfil in ('membro', 'chefe') and u.id != ?
      order by u.ativo desc, u.nome, u.id`, empresaAtual(), ...ids, req.user.id);
    return linhas.filter((m) => papelNaEquipe(req.user, m, ids)).map(membroOut);
  }));
  app.post('/api/equipe', permit('chefe', 'administrador'), h(async (req, res) => {
    if (auth.mode !== 'supabase') throw falha(400, 'Criação de login disponível somente com Supabase Auth.');
    if (!req.user.secao_id) semSecao();
    const perfilEquipe = perfilDaEquipe((req.body || {}).perfil);
    const novo = perfilEquipe === 'suplente'
      ? await cadastrarChefe(db, auth, adminAuth || administradorAuth(auth), { ...(req.body || {}), secao_id: req.user.secao_id }, 'chefe', { permitidos: ['chefe'], suplente: true })
      : await cadastrarChefe(db, auth, adminAuth || administradorAuth(auth), { ...(req.body || {}), secao_id: req.user.secao_id }, 'membro', { permitidos: ['membro'] });
    res.status(201);
    return novo;
  }));
  app.patch('/api/equipe/:id', permit('chefe', 'administrador'), h(async (req) => {
    if (!req.user.secao_id) semSecao();
    const id = Number(req.params.id);
    const b = req.body || {};
    if ('ativo' in b && typeof b.ativo !== 'boolean') throw falha(400, 'Informe se a pessoa fica ativa ou inativa.');
    if (!('ativo' in b) && !('perfil' in b)) throw falha(400, 'Informe o perfil ou se a pessoa fica ativa ou inativa.');
    const perfilNovo = 'perfil' in b ? perfilDaEquipe(b.perfil) : null;
    if (id === req.user.id) throw falha(409, 'Você não altera a própria conta por aqui.');
    const alvo = await alvoDaEquipe(req.user, id);
    if (!alvo) throw falha(404, 'Pessoa não encontrada na sua equipe.');
    if (perfilNovo === 'suplente' && alvo.papel === 'titular') throw falha(409, 'Esta pessoa já é a chefe titular da subseção.');
    if (perfilNovo === 'suplente' && alvo.papel === 'membro') {
      if (alvo.secao_tipo === DIRETORIA_ADJUNTA) throw falha(400, SEM_CHEFE);
      // Numa subseção, o suplente só faz sentido com um titular; sem ele, quem indica o chefe é {topo:o}.
      if (alvo.secao_id !== req.user.secao_id && !alvo.secao_chefe_id) throw falha(409, 'Esta subseção ainda não tem chefe titular. Peça {topo:ao} para indicar o titular antes de nomear um suplente.');
    }
    await db.transaction(async () => {
      if (perfilNovo && perfilNovo !== (alvo.papel === 'membro' ? 'membro' : 'suplente')) {
        await run('update usuarios set perfil = ?, ver_outros_centros = 0, acesso_configuracao = case when ? = 1 then acesso_configuracao else 0 end where id = ? and empresa_id = ?', perfilNovo === 'suplente' ? 'chefe' : 'membro', perfilNovo === 'suplente' ? 1 : 0, id, empresaAtual());
      }
      if ('ativo' in b) await run('update usuarios set ativo = ? where id = ? and empresa_id = ?', b.ativo ? 1 : 0, id, empresaAtual());
      // O titular que deixa de ser chefe (vira membro ou é desativado) libera a chefia da subseção, como na Configuração.
      if (alvo.papel === 'titular' && (perfilNovo === 'membro' || b.ativo === false)) {
        await run('update secoes set chefe_id = null where id = ? and chefe_id = ? and empresa_id = ?', alvo.secao_id, id, empresaAtual());
      }
      // Quem sai da equipe perde a sessão aberta na hora; as ações atribuídas a ele continuam com o nome dele, para o chefe reatribuir.
      if (b.ativo === false) await run('delete from auth_sessoes_senha where conta_id in (select id from auth_contas where usuario_id = ?)', id);
    });
    return membroOut(await q1(`${MEMBRO_DA_EQUIPE} where u.id = ? and u.empresa_id = ?`, id, empresaAtual()));
  }));
  // Excluir um membro da equipe: só quem nunca deixou histórico (a mesma proteção de `excluirCadastro`: ações, tempo, comentários,
  // ciência, relatos… ficam com o nome da pessoa; nesses casos, o caminho é Desativar). Suplentes e chefes de subseção continuam com
  // {topo:o} e o Administrador. Apaga também a conta de login remota, para o e-mail poder ser cadastrado de novo.
  app.delete('/api/equipe/:id', permit('chefe', 'administrador'), h(async (req) => {
    if (!req.user.secao_id) semSecao();
    const id = Number(req.params.id);
    if (id === req.user.id) throw falha(409, 'Você não exclui a própria conta.');
    const alvo = await alvoDaEquipe(req.user, id);
    if (!alvo) throw falha(404, 'Pessoa não encontrada na sua equipe.');
    if (alvo.papel !== 'membro') throw falha(409, 'Por aqui só se exclui membro da equipe. Para tirar um suplente ou o chefe de uma subseção da equipe, use Desativar.');
    const contas = auth.mode === 'supabase' ? await q('select subject from auth_contas where usuario_id = ?', id) : [];
    const resultado = await excluirCadastro(db, 'usuarios', id); // 409 com o histórico, se houver
    const remoto = adminAuth || administradorAuth(auth);
    for (const c of contas) {
      try { await remoto.remover(c.subject); } catch { /* a conta remota fica sem vínculo no sistema; não impede a exclusão */ }
    }
    return resultado;
  }));
  app.delete('/api/usuarios/:id', permit('diretor', 'administrador'), h(req => excluirCadastro(db,'usuarios',Number(req.params.id))));
  app.delete('/api/secoes/:id', permitConfiguracao, h(req => excluirCadastro(db,'secoes',Number(req.params.id))));
}
