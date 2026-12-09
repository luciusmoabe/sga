# Roteiro: mover o banco de dados para São Paulo

**Por quê.** Em 09/12/2026, medindo a produção a partir do Brasil, a rota mais simples (`/api/saude`, só um `select 1`) levou de 0,28 a 0,36 s para responder, embora o servidor gastasse 17 ms. A função da Vercel roda em Washington (`iad1`), junto do banco; o que pesa é o caminho entre o navegador e os EUA, pago em **toda** requisição. Com o banco e a função em São Paulo, o esperado é cair para algo entre 50 e 80 ms por requisição, e uma troca de tela passa de cerca de 0,4 s para algo perto de 0,1 s.

**Ideia central.** O login usa o Supabase Auth só para conferir e-mail e senha (uma chamada do servidor, na hora de entrar); as sessões, as contas vinculadas (`auth_contas`) e todos os dados ficam no PostgreSQL do Agilis. Então dá para mover **só o banco** e deixar o projeto atual do Supabase cuidando do login: `SUPABASE_URL` não muda, os vínculos continuam valendo e ninguém precisa recriar conta. Só `DATABASE_URL` muda.

> Antes de tudo: confirme a região atual do banco de produção (Supabase → Project Settings → Infrastructure) e que `DATABASE_URL` na Vercel aponta para ele. O `.env` local do desenvolvedor mostrou um pooler em `ca-central-1` (Canadá); os projetos listados na conta do Supabase estavam em `us-east-2` e `us-west-2`.

## O que você precisa

- Acesso ao painel do Supabase (para criar o projeto) e à Vercel (variáveis de ambiente).
- `pg_dump` e `psql` na versão 17 (a do Supabase) no computador de quem fizer a migração.
- Uma janela curta (cerca de 30 minutos) **fora da reunião de terça, 10h**, com aviso aos usuários para não registrarem nada durante a troca.

## Passo 1: criar o banco novo

1. No Supabase, crie um projeto novo, região **South America (São Paulo)**, com um nome claro (ex.: `agilis-sp`). Guarde a senha do banco.
2. Em Connect, copie a string do **pooler em modo sessão** (porta 5432), a mesma modalidade usada hoje. Chame-a de `NOVO_URL`.
3. Não crie tabelas nem ative nada no projeto novo: o dump traz o esquema inteiro.

## Passo 2: ensaio (sem tocar na produção)

1. Dump do banco atual (`ANTIGO_URL` é o `DATABASE_URL` de hoje). Só o esquema `public`; o `auth` do Supabase não entra:

   ```bash
   pg_dump "$ANTIGO_URL" --schema=public --no-owner --format=custom --file=agilis.dump
   ```

2. Restaure no banco novo:

   ```bash
   pg_restore --no-owner --dbname="$NOVO_URL" --clean --if-exists agilis.dump
   ```

3. Confira que nada se perdeu: `scripts/contagem-registros.js` (ou `select count(*)` das tabelas principais nos dois bancos) deve dar os mesmos números, e `select max(id) from schema_migrations` deve dar 39 (ou a última versão em uso).
4. Rode o migrador no banco novo; ele deve responder que não há nada a aplicar:

   ```bash
   SGC_MIGRATION_DATABASE_URL="$NOVO_URL" npm run migrate -- --postgres
   ```

5. Reaplique as restrições de acesso (é idempotente), pelo SQL Editor do projeto novo: `server/seguranca-supabase.sql`. Depois rode `scripts/diagnostico-supabase.sql` e confira que as tabelas têm RLS ligado.
6. Suba o Agilis localmente com `DATABASE_URL="$NOVO_URL"` (e o `SUPABASE_URL` de sempre), entre, abra algumas telas e confira os dados.
7. Meça a diferença: `curl -s -D - https://SEU_DOMINIO/api/saude | grep -i server-timing`. Depois do corte, o `app;dur` deve ficar abaixo de 10 ms (hoje, 17 ms) e o tempo total de `curl -w "%{time_total}"` deve cair muito.

## Passo 3: o corte (janela combinada)

1. Avise os usuários: "Agilis em manutenção por cerca de 30 minutos; não registre nada."
2. Repita o dump e o restore do Passo 2 (itens 1 a 5), agora valendo: o dump novo captura tudo até aquele momento. O que for gravado depois dele **não** estará no banco novo, por isso o aviso.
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
- **Sessões.** As sessões (`auth_sessoes_senha`) vão junto no dump e continuam valendo; se preferir, peça que todos entrem de novo.
- **Conexões.** Mantenha o pooler em modo sessão e o `PG_POOL_MAX` atual. Se o novo projeto tiver outro limite de clientes, ajuste `PG_POOL_MAX` e `PG_IDLE_MS` na Vercel.
- **Dados pessoais.** O banco passa a ficar em território brasileiro, o que simplifica o tratamento de dados pessoais; registre a mudança onde a instituição guarda a lista de operadores e locais de armazenamento.
- **Reunião de terça.** Não faça o corte perto do horário da reunião; deixe pelo menos um dia de folga antes dela para poder voltar atrás com calma.
