import fs from 'fs';
import path from 'path';
import type {
  ArmazemProductRecord,
  CaixaRecord,
  CategoryRecord,
  ClientOrderDetalhe,
  ControlPaymentRecord,
  DevidaRecord,
  EmpresaInfo,
  EntradaStockRecord,
  FornecedorRecord,
  InvoiceDetailRecord,
  InvoiceRecord,
  IvaOption,
  MesaRecord,
  ProductRecord,
  SqlTableSummary,
  TransferHistoryRecord,
  UserRole,
} from '../../src/types/siva.ts';

const ROOT_DIR = process.cwd();
const SQL_FILE = path.resolve(ROOT_DIR, 'public/assets/aistudio/visor_8386fd8d.sql');

export interface SeededUser {
  userid: number;
  username: string;
  useremail: string;
  role: UserRole;
}

export interface ParsedSqlSeed {
  sqlPresent: boolean;
  empresa: EmpresaInfo;
  users: SeededUser[];
  tables: SqlTableSummary[];
  categories: CategoryRecord[];
  mesas: MesaRecord[];
  products: ProductRecord[];
  armazem: ArmazemProductRecord[];
  fornecedores: FornecedorRecord[];
  ivaOptions: IvaOption[];
  entradas: EntradaStockRecord[];
  transferHistory: TransferHistoryRecord[];
  seededCaixas: CaixaRecord[];
  seededDebts: DevidaRecord[];
  seededInvoices: InvoiceRecord[];
  seededInvoiceDetails: InvoiceDetailRecord[];
  seededPayments: ControlPaymentRecord[];
  seededClientOrders: ClientOrderDetalhe[];
  maxIds: {
    caixa: number;
    invoice: number;
    invoiceDetail: number;
    clientOrder: number;
    payment: number;
    devida: number;
    armazem: number;
    product: number;
    category: number;
    mesa: number;
    fornecedor: number;
    entrada: number;
    transfer: number;
  };
}

function normalizeRole(raw: string): UserRole {
  const lower = raw.trim().toLowerCase();
  if (lower === 'admin') return 'admin';
  if (lower === 'dev') return 'dev';
  if (lower === 'gestor') return 'gestor';
  if (lower === 'balconista') return 'Balconista';
  return 'Caixa';
}

function extractInsertBlocks(content: string, tableName: string): string[] {
  const results: string[] = [];
  const marker = `INSERT INTO \`${tableName}\``;
  let searchFrom = 0;

  while (true) {
    const startIdx = content.indexOf(marker, searchFrom);
    if (startIdx === -1) break;
    const valuesIdx = content.indexOf('VALUES', startIdx);
    if (valuesIdx === -1) break;

    let i = valuesIdx + 'VALUES'.length;
    let inString = false;
    let escaped = false;
    let endIdx = -1;

    while (i < content.length) {
      const ch = content[i];
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === "'") {
        if (inString && content[i + 1] === "'") {
          i += 1;
        } else {
          inString = !inString;
        }
      } else if (ch === ';' && !inString) {
        endIdx = i;
        break;
      }
      i += 1;
    }

    if (endIdx === -1) {
      results.push(content.slice(valuesIdx + 'VALUES'.length));
      break;
    }

    results.push(content.slice(valuesIdx + 'VALUES'.length, endIdx));
    searchFrom = endIdx + 1;
  }

  return results;
}

function parseSqlTuples(valuesBlock: string): string[][] {
  const rows: string[][] = [];
  let i = 0;
  const len = valuesBlock.length;

  while (i < len) {
    if (valuesBlock[i] !== '(') {
      i += 1;
      continue;
    }

    i += 1;
    const fields: string[] = [];
    let current = '';
    let inString = false;
    let escaped = false;

    while (i < len) {
      const ch = valuesBlock[i];
      if (inString) {
        if (escaped) {
          current += ch;
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === "'") {
          if (valuesBlock[i + 1] === "'") {
            current += "'";
            i += 1;
          } else {
            inString = false;
          }
        } else {
          current += ch;
        }
      } else {
        if (ch === "'") {
          inString = true;
        } else if (ch === ',') {
          fields.push(current.trim());
          current = '';
        } else if (ch === ')') {
          fields.push(current.trim());
          rows.push(fields);
          i += 1;
          break;
        } else {
          current += ch;
        }
      }
      i += 1;
    }
  }

  return rows;
}

function unquoteNull(val: string | undefined): string {
  if (!val || val.toUpperCase() === 'NULL') return '';
  return val;
}

function defaultMesas(): MesaRecord[] {
  return Array.from({ length: 20 }, (_, idx) => {
    const num = idx + 1;
    const cod = String(num).padStart(2, '0');
    return {
      id: num,
      cod_mesa: cod,
      descricao: num <= 12 ? `Pedido ${cod}` : '',
      status: 0,
    };
  });
}

function defaultCategories(): CategoryRecord[] {
  return [
    { catid: 1, category: 'Cervejas' },
    { catid: 2, category: 'Sumos' },
    { catid: 3, category: 'Vinhos' },
    { catid: 4, category: 'Whiskey' },
    { catid: 6, category: 'Agua' },
    { catid: 7, category: 'Refrescos' },
    { catid: 10, category: 'Pratos' },
    { catid: 13, category: 'Petiscos' },
  ];
}

function defaultIvaOptions(): IvaOption[] {
  return [
    { id: 1, iva: 'Iva', valor: 0.17 },
    { id: 2, iva: 'Sem iva', valor: 0 },
  ];
}

export function parseVisorSqlSeed(): ParsedSqlSeed {
  const defaultEmpresa: EmpresaInfo = {
    id: 1,
    nome: 'SIVA ERP',
    nuit: '100158957',
    contacto: '841101674/861297513',
    address: 'Milange',
    estadoSistema: 1,
    businessMode: 1,
    logoLabel: 'SiVA',
    supportPhone: '+258 874515502',
    supportEmail: 'suporte@maphezu.com',
  };

  if (!fs.existsSync(SQL_FILE)) {
    return {
      sqlPresent: false,
      empresa: defaultEmpresa,
      users: [{ userid: 1, username: 'Administrador SiVA', useremail: 'admin', role: 'admin' }],
      tables: [],
      categories: defaultCategories(),
      mesas: defaultMesas(),
      products: [],
      armazem: [],
      fornecedores: [],
      ivaOptions: defaultIvaOptions(),
      entradas: [],
      transferHistory: [],
      seededCaixas: [],
      seededDebts: [],
      seededInvoices: [],
      seededInvoiceDetails: [],
      seededPayments: [],
      seededClientOrders: [],
      maxIds: {
        caixa: 1,
        invoice: 1,
        invoiceDetail: 1,
        clientOrder: 1,
        payment: 1,
        devida: 1,
        armazem: 1,
        product: 1,
        category: 20,
        mesa: 20,
        fornecedor: 1,
        entrada: 1,
        transfer: 1,
      },
    };
  }

  const content = fs.readFileSync(SQL_FILE, 'utf8');
  const tables: SqlTableSummary[] = [];

  const createRegex = /CREATE TABLE `([^`]+)`\s*\(([\s\S]*?)\)\s*ENGINE=/g;
  let match: RegExpExecArray | null;
  while ((match = createRegex.exec(content)) !== null) {
    const tableName = match[1];
    const body = match[2];
    const columnLines = body
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('`'));

    const insertBlocks = extractInsertBlocks(content, tableName);
    let seedRows = 0;
    for (const blk of insertBlocks) {
      const m = blk.match(/\n\(/g);
      seedRows += m ? m.length : 1;
    }

    tables.push({
      name: tableName,
      columns: columnLines.length,
      seedRows,
    });
  }

  // Extract empresa
  let empresa = { ...defaultEmpresa };
  const empBlocks = extractInsertBlocks(content, 'empresa');
  if (empBlocks.length > 0) {
    const empRows = parseSqlTuples(empBlocks[0]);
    if (empRows.length > 0) {
      const r = empRows[0];
      empresa = {
        ...defaultEmpresa,
        id: Number(r[0]) || 1,
        nome: unquoteNull(r[1]) || defaultEmpresa.nome,
        nuit: unquoteNull(r[2]) || defaultEmpresa.nuit,
        contacto: unquoteNull(r[3]) || defaultEmpresa.contacto,
        address: unquoteNull(r[4]) || defaultEmpresa.address,
      };
    }
  }

  // Extract tbl_user WITHOUT plaintext passwords
  const users: SeededUser[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_user')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 5) {
        users.push({
          userid: Number(r[0]) || 1,
          username: unquoteNull(r[1]),
          useremail: unquoteNull(r[2]),
          role: normalizeRole(unquoteNull(r[4])),
        });
      }
    }
  }
  if (users.length === 0) {
    users.push({ userid: 1, username: 'Administrador SiVA', useremail: 'admin', role: 'admin' });
  }

  // Extract tbl_category
  let maxCategoryId = 0;
  const categories: CategoryRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_category')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 2) {
        const catid = Number(r[0]) || 0;
        if (catid > maxCategoryId) maxCategoryId = catid;
        categories.push({
          catid,
          category: unquoteNull(r[1]).trim(),
        });
      }
    }
  }

  // Extract tbl_mesa
  let maxMesaId = 0;
  const mesas: MesaRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_mesa')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 4) {
        const id = Number(r[0]) || mesas.length + 1;
        if (id > maxMesaId) maxMesaId = id;
        const st = Number(r[3]);
        mesas.push({
          id,
          cod_mesa: unquoteNull(r[1]),
          descricao: unquoteNull(r[2]),
          status: st === 1 || st === 2 ? st : 0,
        });
      }
    }
  }

  // Extract tbl_product
  let maxProductId = 0;
  const products: ProductRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_product')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 10) {
        const pid = Number(r[0]) || 0;
        if (pid > maxProductId) maxProductId = pid;
        const ivaParsed = parseFloat(unquoteNull(r[8]));
        products.push({
          pid,
          pname: unquoteNull(r[1]).trim(),
          pcategory: unquoteNull(r[2]).trim(),
          purchaseprice: Number(r[3]) || 0,
          saleprice: Number(r[4]) || 0,
          pstock: Number(r[5]) || 0,
          pdescription: unquoteNull(r[6]),
          fornecedor: unquoteNull(r[7]),
          iva: Number.isFinite(ivaParsed) ? ivaParsed : 0,
          codebar: unquoteNull(r[9]),
        });
      }
    }
  }

  // Extract tbl_armazem (pid, pname, pcategory, purchaseprice, saleprice, pstock, fornecedor, status)
  let maxArmazemId = 0;
  const armazem: ArmazemProductRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_armazem')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 8) {
        const pid = Number(r[0]) || 0;
        if (pid > maxArmazemId) maxArmazemId = pid;
        armazem.push({
          pid,
          pname: unquoteNull(r[1]).trim(),
          pcategory: unquoteNull(r[2]).trim(),
          purchaseprice: Number(r[3]) || 0,
          saleprice: Number(r[4]) || 0,
          pstock: Number(r[5]) || 0,
          fornecedor: unquoteNull(r[6]).trim(),
          status: Number(r[7]) || 0,
        });
      }
    }
  }

  // Extract tbl_fornecedor (id, marca, produto)
  let maxFornecedorId = 0;
  const fornecedores: FornecedorRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_fornecedor')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 3) {
        const id = Number(r[0]) || 0;
        if (id > maxFornecedorId) maxFornecedorId = id;
        fornecedores.push({
          id,
          marca: unquoteNull(r[1]).trim(),
          produto: unquoteNull(r[2]).trim(),
        });
      }
    }
  }

  // Extract tbl_iva (id, iva, valor)
  const ivaOptions: IvaOption[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_iva')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 3) {
        ivaOptions.push({
          id: Number(r[0]) || ivaOptions.length + 1,
          iva: unquoteNull(r[1]).trim(),
          valor: parseFloat(unquoteNull(r[2])) || 0,
        });
      }
    }
  }

  // Extract tbl_entradas (id, idproduto, quantidade, qtd_anterior, produto, data, ajust, data_ajust)
  let maxEntradaId = 0;
  const entradas: EntradaStockRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_entradas')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 8) {
        const id = Number(r[0]) || 0;
        if (id > maxEntradaId) maxEntradaId = id;
        entradas.push({
          id,
          idproduto: Number(r[1]) || 0,
          quantidade: Number(r[2]) || 0,
          qtd_anterior: Number(r[3]) || 0,
          produto: unquoteNull(r[4]).trim(),
          data: unquoteNull(r[5]),
          ajust: unquoteNull(r[6]),
          data_ajust: unquoteNull(r[7]) || '1970-01-01',
        });
      }
    }
  }

  // Extract tbl_transfer_history (id, product_id, quantity, date_transfer)
  let maxTransferId = 0;
  const transferHistory: TransferHistoryRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_transfer_history')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 4) {
        const id = Number(r[0]) || 0;
        if (id > maxTransferId) maxTransferId = id;
        transferHistory.push({
          id,
          product_id: unquoteNull(r[1]).trim(),
          quantity: Number(r[2]) || 0,
          date_transfer: unquoteNull(r[3]),
        });
      }
    }
  }

  // Extract tbl_devida (all records so reports/KPIs match legacy SQL)
  let maxDevidaId = 0;
  const seededDebts: DevidaRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_devida')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 7) {
        const id = Number(r[0]) || 0;
        if (id > maxDevidaId) maxDevidaId = id;
        const estado = Number(r[5]) === 1 ? 1 : 0;
        const valor = Number(unquoteNull(r[3])) || 0;
        seededDebts.push({
          id,
          id_invoice: Number(r[1]) || 0,
          celular: Number(r[2]) || 0,
          valor,
          data: unquoteNull(r[4]),
          estado,
          user: Number(r[6]) || 1,
        });
      }
    }
  }

  // Extract closed tbl_caixa (estado === 2) so operators start clean without forced open shifts
  let maxCaixaId = 0;
  const seededCaixas: CaixaRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_caixa')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 10) {
        const id = Number(r[0]) || 0;
        if (id > maxCaixaId) maxCaixaId = id;
        const estado = Number(r[8]);
        if (estado === 2) {
          seededCaixas.push({
            id,
            valor_inicial: Number(r[1]) || 0,
            valor_final: Number(r[2]) || 0,
            id_user: Number(r[3]) || 0,
            data: unquoteNull(r[4]),
            hora: unquoteNull(r[5]),
            hora_final: unquoteNull(r[6]),
            data_final: unquoteNull(r[7]),
            estado: 2,
            closed_by: Number(r[9]) || 0,
          });
        }
      }
    }
  }

  // Extract ALL tbl_invoice
  let maxInvoiceId = 0;
  const seededInvoices: InvoiceRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_invoice')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 7) {
        const invId = Number(r[0]) || 0;
        if (invId > maxInvoiceId) maxInvoiceId = invId;
        seededInvoices.push({
          invoice_id: invId,
          mesa: unquoteNull(r[1]),
          customer_name: unquoteNull(r[2]),
          order_date: unquoteNull(r[3]),
          subtotal: Number(r[4]) || 0,
          total: Number(r[5]) || 0,
          user: Number(r[6]) || 1,
        });
      }
    }
  }

  // Extract ALL tbl_invoice_details
  let maxInvoiceDetailId = 0;
  const seededInvoiceDetails: InvoiceDetailRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_invoice_details')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 9) {
        const id = Number(r[0]) || 0;
        if (id > maxInvoiceDetailId) maxInvoiceDetailId = id;
        seededInvoiceDetails.push({
          id,
          invoice_id: Number(r[1]) || 0,
          product_id: Number(r[2]) || 0,
          product_name: unquoteNull(r[3]),
          qty: Number(r[4]) || 0,
          price: Number(r[5]) || 0,
          total: Number(r[6]) || 0,
          t_iva: Number(r[7]) || 0,
          order_date: unquoteNull(r[8]),
        });
      }
    }
  }

  // Extract client_order_detalhes (with valid invoice_id > 0)
  let maxClientOrderId = 0;
  const seededClientOrders: ClientOrderDetalhe[] = [];
  for (const blk of extractInsertBlocks(content, 'client_order_detalhes')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 4) {
        const id = Number(r[0]) || 0;
        if (id > maxClientOrderId) maxClientOrderId = id;
        const invId = Number(r[3]) || 0;
        if (invId > 0) {
          seededClientOrders.push({
            id,
            nome: unquoteNull(r[1]),
            id_order: Number(r[2]) || 0,
            invoice_id: invId,
          });
        }
      }
    }
  }

  // Extract ALL tbl_control_payment
  let maxPaymentId = 0;
  const seededPayments: ControlPaymentRecord[] = [];
  for (const blk of extractInsertBlocks(content, 'tbl_control_payment')) {
    for (const r of parseSqlTuples(blk)) {
      if (r.length >= 10) {
        const id = Number(r[0]) || 0;
        if (id > maxPaymentId) maxPaymentId = id;
        seededPayments.push({
          id,
          id_invoice: Number(r[1]) || 0,
          mpesa: Number(r[2]) || 0,
          emola: Number(r[3]) || 0,
          cash: Number(r[4]) || 0,
          pos: Number(r[5]) || 0,
          valor_recebido: Number(r[6]) || 0,
          troco: Number(r[7]) || 0,
          data: unquoteNull(r[8]),
          user: Number(r[9]) || 1,
        });
      }
    }
  }

  return {
    sqlPresent: true,
    empresa,
    users,
    tables,
    categories: categories.length > 0 ? categories : defaultCategories(),
    mesas: mesas.length > 0 ? mesas : defaultMesas(),
    products,
    armazem,
    fornecedores,
    ivaOptions: ivaOptions.length > 0 ? ivaOptions : defaultIvaOptions(),
    entradas,
    transferHistory,
    seededCaixas,
    seededDebts,
    seededInvoices,
    seededInvoiceDetails,
    seededPayments,
    seededClientOrders,
    maxIds: {
      caixa: maxCaixaId,
      invoice: maxInvoiceId,
      invoiceDetail: maxInvoiceDetailId,
      clientOrder: maxClientOrderId,
      payment: maxPaymentId,
      devida: maxDevidaId,
      armazem: Math.max(maxArmazemId, maxProductId),
      product: Math.max(maxArmazemId, maxProductId),
      category: maxCategoryId,
      mesa: maxMesaId,
      fornecedor: maxFornecedorId,
      entrada: maxEntradaId,
      transfer: maxTransferId,
    },
  };
}
