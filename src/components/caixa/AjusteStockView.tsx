import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Sliders, X } from 'lucide-react';
import type { AjustesResponse, ProductRecord } from '../../types/siva';
import { caixaApi, formatMt } from './api';

interface AjusteStockViewProps {
  token: string;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export function AjusteStockView({ token, onNotify }: AjusteStockViewProps) {
  const [data, setData] = useState<AjustesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [modalProd, setModalProd] = useState<ProductRecord | null>(null);
  const [qtyQuebra, setQtyQuebra] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAjustes = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await caixaApi<AjustesResponse>('/api/caixa/ajustes', token);
      setData(resp);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Carregar Stock',
        err instanceof Error ? err.message : 'Falha ao obter lista de produtos.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void loadAjustes();
  }, [loadAjustes]);

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.products;
    return data.products.filter(
      (p) =>
        p.pname.toLowerCase().includes(q) ||
        p.pcategory.toLowerCase().includes(q) ||
        String(p.pid).includes(q)
    );
  }, [data, search]);

  function openModal(prod: ProductRecord) {
    if (prod.pstock <= 0) {
      onNotify('warning', 'Stock Zerado', 'Produto sem stock disponível para registar quebra.');
      return;
    }
    setModalProd(prod);
    setQtyQuebra('');
  }

  async function handleSaveBreakage(e: React.FormEvent) {
    e.preventDefault();
    if (!modalProd) return;
    const val = Number(qtyQuebra);
    if (!Number.isFinite(val) || val <= 0) {
      onNotify('warning', 'Campo Obrigatório', 'Informe uma quantidade de quebra positiva.');
      return;
    }
    if (val > modalProd.pstock) {
      onNotify(
        'warning',
        'Quantidade Inválida',
        'A quantidade de quebra não pode ser maior que o estoque atual.'
      );
      return;
    }
    setBusy(true);
    try {
      const resp = await caixaApi<{ message: string }>('/api/caixa/ajustes', token, {
        method: 'POST',
        body: JSON.stringify({
          productId: modalProd.pid,
          stockQuebra: val,
        }),
      });
      onNotify('success', 'Quebra Registada', resp.message);
      setModalProd(null);
      await loadAjustes();
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Registar Quebra',
        err instanceof Error ? err.message : 'Falha ao gravar ajuste de stock.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Inventário do Posto de Venda
          </p>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Ajuste de Stock · Registar Quebras
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Registo de quebras de inventário (<strong>tbl_quebra_stock</strong>) com dedução imediata do stock.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar produto ou código..."
            className="w-full h-10 pl-10 pr-3.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white shadow-xs"
          />
        </div>
      </div>

      {/* Lista de Produtos */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
          Lista de Produtos ({filteredProducts.length})
        </h2>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            A carregar inventário...
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white sticky top-0">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-3">Cód.</th>
                  <th className="py-3 px-3">Produto</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3 text-right">Preço Compra</th>
                  <th className="py-3 px-3 text-right">Preço Venda</th>
                  <th className="py-3 px-3 text-right">Stock</th>
                  <th className="py-3 px-3 text-right">Ajuste</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProducts.map((p) => (
                  <tr key={p.pid} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-3 font-mono-tabular text-slate-500 dark:text-slate-400">
                      #{p.pid}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                      {p.pname}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                      {p.pcategory}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-slate-600 dark:text-slate-400">
                      {formatMt(p.purchaseprice)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {formatMt(p.saleprice)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-tabular font-bold ${
                        p.pstock <= 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {p.pstock}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => openModal(p)}
                        className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Ajustar</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quebras do Dia */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
          Lista de Quebras do Dia ({data?.today || '—'})
        </h2>

        {!data || data.breakages.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhuma quebra registada na data de hoje.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-3">Cód.</th>
                  <th className="py-3 px-3">Produto</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3 text-right">Stock Ant.</th>
                  <th className="py-3 px-3 text-right">Quebra</th>
                  <th className="py-3 px-3 text-right">Restante</th>
                  <th className="py-3 px-3">Operador</th>
                  <th className="py-3 px-3">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.breakages.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-3 font-mono-tabular text-slate-500 dark:text-slate-400">
                      #{b.id_produto}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                      {b.product_name}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                      {b.product_category}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">
                      {b.stock_anterior}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-red-600 dark:text-red-400 font-bold">
                      -{b.stock_quebra}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold">
                      {b.remaining}
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      {b.user_name}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-600 dark:text-slate-400">
                      {b.data}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Ajustar Stock */}
      {modalProd && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Ajustar Estoque</h3>
              <button
                type="button"
                onClick={() => setModalProd(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBreakage} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Produto (#{modalProd.pid})
                </label>
                <input
                  type="text"
                  readOnly
                  value={modalProd.pname}
                  className="w-full h-10 px-3 text-sm font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Stock Atual
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={modalProd.pstock}
                    className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Quantidade de Quebra
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={modalProd.pstock}
                    autoFocus
                    required
                    value={qtyQuebra}
                    onChange={(e) => setQtyQuebra(e.target.value)}
                    className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalProd(null)}
                  className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'A registar...' : 'Guardar Quebra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
