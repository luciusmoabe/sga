export const TABELAS_APP = ['empresas', 'secoes', 'usuarios', 'diretrizes', 'acoes', 'acao_comentarios', 'tempo',
  'pedidos_prazo', 'atualizacoes', 'combinados', 'config', 'reunioes', 'decisoes', 'impedimentos', 'acao_checklist', 'acao_prazos', 'avisos',
  'reuniao_informacoes', 'reuniao_participantes', 'ata_sugestoes', 'ata_revisoes', 'acao_vistas', 'lembretes_enviados', 'push_assinaturas',
  'reunioes_equipe', 'reuniao_equipe_participantes', 'reuniao_equipe_decisoes',
  'reuniao_equipe_informacoes', 'reuniao_equipe_acoes', 'secao_cabecalho_ata',
  'secao_config', 'secao_combinados', 'reuniao_equipe_sugestoes', 'reuniao_equipe_revisoes', 'atualizacoes_equipe', 'pontos_atencao', 'acao_diario', 'uso_telas', 'acao_aprovacoes', 'acao_modelos', 'acao_modelo_tarefas'];

// Escopo restrito aos objetos do Agilis. A conexão do backend usa proprietário
// ou papel administrado com BYPASSRLS; navegadores só acessam a API Express.
export function sqlSeguranca({ transacao = true } = {}) {
  const tabelas = [...TABELAS_APP, 'schema_migrations', 'auth_identidades', 'auth_sessoes', 'auth_fluxos',
    'auth_contas', 'auth_sessoes_senha', 'auth_tentativas'];
  return `${transacao ? 'begin;\n' : ''}do $seguranca$
declare tabela text; papel text; colunas text; sequencia text;
begin
  foreach tabela in array array[${tabelas.map(t => `'${t}'`).join(', ')}] loop
    if to_regclass(format('public.%I', tabela)) is null then continue; end if;
    execute format('alter table public.%I enable row level security', tabela);
    select string_agg(format('%I', column_name), ', ') into colunas from information_schema.columns
      where table_schema = 'public' and table_name = tabela;
    execute format('revoke all on table public.%I from public', tabela);
    execute format('revoke select (%s), insert (%s), update (%s), references (%s) on public.%I from public',
      colunas, colunas, colunas, colunas, tabela);
    foreach papel in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = papel) then
        execute format('revoke all on table public.%I from %I', tabela, papel);
        execute format('revoke select (%s), insert (%s), update (%s), references (%s) on public.%I from %I',
          colunas, colunas, colunas, colunas, tabela, papel);
      end if;
    end loop;
    if exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = tabela and column_name = 'id') then
      sequencia := pg_get_serial_sequence(format('public.%I', tabela), 'id');
      if sequencia is not null then
        execute format('revoke all on sequence %s from public', sequencia);
        foreach papel in array array['anon', 'authenticated'] loop
          if exists (select 1 from pg_roles where rolname = papel) then
            execute format('revoke all on sequence %s from %I', sequencia, papel);
          end if;
        end loop;
      end if;
    end if;
  end loop;
  if to_regprocedure('public.subarvore(integer)') is not null then
    revoke execute on function public.subarvore(integer) from public;
    foreach papel in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = papel) then
        execute format('revoke execute on function public.subarvore(integer) from %I', papel);
      end if;
    end loop;
  end if;
end $seguranca$;
${transacao ? 'commit;\n' : ''}`;
}
