// Relatório das ações estratégicas: o botão em Ações (Diretor) e em Minhas ações (chefe) abre o diálogo e baixa o PDF e o Word, só com as
// ações marcadas com a estrela. As regras do conteúdo têm teste próprio em test/relatorio-estrategicas.test.js.
// `RELATORIO_ESTRATEGICAS_SAIDA=pasta` guarda uma cópia dos arquivos gerados, para conferir o desenho a olho.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, DIRETOR, subir } from './ajuda.js';

const MEMBRO = 41;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lê uma entrada de um .zip (o .docx) pelo diretório central. */
function lerEntrada(arquivo, nome) {
  const b = fs.readFileSync(arquivo);
  const fim = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let pos = b.readUInt32LE(fim + 16);
  for (let n = b.readUInt16LE(fim + 10); n > 0; n--) {
    const metodo = b.readUInt16LE(pos + 10), tam = b.readUInt32LE(pos + 20), nomeLen = b.readUInt16LE(pos + 28), extra = b.readUInt16LE(pos + 30), com = b.readUInt16LE(pos + 32), desl = b.readUInt32LE(pos + 42);
    const achado = b.subarray(pos + 46, pos + 46 + nomeLen).toString();
    if (achado === nome) {
      const ini = desl + 30 + b.readUInt16LE(desl + 26) + b.readUInt16LE(desl + 28);
      const dados = b.subarray(ini, ini + tam);
      return (metodo === 8 ? zlib.inflateRawSync(dados) : dados).toString('utf8');
    }
    pos += 46 + nomeLen + extra + com;
  }
  return null;
}

async function esperarArquivos(pasta, extensoes) {
  for (let i = 0; i < 200; i++) {
    const achados = extensoes.map((e) => fs.readdirSync(pasta).find((f) => f.endsWith(e) && !f.endsWith('.crdownload')));
    if (achados.every(Boolean)) return achados.map((f) => path.join(pasta, f));
    await pausa(100);
  }
  throw new Error('Os arquivos do relatório não foram baixados.');
}

async function preparar(app) {
  await app.db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(MEMBRO, 'Marina Costa', 'marina@exemplo.invalid', 'membro', 2);
  const nova = async (titulo, extra = {}) => (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo, detalhe: 'Detalhe da ação.', prazo: '2026-12-31', prioridade: 'alta', responsavel_id: MEMBRO, ...extra })).dados.id;
  const a = await nova('Modernizar o sistema de compras');
  const b = await nova('Consolidar o plano anual de contratações');
  await nova('Organizar o arquivo da seção'); // comum: nunca entra no relatório
  for (const id of [a, b]) await app.api(CHEFE_COF, 'POST', `/acoes/${id}/estrategica`, { estrategica: true });
  await app.api(CHEFE_COF, 'POST', `/acoes/${a}/checklist`, { texto: 'Levantar os requisitos com as seções' });
  await app.api(CHEFE_COF, 'POST', `/acoes/${a}/impedimentos`, { descricao: 'Falta a aprovação do orçamento', critico: true });
  await app.api(CHEFE_COF, 'POST', `/acoes/${a}/diario`, { tipo: 'andamento', texto: 'Reunião com o fornecedor FIMDOREGISTRO' });
  await app.api(CHEFE_COF, 'PUT', '/reunioes-equipe/cabecalho', { ata_cabecalho: 'Centro de Orçamento e Finanças\nRelatórios', ata_brasao: PNG, ata_brasao_esq: PNG });
  await app.db.prepare('update acoes set prazo = ? where id = ?').run('2026-09-15', a); // vencida em relação ao "agora" do teste
  return { a, b };
}

async function gerar(app, p, pasta) {
  const cdp = await app.navegador.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: pasta, eventsEnabled: false });
  await p.waitForSelector('#btn-rel-estrategicas');
  await p.click('#btn-rel-estrategicas');
  await p.waitForSelector('dialog[open] input[name=pdf]');
  return p;
}

test('Diretor gera o relatório das estratégicas em PDF e Word, sem as ações comuns', async (t) => {
  const app = await subir(t); if (!app) return;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-estr-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  await preparar(app);

  const p = await app.abrir(DIRETOR, '#/acoes');
  await gerar(app, p, pasta);
  assert.match(await p.$eval('dialog[open]', (d) => d.innerText), /2<\/b>|em curso/, 'o diálogo conta as ações estratégicas');
  if (process.env.RELATORIO_ESTRATEGICAS_SAIDA) { fs.mkdirSync(process.env.RELATORIO_ESTRATEGICAS_SAIDA, { recursive: true }); await p.screenshot({ path: path.join(process.env.RELATORIO_ESTRATEGICAS_SAIDA, 'dialogo.png') }); }
  // Cada caixa de marcar fica na mesma linha do seu texto (não empilhada, nem solta no meio do diálogo).
  const alinhadas = await p.evaluate(() => [...document.querySelectorAll('dialog[open] .opcao-marca')].map((l) => {
    const c = l.querySelector('input').getBoundingClientRect(), t = l.querySelector('span').getBoundingClientRect();
    return Math.abs((c.top + c.height / 2) - (t.top + t.height / 2)) < 6 && c.right <= t.left + 1 && c.left - document.querySelector('dialog[open] form').getBoundingClientRect().left < 60;
  }));
  assert.deepEqual(alinhadas, [true, true, true], 'as três opções têm a caixa à esquerda do texto, na mesma linha');
  const axe = fs.readFileSync(app.caminhoAxe, 'utf8');
  await p.evaluate(axe);
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((x) => `${x.id}: ${x.nodes[0].html.slice(0, 80)}`));
  assert.deepEqual(v, [], 'o diálogo passa no axe');
  await p.click('dialog[open] button[type=submit]');
  const [pdf, docx] = await esperarArquivos(pasta, ['.pdf', '.docx']);

  assert.match(path.basename(pdf), /^relatorio-acoes-estrategicas-\d{4}-\d{2}-\d{2}\.pdf$/);
  const textoPdf = fs.readFileSync(pdf).toString('latin1');
  assert.equal(textoPdf.slice(0, 5), '%PDF-');
  assert.ok(textoPdf.includes('Modernizar o sistema de compras') && textoPdf.includes('Consolidar o plano anual'), 'as estratégicas estão no PDF');
  assert.ok(!textoPdf.includes('Organizar o arquivo da seção'), 'ação comum não entra no PDF');
  assert.ok(textoPdf.includes('FIMDOREGISTRO'), 'a ficha leva o diário');

  const xml = lerEntrada(docx, 'word/document.xml');
  assert.ok(xml, 'o .docx é um arquivo zip com word/document.xml');
  assert.ok(xml.includes('Modernizar o sistema de compras') && xml.includes('Consolidar o plano anual'), 'as estratégicas estão no Word');
  assert.ok(!xml.includes('Organizar o arquivo da seção'), 'ação comum não entra no Word');
  assert.ok(xml.includes('Falta a aprovação do orçamento') && xml.includes('FIMDOREGISTRO'), 'a ficha leva impedimentos e diário');
  assert.ok(fs.readFileSync(docx).includes(Buffer.from('word/media/')), 'os brasões entram no Word');
  assert.deepEqual(p.errosDaPagina, []);
  if (process.env.RELATORIO_ESTRATEGICAS_SAIDA) { fs.mkdirSync(process.env.RELATORIO_ESTRATEGICAS_SAIDA, { recursive: true }); for (const f of [pdf, docx]) fs.copyFileSync(f, path.join(process.env.RELATORIO_ESTRATEGICAS_SAIDA, path.basename(f))); }
});

test('o chefe gera pelo botão de Minhas ações; Membro não vê o botão', async (t) => {
  const app = await subir(t); if (!app) return;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-estr-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  await preparar(app);

  const m = await app.abrir(MEMBRO, '#/minhas-acoes');
  await m.waitForSelector('#btn-nova-acao, .cartao, .vazio');
  assert.equal(!!(await m.$('#btn-rel-estrategicas')), false, 'o membro não vê o botão');
  await m.close();

  const p = await app.abrir(CHEFE_COF, '#/minhas-acoes');
  await gerar(app, p, pasta);
  await p.evaluate(() => { document.querySelector('dialog[open] input[name=docx]').click(); }); // só PDF
  await p.click('dialog[open] button[type=submit]');
  const [pdf] = await esperarArquivos(pasta, ['.pdf']);
  assert.ok(fs.readFileSync(pdf).toString('latin1').includes('Modernizar o sistema de compras'));
  assert.equal(fs.readdirSync(pasta).filter((f) => f.endsWith('.docx')).length, 0, 'sem o Word marcado, só o PDF é gerado');
});
