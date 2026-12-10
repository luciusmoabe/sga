// Implementação da versão 40: ações estratégicas. Alterações futuras exigem uma nova migração.
//
// Só acrescenta uma coluna com valor padrão (a versão anterior do código continua funcionando): `acoes.estrategica` (0 ou 1).
// A marcação é do Diretor, do Apoio e do Administrador; ela não muda semáforo, status, prazo nem a regra de validação.
export async function aplicarEstrategica(db) {
  const colunas = db.isPg
    ? await db.prepare("select column_name as nome from information_schema.columns where table_schema = current_schema() and table_name = 'acoes'").all()
    : (await db.prepare('pragma table_info(acoes)').all()).map((c) => ({ nome: c.name }));
  if (!colunas.some((c) => c.nome === 'estrategica')) await db.exec('alter table acoes add column estrategica integer not null default 0');
}
