import { Router } from 'express';
import type {
  AjustesResponse,
  AttendantPrefs,
  CaixaDashboardResponse,
  CaixaRecord,
  ControlDevidaDetailResponse,
  ControlPaymentRecord,
  DevedoresResponse,
  DevedorRow,
  DevidaRecord,
  DiarioInvoiceRow,
  DiarioResponse,
  InvoiceDetailRecord,
  InvoiceRecord,
  MesaDashboardItem,
  OrderContextResponse,
  QuebraStockRecord,
  QuebraStockViewRow,
  ReceiptPayload,
  UserRole,
} from '../../src/types/siva.ts';
import {
  computePermissions,
  requireAuth,
  requireRoles,
  type AuthenticatedRequest,
} from '../services/auth.ts';
import {
  DEFAULT_ATTENDANT_PREFS,
  loadStore,
  saveStore,
  type SivaStoreData,
} from '../services/store.ts';
import {
  buildAberturaFechoSheet,
  buildFechoDiaReport,
} from '../services/reportBuilders.ts';

const ALL_POS_ROLES: UserRole[] = ['Caixa', 'Balconista'];
const LIQUIDATE_ROLES: UserRole[] = ['admin', 'dev', 'gestor'];

function getMaputoToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Maputo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getMaputoTime(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Maputo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Replica exata de funcoes_caixa.php -> existeCaixaAberto($idUser)
 * Verifica o último registo de tbl_caixa do operador: estado=1, closed_by=0, data_final='0000-00-00'
 */
function getOpenCaixaForUser(store: SivaStoreData, userId: number): CaixaRecord | null {
  const userCaixas = store.caixas.filter((c) => c.id_user === userId);
  if (userCaixas.length === 0) return null;
  const latest = userCaixas.reduce((prev, curr) => (curr.id > prev.id ? curr : prev));
  if (
    latest.estado === 1 &&
    latest.closed_by === 0 &&
    latest.data_final === '0000-00-00'
  ) {
    return latest;
  }
  return null;
}

function getDataCaixaAberto(store: SivaStoreData, userId: number): string {
  const open = getOpenCaixaForUser(store, userId);
  return open ? open.data : getMaputoToday();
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

function sanitizePrefs(raw: unknown): AttendantPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ATTENDANT_PREFS };
  const obj = raw as Record<string, unknown>;
  const theme = obj.theme === 'dark' ? 'dark' : 'light';
  const refreshNum = Number(obj.auto_refresh);
  const auto_refresh: 0 | 15 | 30 | 60 =
    refreshNum === 0 || refreshNum === 15 || refreshNum === 30 || refreshNum === 60
      ? refreshNum
      : 15;
  const default_filter: 'all' | '1' | '0' =
    obj.default_filter === '1' || obj.default_filter === '0' ? obj.default_filter : 'all';
  const comfort_scale = obj.comfort_scale === 'large' ? 'large' : 'normal';
  const default_unit = obj.default_unit === 'kg' ? 'kg' : 'un';
  const sound_feedback = obj.sound_feedback ? 1 : 0;
  const confirm_remove = obj.confirm_remove ? 1 : 0;

  return {
    theme,
    auto_refresh,
    default_filter,
    comfort_scale,
    default_unit,
    sound_feedback,
    confirm_remove,
  };
}

/**
 * Replica exata de diario.php (cálculo exato e deduplicado dos meios de pagamento)
 */
function buildDiarioReport(
  store: SivaStoreData,
  selectedDate: string,
  userId: number,
  operatorName: string,
  scopeAllOperators: boolean,
  visibilityRatio: number
): DiarioResponse {
  const dayInvoices = store.invoices.filter((inv) => {
    if (inv.order_date !== selectedDate) return false;
    if (scopeAllOperators) return true;
    return inv.user === userId && inv.customer_name === operatorName;
  });

  const subtotalTotal = round2(dayInvoices.reduce((acc, inv) => acc + inv.subtotal, 0));
  const totalComIva = round2(dayInvoices.reduce((acc, inv) => acc + inv.total, 0));
  const salesCount = dayInvoices.length;

  const dayInvoiceIds = new Set(dayInvoices.map((i) => i.invoice_id));

  // Dívida em aberto das faturas do dia/usuário
  const openDebtByInvoice = new Map<number, number>();
  const allDebtsByInvoice = new Map<number, DevidaRecord>();
  let dividatotal = 0;

  for (const d of store.debts) {
    if (!dayInvoiceIds.has(d.id_invoice)) continue;
    allDebtsByInvoice.set(d.id_invoice, d);
    if (d.estado === 0) {
      const val = Math.max(0, d.valor);
      openDebtByInvoice.set(
        d.id_invoice,
        (openDebtByInvoice.get(d.id_invoice) ?? 0) + val
      );
      dividatotal += val;
    }
  }

  // Pagamentos vinculados estritamente às faturas encontradas
  const paymentsByInvoice = new Map<number, ControlPaymentRecord[]>();
  const sortedPayments = [...store.payments]
    .filter((p) => dayInvoiceIds.has(p.id_invoice))
    .sort((a, b) => b.id - a.id);

  for (const cp of sortedPayments) {
    const arr = paymentsByInvoice.get(cp.id_invoice) ?? [];
    arr.push(cp);
    paymentsByInvoice.set(cp.id_invoice, arr);
  }

  let cashReal = 0;
  let mpesaTotal = 0;
  let emolaTotal = 0;
  let posTotal = 0;

  const perInvoiceSummary = new Map<
    number,
    { cash: number; mpesa: number; emola: number; pos: number }
  >();

  for (const inv of dayInvoices) {
    const invTotal = Math.max(0, inv.total);
    const unpaid = openDebtByInvoice.get(inv.invoice_id) ?? 0;
    let remaining = Math.max(0, invTotal - unpaid);
    const cps = paymentsByInvoice.get(inv.invoice_id) ?? [];

    let invCash = 0;
    let invMpesa = 0;
    let invEmola = 0;
    let invPos = 0;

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

        cashReal += c;
        mpesaTotal += m;
        emolaTotal += e;
        posTotal += p;

        invCash += c;
        invMpesa += m;
        invEmola += e;
        invPos += p;

        remaining -= c + m + e + p;
      }
    }

    perInvoiceSummary.set(inv.invoice_id, {
      cash: round2(invCash),
      mpesa: round2(invMpesa),
      emola: round2(invEmola),
      pos: round2(invPos),
    });
  }

  const totalMeios = round2(cashReal + mpesaTotal + emolaTotal + posTotal);

  const invoiceRows: DiarioInvoiceRow[] = [...dayInvoices]
    .sort((a, b) => b.invoice_id - a.invoice_id)
    .map((inv) => {
      const debt = allDebtsByInvoice.get(inv.invoice_id) ?? null;
      const cps = paymentsByInvoice.get(inv.invoice_id) ?? [];
      const hasNonZeroPayment = cps.some(
        (cp) => cp.cash > 0 || cp.mpesa > 0 || cp.emola > 0 || cp.pos > 0
      );
      const needsRestore = cps.length === 0 || !hasNonZeroPayment;

      let debtStatus: 'paid' | 'unpaid' | 'none' = 'none';
      if (debt) {
        debtStatus = debt.estado === 0 ? 'unpaid' : 'paid';
      }

      return {
        invoice_id: inv.invoice_id,
        customer_name: inv.customer_name,
        mesa: inv.mesa,
        client_name: getClientNameForInvoice(store, inv.invoice_id, inv.mesa),
        order_date: inv.order_date,
        subtotal: inv.subtotal,
        total: inv.total,
        debtStatus,
        debtAmount: debt ? debt.valor : 0,
        debtId: debt ? debt.id : null,
        needsRestore,
        paymentSummary: perInvoiceSummary.get(inv.invoice_id) ?? {
          cash: 0,
          mpesa: 0,
          emola: 0,
          pos: 0,
        },
      };
    });

  return {
    selectedDate,
    dataCaixa: getDataCaixaAberto(store, userId),
    salesCount,
    subtotalTotal: round2(subtotalTotal * visibilityRatio),
    totalComIva: round2(totalComIva * visibilityRatio),
    cashTotal: round2(cashReal * visibilityRatio),
    mpesaTotal: round2(mpesaTotal * visibilityRatio),
    emolaTotal: round2(emolaTotal * visibilityRatio),
    posTotal: round2(posTotal * visibilityRatio),
    totalMeios: round2(totalMeios * visibilityRatio),
    dividaTotal: round2(dividatotal * visibilityRatio),
    visibilityRatio,
    invoices: invoiceRows,
  };
}

export function createCaixaRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireRoles(ALL_POS_ROLES));

  // --------------------------------------------------------------------------
  // 1. Estado do Caixa & Dashboard das Mesas (mesa.php + abrir_caixa.php)
  // --------------------------------------------------------------------------
  router.get('/status', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const user = req.authUser!;
    const openCaixa = getOpenCaixaForUser(store, user.userid);
    const history = [...store.caixas]
      .filter((c) => c.id_user === user.userid)
      .sort((a, b) => b.id - a.id)
      .slice(0, 10);

    res.json({
      caixaAberto: openCaixa,
      dataCaixa: openCaixa ? openCaixa.data : getMaputoToday(),
      history,
    });
  });

  router.get('/dashboard', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const user = req.authUser!;
    const openCaixa = getOpenCaixaForUser(store, user.userid);
    const dataCaixa = openCaixa ? openCaixa.data : getMaputoToday();

    const daySales = store.invoices.filter(
      (i) =>
        i.order_date === dataCaixa &&
        i.customer_name === user.username &&
        i.user === user.userid
    );
    const dayTotal = round2(daySales.reduce((acc, i) => acc + i.total, 0));
    const daySalesCount = daySales.length;

    const mesas: MesaDashboardItem[] = store.mesas.map((m) => {
      const latestInv = [...store.invoices]
        .filter((i) => i.mesa === m.cod_mesa)
        .sort((a, b) => b.invoice_id - a.invoice_id)[0];

      return {
        ...m,
        activeInvoiceId: latestInv ? latestInv.invoice_id : null,
        clientName: latestInv
          ? getClientNameForInvoice(store, latestInv.invoice_id, m.cod_mesa)
          : null,
        activeTotal: latestInv ? latestInv.total : null,
        activeOrderDate: latestInv ? latestInv.order_date : null,
      };
    });

    const prefs = store.attendantPrefsByUser[user.userid] ?? {
      ...DEFAULT_ATTENDANT_PREFS,
    };

    const payload: CaixaDashboardResponse = {
      caixaAberto: openCaixa,
      dataCaixa,
      dayTotal,
      daySalesCount,
      occupiedCount: mesas.filter((m) => m.status === 1).length,
      totalMesas: mesas.length,
      mesas,
      prefs,
    };

    res.json(payload);
  });

  // Abrir Caixa (abrir_caixa.php)
  router.post('/abrir', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();

    const existing = getOpenCaixaForUser(store, user.userid);
    if (existing) {
      res.status(409).json({
        error: `Já existe um caixa aberto (#${existing.id}) para este operador.`,
      });
      return;
    }

    const rawVal = String(req.body?.valor_inicial ?? '0').replace(',', '.').trim();
    const parsedVal = Number(rawVal);
    if (!Number.isFinite(parsedVal) || parsedVal < 0) {
      res.status(400).json({
        error: 'Informe um valor inicial igual ou superior a 0.00 MT para abrir o caixa.',
      });
      return;
    }

    const newCaixa: CaixaRecord = {
      id: store.nextIds.caixa++,
      valor_inicial: round2(parsedVal),
      valor_final: 0,
      id_user: user.userid,
      data: getMaputoToday(),
      hora: getMaputoTime(),
      hora_final: '00:00:00',
      data_final: '0000-00-00',
      estado: 1,
      closed_by: 0,
    };

    store.caixas.push(newCaixa);
    saveStore(store);

    res.status(201).json({
      caixa: newCaixa,
      message: `Turno iniciado às ${newCaixa.hora} com fundo de ${newCaixa.valor_inicial.toFixed(2)} MT.`,
    });
  });

  // Preview e Fecho de Caixa (fechar_caixa.php)
  router.get('/fechar-preview', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    const openCaixa = getOpenCaixaForUser(store, user.userid);

    if (!openCaixa) {
      res.status(404).json({ error: 'Não existe nenhum caixa aberto para fechar.' });
      return;
    }

    const today = getMaputoToday();
    let totalOrder1 = 0;
    if (openCaixa.valor_final > 0) {
      totalOrder1 = openCaixa.valor_final;
    } else {
      const shiftInvoices = store.invoices.filter(
        (inv) =>
          inv.user === user.userid &&
          inv.order_date >= openCaixa.data &&
          inv.order_date <= today
      );
      totalOrder1 = round2(shiftInvoices.reduce((acc, inv) => acc + inv.subtotal, 0));
    }

    const diario = buildDiarioReport(store, openCaixa.data, user.userid, user.username, false, 1);

    res.json({
      caixa: openCaixa,
      totalVendasFecho: totalOrder1,
      horaFechoPreview: getMaputoTime(),
      dataFechoPreview: today,
      diario,
    });
  });

  router.post('/fechar/:id', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const caixaId = Number(req.params.id);
    const store = loadStore();

    const openCaixa = getOpenCaixaForUser(store, user.userid);
    if (!openCaixa || openCaixa.id !== caixaId) {
      res.status(400).json({ error: 'Caixa aberto não localizado para encerramento.' });
      return;
    }

    const today = getMaputoToday();
    const nowTime = getMaputoTime();
    let totalOrder1 = 0;

    if (openCaixa.valor_final > 0) {
      totalOrder1 = openCaixa.valor_final;
    } else {
      const shiftInvoices = store.invoices.filter(
        (inv) =>
          inv.user === user.userid &&
          inv.order_date >= openCaixa.data &&
          inv.order_date <= today
      );
      totalOrder1 = round2(shiftInvoices.reduce((acc, inv) => acc + inv.subtotal, 0));
    }

    const diario = buildDiarioReport(store, openCaixa.data, user.userid, user.username, false, 1);

    openCaixa.valor_final = totalOrder1;
    openCaixa.hora_final = nowTime;
    openCaixa.data_final = today;
    openCaixa.estado = 2;
    openCaixa.closed_by = user.userid;

    saveStore(store);

    const receipt: ReceiptPayload = {
      kind: 'fecho',
      empresa: store.empresa,
      operatorName: user.username,
      issuedAt: `${today} ${nowTime}`,
      caixa: openCaixa,
      fechoStats: {
        salesCount: diario.salesCount,
        subtotalTotal: diario.subtotalTotal,
        totalComIva: diario.totalComIva,
        cashTotal: diario.cashTotal,
        mpesaTotal: diario.mpesaTotal,
        emolaTotal: diario.emolaTotal,
        posTotal: diario.posTotal,
        dividaTotal: diario.dividaTotal,
      },
    };

    res.json({ caixa: openCaixa, receipt });
  });

  // --------------------------------------------------------------------------
  // 2. Iniciar Mesa / Balcão & Produtos
  // --------------------------------------------------------------------------
  router.post('/start-order', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    if (!getOpenCaixaForUser(store, user.userid)) {
      res.status(409).json({
        error: 'É necessário abrir o caixa antes de iniciar pedidos nas mesas.',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const codMesa = String(req.body?.codMesa ?? '').trim();
    const clientName = String(req.body?.clientName ?? '').trim();
    const mesa = store.mesas.find((m) => m.cod_mesa === codMesa);
    if (!mesa) {
      res.status(404).json({ error: 'Mesa selecionada não existe.' });
      return;
    }
    if (!clientName) {
      res.status(400).json({ error: 'Informe o nome do cliente para abrir a mesa.' });
      return;
    }

    const entry = {
      id: store.nextIds.clientOrder++,
      nome: clientName.slice(0, 100),
      id_order: parseInt(codMesa, 10) || mesa.id,
      invoice_id: 0,
    };
    store.clientOrders.push(entry);
    saveStore(store);

    res.status(201).json({
      codMesa: mesa.cod_mesa,
      clientName: entry.nome,
      clientOrderId: entry.id,
    });
  });

  router.post('/balcao', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    if (!getOpenCaixaForUser(store, user.userid)) {
      res.status(409).json({
        error: 'É necessário abrir o caixa antes de vender ao balcão.',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const entry = {
      id: store.nextIds.clientOrder++,
      nome: '55',
      id_order: 55,
      invoice_id: 0,
    };
    store.clientOrders.push(entry);
    saveStore(store);

    res.status(201).json({
      codMesa: '55',
      clientName: 'Balcão',
      clientOrderId: entry.id,
    });
  });

  router.get('/products', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const inStockOnly = req.query.inStockOnly !== 'false';
    const products = [...store.products]
      .filter((p) => (inStockOnly ? p.pstock > 0 : true))
      .sort((a, b) => a.pname.localeCompare(b.pname, 'pt'));

    res.json({
      products,
      categories: store.categories,
    });
  });

  // --------------------------------------------------------------------------
  // 3. Criar Pedido (createorder.php), Adicionar (add.php), Editar (editorder.php)
  // --------------------------------------------------------------------------
  router.post('/orders', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    const openCaixa = getOpenCaixaForUser(store, user.userid);
    if (!openCaixa) {
      res.status(409).json({
        error: 'Abra um caixa antes de iniciar pedidos nas mesas ou balcão.',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const codMesa = String(req.body?.mesa ?? '55').trim() || '55';
    const isBalcao = parseInt(codMesa, 10) === 55;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (rawItems.length === 0) {
      res.status(400).json({
        error: 'Adicione pelo menos um produto à lista antes de processar o pedido.',
      });
      return;
    }

    // Validar stock de todos os itens antes de alterar estado
    const pendingDetails: Omit<InvoiceDetailRecord, 'id' | 'invoice_id'>[] = [];
    const requestedTotals = new Map<number, number>();
    let subtotal = 0;
    let totalIva = 0;

    for (const item of rawItems) {
      const pid = Number(item?.product_id);
      const qty = Number(item?.qty);
      const prod = store.products.find((p) => p.pid === pid);
      if (!prod) {
        res.status(404).json({ error: `Produto #${pid} não encontrado.` });
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ error: `Quantidade inválida para ${prod.pname}.` });
        return;
      }
      const nextSum = (requestedTotals.get(pid) ?? 0) + qty;
      if (nextSum > prod.pstock) {
        res.status(400).json({
          error: `Stock insuficiente para ${prod.pname} (disponível: ${prod.pstock}).`,
        });
        return;
      }
      requestedTotals.set(pid, nextSum);

      const lineTotal = round2(qty * prod.saleprice);
      const lineIva = round2(lineTotal * (prod.iva / 100));
      subtotal += lineTotal;
      totalIva += lineIva;

      pendingDetails.push({
        product_id: prod.pid,
        product_name: prod.pname,
        qty,
        price: prod.saleprice,
        total: lineTotal,
        t_iva: lineIva,
        order_date: openCaixa.data,
      });
    }

    subtotal = round2(subtotal);
    totalIva = round2(totalIva);
    const total = round2(subtotal + totalIva);

    // Atualizar status da mesa se não for balcão
    if (!isBalcao) {
      const mesa = store.mesas.find((m) => m.cod_mesa === codMesa);
      if (mesa) {
        mesa.status = 1;
      }
    }

    const invoiceId = store.nextIds.invoice++;
    const newInvoice: InvoiceRecord = {
      invoice_id: invoiceId,
      mesa: isBalcao ? '55' : codMesa,
      customer_name: user.username, // Requisito estrito de diario.php
      order_date: openCaixa.data,
      subtotal,
      total,
      user: user.userid,
    };
    store.invoices.push(newInvoice);

    for (const det of pendingDetails) {
      const prod = store.products.find((p) => p.pid === det.product_id)!;
      prod.pstock = Math.max(0, round2(prod.pstock - det.qty));
      store.invoiceDetails.push({
        id: store.nextIds.invoiceDetail++,
        invoice_id: invoiceId,
        ...det,
      });
    }

    // Atualizar client_order_detalhes pendente mais recente para a mesa/balcão
    const mesaInt = parseInt(codMesa, 10) || 55;
    const pendingClientOrder = [...store.clientOrders]
      .reverse()
      .find((c) => c.id_order === mesaInt && c.invoice_id === 0);

    if (pendingClientOrder) {
      pendingClientOrder.invoice_id = invoiceId;
    } else {
      const fallbackName = String(req.body?.clientName ?? '').trim() || (isBalcao ? '55' : codMesa);
      store.clientOrders.push({
        id: store.nextIds.clientOrder++,
        nome: fallbackName,
        id_order: mesaInt,
        invoice_id: invoiceId,
      });
    }

    saveStore(store);

    res.status(201).json({
      invoice: newInvoice,
      redirectTo: isBalcao ? 'pagar' : 'mesa',
    });
  });

  router.get('/orders/:invoiceId', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();

    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Pedido/Fatura não encontrada.' });
      return;
    }

    const details = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);
    const mesa = store.mesas.find((m) => m.cod_mesa === invoice.mesa);
    const payment =
      [...store.payments]
        .filter((p) => p.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0] ?? null;
    const debt =
      [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0] ?? null;

    let ivaTotal = round2(details.reduce((acc, d) => acc + d.t_iva, 0));
    if (ivaTotal <= 0 && invoice.total > invoice.subtotal) {
      ivaTotal = round2(invoice.total - invoice.subtotal);
    }

    const payload: OrderContextResponse = {
      invoice,
      details,
      mesa: invoice.mesa,
      mesaStatus: mesa ? mesa.status : 0,
      clientName: getClientNameForInvoice(store, invoiceId, invoice.mesa),
      dataCaixa: getDataCaixaAberto(store, user.userid),
      ivaTotal,
      payment,
      debt,
    };

    res.json(payload);
  });

  // Adicionar produtos à venda existente (add.php)
  router.post('/orders/:invoiceId/add', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const openCaixa = getOpenCaixaForUser(store, user.userid);

    if (!openCaixa) {
      res.status(409).json({
        error: 'É necessário abrir o caixa antes de adicionar produtos!',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Selecione pelo menos um produto para adicionar.' });
      return;
    }

    const requestedTotals = new Map<number, number>();
    const pendingDetails: Omit<InvoiceDetailRecord, 'id' | 'invoice_id'>[] = [];
    let addSubtotal = 0;
    let addIva = 0;

    for (const item of rawItems) {
      const pid = Number(item?.product_id);
      const qty = Number(item?.qty);
      const prod = store.products.find((p) => p.pid === pid);
      if (!prod) {
        res.status(404).json({ error: `Produto #${pid} não encontrado.` });
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ error: `Quantidade inválida para ${prod.pname}.` });
        return;
      }
      const nextSum = (requestedTotals.get(pid) ?? 0) + qty;
      if (nextSum > prod.pstock) {
        res.status(400).json({
          error: `Stock insuficiente para ${prod.pname} (disponível: ${prod.pstock}).`,
        });
        return;
      }
      requestedTotals.set(pid, nextSum);

      const lineTotal = round2(qty * prod.saleprice);
      const lineIva = round2(lineTotal * (prod.iva / 100));
      addSubtotal += lineTotal;
      addIva += lineIva;

      pendingDetails.push({
        product_id: prod.pid,
        product_name: prod.pname,
        qty,
        price: prod.saleprice,
        total: lineTotal,
        t_iva: lineIva,
        order_date: openCaixa.data,
      });
    }

    invoice.subtotal = round2(invoice.subtotal + addSubtotal);
    invoice.total = round2(invoice.total + addSubtotal + addIva);

    for (const det of pendingDetails) {
      const prod = store.products.find((p) => p.pid === det.product_id)!;
      prod.pstock = Math.max(0, round2(prod.pstock - det.qty));
      store.invoiceDetails.push({
        id: store.nextIds.invoiceDetail++,
        invoice_id: invoiceId,
        ...det,
      });
    }

    saveStore(store);
    res.json({ invoice });
  });

  // Editar venda existente (editorder.php)
  router.put('/orders/:invoiceId', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const openCaixa = getOpenCaixaForUser(store, user.userid);

    if (!openCaixa) {
      res.status(409).json({
        error: 'É necessário abrir o caixa antes de editar vendas!',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Venda não encontrada.' });
      return;
    }

    const isAdminOrGestor = ['admin', 'dev', 'gestor'].includes(user.role);
    if (invoice.user !== user.userid && !isAdminOrGestor) {
      res.status(403).json({ error: 'Sem permissão para editar esta venda.' });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'A venda deve conter pelo menos um item.' });
      return;
    }

    const existingDetails = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);

    // Simular stock disponível após devolução dos itens antigos
    const virtualStock = new Map<number, number>();
    for (const p of store.products) {
      virtualStock.set(p.pid, p.pstock);
    }
    for (const oldDet of existingDetails) {
      virtualStock.set(
        oldDet.product_id,
        round2((virtualStock.get(oldDet.product_id) ?? 0) + oldDet.qty)
      );
    }

    const requestedTotals = new Map<number, number>();
    const newDetails: Omit<InvoiceDetailRecord, 'id' | 'invoice_id'>[] = [];
    let newSubtotal = 0;
    let newIva = 0;

    for (const item of rawItems) {
      const pid = Number(item?.product_id);
      const qty = Number(item?.qty);
      const prod = store.products.find((p) => p.pid === pid);
      if (!prod) {
        res.status(404).json({ error: `Produto #${pid} não encontrado.` });
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ error: `Quantidade inválida para ${prod.pname}.` });
        return;
      }
      const avail = virtualStock.get(pid) ?? 0;
      const nextSum = (requestedTotals.get(pid) ?? 0) + qty;
      if (nextSum > avail) {
        res.status(400).json({
          error: `Stock insuficiente para ${prod.pname} (disponível: ${avail}).`,
        });
        return;
      }
      requestedTotals.set(pid, nextSum);

      const lineTotal = round2(qty * prod.saleprice);
      const lineIva = round2(lineTotal * (prod.iva / 100));
      newSubtotal += lineTotal;
      newIva += lineIva;

      newDetails.push({
        product_id: prod.pid,
        product_name: prod.pname,
        qty,
        price: prod.saleprice,
        total: lineTotal,
        t_iva: lineIva,
        order_date: openCaixa.data,
      });
    }

    // Aplicar reposição de stock antigo e dedução do novo
    for (const oldDet of existingDetails) {
      const prod = store.products.find((p) => p.pid === oldDet.product_id);
      if (prod) {
        prod.pstock = round2(prod.pstock + oldDet.qty);
      }
    }
    store.invoiceDetails = store.invoiceDetails.filter((d) => d.invoice_id !== invoiceId);

    for (const det of newDetails) {
      const prod = store.products.find((p) => p.pid === det.product_id)!;
      prod.pstock = Math.max(0, round2(prod.pstock - det.qty));
      store.invoiceDetails.push({
        id: store.nextIds.invoiceDetail++,
        invoice_id: invoiceId,
        ...det,
      });
    }

    invoice.order_date = openCaixa.data;
    invoice.subtotal = round2(newSubtotal);
    invoice.total = round2(newSubtotal + newIva);

    saveStore(store);
    res.json({ invoice });
  });

  // Reativar ou Cancelar mesa (editorder.php -> btnreativarmesa / btncancelar)
  router.post('/mesas/:codMesa/status', (req: AuthenticatedRequest, res) => {
    const codMesa = String(req.params.codMesa).trim();
    const action = req.body?.action;
    const store = loadStore();

    const mesa = store.mesas.find((m) => m.cod_mesa === codMesa);
    if (!mesa) {
      res.status(404).json({ error: 'Mesa não encontrada.' });
      return;
    }

    if (action === 'reactivate') {
      mesa.status = 1;
      saveStore(store);
      res.json({ mesa, message: `Mesa ${codMesa} reativada com sucesso!` });
      return;
    }

    if (action === 'cancel') {
      mesa.status = 0;
      saveStore(store);
      res.json({ mesa, message: `Mesa ${codMesa} libertada com sucesso.` });
      return;
    }

    res.status(400).json({ error: 'Ação inválida para o estado da mesa.' });
  });

  // --------------------------------------------------------------------------
  // 4. Pagamentos (pagar.php -> Pronto Pagamento & POS Dívida) + Recibos
  // --------------------------------------------------------------------------
  router.post('/orders/:invoiceId/pay', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const openCaixa = getOpenCaixaForUser(store, user.userid);

    if (!openCaixa) {
      res.status(409).json({
        error: 'É necessário abrir o caixa antes de registar pagamentos.',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }

    const cash = Math.max(0, Number(req.body?.cash) || 0);
    const mpesa = Math.max(0, Number(req.body?.mpesa) || 0);
    const emola = Math.max(0, Number(req.body?.emola) || 0);
    const pos = Math.max(0, Number(req.body?.pos) || 0);
    const valorRecebido = Math.max(0, Math.round(Number(req.body?.valorRecebido) || 0));

    const sumMethods = cash + mpesa + emola + pos;
    if (sumMethods <= 0 && valorRecebido <= 0) {
      res.status(400).json({
        error: 'Informe pelo menos um método de pagamento ou valor recebido maior que zero.',
      });
      return;
    }

    const effectivePaid = Math.max(valorRecebido, sumMethods);
    const troco = Math.max(0, Math.round(effectivePaid - invoice.total));
    const dataPg = openCaixa.data;

    // Libertar mesa
    if (invoice.mesa !== '55') {
      const mesa = store.mesas.find((m) => m.cod_mesa === invoice.mesa);
      if (mesa) mesa.status = 0;
    }

    // Pronto pagamento sem dívida (estado = 1)
    const devida: DevidaRecord = {
      id: store.nextIds.devida++,
      id_invoice: invoiceId,
      celular: 0,
      valor: 0,
      data: dataPg,
      estado: 1,
      user: user.userid,
    };
    store.debts.push(devida);

    const payment: ControlPaymentRecord = {
      id: store.nextIds.payment++,
      id_invoice: invoiceId,
      mpesa: round2(mpesa),
      emola: round2(emola),
      cash: round2(cash),
      pos: round2(pos),
      valor_recebido: valorRecebido,
      troco,
      data: dataPg,
      user: user.userid,
    };
    store.payments.push(payment);

    saveStore(store);

    const details = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);
    const ivaTotal = round2(details.reduce((acc, d) => acc + d.t_iva, 0));

    const receipt: ReceiptPayload = {
      kind: 'venda',
      empresa: store.empresa,
      operatorName: user.username,
      issuedAt: `${getMaputoToday()} ${getMaputoTime()}`,
      invoice,
      clientName: getClientNameForInvoice(store, invoiceId, invoice.mesa),
      details,
      ivaTotal,
      payment,
      debt: devida,
    };

    res.json({ payment, receipt });
  });

  router.post('/orders/:invoiceId/debt', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();
    const openCaixa = getOpenCaixaForUser(store, user.userid);

    if (!openCaixa) {
      res.status(409).json({
        error: 'É necessário abrir o caixa antes de registar pagamentos.',
        code: 'CAIXA_FECHADO',
      });
      return;
    }

    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada.' });
      return;
    }

    const phoneDigits = String(req.body?.celular ?? '').replace(/\D+/g, '');
    if (phoneDigits.length < 9) {
      res.status(400).json({
        error: 'Introduza um número de celular válido (mínimo 9 dígitos) para registar a dívida.',
      });
      return;
    }

    const debtVal = Math.round(Number(req.body?.valor ?? invoice.total) || invoice.total);

    if (invoice.mesa !== '55') {
      const mesa = store.mesas.find((m) => m.cod_mesa === invoice.mesa);
      if (mesa) mesa.status = 0;
    }

    const debt: DevidaRecord = {
      id: store.nextIds.devida++,
      id_invoice: invoiceId,
      celular: Number(phoneDigits),
      valor: Math.max(0, debtVal),
      data: openCaixa.data,
      estado: 0,
      user: user.userid,
    };
    store.debts.push(debt);
    saveStore(store);

    const details = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);
    const ivaTotal = round2(details.reduce((acc, d) => acc + d.t_iva, 0));

    const receipt: ReceiptPayload = {
      kind: 'divida',
      empresa: store.empresa,
      operatorName: user.username,
      issuedAt: `${getMaputoToday()} ${getMaputoTime()}`,
      invoice,
      clientName: getClientNameForInvoice(store, invoiceId, invoice.mesa),
      details,
      ivaTotal,
      debt,
      payment: null,
    };

    res.json({ debt, receipt });
  });

  router.get('/receipt/:invoiceId', (req: AuthenticatedRequest, res) => {
    const invoiceId = Number(req.params.invoiceId);
    const kindParam = String(req.query.kind ?? 'venda');
    const kind: ReceiptPayload['kind'] =
      kindParam === 'conta' || kindParam === 'divida' ? kindParam : 'venda';

    const store = loadStore();
    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Fatura não encontrada para impressão.' });
      return;
    }

    const details = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);
    const ivaTotal = round2(details.reduce((acc, d) => acc + d.t_iva, 0));
    const invoicePayments = [...store.payments]
      .filter((p) => p.id_invoice === invoiceId)
      .sort((a, b) => b.id - a.id);
    const payment =
      invoicePayments.length === 0
        ? null
        : invoicePayments.length === 1
        ? invoicePayments[0]
        : {
            ...invoicePayments[0],
            cash: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.cash), 0)),
            mpesa: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.mpesa), 0)),
            emola: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.emola), 0)),
            pos: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.pos), 0)),
            valor_recebido: round2(
              invoicePayments.reduce((acc, p) => acc + Math.max(0, p.valor_recebido), 0)
            ),
          };
    const debt =
      [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0] ?? null;

    const receipt: ReceiptPayload = {
      kind,
      empresa: store.empresa,
      operatorName: invoice.customer_name || req.authUser!.username,
      issuedAt: `${getMaputoToday()} ${getMaputoTime()}`,
      invoice,
      clientName: getClientNameForInvoice(store, invoiceId, invoice.mesa),
      details,
      ivaTotal,
      payment,
      debt,
    };

    res.json({ receipt });
  });

  // --------------------------------------------------------------------------
  // 5. Relatório Diário (diario.php) & Restaurar Pagamento (restaurar_venda.php)
  // --------------------------------------------------------------------------
  router.get('/diario', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    const defaultDate = getDataCaixaAberto(store, user.userid);
    const selectedDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
        ? req.query.date.trim()
        : defaultDate;

    const canViewAll = ['admin', 'dev', 'gestor'].includes(user.role);
    const scopeAll = canViewAll && req.query.scope === 'all';
    const perms = computePermissions(user.role);
    const visibilityRatio =
      user.role === 'gestor' && scopeAll ? perms.reportVisibilityRatio : 1;

    const report = buildDiarioReport(
      store,
      selectedDate,
      user.userid,
      user.username,
      scopeAll,
      visibilityRatio
    );
    res.json(report);
  });

  router.post('/orders/:invoiceId/restore-payment', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const invoiceId = Number(req.params.invoiceId);
    const store = loadStore();

    const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
    if (!invoice) {
      res.status(404).json({ error: 'Venda não encontrada!' });
      return;
    }

    const cash = Math.max(0, Number(req.body?.cash) || 0);
    const mpesa = Math.max(0, Number(req.body?.mpesa) || 0);
    const emola = Math.max(0, Number(req.body?.emola) || 0);
    const pos = Math.max(0, Number(req.body?.pos) || 0);
    const valorRecebido = Math.max(0, Math.round(Number(req.body?.valorRecebido) || 0));

    const totalMethods = cash + mpesa + emola + pos;
    if (totalMethods <= 0) {
      res.status(400).json({ error: 'Deve informar pelo menos um método de pagamento!' });
      return;
    }

    const troco = Math.max(0, Math.round(valorRecebido - totalMethods));
    const dataCaixa = getDataCaixaAberto(store, user.userid);

    const existing = store.payments.find((p) => p.id_invoice === invoiceId);
    if (existing) {
      existing.cash = round2(cash);
      existing.mpesa = round2(mpesa);
      existing.emola = round2(emola);
      existing.pos = round2(pos);
      existing.valor_recebido = valorRecebido;
      existing.troco = troco;
      existing.data = dataCaixa;
    } else {
      store.payments.push({
        id: store.nextIds.payment++,
        id_invoice: invoiceId,
        mpesa: round2(mpesa),
        emola: round2(emola),
        cash: round2(cash),
        pos: round2(pos),
        valor_recebido: valorRecebido,
        troco,
        data: dataCaixa,
        user: user.userid,
      });
    }

    saveStore(store);
    res.json({ ok: true, message: 'Método de pagamento registado com sucesso!' });
  });

  // --------------------------------------------------------------------------
  // 6. Relatório de Devedores (relatorio_devedor.php) & Liquidação (control_devida.php)
  // --------------------------------------------------------------------------
  router.get('/devedores', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    const isIso = (v: unknown): v is string =>
      typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
    const dateParam = isIso(req.query.date) ? req.query.date.trim() : null;
    const date_1 = isIso(req.query.date_1) ? req.query.date_1.trim() : dateParam;
    const date_2 = isIso(req.query.date_2) ? req.query.date_2.trim() : null;

    const filteredDebts = store.debts.filter((d) => {
      if (date_1 && date_2) {
        if (d.data < date_1 || d.data > date_2) return false;
      } else if (date_1) {
        if (d.data !== date_1) return false;
      } else if (date_2) {
        if (d.data > date_2) return false;
      }
      return d.estado === 0 || d.estado === 1;
    });

    const totalOpenDebt = round2(
      filteredDebts.filter((d) => d.estado === 0).reduce((acc, d) => acc + d.valor, 0)
    );

    const items: DevedorRow[] = [...filteredDebts]
      .sort((a, b) => b.id_invoice - a.id_invoice)
      .map((d) => {
        const inv = store.invoices.find((i) => i.invoice_id === d.id_invoice);
        return {
          id: d.id,
          id_invoice: d.id_invoice,
          operatorName: inv ? inv.customer_name : '—',
          mesa: inv ? inv.mesa : '—',
          clientName: getClientNameForInvoice(store, d.id_invoice, inv?.mesa ?? ''),
          celular: d.celular,
          data: d.data,
          valor: d.valor,
          estado: d.estado,
        };
      });

    const payload: DevedoresResponse = {
      selectedDate: date_1,
      totalOpenDebt,
      canLiquidate: LIQUIDATE_ROLES.includes(user.role),
      items,
      empresa: store.empresa,
    };

    res.json(payload);
  });

  router.get(
    '/devida/:invoiceId',
    requireRoles(LIQUIDATE_ROLES),
    (req: AuthenticatedRequest, res) => {
      const invoiceId = Number(req.params.invoiceId);
      const store = loadStore();

      const debt = [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0];
      const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);

      if (!debt || !invoice) {
        res.status(404).json({ error: 'Registo de dívida não encontrado.' });
        return;
      }

      const payload: ControlDevidaDetailResponse = {
        debt,
        invoice,
        clientName: getClientNameForInvoice(store, invoiceId, invoice.mesa),
        details: store.invoiceDetails.filter((d) => d.invoice_id === invoiceId),
        payments: store.payments.filter((p) => p.id_invoice === invoiceId),
      };

      res.json(payload);
    }
  );

  router.post(
    '/devida/:invoiceId/pay',
    requireRoles(LIQUIDATE_ROLES),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const invoiceId = Number(req.params.invoiceId);
      const store = loadStore();

      const debt = [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0];
      if (!debt) {
        res.status(404).json({ error: 'Registo de dívida não encontrado.' });
        return;
      }

      const cash = Math.max(0, Number(req.body?.cash) || 0);
      const mpesa = Math.max(0, Number(req.body?.mpesa) || 0);
      const emola = Math.max(0, Number(req.body?.emola) || 0);
      const pos = Math.max(0, Number(req.body?.pos) || 0);
      const totalPaid = round2(cash + mpesa + emola + pos);

      if (totalPaid <= 0) {
        res.status(400).json({ error: 'Informe um valor de pagamento superior a zero.' });
        return;
      }

      const today = getMaputoToday();
      const payment: ControlPaymentRecord = {
        id: store.nextIds.payment++,
        id_invoice: invoiceId,
        mpesa: round2(mpesa),
        emola: round2(emola),
        cash: round2(cash),
        pos: round2(pos),
        valor_recebido: 0,
        troco: 0,
        data: today,
        user: user.userid,
      };
      store.payments.push(payment);

      debt.valor = Math.max(0, round2(debt.valor - totalPaid));
      saveStore(store);

      res.json({
        debt,
        payment,
        message: 'Pagamento registado com sucesso!',
      });
    }
  );

  router.post(
    '/devida/:invoiceId/finalize',
    requireRoles(LIQUIDATE_ROLES),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const invoiceId = Number(req.params.invoiceId);
      const store = loadStore();

      const debt = [...store.debts]
        .filter((d) => d.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id)[0];
      const invoice = store.invoices.find((i) => i.invoice_id === invoiceId);
      if (!debt || !invoice) {
        res.status(404).json({ error: 'Dívida não encontrada.' });
        return;
      }

      if (debt.valor > 0.01) {
        res.status(400).json({ error: 'Liquide o valor restante antes de finalizar a dívida.' });
        return;
      }

      debt.estado = 1;
      saveStore(store);

      const details = store.invoiceDetails.filter((d) => d.invoice_id === invoiceId);
      const ivaTotal = round2(details.reduce((acc, d) => acc + d.t_iva, 0));

      const invoicePayments = [...store.payments]
        .filter((p) => p.id_invoice === invoiceId)
        .sort((a, b) => b.id - a.id);
      const summaryPayment =
        invoicePayments.length === 0
          ? null
          : invoicePayments.length === 1
          ? invoicePayments[0]
          : {
              ...invoicePayments[0],
              cash: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.cash), 0)),
              mpesa: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.mpesa), 0)),
              emola: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.emola), 0)),
              pos: round2(invoicePayments.reduce((acc, p) => acc + Math.max(0, p.pos), 0)),
              valor_recebido: round2(
                invoicePayments.reduce((acc, p) => acc + Math.max(0, p.valor_recebido), 0)
              ),
            };

      const receipt: ReceiptPayload = {
        kind: 'divida',
        empresa: store.empresa,
        operatorName: user.username,
        issuedAt: `${getMaputoToday()} ${getMaputoTime()}`,
        invoice,
        clientName: getClientNameForInvoice(store, invoiceId, invoice.mesa),
        details,
        ivaTotal,
        debt,
        payment: summaryPayment,
      };

      res.json({ debt, receipt });
    }
  );

  // --------------------------------------------------------------------------
  // 7. Ajuste / Quebra de Stock (ajust_list.php)
  // --------------------------------------------------------------------------
  router.get('/ajustes', (_req, res) => {
    const store = loadStore();
    const today = getMaputoToday();

    const products = [...store.products].sort((a, b) => b.pid - a.pid);
    const breakages: QuebraStockViewRow[] = store.breakages
      .filter((b) => b.data === today)
      .sort((a, b) => b.id - a.id)
      .map((b) => {
        const prod = store.products.find((p) => p.pid === b.id_produto);
        const usr = store.users.find((u) => u.userid === b.id_user);
        return {
          ...b,
          product_name: prod ? prod.pname : `Produto #${b.id_produto}`,
          product_category: prod ? prod.pcategory : '—',
          user_name: usr ? usr.username : `User #${b.id_user}`,
          remaining: Math.max(0, round2(b.stock_anterior - b.stock_quebra)),
        };
      });

    const payload: AjustesResponse = {
      today,
      products,
      breakages,
    };
    res.json(payload);
  });

  router.post('/ajustes', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();

    const productId = Number(req.body?.productId);
    const qtyBreak = Number(req.body?.stockQuebra);
    const prod = store.products.find((p) => p.pid === productId);

    if (!prod) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    if (prod.pstock <= 0) {
      res.status(400).json({ error: 'Não é possível registar quebra para produto sem stock.' });
      return;
    }
    if (!Number.isFinite(qtyBreak) || qtyBreak <= 0) {
      res.status(400).json({ error: 'Todos os campos são obrigatórios e a quebra deve ser positiva.' });
      return;
    }
    if (qtyBreak > prod.pstock) {
      res.status(400).json({
        error: 'A quantidade de quebra não pode ser maior que o estoque atual.',
      });
      return;
    }

    const record: QuebraStockRecord = {
      id: store.nextIds.breakage++,
      id_produto: prod.pid,
      stock_anterior: prod.pstock,
      stock_quebra: qtyBreak,
      id_user: user.userid,
      data: getMaputoToday(),
    };
    store.breakages.push(record);
    prod.pstock = Math.max(0, round2(prod.pstock - qtyBreak));
    saveStore(store);

    res.status(201).json({
      record,
      product: prod,
      message: 'Obrigado, Quebra registada com sucesso!',
    });
  });

  // --------------------------------------------------------------------------
  // 8. Preferências Pessoais do Atendente (config_atendente.php)
  // --------------------------------------------------------------------------
  router.get('/prefs', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const prefs = store.attendantPrefsByUser[req.authUser!.userid] ?? {
      ...DEFAULT_ATTENDANT_PREFS,
    };
    res.json({ prefs });
  });

  router.put('/prefs', (req: AuthenticatedRequest, res) => {
    const store = loadStore();
    const action = req.body?.action;
    const nextPrefs =
      action === 'reset'
        ? { ...DEFAULT_ATTENDANT_PREFS }
        : sanitizePrefs(req.body?.prefs ?? req.body);

    store.attendantPrefsByUser[req.authUser!.userid] = nextPrefs;
    saveStore(store);
    res.json({ ok: true, prefs: nextPrefs });
  });

  // --------------------------------------------------------------------------
  // 9. Folhas de Impressão / PDF do Caixa (abertura_fecho.php, fecho_dia.php)
  // --------------------------------------------------------------------------
  router.get('/fecho-sheet/:id', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const refId = Math.max(0, Number(req.params.id) || 0);
    const store = loadStore();

    if (refId > 0) {
      const target = store.caixas.find((c) => c.id === refId);
      if (!target) {
        res.status(404).json({ error: 'Registo de caixa não encontrado.' });
        return;
      }
      const isElevated = user.role === 'admin' || user.role === 'dev' || user.role === 'gestor';
      if (!isElevated && target.id_user !== user.userid) {
        res.status(403).json({ error: 'Sem permissão para visualizar este turno.' });
        return;
      }
    }

    const sheet = buildAberturaFechoSheet(store, refId, user.userid);
    if (!sheet) {
      res.status(404).json({ error: 'Registo de caixa não encontrado.' });
      return;
    }
    res.json(sheet);
  });

  router.get('/fecho-dia', (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = loadStore();
    const isIso = (v: unknown): v is string =>
      typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
    const today = getMaputoToday();
    const dia = isIso(req.query.dia) ? req.query.dia.trim() : today;
    const dia2 = isIso(req.query.dia2) ? req.query.dia2.trim() : dia;

    const isElevated = user.role === 'admin' || user.role === 'dev' || user.role === 'gestor';
    const scopeAll = req.query.scope === 'all' && isElevated;
    const reqUser = Number(req.query.user);
    const userFilter =
      isElevated && Number.isFinite(reqUser) && reqUser > 0
        ? reqUser
        : scopeAll
        ? null
        : user.userid;

    const report = buildFechoDiaReport(store, dia, dia2, userFilter);
    res.json(report);
  });

  return router;
}
