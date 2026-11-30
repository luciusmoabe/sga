// PDF do relatório executivo de uma ação, montado inteiramente no navegador com jsPDF, como a ata (`pdf-ata.js`): mesmo papel
// (A4, margem esquerda de 2,5 cm e demais de 2 cm), mesma fonte e o mesmo cabeçalho com os brasões da instituição e da unidade
// (`desenharCabecalhoPdf`). O conteúdo vem pronto de `relatorio-acao.js` (regras puras); aqui só se desenha.
import { carregarJsPDF, desenharCabecalhoPdf } from './pdf-ata.js';
import { montarRelatorioAcao, nomeDoArquivoRelatorio, tempoBR } from './relatorio-acao.js';

const MARGEM_ESQ = 25; // mm
const MARGEM = 20;     // mm
const FONTE = 'helvetica';
const TEXTO = [20, 30, 24];
const SUAVE = [90, 100, 94];
const LINHA = [200, 208, 200];
// Fundo claro e texto escuro por tom (contraste de texto sobre o fundo acima de 4,5:1). O tom nunca vai sozinho: o rótulo sempre aparece escrito.
const TONS = {
  verde: { fundo: [222, 241, 228], texto: [20, 83, 45] },
  amarelo: { fundo: [253, 240, 205], texto: [120, 53, 15] },
  vermelho: { fundo: [252, 224, 224], texto: [153, 27, 27] },
  neutro: { fundo: [232, 234, 232], texto: [55, 65, 58] },
};

export async function baixarPdfRelatorioAcao(acao, { hoje, geradoEm, cabecalho = {}, termos = {} } = {}) {
  const jsPDF = await carregarJsPDF();
  const rel = montarRelatorioAcao(acao, { hoje, geradoEm, termos });
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const largPagina = doc.internal.pageSize.getWidth();
  const altPagina = doc.internal.pageSize.getHeight();
  const larg = largPagina - MARGEM_ESQ - MARGEM;
  const limite = altPagina - MARGEM - 6; // reserva espaço para o rodapé
  let y = MARGEM;

  const cor = (c) => doc.setTextColor(...c);
  const estilo = (negrito, tam, c = TEXTO) => { doc.setFont(FONTE, negrito ? 'bold' : 'normal'); doc.setFontSize(tam); cor(c); };
  const alturaDe = (tam) => tam * 0.3528 * 1.4; // mm por linha: corpo em pt, entrelinha de 1,4
  const garantir = (h) => { if (y + h > limite) { doc.addPage(); y = MARGEM; } };

  /** Escreve um texto com quebra de linha dentro de [x, x + largura] e devolve o espaço usado. Quebra de página linha a linha. */
  const texto = (conteudo, { x = MARGEM_ESQ, largura = larg, tam = 10, negrito = false, c = TEXTO, depois = 1.2 } = {}) => {
    estilo(negrito, tam, c);
    const passo = alturaDe(tam);
    for (const linha of doc.splitTextToSize(String(conteudo), largura)) {
      garantir(passo);
      doc.text(linha, x, y + passo * 0.75);
      y += passo;
    }
    y += depois;
  };
  const secao = (titulo) => {
    garantir(16);
    y += 3;
    estilo(true, 11.5, [31, 78, 90]);
    doc.text(titulo.toUpperCase(), MARGEM_ESQ, y + 4);
    y += 6;
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.3);
    doc.line(MARGEM_ESQ, y, MARGEM_ESQ + larg, y);
    y += 2.5;
  };
  const marcadores = (itens, opcoes = {}) => {
    for (const item of itens) {
      estilo(false, opcoes.tam ?? 10, TEXTO);
      garantir(alturaDe(opcoes.tam ?? 10));
      doc.text('•', MARGEM_ESQ + 1, y + alturaDe(opcoes.tam ?? 10) * 0.75);
      texto(item, { x: MARGEM_ESQ + 6, largura: larg - 6, tam: opcoes.tam ?? 10, depois: 0.8 });
    }
  };

  // ---- Cabeçalho institucional (os mesmos brasões e o mesmo texto da ata) ----
  y = await desenharCabecalhoPdf(doc, cabecalho, y);

  // ---- Título ----
  estilo(true, 9.5, SUAVE);
  doc.text('RELATÓRIO EXECUTIVO DA AÇÃO', MARGEM_ESQ + larg / 2, y, { align: 'center' });
  y += 6;
  estilo(true, 15, TEXTO);
  for (const linha of doc.splitTextToSize(rel.titulo, larg)) {
    doc.text(linha, MARGEM_ESQ + larg / 2, y, { align: 'center' });
    y += alturaDe(15);
  }
  estilo(false, 9.5, SUAVE);
  doc.text(`Ação nº ${rel.numero} · ${rel.secao}`, MARGEM_ESQ + larg / 2, y + 1, { align: 'center', maxWidth: larg });
  y += 8;

  // ---- Faixa da situação: rótulo escrito e frase; o fundo só reforça ----
  const tom = TONS[rel.situacao.tom] || TONS.neutro;
  estilo(false, 10, tom.texto);
  const frase = doc.splitTextToSize(rel.situacao.texto, larg - 8);
  const alturaFaixa = 11 + frase.length * alturaDe(10);
  garantir(alturaFaixa);
  doc.setFillColor(...tom.fundo); doc.setDrawColor(...tom.texto); doc.setLineWidth(0.4);
  doc.roundedRect(MARGEM_ESQ, y, larg, alturaFaixa, 1.5, 1.5, 'FD');
  estilo(true, 11, tom.texto);
  doc.text(`SITUAÇÃO: ${rel.situacao.rotulo.toUpperCase()}`, MARGEM_ESQ + 4, y + 6);
  estilo(false, 10, tom.texto);
  frase.forEach((l, i) => doc.text(l, MARGEM_ESQ + 4, y + 11.2 + i * alturaDe(10)));
  y += alturaFaixa + 3;

  // ---- Resumo executivo ----
  secao('Resumo executivo');
  for (const p of rel.resumo) texto(p, { depois: 1.6 });

  // ---- O que pede decisão ----
  secao('O que pede atenção ou decisão');
  if (rel.decisao.length) marcadores(rel.decisao);
  else texto('Nada pendente de decisão neste momento.', { c: SUAVE });

  // ---- Ficha ----
  secao('Ficha da ação');
  const colRotulo = 42;
  for (const [rotulo, valor] of rel.ficha) {
    const linhas = doc.splitTextToSize(String(valor), larg - colRotulo);
    const h = Math.max(1, linhas.length) * alturaDe(10);
    garantir(h);
    estilo(true, 9.5, SUAVE);
    doc.text(rotulo, MARGEM_ESQ, y + alturaDe(10) * 0.75);
    estilo(false, 10, TEXTO);
    linhas.forEach((l, i) => doc.text(l, MARGEM_ESQ + colRotulo, y + alturaDe(10) * 0.75 + i * alturaDe(10)));
    y += h + 0.8;
  }
  if (rel.prazos.length) {
    y += 1;
    texto('Histórico de prazos', { negrito: true, tam: 9.5, c: SUAVE, depois: 0.6 });
    marcadores(rel.prazos, { tam: 9.5 });
  }

  // ---- Tarefas ----
  secao(`Tarefas${rel.tarefas.total ? ` (${rel.tarefas.feitas} de ${rel.tarefas.total} ${rel.tarefas.total === 1 ? 'feita' : 'feitas'})` : ''}`);
  if (!rel.tarefas.total) texto('Nenhuma tarefa cadastrada.', { c: SUAVE });
  for (const t of rel.tarefas.itens) {
    const situacao = t.feita ? 'Feita' : t.atrasada ? 'Atrasada' : 'A fazer';
    const detalhe = [t.data && `data ${t.data}`, t.quem].filter(Boolean).join(' · ');
    const linhas = doc.splitTextToSize(`${t.texto}${detalhe ? `  (${detalhe})` : ''}`, larg - 22);
    garantir(Math.max(1, linhas.length) * alturaDe(10));
    estilo(true, 9, t.atrasada ? TONS.vermelho.texto : t.feita ? TONS.verde.texto : SUAVE);
    doc.text(situacao, MARGEM_ESQ, y + alturaDe(10) * 0.75);
    estilo(false, 10, TEXTO);
    linhas.forEach((l, i) => doc.text(l, MARGEM_ESQ + 22, y + alturaDe(10) * 0.75 + i * alturaDe(10)));
    y += linhas.length * alturaDe(10) + 0.8;
  }
  if (rel.tarefas.restantes) texto(`E mais ${rel.tarefas.restantes} ${rel.tarefas.restantes === 1 ? 'tarefa' : 'tarefas'}, na ficha da ação.`, { c: SUAVE, tam: 9.5 });

  // ---- Impedimentos e pontos de atenção ----
  if (rel.impedimentos.total || rel.pontosAtencao.length) {
    secao(`Impedimentos${rel.impedimentos.total ? ` (${rel.impedimentos.abertos} aberto${rel.impedimentos.abertos === 1 ? '' : 's'} de ${rel.impedimentos.total})` : ''}`);
    for (const i of rel.impedimentos.itens) {
      const rotulo = i.aberto ? (i.critico ? 'ABERTO · CRÍTICO' : 'ABERTO') : 'RESOLVIDO';
      texto(`${rotulo} · desde ${i.desde}`, { negrito: true, tam: 9, c: i.aberto ? TONS.vermelho.texto : TONS.verde.texto, depois: 0.2 });
      texto(i.texto, { depois: i.resolucao ? 0.2 : 1.4 });
      if (i.resolucao) texto(i.resolucao, { tam: 9.5, c: SUAVE, depois: 1.4 });
    }
    if (rel.impedimentos.restantes) texto(`E mais ${rel.impedimentos.restantes}, na ficha da ação.`, { c: SUAVE, tam: 9.5 });
    if (rel.pontosAtencao.length) {
      texto('Pontos de atenção ativos', { negrito: true, tam: 9.5, c: SUAVE, depois: 0.6 });
      marcadores(rel.pontosAtencao, { tam: 9.5 });
    }
  }

  // ---- Últimos registros do diário ----
  if (rel.diario.total) {
    secao(`Últimos registros do diário (${rel.diario.itens.length} de ${rel.diario.total})`);
    for (const d of rel.diario.itens) {
      texto(`${d.data} · ${d.tipo}${d.autor ? ` · ${d.autor}` : ''}${d.tarefa ? ` · tarefa: ${d.tarefa}` : ''}${d.minutos ? ` · ${tempoBR(d.minutos)}` : ''}`, { negrito: true, tam: 9, c: SUAVE, depois: 0.2 });
      // O registro sai por inteiro, respeitando as quebras de linha de quem o escreveu (parágrafos e listas).
      for (const linha of d.texto.split('\n')) { if (linha) texto(linha, { depois: 0.5 }); else y += 1.5; }
      if (d.referencia) texto(`Referência: ${d.referencia}`, { tam: 9, c: SUAVE, depois: 0.5 });
      y += 1.2;
    }
  }

  // ---- Rodapé em todas as páginas ----
  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.2);
    doc.line(MARGEM_ESQ, altPagina - MARGEM + 2, largPagina - MARGEM, altPagina - MARGEM + 2);
    estilo(false, 8.5, [110, 120, 112]);
    doc.text(`Relatório executivo · ação nº ${rel.numero} · gerado em ${rel.geradoEm} · Agilis`, MARGEM_ESQ, altPagina - MARGEM + 6);
    doc.text(`Página ${i} de ${total}`, largPagina - MARGEM, altPagina - MARGEM + 6, { align: 'right' });
  }

  doc.save(nomeDoArquivoRelatorio(acao));
}
