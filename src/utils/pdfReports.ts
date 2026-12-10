import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AberturaFechoSheetData,
  DevedorRow,
  DiarioMargensReportData,
  DiarioStockReportData,
  EmpresaInfo,
  FechoDiaReportData,
  FechoUsuarioReportData,
  PeriodicoStockReportData,
  PeriodicoVendasDetalhadoData,
  ProductRecord,
  ReceiptPayload,
  SafeUser,
  TransferHistoryRow,
} from '../types/siva';

const MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function fmtNum(val: number): string {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtPtDateExtended(empresaNome: string): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = MESES_PT[now.getMonth()] ?? '';
  const y = now.getFullYear();
  return `${empresaNome}, aos ${d} de ${m} de ${y}`;
}

function fmtIsoDatePt(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function getLastY(doc: jsPDF, fallback = 60): number {
  const d = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return d.lastAutoTable?.finalY ?? fallback;
}

function addPageFooters(doc: jsPDF, leftText = 'SiVA Software · Todos os direitos reservados') {
  const pageCount = doc.getNumberOfPages();
  const nowStr = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Africa/Maputo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(12, h - 13, w - 12, h - 13);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(leftText, 12, h - 8);
    doc.text(`Impresso em ${nowStr} · Pág. ${i}/${pageCount}`, w - 12, h - 8, {
      align: 'right',
    });
  }
}

function drawSignatureBlock(doc: jsPDF, empresaNome: string, yStart: number) {
  const h = doc.internal.pageSize.getHeight();
  const w = doc.internal.pageSize.getWidth();
  let y = yStart + 10;
  if (y + 26 > h - 16) {
    doc.addPage();
    y = 24;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(fmtPtDateExtended(empresaNome), w / 2, y, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('O RESPONSÁVEL', w / 2, y + 8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text('_________________________________________', w / 2, y + 17, { align: 'center' });
}

function drawEmpresaHeader(
  doc: jsPDF,
  empresa: EmpresaInfo,
  docTitle: string,
  subtitleLines: string[]
): number {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(18, 66, 122);
  doc.rect(12, 10, w - 24, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(18, 66, 122);
  doc.text((empresa.nome || 'SiVA POS').toUpperCase(), 12, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`NUIT: ${empresa.nuit || '—'} · Tel: ${empresa.contacto || '—'}`, 12, 24);
  doc.text(empresa.address || '—', 12, 28.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(docTitle, w - 12, 18.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  let ry = 23.5;
  for (const line of subtitleLines) {
    doc.text(line, w - 12, ry, { align: 'right' });
    ry += 4.3;
  }

  const sepY = Math.max(32.5, ry + 1.5);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(12, sepY, w - 12, sepY);
  return sepY + 5;
}

// ---------------------------------------------------------------------------
// 1. recibo.php (B7 / 80mm Talão Térmico)
// ---------------------------------------------------------------------------
export function downloadReciboPdf(receipt: ReceiptPayload): void {
  const isFecho = receipt.kind === 'fecho' && receipt.caixa && receipt.fechoStats;
  const rowsCount = receipt.details?.length ?? 0;
  const estHeight = isFecho ? 145 : Math.max(128, 95 + rowsCount * 6.5);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [88, estHeight],
  });

  const cx = 44;
  let y = 8;

  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text((receipt.empresa.nome || 'SiVA POS').toUpperCase(), cx, y, { align: 'center' });
  y += 4.5;

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  if (receipt.empresa.supportEmail) {
    doc.text(`EMAIL: ${receipt.empresa.supportEmail}`, cx, y, { align: 'center' });
    y += 3.5;
  }
  doc.text(
    `CONTACTO ${receipt.empresa.contacto || '—'} | NUIT ${receipt.empresa.nuit || '—'}`,
    cx,
    y,
    { align: 'center' }
  );
  y += 3.5;
  if (receipt.empresa.address) {
    const addrLines = doc.splitTextToSize(`Endereço: ${receipt.empresa.address}`, 76);
    doc.text(addrLines, cx, y, { align: 'center' });
    y += addrLines.length * 3.3;
  }

  y += 1.5;
  doc.text('=======================================', cx, y, { align: 'center' });
  y += 4;

  const [datePart, timePart] = (receipt.issuedAt || '').split(' ');
  if (isFecho && receipt.caixa && receipt.fechoStats) {
    doc.setFont('courier', 'bold');
    doc.text(`COMPROVATIVO DE FECHO #${receipt.caixa.id}`, cx, y, { align: 'center' });
    y += 4.5;
    doc.setFont('courier', 'normal');
    const lines: [string, string][] = [
      ['Operador:', receipt.operatorName],
      ['Abertura:', `${receipt.caixa.data} ${receipt.caixa.hora}`],
      ['Fecho:', `${receipt.caixa.data_final} ${receipt.caixa.hora_final}`],
      ['---------------------------------------', ''],
      ['Fundo Inicial:', `${fmtNum(receipt.caixa.valor_inicial)} MT`],
      ['Nº Vendas:', String(receipt.fechoStats.salesCount)],
      ['CASH:', `${fmtNum(receipt.fechoStats.cashTotal)} MT`],
      ['M-PESA:', `${fmtNum(receipt.fechoStats.mpesaTotal)} MT`],
      ['E-MOLA:', `${fmtNum(receipt.fechoStats.emolaTotal)} MT`],
      ['POS:', `${fmtNum(receipt.fechoStats.posTotal)} MT`],
      ['Dívida:', `${fmtNum(receipt.fechoStats.dividaTotal)} MT`],
      ['Valor Final:', `${fmtNum(receipt.caixa.valor_final)} MT`],
    ];
    for (const [k, v] of lines) {
      if (!v) {
        doc.text(k, cx, y, { align: 'center' });
      } else {
        doc.text(k, 5, y);
        doc.text(v, 83, y, { align: 'right' });
      }
      y += 4;
    }
    y += 2;
    doc.text('=======================================', cx, y, { align: 'center' });
    y += 4.5;
    doc.setFont('courier', 'bold');
    doc.text('Obrigado pela preferência · Volte Sempre!', cx, y, { align: 'center' });
    doc.save(`Fecho_Caixa_${receipt.caixa.id}.pdf`);
    return;
  }

  const inv = receipt.invoice;
  const refStr = inv ? `#${String(inv.invoice_id).padStart(5, '0')}` : '—';
  doc.setFont('courier', 'bold');
  doc.text(`Data: ${datePart || inv?.order_date || '—'}`, 5, y);
  doc.text(`Hora: ${timePart || '—'}`, 83, y, { align: 'right' });
  y += 3.8;
  doc.text(`Cliente: ${(receipt.clientName || 'CLIENTE GERAL').slice(0, 22)}`, 5, y);
  doc.text(`NumRef: ${refStr}`, 83, y, { align: 'right' });
  y += 3.8;
  doc.text('=======================================', cx, y, { align: 'center' });
  y += 3.8;
  doc.text(`Operador: ${receipt.operatorName}`, 83, y, { align: 'right' });
  y += 3.5;
  doc.text('---------------------------------------', cx, y, { align: 'center' });
  y += 3.8;
  doc.text('QTD  DESCRICAO', 5, y);
  doc.text('TOTAL', 83, y, { align: 'right' });
  y += 3.2;
  doc.text('---------------------------------------', cx, y, { align: 'center' });
  y += 3.8;

  doc.setFont('courier', 'normal');
  for (const d of receipt.details ?? []) {
    const qtyStr = String(d.qty).padEnd(4, ' ');
    const nameStr = d.product_name.slice(0, 24);
    doc.text(`${qtyStr} ${nameStr}`, 5, y);
    doc.text(fmtNum(d.total), 83, y, { align: 'right' });
    y += 4;
  }

  y += 1;
  doc.text('---------------------------------------', cx, y, { align: 'center' });
  y += 4;
  doc.setFont('courier', 'bold');
  if (inv) {
    doc.text('TOTAL:', 48, y, { align: 'right' });
    doc.text(`${fmtNum(inv.total)} MT`, 83, y, { align: 'right' });
    y += 4;
  }

  if (receipt.payment) {
    doc.setFont('courier', 'normal');
    if (receipt.payment.cash > 0) {
      doc.text('Pago CASH:', 48, y, { align: 'right' });
      doc.text(fmtNum(receipt.payment.cash), 83, y, { align: 'right' });
      y += 3.8;
    }
    if (receipt.payment.mpesa > 0) {
      doc.text('Pago M-PESA:', 48, y, { align: 'right' });
      doc.text(fmtNum(receipt.payment.mpesa), 83, y, { align: 'right' });
      y += 3.8;
    }
    if (receipt.payment.emola > 0) {
      doc.text('Pago E-MOLA:', 48, y, { align: 'right' });
      doc.text(fmtNum(receipt.payment.emola), 83, y, { align: 'right' });
      y += 3.8;
    }
    if (receipt.payment.pos > 0) {
      doc.text('Pago POS:', 48, y, { align: 'right' });
      doc.text(fmtNum(receipt.payment.pos), 83, y, { align: 'right' });
      y += 3.8;
    }
    if (receipt.payment.valor_recebido > 0) {
      doc.text('Dinheiro Entregue:', 48, y, { align: 'right' });
      doc.text(fmtNum(receipt.payment.valor_recebido), 83, y, { align: 'right' });
      y += 3.8;
    }
    doc.text('Troco:', 48, y, { align: 'right' });
    doc.text(fmtNum(receipt.payment.troco), 83, y, { align: 'right' });
    y += 4;
  }

  if (receipt.kind === 'divida' && receipt.debt) {
    doc.setFont('courier', 'bold');
    doc.text('Estado Dívida:', 48, y, { align: 'right' });
    doc.text(receipt.debt.estado === 1 ? 'Pago' : 'Em Aberto', 83, y, { align: 'right' });
    y += 3.8;
    doc.text('Saldo Devedor:', 48, y, { align: 'right' });
    doc.text(`${fmtNum(receipt.debt.valor)} MT`, 83, y, { align: 'right' });
    y += 4;
  }

  doc.setFont('courier', 'normal');
  doc.text('=======================================', cx, y, { align: 'center' });
  y += 4.5;
  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.text('Este talão é apenas comprovativo de', cx, y, { align: 'center' });
  y += 3.2;
  doc.text('pagamento, não substitui recibo.', cx, y, { align: 'center' });
  y += 4.5;
  doc.text('Obrigado pela preferência', cx, y, { align: 'center' });
  y += 3.2;
  doc.text('Volte Sempre!', cx, y, { align: 'center' });

  const idLabel = inv ? String(inv.invoice_id).padStart(5, '0') : '00000';
  doc.save(`Recibo_${idLabel}.pdf`);
}

// ---------------------------------------------------------------------------
// 2. abertura_fecho.php
// ---------------------------------------------------------------------------
export function downloadAberturaFechoPdf(data: AberturaFechoSheetData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = drawEmpresaHeader(doc, data.empresa, `ABERTURA E FECHO DE CAIXA #${data.caixa_id}`, [
    `Operador: ${data.operador_nome}`,
    `Estado: ${data.estado_caixa === 2 ? 'Fechado' : 'Aberto'}`,
    `Emitido em: ${data.emitido_em}`,
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12 },
    theme: 'grid',
    head: [['Abertura', 'Fecho', 'Valor Inicial', 'Total Vendido', 'Dívida']],
    body: [
      [
        `${fmtIsoDatePt(data.data_abertura)} ${data.hora_abertura}`,
        `${fmtIsoDatePt(data.data_fecho)} ${data.hora_fecho}`,
        `${fmtNum(data.valor_inicial)} MT`,
        `${fmtNum(data.total_faturas)} MT (${data.num_faturas} fat.)`,
        `${fmtNum(data.divida_total)} MT`,
      ],
    ],
    headStyles: { fillColor: [18, 66, 122], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, fontStyle: 'bold' },
  });

  y = getLastY(doc) + 4;
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12 },
    theme: 'grid',
    head: [['CASH', 'M-PESA', 'E-MOLA', 'POS', 'Total Recebido', 'Conferência Gaveta']],
    body: [
      [
        `${fmtNum(data.cash_total)} MT`,
        `${fmtNum(data.mpesa_total)} MT`,
        `${fmtNum(data.emola_total)} MT`,
        `${fmtNum(data.pos_total)} MT`,
        `${fmtNum(data.total_meios)} MT`,
        `${fmtNum(data.total_gaveta)} MT`,
      ],
    ],
    headStyles: { fillColor: [22, 101, 52], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8.5, fontStyle: 'bold' },
  });

  y = getLastY(doc) + 5;
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'striped',
    head: [['Fatura', 'Data', 'Mesa', 'Total', 'CASH', 'M-PESA', 'E-MOLA', 'POS', 'Dívida']],
    body:
      data.detalhes_faturas.length === 0
        ? [['Sem faturas registadas neste turno.', '', '', '', '', '', '', '', '']]
        : data.detalhes_faturas.map((df) => [
            `#${String(df.invoice_id).padStart(5, '0')}`,
            df.order_date,
            Number(df.mesa) === 55 ? 'Balcão 55' : `Mesa ${df.mesa}`,
            fmtNum(df.total),
            fmtNum(df.cash),
            fmtNum(df.mpesa),
            fmtNum(df.emola),
            fmtNum(df.pos),
            fmtNum(df.divida),
          ]),
    foot: [
      [
        'TOTAIS DO TURNO (MT)',
        '',
        '',
        fmtNum(data.total_faturas),
        fmtNum(data.cash_total),
        fmtNum(data.mpesa_total),
        fmtNum(data.emola_total),
        fmtNum(data.pos_total),
        fmtNum(data.divida_total),
      ],
    ],
    headStyles: { fillColor: [9, 132, 227], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
  });

  addPageFooters(doc);
  doc.save(`Abertura_Fecho_Caixa_${data.caixa_id}.pdf`);
}

// ---------------------------------------------------------------------------
// 3. fecho_dia.php
// ---------------------------------------------------------------------------
export function downloadFechoDiaPdf(data: FechoDiaReportData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = drawEmpresaHeader(doc, data.empresa, 'FECHO DO DIA', [
    `Período: ${data.periodo_label}`,
    `Operador: ${data.operador_nome}`,
    `Emitido em: ${data.emitido_em}`,
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12 },
    theme: 'grid',
    head: [['Faturas Emitidas', 'Total Faturado', 'Dívidas em Aberto']],
    body: [
      [
        String(data.num_faturas),
        `${fmtNum(data.total_faturas)} MT`,
        `${fmtNum(data.divida_total)} MT`,
      ],
    ],
    headStyles: { fillColor: [18, 66, 122], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 9, fontStyle: 'bold' },
  });

  y = getLastY(doc) + 4;
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12 },
    theme: 'grid',
    head: [['CASH', 'M-PESA', 'E-MOLA', 'POS', 'Total Pago']],
    body: [
      [
        `${fmtNum(data.cash_total)} MT`,
        `${fmtNum(data.mpesa_total)} MT`,
        `${fmtNum(data.emola_total)} MT`,
        `${fmtNum(data.pos_total)} MT`,
        `${fmtNum(data.total_meios)} MT`,
      ],
    ],
    headStyles: { fillColor: [22, 101, 52], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, fontStyle: 'bold' },
  });

  y = getLastY(doc) + 5;
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'striped',
    head: [['Fatura', 'Data', 'Mesa', 'Operador', 'Total', 'CASH', 'M-PESA', 'E-MOLA', 'POS', 'Dívida']],
    body:
      data.detalhes_faturas.length === 0
        ? [['Nenhuma fatura encontrada para este período.', '', '', '', '', '', '', '', '', '']]
        : data.detalhes_faturas.map((df) => [
            `#${String(df.invoice_id).padStart(5, '0')}`,
            df.order_date,
            Number(df.mesa) === 55 ? 'Balcão 55' : `Mesa ${df.mesa}`,
            df.customer_name,
            fmtNum(df.total),
            fmtNum(df.cash),
            fmtNum(df.mpesa),
            fmtNum(df.emola),
            fmtNum(df.pos),
            fmtNum(df.divida),
          ]),
    foot: [
      [
        'TOTAIS RECONCILIADOS (MT)',
        '',
        '',
        '',
        fmtNum(data.total_faturas),
        fmtNum(data.cash_total),
        fmtNum(data.mpesa_total),
        fmtNum(data.emola_total),
        fmtNum(data.pos_total),
        fmtNum(data.divida_total),
      ],
    ],
    headStyles: { fillColor: [9, 132, 227], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7.4 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
    },
  });

  addPageFooters(doc);
  doc.save(`Fecho_do_Dia_${data.dia}_a_${data.dia2}.pdf`);
}

// ---------------------------------------------------------------------------
// 4. diario_bar.php (Landscape — Mapa de Controle Diário de Stock)
// ---------------------------------------------------------------------------
export function downloadDiarioStockPdf(data: DiarioStockReportData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `MAPA DE CONTROLE DE ${data.empresa.nome.toUpperCase()}, REFERENTE AO DIA ${data.data}`,
    w / 2,
    15,
    { align: 'center' }
  );

  const summaryRows = [
    ['MERCADORIA ANTERIOR', '', '', '', '', '', '', `${fmtNum(data.summary.mercadoria_anterior)} MT`, '-----'],
    ['STOCK ANT', '', '', '', '', '', '', String(data.summary.stock_ant), '-----'],
    ['TOTAL DE ITENS VENDIDOS', '', '', '', '', '', '', String(data.summary.total_itens_vendidos), `${fmtNum(data.summary.total_iva)} MT`],
    ['TOTAL VENDIDO (Líquido s/ Dívida)', '', '', '', '', '', '', `${fmtNum(data.summary.total_vendido)} (${fmtNum(data.summary.total_vendido_liquido)}) MT`, `${fmtNum(data.summary.total_iva)} MT`],
    ['TOTAL DIVIDA', '', '', '', '', '', '', `${fmtNum(data.summary.total_divida)} MT`, '-----'],
    ['STOCK TOTAL ACTUAL', '', '', '', '', '', '', String(data.summary.stock_total_actual), '-----'],
    ['MERCADORIA ACTUAL', '', '', '', '', '', '', `${fmtNum(data.summary.mercadoria_actual)} MT`, '-----'],
  ];

  autoTable(doc, {
    startY: 22,
    margin: { left: 10, right: 10, bottom: 18 },
    theme: 'grid',
    head: [
      [
        'Produto',
        'Stock Inicial',
        'Entrada',
        'Saída',
        'Ajuste',
        'Stock Final',
        'Preço Unit.',
        'Valor Total',
        'IVA',
      ],
    ],
    body: [
      ...data.rows.map((r) => [
        r.pname.toUpperCase(),
        String(r.stock_inicial),
        String(r.entrada || 0),
        String(r.saida || 0),
        r.ajuste === 0 ? '-' : String(r.ajuste),
        String(r.stock_final),
        fmtNum(r.saleprice),
        r.saida < 1 ? '-' : fmtNum(r.valor_total),
        fmtNum(r.t_iva),
      ]),
      ...summaryRows,
    ],
    headStyles: { fillColor: [203, 209, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
  });

  drawSignatureBlock(doc, data.empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Relatorio_diario_do_${data.data}.pdf`);
}

// ---------------------------------------------------------------------------
// 5. diario_vendas.php (Landscape — Mapa de Controle Diário de Margens)
// ---------------------------------------------------------------------------
export function downloadDiarioMargensPdf(data: DiarioMargensReportData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `MAPA DE CONTROLE DE ${data.empresa.nome.toUpperCase()} DE MARGENS, REFERENTE AO DIA ${data.data}`,
    w / 2,
    15,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 22,
    margin: { left: 10, right: 10, bottom: 18 },
    theme: 'grid',
    head: [['Produto', 'Preço de Compra', 'Preço de Venda', 'Quantidade', 'Total', 'Margem']],
    body: data.rows.map((r) => [
      r.pname.toUpperCase(),
      fmtNum(r.purchaseprice),
      fmtNum(r.saleprice),
      String(r.qty),
      fmtNum(r.venda),
      fmtNum(r.margem),
    ]),
    foot: [
      [
        'TOTAL',
        fmtNum(data.totals.sum_purchaseprice),
        fmtNum(data.totals.sum_saleprice),
        String(data.totals.sum_qty),
        fmtNum(data.totals.net_total),
        fmtNum(data.totals.net_lucros),
      ],
    ],
    headStyles: { fillColor: [203, 209, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    footStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right' },
    },
  });

  drawSignatureBlock(doc, data.empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Relatorio_diario_margens_${data.data}.pdf`);
}

// ---------------------------------------------------------------------------
// 6. periodico_bar.php (Landscape — Mapa de Controle de Stock Periódico)
// ---------------------------------------------------------------------------
export function downloadPeriodicoStockPdf(data: PeriodicoStockReportData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(18, 66, 122);
  doc.text(data.empresa.nome.toUpperCase(), w / 2, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `NUIT: ${data.empresa.nuit || '—'} · Localização: ${data.empresa.address || '—'} · Contacto: ${data.empresa.contacto || '—'}`,
    w / 2,
    19.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `MAPA DE CONTROLE DE STOCK · PERÍODO DE ${data.data1} ATÉ ${data.data2}`,
    w / 2,
    26.5,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 31,
    margin: { left: 10, right: 10, bottom: 18 },
    theme: 'grid',
    head: [
      [
        'Produto',
        'Stock Inicial',
        'Entrada',
        'Saída',
        'Ajuste',
        'Stock Final',
        'P. Compra',
        'P. Venda',
        'Valor Total Saída',
        'IVA',
      ],
    ],
    body: [
      ...data.rows.map((r) => [
        r.pname.toUpperCase(),
        String(r.stock_inicial),
        r.entrada > 0 ? String(r.entrada) : '-',
        r.saida > 0 ? String(r.saida) : '-',
        r.ajuste !== 0 ? String(r.ajuste) : '-',
        String(r.stock_final),
        fmtNum(r.purchaseprice),
        fmtNum(r.saleprice),
        r.valor_total_saida > 0 ? fmtNum(r.valor_total_saida) : '-',
        r.iva_prod > 0 ? fmtNum(r.iva_prod) : '-',
      ]),
      ['TOTAL VENDAS NO PERÍODO', '', '', '', '', '', '', '', fmtNum(data.totals.total_saida_valor), fmtNum(data.totals.total_iva)],
      ['TOTAL DIVIDA', '', '', '', '', '', '', '', `${fmtNum(data.totals.total_divida)} MT`, '-----'],
      ['VALOR TOTAL EM STOCK', '', '', '', '', '', '', '', `${fmtNum(data.totals.valor_total_em_stock)} MT`, '-----'],
    ],
    headStyles: { fillColor: [203, 209, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 7.8 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
    },
  });

  drawSignatureBlock(doc, data.empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Mapa_de_Stock_${data.data1}_ate_${data.data2}.pdf`);
}

// ---------------------------------------------------------------------------
// 7. periodicas_vendas.php (Landscape — Mapa de Controle de Vendas Periódico)
// ---------------------------------------------------------------------------
export function downloadPeriodicoVendasPdf(data: PeriodicoVendasDetalhadoData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(18, 66, 122);
  doc.text(data.empresa.nome.toUpperCase(), w / 2, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `NUIT: ${data.empresa.nuit || '—'} · Endereço: ${data.empresa.address || '—'}`,
    w / 2,
    19.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `MAPA DE CONTROLE DE VENDAS · PERÍODO DE ${data.data1} ATÉ ${data.data2}`,
    w / 2,
    26.5,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 31,
    margin: { left: 10, right: 10, bottom: 18 },
    theme: 'grid',
    head: [['Produto', 'P. Compra', 'Total Compra', 'P. Venda', 'Qtd', 'Total Venda', 'Margem']],
    body: data.rows.map((r) => [
      r.pname.toUpperCase(),
      fmtNum(r.preco_compra_unitario),
      fmtNum(r.total_compra),
      fmtNum(r.preco_venda_unitario),
      String(r.qty),
      fmtNum(r.total_venda),
      fmtNum(r.margem),
    ]),
    foot: [
      [
        'TOTAL',
        fmtNum(data.totals.net_total_compras),
        fmtNum(data.totals.total_compra_sum),
        fmtNum(data.totals.net_total_vendas),
        String(data.totals.net_qtd_vendidas),
        fmtNum(data.totals.net_total),
        fmtNum(data.totals.net_total_lucros),
      ],
    ],
    headStyles: { fillColor: [203, 209, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    footStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  drawSignatureBlock(doc, data.empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Relatorio_periodico_de_lucros_do_dia_${data.data1}_ate_${data.data2}.pdf`);
}

// ---------------------------------------------------------------------------
// 8. fecho_rela.php (Landscape — Relatório Periódico por Operador)
// ---------------------------------------------------------------------------
export function downloadFechoUsuarioPdf(data: FechoUsuarioReportData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const y = drawEmpresaHeader(
    doc,
    data.empresa,
    `MAPA DE CONTROLE · OPERADOR ${data.operador_nome.toUpperCase()}`,
    [
      `Período: ${data.data1} até ${data.data2}`,
      data.caixa
        ? `Turno #${data.caixa.id} · Inicial: ${fmtNum(data.caixa.valor_inicial)} MT · Final: ${fmtNum(data.caixa.valor_final)} MT`
        : 'Sem turno fechado correspondente',
    ]
  );

  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'grid',
    head: [['Produto', 'Preço', 'Quantidade', 'TOTAL']],
    body:
      data.rows.length === 0
        ? [['Sem itens vendidos por este operador no período.', '', '', '']]
        : data.rows.map((r) => [
            r.product_name,
            fmtNum(r.price),
            String(r.qty),
            fmtNum(r.total),
          ]),
    foot: [['TOTAL GERAL (MT)', '', '', fmtNum(data.total_geral)]],
    headStyles: { fillColor: [9, 132, 227], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'center' },
      3: { halign: 'right' },
    },
  });

  drawSignatureBlock(doc, data.empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Relatorio_Operador_${data.operador_nome}_${data.data1}_ate_${data.data2}.pdf`);
}

// ---------------------------------------------------------------------------
// 9. lista_codigos.php (Portrait — Lista de Códigos dos Produtos)
// ---------------------------------------------------------------------------
export function downloadListaCodigosPdf(products: ProductRecord[], empresa: EmpresaInfo): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Lista de Códigos dos Produtos', w / 2, 16, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(empresa.nome, w / 2, 21, { align: 'center' });

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'grid',
    head: [['Código', 'Produto', 'Categoria', 'Preço de Venda']],
    body: products.map((p) => [
      String(p.pid),
      p.pname,
      p.pcategory,
      `${fmtNum(p.saleprice)} MT`,
    ]),
    headStyles: { fillColor: [238, 238, 238], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: {
      0: { halign: 'left', cellWidth: 22 },
      2: { halign: 'center' },
      3: { halign: 'right' },
    },
  });

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(fmtPtDateExtended(empresa.nome), w / 2, getLastY(doc) + 10, { align: 'center' });
  addPageFooters(doc);
  doc.save('Lista_Codigos_Produtos.pdf');
}

// ---------------------------------------------------------------------------
// 10. lista_produto.php (Portrait — Lista de Produtos)
// ---------------------------------------------------------------------------
export function downloadListaProdutosPdf(products: ProductRecord[], empresa: EmpresaInfo): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Lista de Produtos', w / 2, 16, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(empresa.nome, w / 2, 21, { align: 'center' });

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'grid',
    head: [['Produto', 'Categoria', 'Preço de Venda']],
    body: products.map((p) => [p.pname, p.pcategory, `${fmtNum(p.saleprice)} MT`]),
    headStyles: { fillColor: [238, 238, 238], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'right' },
    },
  });

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(fmtPtDateExtended(empresa.nome), w / 2, getLastY(doc) + 10, { align: 'center' });
  addPageFooters(doc);
  doc.save('Lista_Produtos.pdf');
}

// ---------------------------------------------------------------------------
// 11. lista_devedores.php (Landscape — Mapa de Controle de Devedores)
// ---------------------------------------------------------------------------
export function downloadListaDevedoresPdf(
  rows: DevedorRow[],
  total: number,
  dia1: string,
  dia2: string,
  empresa: EmpresaInfo
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  const periodo =
    dia1 || dia2
      ? `REFERENTE AO DIA ${dia1 || 'INÍCIO'} ATÉ ${dia2 || 'HOJE'}`
      : 'TODOS OS REGISTOS';
  doc.text(`MAPA DE CONTROLE DE ${empresa.nome.toUpperCase()} DE DEVEDORES · ${periodo}`, w / 2, 16, {
    align: 'center',
  });

  autoTable(doc, {
    startY: 23,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'grid',
    head: [['Ord', 'Nome', 'Número', 'Dívida (MT)', 'Data', 'Estado']],
    body: rows.map((r, idx) => [
      String(idx + 1),
      r.clientName,
      String(r.celular || '—'),
      fmtNum(r.valor),
      r.data,
      r.estado === 0 ? 'Em Aberto' : 'Liquidada',
    ]),
    foot: [['Total', '', '', fmtNum(total), '', '']],
    headStyles: { fillColor: [238, 238, 238], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    footStyles: { fillColor: [238, 238, 238], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 16 },
      2: { halign: 'center' },
      3: { halign: 'right' },
      4: { halign: 'center' },
    },
  });

  drawSignatureBlock(doc, empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Mapa_Devedores_${dia1 || 'geral'}.pdf`);
}

// ---------------------------------------------------------------------------
// 12. transfer_history.php (Landscape — Relatório de Transferência)
// ---------------------------------------------------------------------------
export function downloadTransferHistoryPdf(
  rows: TransferHistoryRow[],
  dia1: string,
  dia2: string,
  empresa: EmpresaInfo
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const y = drawEmpresaHeader(
    doc,
    empresa,
    'TRANSFERÊNCIA DE ARMAZÉM PARA LOJA / BAR / COZINHA',
    [`Período: ${dia1} até ${dia2}`]
  );

  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'grid',
    head: [['Ordem', 'Produto', 'Inicial', 'Transferido', 'Final', 'Data de Transferência']],
    body:
      rows.length === 0
        ? [['—', 'Nenhuma transferência registada no período.', '', '', '', '']]
        : rows.map((r, idx) => [
            String(idx + 1),
            r.pname,
            String(r.stock_inicial),
            String(r.total_quantity),
            String(r.stock_final),
            r.date_transfer,
          ]),
    headStyles: { fillColor: [48, 139, 243], textColor: 255, fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 18 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'center' },
    },
  });

  drawSignatureBlock(doc, empresa.nome, getLastY(doc));
  addPageFooters(doc);
  doc.save(`Relatorio_Transferencia_${dia1}_ate_${dia2}.pdf`);
}

// ---------------------------------------------------------------------------
// 13. usuario.php (Portrait — Lista de Usuários do Sistema)
// ---------------------------------------------------------------------------
export function downloadUsuariosPdf(users: SafeUser[], empresa: EmpresaInfo): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Lista de Usuários de Sistema', w / 2, 16, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(empresa.nome, w / 2, 21, { align: 'center' });

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12, bottom: 18 },
    theme: 'grid',
    head: [['Nome Completo', 'Usuário', 'Senha', 'Nível de Acesso']],
    body: users.map((u) => [u.username, u.useremail, '********************', u.role]),
    headStyles: { fillColor: [238, 238, 238], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'center' },
      3: { halign: 'center' },
    },
  });

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(fmtPtDateExtended(empresa.nome), w / 2, getLastY(doc) + 10, { align: 'center' });
  addPageFooters(doc);
  doc.save('Lista_Usuarios_Sistema.pdf');
}
