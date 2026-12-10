import fs from 'fs';
import path from 'path';
import type {
  ArmazemProductRecord,
  AttendantPrefs,
  CaixaRecord,
  CategoryRecord,
  ClientOrderDetalhe,
  ControlPaymentRecord,
  DevidaRecord,
  EmpresaInfo,
  EntradaStockRecord,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FornecedorRecord,
  InventarioItemRecord,
  InventarioRecord,
  InvoiceDetailRecord,
  InvoiceRecord,
  IvaOption,
  MesaRecord,
  ProductRecord,
  QuebraStockRecord,
  SafeUser,
  SqlTableSummary,
  TransferHistoryRecord,
  UserRole,
} from '../../src/types/siva.ts';
import {
  getInitialConnectionSettings,
  type StoredConnectionSettings,
} from '../config/dbConfig.ts';
import { readInitialLicenseRaw } from './license.ts';
import { parseVisorSqlSeed } from './sqlSeed.ts';

export interface StoredUserRecord {
  userid: number;
  username: string;
  useremail: string;
  role: UserRole;
  passwordHash: string | null;
  active: boolean;
  lastLoginAt: string | null;
}

export interface SivaStoreData {
  empresa: EmpresaInfo;
  users: StoredUserRecord[];
  connection: StoredConnectionSettings;
  licenseRaw: string | null;
  licenseAdminPasscodeHash: string | null;
  tables: SqlTableSummary[];
  sqlSourcePresent: boolean;
  // POS / Caixa & Gestor domain data (tbl_*)
  categories: CategoryRecord[];
  mesas: MesaRecord[];
  products: ProductRecord[];
  armazem: ArmazemProductRecord[];
  fornecedores: FornecedorRecord[];
  ivaOptions: IvaOption[];
  entradas: EntradaStockRecord[];
  transferHistory: TransferHistoryRecord[];
  caixas: CaixaRecord[];
  clientOrders: ClientOrderDetalhe[];
  invoices: InvoiceRecord[];
  invoiceDetails: InvoiceDetailRecord[];
  payments: ControlPaymentRecord[];
  debts: DevidaRecord[];
  breakages: QuebraStockRecord[];
  expenseCategories: ExpenseCategoryRecord[];
  expenses: ExpenseRecord[];
  inventarios: InventarioRecord[];
  inventarioItems: InventarioItemRecord[];
  attendantPrefsByUser: Record<number, AttendantPrefs>;
  nextIds: {
    caixa: number;
    invoice: number;
    invoiceDetail: number;
    clientOrder: number;
    payment: number;
    devida: number;
    breakage: number;
    armazem: number;
    product: number;
    category: number;
    mesa: number;
    fornecedor: number;
    entrada: number;
    transfer: number;
    expenseCategory: number;
    expense: number;
    inventario: number;
    inventarioItem: number;
  };
}

export const DEFAULT_ATTENDANT_PREFS: AttendantPrefs = {
  theme: 'light',
  auto_refresh: 15,
  default_filter: 'all',
  comfort_scale: 'normal',
  default_unit: 'un',
  sound_feedback: 1,
  confirm_remove: 0,
};

function defaultExpenseCategories(): ExpenseCategoryRecord[] {
  return [
    { id: 1, name: 'Salários e Subsídios', description: 'Folha salarial da equipa' },
    { id: 2, name: 'Energia e Água', description: 'EDM, FIPAG e serviços básicos' },
    { id: 3, name: 'Renda e Condomínio', description: 'Aluguer do espaço comercial' },
    { id: 4, name: 'Compras e Reposição', description: 'Compras operacionais e insumos' },
    { id: 5, name: 'Manutenção', description: 'Reparações e equipamentos' },
    { id: 6, name: 'Diversos', description: 'Outras despesas administrativas' },
  ];
}

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'siva-db.json');

let cachedStore: SivaStoreData | null = null;

function mergeByKey<T>(
  existing: T[] | undefined,
  seeded: T[],
  keyFn: (item: T) => number
): T[] {
  const base = Array.isArray(existing) ? [...existing] : [];
  const seen = new Set(base.map(keyFn));
  for (const row of seeded) {
    const k = keyFn(row);
    if (!seen.has(k)) {
      base.push(row);
      seen.add(k);
    }
  }
  return base;
}

function createInitialStore(): SivaStoreData {
  const seed = parseVisorSqlSeed();
  const initialLicense = readInitialLicenseRaw();
  const defaultExpCats = defaultExpenseCategories();

  return {
    empresa: seed.empresa,
    users: seed.users.map((u) => ({
      userid: u.userid,
      username: u.username,
      useremail: u.useremail,
      role: u.role,
      passwordHash: null,
      active: true,
      lastLoginAt: null,
    })),
    connection: getInitialConnectionSettings(),
    licenseRaw: initialLicense,
    licenseAdminPasscodeHash: null,
    tables: seed.tables,
    sqlSourcePresent: seed.sqlPresent,
    categories: seed.categories,
    mesas: seed.mesas,
    products: seed.products,
    armazem: seed.armazem,
    fornecedores: seed.fornecedores,
    ivaOptions: seed.ivaOptions,
    entradas: seed.entradas,
    transferHistory: seed.transferHistory,
    caixas: seed.seededCaixas,
    clientOrders: seed.seededClientOrders,
    invoices: seed.seededInvoices,
    invoiceDetails: seed.seededInvoiceDetails,
    payments: seed.seededPayments,
    debts: seed.seededDebts,
    breakages: [],
    expenseCategories: defaultExpCats,
    expenses: [],
    inventarios: [],
    inventarioItems: [],
    attendantPrefsByUser: {},
    nextIds: {
      caixa: seed.maxIds.caixa + 1,
      invoice: seed.maxIds.invoice + 1,
      invoiceDetail: seed.maxIds.invoiceDetail + 1,
      clientOrder: seed.maxIds.clientOrder + 1,
      payment: seed.maxIds.payment + 1,
      devida: seed.maxIds.devida + 1,
      breakage: 1,
      armazem: seed.maxIds.armazem + 1,
      product: seed.maxIds.product + 1,
      category: seed.maxIds.category + 1,
      mesa: seed.maxIds.mesa + 1,
      fornecedor: seed.maxIds.fornecedor + 1,
      entrada: seed.maxIds.entrada + 1,
      transfer: seed.maxIds.transfer + 1,
      expenseCategory: defaultExpCats.length + 1,
      expense: 1,
      inventario: 1,
      inventarioItem: 1,
    },
  };
}

function hydrateExistingStore(parsed: Partial<SivaStoreData>): {
  store: SivaStoreData;
  needsPersist: boolean;
} {
  const needsGestorMigration =
    !Array.isArray(parsed.armazem) ||
    !Array.isArray(parsed.fornecedores) ||
    !Array.isArray(parsed.ivaOptions) ||
    !Array.isArray(parsed.entradas) ||
    !Array.isArray(parsed.transferHistory) ||
    !Array.isArray(parsed.expenseCategories) ||
    !Array.isArray(parsed.expenses) ||
    !Array.isArray(parsed.inventarios) ||
    !Array.isArray(parsed.inventarioItems) ||
    !parsed.nextIds ||
    typeof parsed.nextIds.armazem !== 'number' ||
    typeof parsed.nextIds.inventario !== 'number';

  const needsPosSeed =
    !Array.isArray(parsed.mesas) || !Array.isArray(parsed.products) || !parsed.nextIds;

  const seed = needsGestorMigration || needsPosSeed ? parseVisorSqlSeed() : null;

  const invoices = seed
    ? mergeByKey(parsed.invoices, seed.seededInvoices, (r) => r.invoice_id)
    : parsed.invoices ?? [];
  const invoiceDetails = seed
    ? mergeByKey(parsed.invoiceDetails, seed.seededInvoiceDetails, (r) => r.id)
    : parsed.invoiceDetails ?? [];
  const payments = seed
    ? mergeByKey(parsed.payments, seed.seededPayments, (r) => r.id)
    : parsed.payments ?? [];
  const caixas = seed
    ? mergeByKey(parsed.caixas, seed.seededCaixas, (r) => r.id)
    : parsed.caixas ?? [];
  const debts = seed
    ? mergeByKey(parsed.debts, seed.seededDebts, (r) => r.id)
    : parsed.debts ?? [];
  const clientOrders = seed
    ? mergeByKey(parsed.clientOrders, seed.seededClientOrders, (r) => r.id)
    : parsed.clientOrders ?? [];

  const categories = Array.isArray(parsed.categories)
    ? parsed.categories
    : seed?.categories ?? [];
  const mesas = Array.isArray(parsed.mesas) ? parsed.mesas : seed?.mesas ?? [];
  const products = Array.isArray(parsed.products) ? parsed.products : seed?.products ?? [];
  const armazem = Array.isArray(parsed.armazem) ? parsed.armazem : seed?.armazem ?? [];
  const fornecedores = Array.isArray(parsed.fornecedores)
    ? parsed.fornecedores
    : seed?.fornecedores ?? [];
  const ivaOptions = Array.isArray(parsed.ivaOptions)
    ? parsed.ivaOptions
    : seed?.ivaOptions ?? [
        { id: 1, iva: 'Iva', valor: 0.17 },
        { id: 2, iva: 'Sem iva', valor: 0 },
      ];
  const entradas = Array.isArray(parsed.entradas) ? parsed.entradas : seed?.entradas ?? [];
  const transferHistory = Array.isArray(parsed.transferHistory)
    ? parsed.transferHistory
    : seed?.transferHistory ?? [];
  const expenseCategories =
    Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length > 0
      ? parsed.expenseCategories
      : defaultExpenseCategories();
  const expenses = Array.isArray(parsed.expenses) ? parsed.expenses : [];
  const inventarios = Array.isArray(parsed.inventarios) ? parsed.inventarios : [];
  const inventarioItems = Array.isArray(parsed.inventarioItems) ? parsed.inventarioItems : [];
  const breakages = Array.isArray(parsed.breakages) ? parsed.breakages : [];

  const maxOf = <T>(arr: T[], fn: (item: T) => number) =>
    arr.reduce((acc, item) => Math.max(acc, fn(item)), 0);

  const prevNext = parsed.nextIds as Partial<SivaStoreData['nextIds']> | undefined;

  const store: SivaStoreData = {
    empresa: parsed.empresa!,
    users: parsed.users!,
    connection: parsed.connection!,
    licenseRaw: parsed.licenseRaw ?? null,
    licenseAdminPasscodeHash:
      typeof parsed.licenseAdminPasscodeHash === 'string' ? parsed.licenseAdminPasscodeHash : null,
    tables: Array.isArray(parsed.tables) ? parsed.tables : seed?.tables ?? [],
    sqlSourcePresent: Boolean(parsed.sqlSourcePresent),
    categories,
    mesas,
    products,
    armazem,
    fornecedores,
    ivaOptions,
    entradas,
    transferHistory,
    caixas,
    clientOrders,
    invoices,
    invoiceDetails,
    payments,
    debts,
    breakages,
    expenseCategories,
    expenses,
    inventarios,
    inventarioItems,
    attendantPrefsByUser:
      parsed.attendantPrefsByUser && typeof parsed.attendantPrefsByUser === 'object'
        ? parsed.attendantPrefsByUser
        : {},
    nextIds: {
      caixa: Math.max(prevNext?.caixa ?? 1, (seed?.maxIds.caixa ?? 0) + 1, maxOf(caixas, (c) => c.id) + 1),
      invoice: Math.max(prevNext?.invoice ?? 1, (seed?.maxIds.invoice ?? 0) + 1, maxOf(invoices, (i) => i.invoice_id) + 1),
      invoiceDetail: Math.max(prevNext?.invoiceDetail ?? 1, (seed?.maxIds.invoiceDetail ?? 0) + 1, maxOf(invoiceDetails, (d) => d.id) + 1),
      clientOrder: Math.max(prevNext?.clientOrder ?? 1, (seed?.maxIds.clientOrder ?? 0) + 1, maxOf(clientOrders, (o) => o.id) + 1),
      payment: Math.max(prevNext?.payment ?? 1, (seed?.maxIds.payment ?? 0) + 1, maxOf(payments, (p) => p.id) + 1),
      devida: Math.max(prevNext?.devida ?? 1, (seed?.maxIds.devida ?? 0) + 1, maxOf(debts, (d) => d.id) + 1),
      breakage: Math.max(prevNext?.breakage ?? 1, maxOf(breakages, (b) => b.id) + 1),
      armazem: Math.max(prevNext?.armazem ?? 1, (seed?.maxIds.armazem ?? 0) + 1, maxOf(armazem, (a) => a.pid) + 1),
      product: Math.max(prevNext?.product ?? 1, (seed?.maxIds.product ?? 0) + 1, maxOf(products, (p) => p.pid) + 1),
      category: Math.max(prevNext?.category ?? 1, (seed?.maxIds.category ?? 0) + 1, maxOf(categories, (c) => c.catid) + 1),
      mesa: Math.max(prevNext?.mesa ?? 1, (seed?.maxIds.mesa ?? 0) + 1, maxOf(mesas, (m) => m.id) + 1),
      fornecedor: Math.max(prevNext?.fornecedor ?? 1, (seed?.maxIds.fornecedor ?? 0) + 1, maxOf(fornecedores, (f) => f.id) + 1),
      entrada: Math.max(prevNext?.entrada ?? 1, (seed?.maxIds.entrada ?? 0) + 1, maxOf(entradas, (e) => e.id) + 1),
      transfer: Math.max(prevNext?.transfer ?? 1, (seed?.maxIds.transfer ?? 0) + 1, maxOf(transferHistory, (t) => t.id) + 1),
      expenseCategory: Math.max(prevNext?.expenseCategory ?? 1, maxOf(expenseCategories, (e) => e.id) + 1),
      expense: Math.max(prevNext?.expense ?? 1, maxOf(expenses, (e) => e.id) + 1),
      inventario: Math.max(prevNext?.inventario ?? 1, maxOf(inventarios, (i) => i.id) + 1),
      inventarioItem: Math.max(prevNext?.inventarioItem ?? 1, maxOf(inventarioItems, (i) => i.id) + 1),
    },
  };

  return { store, needsPersist: needsGestorMigration || needsPosSeed };
}

export function loadStore(): SivaStoreData {
  if (cachedStore) {
    return cachedStore;
  }

  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SivaStoreData>;
      if (parsed && parsed.empresa && Array.isArray(parsed.users) && parsed.connection) {
        const { store, needsPersist } = hydrateExistingStore(parsed);
        if (needsPersist) {
          saveStore(store);
        } else {
          cachedStore = store;
        }
        return cachedStore!;
      }
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }

  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

export function saveStore(data: SivaStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = path.resolve(DATA_DIR, `siva-db.${process.pid}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
  cachedStore = data;
}

export function toSafeUser(user: StoredUserRecord): SafeUser {
  return {
    userid: user.userid,
    username: user.username,
    useremail: user.useremail,
    role: user.role,
    hasPassword: Boolean(user.passwordHash),
    active: user.active,
    lastLoginAt: user.lastLoginAt,
  };
}
