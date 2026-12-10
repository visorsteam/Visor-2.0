import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  FileDown,
  PackageX,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CategoryRecord,
  DiarioMargensReportData,
  EmpresaInfo,
  FornecedorRecord,
  IvaOption,
  ProductRecord,
  QuebraStockViewRow,
} from '../../types/siva';
import { PrintReportModal, type PrintReportPayload } from '../PrintReportModal';
import { fmtMt, gestorApi, getMaputoToday } from './api';

const FALLBACK_EMPRESA: EmpresaInfo = {
  id: 1,
  nome: 'SiVA POS',
  nuit: '-',
  contacto: '-',
  address: '-',
  estadoSistema: 1,
  businessMode: 1,
  logoLabel: 'SiVA',
  supportPhone: '',
  supportEmail: '',
};

export type ProductsCatalogMode = 'all' | 'zero' | 'lucros' | 'quebras';

interface ProductsCatalogViewProps {
  token: string;
  mode: ProductsCatalogMode;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, msg: string) => void;
}

interface LucroRow {
  pid: number;
  pname: string;
  pcategory: string;
  purchaseprice: number;
  saleprice: number;
  pstock: number;
  lucroUnitario: number;
  margemPct: number;
  lucroEmStock: number;
  qtdVendida: number;
  receitaVendida: number;
  lucroRealizado: number;
}

export function ProductsCatalogView({ token, mode, onNotify }: ProductsCatalogViewProps) {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [fornecedores, setFornecedores] = useState<FornecedorRecord[]>([]);
  const [ivaOptions, setIvaOptions] = useState<IvaOption[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [empresa, setEmpresa] = useState<EmpresaInfo>(FALLBACK_EMPRESA);
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);
  const [printingMargens, setPrintingMargens] = useState(false);

  // Add/Edit Product modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [pname, setPname] = useState('');
  const [pcategory, setPcategory] = useState('');
  const [purchaseprice, setPurchaseprice] = useState('');
  const [saleprice, setSaleprice] = useState('');
  const [pstock, setPstock] = useState('0');
  const [fornecedor, setFornecedor] = useState('');
  const [iva, setIva] = useState('0');
  const [codebar, setCodebar] = useState('');
  const [pdescription, setPdescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Lucros state
  const [lucroDate1, setLucroDate1] = useState('');
  const [lucroDate2, setLucroDate2] = useState('');
  const [lucroRows, setLucroRows] = useState<LucroRow[]>([]);
  const [lucroSummary, setLucroSummary] = useState({
    totalCompraStock: 0,
    totalVendaStock: 0,
    totalLucroStock: 0,
    totalReceitaPeriodo: 0,
    totalLucroRealizado: 0,
  });

  // Quebras state
  const [breakages, setBreakages] = useState<QuebraStockViewRow[]>([]);
  const [quebraPid, setQuebraPid] = useState('');
  const [quebraQty, setQuebraQty] = useState('');
  const [quebraSearch, setQuebraSearch] = useState('');
  const [quebraDate1, setQuebraDate1] = useState('');
  const [quebraDate2, setQuebraDate2] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await gestorApi<{
        empresa?: EmpresaInfo;
        items: ProductRecord[];
        categories: CategoryRecord[];
        fornecedores: FornecedorRecord[];
        ivaOptions: IvaOption[];
      }>(`/api/gestor/products?filter=${mode === 'zero' ? 'zero' : 'all'}`, token);
      if (resp.empresa) setEmpresa(resp.empresa);
      setProducts(resp.items);
      setCategories(resp.categories);
      setFornecedores(resp.fornecedores);
      setIvaOptions(resp.ivaOptions);
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar produtos.');
    } finally {
      setLoading(false);
    }
  }, [token, mode, onNotify]);

  const loadLucros = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (lucroDate1 && lucroDate2) {
        params.set('date_1', lucroDate1);
        params.set('date_2', lucroDate2);
      }
      const resp = await gestorApi<{
        summary: typeof lucroSummary;
        rows: LucroRow[];
      }>(`/api/gestor/lucros?${params.toString()}`, token);
      setLucroSummary(resp.summary);
      setLucroRows(resp.rows);
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao calcular lucros.');
    } finally {
      setLoading(false);
    }
  }, [token, lucroDate1, lucroDate2, onNotify]);

  const loadQuebras = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await gestorApi<{
        products: ProductRecord[];
        breakages: QuebraStockViewRow[];
      }>('/api/gestor/quebras', token);
      setProducts(resp.products);
      setBreakages(resp.breakages);
      if (!quebraPid && resp.products.length > 0) {
        setQuebraPid(String(resp.products[0].pid));
      }
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar quebras.');
    } finally {
      setLoading(false);
    }
  }, [token, quebraPid, onNotify]);

  useEffect(() => {
    if (mode === 'lucros') void loadLucros();
    else if (mode === 'quebras') void loadQuebras();
    else void loadProducts();
  }, [mode, loadProducts, loadLucros, loadQuebras]);

  function openNew() {
    setEditing(null);
    setPname('');
    setPcategory(categories[0]?.category ?? '');
    setPurchaseprice('');
    setSaleprice('');
    setPstock('0');
    setFornecedor(fornecedores[0]?.marca ?? '');
    setIva(String(ivaOptions[0]?.valor ?? 0));
    setCodebar('');
    setPdescription('');
    setFormOpen(true);
  }

  function openEdit(p: ProductRecord) {
    setEditing(p);
    setPname(p.pname);
    setPcategory(p.pcategory);
    setPurchaseprice(String(p.purchaseprice));
    setSaleprice(String(p.saleprice));
    setPstock(String(p.pstock));
    setFornecedor(p.fornecedor);
    setIva(String(p.iva));
    setCodebar(p.codebar);
    setPdescription(p.pdescription);
    setFormOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        pname,
        pcategory,
        purchaseprice: Number(purchaseprice),
        saleprice: Number(saleprice),
        pstock: Number(pstock),
        fornecedor,
        iva: Number(iva),
        codebar,
        pdescription,
      };
      if (editing) {
        await gestorApi(`/api/gestor/products/${editing.pid}`, token, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('success', 'Atualizado', 'Produto POS atualizado.');
      } else {
        await gestorApi('/api/gestor/products', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('success', 'Criado', 'Novo produto adicionado ao catálogo POS.');
      }
      setFormOpen(false);
      await loadProducts();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao guardar produto.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteProduct(p: ProductRecord) {
    if (!window.confirm(`Eliminar "${p.pname}" do catálogo POS?`)) return;
    try {
      await gestorApi(`/api/gestor/products/${p.pid}`, token, { method: 'DELETE' });
      onNotify('success', 'Eliminado', `"${p.pname}" removido do catálogo.`);
      await loadProducts();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao eliminar.');
    }
  }

  async function handleAddQuebra(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await gestorApi('/api/gestor/quebras', token, {
        method: 'POST',
        body: JSON.stringify({
          id_produto: Number(quebraPid),
          stock_quebra: Number(quebraQty),
        }),
      });
      onNotify('success', 'Quebra Registada', 'Stock reduzido e quebra registada.');
      setQuebraQty('');
      await loadQuebras();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao registar quebra.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePrintDiarioMargens() {
    setPrintingMargens(true);
    try {
      const targetDia = lucroDate1 || getMaputoToday();
      const data = await gestorApi<DiarioMargensReportData>(
        `/api/gestor/reports/diario-margens?dia=${encodeURIComponent(targetDia)}`,
        token
      );
      setPrintReport({ type: 'diario-margens', data });
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Gerar Relatório',
        err instanceof Error ? err.message : 'Falha ao gerar mapa de margens diárias.'
      );
    } finally {
      setPrintingMargens(false);
    }
  }

  if (mode === 'lucros') {
    const filtered = lucroRows.filter((r) =>
      r.pname.toLowerCase().includes(search.trim().toLowerCase()) ||
      r.pcategory.toLowerCase().includes(search.trim().toLowerCase())
    );
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Análise de Lucros & Margens por Produto
          </h2>
          <p className="text-xs text-slate-500">
            Margem unitária, lucro potencial em stock e lucro realizado nas vendas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white p-4 shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
              Compra em Stock
            </div>
            <div className="mt-1 text-xl font-extrabold font-mono-tabular">
              {fmtMt(lucroSummary.totalCompraStock)}
            </div>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#12427a] to-[#0984e3] text-white p-4 shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
              Venda em Stock
            </div>
            <div className="mt-1 text-xl font-extrabold font-mono-tabular">
              {fmtMt(lucroSummary.totalVendaStock)}
            </div>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-cyan-600 to-sky-500 text-white p-4 shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
              Lucro Potencial (Stock)
            </div>
            <div className="mt-1 text-xl font-extrabold font-mono-tabular">
              {fmtMt(lucroSummary.totalLucroStock)}
            </div>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-500 text-white p-4 shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
              Lucro Realizado (Vendas)
            </div>
            <div className="mt-1 text-xl font-extrabold font-mono-tabular">
              {fmtMt(lucroSummary.totalLucroRealizado)}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-slate-500 mb-1">Pesquisar Produto</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome ou categoria..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Período (De)</label>
            <input
              type="date"
              value={lucroDate1}
              onChange={(e) => setLucroDate1(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Até</label>
            <input
              type="date"
              value={lucroDate2}
              onChange={(e) => setLucroDate2(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadLucros()}
            className="h-9 px-4 rounded-lg bg-[#12427a] text-white text-xs font-semibold cursor-pointer"
          >
            Aplicar
          </button>
          <button
            type="button"
            disabled={printingMargens}
            onClick={() => void handlePrintDiarioMargens()}
            className="h-9 px-4 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-emerald-900 dark:text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{printingMargens ? 'A gerar...' : 'PDF Margens Diárias'}</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4 text-right">Compra</th>
                <th className="py-3 px-4 text-right">Venda</th>
                <th className="py-3 px-4 text-right">Margem</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Lucro Stock</th>
                <th className="py-3 px-4 text-right">Qtd Vend.</th>
                <th className="py-3 px-4 text-right">Lucro Realizado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filtered.map((r) => (
                <tr key={r.pid}>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{r.pname}</div>
                    <div className="text-[11px] text-slate-400">{r.pcategory}</div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(r.purchaseprice)}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(r.saleprice)}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">{r.margemPct}%</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.pstock}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular text-[#0984e3]">
                    {fmtMt(r.lucroEmStock)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.qtdVendida}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-emerald-600">
                    {fmtMt(r.lucroRealizado)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
      </div>
    );
  }

  if (mode === 'quebras') {
    const filteredBreakages = breakages.filter((b) => {
      const q = quebraSearch.trim().toLowerCase();
      if (q) {
        const matchesText =
          b.product_name.toLowerCase().includes(q) ||
          b.product_category.toLowerCase().includes(q) ||
          b.user_name.toLowerCase().includes(q) ||
          String(b.id).includes(q);
        if (!matchesText) return false;
      }
      if (quebraDate1 && quebraDate2) {
        if (b.data < quebraDate1 || b.data > quebraDate2) return false;
      } else if (quebraDate1) {
        if (b.data !== quebraDate1) return false;
      } else if (quebraDate2) {
        if (b.data > quebraDate2) return false;
      }
      return true;
    });

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Registo de Quebras & Avarias de Stock
          </h2>
          <p className="text-xs text-slate-500">
            Deduz automaticamente do stock POS (`tbl_product`) e alimenta o cálculo de perdas do inventário.
          </p>
        </div>

        <form
          onSubmit={handleAddQuebra}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Produto POS
            </label>
            <select
              value={quebraPid}
              onChange={(e) => setQuebraPid(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {products.map((p) => (
                <option key={p.pid} value={p.pid}>
                  {p.pname} (Stock: {p.pstock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Quantidade da Quebra
            </label>
            <input
              type="number"
              min={1}
              required
              value={quebraQty}
              onChange={(e) => setQuebraQty(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="h-10 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <PackageX className="w-4 h-4" />
            <span>Registar Quebra</span>
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-slate-500 mb-1">Pesquisar Quebra</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={quebraSearch}
                onChange={(e) => setQuebraSearch(e.target.value)}
                placeholder="Produto, categoria ou operador..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Dia / Início</label>
            <input
              type="date"
              value={quebraDate1}
              onChange={(e) => setQuebraDate1(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Fim (opcional)</label>
            <input
              type="date"
              value={quebraDate2}
              onChange={(e) => setQuebraDate2(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          {(quebraSearch || quebraDate1 || quebraDate2) && (
            <button
              type="button"
              onClick={() => {
                setQuebraSearch('');
                setQuebraDate1('');
                setQuebraDate2('');
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4">Categoria</th>
                <th className="py-3 px-4 text-right">Stock Anterior</th>
                <th className="py-3 px-4 text-right">Quebra</th>
                <th className="py-3 px-4 text-right">Restante</th>
                <th className="py-3 px-4">Utilizador</th>
                <th className="py-3 px-4">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredBreakages.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Nenhuma quebra encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredBreakages.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{b.id}</td>
                    <td className="py-2.5 px-4 font-semibold">{b.product_name}</td>
                    <td className="py-2.5 px-4 text-slate-500">{b.product_category}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{b.stock_anterior}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-red-600">
                      -{b.stock_quebra}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{b.remaining}</td>
                    <td className="py-2.5 px-4">{b.user_name}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{b.data}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // mode === 'all' or 'zero'
  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.pname.toLowerCase().includes(q) ||
      p.pcategory.toLowerCase().includes(q) ||
      p.codebar.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {mode === 'zero'
              ? 'Produtos com Stock Esgotado (0 Unidades)'
              : 'Catálogo de Produtos do Caixa (POS)'}
          </h2>
          <p className="text-xs text-slate-500">
            {mode === 'zero'
              ? 'Lista de produtos sem disponibilidade no ponto de venda.'
              : 'Produtos disponíveis para venda no Ambiente do Caixa (tbl_product).'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintReport({ type: 'lista-codigos', empresa, products: filtered })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-sky-100 hover:bg-sky-200 dark:bg-sky-900/45 dark:hover:bg-sky-900/75 text-[#0b264a] dark:text-sky-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>PDF Códigos</span>
          </button>
          <button
            type="button"
            onClick={() => setPrintReport({ type: 'lista-produtos', empresa, products: filtered })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-emerald-900 dark:text-emerald-100 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>PDF Produtos</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar Produto POS</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar produto, categoria ou código de barras..."
          className="flex-1 bg-transparent text-sm outline-none"
        />
        <span className="text-xs text-slate-400 font-mono-tabular">{filtered.length} produtos</span>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
            <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Produto</th>
              <th className="py-3 px-4">Categoria</th>
              <th className="py-3 px-4 text-right">Compra</th>
              <th className="py-3 px-4 text-right">Venda</th>
              <th className="py-3 px-4 text-right">IVA</th>
              <th className="py-3 px-4 text-right">Stock</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading && products.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  A carregar produtos...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  {mode === 'zero'
                    ? 'Excelente! Nenhum produto com stock zero.'
                    : 'Nenhum produto encontrado.'}
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.pid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                    {String(p.pid).padStart(5, '0')}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{p.pname}</div>
                    {p.codebar && (
                      <div className="text-[11px] font-mono-tabular text-slate-400">{p.codebar}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{p.pcategory}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(p.purchaseprice)}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">
                    {fmtMt(p.saleprice)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">
                    {Math.round(p.iva * 100)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        p.pstock <= 0
                          ? 'text-red-600'
                          : p.pstock <= 5
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {p.pstock <= 0 && <AlertTriangle className="w-3 h-3" />}
                      {p.pstock}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Editar"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProduct(p)}
                        className="p-1.5 rounded-md border border-red-200 dark:border-red-900/50 hover:bg-red-50 text-red-600 cursor-pointer"
                        title="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Add/Edit Produto POS */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                {editing ? 'Editar Produto POS' : 'Novo Produto POS'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Nome do Produto
                  </label>
                  <input
                    type="text"
                    required
                    value={pname}
                    onChange={(e) => setPname(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={pcategory}
                    onChange={(e) => setPcategory(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="">Selecionar...</option>
                    {categories.map((c) => (
                      <option key={c.catid} value={c.category}>
                        {c.category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Preço Compra
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={purchaseprice}
                    onChange={(e) => setPurchaseprice(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Preço Venda
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={saleprice}
                    onChange={(e) => setSaleprice(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Stock POS
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={pstock}
                    onChange={(e) => setPstock(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    IVA
                  </label>
                  <select
                    value={iva}
                    onChange={(e) => setIva(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    {ivaOptions.map((o) => (
                      <option key={o.id} value={o.valor}>
                        {o.iva} ({Math.round(o.valor * 100)}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Fornecedor
                  </label>
                  <select
                    value={fornecedor}
                    onChange={(e) => setFornecedor(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    <option value="">Opcional...</option>
                    {fornecedores.map((f) => (
                      <option key={f.id} value={f.marca}>
                        {f.marca}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Código de Barras
                  </label>
                  <input
                    type="text"
                    value={codebar}
                    onChange={(e) => setCodebar(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  value={pdescription}
                  onChange={(e) => setPdescription(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#0984e3] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {editing ? 'Guardar Alterações' : 'Criar Produto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
    </div>
  );
}
