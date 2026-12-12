// Word (.docx) do relatório das ações estratégicas, montado no navegador com a biblioteca `docx` (vendorizada em `js/vendor/docx.iife.min.js`,
// licença MIT, carregada só ao clicar). Mesmo conteúdo e mesma ordem do PDF (`pdf-estrategicas.js`), vindos de `relatorio-estrategicas.js`;
// papel A4, margem esquerda de 2,5 cm e demais de 2 cm, cabeçalho institucional com os brasões, rodapé com numeração de página.
import { brasaoEsquerdo } from './ata-cabecalho.js';
import { montarRelatorioEstrategicas, nomeDoArquivoEstrategicas, tempoBR } from './relatorio-estrategicas.js';

let carregando;
export function carregarDocx() {
  if (window.docx?.Document) return Promise.resolve(window.docx);
  carregando ??= new Promise((resolver, rejeitar) => {
    const s = document.createElement('script');
    s.src = '/js/vendor/docx.iife.min.js';
    s.onload = () => (window.docx?.Document ? resolver(window.docx) : rejeitar(new Error('Gerador de Word indisponível.')));
    s.onerror = () => rejeitar(new Error('Não foi possível carregar o gerador de Word.'));
    document.head.appendChild(s);
  });
  return carregando;
}

const FONTE = 'Calibri';
const PETROLEO = '1F4E5A', TEXTO = '14201A', SUAVE = '5A645E', LINHA = 'C8D0C8';
const TONS = {
  verde: { fundo: 'DEF1E4', texto: '14532D' }, amarelo: { fundo: 'FDF0CD', texto: '78350F' },
  vermelho: { fundo: 'FCE0E0', texto: '991B1B' }, neutro: { fundo: 'E8EAE8', texto: '37413A' },
};
const LARGURA = 9355; // twips úteis: A4 (11906) menos 2,5 cm e 2 cm de margem

/** Lê um brasão (data URL ou caminho) e devolve `{ dados, w, h }` com a altura máxima de ~28 mm (106 px). */
async function brasao(src) {
  if (!src) return null;
  const img = new Image(); img.src = src; await img.decode();
  const resposta = await fetch(src); const dados = new Uint8Array(await resposta.arrayBuffer());
  const escala = Math.min(83 / img.naturalWidth, 106 / img.naturalHeight);
  return { dados, w: Math.round(img.naturalWidth * escala), h: Math.round(img.naturalHeight * escala), tipo: /jpe?g/i.test(src.slice(0, 30)) ? 'jpg' : 'png' };
}

export async function montarDocxEstrategicas(acoes, { hoje, geradoEm, escopo, incluirConcluidas, cabecalho = {}, termos = {} } = {}) {
  const D = await carregarDocx();
  const rel = montarRelatorioEstrategicas(acoes, { hoje, geradoEm, escopo, incluirConcluidas, termos });
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType, BorderStyle, Footer, PageNumber, ImageRun, PageBreak, TabStopType } = D;

  const run = (t, o = {}) => new TextRun({ text: String(t), font: FONTE, size: (o.tam || 10.5) * 2, bold: !!o.negrito, italics: !!o.italico, color: o.cor || TEXTO });
  /** Parágrafo; `texto` pode conter `\n` (vira quebra de linha). */
  const par = (texto, o = {}) => new Paragraph({
    alignment: o.alinhar || AlignmentType.LEFT,
    spacing: { before: o.antes ?? 0, after: o.depois ?? 100, line: 280 },
    keepNext: !!o.manter, indent: o.recuo ? { left: o.recuo } : undefined,
    children: String(texto).split('\n').map((l, i) => new TextRun({ text: l, break: i ? 1 : 0, font: FONTE, size: (o.tam || 10.5) * 2, bold: !!o.negrito, italics: !!o.italico, color: o.cor || TEXTO })),
  });
  const marcador = (texto, tam = 10.5) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 60, line: 280 }, children: [run(texto, { tam })] });
  const secao = (titulo) => new Paragraph({
    keepNext: true, spacing: { before: 280, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LINHA, space: 2 } },
    children: [run(titulo.toUpperCase(), { tam: 11.5, negrito: true, cor: PETROLEO })],
  });
  const semBorda = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const fina = { style: BorderStyle.SINGLE, size: 4, color: LINHA };
  const celula = (filhos, largura, o = {}) => new TableCell({
    width: { size: largura, type: WidthType.DXA },
    shading: o.fundo ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fundo } : undefined,
    margins: { top: 50, bottom: 50, left: 80, right: 80 }, verticalAlign: o.vertical,
    borders: o.semBorda ? { top: semBorda, bottom: semBorda, left: semBorda, right: semBorda } : { top: fina, bottom: fina, left: fina, right: fina },
    columnSpan: o.span, children: filhos,
  });
  const tabela = (cols, linhas, tam = 9) => {
    const soma = cols.reduce((s, c) => s + c.w, 0);
    const ws = cols.map((c) => Math.round((c.w / soma) * LARGURA));
    const alin = (c) => (c.alinhar === 'r' ? AlignmentType.RIGHT : AlignmentType.LEFT);
    return new Table({
      width: { size: LARGURA, type: WidthType.DXA }, columnWidths: ws,
      rows: [
        new TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c, i) => celula([par(c.t, { tam, negrito: true, cor: 'FFFFFF', depois: 0, alinhar: alin(c) })], ws[i], { fundo: PETROLEO })) }),
        ...linhas.map((l, k) => new TableRow({
          cantSplit: true,
          children: l.celulas.map((v, i) => {
            const t = cols[i].tom && TONS[l.tom];
            return celula([par(v, { tam, negrito: !!t, cor: t ? t.texto : TEXTO, depois: 0, alinhar: alin(cols[i]) })], ws[i], { fundo: k % 2 ? 'F4F7F4' : undefined });
          }),
        })),
      ],
    });
  };
  const faixa = (rotulo, frase, tomNome) => {
    const t = TONS[tomNome] || TONS.neutro;
    const b = { style: BorderStyle.SINGLE, size: 8, color: t.texto };
    return new Table({
      width: { size: LARGURA, type: WidthType.DXA }, columnWidths: [LARGURA],
      rows: [new TableRow({ cantSplit: true, children: [new TableCell({
        width: { size: LARGURA, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, color: 'auto', fill: t.fundo },
        margins: { top: 100, bottom: 100, left: 160, right: 160 }, borders: { top: b, bottom: b, left: b, right: b },
        children: [par(`SITUAÇÃO: ${rotulo.toUpperCase()}`, { negrito: true, cor: t.texto, tam: 11, depois: 40 }), par(frase, { cor: t.texto, depois: 0 })],
      })] })],
    });
  };
  const espaco = () => new Paragraph({ spacing: { after: 80 }, children: [] });

  // ---- Cabeçalho institucional: brasão da instituição, texto e brasão da unidade ----
  const [esq, dir] = await Promise.all([brasao(brasaoEsquerdo(cabecalho)), brasao(cabecalho.ata_brasao)]);
  const imagem = (b) => (b ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: b.tipo, data: b.dados, transformation: { width: b.w, height: b.h }, altText: { title: 'Brasão', description: 'Brasão', name: 'brasao' } })] })] : [new Paragraph({ children: [] })]);
  const cab = new Table({
    width: { size: LARGURA, type: WidthType.DXA }, columnWidths: [1500, LARGURA - 3000, 1500],
    rows: [new TableRow({ children: [
      celula(imagem(esq), 1500, { semBorda: true }),
      celula((cabecalho.ata_cabecalho || '').split('\n').filter(Boolean).map((l) => par(l, { negrito: true, alinhar: AlignmentType.CENTER, depois: 20, tam: 10.5 })), LARGURA - 3000, { semBorda: true, vertical: 'center' }),
      celula(imagem(dir), 1500, { semBorda: true }),
    ] })],
  });

  const corpo = [cab, espaco(),
    par('RELATÓRIO EXECUTIVO', { alinhar: AlignmentType.CENTER, negrito: true, tam: 9.5, cor: SUAVE, depois: 60 }),
    par(rel.titulo, { alinhar: AlignmentType.CENTER, negrito: true, tam: 20, depois: 60 }),
    par(`${rel.subtitulo} · situação em ${rel.dataBase}`, { alinhar: AlignmentType.CENTER, tam: 10.5, cor: SUAVE, depois: 200 })];

  // ---- Indicadores: duas linhas de quatro quadros ----
  const ind = rel.indicadores;
  const caixas = [
    ['Ações estratégicas', ind.total, 'neutro'], ['Concluídas', `${ind.concluidas} (${ind.conclusaoPct}%)`, 'verde'], ['Em andamento', ind.emAndamento, 'neutro'], ['A fazer', ind.aFazer, 'neutro'],
    ['Atenção imediata', ind.criticas, ind.criticas ? 'vermelho' : 'neutro'], ['Em acompanhamento', ind.emAtencao, ind.emAtencao ? 'amarelo' : 'neutro'], ['Bloqueadas', ind.bloqueadas, ind.bloqueadas ? 'amarelo' : 'neutro'], ['Vencem em 7 dias', ind.vencemEmBreve, ind.vencemEmBreve ? 'amarelo' : 'neutro'],
  ];
  const lc = Math.floor(LARGURA / 4);
  corpo.push(new Table({
    width: { size: lc * 4, type: WidthType.DXA }, columnWidths: [lc, lc, lc, lc],
    rows: [0, 4].map((ini) => new TableRow({ cantSplit: true, children: caixas.slice(ini, ini + 4).map(([rot, val, tom]) => {
      const t = TONS[tom], b = { style: BorderStyle.SINGLE, size: 12, color: 'FFFFFF' };
      return new TableCell({
        width: { size: lc, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, color: 'auto', fill: t.fundo }, margins: { top: 90, bottom: 90, left: 60, right: 60 },
        borders: { top: b, bottom: b, left: b, right: b },
        children: [par(val, { negrito: true, tam: 16, cor: t.texto, alinhar: AlignmentType.CENTER, depois: 0 }), par(rot, { tam: 8.5, cor: t.texto, alinhar: AlignmentType.CENTER, depois: 0 })],
      });
    }) })),
  }));
  if (ind.tarefasTotal || ind.minutos) {
    corpo.push(par([ind.tarefasTotal && `Tarefas: ${ind.tarefasFeitas} de ${ind.tarefasTotal} concluídas (${ind.tarefasPct}%)`, ind.minutos && `Tempo registrado: ${tempoBR(ind.minutos)}`].filter(Boolean).join(' · '), { tam: 9.5, cor: SUAVE, antes: 100 }));
  }

  corpo.push(secao('Leitura do cenário'), ...rel.leitura.map((p) => par(p, { depois: 120 })));

  corpo.push(secao('O que pede atenção'));
  if (!rel.atencao.length) corpo.push(par('Nenhuma ação estratégica pede atenção neste momento.', { cor: SUAVE }));
  for (const a of rel.atencao) {
    corpo.push(par(`Ação nº ${a.numero} · ${a.titulo}`, { negrito: true, depois: 20, manter: true }),
      par(`${a.situacao.toUpperCase()} · ${a.secao} · prazo ${a.prazo}${a.responsavel ? ` · ${a.responsavel}` : ''}`, { tam: 9, negrito: true, cor: TONS[a.tom].texto, depois: 40, manter: true }),
      ...a.motivos.map((m) => marcador(m, 10)), espaco());
  }

  corpo.push(secao('Panorama por seção'),
    tabela([{ t: 'Seção', w: 4 }, { t: 'Total', w: 1.2, alinhar: 'r' }, { t: 'Concl.', w: 1.2, alinhar: 'r' }, { t: 'Em and.', w: 1.2, alinhar: 'r' }, { t: 'A fazer', w: 1.2, alinhar: 'r' }, { t: 'Bloq.', w: 1.2, alinhar: 'r' }, { t: 'Atras.', w: 1.2, alinhar: 'r' }],
      rel.panorama.map((s) => ({ celulas: [s.secao, s.total, s.concluidas, s.emAndamento, s.aFazer, s.bloqueadas, s.atrasadas] })), 9.5));

  if (rel.proximos.length) {
    corpo.push(secao('Próximos prazos'),
      tabela([{ t: 'Nº', w: 0.8 }, { t: 'Ação', w: 5 }, { t: 'Seção', w: 1.4 }, { t: 'Prazo', w: 1.6 }, { t: 'Quando', w: 2, tom: true }],
        rel.proximos.map((p) => ({ celulas: [p.numero, p.titulo, p.secao, p.prazo, p.quando], tom: p.tom })), 9));
  }

  corpo.push(secao('Quadro-resumo das ações'),
    tabela([{ t: 'Nº', w: 0.8 }, { t: 'Ação', w: 4.4 }, { t: 'Seção', w: 1.3 }, { t: 'Responsável', w: 2.2 }, { t: 'Prazo', w: 1.6 }, { t: 'Status', w: 1.6 }, { t: 'Situação', w: 2, tom: true }, { t: 'Tarefas', w: 1.1, alinhar: 'r' }],
      rel.quadro.map((q) => ({ celulas: [q.numero, q.titulo, q.secao, q.responsavel, q.prazo, q.status, q.situacao, q.progresso], tom: q.tom })), 8.5));

  // ---- Fichas: uma por ação, em página nova ----
  rel.fichas.forEach((f, k) => {
    corpo.push(new Paragraph({ children: [new PageBreak()] }),
      par(`FICHA ${k + 1} DE ${rel.fichas.length}`, { negrito: true, tam: 9, cor: SUAVE, depois: 40 }),
      par(f.titulo, { negrito: true, tam: 15, depois: 40 }),
      par(`Ação nº ${f.numero} · ${f.secao}`, { tam: 9.5, cor: SUAVE, depois: 140 }),
      faixa(f.situacao.rotulo, f.situacao.texto, f.situacao.tom),
      secao('Resumo'), ...f.resumo.map((p) => par(p, { depois: 100 })));
    if (f.decisao.length) corpo.push(secao('Atenção ou decisão'), ...f.decisao.map((m) => marcador(m)));
    corpo.push(secao('Ficha'), new Table({
      width: { size: LARGURA, type: WidthType.DXA }, columnWidths: [2400, LARGURA - 2400],
      rows: f.ficha.map(([rotulo, valor]) => new TableRow({ cantSplit: true, children: [
        celula([par(rotulo, { negrito: true, tam: 9.5, cor: SUAVE, depois: 0 })], 2400, { semBorda: true }),
        celula([par(valor, { depois: 0 })], LARGURA - 2400, { semBorda: true }),
      ] })),
    }));
    if (f.tarefas.total) {
      corpo.push(secao(`Tarefas (${f.tarefas.feitas} de ${f.tarefas.total} feitas)`));
      for (const t of f.tarefas.itens) {
        const sit = t.feita ? 'Feita' : t.atrasada ? 'Atrasada' : 'A fazer';
        const det = [t.data && `data ${t.data}`, t.quem].filter(Boolean).join(' · ');
        corpo.push(new Paragraph({ spacing: { after: 60, line: 280 }, tabStops: [{ type: TabStopType.LEFT, position: 1100 }], indent: { left: 1100, hanging: 1100 },
          children: [new TextRun({ text: sit, font: FONTE, size: 18, bold: true, color: t.atrasada ? TONS.vermelho.texto : t.feita ? TONS.verde.texto : SUAVE }), new TextRun({ text: '\t', font: FONTE }), run(`${t.texto}${det ? `  (${det})` : ''}`)] }));
      }
      if (f.tarefas.restantes) corpo.push(par(`E mais ${f.tarefas.restantes}, na ficha da ação.`, { tam: 9.5, cor: SUAVE }));
    }
    if (f.impedimentos.total) {
      corpo.push(secao(`Impedimentos (${f.impedimentos.abertos} aberto${f.impedimentos.abertos === 1 ? '' : 's'} de ${f.impedimentos.total})`));
      for (const i of f.impedimentos.itens) {
        corpo.push(par(`${i.aberto ? (i.critico ? 'ABERTO · CRÍTICO' : 'ABERTO') : 'RESOLVIDO'} · desde ${i.desde}`, { negrito: true, tam: 9, cor: i.aberto ? TONS.vermelho.texto : TONS.verde.texto, depois: 20, manter: true }),
          par(i.texto, { depois: i.resolucao ? 20 : 100 }));
        if (i.resolucao) corpo.push(par(i.resolucao, { tam: 9.5, cor: SUAVE, depois: 100 }));
      }
    }
    if (f.pontosAtencao.length) corpo.push(par('Pontos de atenção ativos', { negrito: true, tam: 9.5, cor: SUAVE, antes: 100, depois: 40, manter: true }), ...f.pontosAtencao.map((p) => marcador(p, 9.5)));
    if (f.diario.total) {
      corpo.push(secao(`Últimos registros do diário (${f.diario.itens.length} de ${f.diario.total})`));
      for (const d of f.diario.itens) {
        corpo.push(par(`${d.data} · ${d.tipo}${d.autor ? ` · ${d.autor}` : ''}${d.tarefa ? ` · tarefa: ${d.tarefa}` : ''}${d.minutos ? ` · ${tempoBR(d.minutos)}` : ''}`, { negrito: true, tam: 9, cor: SUAVE, depois: 20, manter: true }),
          par(d.texto, { depois: d.referencia ? 20 : 120 }));
        if (d.referencia) corpo.push(par(`Referência: ${d.referencia}`, { tam: 9, cor: SUAVE, depois: 120 }));
      }
    }
  });
  corpo.push(par(rel.nota, { tam: 8.5, cor: SUAVE, antes: 240, italico: true }));

  const rodape = new Footer({ children: [new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: LARGURA }], border: { top: { style: BorderStyle.SINGLE, size: 4, color: LINHA, space: 4 } },
    children: [run(`${rel.titulo} · situação em ${rel.dataBase} · gerado em ${rel.geradoEm} · Agilis`, { tam: 8.5, cor: '6E7870' }),
      new TextRun({ text: '\tPágina ', font: FONTE, size: 17, color: '6E7870' }), new TextRun({ children: [PageNumber.CURRENT], font: FONTE, size: 17, color: '6E7870' }),
      new TextRun({ text: ' de ', font: FONTE, size: 17, color: '6E7870' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONTE, size: 17, color: '6E7870' })],
  })] });

  const documento = new Document({
    creator: 'Agilis', title: rel.titulo, description: `${rel.subtitulo} · situação em ${rel.dataBase}`,
    styles: { default: { document: { run: { font: FONTE, size: 21 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1417, right: 1134 } } }, footers: { default: rodape }, children: corpo }],
  });
  return { documento, Packer, nome: nomeDoArquivoEstrategicas(hoje, 'docx'), rel };
}

export async function baixarDocxEstrategicas(acoes, opcoes = {}) {
  const { documento, Packer, nome } = await montarDocxEstrategicas(acoes, opcoes);
  const blob = await Packer.toBlob(documento);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
