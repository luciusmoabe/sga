import { falha } from './helpers.js';
import { DIRETORIA_ADJUNTA, TIPOS_SECAO } from './logic.js';
import { empresaAtual } from './empresa.js';

export async function editarHierarquia(db, id, dados, { niveis = 3, nomeAdjunta = 'a Diretoria Adjunta' } = {}) {
  const rows = await db.prepare('select id,pai_id,tipo,ativa from secoes where empresa_id=?').all(empresaAtual());
  if (!rows.some(s=>s.id===id)) throw falha(404,'Seção não encontrada.');
  const atual = rows.find(s=>s.id===id);
  const tipo = dados.tipo ?? atual.tipo;
  const pai = 'pai_id' in dados ? (dados.pai_id === '' || dados.pai_id === null ? null : Number(dados.pai_id)) : atual.pai_id;
  if (!TIPOS_SECAO.includes(tipo)) throw falha(400,'Tipo de seção inválido.');
  // A Diretoria Adjunta nasce e continua como tal: virar ou deixar de ser Diretoria Adjunta mudaria quem tem chefe,
  // subseções e ações. Para trocar, crie a seção do tipo certo.
  if ((tipo === DIRETORIA_ADJUNTA) !== (atual.tipo === DIRETORIA_ADJUNTA)) {
    throw falha(400, 'Uma seção não vira nem deixa de ser Diretoria Adjunta. Crie uma seção nova do tipo desejado.');
  }
  const paiRow = rows.find(s=>s.id===pai);
  if (pai !== null && (!paiRow || !paiRow.ativa)) throw falha(400,'Escolha uma seção superior ativa.');
  if (tipo === 'subsecao' && pai === null) throw falha(400,'Escolha uma seção superior ativa.');
  // Centro e Coordenação ficam no primeiro nível ou diretamente sob a Diretoria Adjunta; esta fica sempre no primeiro nível.
  if (tipo === DIRETORIA_ADJUNTA && pai !== null) throw falha(400,'Este tipo de unidade fica no primeiro nível.');
  if ((tipo === 'centro' || tipo === 'coordenacao') && pai !== null && paiRow.tipo !== DIRETORIA_ADJUNTA) {
    throw falha(400,`Este tipo de unidade fica no primeiro nível ou diretamente sob ${nomeAdjunta}.`);
  }
  atual.pai_id=pai; atual.tipo=tipo;
  const mapa=new Map(rows.map(s=>[s.id,s]));
  for (const s of rows) {
    let no=s; const vistos=new Set();
    while(no) {
      if(vistos.has(no.id)) throw falha(400,'Uma seção não pode ficar abaixo de si mesma ou de suas subseções.');
      vistos.add(no.id);
      if(vistos.size>niveis) throw falha(400,`A estrutura aceita até ${niveis} níveis.`);
      no=mapa.get(no.pai_id);
    }
  }
  await db.prepare('update secoes set tipo=?,pai_id=? where id=? and empresa_id=?').run(tipo,pai,id,empresaAtual());
}

/**
 * Tudo o que aponta para um usuário e é HISTÓRICO: com qualquer um desses registros a conta não é excluída (use Desativar, que
 * preserva a autoria). Inclui as ações (criadas, atribuídas, sob responsabilidade, validadas), as tarefas, o tempo, os comentários,
 * os impedimentos e os pontos de atenção. `test/exclusao-usuario.test.js` compara esta lista com o esquema e reprova se uma coluna
 * de usuário nova ficar de fora (ou fora de `LIMPEZA_NA_EXCLUSAO`).
 * @type {[string, string, string][]} [tabela, coluna, como aparece na mensagem]
 */
export const REFERENCIAS_DE_USUARIO = [
          ['acoes','criado_por','ações criadas'],
          ['diretrizes','criado_por','diretrizes'],
          ['acao_comentarios','usuario_id','comentários'],
          ['impedimentos','criado_por','impedimentos registrados'],
          ['impedimentos','resolvido_por','resoluções de impedimento'],
          ['acao_checklist','criado_por','itens de checklist criados'],
          ['acao_checklist','concluido_por','itens de checklist concluídos'],
          ['acao_checklist','responsavel_id','tarefas sob sua responsabilidade'],
          ['acao_prazos','alterado_por','alterações de prazo'],
          ['tempo','usuario_id','lançamentos de tempo'],
          ['pedidos_prazo','usuario_id','pedidos de prazo'],
          ['pedidos_prazo','decidido_por','decisões de prazo'],
          ['atualizacoes','usuario_id','atualizações semanais'],
          ['combinados','criado_por','combinados'],
          ['reunioes','criada_por','reuniões'],
          ['decisoes','criada_por','decisões de reunião'],
          ['reuniao_informacoes','criado_por','informações de reunião'],
          ['reuniao_participantes','usuario_id','presenças em reunião'],
          ['ata_sugestoes','usuario_id','sugestões de revisão de ata'],
          ['ata_sugestoes','respondida_por','respostas a sugestões de ata'],
          ['ata_revisoes','criado_por','versões publicadas de ata'],
          ['acao_vistas','usuario_id','ciência de ações recebidas'],
          ['reunioes_equipe','criada_por','reuniões da equipe'],
          ['reuniao_equipe_participantes','usuario_id','presenças em reuniões da equipe'],
          ['reuniao_equipe_decisoes','criada_por','decisões de reuniões da equipe'],
          ['reuniao_equipe_decisoes','responsavel_id','decisões de reuniões da equipe sob sua responsabilidade'],
          ['reuniao_equipe_informacoes','criada_por','informações de reuniões da equipe'],
          ['acoes','responsavel_id','ações sob sua responsabilidade'],
          ['acoes','atribuido_por','ações que atribuiu'],
          ['acoes','validada_chefe_por','validações de ações'],
          ['pontos_atencao','criado_por','pontos de atenção registrados'],
          ['acao_diario','criado_por','registros do diário de progresso'],
          ['acao_aprovacoes','aprovada_por','aprovações de ações'],
          ['acao_modelos','criado_por','modelos de ação'],
          ['pontos_atencao','situacao_por','pontos de atenção ativados ou inativados'],
          ['atualizacoes_equipe','usuario_id','atualizações semanais da equipe'],
          ['avisos','criado_por','avisos'],
          ['secao_combinados','criado_por','combinados da seção'],
          ['secao_cabecalho_ata','alterado_por','cabeçalhos de ata da seção'],
          ['reuniao_equipe_revisoes','criado_por','versões publicadas de ata da equipe'],
          ['reuniao_equipe_sugestoes','usuario_id','sugestões de revisão de ata da equipe'],
          ['reuniao_equipe_sugestoes','respondida_por','respostas a sugestões de ata da equipe'],
];

/** O que aponta para o usuário mas NÃO é histórico: sai junto com a conta (login, sessões, aparelhos com aviso e lembretes enviados). */
export const LIMPEZA_NA_EXCLUSAO = ['auth_contas.usuario_id', 'auth_identidades.usuario_id', 'push_assinaturas.usuario_id', 'lembretes_enviados.usuario_id'];

export async function excluirCadastro(db, tabela, id) {
  try {
    return await db.transaction(async()=>{
      const row=await db.prepare(`select * from ${tabela} where id=? and empresa_id=?`).get(id, empresaAtual());
      if(!row) throw falha(404,'Cadastro não encontrado.');
      if(tabela==='usuarios') {
        if(row.perfil==='diretor') throw falha(409,'Não é possível excluir a conta {topo:do}.');
        if(row.perfil==='administrador') throw falha(409,'O Administrador não pode ser excluído por aqui.');
        const referencias = REFERENCIAS_DE_USUARIO;
        const historico=[];
        for (const [origem,coluna,rotulo] of referencias) {
          const {n}=await db.prepare(`select count(*) /*global*/ as n from ${origem} where ${coluna}=?`).get(id);
          if(n) historico.push(`${n} ${rotulo}`);
        }
        if(historico.length) throw falha(409,`Usuário possui histórico: ${historico.join('; ')}. Use Desativar para preservar a autoria desses registros.`);
        // Chefia é uma atribuição atual, não um impedimento histórico.
        // Qualquer falha posterior desfaz também esta liberação.
        await db.prepare('update secoes set chefe_id=null where chefe_id=? and empresa_id=?').run(id, empresaAtual());
        // Aparelhos com notificações no celular não são histórico: saem junto com a conta.
        await db.prepare('delete from push_assinaturas where usuario_id=? and empresa_id=?').run(id, empresaAtual());
        await db.prepare('delete from lembretes_enviados where usuario_id=? and empresa_id=?').run(id, empresaAtual());
        await db.prepare('delete from auth_sessoes_senha where conta_id in (select id from auth_contas where usuario_id=?)').run(id);
        await db.prepare('delete from auth_contas where usuario_id=?').run(id);
        await db.prepare('delete from auth_sessoes where identidade_id in (select id from auth_identidades where usuario_id=?)').run(id);
        await db.prepare('delete from auth_identidades where usuario_id=?').run(id);
      }
      if(tabela==='secoes') await db.prepare('delete from secao_cabecalho_ata where secao_id=?').run(id); // o cabeçalho da ata não é histórico
      await db.prepare(`delete from ${tabela} where id=? and empresa_id=?`).run(id, empresaAtual());
      return {ok:true};
    });
  } catch(e) {
    if(e.code==='23503' || String(e.code).startsWith('SQLITE_CONSTRAINT')) throw falha(409,'Este cadastro possui vínculos ou histórico e não pode ser excluído. Remova as atribuições atuais ou use Desativar para preservar o histórico.');
    throw e;
  }
}
