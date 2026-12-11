// Implementação da versão 41: modelos de ação pessoais. Alterações futuras exigem uma nova migração.
//
// Só acrescenta uma coluna com valor padrão (a versão anterior do código continua funcionando): `acao_modelos.pessoal` (0 ou 1).
// O modelo pessoal só é visto e usado por quem o criou (`criado_por`); o da seção (`pessoal = 0`) segue valendo para a seção e as de baixo.
export async function aplicarModelosPessoais(db) {
  const colunas = db.isPg
    ? await db.prepare("select column_name as nome from information_schema.columns where table_schema = current_schema() and table_name = 'acao_modelos'").all()
    : (await db.prepare('pragma table_info(acao_modelos)').all()).map((c) => ({ nome: c.name }));
  if (!colunas.some((c) => c.nome === 'pessoal')) await db.exec('alter table acao_modelos add column pessoal integer not null default 0');
}
