export type UserRole = 'admin' | 'dev' | 'gestor' | 'Caixa' | 'Balconista';

export type BusinessMode = 1 | 2 | 3; // 1 = Restaurante, 2 = Ponto de Venda, 3 = Padrão SiVA

export type ConnectionDriver = 'local-sqlite-json' | 'mysql' | 'postgres';

export interface EmpresaInfo {
  id: number;
  nome: string;
  nuit: string;
  contacto: string;
  address: string;
  estadoSistema: 1 | 2; // 1 = ativo, 2 = OUT OF CLOUD / inativo
  businessMode: BusinessMode;
  logoLabel: string;
  supportPhone: string;
  supportEmail: string;
}

export interface SafeUser {
  userid: number;
  username: string;
  useremail: string;
  role: UserRole;
  hasPassword: boolean;
  active: boolean;
  lastLoginAt: string | null;
}

export interface ConnectionProfile {
  driver: ConnectionDriver;
  primary: {
    host: string;
    port: number;
    database: string;
    user: string;
    hasPassword: boolean;
  };
  tdm: {
    host: string;
    database: string;
    user: string;
    hasPassword: boolean;
  };
  useEnvOverride: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | 'untested';
  lastTestLatencyMs: number | null;
  lastTestMessage: string;
}

export interface LicenseInfo {
  valid: boolean;
  expired: boolean;
  expirationDate: string | null;
  daysRemaining: number | null;
  signatureMode: 'hmac-env' | 'format-check';
  envSecretConfigured: boolean;
  maskedKey: string | null;
}

export interface LicenseGenerateResponse {
  licenseKey: string;
  expirationDate: string;
  applied: boolean;
  license: LicenseInfo;
}

export interface SqlTableSummary {
  name: string;
  columns: number;
  seedRows: number;
}

export interface BootstrapResponse {
  requiresAdminSetup: boolean;
  envPasscodeConfigured: boolean;
  licenseGeneratorPasscodeConfigured?: boolean;
  empresa: EmpresaInfo;
  license: LicenseInfo;
  connectionStatus: 'connected' | 'degraded';
}

export interface AuthSessionResponse {
  token: string;
  user: SafeUser;
  targetModule: string;
  permissions: {
    canAccessAdminPanel: boolean;
    canAccessDevPanel: boolean;
    canAccessPos: boolean;
    reportVisibilityRatio: number; // 1 = 100%, 0.3333 = 1/3 (helper.php gestor rule)
  };
}

export interface SystemOverviewResponse {
  empresa: EmpresaInfo;
  connection: ConnectionProfile;
  license: LicenseInfo;
  licenseGeneratorPasscodeConfigured?: boolean;
  tables: SqlTableSummary[];
  users: SafeUser[];
  sqlSourcePresent: boolean;
  activeSessionUser: SafeUser;
  permissions: AuthSessionResponse['permissions'];
}

// ============================================================================
// MÓDULO DO CAIXA / PDV (venda/*)
// ============================================================================

export interface CategoryRecord {
  catid: number;
  category: string;
}

export interface ProductRecord {
  pid: number;
  pname: string;
  pcategory: string;
  purchaseprice: number;
  saleprice: number;
  pstock: number;
  pdescription: string;
  fornecedor: string;
  iva: number;
  codebar: string;
}

export interface MesaRecord {
  id: number;
  cod_mesa: string; // '01'..'20'
  descricao: string;
  status: 0 | 1 | 2; // 0 = livre, 1 = ocupada/a pagar, 2 = reservada
}

export interface CaixaRecord {
  id: number;
  valor_inicial: number;
  valor_final: number;
  id_user: number;
  data: string; // YYYY-MM-DD
  hora: string; // HH:mm:ss
  hora_final: string;
  data_final: string;
  estado: 1 | 2; // 1 = aberto, 2 = fechado
  closed_by: number;
}

export interface ClientOrderDetalhe {
  id: number;
  nome: string;
  id_order: number; // int(cod_mesa) ou 55 (balcao)
  invoice_id: number; // 0 = pendente antes de gravar fatura
}

export interface InvoiceRecord {
  invoice_id: number;
  mesa: string; // '01'..'20' ou '55'
  customer_name: string; // operador ($Nome) conforme diario.php
  order_date: string; // YYYY-MM-DD (data do caixa aberto)
  subtotal: number;
  total: number;
  user: number; // userid
}

export interface InvoiceDetailRecord {
  id: number;
  invoice_id: number;
  product_id: number;
  product_name: string;
  qty: number;
  price: number;
  total: number;
  t_iva: number;
  order_date: string;
}

export interface ControlPaymentRecord {
  id: number;
  id_invoice: number;
  mpesa: number;
  emola: number;
  cash: number;
  pos: number;
  valor_recebido: number;
  troco: number;
  data: string;
  user: number;
}

export interface DevidaRecord {
  id: number;
  id_invoice: number;
  celular: number;
  valor: number;
  data: string;
  estado: 0 | 1; // 0 = não paga, 1 = paga / liquidada
  user: number;
}

export interface QuebraStockRecord {
  id: number;
  id_produto: number;
  stock_anterior: number;
  stock_quebra: number;
  id_user: number;
  data: string;
}

export interface AttendantPrefs {
  theme: 'light' | 'dark';
  auto_refresh: 0 | 15 | 30 | 60;
  default_filter: 'all' | '1' | '0';
  comfort_scale: 'normal' | 'large';
  default_unit: 'un' | 'kg';
  sound_feedback: 0 | 1;
  confirm_remove: 0 | 1;
}

export interface MesaDashboardItem extends MesaRecord {
  activeInvoiceId: number | null;
  clientName: string | null;
  activeTotal: number | null;
  activeOrderDate: string | null;
}

export interface CaixaDashboardResponse {
  caixaAberto: CaixaRecord | null;
  dataCaixa: string;
  dayTotal: number;
  daySalesCount: number;
  occupiedCount: number;
  totalMesas: number;
  mesas: MesaDashboardItem[];
  prefs: AttendantPrefs;
}

export interface OrderCartLine {
  product_id: number;
  product_name: string;
  qty: number;
  price: number;
  total: number;
  t_iva: number;
  unit?: 'un' | 'kg';
}

export interface OrderContextResponse {
  invoice: InvoiceRecord | null;
  details: InvoiceDetailRecord[];
  mesa: string;
  mesaStatus: 0 | 1 | 2;
  clientName: string;
  dataCaixa: string;
  ivaTotal: number;
  payment: ControlPaymentRecord | null;
  debt: DevidaRecord | null;
}

export interface DiarioInvoiceRow {
  invoice_id: number;
  customer_name: string;
  mesa: string;
  client_name: string;
  order_date: string;
  subtotal: number;
  total: number;
  debtStatus: 'paid' | 'unpaid' | 'none';
  debtAmount: number;
  debtId: number | null;
  needsRestore: boolean;
  paymentSummary: {
    cash: number;
    mpesa: number;
    emola: number;
    pos: number;
  };
}

export interface DiarioResponse {
  selectedDate: string;
  dataCaixa: string;
  salesCount: number;
  subtotalTotal: number;
  totalComIva: number;
  cashTotal: number;
  mpesaTotal: number;
  emolaTotal: number;
  posTotal: number;
  totalMeios: number;
  dividaTotal: number;
  visibilityRatio: number;
  invoices: DiarioInvoiceRow[];
}

export interface DevedorRow {
  id: number;
  id_invoice: number;
  operatorName: string;
  mesa: string;
  clientName: string;
  celular: number;
  data: string;
  valor: number;
  estado: 0 | 1;
}

export interface DevedoresResponse {
  selectedDate: string | null;
  totalOpenDebt: number;
  canLiquidate: boolean;
  items: DevedorRow[];
  empresa?: EmpresaInfo;
}

export interface ControlDevidaDetailResponse {
  debt: DevidaRecord;
  invoice: InvoiceRecord;
  clientName: string;
  details: InvoiceDetailRecord[];
  payments: ControlPaymentRecord[];
}

export interface QuebraStockViewRow extends QuebraStockRecord {
  product_name: string;
  product_category: string;
  user_name: string;
  remaining: number;
}

export interface AjustesResponse {
  today: string;
  products: ProductRecord[];
  breakages: QuebraStockViewRow[];
}

export interface ReceiptPayload {
  kind: 'venda' | 'conta' | 'divida' | 'fecho';
  empresa: EmpresaInfo;
  operatorName: string;
  issuedAt: string;
  invoice?: InvoiceRecord;
  clientName?: string;
  details?: InvoiceDetailRecord[];
  ivaTotal?: number;
  payment?: ControlPaymentRecord | null;
  debt?: DevidaRecord | null;
  caixa?: CaixaRecord;
  fechoStats?: {
    salesCount: number;
    subtotalTotal: number;
    totalComIva: number;
    cashTotal: number;
    mpesaTotal: number;
    emolaTotal: number;
    posTotal: number;
    dividaTotal: number;
  };
}

// ============================================================================
// MÓDULO DO GESTOR / ADMINISTRAÇÃO
// ============================================================================

export interface ArmazemProductRecord {
  pid: number;
  pname: string;
  pcategory: string;
  purchaseprice: number;
  saleprice: number;
  pstock: number;
  fornecedor: string;
  status: number;
}

export interface TransferHistoryRecord {
  id: number;
  product_id: string; // 5-digit zero-padded pid
  quantity: number;
  date_transfer: string; // YYYY-MM-DD
}

export interface EntradaStockRecord {
  id: number;
  idproduto: number;
  quantidade: number;
  qtd_anterior: number;
  produto: string;
  data: string; // YYYY-MM-DD
  ajust: string;
  data_ajust: string; // YYYY-MM-DD
}

export interface FornecedorRecord {
  id: number;
  marca: string;
  produto: string;
}

export interface IvaOption {
  id: number;
  iva: string;
  valor: number;
}

export interface ExpenseCategoryRecord {
  id: number;
  name: string;
  description: string;
}

export interface ExpenseRecord {
  id: number;
  category_id: number;
  description: string;
  amount: number;
  due_date: string; // YYYY-MM-DD
  paid: 0 | 1;
  payment_date: string | null;
}

export type InventarioTipo = 'produtos' | 'cozinha' | 'bens';

export interface InventarioRecord {
  id: number;
  tipo: InventarioTipo;
  numero: number;
  status: 'aberto' | 'fechado';
  data_inicio: string; // YYYY-MM-DD HH:mm:ss
  data_fim: string | null;
  total_quebra_valor: number;
  total_dif_valor: number;
  perda_total_valor: number;
  user_id: number;
}

export interface InventarioItemRecord {
  id: number;
  inventario_id: number;
  product_id: number;
  pname: string;
  pcategory: string;
  qtd_sistema: number;
  qtd_fisica: number | null;
  qtd_quebra_registada: number;
  custo_unitario: number;
  diferenca_ajustada: number;
}

export interface GestorDashboardResponse {
  kpis: {
    total_user: number;
    stock_0: number;
    total_compras: number;
    total_order: number;
    net_total: number;
    total_produto: number;
    total_stock: number;
    total_vendas: number;
    total_devedores: number;
  };
  chartPeriodLabel: string;
  revenueByDate: {
    order_date: string;
    total: number;
  }[];
  topSelling: {
    product_id: number;
    product_name: string;
    q: number;
    price: number;
    total: number;
  }[];
  recentOrders: {
    invoice_id: number;
    customer_name: string;
    order_date: string;
    total: number;
    mesa: string;
    client_name: string;
  }[];
}

export interface TransferHistoryRow {
  product_id: string;
  pname: string;
  date_transfer: string;
  total_quantity: number;
  stock_inicial: number;
  stock_final: number;
}

export interface DiariobarReportResponse {
  date_1: string;
  total: number;
  subtotal: number;
  cash_total: number;
  mpesa_total: number;
  emola_total: number;
  pos_total: number;
  invoices: (InvoiceRecord & { client_name: string })[];
}

export interface PeriodicReportResponse {
  date_1: string;
  date_2: string;
  isGestorFiltered: boolean;
  total_real: number;
  soma_amostra: number;
  proporcao: number;
  total_orders: number;
  subtotal: number;
  total: number;
  cash_total: number;
  mpesa_total: number;
  emola_total: number;
  pos_total: number;
  invoices: (InvoiceRecord & { client_name: string })[];
}

export interface DiarioVendasRow {
  product_id: number;
  product_name: string;
  pcategory: string;
  price: number;
  q: number;
  total: number;
  stock_atual: number;
}

export interface PeriodicoVendasRow {
  product_id: number;
  product_name: string;
  q: number;
  price: number;
  total: number;
  pcategory: string;
  pstock: number;
}

export interface PeriodicoVendasResponse {
  date_1: string;
  date_2: string;
  isGestorFiltered: boolean;
  total_real: number;
  soma_amostra: number;
  items: PeriodicoVendasRow[];
  total_sum: number;
}

export interface FinanceiroDreResponse {
  date_1: string;
  date_2: string;
  total_receitas: number;
  cmv: number;
  lucro_bruto: number;
  total_despesas: number;
  margem_liquida: number;
  despesas_detalhes: (ExpenseRecord & { category_name: string })[];
}

export interface FechoCaixaReportRow {
  id: number;
  id_user: number;
  closed_by: number;
  username: string;
  closed_by_name: string;
  data: string;
  hora: string;
  data_final: string;
  hora_final: string;
  valor_inicial: number;
  valor_final: number;
  products: {
    product_name: string;
    total_qty: number;
    unit_price: number;
    total_sales: number;
  }[];
  total_produtos_valor: number;
}

export interface AcessoUserReportResponse {
  userId: number | null;
  username: string;
  date_1: string;
  date_2: string;
  caixa: CaixaRecord | null;
  invoices: (InvoiceRecord & { client_name: string })[];
  total_vendas: number;
  caixa_users: { userid: number; username: string; useremail: string }[];
}

export interface InventarioDetailResponse {
  inventario: InventarioRecord;
  items: InventarioItemRecord[];
  userName: string;
}

// ============================================================================
// RELATÓRIOS DE IMPRESSÃO / PDF (abertura_fecho, fecho_dia, diario_bar, etc.)
// ============================================================================

export interface AberturaFechoSheetData {
  empresa: EmpresaInfo;
  caixa_id: number;
  operador_nome: string;
  estado_caixa: 1 | 2;
  data_abertura: string;
  hora_abertura: string;
  data_fecho: string;
  hora_fecho: string;
  valor_inicial: number;
  valor_final_db: number;
  num_faturas: number;
  subtotal_faturas: number;
  total_faturas: number;
  cash_total: number;
  mpesa_total: number;
  emola_total: number;
  pos_total: number;
  divida_total: number;
  total_meios: number;
  total_gaveta: number;
  emitido_em: string;
  detalhes_faturas: {
    invoice_id: number;
    order_date: string;
    mesa: string;
    total: number;
    cash: number;
    mpesa: number;
    emola: number;
    pos: number;
    divida: number;
  }[];
}

export interface FechoDiaReportData {
  empresa: EmpresaInfo;
  dia: string;
  dia2: string;
  periodo_label: string;
  operador_nome: string;
  emitido_em: string;
  num_faturas: number;
  subtotal_faturas: number;
  total_faturas: number;
  divida_total: number;
  cash_total: number;
  mpesa_total: number;
  emola_total: number;
  pos_total: number;
  total_meios: number;
  detalhes_faturas: {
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
}

export interface DiarioStockReportData {
  empresa: EmpresaInfo;
  data: string;
  emitido_em: string;
  rows: {
    pid: number;
    pname: string;
    stock_inicial: number;
    entrada: number;
    saida: number;
    ajuste: number;
    stock_final: number;
    saleprice: number;
    valor_total: number;
    t_iva: number;
  }[];
  summary: {
    mercadoria_anterior: number;
    stock_ant: number;
    total_itens_vendidos: number;
    total_iva: number;
    total_vendido: number;
    total_vendido_liquido: number;
    total_divida: number;
    stock_total_actual: number;
    mercadoria_actual: number;
  };
}

export interface DiarioMargensReportData {
  empresa: EmpresaInfo;
  data: string;
  emitido_em: string;
  rows: {
    pid: number;
    pname: string;
    purchaseprice: number;
    saleprice: number;
    qty: number;
    venda: number;
    margem: number;
  }[];
  totals: {
    sum_purchaseprice: number;
    sum_saleprice: number;
    sum_qty: number;
    net_total: number;
    net_lucros: number;
  };
}

export interface PeriodicoStockReportData {
  empresa: EmpresaInfo;
  data1: string;
  data2: string;
  is_gestor: boolean;
  emitido_em: string;
  rows: {
    pid: number;
    pname: string;
    stock_inicial: number;
    entrada: number;
    saida: number;
    ajuste: number;
    stock_final: number;
    purchaseprice: number;
    saleprice: number;
    valor_total_saida: number;
    iva_prod: number;
  }[];
  totals: {
    total_saida_valor: number;
    total_iva: number;
    total_divida: number;
    valor_total_em_stock: number;
  };
}

export interface PeriodicoVendasDetalhadoData {
  empresa: EmpresaInfo;
  data1: string;
  data2: string;
  is_gestor: boolean;
  emitido_em: string;
  rows: {
    pname: string;
    preco_compra_unitario: number;
    total_compra: number;
    preco_venda_unitario: number;
    qty: number;
    total_venda: number;
    margem: number;
  }[];
  totals: {
    net_total_compras: number;
    total_compra_sum: number;
    net_total_vendas: number;
    net_qtd_vendidas: number;
    net_total: number;
    net_total_lucros: number;
  };
}

export interface FechoUsuarioReportData {
  empresa: EmpresaInfo;
  data1: string;
  data2: string;
  operador_nome: string;
  emitido_em: string;
  caixa: CaixaRecord | null;
  rows: {
    product_name: string;
    price: number;
    qty: number;
    total: number;
  }[];
  total_geral: number;
}
