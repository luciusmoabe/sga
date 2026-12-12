// PDF do relatório das ações estratégicas, montado no navegador com jsPDF, com o mesmo papel, margens e cabeçalho institucional da ata
// e do relatório executivo da ação. O conteúdo vem de `relatorio-estrategicas.js` (regras puras); aqui só se desenha.
import { carregarJsPDF, desenharCabecalhoPdf } from './pdf-ata.js';
import { montarRelatorioEstrategicas, nomeDoArquivoEstrategicas, tempoBR } from './relatorio-estrategicas.js';

const MARGEM_ESQ = 25; // mm
const MARGEM = 20;     // mm
const FONTE = 'helvetica';
const TEXTO = [20, 30, 24];
const SUAVE = [90, 100, 94];
const LINHA = [200, 208, 200];
const PETROLEO = [31, 78, 90];
const TONS = {
  verde: { fundo: [222, 241, 228], texto: [20, 83, 45] },
  amarelo: { fundo: [253, 240, 205], texto: [120, 53, 15] },
  vermelho: { fundo: [252, 224, 224], texto: [153, 27, 27] },
  neutro: { fundo: [232, 234, 232], texto: [55, 65, 58] },
};

/** Monta o PDF e devolve `{ doc, nome }`; `baixarPdfEstrategicas` salva. */
export async function montarPdfEstrategicas(acoes, { hoje, geradoEm, escopo, incluirConcluidas, cabecalho = {}, termos = {} } = {}) {
  const jsPDF = await carregarJsPDF();
  const rel = montarRelatorioEstrategicas(acoes, { hoje, geradoEm, escopo, incluirConcluidas, termos });
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const largPagina = doc.internal.pageSize.getWidth();
  const altPagina = doc.internal.pageSize.getHeight();
  const larg = largPagina - MARGEM_ESQ - MARGEM;
  const limite = altPagina - MARGEM - 6;
  let y = MARGEM;

  const estilo = (negrito, tam, c = TEXTO) => { doc.setFont(FONTE, negrito ? 'bold' : 'normal'); doc.setFontSize(tam); doc.setTextColor(...c); };
  const alturaDe = (tam) => tam * 0.3528 * 1.4;
  const garantir = (h) => { if (y + h > limite) { doc.addPage(); y = MARGEM; return true; } return false; };
  const texto = (conteudo, { x = MARGEM_ESQ, largura = larg, tam = 10, negrito = false, c = TEXTO, depois = 1.2 } = {}) => {
    estilo(negrito, tam, c);
    const passo = alturaDe(tam);
    for (const linha of doc.splitTextToSize(String(conteudo), largura)) { garantir(passo); doc.text(linha, x, y + passo * 0.75); y += passo; }
    y += depois;
  };
  const secao = (titulo) => {
    garantir(18); y += 3;
    estilo(true, 11.5, PETROLEO);
    doc.text(titulo.toUpperCase(), MARGEM_ESQ, y + 4); y += 6;
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.3);
    doc.line(MARGEM_ESQ, y, MARGEM_ESQ + larg, y); y += 2.5;
  };
  const marcadores = (itens, tam = 10) => {
    for (const item of itens) {
      estilo(false, tam); garantir(alturaDe(tam));
      doc.text('•', MARGEM_ESQ + 1, y + alturaDe(tam) * 0.75);
      texto(item, { x: MARGEM_ESQ + 6, largura: larg - 6, tam, depois: 0.8 });
    }
  };
  /** Tabela com cabeçalho repetido a cada página. `cols`: [{ t, w (peso), alinhar, tom? }]; `linhas`: [{ celulas: [...], tom }]. */
  const tabela = (cols, linhas, tam = 8.5) => {
    const soma = cols.reduce((s, c) => s + c.w, 0);
    const ws = cols.map((c) => (c.w / soma) * larg);
    const passo = alturaDe(tam);
    const cabeca = () => {
      garantir(passo + 3);
      doc.setFillColor(...PETROLEO); doc.rect(MARGEM_ESQ, y, larg, passo + 2, 'F');
      estilo(true, tam, [255, 255, 255]);
      let x = MARGEM_ESQ;
      cols.forEach((c, i) => { doc.text(c.t, c.alinhar === 'r' ? x + ws[i] - 1.5 : x + 1.5, y + 1 + passo * 0.75, { align: c.alinhar === 'r' ? 'right' : 'left' }); x += ws[i]; });
      y += passo + 2;
    };
    cabeca();
    linhas.forEach((l, k) => {
      const partes = l.celulas.map((v, i) => doc.splitTextToSize(String(v), ws[i] - 3));
      const h = Math.max(...partes.map((p) => p.length)) * passo + 2;
      if (y + h > limite) { doc.addPage(); y = MARGEM; cabeca(); }
      if (k % 2) { doc.setFillColor(244, 247, 244); doc.rect(MARGEM_ESQ, y, larg, h, 'F'); }
      let x = MARGEM_ESQ;
      partes.forEach((p, i) => {
        const tomCel = cols[i].tom && TONS[l.tom];
        estilo(!!tomCel, tam, tomCel ? tomCel.texto : TEXTO);
        p.forEach((ln, j) => doc.text(ln, cols[i].alinhar === 'r' ? x + ws[i] - 1.5 : x + 1.5, y + 1 + passo * 0.75 + j * passo, { align: cols[i].alinhar === 'r' ? 'right' : 'left' }));
        x += ws[i];
      });
      y += h;
    });
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.2); doc.line(MARGEM_ESQ, y, MARGEM_ESQ + larg, y);
    y += 3;
  };

  // ---- Cabeçalho institucional e título ----
  y = await desenharCabecalhoPdf(doc, cabecalho, y);
  estilo(true, 9.5, SUAVE);
  doc.text('RELATÓRIO EXECUTIVO', MARGEM_ESQ + larg / 2, y, { align: 'center' }); y += 7;
  estilo(true, 18, TEXTO);
  doc.text(rel.titulo, MARGEM_ESQ + larg / 2, y, { align: 'center', maxWidth: larg }); y += 7;
  estilo(false, 10, SUAVE);
  doc.text(`${rel.subtitulo} · situação em ${rel.dataBase}`, MARGEM_ESQ + larg / 2, y, { align: 'center', maxWidth: larg }); y += 8;

  // ---- Indicadores: quadro de 4 colunas ----
  const ind = rel.indicadores;
  const caixas = [
    ['Ações estratégicas', ind.total, 'neutro'], ['Concluídas', `${ind.concluidas} (${ind.conclusaoPct}%)`, 'verde'], ['Em andamento', ind.emAndamento, 'neutro'], ['A fazer', ind.aFazer, 'neutro'],
    ['Atenção imediata', ind.criticas, ind.criticas ? 'vermelho' : 'neutro'], ['Em acompanhamento', ind.emAtencao, ind.emAtencao ? 'amarelo' : 'neutro'], ['Bloqueadas', ind.bloqueadas, ind.bloqueadas ? 'amarelo' : 'neutro'], ['Vencem em 7 dias', ind.vencemEmBreve, ind.vencemEmBreve ? 'amarelo' : 'neutro'],
  ];
  const cw = larg / 4, ch = 16;
  for (let r = 0; r < 2; r++) {
    garantir(ch + 2);
    caixas.slice(r * 4, r * 4 + 4).forEach(([rot, val, tom], i) => {
      const t = TONS[tom], x = MARGEM_ESQ + i * cw;
      doc.setFillColor(...t.fundo); doc.setDrawColor(...t.texto); doc.setLineWidth(0.25);
      doc.roundedRect(x + 0.8, y, cw - 1.6, ch, 1.5, 1.5, 'FD');
      estilo(true, 14, t.texto); doc.text(String(val), x + cw / 2, y + 7.5, { align: 'center' });
      estilo(false, 8, t.texto); doc.text(rot, x + cw / 2, y + 12.5, { align: 'center', maxWidth: cw - 3 });
    });
    y += ch + 2;
  }
  if (ind.tarefasTotal || ind.minutos) {
    texto([ind.tarefasTotal && `Tarefas: ${ind.tarefasFeitas} de ${ind.tarefasTotal} concluídas (${ind.tarefasPct}%)`, ind.minutos && `Tempo registrado: ${tempoBR(ind.minutos)}`].filter(Boolean).join(' · '), { tam: 9.5, c: SUAVE });
  }

  secao('Leitura do cenário');
  for (const p of rel.leitura) texto(p, { depois: 1.6 });

  secao('O que pede atenção');
  if (!rel.atencao.length) texto('Nenhuma ação estratégica pede atenção neste momento.', { c: SUAVE });
  for (const a of rel.atencao) {
    const t = TONS[a.tom];
    texto(`Ação nº ${a.numero} · ${a.titulo}`, { negrito: true, depois: 0.2 });
    texto(`${a.situacao.toUpperCase()} · ${a.secao} · prazo ${a.prazo}${a.responsavel ? ` · ${a.responsavel}` : ''}`, { tam: 9, negrito: true, c: t.texto, depois: 0.4 });
    marcadores(a.motivos, 9.5);
    y += 0.8;
  }

  secao('Panorama por seção');
  tabela([{ t: 'Seção', w: 4 }, { t: 'Total', w: 1.2, alinhar: 'r' }, { t: 'Concl.', w: 1.2, alinhar: 'r' }, { t: 'Em and.', w: 1.2, alinhar: 'r' }, { t: 'A fazer', w: 1.2, alinhar: 'r' }, { t: 'Bloq.', w: 1.2, alinhar: 'r' }, { t: 'Atras.', w: 1.2, alinhar: 'r' }],
    rel.panorama.map((s) => ({ celulas: [s.secao, s.total, s.concluidas, s.emAndamento, s.aFazer, s.bloqueadas, s.atrasadas] })), 9);

  if (rel.proximos.length) {
    secao('Próximos prazos');
    tabela([{ t: 'Nº', w: 0.8 }, { t: 'Ação', w: 5 }, { t: 'Seção', w: 1.4 }, { t: 'Prazo', w: 1.6 }, { t: 'Quando', w: 2, tom: true }],
      rel.proximos.map((p) => ({ celulas: [p.numero, p.titulo, p.secao, p.prazo, p.quando], tom: p.tom })), 8.5);
  }

  secao('Quadro-resumo das ações');
  tabela([{ t: 'Nº', w: 0.8 }, { t: 'Ação', w: 4.4 }, { t: 'Seção', w: 1.3 }, { t: 'Responsável', w: 2.2 }, { t: 'Prazo', w: 1.6 }, { t: 'Status', w: 1.6 }, { t: 'Situação', w: 2, tom: true }, { t: 'Tarefas', w: 1.1, alinhar: 'r' }],
    rel.quadro.map((q) => ({ celulas: [q.numero, q.titulo, q.secao, q.responsavel, q.prazo, q.status, q.situacao, q.progresso], tom: q.tom })), 8);

  // ---- Fichas: uma por ação, cada uma começando em página nova ----
  rel.fichas.forEach((f, k) => {
    doc.addPage(); y = MARGEM;
    estilo(true, 9, SUAVE); doc.text(`FICHA ${k + 1} DE ${rel.fichas.length}`, MARGEM_ESQ, y + 3); y += 6;
    estilo(true, 14, TEXTO);
    for (const l of doc.splitTextToSize(f.titulo, larg)) { doc.text(l, MARGEM_ESQ, y + 4); y += alturaDe(14); }
    estilo(false, 9.5, SUAVE); doc.text(`Ação nº ${f.numero} · ${f.secao}`, MARGEM_ESQ, y + 3); y += 7;
    const tom = TONS[f.situacao.tom] || TONS.neutro;
    estilo(false, 10, tom.texto);
    const frase = doc.splitTextToSize(f.situacao.texto, larg - 8);
    const h = 11 + frase.length * alturaDe(10);
    garantir(h);
    doc.setFillColor(...tom.fundo); doc.setDrawColor(...tom.texto); doc.setLineWidth(0.4); doc.roundedRect(MARGEM_ESQ, y, larg, h, 1.5, 1.5, 'FD');
    estilo(true, 11, tom.texto); doc.text(`SITUAÇÃO: ${f.situacao.rotulo.toUpperCase()}`, MARGEM_ESQ + 4, y + 6);
    estilo(false, 10, tom.texto); frase.forEach((l, i) => doc.text(l, MARGEM_ESQ + 4, y + 11.2 + i * alturaDe(10)));
    y += h + 3;
    secao('Resumo'); for (const p of f.resumo) texto(p, { depois: 1.4 });
    if (f.decisao.length) { secao('Atenção ou decisão'); marcadores(f.decisao); }
    secao('Ficha');
    for (const [rotulo, valor] of f.ficha) {
      const linhas = doc.splitTextToSize(String(valor), larg - 42);
      garantir(Math.max(1, linhas.length) * alturaDe(10));
      estilo(true, 9.5, SUAVE); doc.text(rotulo, MARGEM_ESQ, y + alturaDe(10) * 0.75);
      estilo(false, 10, TEXTO); linhas.forEach((l, i) => doc.text(l, MARGEM_ESQ + 42, y + alturaDe(10) * 0.75 + i * alturaDe(10)));
      y += Math.max(1, linhas.length) * alturaDe(10) + 0.8;
    }
    if (f.tarefas.total) {
      secao(`Tarefas (${f.tarefas.feitas} de ${f.tarefas.total} feitas)`);
      for (const t of f.tarefas.itens) {
        const sit = t.feita ? 'Feita' : t.atrasada ? 'Atrasada' : 'A fazer';
        const det = [t.data && `data ${t.data}`, t.quem].filter(Boolean).join(' · ');
        const linhas = doc.splitTextToSize(`${t.texto}${det ? `  (${det})` : ''}`, larg - 22);
        garantir(linhas.length * alturaDe(10));
        estilo(true, 9, t.atrasada ? TONS.vermelho.texto : t.feita ? TONS.verde.texto : SUAVE); doc.text(sit, MARGEM_ESQ, y + alturaDe(10) * 0.75);
        estilo(false, 10, TEXTO); linhas.forEach((l, i) => doc.text(l, MARGEM_ESQ + 22, y + alturaDe(10) * 0.75 + i * alturaDe(10)));
        y += linhas.length * alturaDe(10) + 0.8;
      }
      if (f.tarefas.restantes) texto(`E mais ${f.tarefas.restantes}, na ficha da ação.`, { c: SUAVE, tam: 9.5 });
    }
    if (f.impedimentos.total) {
      secao(`Impedimentos (${f.impedimentos.abertos} aberto${f.impedimentos.abertos === 1 ? '' : 's'} de ${f.impedimentos.total})`);
      for (const i of f.impedimentos.itens) {
        texto(`${i.aberto ? (i.critico ? 'ABERTO · CRÍTICO' : 'ABERTO') : 'RESOLVIDO'} · desde ${i.desde}`, { negrito: true, tam: 9, c: i.aberto ? TONS.vermelho.texto : TONS.verde.texto, depois: 0.2 });
        texto(i.texto, { depois: i.resolucao ? 0.2 : 1.2 });
        if (i.resolucao) texto(i.resolucao, { tam: 9.5, c: SUAVE, depois: 1.2 });
      }
    }
    if (f.pontosAtencao.length) { texto('Pontos de atenção ativos', { negrito: true, tam: 9.5, c: SUAVE, depois: 0.6 }); marcadores(f.pontosAtencao, 9.5); }
    if (f.diario.total) {
      secao(`Últimos registros do diário (${f.diario.itens.length} de ${f.diario.total})`);
      for (const d of f.diario.itens) {
        texto(`${d.data} · ${d.tipo}${d.autor ? ` · ${d.autor}` : ''}${d.tarefa ? ` · tarefa: ${d.tarefa}` : ''}${d.minutos ? ` · ${tempoBR(d.minutos)}` : ''}`, { negrito: true, tam: 9, c: SUAVE, depois: 0.2 });
        for (const linha of d.texto.split('\n')) { if (linha) texto(linha, { depois: 0.5 }); else y += 1.5; }
        if (d.referencia) texto(`Referência: ${d.referencia}`, { tam: 9, c: SUAVE, depois: 0.5 });
        y += 1.2;
      }
    }
  });

  if (!rel.fichas.length) { /* sem ações: o resumo acima já diz */ }
  garantir(14); texto(rel.nota, { tam: 8.5, c: SUAVE });

  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.2);
    doc.line(MARGEM_ESQ, altPagina - MARGEM + 2, largPagina - MARGEM, altPagina - MARGEM + 2);
    estilo(false, 8.5, [110, 120, 112]);
    doc.text(`${rel.titulo} · situação em ${rel.dataBase} · gerado em ${rel.geradoEm} · Agilis`, MARGEM_ESQ, altPagina - MARGEM + 6, { maxWidth: larg - 24 });
    doc.text(`Página ${i} de ${total}`, largPagina - MARGEM, altPagina - MARGEM + 6, { align: 'right' });
  }
  return { doc, nome: nomeDoArquivoEstrategicas(hoje, 'pdf'), rel };
}

export async function baixarPdfEstrategicas(acoes, opcoes = {}) {
  const { doc, nome } = await montarPdfEstrategicas(acoes, opcoes);
  doc.save(nome);
}
