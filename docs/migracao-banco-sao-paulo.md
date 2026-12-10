# Roteiro: mover o banco de dados para São Paulo

**Por quê.** Em 09/12/2026, medindo a produção a partir do Brasil, a rota mais simples (`/api/saude`, só um `select 1`) levou de 0,28 a 0,36 s para responder, embora o servidor gastasse 17 ms. A função da Vercel roda em Washington (`iad1`), junto do banco; o que pesa é o caminho entre o navegador e os EUA, pago em **toda** requisição. Com o banco e a função em São Paulo, o esperado é cair para algo entre 50 e 80 ms por requisição, e uma troca de tela passa de cerca de 0,4 s para algo perto de 0,1 s.

**Ideia central.** O login usa o Supabase Auth só para conferir e-mail e senha (uma chamada do servidor, na hora de entrar); as sessões, as contas vinculadas (`auth_contas`) e todos os dados ficam no PostgreSQL do Agilis. Então dá para mover **só o banco** e deixar o projeto atual do Supabase cuidando do login: `SUPABASE_URL` não muda, os vínculos continuam valendo e ninguém precisa recriar conta. Só `DATABASE_URL` muda.

> Antes de tudo: confirme a região atual do banco de produção (Supabase → Project Settings → Infrastructure) e que `DATABASE_URL` na Vercel aponta para ele. O `.env` local do desenvolvedor mostrou um pooler em `ca-central-1` (Canadá); os projetos listados na conta do Supabase estavam em `us-east-2` e `us-west-2`.

## O que você precisa

- Acesso ao painel do Supabase (para criar o projeto) e à Vercel (variáveis de ambiente).
- Node 24 e o repositório do Agilis (`npm install`) no computador de quem fizer a migração. **Não precisa de `pg_dump` nem de `psql`**: o esquema vai por um arquivo SQL colado no SQL Editor e os dados são copiados por `scripts/copiar-banco.mjs`, que usa só o driver `pg` do próprio projeto.
- Uma janela curta (cerca de 30 minutos) **fora da reunião de terça, 10h**, com aviso aos usuários para não registrarem nada durante a troca.

## Passo 1: criar o banco novo

1. No Supabase, crie um projeto novo, região **South America (São Paulo)**, com um nome claro (ex.: `agilis-sp`). Guarde a senha do banco.
2. Em Connect, copie a string do **pooler em modo sessão** (porta 5432), a mesma modalidade usada hoje. Chame-a de `NOVO_URL`. O `DATABASE_URL` de hoje é o `ANTIGO_URL`.
3. No SQL Editor do projeto novo, cole e rode `scripts/criar-banco-supabase.sql`. Ele cria as 48 tabelas na versão 39 das migrações, liga a RLS e revoga o acesso público, tudo numa transação, e **recusa rodar** num banco que já tenha tabelas do Agilis. Não rode o bloco comentado do final (ele é só para um banco novo sem dados a copiar).
   Se houver migração nova depois da 39, este arquivo precisa ser gerado de novo (o cabeçalho explica) ou a migração aplicada no banco novo com `npm run migrate -- --postgres` antes da cópia.

## Passo 2: ensaio (sem tocar na produção)

1. Veja o que será copiado, sem gravar nada (confere o esquema dos dois lados, mostra as contagens e exige destino vazio):

   ```bash
   COPIAR_ORIGEM_URL="$ANTIGO_URL" COPIAR_DESTINO_URL="$NOVO_URL" node scripts/copiar-banco.mjs --ensaio
   ```

2. Copie de verdade (uma transação no destino: se falhar, nada fica gravado; as sequências de id são ajustadas e as contagens das duas pontas são comparadas no fim):

   ```bash
   COPIAR_ORIGEM_URL="$ANTIGO_URL" COPIAR_DESTINO_URL="$NOVO_URL" node scripts/copiar-banco.mjs
   ```

   O banco antigo só é lido. Para repetir o ensaio, apague as tabelas do projeto novo (ou crie outro) e rode o SQL do Passo 1 de novo.
3. Rode o migrador no banco novo; ele deve responder que não há nada a aplicar (a cópia traz `schema_migrations`):

   ```bash
   SGC_MIGRATION_DATABASE_URL="$NOVO_URL" npm run migrate -- --postgres
   ```

4. Rode `scripts/diagnostico-supabase.sql` no SQL Editor do projeto novo e confira que as tabelas têm RLS ligado.
5. Suba o Agilis localmente com `DATABASE_URL="$NOVO_URL"` (e o `SUPABASE_URL` de sempre), entre, abra algumas telas e confira os dados.
6. Meça a diferença: `curl -s -D - https://SEU_DOMINIO/api/saude | grep -i server-timing`. Depois do corte, o `app;dur` deve ficar abaixo de 10 ms (hoje, 17 ms) e o tempo total de `curl -w "%{time_total}"` deve cair muito.

## Passo 3: o corte (janela combinada)

1. Avise os usuários: "Agilis em manutenção por cerca de 30 minutos; não registre nada."
2. Apague as tabelas do projeto novo, rode de novo o SQL do Passo 1 e a cópia do Passo 2 (itens 2 e 3), agora valendo: a cópia captura tudo até aquele momento. O que for gravado depois dele **não** estará no banco novo, por isso o aviso.
3. Na Vercel, em Settings → Environment Variables (Production), troque `DATABASE_URL` por `NOVO_URL`. Guarde o valor antigo num lugar seguro (rollback).
4. No repositório, fixe a região da função em São Paulo e faça o deploy. Em `vercel.json`, acrescente na raiz:

   ```json
   "regions": ["gru1"]
   ```

   (No plano Hobby é permitida uma região.) Commit, push e espere o deploy ficar pronto.
5. Entre no sistema, abra Início, Minhas ações e uma ficha, e confira os dados. Teste uma gravação (um comentário numa ação de teste).

## Passo 4: conferir o ganho

- `/api/saude` com `Server-Timing` e `time_total` (como no ensaio).
- Nos logs da Vercel, procure linhas `"nivel":"lenta"`: depois do corte devem sumir ou ficar raras.
- Peça a dois ou três usuários para navegar pelas telas de sempre e dizer se mudou.

## Rollback

Se algo der errado até o fim da janela: volte `DATABASE_URL` ao valor antigo, remova `"regions"` do `vercel.json` (ou volte `iad1`), faça o deploy. O banco antigo não foi alterado e fica intacto. Só apague ou pause o projeto antigo depois de uns 30 dias de uso sem problema.

## Pontos de atenção

- **Login continua no projeto antigo.** Se esse projeto for pausado ou apagado, ninguém entra. Mantenha-o ativo enquanto o Agilis usar o Supabase Auth dele. Mover também o Auth (exportar `auth.users` mantendo os mesmos UUIDs e atualizar `auth_contas.projeto`) é possível, mas é outra operação e não é necessária para o ganho de velocidade.
- **Sessões.** As sessões (`auth_sessoes_senha`) vão junto na cópia e continuam valendo; se preferir, peça que todos entrem de novo.
- **Conexões.** Em produção na Vercel use o pooler em **modo transação** (porta **6543**) em `DATABASE_URL`: as funções ficam "congeladas" com a conexão aberta e o modo sessão (5432, limite de 15 clientes) esgotou mesmo com `PG_POOL_MAX=2` e `PG_IDLE_MS=5000` (erro `EMAXCONNSESSION`, 10/12/2026). O app não usa estado de sessão nem comandos preparados com nome, então funciona nesse modo (testado: consulta, transação e consultas em paralelo). Deixe o migrador (`SGC_MIGRATION_DATABASE_URL`) e o `scripts/copiar-banco.mjs` no modo sessão (5432). O projeto novo veio com limite de **15 clientes** no pooler (erro `EMAXCONNSESSION`, visto no corte de 10/12/2026): cada instância da função abre até `PG_POOL_MAX` conexões e as mantém por `PG_IDLE_MS`, e várias instâncias somadas estouram o limite. Na Vercel ficaram `PG_POOL_MAX=2` e `PG_IDLE_MS=5000` (com o banco na mesma região, cada consulta custa poucos milissegundos, então pouco se perde). Para folga maior, aumente o *Pool size* em Supabase → Project Settings → Database → Connection pooling.
- **Dados pessoais.** O banco passa a ficar em território brasileiro, o que simplifica o tratamento de dados pessoais; registre a mudança onde a instituição guarda a lista de operadores e locais de armazenamento.
- **Reunião de terça.** Não faça o corte perto do horário da reunião; deixe pelo menos um dia de folga antes dela para poder voltar atrás com calma.
