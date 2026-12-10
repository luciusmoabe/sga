// Copia todos os dados do banco PostgreSQL do Agilis para outro banco PostgreSQL com o MESMO esquema (ex.: mover o banco para outra região).
// Não usa pg_dump: só o driver `pg` que o Agilis já tem. Não altera o banco de origem e recusa um destino que já tenha dados.
//
//   COPIAR_ORIGEM_URL=postgresql://... COPIAR_DESTINO_URL=postgresql://... node scripts/copiar-banco.mjs [--ensaio]
//
// - `--ensaio`: só confere o esquema e conta as linhas da origem; não grava nada no destino.
// - O destino precisa ter o esquema pronto (scripts/criar-banco-supabase.sql) e estar vazio.
// - Tudo acontece numa transação no destino: se algo falhar, nada fica gravado.
// - Depois de copiar, ajusta as sequências de identidade (os próximos ids seguem de onde pararam) e compara as contagens das duas pontas.
// - TLS verificado, como no resto do Agilis (`SGC_PG_CA_FILE` para a CA; `SGC_PG_SSL=disable` só para banco local).
import pg from 'pg';
import { configurarPg } from '../server/db.js';

const ensaio = process.argv.includes('--ensaio');
const origemUrl = process.env.COPIAR_ORIGEM_URL;
const destinoUrl = process.env.COPIAR_DESTINO_URL;
if (!origemUrl || !destinoUrl) throw new Error('Informe COPIAR_ORIGEM_URL e COPIAR_DESTINO_URL (as strings de conexão dos dois bancos).');
if (origemUrl === destinoUrl) throw new Error('Origem e destino são o mesmo banco.');

const aspas = (n) => `"${String(n).replace(/"/g, '""')}"`;
const origem = new pg.Pool({ ...configurarPg(origemUrl), max: 1 });
const destino = new pg.Pool({ ...configurarPg(destinoUrl), max: 1 });
const log = (m) => console.log(m);

async function tabelasDe(c) {
  const r = await c.query("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name");
  return r.rows.map((x) => x.table_name);
}
async function colunasDe(c, tabela) {
  const r = await c.query("select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position", [tabela]);
  return r.rows.map((x) => x.column_name);
}
/** Tabelas na ordem em que podem receber dados (quem é referenciado vem antes); referências a si mesma não contam. */
async function ordemDeCarga(c, tabelas) {
  const r = await c.query(`select cl.relname as filha, pa.relname as mae from pg_constraint k
    join pg_class cl on cl.oid = k.conrelid join pg_class pa on pa.oid = k.confrelid join pg_namespace n on n.oid = cl.relnamespace
    where k.contype = 'f' and n.nspname = 'public'`);
  const maes = new Map(tabelas.map((t) => [t, new Set()]));
  for (const { filha, mae } of r.rows) if (filha !== mae && maes.has(filha) && maes.has(mae)) maes.get(filha).add(mae);
  const pronta = []; const feitas = new Set();
  while (pronta.length < tabelas.length) {
    const proximas = tabelas.filter((t) => !feitas.has(t) && [...maes.get(t)].every((m) => feitas.has(m)));
    if (!proximas.length) { for (const t of tabelas) if (!feitas.has(t)) { pronta.push(t); feitas.add(t); } break; } // ciclo: o que sobrou vai no fim
    for (const t of proximas) { pronta.push(t); feitas.add(t); }
  }
  return pronta;
}

try {
  const [tabelasO, tabelasD] = [await tabelasDe(origem), await tabelasDe(destino)];
  const faltam = tabelasO.filter((t) => !tabelasD.includes(t));
  if (faltam.length) throw new Error(`O destino não tem estas tabelas: ${faltam.join(', ')}. Crie o esquema antes (scripts/criar-banco-supabase.sql).`);
  const colunas = new Map();
  for (const t of tabelasO) {
    const [co, cd] = [await colunasDe(origem, t), await colunasDe(destino, t)];
    if ([...co].sort().join() !== [...cd].sort().join()) throw new Error(`As colunas de "${t}" são diferentes nos dois bancos (origem: ${co.join(', ')}; destino: ${cd.join(', ')}). O destino precisa estar na mesma versão do esquema.`);
    colunas.set(t, co);
  }
  const contagemO = {};
  for (const t of tabelasO) contagemO[t] = Number((await origem.query(`select count(*) n from public.${aspas(t)}`)).rows[0].n);
  const total = Object.values(contagemO).reduce((a, b) => a + b, 0);
  log(`Origem: ${tabelasO.length} tabelas, ${total} linhas.`);
  for (const [t, n] of Object.entries(contagemO)) if (n) log(`  ${t}: ${n}`);
  const ocupadas = [];
  for (const t of tabelasO) if (Number((await destino.query(`select count(*) n from public.${aspas(t)}`)).rows[0].n) > 0) ocupadas.push(t);
  if (ocupadas.length) throw new Error(`O destino já tem dados em: ${ocupadas.join(', ')}. Use um banco vazio (apenas com o esquema).`);
  if (ensaio) { log('Ensaio: esquema compatível e destino vazio. Nada foi gravado.'); process.exit(0); }

  const ordem = await ordemDeCarga(origem, tabelasO);
  const cli = await destino.connect();
  try {
    await cli.query('begin');
    let semGatilhos = true;
    await cli.query('savepoint gatilhos');
    try { await cli.query('set local session_replication_role = replica'); } catch { await cli.query('rollback to savepoint gatilhos'); semGatilhos = false; log('Aviso: sem permissão para suspender as chaves estrangeiras; copiando na ordem das dependências.'); }
    for (const t of ordem) {
      const cols = colunas.get(t);
      if (!contagemO[t]) continue;
      const linhas = (await origem.query(`select * from public.${aspas(t)}`)).rows;
      const lote = Math.max(1, Math.min(200, Math.floor(60000 / cols.length)));
      for (let i = 0; i < linhas.length; i += lote) {
        const parte = linhas.slice(i, i + lote);
        const valores = []; const grupos = parte.map((l) => `(${cols.map((c) => { valores.push(l[c]); return `$${valores.length}`; }).join(',')})`);
        await cli.query(`insert into public.${aspas(t)} (${cols.map(aspas).join(',')}) overriding system value values ${grupos.join(',')}`, valores);
      }
      log(`  copiada ${t}: ${linhas.length}`);
    }
    // Identidade: o próximo id continua depois do maior copiado.
    const ident = await cli.query("select table_name from information_schema.columns where table_schema = 'public' and column_name = 'id' and is_identity = 'YES'");
    for (const { table_name: t } of ident.rows) {
      await cli.query(`select setval(pg_get_serial_sequence('public.${aspas(t)}', 'id'), coalesce((select max(id) from public.${aspas(t)}), 1), (select max(id) is not null from public.${aspas(t)}))`);
    }
    for (const t of tabelasO) {
      const n = Number((await cli.query(`select count(*) n from public.${aspas(t)}`)).rows[0].n);
      if (n !== contagemO[t]) throw new Error(`Contagem diferente em "${t}": origem ${contagemO[t]}, destino ${n}. Nada foi gravado.`);
    }
    await cli.query('commit');
    log(`Cópia concluída${semGatilhos ? '' : ' (na ordem das dependências)'}: ${total} linhas em ${tabelasO.length} tabelas, contagens conferidas.`);
  } catch (e) {
    await cli.query('rollback').catch(() => {});
    throw e;
  } finally { cli.release(); }
} finally {
  await origem.end().catch(() => {});
  await destino.end().catch(() => {});
}
