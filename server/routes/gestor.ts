import { Router } from 'express';
import type {
  AcessoUserReportResponse,
  ArmazemProductRecord,
  ControlPaymentRecord,
  DevedoresResponse,
  DevedorRow,
  DiariobarReportResponse,
  DiarioVendasRow,
  EntradaStockRecord,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FechoCaixaReportRow,
  FinanceiroDreResponse,
  FornecedorRecord,
  GestorDashboardResponse,
  InventarioDetailResponse,
  InventarioItemRecord,
  InventarioRecord,
  InventarioTipo,
  InvoiceRecord,
  MesaRecord,
  PeriodicReportResponse,
  PeriodicoVendasResponse,
  PeriodicoVendasRow,
  ProductRecord,
  QuebraStockRecord,
  ReceiptPayload,
  TransferHistoryRecord,
  TransferHistoryRow,
  UserRole,
} from '../../src/types/siva.ts';
import {
  requireAuth,
  requireRoles,
  type AuthenticatedRequest,
} from '../services/auth.ts';
import {
  loadStore,
  saveStore,
  toSafeUser,
  type SivaStoreData,
} from '../services/store.ts';
import {
  buildAberturaFechoSheet,
  buildDiarioMargensReport,
  buildDiarioStockReport,
  buildFechoDiaReport,
  buildFechoUsuarioReport,
  buildPeriodicoStockReport,
  buildPeriodicoVendasDetalhadoReport,
} from '../services/reportBuilders.ts';

const GESTOR_ROLES: UserRole[] = ['admin', 'dev', 'gestor'];
const ADMIN_DEV_ROLES: UserRole[] = ['admin', 'dev'];

const INVENTARIO_CATEGORY_MAP: Record<InventarioTipo, string[]> = {
  produtos: [
    'Cervejas',
    'Sumos',
    'Vinhos',
    'Whiskey',
    'Gin',
    'Agua',
    'Refrescos',
    'Liquor',
    'Espiritosas',
    'Energetico',
    'Cidras',
    'Outros bar',
  ],
  cozinha: ['Pratos', 'Diversos cozinha', 'Petiscos', 'Extras', 'Entradas'],
  bens: ['Bens'],
};

function getMaputoToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Maputo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getMaputoDateTime(): string {
  const today = getMaputoToday();
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Maputo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());
  return `${today} ${time}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function getClientNameForInvoice(
  store: SivaStoreData,
  invoiceId: number,
  mesaCod: string
): string {
  const byInvoice = store.clientOrders.find((c) => c.invoice_id === invoiceId);
  if (byInvoice && byInvoice.nome && byInvoice.nome !== '55') {
    return byInvoice.nome;
  }
  if (mesaCod === '55' || byInvoice?.nome === '55') {
    return 'Balcão';
  }
  const mesaInt = parseInt(mesaCod, 10);
  if (Number.isFinite(mesaInt) && mesaInt > 0) {
    const recentByMesa = [...store.clientOrders]
      .reverse()
      .find((c) => c.id_order === mesaInt && c.nome);
    if (recentByMesa) return recentByMesa.nome;
  }
  return 'Consumidor Final';
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

/**
 * Preserva a regra exacta de periodicovendas.php e tablereport.php para perfil Gestor ('user'):
 * seleciona faturas ordenadas por invoice_id ASC até atingir <= 50% do total_real do período.
 */
function selectGestorHalfSample(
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

  // tbl_invoice_details INNER JOIN tbl_product ON d.product_id = p.pid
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

function recalcInventarioTotals(store: SivaStoreData, inv: InventarioRecord): void {
  const items = store.inventarioItems.filter((it) => it.inventario_id === inv.id);
  let totalQuebraValor = 0;
  let totalDifValor = 0;
  for (const it of items) {
    totalQuebraValor += it.qtd_quebra_registada * it.custo_unitario;
    if (it.qtd_fisica !== null) {
      totalDifValor += (it.qtd_fisica - it.qtd_sistema) * it.custo_unitario;
    }
  }
  inv.total_quebra_valor = round2(totalQuebraValor);
  inv.total_dif_valor = round2(totalDifValor);
  inv.perda_total_valor = round2(inv.total_quebra_valor + inv.total_dif_valor);
}

/**
 * Calcula os totais por meio de pagamento estritamente a partir das faturas
 * listadas no relatório, evitando soma duplicada (cash + valor_recebido - troco)
 * e garantindo que pagamentos digitais não contaminem o total de Cash.
 */
function computePaymentTotalsForInvoices(
  store: SivaStoreData,
  invoices: InvoiceRecord[]
): {
  cash_total: number;
  mpesa_total: number;
  emola_total: number;
  pos_total: number;
} {
  if (invoices.length === 0) {
    return { cash_total: 0, mpesa_total: 0, emola_total: 0, pos_total: 0 };
  }

  const invoiceIds = new Set(invoices.map((inv) => inv.invoice_id));
  const openDebtByInvoice = new Map<number, number>();
  for (const d of store.debts) {
    if (!invoiceIds.has(d.id_invoice) || d.estado !== 0) continue;
    openDebtByInvoice.set(
      d.id_invoice,
      (openDebtByInvoice.get(d.id_invoice) ?? 0) + Math.max(0, d.valor)
    );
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

  let cashTotal = 0;
  let mpesaTotal = 0;
  let emolaTotal = 0;
  let posTotal = 0;

  for (const inv of invoices) {
    const invTotal = Math.max(0, inv.total);
    const unpaid = openDebtByInvoice.get(inv.invoice_id) ?? 0;
    let remaining = Math.max(0, invTotal - unpaid);
    const cps = paymentsByInvoice.get(inv.invoice_id) ?? [];

    if (remaining <= 0.0001 || cps.length === 0) continue;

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

      cashTotal += c;
      mpesaTotal += m;
      emolaTotal += e;
      posTotal += p;
      remaining -= c + m + e + p;
    }
  }

  return {
    cash_total: round2(cashTotal),
    mpesa_total: round2(mpesaTotal),
    emola_total: round2(emolaTotal),
    pos_total: round2(posTotal),
  };
}

function summarizePaymentsForInvoice(
  payments: ControlPaymentRecord[]
): ControlPaymentRecord | null {
  if (payments.length === 0) return null;
  const sorted = [...payments].sort((a, b) => b.id - a.id);
  const latest = sorted[0];
  if (sorted.length === 1) return latest;

  return {
    id: latest.id,
    id_invoice: latest.id_invoice,
    cash: round2(sorted.reduce((acc, p) => acc + Math.max(0, p.cash), 0)),
    mpesa: round2(sorted.reduce((acc, p) => acc + Math.max(0, p.mpesa), 0)),
    emola: round2(sorted.reduce((acc, p) => acc + Math.max(0, p.emola), 0)),
    pos: round2(sorted.reduce((acc, p) => acc + Math.max(0, p.pos), 0)),
    valor_recebido: round2(sorted.reduce((acc, p) => acc + Math.max(0, p.valor_recebido), 0)),
    troco: latest.troco,
    data: latest.data,
    user: latest.user,
  };
}

export function createGestorRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireRoles(GESTOR_ROLES));

  // ==========================================================================
  // 1. DASHBOARD EXECUTIVO (darshboard.php)
  // ==========================================================================
  router.get('/dashboard', (_req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const currentMonthPrefix = today.slice(0, 7);

    const total_user = store.users.length;
    const stock_0 = store.products.filter((p) => p.pstock === 0).length;
    const total_compras = round2(
      store.products.reduce((acc, p) => acc + p.purchaseprice * p.pstock, 0)
    );
    const total_order = store.invoices.length;
    const net_total = round2(store.invoices.reduce((acc, inv) => acc + inv.total, 0));
    const total_produto = store.products.length;
    const total_stock = store.products.reduce((acc, p) => acc + p.pstock, 0);
    const total_vendas = round2(
      store.products.reduce((acc, p) => acc + p.saleprice * p.pstock, 0)
    );
    const total_devedores = store.debts.filter((d) => d.estado === 0).length;

    // Receita por Data: mês corrente -> senão últimos 15 dias registados
    const monthTotals = new Map<string, number>();
    const allDateTotals = new Map<string, number>();

    for (const inv of store.invoices) {
      if (!inv.order_date || inv.order_date === '0000-00-00') continue;
      allDateTotals.set(
        inv.order_date,
        round2((allDateTotals.get(inv.order_date) ?? 0) + inv.total)
      );
      if (inv.order_date.startsWith(currentMonthPrefix)) {
        monthTotals.set(
          inv.order_date,
          round2((monthTotals.get(inv.order_date) ?? 0) + inv.total)
        );
      }
    }

    let chartPeriodLabel = 'Mês Atual';
    let revenueByDate: { order_date: string; total: number }[] = [];

    if (monthTotals.size > 0) {
      revenueByDate = Array.from(monthTotals.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([order_date, total]) => ({ order_date, total }));
    } else {
      chartPeriodLabel = 'Últimos Dias Registados';
      revenueByDate = Array.from(allDateTotals.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 15)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([order_date, total]) => ({ order_date, total }));
    }

    // Top 15 Produtos Mais Vendidos
    const soldMap = new Map<
      string,
      { product_id: number; product_name: string; q: number; price: number; total: number }
    >();
    for (const d of store.invoiceDetails) {
      const key = `${d.product_id}::${d.product_name}`;
      const prev = soldMap.get(key);
      if (prev) {
        prev.q += d.qty;
        prev.total = round2(prev.total + d.qty * d.price);
        prev.price = d.price;
      } else {
        soldMap.set(key, {
          product_id: d.product_id,
          product_name: d.product_name,
          q: d.qty,
          price: d.price,
          total: round2(d.qty * d.price),
        });
      }
    }
    const topSelling = Array.from(soldMap.values())
      .sort((a, b) => b.q - a.q)
      .slice(0, 15);

    // Últimos 15 Pedidos Recentes
    const recentOrders = [...store.invoices]
      .sort((a, b) => b.invoice_id - a.invoice_id)
      .slice(0, 15)
      .map((inv) => ({
        invoice_id: inv.invoice_id,
        customer_name: inv.customer_name,
        order_date: inv.order_date,
        total: inv.total,
        mesa: inv.mesa,
        client_name: getClientNameForInvoice(store, inv.invoice_id, inv.mesa),
      }));

    const payload: GestorDashboardResponse = {
      kpis: {
        total_user,
        stock_0,
        total_compras,
        total_order,
        net_total,
        total_produto,
        total_stock,
        total_vendas,
        total_devedores,
      },
      chartPeriodLabel,
      revenueByDate,
      topSelling,
      recentOrders,
    };

    res.json(payload);
  });

  // ==========================================================================
  // 2. ARMAZÉM & TRANSFERÊNCIAS (armazem.php, list_armazem.php, transfer_*)
  // ==========================================================================
  router.get('/armazem', (_req, res) => {
    const store = loadStore();
    res.json({
      items: [...store.armazem].sort((a, b) => b.pid - a.pid),
      categories: store.categories,
      fornecedores: store.fornecedores,
    });
  });

  router.post('/armazem', (req, res) => {
    const { pname, pcategory, purchaseprice, saleprice, pstock, fornecedor } = req.body ?? {};
    if (typeof pname !== 'string' || !pname.trim()) {
      res.status(400).json({ error: 'O nome do produto é obrigatório.' });
      return;
    }
    if (typeof pcategory !== 'string' || !pcategory.trim()) {
      res.status(400).json({ error: 'A categoria do produto é obrigatória.' });
      return;
    }
    const buy = Number(purchaseprice);
    const sell = Number(saleprice);
    const qty = Number(pstock);
    if (!Number.isFinite(buy) || buy < 0 || !Number.isFinite(sell) || sell < 0) {
      res.status(400).json({ error: 'Preços de compra e venda inválidos.' });
      return;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      res.status(400).json({ error: 'Stock inicial inválido.' });
      return;
    }

    const store = loadStore();
    const cleanName = pname.trim();
    if (store.armazem.some((a) => a.pname.toLowerCase() === cleanName.toLowerCase())) {
      res.status(409).json({ error: `O produto "${cleanName}" já existe no armazém.` });
      return;
    }

    const newItem: ArmazemProductRecord = {
      pid: store.nextIds.armazem++,
      pname: cleanName,
      pcategory: pcategory.trim(),
      purchaseprice: round2(buy),
      saleprice: round2(sell),
      pstock: Math.floor(qty),
      fornecedor: typeof fornecedor === 'string' ? fornecedor.trim() : '',
      status: 0,
    };
    if (newItem.pid >= store.nextIds.product) {
      store.nextIds.product = newItem.pid + 1;
    }

    store.armazem.push(newItem);
    saveStore(store);
    res.status(201).json({ item: newItem });
  });

  router.patch('/armazem/:pid', (req, res) => {
    const pid = Number(req.params.pid);
    const store = loadStore();
    const item = store.armazem.find((a) => a.pid === pid);
    if (!item) {
      res.status(404).json({ error: 'Produto do armazém não encontrado.' });
      return;
    }

    const { pname, pcategory, purchaseprice, saleprice, fornecedor } = req.body ?? {};
    if (typeof pname === 'string' && pname.trim()) {
      const cleanName = pname.trim();
      if (
        store.armazem.some(
          (a) => a.pid !== pid && a.pname.toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        res.status(409).json({ error: `Já existe outro produto no armazém chamado "${cleanName}".` });
        return;
      }
      item.pname = cleanName;
    }
    if (typeof pcategory === 'string' && pcategory.trim()) {
      item.pcategory = pcategory.trim();
    }
    if (purchaseprice !== undefined) {
      const buy = Number(purchaseprice);
      if (!Number.isFinite(buy) || buy < 0) {
        res.status(400).json({ error: 'Preço de compra inválido.' });
        return;
      }
      item.purchaseprice = round2(buy);
    }
    if (saleprice !== undefined) {
      const sell = Number(saleprice);
      if (!Number.isFinite(sell) || sell < 0) {
        res.status(400).json({ error: 'Preço de venda inválido.' });
        return;
      }
      item.saleprice = round2(sell);
    }
    if (typeof fornecedor === 'string') {
      item.fornecedor = fornecedor.trim();
    }

    saveStore(store);
    res.json({ item });
  });

  router.delete('/armazem/:pid', (req, res) => {
    const pid = Number(req.params.pid);
    const store = loadStore();
    const idx = store.armazem.findIndex((a) => a.pid === pid);
    if (idx === -1) {
      res.status(404).json({ error: 'Produto do armazém não encontrado.' });
      return;
    }
    store.armazem.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: pid });
  });

  router.post('/armazem/:pid/transfer', (req, res) => {
    const pid = Number(req.params.pid);
    const qty = Math.floor(Number(req.body?.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'A quantidade a transferir deve ser superior a zero.' });
      return;
    }

    const store = loadStore();
    const armItem = store.armazem.find((a) => a.pid === pid);
    if (!armItem) {
      res.status(404).json({ error: 'Produto não encontrado no armazém.' });
      return;
    }
    if (qty > armItem.pstock) {
      res.status(400).json({
        error: `Stock insuficiente no armazém (${armItem.pstock} disponíveis).`,
      });
      return;
    }

    armItem.pstock -= qty;

    let posProduct = store.products.find((p) => p.pid === armItem.pid);
    if (posProduct) {
      posProduct.pstock += qty;
    } else {
      posProduct = {
        pid: armItem.pid,
        pname: armItem.pname,
        pcategory: armItem.pcategory,
        purchaseprice: armItem.purchaseprice,
        saleprice: armItem.saleprice,
        pstock: qty,
        pdescription: '',
        fornecedor: '',
        iva: 0,
        codebar: '',
      };
      store.products.push(posProduct);
    }

    const historyRow: TransferHistoryRecord = {
      id: store.nextIds.transfer++,
      product_id: String(armItem.pid).padStart(5, '0'),
      quantity: qty,
      date_transfer: getMaputoToday(),
    };
    store.transferHistory.push(historyRow);

    saveStore(store);
    res.json({
      armazemItem: armItem,
      product: posProduct,
      transfer: historyRow,
    });
  });

  router.get('/transfer-history', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : today;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;

    const grouped = new Map<
      string,
      { product_id: string; date_transfer: string; total_quantity: number }
    >();

    for (const t of store.transferHistory) {
      if (t.date_transfer >= date_1 && t.date_transfer <= date_2) {
        const key = `${t.product_id}::${t.date_transfer}`;
        const prev = grouped.get(key);
        if (prev) {
          prev.total_quantity += t.quantity;
        } else {
          grouped.set(key, {
            product_id: t.product_id,
            date_transfer: t.date_transfer,
            total_quantity: t.quantity,
          });
        }
      }
    }

    const productByPid = new Map(store.products.map((p) => [p.pid, p]));
    const armByPid = new Map(store.armazem.map((a) => [a.pid, a]));

    const rows: TransferHistoryRow[] = Array.from(grouped.values())
      .map((g) => {
        const pidNum = parseInt(g.product_id, 10);
        const prod = productByPid.get(pidNum);
        const arm = armByPid.get(pidNum);
        const stockFinal = arm ? arm.pstock : 0;
        const stockInicial = stockFinal + g.total_quantity;
        return {
          product_id: g.product_id,
          pname: prod?.pname || arm?.pname || `Produto #${g.product_id}`,
          date_transfer: g.date_transfer,
          total_quantity: g.total_quantity,
          stock_inicial: stockInicial,
          stock_final: stockFinal,
        };
      })
      .sort(
        (a, b) =>
          b.date_transfer.localeCompare(a.date_transfer) ||
          a.product_id.localeCompare(b.product_id)
      );

    res.json({ date_1, date_2, rows, empresa: store.empresa });
  });

  // ==========================================================================
  // 3. ENTRADAS & AJUSTES DE ENTRADA (actualiza_stock.php, ajust.php, entradas.php)
  // ==========================================================================
  router.get('/entradas', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : today;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;

    const items = store.entradas
      .filter((e) => e.data >= date_1 && e.data <= date_2)
      .sort((a, b) => b.id - a.id);

    res.json({
      date_1,
      date_2,
      items,
      armazemProducts: [...store.armazem].sort((a, b) => a.pname.localeCompare(b.pname)),
    });
  });

  router.post('/entradas', (req, res) => {
    const pid = Number(req.body?.pid);
    const quantidade = Math.floor(Number(req.body?.quantidade));
    const data = isValidIsoDate(req.body?.data) ? req.body.data : getMaputoToday();

    if (!Number.isFinite(pid) || pid <= 0) {
      res.status(400).json({ error: 'Selecione um produto do armazém válido.' });
      return;
    }
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      res.status(400).json({ error: 'A quantidade de entrada deve ser maior que zero.' });
      return;
    }

    const store = loadStore();
    const arm = store.armazem.find((a) => a.pid === pid);
    if (!arm) {
      res.status(404).json({ error: 'Produto não encontrado no armazém.' });
      return;
    }

    const entrada: EntradaStockRecord = {
      id: store.nextIds.entrada++,
      idproduto: arm.pid,
      quantidade,
      qtd_anterior: arm.pstock,
      produto: arm.pname,
      data,
      ajust: '0',
      data_ajust: '1970-01-01',
    };

    arm.pstock += quantidade;
    store.entradas.push(entrada);
    saveStore(store);

    res.status(201).json({ entrada, armazemItem: arm });
  });

  router.post('/entradas/:id/ajuste', (req, res) => {
    const id = Number(req.params.id);
    const ajustado = Math.floor(Number(req.body?.ajust));
    if (!Number.isFinite(ajustado)) {
      res.status(400).json({ error: 'Quantidade de ajuste inválida.' });
      return;
    }

    const store = loadStore();
    const entrada = store.entradas.find((e) => e.id === id);
    if (!entrada) {
      res.status(404).json({ error: 'Registo de entrada não encontrado.' });
      return;
    }

    const product = store.products.find((p) => p.pid === entrada.idproduto);
    if (!product) {
      res.status(400).json({
        error:
          'Este produto ainda não existe no catálogo do Caixa (tbl_product). Transfira-o do armazém primeiro.',
      });
      return;
    }

    const newStock = product.pstock + ajustado;
    if (newStock < 0) {
      res.status(400).json({
        error: `O ajuste resultaria em stock negativo (${newStock}). Stock atual no POS: ${product.pstock}.`,
      });
      return;
    }

    product.pstock = newStock;
    entrada.ajust = String(ajustado);
    entrada.data_ajust = getMaputoToday();

    saveStore(store);
    res.json({ entrada, product });
  });

  // ==========================================================================
  // 4. PRODUTOS POS, STOCK 0, LUCROS & QUEBRAS
  // ==========================================================================
  router.get('/products', (req, res) => {
    const store = loadStore();
    const filter = req.query.filter === 'zero' ? 'zero' : 'all';
    const items =
      filter === 'zero'
        ? store.products.filter((p) => p.pstock === 0)
        : store.products;

    res.json({
      items: [...items].sort((a, b) => b.pid - a.pid),
      categories: store.categories,
      fornecedores: store.fornecedores,
      ivaOptions: store.ivaOptions,
      empresa: store.empresa,
    });
  });

  router.post('/products', (req, res) => {
    const {
      pname,
      pcategory,
      purchaseprice,
      saleprice,
      pstock,
      pdescription,
      fornecedor,
      iva,
      codebar,
    } = req.body ?? {};

    if (typeof pname !== 'string' || !pname.trim()) {
      res.status(400).json({ error: 'O nome do produto é obrigatório.' });
      return;
    }
    if (typeof pcategory !== 'string' || !pcategory.trim()) {
      res.status(400).json({ error: 'A categoria é obrigatória.' });
      return;
    }
    const buy = Number(purchaseprice);
    const sell = Number(saleprice);
    const qty = Math.floor(Number(pstock ?? 0));
    const ivaVal = Number(iva ?? 0);

    if (!Number.isFinite(buy) || buy < 0 || !Number.isFinite(sell) || sell < 0) {
      res.status(400).json({ error: 'Preços de compra/venda inválidos.' });
      return;
    }

    const store = loadStore();
    const cleanName = pname.trim();
    if (store.products.some((p) => p.pname.toLowerCase() === cleanName.toLowerCase())) {
      res.status(409).json({ error: `O produto "${cleanName}" já está registado no POS.` });
      return;
    }

    const created: ProductRecord = {
      pid: store.nextIds.product++,
      pname: cleanName,
      pcategory: pcategory.trim(),
      purchaseprice: round2(buy),
      saleprice: round2(sell),
      pstock: Number.isFinite(qty) && qty >= 0 ? qty : 0,
      pdescription: typeof pdescription === 'string' ? pdescription.trim() : '',
      fornecedor: typeof fornecedor === 'string' ? fornecedor.trim() : '',
      iva: Number.isFinite(ivaVal) && ivaVal >= 0 ? ivaVal : 0,
      codebar: typeof codebar === 'string' ? codebar.trim() : '',
    };
    if (created.pid >= store.nextIds.armazem) {
      store.nextIds.armazem = created.pid + 1;
    }

    store.products.push(created);
    saveStore(store);
    res.status(201).json({ product: created });
  });

  router.patch('/products/:pid', (req, res) => {
    const pid = Number(req.params.pid);
    const store = loadStore();
    const prod = store.products.find((p) => p.pid === pid);
    if (!prod) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }

    const {
      pname,
      pcategory,
      purchaseprice,
      saleprice,
      pstock,
      pdescription,
      fornecedor,
      iva,
      codebar,
    } = req.body ?? {};

    if (typeof pname === 'string' && pname.trim()) {
      const cleanName = pname.trim();
      if (
        store.products.some(
          (p) => p.pid !== pid && p.pname.toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        res.status(409).json({ error: `Já existe outro produto com o nome "${cleanName}".` });
        return;
      }
      prod.pname = cleanName;
    }
    if (typeof pcategory === 'string' && pcategory.trim()) prod.pcategory = pcategory.trim();
    if (purchaseprice !== undefined) prod.purchaseprice = round2(Math.max(0, Number(purchaseprice) || 0));
    if (saleprice !== undefined) prod.saleprice = round2(Math.max(0, Number(saleprice) || 0));
    if (pstock !== undefined) prod.pstock = Math.max(0, Math.floor(Number(pstock) || 0));
    if (typeof pdescription === 'string') prod.pdescription = pdescription.trim();
    if (typeof fornecedor === 'string') prod.fornecedor = fornecedor.trim();
    if (iva !== undefined) prod.iva = Math.max(0, Number(iva) || 0);
    if (typeof codebar === 'string') prod.codebar = codebar.trim();

    saveStore(store);
    res.json({ product: prod });
  });

  router.delete('/products/:pid', (req, res) => {
    const pid = Number(req.params.pid);
    const store = loadStore();
    const idx = store.products.findIndex((p) => p.pid === pid);
    if (idx === -1) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    store.products.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: pid });
  });

  router.get('/lucros', (req, res) => {
    const store = loadStore();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : null;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : null;

    const soldStats = new Map<number, { qty: number; receita: number }>();
    for (const d of store.invoiceDetails) {
      if (date_1 && date_2 && (d.order_date < date_1 || d.order_date > date_2)) {
        continue;
      }
      const prev = soldStats.get(d.product_id) ?? { qty: 0, receita: 0 };
      prev.qty += d.qty;
      prev.receita = round2(prev.receita + d.qty * d.price);
      soldStats.set(d.product_id, prev);
    }

    let totalCompraStock = 0;
    let totalVendaStock = 0;
    let totalLucroStock = 0;
    let totalReceitaPeriodo = 0;
    let totalLucroRealizado = 0;

    const rows = store.products.map((p) => {
      const lucroUnitario = round2(p.saleprice - p.purchaseprice);
      const margemPct =
        p.saleprice > 0 ? round2((lucroUnitario / p.saleprice) * 100) : 0;
      const lucroEmStock = round2(lucroUnitario * p.pstock);
      const compraEmStock = round2(p.purchaseprice * p.pstock);
      const vendaEmStock = round2(p.saleprice * p.pstock);

      totalCompraStock += compraEmStock;
      totalVendaStock += vendaEmStock;
      totalLucroStock += lucroEmStock;

      const sold = soldStats.get(p.pid) ?? { qty: 0, receita: 0 };
      const lucroRealizado = round2(sold.receita - p.purchaseprice * sold.qty);
      totalReceitaPeriodo += sold.receita;
      totalLucroRealizado += lucroRealizado;

      return {
        pid: p.pid,
        pname: p.pname,
        pcategory: p.pcategory,
        purchaseprice: p.purchaseprice,
        saleprice: p.saleprice,
        pstock: p.pstock,
        lucroUnitario,
        margemPct,
        lucroEmStock,
        qtdVendida: sold.qty,
        receitaVendida: sold.receita,
        lucroRealizado,
      };
    });

    res.json({
      date_1,
      date_2,
      summary: {
        totalCompraStock: round2(totalCompraStock),
        totalVendaStock: round2(totalVendaStock),
        totalLucroStock: round2(totalLucroStock),
        totalReceitaPeriodo: round2(totalReceitaPeriodo),
        totalLucroRealizado: round2(totalLucroRealizado),
      },
      rows: rows.sort((a, b) => b.lucroRealizado - a.lucroRealizado || b.lucroEmStock - a.lucroEmStock),
    });
  });

  router.get('/quebras', (_req, res) => {
    const store = loadStore();
    const productMap = new Map(store.products.map((p) => [p.pid, p]));
    const userMap = new Map(store.users.map((u) => [u.userid, u.username]));

    const breakages = [...store.breakages]
      .sort((a, b) => b.id - a.id)
      .map((q) => {
        const prod = productMap.get(q.id_produto);
        return {
          ...q,
          product_name: prod?.pname ?? `Produto #${q.id_produto}`,
          product_category: prod?.pcategory ?? '—',
          user_name: userMap.get(q.id_user) ?? `User #${q.id_user}`,
          remaining: Math.max(0, q.stock_anterior - q.stock_quebra),
        };
      });

    res.json({
      today: getMaputoToday(),
      products: [...store.products].sort((a, b) => a.pname.localeCompare(b.pname)),
      breakages,
    });
  });

  router.post('/quebras', (req: AuthenticatedRequest, res) => {
    const id_produto = Number(req.body?.id_produto);
    const stock_quebra = Math.floor(Number(req.body?.stock_quebra));
    if (!Number.isFinite(id_produto) || id_produto <= 0) {
      res.status(400).json({ error: 'Selecione um produto válido.' });
      return;
    }
    if (!Number.isFinite(stock_quebra) || stock_quebra <= 0) {
      res.status(400).json({ error: 'A quantidade de quebra deve ser maior que zero.' });
      return;
    }

    const store = loadStore();
    const product = store.products.find((p) => p.pid === id_produto);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado no catálogo POS.' });
      return;
    }
    if (stock_quebra > product.pstock) {
      res.status(400).json({
        error: `Quantidade superior ao stock disponível (${product.pstock}).`,
      });
      return;
    }

    const rec: QuebraStockRecord = {
      id: store.nextIds.breakage++,
      id_produto: product.pid,
      stock_anterior: product.pstock,
      stock_quebra,
      id_user: req.authUser!.userid,
      data: getMaputoToday(),
    };
    product.pstock -= stock_quebra;
    store.breakages.push(rec);
    saveStore(store);

    res.status(201).json({ breakage: rec, product });
  });

  // ==========================================================================
  // 5. REGISTOS AUXILIARES (Categorias, Fornecedores, Mesas, Despesas)
  // ==========================================================================
  router.get('/categories', (_req, res) => {
    const store = loadStore();
    res.json({ items: [...store.categories].sort((a, b) => b.catid - a.catid) });
  });

  router.post('/categories', (req, res) => {
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    if (!category) {
      res.status(400).json({ error: 'O nome da categoria é obrigatório.' });
      return;
    }
    const store = loadStore();
    if (store.categories.some((c) => c.category.toLowerCase() === category.toLowerCase())) {
      res.status(409).json({ error: 'Esta categoria já existe.' });
      return;
    }
    const created = { catid: store.nextIds.category++, category };
    store.categories.push(created);
    saveStore(store);
    res.status(201).json({ item: created });
  });

  router.patch('/categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    if (!category) {
      res.status(400).json({ error: 'O nome da categoria é obrigatório.' });
      return;
    }
    const store = loadStore();
    const item = store.categories.find((c) => c.catid === id);
    if (!item) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    const oldName = item.category;
    item.category = category;
    // Sync category name references if renamed
    for (const p of store.products) {
      if (p.pcategory === oldName) p.pcategory = category;
    }
    for (const a of store.armazem) {
      if (a.pcategory === oldName) a.pcategory = category;
    }
    saveStore(store);
    res.json({ item });
  });

  router.delete('/categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const idx = store.categories.findIndex((c) => c.catid === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    store.categories.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: id });
  });

  router.get('/fornecedores', (_req, res) => {
    const store = loadStore();
    res.json({ items: [...store.fornecedores].sort((a, b) => b.id - a.id) });
  });

  router.post('/fornecedores', (req, res) => {
    const marca = typeof req.body?.marca === 'string' ? req.body.marca.trim() : '';
    const produto = typeof req.body?.produto === 'string' ? req.body.produto.trim() : '';
    if (!marca || !produto) {
      res.status(400).json({ error: 'Marca/Fornecedor e tipo de produto são obrigatórios.' });
      return;
    }
    const store = loadStore();
    if (store.fornecedores.some((f) => f.marca.toLowerCase() === marca.toLowerCase())) {
      res.status(409).json({ error: 'Este fornecedor já está registado.' });
      return;
    }
    const created: FornecedorRecord = {
      id: store.nextIds.fornecedor++,
      marca,
      produto,
    };
    store.fornecedores.push(created);
    saveStore(store);
    res.status(201).json({ item: created });
  });

  router.patch('/fornecedores/:id', (req, res) => {
    const id = Number(req.params.id);
    const marca = typeof req.body?.marca === 'string' ? req.body.marca.trim() : '';
    const produto = typeof req.body?.produto === 'string' ? req.body.produto.trim() : '';
    const store = loadStore();
    const item = store.fornecedores.find((f) => f.id === id);
    if (!item) {
      res.status(404).json({ error: 'Fornecedor não encontrado.' });
      return;
    }
    if (marca) item.marca = marca;
    if (produto) item.produto = produto;
    saveStore(store);
    res.json({ item });
  });

  router.delete('/fornecedores/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const idx = store.fornecedores.findIndex((f) => f.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Fornecedor não encontrado.' });
      return;
    }
    store.fornecedores.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: id });
  });

  router.get('/mesas', (_req, res) => {
    const store = loadStore();
    res.json({ items: [...store.mesas].sort((a, b) => a.cod_mesa.localeCompare(b.cod_mesa)) });
  });

  router.post('/mesas', (req, res) => {
    const codRaw = typeof req.body?.cod_mesa === 'string' ? req.body.cod_mesa.trim() : '';
    const descricao = typeof req.body?.descricao === 'string' ? req.body.descricao.trim() : '';
    if (!codRaw) {
      res.status(400).json({ error: 'O código da mesa é obrigatório.' });
      return;
    }
    const store = loadStore();
    if (store.mesas.some((m) => m.cod_mesa.toLowerCase() === codRaw.toLowerCase())) {
      res.status(409).json({ error: `A mesa "${codRaw}" já existe.` });
      return;
    }
    const created: MesaRecord = {
      id: store.nextIds.mesa++,
      cod_mesa: codRaw,
      descricao: descricao || `Mesa ${codRaw}`,
      status: 0,
    };
    store.mesas.push(created);
    saveStore(store);
    res.status(201).json({ item: created });
  });

  router.patch('/mesas/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const item = store.mesas.find((m) => m.id === id);
    if (!item) {
      res.status(404).json({ error: 'Mesa não encontrada.' });
      return;
    }
    if (typeof req.body?.cod_mesa === 'string' && req.body.cod_mesa.trim()) {
      item.cod_mesa = req.body.cod_mesa.trim();
    }
    if (typeof req.body?.descricao === 'string') {
      item.descricao = req.body.descricao.trim();
    }
    saveStore(store);
    res.json({ item });
  });

  router.delete('/mesas/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const idx = store.mesas.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Mesa não encontrada.' });
      return;
    }
    if (store.mesas[idx].status === 1) {
      res.status(400).json({ error: 'Não é possível eliminar uma mesa com pedido ativo.' });
      return;
    }
    store.mesas.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: id });
  });

  router.get('/expense-categories', (_req, res) => {
    const store = loadStore();
    res.json({ items: [...store.expenseCategories].sort((a, b) => a.name.localeCompare(b.name)) });
  });

  router.post('/expense-categories', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'O nome da categoria de despesa é obrigatório.' });
      return;
    }
    const store = loadStore();
    if (store.expenseCategories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: 'Categoria de despesa já existente.' });
      return;
    }
    const created: ExpenseCategoryRecord = {
      id: store.nextIds.expenseCategory++,
      name,
      description,
    };
    store.expenseCategories.push(created);
    saveStore(store);
    res.status(201).json({ item: created });
  });

  router.patch('/expense-categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const item = store.expenseCategories.find((c) => c.id === id);
    if (!item) {
      res.status(404).json({ error: 'Categoria de despesa não encontrada.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      item.name = req.body.name.trim();
    }
    if (typeof req.body?.description === 'string') {
      item.description = req.body.description.trim();
    }
    saveStore(store);
    res.json({ item });
  });

  router.delete('/expense-categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    if (store.expenses.some((e) => e.category_id === id)) {
      res.status(400).json({
        error: 'Existem despesas associadas a esta categoria. Elimine ou mova-as primeiro.',
      });
      return;
    }
    const idx = store.expenseCategories.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }
    store.expenseCategories.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: id });
  });

  router.get('/expenses', (_req, res) => {
    const store = loadStore();
    const catMap = new Map(store.expenseCategories.map((c) => [c.id, c.name]));
    const items = [...store.expenses]
      .sort((a, b) => b.due_date.localeCompare(a.due_date) || b.id - a.id)
      .map((e) => ({
        ...e,
        category_name: catMap.get(e.category_id) ?? 'Geral',
      }));
    res.json({
      items,
      categories: store.expenseCategories,
    });
  });

  router.post('/expenses', (req, res) => {
    const category_id = Number(req.body?.category_id);
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const amount = Number(req.body?.amount);
    const due_date = isValidIsoDate(req.body?.due_date)
      ? req.body.due_date
      : getMaputoToday();

    if (!Number.isFinite(category_id) || !description || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Categoria, descrição e valor positivo são obrigatórios.' });
      return;
    }
    const store = loadStore();
    if (!store.expenseCategories.some((c) => c.id === category_id)) {
      res.status(400).json({ error: 'Categoria de despesa inválida.' });
      return;
    }
    const created: ExpenseRecord = {
      id: store.nextIds.expense++,
      category_id,
      description,
      amount: round2(amount),
      due_date,
      paid: req.body?.paid ? 1 : 0,
      payment_date: req.body?.paid ? getMaputoToday() : null,
    };
    store.expenses.push(created);
    saveStore(store);
    res.status(201).json({ item: created });
  });

  router.post('/expenses/:id/toggle-paid', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const item = store.expenses.find((e) => e.id === id);
    if (!item) {
      res.status(404).json({ error: 'Despesa não encontrada.' });
      return;
    }
    if (item.paid === 1) {
      item.paid = 0;
      item.payment_date = null;
    } else {
      item.paid = 1;
      item.payment_date = getMaputoToday();
    }
    saveStore(store);
    res.json({ item });
  });

  router.delete('/expenses/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const idx = store.expenses.findIndex((e) => e.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Despesa não encontrada.' });
      return;
    }
    store.expenses.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: id });
  });

  // ==========================================================================
  // 6. RELATÓRIOS GERENCIAIS (diariobar, tablereport, vendas, DRE, fechos, devedores)
  // ==========================================================================
  router.get('/reports/diariobar', (req, res) => {
    const store = loadStore();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : getMaputoToday();

    const dayInvoices = store.invoices
      .filter((inv) => inv.order_date === date_1)
      .sort((a, b) => b.invoice_id - a.invoice_id);

    const invoices = dayInvoices.map((inv) => ({
      ...inv,
      client_name: getClientNameForInvoice(store, inv.invoice_id, inv.mesa),
    }));

    const total = round2(invoices.reduce((acc, inv) => acc + inv.total, 0));
    const subtotal = round2(invoices.reduce((acc, inv) => acc + inv.subtotal, 0));
    const paymentTotals = computePaymentTotalsForInvoices(store, dayInvoices);

    const payload: DiariobarReportResponse = {
      date_1,
      total,
      subtotal,
      cash_total: paymentTotals.cash_total,
      mpesa_total: paymentTotals.mpesa_total,
      emola_total: paymentTotals.emola_total,
      pos_total: paymentTotals.pos_total,
      invoices,
    };
    res.json(payload);
  });

  router.get('/reports/periodico', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : today;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;

    const isGestorFiltered = req.authUser!.role === 'gestor';
    const invoicesInRange = store.invoices.filter(
      (inv) => inv.order_date >= date_1 && inv.order_date <= date_2
    );

    let total_real = 0;
    let soma_amostra = 0;
    let proporcao = 1;
    let selectedInvoices = invoicesInRange;

    if (isGestorFiltered) {
      const sample = selectGestorHalfSample(store, date_1, date_2);
      total_real = sample.total_real;
      soma_amostra = sample.soma_amostra;
      const idSet = new Set(sample.selectedInvoiceIds);
      selectedInvoices = invoicesInRange.filter((inv) => idSet.has(inv.invoice_id));
      proporcao = total_real > 0 ? soma_amostra / total_real : 1;
    } else {
      total_real = round2(invoicesInRange.reduce((acc, inv) => acc + inv.total, 0));
      soma_amostra = total_real;
    }

    const subtotal = round2(selectedInvoices.reduce((acc, inv) => acc + inv.subtotal, 0));
    const total = round2(selectedInvoices.reduce((acc, inv) => acc + inv.total, 0));
    const paymentTotals = computePaymentTotalsForInvoices(store, selectedInvoices);

    const payload: PeriodicReportResponse = {
      date_1,
      date_2,
      isGestorFiltered,
      total_real,
      soma_amostra,
      proporcao,
      total_orders: selectedInvoices.length,
      subtotal,
      total,
      cash_total: paymentTotals.cash_total,
      mpesa_total: paymentTotals.mpesa_total,
      emola_total: paymentTotals.emola_total,
      pos_total: paymentTotals.pos_total,
      invoices: [...selectedInvoices]
        .sort((a, b) => b.invoice_id - a.invoice_id)
        .map((inv) => ({
          ...inv,
          client_name: getClientNameForInvoice(store, inv.invoice_id, inv.mesa),
        })),
    };
    res.json(payload);
  });

  router.get('/reports/diario-vendas', (req, res) => {
    const store = loadStore();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : getMaputoToday();
    const productMap = new Map(store.products.map((p) => [p.pid, p]));

    const grouped = new Map<number, DiarioVendasRow>();
    for (const d of store.invoiceDetails) {
      if (d.order_date !== date_1) continue;
      const prod = productMap.get(d.product_id);
      const prev = grouped.get(d.product_id);
      if (prev) {
        prev.q += d.qty;
        prev.total = round2(prev.total + d.qty * d.price);
      } else {
        grouped.set(d.product_id, {
          product_id: d.product_id,
          product_name: prod?.pname || d.product_name,
          pcategory: prod?.pcategory || '—',
          price: d.price,
          q: d.qty,
          total: round2(d.qty * d.price),
          stock_atual: prod?.pstock ?? 0,
        });
      }
    }

    const items = Array.from(grouped.values()).sort((a, b) => b.total - a.total);
    const total_sum = round2(items.reduce((acc, r) => acc + r.total, 0));
    res.json({ date_1, items, total_sum });
  });

  router.get('/reports/periodico-vendas', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : today;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;

    const isGestorFiltered = req.authUser!.role === 'gestor';
    const productMap = new Map(store.products.map((p) => [p.pid, p]));

    let total_real = 0;
    let soma_amostra = 0;
    let selectedSet: Set<number> | null = null;

    if (isGestorFiltered) {
      const sample = selectGestorHalfSample(store, date_1, date_2);
      total_real = sample.total_real;
      soma_amostra = sample.soma_amostra;
      selectedSet = new Set(sample.selectedInvoiceIds);
    }

    const grouped = new Map<string, PeriodicoVendasRow>();
    for (const d of store.invoiceDetails) {
      if (d.order_date < date_1 || d.order_date > date_2) continue;
      if (selectedSet && !selectedSet.has(d.invoice_id)) continue;
      const prod = productMap.get(d.product_id);
      if (!prod) continue;
      const key = `${d.product_id}::${prod.saleprice}`;
      const prev = grouped.get(key);
      if (prev) {
        prev.q += d.qty;
        prev.total = round2(prev.q * prod.saleprice);
      } else {
        grouped.set(key, {
          product_id: d.product_id,
          product_name: prod.pname,
          q: d.qty,
          price: prod.saleprice,
          total: round2(d.qty * prod.saleprice),
          pcategory: prod.pcategory,
          pstock: prod.pstock,
        });
      }
    }

    const items = Array.from(grouped.values()).sort((a, b) => b.total - a.total);
    const total_sum = round2(items.reduce((acc, r) => acc + r.total, 0));
    if (!isGestorFiltered) {
      total_real = total_sum;
      soma_amostra = total_sum;
    }

    const payload: PeriodicoVendasResponse = {
      date_1,
      date_2,
      isGestorFiltered,
      total_real,
      soma_amostra,
      items,
      total_sum,
    };
    res.json(payload);
  });

  router.get('/reports/despesas', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : today;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;
    const catFilter = req.query.category_id ? Number(req.query.category_id) : null;
    const statusFilter =
      req.query.status === 'paid' || req.query.status === 'pending'
        ? req.query.status
        : 'all';

    const catMap = new Map(store.expenseCategories.map((c) => [c.id, c.name]));

    const items = store.expenses
      .filter((e) => {
        if (e.due_date < date_1 || e.due_date > date_2) return false;
        if (catFilter && e.category_id !== catFilter) return false;
        if (statusFilter === 'paid' && e.paid !== 1) return false;
        if (statusFilter === 'pending' && e.paid !== 0) return false;
        return true;
      })
      .sort((a, b) => b.due_date.localeCompare(a.due_date))
      .map((e) => ({
        ...e,
        category_name: catMap.get(e.category_id) ?? 'Geral',
      }));

    const total_geral = round2(items.reduce((acc, e) => acc + e.amount, 0));
    const total_pago = round2(
      items.filter((e) => e.paid === 1).reduce((acc, e) => acc + e.amount, 0)
    );
    const total_pendente = round2(total_geral - total_pago);

    res.json({
      date_1,
      date_2,
      total_geral,
      total_pago,
      total_pendente,
      items,
      categories: store.expenseCategories,
    });
  });

  router.get('/reports/financeiro', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const firstOfMonth = `${today.slice(0, 7)}-01`;
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : firstOfMonth;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;

    const total_receitas = round2(
      store.invoices
        .filter((inv) => inv.order_date >= date_1 && inv.order_date <= date_2)
        .reduce((acc, inv) => acc + inv.subtotal, 0)
    );

    const productMap = new Map(store.products.map((p) => [p.pid, p]));
    const cmv = round2(
      store.invoiceDetails
        .filter((d) => d.order_date >= date_1 && d.order_date <= date_2)
        .reduce((acc, d) => {
          const p = productMap.get(d.product_id);
          return acc + (p ? p.purchaseprice * d.qty : 0);
        }, 0)
    );

    const lucro_bruto = round2(total_receitas - cmv);
    const catMap = new Map(store.expenseCategories.map((c) => [c.id, c.name]));

    const despesas_detalhes = store.expenses
      .filter(
        (e) =>
          e.paid === 1 &&
          e.payment_date !== null &&
          e.payment_date >= date_1 &&
          e.payment_date <= date_2
      )
      .sort((a, b) => (b.payment_date ?? '').localeCompare(a.payment_date ?? ''))
      .map((e) => ({
        ...e,
        category_name: catMap.get(e.category_id) ?? 'Geral',
      }));

    const total_despesas = round2(
      despesas_detalhes.reduce((acc, e) => acc + e.amount, 0)
    );
    const margem_liquida = round2(lucro_bruto - total_despesas);

    const payload: FinanceiroDreResponse = {
      date_1,
      date_2,
      total_receitas,
      cmv,
      lucro_bruto,
      total_despesas,
      margem_liquida,
      despesas_detalhes,
    };
    res.json(payload);
  });

  router.get('/reports/fechos', (req, res) => {
    const store = loadStore();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : null;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : null;
    const userMap = new Map(store.users.map((u) => [u.userid, u.username]));

    const closedCaixas = store.caixas
      .filter((c) => {
        if (c.estado !== 2) return false;
        if (date_1 && date_2) {
          if (c.data_final < date_1 || c.data_final > date_2) return false;
        } else if (date_1) {
          if (c.data_final !== date_1 && c.data !== date_1) return false;
        } else if (date_2) {
          if (c.data_final > date_2) return false;
        }
        return true;
      })
      .sort((a, b) => b.id - a.id)
      .slice(0, 100);

    const rows: FechoCaixaReportRow[] = closedCaixas.map((c) => {
      const grouped = new Map<
        string,
        { product_name: string; total_qty: number; unit_price: number; total_sales: number }
      >();
      for (const d of store.invoiceDetails) {
        if (d.order_date === c.data_final) {
          const prev = grouped.get(d.product_name);
          if (prev) {
            prev.total_qty += d.qty;
            prev.total_sales = round2(prev.total_sales + d.total);
            prev.unit_price = d.price;
          } else {
            grouped.set(d.product_name, {
              product_name: d.product_name,
              total_qty: d.qty,
              unit_price: d.price,
              total_sales: round2(d.total),
            });
          }
        }
      }
      const products = Array.from(grouped.values()).sort(
        (a, b) => b.total_sales - a.total_sales
      );
      const total_produtos_valor = round2(
        products.reduce((acc, p) => acc + p.total_sales, 0)
      );

      return {
        id: c.id,
        id_user: c.id_user,
        closed_by: c.closed_by,
        username: userMap.get(c.id_user) ?? `User #${c.id_user}`,
        closed_by_name: userMap.get(c.closed_by) ?? `User #${c.closed_by}`,
        data: c.data,
        hora: c.hora,
        data_final: c.data_final,
        hora_final: c.hora_final,
        valor_inicial: c.valor_inicial,
        valor_final: c.valor_final,
        products,
        total_produtos_valor,
      };
    });

    res.json({ date_1, date_2, rows });
  });

  router.get('/reports/acesso-user', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : today;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : today;

    const caixaUsers = store.users
      .filter((u) => u.role === 'Caixa' || u.role === 'Balconista')
      .map((u) => ({ userid: u.userid, username: u.username, useremail: u.useremail }));

    const requestedUserId = req.query.user_id ? Number(req.query.user_id) : null;
    const selectedUser =
      caixaUsers.find((u) => u.userid === requestedUserId) ?? caixaUsers[0] ?? null;

    if (!selectedUser) {
      const emptyPayload: AcessoUserReportResponse = {
        userId: null,
        username: 'Nenhum operador',
        date_1,
        date_2,
        caixa: null,
        invoices: [],
        total_vendas: 0,
        caixa_users: caixaUsers,
      };
      res.json(emptyPayload);
      return;
    }

    const caixaMatch =
      [...store.caixas]
        .reverse()
        .find(
          (c) =>
            c.estado === 2 &&
            c.id_user === selectedUser.userid &&
            c.closed_by === selectedUser.userid &&
            c.data >= date_1 &&
            c.data_final <= date_2
        ) ?? null;

    const invoices = store.invoices
      .filter(
        (inv) =>
          inv.user === selectedUser.userid &&
          inv.order_date >= date_1 &&
          inv.order_date <= date_2
      )
      .sort((a, b) => b.invoice_id - a.invoice_id)
      .map((inv) => ({
        ...inv,
        client_name: getClientNameForInvoice(store, inv.invoice_id, inv.mesa),
      }));

    const total_vendas = round2(invoices.reduce((acc, inv) => acc + inv.total, 0));

    const payload: AcessoUserReportResponse = {
      userId: selectedUser.userid,
      username: selectedUser.username,
      date_1,
      date_2,
      caixa: caixaMatch,
      invoices,
      total_vendas,
      caixa_users: caixaUsers,
    };
    res.json(payload);
  });

  // ==========================================================================
  // 6B. FOLHAS DE IMPRESSÃO / PDF (abertura_fecho, fecho_dia, diario_bar, etc.)
  // ==========================================================================
  router.get('/reports/fecho-sheet/:id', (req: AuthenticatedRequest, res) => {
    const refId = Math.max(0, Number(req.params.id) || 0);
    const store = loadStore();
    const sheet = buildAberturaFechoSheet(store, refId, req.authUser!.userid);
    if (!sheet) {
      res.status(404).json({ error: 'Registo de caixa não encontrado.' });
      return;
    }
    res.json(sheet);
  });

  router.get('/reports/fecho-dia', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const dia = isValidIsoDate(req.query.dia) ? req.query.dia : today;
    const dia2 = isValidIsoDate(req.query.dia2) ? req.query.dia2 : dia;
    const reqUser = Number(req.query.user);
    const userFilter = Number.isFinite(reqUser) && reqUser > 0 ? reqUser : null;
    res.json(buildFechoDiaReport(store, dia, dia2, userFilter));
  });

  router.get('/reports/diario-stock', (req, res) => {
    const store = loadStore();
    const dia = isValidIsoDate(req.query.dia) ? req.query.dia : getMaputoToday();
    res.json(buildDiarioStockReport(store, dia));
  });

  router.get('/reports/diario-margens', (req, res) => {
    const store = loadStore();
    const dia = isValidIsoDate(req.query.dia) ? req.query.dia : getMaputoToday();
    res.json(buildDiarioMargensReport(store, dia));
  });

  router.get('/reports/periodico-stock', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const dia = isValidIsoDate(req.query.dia) ? req.query.dia : today;
    const dia2 = isValidIsoDate(req.query.dia2) ? req.query.dia2 : today;
    const isGestor = req.authUser!.role === 'gestor';
    res.json(buildPeriodicoStockReport(store, dia, dia2, isGestor));
  });

  router.get('/reports/periodico-vendas-detalhado', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const dia = isValidIsoDate(req.query.dia) ? req.query.dia : today;
    const dia2 = isValidIsoDate(req.query.dia2) ? req.query.dia2 : today;
    const isGestor = req.authUser!.role === 'gestor';
    res.json(buildPeriodicoVendasDetalhadoReport(store, dia, dia2, isGestor));
  });

  router.get('/reports/fecho-usuario', (req, res) => {
    const store = loadStore();
    const today = getMaputoToday();
    const dia = isValidIsoDate(req.query.dia) ? req.query.dia : today;
    const dia2 = isValidIsoDate(req.query.dia2) ? req.query.dia2 : today;
    const userId = Number(req.query.user) || 0;
    if (userId <= 0) {
      res.status(400).json({ error: 'Selecione um operador válido.' });
      return;
    }
    res.json(buildFechoUsuarioReport(store, dia, dia2, userId));
  });

  // Devedores no painel do Gestor + Liquidação (control_devida.php)
  router.get('/devedores', (req, res) => {
    const store = loadStore();
    const date_1 = isValidIsoDate(req.query.date_1) ? req.query.date_1 : null;
    const date_2 = isValidIsoDate(req.query.date_2) ? req.query.date_2 : null;
    const selectedDate = date_1;
    const estadoParam = req.query.estado === '1' ? 1 : req.query.estado === 'all' ? 'all' : 0;

    const invoiceMap = new Map(store.invoices.map((i) => [i.invoice_id, i]));
    const userMap = new Map(store.users.map((u) => [u.userid, u.username]));

    const items: DevedorRow[] = [...store.debts]
      .filter((d) => {
        if (estadoParam !== 'all' && d.estado !== estadoParam) return false;
        if (date_1 && date_2) {
          if (d.data < date_1 || d.data > date_2) return false;
        } else if (date_1) {
          if (d.data !== date_1) return false;
        } else if (date_2) {
          if (d.data > date_2) return false;
        }
        return true;
      })
      .sort((a, b) => b.id - a.id)
      .map((d) => {
        const inv = invoiceMap.get(d.id_invoice);
        return {
          id: d.id,
          id_invoice: d.id_invoice,
          operatorName: inv?.customer_name || userMap.get(d.user) || `Operador #${d.user}`,
          mesa: inv?.mesa || '55',
          clientName: getClientNameForInvoice(store, d.id_invoice, inv?.mesa || '55'),
          celular: d.celular,
          data: d.data,
          valor: d.valor,
          estado: d.estado,
        };
      });

    const totalOpenDebt = round2(
      items.filter((d) => d.estado === 0).reduce((acc, d) => acc + d.valor, 0)
    );

    const payload: DevedoresResponse = {
      selectedDate,
      totalOpenDebt,
      canLiquidate: true,
      items,
      empresa: store.empresa,
    };
    res.json(payload);
  });

  router.get('/devedores/:invoiceId/receipt', (req: AuthenticatedRequest, res) => {
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const debt =
      [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0] ?? null;
    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!debt || !invoice) {
      res.status(404).json({ error: 'Registo de dívida não encontrado para impressão.' });
      return;
    }

    const details = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);
    const ivaTotal = round2(details.reduce((acc, d) => acc + d.t_iva, 0));
    const payments = store.payments.filter((p) => p.id_invoice === invoiceId);

    const receipt: ReceiptPayload = {
      kind: 'divida',
      empresa: store.empresa,
      operatorName: invoice.customer_name || req.authUser!.username,
      issuedAt: getMaputoDateTime(),
      invoice,
      clientName: getClientNameForInvoice(store, invoice.invoice_id, invoice.mesa),
      details,
      ivaTotal,
      payment: summarizePaymentsForInvoice(payments),
      debt,
    };
    res.json({ receipt });
  });

  router.get('/devedores/:invoiceId', (req, res) => {
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const debt =
      [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0] ?? null;
    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!debt || !invoice) {
      res.status(404).json({ error: 'Registo de dívida não encontrado.' });
      return;
    }
    res.json({
      debt,
      invoice,
      clientName: getClientNameForInvoice(store, invoice.invoice_id, invoice.mesa),
      details: store.invoiceDetails.filter((d) => d.invoice_id === invoiceId),
      payments: store.payments.filter((p) => p.id_invoice === invoiceId),
    });
  });

  router.post('/devedores/:invoiceId/liquidate', (req: AuthenticatedRequest, res) => {
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const debt = store.debts.find((d) => d.id_invoice === invoiceId);
    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!debt || !invoice) {
      res.status(404).json({ error: 'Registo de dívida não encontrado.' });
      return;
    }
    if (debt.estado === 1) {
      res.status(409).json({ error: 'Esta dívida já foi liquidada anteriormente.' });
      return;
    }

    const valor_recebido = Math.max(0, Number(req.body?.valor_recebido) || 0);
    const mpesa = Math.max(0, Number(req.body?.mpesa) || 0);
    const emola = Math.max(0, Number(req.body?.emola) || 0);
    const pos = Math.max(0, Number(req.body?.pos) || 0);

    const totalPago = round2(valor_recebido + mpesa + emola + pos);
    if (totalPago + 0.001 < debt.valor) {
      res.status(400).json({
        error: `O valor pago (${totalPago.toFixed(2)} MT) é inferior à dívida (${debt.valor.toFixed(2)} MT).`,
      });
      return;
    }

    const troco = round2(Math.max(0, totalPago - debt.valor));
    const cash = round2(Math.max(0, valor_recebido - troco));
    const payment: ControlPaymentRecord = {
      id: store.nextIds.payment++,
      id_invoice: invoiceId,
      mpesa: round2(mpesa),
      emola: round2(emola),
      cash,
      pos: round2(pos),
      valor_recebido: round2(valor_recebido),
      troco,
      data: getMaputoToday(),
      user: req.authUser!.userid,
    };

    store.payments.push(payment);
    debt.estado = 1;
    saveStore(store);

    res.json({ debt, payment });
  });

  // ==========================================================================
  // 7. INVENTÁRIO FÍSICO (inventario.php, inventario_ver.php, inventario_relatorio.php)
  // ==========================================================================
  router.get('/inventarios', (req, res) => {
    const store = loadStore();
    const tipoParam = req.query.tipo;
    const tipo: InventarioTipo =
      tipoParam === 'cozinha' || tipoParam === 'bens' ? tipoParam : 'produtos';

    const openInv =
      store.inventarios.find((inv) => inv.tipo === tipo && inv.status === 'aberto') ?? null;

    if (openInv) {
      recalcInventarioTotals(store, openInv);
    }

    const items = openInv
      ? store.inventarioItems
          .filter((it) => it.inventario_id === openInv.id)
          .sort((a, b) => a.pcategory.localeCompare(b.pcategory) || a.pname.localeCompare(b.pname))
      : [];

    const history = store.inventarios
      .filter((inv) => inv.status === 'fechado')
      .sort((a, b) => b.id - a.id);

    const userMap = new Map(store.users.map((u) => [u.userid, u.username]));

    res.json({
      tipo,
      openInventario: openInv,
      items,
      history: history.map((h) => ({
        ...h,
        userName: userMap.get(h.user_id) ?? `User #${h.user_id}`,
      })),
    });
  });

  router.post('/inventarios/iniciar', (req: AuthenticatedRequest, res) => {
    const tipoParam = req.body?.tipo;
    const tipo: InventarioTipo =
      tipoParam === 'cozinha' || tipoParam === 'bens' ? tipoParam : 'produtos';

    const store = loadStore();
    if (store.inventarios.some((inv) => inv.tipo === tipo && inv.status === 'aberto')) {
      res.status(409).json({ error: `Já existe um inventário aberto na aba "${tipo}".` });
      return;
    }

    const numero =
      store.inventarios
        .filter((inv) => inv.tipo === tipo)
        .reduce((acc, inv) => Math.max(acc, inv.numero), 0) + 1;

    const lastClosedSame = store.inventarios
      .filter((inv) => inv.tipo === tipo && inv.status === 'fechado' && inv.data_fim)
      .sort((a, b) => b.id - a.id)[0];

    const lastClosedAny = store.inventarios
      .filter((inv) => inv.status === 'fechado' && inv.data_fim)
      .sort((a, b) => b.id - a.id)[0];

    const lastCloseDate = (lastClosedSame?.data_fim || lastClosedAny?.data_fim || '1970-01-01').slice(
      0,
      10
    );
    const today = getMaputoToday();
    const nowDt = getMaputoDateTime();

    const allowedCats = new Set(INVENTARIO_CATEGORY_MAP[tipo]);
    const matchingProducts = store.products
      .filter((p) => allowedCats.has(p.pcategory))
      .sort((a, b) => a.pcategory.localeCompare(b.pcategory) || a.pname.localeCompare(b.pname));

    const newInv: InventarioRecord = {
      id: store.nextIds.inventario++,
      tipo,
      numero,
      status: 'aberto',
      data_inicio: nowDt,
      data_fim: null,
      total_quebra_valor: 0,
      total_dif_valor: 0,
      perda_total_valor: 0,
      user_id: req.authUser!.userid,
    };

    const createdItems: InventarioItemRecord[] = matchingProducts.map((p) => {
      const qQuebra = store.breakages
        .filter((b) => b.id_produto === p.pid && b.data > lastCloseDate && b.data <= today)
        .reduce((acc, b) => acc + b.stock_quebra, 0);

      return {
        id: store.nextIds.inventarioItem++,
        inventario_id: newInv.id,
        product_id: p.pid,
        pname: p.pname,
        pcategory: p.pcategory,
        qtd_sistema: p.pstock,
        qtd_fisica: null,
        qtd_quebra_registada: qQuebra,
        custo_unitario: p.saleprice,
        diferenca_ajustada: 0,
      };
    });

    store.inventarios.push(newInv);
    store.inventarioItems.push(...createdItems);
    recalcInventarioTotals(store, newInv);
    saveStore(store);

    res.status(201).json({ inventario: newInv, items: createdItems });
  });

  router.post('/inventarios/:id/save', (req, res) => {
    const id = Number(req.params.id);
    const counts = req.body?.counts as Record<string, number | null> | undefined;
    if (!counts || typeof counts !== 'object') {
      res.status(400).json({ error: 'Mapa de contagens inválido.' });
      return;
    }

    const store = loadStore();
    const inv = store.inventarios.find((i) => i.id === id);
    if (!inv) {
      res.status(404).json({ error: 'Inventário não encontrado.' });
      return;
    }
    if (inv.status !== 'aberto') {
      res.status(400).json({ error: 'Este inventário já se encontra fechado.' });
      return;
    }

    const items = store.inventarioItems.filter((it) => it.inventario_id === id);
    for (const it of items) {
      const key = String(it.id);
      if (Object.prototype.hasOwnProperty.call(counts, key)) {
        const rawVal = counts[key];
        if (rawVal === null || rawVal === ('' as unknown as number)) {
          it.qtd_fisica = null;
        } else {
          const parsed = Math.max(0, Math.floor(Number(rawVal)));
          if (Number.isFinite(parsed)) {
            it.qtd_fisica = parsed;
          }
        }
      }
    }

    recalcInventarioTotals(store, inv);
    saveStore(store);
    res.json({ inventario: inv, items });
  });

  router.post('/inventarios/:id/items/:itemId/adjust', (req, res) => {
    const id = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const rawFisica = req.body?.qtd_fisica;

    const store = loadStore();
    const inv = store.inventarios.find((i) => i.id === id);
    if (!inv || inv.status !== 'aberto') {
      res.status(400).json({ error: 'Inventário inválido ou já fechado.' });
      return;
    }

    const item = store.inventarioItems.find(
      (it) => it.id === itemId && it.inventario_id === id
    );
    if (!item) {
      res.status(404).json({ error: 'Item de inventário não encontrado.' });
      return;
    }
    if (rawFisica !== undefined && rawFisica !== null) {
      item.qtd_fisica = Math.max(0, Math.floor(Number(rawFisica)));
    }
    if (item.qtd_fisica === null) {
      res.status(400).json({ error: 'Introduza a quantidade física antes de ajustar o stock.' });
      return;
    }
    if (item.diferenca_ajustada !== 0) {
      res.status(409).json({ error: 'Este item já teve o stock ajustado neste inventário.' });
      return;
    }

    const dif = item.qtd_fisica - item.qtd_sistema;
    if (dif === 0) {
      res.status(400).json({ error: 'Não existe diferença de stock para ajustar.' });
      return;
    }

    const product = store.products.find((p) => p.pid === item.product_id);
    if (product) {
      product.pstock = Math.max(0, product.pstock + dif);
    }
    item.diferenca_ajustada = dif;

    recalcInventarioTotals(store, inv);
    saveStore(store);
    res.json({ inventario: inv, item, product });
  });

  router.post('/inventarios/:id/close', (req, res) => {
    const id = Number(req.params.id);
    const counts = req.body?.counts as Record<string, number | null> | undefined;

    const store = loadStore();
    const inv = store.inventarios.find((i) => i.id === id);
    if (!inv) {
      res.status(404).json({ error: 'Inventário não encontrado.' });
      return;
    }
    if (inv.status === 'fechado') {
      res.status(409).json({ error: 'Este inventário já foi fechado.' });
      return;
    }

    if (counts && typeof counts === 'object') {
      const items = store.inventarioItems.filter((it) => it.inventario_id === id);
      for (const it of items) {
        const key = String(it.id);
        if (Object.prototype.hasOwnProperty.call(counts, key)) {
          const rawVal = counts[key];
          if (rawVal === null || rawVal === ('' as unknown as number)) {
            it.qtd_fisica = null;
          } else {
            const parsed = Math.max(0, Math.floor(Number(rawVal)));
            if (Number.isFinite(parsed)) {
              it.qtd_fisica = parsed;
            }
          }
        }
      }
    }

    inv.status = 'fechado';
    inv.data_fim = getMaputoDateTime();
    recalcInventarioTotals(store, inv);
    saveStore(store);

    res.json({ inventario: inv });
  });

  router.get('/inventarios/:id', (req, res) => {
    const id = Number(req.params.id);
    const store = loadStore();
    const inv = store.inventarios.find((i) => i.id === id);
    if (!inv) {
      res.status(404).json({ error: 'Inventário não encontrado.' });
      return;
    }
    const items = store.inventarioItems
      .filter((it) => it.inventario_id === id)
      .sort((a, b) => a.pcategory.localeCompare(b.pcategory) || a.pname.localeCompare(b.pname));
    const user = store.users.find((u) => u.userid === inv.user_id);

    const payload: InventarioDetailResponse = {
      inventario: inv,
      items,
      userName: user?.username ?? `User #${inv.user_id}`,
    };
    res.json(payload);
  });

  // ==========================================================================
  // 8. BACKUP SANITIZADO DA BASE DE DADOS (admin / dev apenas)
  // ==========================================================================
  router.get('/backup', requireRoles(ADMIN_DEV_ROLES), (_req, res) => {
    const store = loadStore();
    const sanitizedBackup = {
      exportedAt: new Date().toISOString(),
      service: 'SiVA ERP',
      empresa: store.empresa,
      users: store.users.map((u) => toSafeUser(u)),
      categories: store.categories,
      mesas: store.mesas,
      fornecedores: store.fornecedores,
      ivaOptions: store.ivaOptions,
      armazem: store.armazem,
      products: store.products,
      entradas: store.entradas,
      transferHistory: store.transferHistory,
      caixas: store.caixas,
      invoices: store.invoices,
      invoiceDetails: store.invoiceDetails,
      payments: store.payments,
      debts: store.debts,
      breakages: store.breakages,
      expenseCategories: store.expenseCategories,
      expenses: store.expenses,
      inventarios: store.inventarios,
      inventarioItems: store.inventarioItems,
    };

    const filename = `siva-backup-${getMaputoToday()}.json`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.json(sanitizedBackup);
  });

  return router;
}
