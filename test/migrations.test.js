import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { aplicarMigracoes, verificarMigracoes } from '../server/migrations.js';
import { seed } from '../server/seed.js';

test('migração 17 preserva participantes existentes na ordem anterior e é idempotente', async t => {
  const db = openDb(':memory:'); t.after(() => db.close()); await seed(db);
  const r = (await db.prepare('select id from reunioes limit 1').get()).id;
  await db.prepare('insert into reuniao_participantes (reuniao_id, usuario_id, nome, ordem) values (?, 3, ?, 0)').run(r, 'Zeta');
  await db.prepare('insert into reuniao_participantes (reuniao_id, usuario_id, nome, ordem) values (?, 4, ?, 1)').run(r, 'Alfa');
  await db.exec('alter table reuniao_participantes drop column ordem; delete from schema_migrations where id = 17');
  assert.deepEqual(await aplicarMigracoes(db), [17]);
  assert.deepEqual((await db.prepare('select nome from reuniao_participantes where reuniao_id = ? order by ordem').all(r)).map(p => p.nome), ['Alfa', 'Zeta']);
  assert.deepEqual(await aplicarMigracoes(db), []);
});

test('migrações: aplicação concorrente é idempotente e registra a versão', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await assert.rejects(verificarMigracoes(db), /Migrações pendentes/);
  const resultados = await Promise.all([aplicarMigracoes(db), aplicarMigracoes(db)]);
  assert.deepEqual(resultados, [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41], []]);
  await verificarMigracoes(db);
  assert.equal((await db.prepare('select count(*) n from schema_migrations').get()).n, 41);
});

test('migrações: esquema antigo recebe arquivamento sem perder ações existentes', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  const antes = await db.prepare('select id, titulo from acoes order by id').all();
  await db.exec('drop index uq_pedido_pendente_acao; drop index if exists uq_reuniao_em_andamento; drop table schema_migrations; alter table acoes drop column arquivada');
  assert.deepEqual(await aplicarMigracoes(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41]);
  assert.deepEqual(await db.prepare('select id, titulo from acoes order by id').all(), antes);
  assert.ok((await db.prepare('select arquivada from acoes').all()).every(a => a.arquivada === 0));
});

test('migrações: pedidos duplicados interrompem a atualização sem excluir registros', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await db.exec('drop index uq_pedido_pendente_acao; drop index if exists uq_reuniao_em_andamento; drop index uq_reuniao_em_andamento_empresa; delete from schema_migrations where id >= 2');
  await db.exec(`insert into pedidos_prazo (acao_id, prazo_atual, novo_prazo, justificativa, criado_em)
    select acao_id, prazo_atual, novo_prazo, justificativa, criado_em from pedidos_prazo limit 1`);
  const antes = await db.prepare('select * from pedidos_prazo order by id').all();
  await assert.rejects(aplicarMigracoes(db), /pedidos pendentes duplicados/);
  assert.deepEqual(await db.prepare('select * from pedidos_prazo order by id').all(), antes);
  assert.deepEqual((await db.prepare('select id from schema_migrations').all()).map(m => m.id), [1]);
});

test('migrações: reuniões duplicadas interrompem atualização sem escolher uma vencedora', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await db.exec('drop index uq_pedido_pendente_acao; drop index if exists uq_reuniao_em_andamento; drop index uq_reuniao_em_andamento_empresa; delete from schema_migrations where id >= 2');
  for (let i = 0; i < 2; i++) {
    await db.prepare('insert into reunioes (data, semana, iniciada_em) values (?, ?, ?)').run('2026-09-22', '2026-09-22', '2026-09-22T10:00:00Z');
  }
  await assert.rejects(aplicarMigracoes(db), /reuniões simultâneas/);
  assert.equal((await db.prepare("select count(*) n from reunioes where status = 'em_andamento'").get()).n, 2);
});

test('migrações: erro de DDL desfaz índices e registro da migração', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  const executar = db.exec;
  db.exec = async sql => {
    if (sql.includes('create unique index uq_reuniao_em_andamento')) throw new Error('Falha de DDL');
    return executar(sql);
  };
  await assert.rejects(aplicarMigracoes(db), /Falha de DDL/);
  assert.deepEqual(await db.prepare("select name from sqlite_master where name in ('schema_migrations','uq_pedido_pendente_acao')").all(), []);
  db.exec = executar;
  assert.deepEqual(await aplicarMigracoes(db), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41]);
});

test('migrações: índices impedem duplicidades até em escritas diretas', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await assert.rejects(db.exec(`insert into pedidos_prazo (acao_id, prazo_atual, novo_prazo, justificativa, criado_em)
    select acao_id, prazo_atual, novo_prazo, justificativa, criado_em from pedidos_prazo limit 1`), /UNIQUE/);
  await db.prepare('insert into reunioes (data, semana, iniciada_em) values (?, ?, ?)').run('2026-09-22', '2026-09-22', '2026-09-22T10:00:00Z');
  await assert.rejects(db.prepare('insert into reunioes (data, semana, iniciada_em) values (?, ?, ?)').run('2026-09-22', '2026-09-22', '2026-09-22T10:01:00Z'), /UNIQUE/);
});

test('migrações: versão desconhecida e erros de acesso são propagados', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await aplicarMigracoes(db);
  await db.prepare('insert into schema_migrations (id, nome, aplicada_em) values (?, ?, ?)').run(99, 'futura', '2026-09-22');
  // O banco mais novo não derruba a aplicação (volta de versão); o migrador, porém, recusa trabalhar com ele.
  await verificarMigracoes(db);
  await assert.rejects(aplicarMigracoes(db), /incompatível/);
  // Versão já conhecida com outro nome é incompatibilidade de verdade.
  await db.prepare('delete from schema_migrations where id = 99').run();
  await db.prepare("update schema_migrations set nome = 'outra' where id = 5").run();
  await assert.rejects(verificarMigracoes(db), /Migração 5 incompatível/);
  await db.prepare("update schema_migrations set nome = 'login_email_senha' where id = 5").run();
  await db.prepare('insert into schema_migrations (id, nome, aplicada_em) values (?, ?, ?)').run(99, 'futura', '2026-09-22');
  await db.prepare('delete from schema_migrations where id = 3').run();
  await assert.rejects(verificarMigracoes(db), /Migrações pendentes/);
  await assert.rejects(verificarMigracoes({ prepare: () => ({ all: async () => { throw new Error('Acesso negado'); } }) }), /Acesso negado/);
});

test('migrações: banco na versão 6 recebe a sessão deslizante sem perder sessões abertas', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await db.exec(`insert into auth_contas (usuario_id, projeto, subject) values (3, 'https://p.supabase.co', '33333333-3333-4333-8333-333333333333');
    insert into auth_sessoes_senha (id, conta_id, csrf, expira_em, criada_em) values ('abc', 1, 'x', 4102444800, 5);
    delete from schema_migrations where id = 7;
    alter table auth_sessoes_senha drop column criada_em`);
  assert.deepEqual(await aplicarMigracoes(db), [7]);
  assert.deepEqual(await db.prepare('select id, expira_em, criada_em from auth_sessoes_senha').all(), [{ id: 'abc', expira_em: 4102444800, criada_em: 0 }]);
  assert.deepEqual(await aplicarMigracoes(db), [], 'reexecução não altera nada');
});

test('migrações: banco anterior à versão 8 ganha o perfil Administrador sem perder usuários, vínculos ou histórico', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  // Reproduz o esquema antigo: CHECK sem administrador, sem trocar_senha, e um índice/uma view sobre usuarios.
  await db.exec(`pragma foreign_keys = off;
    create table usuarios_antiga (id integer primary key, nome text not null, email text,
      perfil text not null check (perfil in ('diretor','chefe','apoio')), secao_id integer references secoes(id), ativo integer not null default 1);
    insert into usuarios_antiga select id, nome, email, perfil, secao_id, ativo from usuarios where perfil != 'administrador';
    drop table usuarios;
    alter table usuarios_antiga rename to usuarios;
    create index idx_usuarios_perfil on usuarios(perfil);
    create view chefes_ativos as select id, nome from usuarios where perfil = 'chefe' and ativo = 1;
    delete from schema_migrations where id = 8;
    pragma foreign_keys = on`);
  const antes = await db.prepare('select id, nome, email, perfil, secao_id, ativo from usuarios order by id').all();
  await assert.rejects(db.prepare("insert into usuarios (nome, perfil) values ('Adm', 'administrador')").run(), /CHECK/);

  assert.deepEqual(await aplicarMigracoes(db), [8]);

  assert.deepEqual(await db.prepare('select id, nome, email, perfil, secao_id, ativo from usuarios order by id').all(), antes);
  assert.ok((await db.prepare('select trocar_senha from usuarios').all()).every(u => u.trocar_senha === 0));
  const id = (await db.prepare("insert into usuarios (nome, email, perfil, trocar_senha) values ('Adm', 'adm@example.org', 'administrador', 1)").run()).lastInsertRowid;
  assert.equal((await db.prepare('select perfil from usuarios where id = ?').get(id)).perfil, 'administrador');
  await assert.rejects(db.prepare("insert into usuarios (nome, perfil) values ('X', 'outro')").run(), /CHECK/);
  assert.deepEqual(await db.prepare('pragma foreign_key_check').all(), [], 'nenhuma referência ficou órfã');
  assert.equal((await db.prepare("select count(*) n from sqlite_master where name in ('idx_usuarios_perfil','chefes_ativos')").get()).n, 2, 'índice e view preservados');
  assert.ok((await db.prepare('select count(*) n from secoes where chefe_id is not null').get()).n > 0);
  assert.deepEqual(await aplicarMigracoes(db), [], 'reexecução não altera nada');
});

test('migrações: banco anterior à versão 9 ganha os impedimentos das ações sem perder dados', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await db.exec('drop table impedimentos; delete from schema_migrations where id = 9');
  const acoes = (await db.prepare('select count(*) n from acoes').get()).n;
  assert.ok(acoes > 0);

  assert.deepEqual(await aplicarMigracoes(db), [9]);

  assert.equal((await db.prepare('select count(*) n from acoes').get()).n, acoes, 'as ações seguem intactas');
  const acao = await db.prepare('select id from acoes limit 1').get();
  const id = (await db.prepare("insert into impedimentos (acao_id, descricao, critico, criado_em) values (?, 'Teste', 1, '2026-09-19T10:00:00')").run(acao.id)).lastInsertRowid;
  const linha = await db.prepare('select * from impedimentos where id = ?').get(id);
  assert.deepEqual([linha.critico, linha.resolvido_em, linha.resolvido_por, linha.apoio], [1, null, null, null]);
  await assert.rejects(db.prepare("insert into impedimentos (acao_id, descricao, criado_em) values (999999, 'Órfão', 'x')").run(), /FOREIGN KEY/);
  assert.equal((await db.prepare("select count(*) n from sqlite_master where name in ('idx_impedimentos_acao','idx_impedimentos_abertos')").get()).n, 2);
  assert.deepEqual(await aplicarMigracoes(db), [], 'reexecução não altera nada');
});

test('migrações: banco anterior à versão 10 ganha o checklist das ações sem perder dados', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await db.exec('drop table acao_checklist; delete from schema_migrations where id = 10');
  const acoes = (await db.prepare('select count(*) n from acoes').get()).n;
  assert.ok(acoes > 0);

  assert.deepEqual(await aplicarMigracoes(db), [10]);

  assert.equal((await db.prepare('select count(*) n from acoes').get()).n, acoes, 'as ações seguem intactas');
  const acao = await db.prepare('select id from acoes limit 1').get();
  const id = (await db.prepare("insert into acao_checklist (acao_id, texto, criado_em) values (?, 'Teste', '2026-09-19T10:00:00')").run(acao.id)).lastInsertRowid;
  const linha = await db.prepare('select * from acao_checklist where id = ?').get(id);
  assert.deepEqual([linha.concluido, linha.ordem, linha.concluido_em, linha.concluido_por], [0, 0, null, null]);
  await assert.rejects(db.prepare("insert into acao_checklist (acao_id, texto, criado_em) values (999999, 'Órfão', 'x')").run(), /FOREIGN KEY/);
  assert.equal((await db.prepare("select count(*) n from sqlite_master where name = 'idx_checklist_acao'").get()).n, 1);
  assert.deepEqual(await aplicarMigracoes(db), [], 'reexecução não altera nada');
});

test('migrações: banco anterior à versão 13 ganha histórico de prazos e marca as ações já apresentadas', async (t) => {
  const db = openDb(':memory:');
  t.after(() => db.close());
  await seed(db);
  await db.exec(`drop table acao_prazos; alter table acoes drop column apresentada_em; delete from schema_migrations where id = 13;
    delete from decisoes; delete from reunioes; update pedidos_prazo set status = 'recusado' where status = 'aprovado'`);
  const [antiga, nova] = await db.prepare("select id from acoes where interna = 0 order by id limit 2").all();
  await db.prepare("update acoes set criada_em = '2026-09-01T09:00:00' where id = ?").run(antiga.id);
  await db.prepare("update acoes set criada_em = '2026-09-20T09:00:00' where id = ?").run(nova.id);
  await db.prepare(`insert into reunioes (data, semana, iniciada_em, encerrada_em, status)
    values ('2026-09-08', '2026-09-08', '2026-09-08T10:00:00', '2026-09-08T11:30:00', 'enviada')`).run();
  const pedido = (await db.prepare(`insert into pedidos_prazo (acao_id, usuario_id, prazo_atual, novo_prazo, justificativa, status, criado_em, decidido_em, decidido_por)
    values (?, 3, '2026-09-30', '2026-10-15', 'Teste', 'aprovado', '2026-09-05T09:00:00', '2026-09-06T09:00:00', 1)`).run(antiga.id)).lastInsertRowid;
  const total = (await db.prepare('select count(*) n from acoes').get()).n;

  assert.deepEqual(await aplicarMigracoes(db), [13]);

  assert.equal((await db.prepare('select count(*) n from acoes').get()).n, total, 'nenhuma ação some');
  assert.equal((await db.prepare('select apresentada_em from acoes where id = ?').get(antiga.id)).apresentada_em, '2026-09-08');
  assert.equal((await db.prepare('select apresentada_em from acoes where id = ?').get(nova.id)).apresentada_em, null, 'criada depois da reunião');
  const historico = await db.prepare('select acao_id, prazo_anterior, prazo_novo, origem, pedido_id from acao_prazos').all();
  assert.deepEqual(historico, [{ acao_id: antiga.id, prazo_anterior: '2026-09-30', prazo_novo: '2026-10-15', origem: 'pedido', pedido_id: pedido }]);
  assert.deepEqual(await aplicarMigracoes(db), [], 'reexecução não altera nada');
  assert.equal((await db.prepare('select count(*) n from acao_prazos').get()).n, 1, 'reexecução não duplica o histórico');
});
