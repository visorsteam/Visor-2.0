import type {
  AberturaFechoSheetData,
  ControlPaymentRecord,
  DiarioMargensReportData,
  DiarioStockReportData,
  FechoDiaReportData,
  FechoUsuarioReportData,
  InvoiceRecord,
  PeriodicoStockReportData,
  PeriodicoVendasDetalhadoData,
} from '../../src/types/siva.ts';
import type { SivaStoreData } from './store.ts';

export function getMaputoToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Maputo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getMaputoTime(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Maputo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());
}

export function getMaputoDisplayDateTime(): string {
  const [y, m, d] = getMaputoToday().split('-');
  return `${d}/${m}/${y} ${getMaputoTime()}`;
}

export function formatIsoToPtDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Reconciliação exata por fatura (preservando abertura_fecho.php e fecho_dia.php):
 * evita soma duplicada (cash + valor_recebido - troco) e isola dívidas em aberto (estado = 0).
 */
export function reconcileInvoicesPayments(
  store: SivaStoreData,
  invoices: InvoiceRecord[]
): {
  subtotal_faturas: number;
  total_faturas: number;
  cash_total: number;
  mpesa_total: number;
  emola_total: number;
  pos_total: number;
  divida_total: number;
  detalhes: {
    invoice_id: number;
    order_date: string;
    mesa: string;
    customer_name: string;
    total: number;
    cash: number;
    mpesa: number;
    emola: number;
    pos: number;
    divida: number;
  }[];
} {
  if (invoices.length === 0) {
    return {
      subtotal_faturas: 0,
      total_faturas: 0,
      cash_total: 0,
      mpesa_total: 0,
      emola_total: 0,
      pos_total: 0,
      divida_total: 0,
      detalhes: [],
    };
  }

  const invoiceIds = new Set(invoices.map((inv) => inv.invoice_id));
  const openDebtByInvoice = new Map<number, number>();
  let dividaTotal = 0;

  for (const d of store.debts) {
    if (!invoiceIds.has(d.id_invoice) || d.estado !== 0) continue;
    const val = Math.max(0, d.valor);
    openDebtByInvoice.set(d.id_invoice, (openDebtByInvoice.get(d.id_invoice) ?? 0) + val);
    dividaTotal += val;
  }

  const paymentsByInvoice = new Map<number, ControlPaymentRecord[]>();
  const relevantPayments = store.payments
    .filter((p) => invoiceIds.has(p.id_invoice))
    .sort((a, b) => b.id - a.id);

  for (const cp of relevantPayments) {
    const list = paymentsByInvoice.get(cp.id_invoice) ?? [];
    list.push(cp);
    paymentsByInvoice.set(cp.id_invoice, list);
  }

  let subtotalFaturas = 0;
  let totalFaturas = 0;
  let cashTotal = 0;
  let mpesaTotal = 0;
  let emolaTotal = 0;
  let posTotal = 0;

  const detalhes = invoices.map((inv) => {
    const sub = Math.max(0, inv.subtotal);
    const tot = Math.max(0, inv.total);
    subtotalFaturas += sub;
    totalFaturas += tot;

    const unpaid = openDebtByInvoice.get(inv.invoice_id) ?? 0;
    let remaining = Math.max(0, tot - unpaid);

    let invCash = 0;
    let invMpesa = 0;
    let invEmola = 0;
    let invPos = 0;

    const cps = paymentsByInvoice.get(inv.invoice_id) ?? [];
    if (remaining > 0.0001 && cps.length > 0) {
      for (const cpRow of cps) {
        if (remaining <= 0.0001) break;

        let m = Math.max(0, cpRow.mpesa);
        let e = Math.max(0, cpRow.emola);
        let p = Math.max(0, cpRow.pos);
        const digital = m + e + p;

        const rawCash = Math.max(0, cpRow.cash);
        const vrNet = Math.max(0, cpRow.valor_recebido - cpRow.troco);

        let c = 0;
        if (rawCash > 0) {
          const nonCash = Math.min(digital, remaining);
          const maxCashAllowed = Math.max(0, remaining - nonCash);
          c = Math.min(rawCash, maxCashAllowed);
        } else if (vrNet > 0) {
          c =
            digital <= 0.0001
              ? Math.min(vrNet, remaining)
              : Math.max(0, Math.min(vrNet, remaining - digital));
        }

        const lineSum = c + m + e + p;
        if (lineSum <= 0.0001) continue;

        if (lineSum > remaining) {
          const factor = remaining / lineSum;
          c *= factor;
          m *= factor;
          e *= factor;
          p *= factor;
        }

        invCash += c;
        invMpesa += m;
        invEmola += e;
        invPos += p;
        remaining -= c + m + e + p;
      }
    }

    cashTotal += invCash;
    mpesaTotal += invMpesa;
    emolaTotal += invEmola;
    posTotal += invPos;

    return {
      invoice_id: inv.invoice_id,
      order_date: inv.order_date,
      mesa: inv.mesa,
      customer_name: inv.customer_name,
      total: round2(tot),
      cash: round2(invCash),
      mpesa: round2(invMpesa),
      emola: round2(invEmola),
      pos: round2(invPos),
      divida: round2(unpaid),
    };
  });

  return {
    subtotal_faturas: round2(subtotalFaturas),
    total_faturas: round2(totalFaturas),
    cash_total: round2(cashTotal),
    mpesa_total: round2(mpesaTotal),
    emola_total: round2(emolaTotal),
    pos_total: round2(posTotal),
    divida_total: round2(dividaTotal),
    detalhes,
  };
}

/**
 * Replica exacta de abertura_fecho.php (com isolamento de turnos em datas de fronteira).
 */
export function buildAberturaFechoSheet(
  store: SivaStoreData,
  refCaixaId: number,
  fallbackUserId: number
): AberturaFechoSheetData | null {
  const caixa =
    refCaixaId > 0
      ? store.caixas.find((c) => c.id === refCaixaId) ?? null
      : [...store.caixas]
          .filter((c) => c.id_user === fallbackUserId)
          .sort((a, b) => b.id - a.id)[0] ?? null;

  if (!caixa && refCaixaId > 0) {
    return null;
  }

  const today = getMaputoToday();
  const nowTime = getMaputoTime();
  const caixa_id = caixa ? caixa.id : 0;
  const caixa_user = caixa ? caixa.id_user : fallbackUserId;
  const valor_inicial = caixa ? caixa.valor_inicial : 0;
  const valor_final_db = caixa ? caixa.valor_final : 0;
  const data_abertura = caixa ? caixa.data : today;
  const hora_abertura = caixa ? caixa.hora : '00:00:00';
  const data_fecho =
    caixa && caixa.data_final && caixa.data_final !== '0000-00-00' ? caixa.data_final : today;
  const hora_fecho =
    caixa && caixa.hora_final && caixa.hora_final !== '00:00:00' ? caixa.hora_final : nowTime;
  const estado_caixa: 1 | 2 = caixa ? caixa.estado : 1;

  const userObj = store.users.find((u) => u.userid === caixa_user);
  const operador_nome = userObj ? userObj.username : `Operador #${caixa_user}`;

  let shift_invoices: InvoiceRecord[] = [];
  if (caixa_id > 0) {
    const allUserCaixas = store.caixas
      .filter((c) => c.id_user === caixa_user)
      .sort((a, b) => a.id - b.id);

    const overlaps = allUserCaixas.filter((other) => {
      if (other.id === caixa_id) return false;
      const odIni = other.data;
      const odEnd =
        other.data_final && other.data_final !== '0000-00-00' ? other.data_final : odIni;
      return !(odEnd < data_abertura || odIni > data_fecho);
    });

    const rangeInvs = store.invoices
      .filter(
        (inv) =>
          inv.user === caixa_user &&
          inv.order_date >= data_abertura &&
          inv.order_date <= data_fecho
      )
      .sort((a, b) => a.invoice_id - b.invoice_id);

    if (overlaps.length === 0) {
      shift_invoices = rangeInvs;
    } else {
      const openDayInvs = rangeInvs.filter((ri) => ri.order_date === data_abertura);
      const openSub = openDayInvs.reduce((acc, ri) => acc + ri.subtotal, 0);
      const openTot = openDayInvs.reduce((acc, ri) => acc + ri.total, 0);

      if (
        valor_final_db > 0 &&
        (Math.abs(openSub - valor_final_db) < 0.01 ||
          Math.abs(openTot - valor_final_db) < 0.01)
      ) {
        shift_invoices = openDayInvs;
      } else if (valor_final_db <= 0.0001) {
        const sameDayHasSales = overlaps.some(
          (ov) => ov.data === data_abertura && ov.valor_final > 0
        );
        shift_invoices = sameDayHasSales ? [] : rangeInvs;
      } else {
        const hasPrevOverlap = overlaps.some((ov) => ov.id < caixa_id);
        let matched = false;
        if (!hasPrevOverlap) {
          let acc = 0;
          const slice: InvoiceRecord[] = [];
          for (const ri of rangeInvs) {
            acc += ri.subtotal;
            slice.push(ri);
            if (Math.abs(acc - valor_final_db) < 0.01) {
              shift_invoices = slice;
              matched = true;
              break;
            }
          }
        } else {
          let acc = 0;
          const slice: InvoiceRecord[] = [];
          for (let k = rangeInvs.length - 1; k >= 0; k--) {
            acc += rangeInvs[k].subtotal;
            slice.unshift(rangeInvs[k]);
            if (Math.abs(acc - valor_final_db) < 0.01) {
              shift_invoices = slice;
              matched = true;
              break;
            }
          }
        }
        if (!matched) {
          shift_invoices = rangeInvs;
        }
      }
    }
  }

  const reconciled = reconcileInvoicesPayments(store, shift_invoices);
  const total_meios = round2(
    reconciled.cash_total +
      reconciled.mpesa_total +
      reconciled.emola_total +
      reconciled.pos_total
  );
  const total_gaveta = round2(valor_inicial + reconciled.cash_total);

  return {
    empresa: store.empresa,
    caixa_id,
    operador_nome,
    estado_caixa,
    data_abertura,
    hora_abertura,
    data_fecho,
    hora_fecho,
    valor_inicial: round2(valor_inicial),
    valor_final_db: round2(valor_final_db),
    num_faturas: shift_invoices.length,
    subtotal_faturas: reconciled.subtotal_faturas,
    total_faturas: reconciled.total_faturas,
    cash_total: reconciled.cash_total,
    mpesa_total: reconciled.mpesa_total,
    emola_total: reconciled.emola_total,
    pos_total: reconciled.pos_total,
    divida_total: reconciled.divida_total,
    total_meios,
    total_gaveta,
    emitido_em: getMaputoDisplayDateTime(),
    detalhes_faturas: reconciled.detalhes.map((d) => ({
      invoice_id: d.invoice_id,
      order_date: d.order_date,
      mesa: d.mesa,
      total: d.total,
      cash: d.cash,
      mpesa: d.mpesa,
      emola: d.emola,
      pos: d.pos,
      divida: d.divida,
    })),
  };
}

/**
 * Replica exacta de fecho_dia.php
 */
export function buildFechoDiaReport(
  store: SivaStoreData,
  diaRaw: string,
  dia2Raw: string,
  userFilter: number | null
): FechoDiaReportData {
  let dia = diaRaw;
  let dia2 = dia2Raw;
  if (dia > dia2) {
    const tmp = dia;
    dia = dia2;
    dia2 = tmp;
  }

  let operador_nome = 'Todos os Operadores';
  if (userFilter !== null) {
    const u = store.users.find((usr) => usr.userid === userFilter);
    if (u) operador_nome = u.username;
    else operador_nome = `Operador #${userFilter}`;
  }

  const invoices = store.invoices
    .filter((inv) => {
      if (inv.order_date < dia || inv.order_date > dia2) return false;
      if (userFilter !== null && inv.user !== userFilter) return false;
      return true;
    })
    .sort((a, b) => a.invoice_id - b.invoice_id);

  const reconciled = reconcileInvoicesPayments(store, invoices);
  const total_meios = round2(
    reconciled.cash_total +
      reconciled.mpesa_total +
      reconciled.emola_total +
      reconciled.pos_total
  );

  const periodo_label =
    dia === dia2
      ? formatIsoToPtDate(dia)
      : `${formatIsoToPtDate(dia)} a ${formatIsoToPtDate(dia2)}`;

  return {
    empresa: store.empresa,
    dia,
    dia2,
    periodo_label,
    operador_nome,
    emitido_em: getMaputoDisplayDateTime(),
    num_faturas: invoices.length,
    subtotal_faturas: reconciled.subtotal_faturas,
    total_faturas: reconciled.total_faturas,
    divida_total: reconciled.divida_total,
    cash_total: reconciled.cash_total,
    mpesa_total: reconciled.mpesa_total,
    emola_total: reconciled.emola_total,
    pos_total: reconciled.pos_total,
    total_meios,
    detalhes_faturas: reconciled.detalhes,
  };
}

/**
 * Regra 50% para perfil Gestor ('gestor' no TS = 'user' no PHP)
 */
export function selectGestorHalfSample(
  store: SivaStoreData,
  date1: string,
  date2: string
): {
  total_real: number;
  soma_amostra: number;
  selectedInvoiceIds: number[];
} {
  const productMap = new Map(store.products.map((p) => [p.pid, p]));
  const detailsInRange = store.invoiceDetails.filter(
    (d) => d.order_date >= date1 && d.order_date <= date2
  );

  let totalReal = 0;
  const perInvoiceTotals = new Map<number, number>();
  for (const d of detailsInRange) {
    const p = productMap.get(d.product_id);
    if (!p) continue;
    const lineVal = p.saleprice * d.qty;
    totalReal += lineVal;
    perInvoiceTotals.set(d.invoice_id, (perInvoiceTotals.get(d.invoice_id) ?? 0) + lineVal);
  }
  totalReal = round2(totalReal);
  const meta50 = totalReal / 2;

  const invoiceIdsAsc = Array.from(perInvoiceTotals.keys()).sort((a, b) => a - b);
  let soma = 0;
  const selectedIds: number[] = [];

  for (const invId of invoiceIdsAsc) {
    const valorFatura = perInvoiceTotals.get(invId) ?? 0;
    if (soma + valorFatura <= meta50) {
      selectedIds.push(invId);
      soma += valorFatura;
    }
    if (soma >= meta50) {
      break;
    }
  }

  if (selectedIds.length === 0 && invoiceIdsAsc.length > 0) {
    const limit = Math.max(1, Math.floor(invoiceIdsAsc.length / 2));
    const fallback = invoiceIdsAsc.slice(0, limit);
    const fallbackSum = fallback.reduce(
      (acc, id) => acc + (perInvoiceTotals.get(id) ?? 0),
      0
    );
    return {
      total_real: totalReal,
      soma_amostra: round2(fallbackSum),
      selectedInvoiceIds: fallback,
    };
  }

  return {
    total_real: totalReal,
    soma_amostra: round2(soma),
    selectedInvoiceIds: selectedIds,
  };
}

/**
 * Replica exacta de diario_bar.php (Mapa de Controle Diário de Stock)
 */
export function buildDiarioStockReport(
  store: SivaStoreData,
  data: string
): DiarioStockReportData {
  const total_compras = round2(
    store.products.reduce((acc, p) => acc + p.saleprice * p.pstock, 0)
  );
  const total_stock_final = store.products.reduce((acc, p) => acc + p.pstock, 0);

  const rows = [...store.products]
    .sort((a, b) => a.pname.localeCompare(b.pname))
    .map((p) => {
      const salesForProd = store.invoiceDetails.filter(
        (d) => d.order_date === data && d.product_id === p.pid
      );
      const saida = salesForProd.reduce((acc, d) => acc + d.qty, 0);
      const t_iva = round2(salesForProd.reduce((acc, d) => acc + d.t_iva, 0));

      const entriesForProd = store.entradas.filter(
        (e) => e.idproduto === p.pid && e.data === data
      );
      const entrada = entriesForProd.reduce((acc, e) => acc + e.quantidade, 0);
      const ajuste = entriesForProd.reduce((acc, e) => acc + (Number(e.ajust) || 0), 0);

      const stock_inicial = p.pstock + saida - entrada;
      const stock_final = stock_inicial - saida + entrada;
      const valor_total = round2(saida * p.saleprice);

      return {
        pid: p.pid,
        pname: p.pname,
        stock_inicial,
        entrada,
        saida,
        ajuste,
        stock_final,
        saleprice: p.saleprice,
        valor_total,
        t_iva,
      };
    });

  const productIds = new Set(store.products.map((p) => p.pid));
  const daySalesJoined = store.invoiceDetails.filter(
    (d) => d.order_date === data && productIds.has(d.product_id)
  );
  const somaVendas = round2(daySalesJoined.reduce((acc, d) => acc + d.total, 0));
  const somaIva = round2(daySalesJoined.reduce((acc, d) => acc + d.t_iva, 0));
  const saidaFinal = daySalesJoined.reduce((acc, d) => acc + d.qty, 0);

  const totalDivida = round2(
    store.debts
      .filter((d) => d.data === data && d.estado === 0)
      .reduce((acc, d) => acc + d.valor, 0)
  );

  return {
    empresa: store.empresa,
    data,
    emitido_em: getMaputoDisplayDateTime(),
    rows,
    summary: {
      mercadoria_anterior: round2(total_compras + somaVendas),
      stock_ant: total_stock_final + saidaFinal,
      total_itens_vendidos: saidaFinal,
      total_iva: somaIva,
      total_vendido: somaVendas,
      total_vendido_liquido: round2(somaVendas - totalDivida),
      total_divida: totalDivida,
      stock_total_actual: total_stock_final,
      mercadoria_actual: total_compras,
    },
  };
}

/**
 * Replica exacta de diario_vendas.php (Mapa de Controle Diário de Margens)
 */
export function buildDiarioMargensReport(
  store: SivaStoreData,
  data: string
): DiarioMargensReportData {
  const productMap = new Map(store.products.map((p) => [p.pid, p]));

  const rows = store.invoiceDetails
    .filter((d) => d.order_date === data)
    .map((d) => {
      const p = productMap.get(d.product_id);
      if (!p) return null;
      const venda = round2(p.saleprice * d.qty);
      const compra = round2(p.purchaseprice * d.qty);
      const margem = round2(venda - compra);
      return {
        pid: p.pid,
        pname: p.pname,
        purchaseprice: p.purchaseprice,
        saleprice: p.saleprice,
        qty: d.qty,
        venda,
        margem,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  const sum_purchaseprice = round2(rows.reduce((acc, r) => acc + r.purchaseprice, 0));
  const sum_saleprice = round2(rows.reduce((acc, r) => acc + r.saleprice, 0));
  const sum_qty = rows.reduce((acc, r) => acc + r.qty, 0);
  const net_lucros = round2(rows.reduce((acc, r) => acc + r.margem, 0));

  const net_total = round2(
    store.invoices
      .filter((inv) => inv.order_date === data)
      .reduce((acc, inv) => acc + inv.subtotal, 0)
  );

  return {
    empresa: store.empresa,
    data,
    emitido_em: getMaputoDisplayDateTime(),
    rows,
    totals: {
      sum_purchaseprice,
      sum_saleprice,
      sum_qty,
      net_total,
      net_lucros,
    },
  };
}

/**
 * Replica exacta de periodico_bar.php (Mapa de Controle de Stock Periódico)
 */
export function buildPeriodicoStockReport(
  store: SivaStoreData,
  data1: string,
  data2: string,
  isGestor: boolean
): PeriodicoStockReportData {
  let allowedProductIds: Set<number> | null = null;
  let selectedInvoiceIds: Set<number> | null = null;

  if (isGestor) {
    const sample = selectGestorHalfSample(store, data1, data2);
    selectedInvoiceIds = new Set(sample.selectedInvoiceIds);
    allowedProductIds = new Set(
      store.invoiceDetails
        .filter((d) => selectedInvoiceIds!.has(d.invoice_id))
        .map((d) => d.product_id)
    );
  }

  const productsFiltered = [...store.products]
    .filter((p) => (allowedProductIds ? allowedProductIds.has(p.pid) : true))
    .sort((a, b) => a.pname.localeCompare(b.pname));

  let total_saida_valor = 0;
  let total_iva = 0;
  let valor_total_em_stock = 0;

  const rows = productsFiltered.map((p) => {
    const sales = store.invoiceDetails.filter((d) => {
      if (d.product_id !== p.pid) return false;
      if (d.order_date < data1 || d.order_date > data2) return false;
      if (selectedInvoiceIds && !selectedInvoiceIds.has(d.invoice_id)) return false;
      return true;
    });
    const saida = sales.reduce((acc, d) => acc + d.qty, 0);
    const iva_prod = round2(sales.reduce((acc, d) => acc + d.t_iva, 0));

    const entries = store.entradas.filter(
      (e) => e.idproduto === p.pid && e.data >= data1 && e.data <= data2
    );
    const entrada = entries.reduce((acc, e) => acc + e.quantidade, 0);
    const ajuste = entries.reduce((acc, e) => acc + (Number(e.ajust) || 0), 0);

    const stock_inicial = Math.max(0, p.pstock - entrada + saida);
    const stock_final = stock_inicial + entrada - saida + ajuste;
    const valor_total_saida = round2(saida * p.saleprice);

    total_saida_valor += valor_total_saida;
    total_iva += iva_prod;
    valor_total_em_stock += stock_final * p.purchaseprice;

    return {
      pid: p.pid,
      pname: p.pname,
      stock_inicial,
      entrada,
      saida,
      ajuste,
      stock_final,
      purchaseprice: p.purchaseprice,
      saleprice: p.saleprice,
      valor_total_saida,
      iva_prod,
    };
  });

  let total_divida = round2(
    store.debts
      .filter((d) => d.data >= data1 && d.data <= data2 && d.estado === 0)
      .reduce((acc, d) => acc + d.valor, 0)
  );
  if (isGestor) {
    total_divida = round2(total_divida / 2);
  }

  return {
    empresa: store.empresa,
    data1,
    data2,
    is_gestor: isGestor,
    emitido_em: getMaputoDisplayDateTime(),
    rows,
    totals: {
      total_saida_valor: round2(total_saida_valor),
      total_iva: round2(total_iva),
      total_divida,
      valor_total_em_stock: round2(valor_total_em_stock),
    },
  };
}

/**
 * Replica exacta de periodicas_vendas.php (Mapa de Controle de Vendas Periódico)
 */
export function buildPeriodicoVendasDetalhadoReport(
  store: SivaStoreData,
  data1: string,
  data2: string,
  isGestor: boolean
): PeriodicoVendasDetalhadoData {
  let selectedInvoiceIds: Set<number> | null = null;
  if (isGestor) {
    const sample = selectGestorHalfSample(store, data1, data2);
    selectedInvoiceIds = new Set(sample.selectedInvoiceIds);
  }

  const productMap = new Map(store.products.map((p) => [p.pid, p]));
  const grouped = new Map<
    string,
    { pname: string; qty: number; venda: number; compra: number; lucrototal: number }
  >();

  let net_total_vendas = 0;
  let net_total_compras = 0;
  let net_qtd_vendidas = 0;
  let total_compra_sum = 0;
  let net_total_lucros = 0;

  for (const d of store.invoiceDetails) {
    if (d.order_date < data1 || d.order_date > data2) continue;
    if (selectedInvoiceIds && !selectedInvoiceIds.has(d.invoice_id)) continue;
    const p = productMap.get(d.product_id);
    if (!p) continue;

    const vendaLine = p.saleprice * d.qty;
    const compraLine = p.purchaseprice * d.qty;
    const lucroLine = vendaLine - compraLine;

    net_total_vendas += vendaLine;
    net_total_compras += compraLine;
    total_compra_sum += compraLine;
    net_qtd_vendidas += d.qty;
    net_total_lucros += lucroLine;

    const prev = grouped.get(p.pname);
    if (prev) {
      prev.qty += d.qty;
      prev.venda += vendaLine;
      prev.compra += compraLine;
      prev.lucrototal += lucroLine;
    } else {
      grouped.set(p.pname, {
        pname: p.pname,
        qty: d.qty,
        venda: vendaLine,
        compra: compraLine,
        lucrototal: lucroLine,
      });
    }
  }

  const rows = Array.from(grouped.values())
    .sort((a, b) => a.pname.localeCompare(b.pname))
    .map((r) => ({
      pname: r.pname,
      preco_compra_unitario: round2(r.qty > 0 ? r.compra / r.qty : 0),
      total_compra: round2(r.compra),
      preco_venda_unitario: round2(r.qty > 0 ? r.venda / r.qty : 0),
      qty: r.qty,
      total_venda: round2(r.venda),
      margem: round2(r.lucrototal),
    }));

  const net_total = round2(
    store.invoices
      .filter((inv) => {
        if (inv.order_date < data1 || inv.order_date > data2) return false;
        if (selectedInvoiceIds && !selectedInvoiceIds.has(inv.invoice_id)) return false;
        return true;
      })
      .reduce((acc, inv) => acc + inv.subtotal, 0)
  );

  return {
    empresa: store.empresa,
    data1,
    data2,
    is_gestor: isGestor,
    emitido_em: getMaputoDisplayDateTime(),
    rows,
    totals: {
      net_total_compras: round2(net_total_compras),
      total_compra_sum: round2(total_compra_sum),
      net_total_vendas: round2(net_total_vendas),
      net_qtd_vendidas,
      net_total,
      net_total_lucros: round2(net_total_lucros),
    },
  };
}

/**
 * Replica exacta de fecho_rela.php (Relatório Periódico por Operador / Turno)
 */
export function buildFechoUsuarioReport(
  store: SivaStoreData,
  data1: string,
  data2: string,
  userId: number
): FechoUsuarioReportData {
  const userObj = store.users.find((u) => u.userid === userId);
  const operador_nome = userObj ? userObj.username : `Operador #${userId}`;

  const caixa =
    [...store.caixas]
      .reverse()
      .find(
        (c) =>
          c.estado === 2 &&
          c.data === data1 &&
          c.data_final === data2 &&
          c.id_user === userId &&
          c.closed_by === userId
      ) ??
    [...store.caixas]
      .reverse()
      .find(
        (c) =>
          c.estado === 2 &&
          c.id_user === userId &&
          c.data >= data1 &&
          c.data_final <= data2
      ) ??
    null;

  const userInvoiceIds = new Set(
    store.invoices.filter((i) => i.user === userId).map((i) => i.invoice_id)
  );

  const rows = store.invoiceDetails
    .filter(
      (d) =>
        userInvoiceIds.has(d.invoice_id) &&
        d.order_date >= data1 &&
        d.order_date <= data2
    )
    .map((d) => ({
      product_name: d.product_name,
      price: d.price,
      qty: d.qty,
      total: round2(d.total),
    }));

  const total_geral = round2(rows.reduce((acc, r) => acc + r.total, 0));

  return {
    empresa: store.empresa,
    data1,
    data2,
    operador_nome,
    emitido_em: getMaputoDisplayDateTime(),
    caixa,
    rows,
    total_geral,
  };
}
