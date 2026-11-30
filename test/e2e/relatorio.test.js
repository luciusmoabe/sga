// Relatório executivo da ação: o botão na ficha da ação baixa o PDF (com o cabeçalho e os brasões da instituição) para os perfis de
// gestão e não aparece para Consulta e Membro. O conteúdo do relatório tem teste próprio em test/relatorio-acao.test.js.
// `RELATORIO_SAIDA=caminho.pdf` guarda uma cópia do PDF gerado, para conferir o desenho a olho.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFE_COF, DIRETOR, subir } from './ajuda.js';

const CONSULTA = 40, MEMBRO = 41;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function baixar(app, p, pasta) {
  const cdp = await app.navegador.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: pasta, eventsEnabled: false });
  await p.evaluate(() => document.querySelector('[data-relatorio-pdf]').click());
  for (let i = 0; i < 100; i++) {
    const pronto = fs.readdirSync(pasta).find((f) => f.endsWith('.pdf'));
    if (pronto) return path.join(pasta, pronto);
    await pausa(100);
  }
  throw new Error('O PDF do relatório não foi baixado.');
}

async function preparar(app) {
  await app.db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(CONSULTA, 'Rita Consulta', 'rita@exemplo.invalid', 'consulta', null);
  await app.db.prepare('insert into usuarios (id, nome, email, perfil, secao_id) values (?,?,?,?,?)').run(MEMBRO, 'Marina Costa', 'marina@exemplo.invalid', 'membro', 2);
  const id = (await app.api(CHEFE_COF, 'POST', '/acoes', { titulo: 'Elaborar o plano de contratações', detalhe: 'Consolidar as demandas das seções.', prazo: '2026-12-31', prioridade: 'alta', responsavel_id: MEMBRO })).dados.id;
  // Conteúdo de sobra para o relatório passar de uma página: o corte de "e mais N" também aparece.
  for (let i = 1; i <= 14; i++) await app.api(CHEFE_COF, 'POST', `/acoes/${id}/checklist`, { texto: `Tarefa ${i}: reunir, conferir e consolidar as informações enviadas pela seção ${i}` });
  await app.api(CHEFE_COF, 'POST', `/acoes/${id}/impedimentos`, { descricao: 'Falta o termo de referência', critico: true });
  // O registro mais recente é longo (bem acima de 420 caracteres) e termina numa marca: o relatório não pode cortá-lo.
  for (let i = 1; i <= 6; i++) await app.api(CHEFE_COF, 'POST', `/acoes/${id}/diario`, { tipo: 'andamento', texto: `Registro ${i}: contato com a seção e conferência dos valores, com a pendência anotada para a próxima semana. `.repeat(i === 6 ? 9 : 3) + (i === 6 ? 'FIMDOREGISTRO' : '') });
  // Cabeçalho próprio da seção, com os dois brasões: o relatório usa o mesmo das atas.
  await app.api(CHEFE_COF, 'PUT', '/reunioes-equipe/cabecalho', { ata_cabecalho: 'Centro de Orçamento e Finanças\nAta da equipe', ata_brasao: PNG, ata_brasao_esq: PNG });
  await app.db.prepare('update acoes set prazo = ? where id = ?').run('2026-09-15', id); // vencida em relação ao "agora" do teste (22/09)
  return id;
}

test('Diretor baixa o relatório executivo da ação a partir da ficha', async (t) => {
  const app = await subir(t); if (!app) return;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'relatorio-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const id = await preparar(app);

  const p = await app.abrir(DIRETOR, `#/acao/${id}`);
  await p.waitForSelector('dialog[open] [data-relatorio-pdf]');
  const arquivo = await baixar(app, p, pasta);
  assert.match(path.basename(arquivo), /^relatorio-acao-\d+-elaborar-o-plano-de-contratacoes\.pdf$/);
  const bytes = fs.readFileSync(arquivo);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', 'o arquivo é um PDF');
  assert.ok(bytes.length > 3000, 'o PDF tem conteúdo');
  // Mais de uma página: o rodapé numera "Página 1 de N" com N > 1 (o texto do PDF do jsPDF vai sem compressão de fluxo dos textos curtos).
  const paginas = (bytes.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.ok(paginas >= 2, `o relatório de uma ação grande passa de uma página (achou ${paginas})`);
  const texto = bytes.toString('latin1');
  assert.equal((texto.match(/\/Subtype\s*\/Image/g) || []).length, 2, 'os dois brasões (esquerda e direita) entram no cabeçalho do PDF');
  assert.ok(texto.includes('FIMDOREGISTRO'), 'o registro do diário sai por inteiro, até a última palavra');
  assert.deepEqual(p.errosDaPagina, []);
  if (process.env.RELATORIO_SAIDA) fs.copyFileSync(arquivo, process.env.RELATORIO_SAIDA);
});

test('Consulta e Membro não veem o botão do relatório; o chefe da seção vê', async (t) => {
  const app = await subir(t); if (!app) return;
  const id = await preparar(app);
  for (const [uid, esperado] of [[CONSULTA, false], [MEMBRO, false], [CHEFE_COF, true]]) {
    const p = await app.abrir(uid, `#/acao/${id}`);
    await p.waitForSelector('dialog[open]');
    assert.equal(!!(await p.$('[data-relatorio-pdf]')), esperado, `perfil ${uid}: botão ${esperado ? 'presente' : 'ausente'}`);
    await p.close();
  }
});
