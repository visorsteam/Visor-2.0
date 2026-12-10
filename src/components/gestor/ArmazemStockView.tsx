import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Edit3,
  PackagePlus,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ArmazemProductRecord,
  CategoryRecord,
  EmpresaInfo,
  EntradaStockRecord,
  FornecedorRecord,
  TransferHistoryRow,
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

export type ArmazemStockMode = 'armazem' | 'transfer-history' | 'entradas';

interface ArmazemStockViewProps {
  token: string;
  mode: ArmazemStockMode;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, msg: string) => void;
}

export function ArmazemStockView({ token, mode, onNotify }: ArmazemStockViewProps) {
  // Armazem list state
  const [items, setItems] = useState<ArmazemProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [fornecedores, setFornecedores] = useState<FornecedorRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Add/Edit Armazem modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ArmazemProductRecord | null>(null);
  const [pname, setPname] = useState('');
  const [pcategory, setPcategory] = useState('');
  const [purchaseprice, setPurchaseprice] = useState('');
  const [saleprice, setSaleprice] = useState('');
  const [pstock, setPstock] = useState('0');
  const [fornecedor, setFornecedor] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Transfer modal (armazem -> tbl_product + tbl_transfer_history)
  const [transferTarget, setTransferTarget] = useState<ArmazemProductRecord | null>(null);
  const [transferQty, setTransferQty] = useState('1');

  // Transfer History state
  const [thDate1, setThDate1] = useState(getMaputoToday);
  const [thDate2, setThDate2] = useState(getMaputoToday);
  const [histSearch, setHistSearch] = useState('');
  const [thRows, setThRows] = useState<TransferHistoryRow[]>([]);
  const [thEmpresa, setThEmpresa] = useState<EmpresaInfo>(FALLBACK_EMPRESA);
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);

  // Entradas & Ajuste state
  const [entDate1, setEntDate1] = useState(getMaputoToday);
  const [entDate2, setEntDate2] = useState(getMaputoToday);
  const [entSearch, setEntSearch] = useState('');
  const [entradas, setEntradas] = useState<EntradaStockRecord[]>([]);
  const [armOptions, setArmOptions] = useState<ArmazemProductRecord[]>([]);
  const [entryPid, setEntryPid] = useState('');
  const [entryQty, setEntryQty] = useState('');
  const [entryDate, setEntryDate] = useState(getMaputoToday);

  // Ajuste Entrada modal (ajust.php)
  const [ajustTarget, setAjustTarget] = useState<EntradaStockRecord | null>(null);
  const [ajustValue, setAjustValue] = useState('0');

  const loadArmazem = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await gestorApi<{
        items: ArmazemProductRecord[];
        categories: CategoryRecord[];
        fornecedores: FornecedorRecord[];
      }>('/api/gestor/armazem', token);
      setItems(resp.items);
      setCategories(resp.categories);
      setFornecedores(resp.fornecedores);
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar armazém.');
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  const loadTransferHistory = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await gestorApi<{ empresa?: EmpresaInfo; rows: TransferHistoryRow[] }>(
        `/api/gestor/transfer-history?date_1=${encodeURIComponent(thDate1)}&date_2=${encodeURIComponent(thDate2)}`,
        token
      );
      if (resp.empresa) setThEmpresa(resp.empresa);
      setThRows(resp.rows);
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar histórico.');
    } finally {
      setLoading(false);
    }
  }, [token, thDate1, thDate2, onNotify]);

  const loadEntradas = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await gestorApi<{
        items: EntradaStockRecord[];
        armazemProducts: ArmazemProductRecord[];
      }>(
        `/api/gestor/entradas?date_1=${encodeURIComponent(entDate1)}&date_2=${encodeURIComponent(entDate2)}`,
        token
      );
      setEntradas(resp.items);
      setArmOptions(resp.armazemProducts);
      if (!entryPid && resp.armazemProducts.length > 0) {
        setEntryPid(String(resp.armazemProducts[0].pid));
      }
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar entradas.');
    } finally {
      setLoading(false);
    }
  }, [token, entDate1, entDate2, entryPid, onNotify]);

  useEffect(() => {
    if (mode === 'armazem') void loadArmazem();
    else if (mode === 'transfer-history') void loadTransferHistory();
    else void loadEntradas();
  }, [mode, loadArmazem, loadTransferHistory, loadEntradas]);

  function openNewArmazem() {
    setEditingItem(null);
    setPname('');
    setPcategory(categories[0]?.category ?? '');
    setPurchaseprice('');
    setSaleprice('');
    setPstock('0');
    setFornecedor(fornecedores[0]?.marca ?? '');
    setFormOpen(true);
  }

  function openEditArmazem(item: ArmazemProductRecord) {
    setEditingItem(item);
    setPname(item.pname);
    setPcategory(item.pcategory);
    setPurchaseprice(String(item.purchaseprice));
    setSaleprice(String(item.saleprice));
    setPstock(String(item.pstock));
    setFornecedor(item.fornecedor);
    setFormOpen(true);
  }

  async function handleSaveArmazem(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingItem) {
        await gestorApi(`/api/gestor/armazem/${editingItem.pid}`, token, {
          method: 'PATCH',
          body: JSON.stringify({
            pname,
            pcategory,
            purchaseprice: Number(purchaseprice),
            saleprice: Number(saleprice),
            fornecedor,
          }),
        });
        onNotify('success', 'Atualizado', 'Produto do armazém atualizado com sucesso.');
      } else {
        await gestorApi('/api/gestor/armazem', token, {
          method: 'POST',
          body: JSON.stringify({
            pname,
            pcategory,
            purchaseprice: Number(purchaseprice),
            saleprice: Number(saleprice),
            pstock: Number(pstock),
            fornecedor,
          }),
        });
        onNotify('success', 'Registado', 'Produto adicionado ao armazém.');
      }
      setFormOpen(false);
      await loadArmazem();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao gravar produto.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteArmazem(item: ArmazemProductRecord) {
    if (!window.confirm(`Eliminar "${item.pname}" do armazém?`)) return;
    try {
      await gestorApi(`/api/gestor/armazem/${item.pid}`, token, { method: 'DELETE' });
      onNotify('success', 'Eliminado', `"${item.pname}" removido do armazém.`);
      await loadArmazem();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao eliminar.');
    }
  }

  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!transferTarget) return;
    const qty = Math.floor(Number(transferQty));
    setSubmitting(true);
    try {
      await gestorApi(`/api/gestor/armazem/${transferTarget.pid}/transfer`, token, {
        method: 'POST',
        body: JSON.stringify({ quantity: qty }),
      });
      onNotify(
        'success',
        'Transferência Concluída',
        `${qty} un. de "${transferTarget.pname}" transferidas para o catálogo do Caixa (POS).`
      );
      setTransferTarget(null);
      await loadArmazem();
    } catch (err) {
      onNotify('error', 'Erro na Transferência', err instanceof Error ? err.message : 'Falha ao transferir.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddEntrada(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await gestorApi('/api/gestor/entradas', token, {
        method: 'POST',
        body: JSON.stringify({
          pid: Number(entryPid),
          quantidade: Number(entryQty),
          data: entryDate,
        }),
      });
      onNotify('success', 'Entrada Registada', 'Stock do armazém atualizado com sucesso.');
      setEntryQty('');
      await loadEntradas();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao registar entrada.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveAjuste(e: React.FormEvent) {
    e.preventDefault();
    if (!ajustTarget) return;
    setSubmitting(true);
    try {
      await gestorApi(`/api/gestor/entradas/${ajustTarget.id}/ajuste`, token, {
        method: 'POST',
        body: JSON.stringify({ ajust: Number(ajustValue) }),
      });
      onNotify(
        'success',
        'Ajuste Aplicado',
        `Stock POS de "${ajustTarget.produto}" ajustado com sucesso.`
      );
      setAjustTarget(null);
      await loadEntradas();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao ajustar stock.');
    } finally {
      setSubmitting(false);
    }
  }

  if (mode === 'transfer-history') {
    const filteredThRows = thRows.filter((r) => {
      const q = histSearch.trim().toLowerCase();
      if (!q) return true;
      return r.pname.toLowerCase().includes(q) || String(r.product_id).includes(q);
    });
    const totalTransferido = filteredThRows.reduce((acc, r) => acc + r.total_quantity, 0);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Histórico de Transferências (Armazém → Caixa)
            </h2>
            <p className="text-xs text-slate-500">
              Registo consolidado de envios de mercadoria para o catálogo POS.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setPrintReport({
                type: 'transfer-history',
                empresa: thEmpresa,
                dia1: thDate1,
                dia2: thDate2,
                rows: filteredThRows,
              })
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-semibold cursor-pointer print:hidden transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir / PDF</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3 print:hidden">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-slate-500 mb-1">Pesquisar Produto</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={histSearch}
                onChange={(e) => setHistSearch(e.target.value)}
                placeholder="Nome ou ID do produto..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Data Inicial</label>
            <input
              type="date"
              value={thDate1}
              onChange={(e) => setThDate1(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Data Final</label>
            <input
              type="date"
              value={thDate2}
              onChange={(e) => setThDate2(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadTransferHistory()}
            className="h-9 px-4 rounded-lg bg-[#12427a] text-white text-xs font-semibold cursor-pointer"
          >
            Filtrar
          </button>
          <div className="ml-auto text-xs text-slate-500 font-mono-tabular">
            Total transferido no período: <strong className="text-slate-900 dark:text-white">{totalTransferido} un.</strong>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">ID Produto</th>
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4 text-right">Stock Inicial (Armazém)</th>
                <th className="py-3 px-4 text-right">Qtd Transferida</th>
                <th className="py-3 px-4 text-right">Stock Final (Armazém)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredThRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Nenhuma transferência encontrada neste período.
                  </td>
                </tr>
              ) : (
                filteredThRows.map((r) => (
                  <tr key={`${r.product_id}-${r.date_transfer}`}>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{r.product_id}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-slate-200">{r.pname}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{r.date_transfer}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{r.stock_inicial}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#0984e3]">
                      +{r.total_quantity}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{r.stock_final}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
      </div>
    );
  }

  if (mode === 'entradas') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Entradas de Stock no Armazém & Ajustes
          </h2>
          <p className="text-xs text-slate-500">
            Registe novas entradas de mercadoria no armazém e aplique ajustes diretos quando necessário.
          </p>
        </div>

        {/* Formulário actualiza_stock.php */}
        <form
          onSubmit={handleAddEntrada}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Produto do Armazém
            </label>
            <select
              value={entryPid}
              onChange={(e) => setEntryPid(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {armOptions.map((a) => (
                <option key={a.pid} value={a.pid}>
                  {a.pname} (Stock atual: {a.pstock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Quantidade Entrada
            </label>
            <input
              type="number"
              min={1}
              required
              value={entryQty}
              onChange={(e) => setEntryQty(e.target.value)}
              placeholder="Ex: 24"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Data
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono-tabular"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="self-end h-10 px-4 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Dar Entrada</span>
            </button>
          </div>
        </form>

        {/* Filtro e lista entradas.php */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-slate-500 mb-1">Pesquisar Produto</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={entSearch}
                onChange={(e) => setEntSearch(e.target.value)}
                placeholder="Nome do produto ou nº entrada..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Data Inicial</label>
            <input
              type="date"
              value={entDate1}
              onChange={(e) => setEntDate1(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Data Final</label>
            <input
              type="date"
              value={entDate2}
              onChange={(e) => setEntDate2(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadEntradas()}
            className="h-9 px-4 rounded-lg bg-[#12427a] text-white text-xs font-semibold cursor-pointer"
          >
            Filtrar Entradas
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4 text-right">Qtd Anterior</th>
                <th className="py-3 px-4 text-right">Entrada</th>
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4 text-right">Ajuste POS</th>
                <th className="py-3 px-4">Data Ajuste</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(() => {
                const filteredEntradas = entradas.filter((e) => {
                  const q = entSearch.trim().toLowerCase();
                  if (!q) return true;
                  return e.produto.toLowerCase().includes(q) || String(e.id).includes(q);
                });
                if (filteredEntradas.length === 0) {
                  return (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Nenhuma entrada registada para os filtros selecionados.
                      </td>
                    </tr>
                  );
                }
                return filteredEntradas.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{e.id}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-slate-200">{e.produto}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{e.qtd_anterior}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-emerald-600">
                      +{e.quantidade}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{e.data}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">{e.ajust || '0'}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                      {e.data_ajust === '1970-01-01' ? '—' : e.data_ajust}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setAjustTarget(e);
                          setAjustValue(e.ajust || '0');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Ajustar</span>
                      </button>
                    </td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>

        {/* Modal Ajustar POS (ajust.php) */}
        {ajustTarget && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base">Ajustar Stock POS</h3>
                <button
                  type="button"
                  onClick={() => setAjustTarget(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Produto: <strong className="text-slate-800 dark:text-white">{ajustTarget.produto}</strong>. Insira um valor positivo ou negativo para somar ao stock atual no POS.
              </p>
              <form onSubmit={handleSaveAjuste} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Quantidade de Ajuste (+/-)
                  </label>
                  <input
                    type="number"
                    required
                    value={ajustValue}
                    onChange={(e) => setAjustValue(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAjustTarget(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-[#0984e3] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    Aplicar Ajuste
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Default: mode === 'armazem'
  const filtered = items.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.pname.toLowerCase().includes(q) ||
      a.pcategory.toLowerCase().includes(q) ||
      a.fornecedor.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Armazém & Transferência para o Caixa
          </h2>
          <p className="text-xs text-slate-500">
            Registe produtos no armazém e transfira quantidades para o catálogo operacional do POS.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewArmazem}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Produto no Armazém</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar produto, categoria ou fornecedor no armazém..."
          className="flex-1 bg-transparent text-sm outline-none"
        />
        <span className="text-xs text-slate-400 font-mono-tabular">{filtered.length} itens</span>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
            <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Produto</th>
              <th className="py-3 px-4">Categoria</th>
              <th className="py-3 px-4">Fornecedor</th>
              <th className="py-3 px-4 text-right">Compra</th>
              <th className="py-3 px-4 text-right">Venda</th>
              <th className="py-3 px-4 text-right">Stock</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  A carregar armazém...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  Nenhum produto encontrado no armazém.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.pid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                    {String(item.pid).padStart(5, '0')}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-slate-200">
                    {item.pname}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{item.pcategory}</td>
                  <td className="py-2.5 px-4 text-slate-500">{item.fornecedor || '—'}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(item.purchaseprice)}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">
                    {fmtMt(item.saleprice)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">
                    <span
                      className={`font-bold ${
                        item.pstock <= 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {item.pstock}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={item.pstock <= 0}
                        onClick={() => {
                          setTransferTarget(item);
                          setTransferQty('1');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#12427a] hover:bg-[#0d325e] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                        title="Transferir para Ambiente do Caixa"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        <span>Transferir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditArmazem(item)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Editar"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteArmazem(item)}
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

      {/* Modal Criar/Editar Armazem */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                {editingItem ? 'Editar Produto no Armazém' : 'Registar Produto no Armazém'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveArmazem} className="space-y-4">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    Stock {editingItem ? '(somente leitura)' : 'Inicial'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={Boolean(editingItem)}
                    value={pstock}
                    onChange={(e) => setPstock(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-sm font-mono-tabular disabled:opacity-60"
                  />
                </div>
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
                  {editingItem ? 'Guardar Alterações' : 'Registar no Armazém'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Transferir para POS */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Transferir para o Catálogo do Caixa
              </h3>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-xs space-y-1">
              <div className="font-semibold text-slate-800 dark:text-white">{transferTarget.pname}</div>
              <div className="text-slate-500">
                Stock disponível no armazém:{' '}
                <strong className="font-mono-tabular text-slate-900 dark:text-white">
                  {transferTarget.pstock}
                </strong>
              </div>
            </div>
            <form onSubmit={handleTransferSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Quantidade a Transferir
                </label>
                <input
                  type="number"
                  min={1}
                  max={transferTarget.pstock}
                  required
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#12427a] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  Confirmar Transferência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
