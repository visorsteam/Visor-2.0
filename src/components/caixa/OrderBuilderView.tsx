import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Percent,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  AttendantPrefs,
  CategoryRecord,
  OrderCartLine,
  OrderContextResponse,
  ProductRecord,
} from '../../types/siva';
import { caixaApi, formatInvoiceNum, formatMt, playAddBeep } from './api';

export type OrderMode = 'create' | 'add' | 'edit';

interface OrderBuilderViewProps {
  token: string;
  mode: OrderMode;
  codMesa: string;
  clientName: string;
  invoiceId?: number;
  dataCaixa: string;
  prefs: AttendantPrefs;
  onCancel: () => void;
  onSavedToMesas: (message: string) => void;
  onSavedToPay: (invoiceId: number, codMesa: string, message: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

const PRODUCTS_PER_PAGE = 12;

export function OrderBuilderView({
  token,
  mode,
  codMesa,
  clientName,
  invoiceId,
  dataCaixa,
  prefs,
  onCancel,
  onSavedToMesas,
  onSavedToPay,
  onNotify,
}: OrderBuilderViewProps) {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [page, setPage] = useState(1);

  const [cart, setCart] = useState<OrderCartLine[]>([]);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = useState<number | null>(null);

  // Edit / Add context
  const [editCtx, setEditCtx] = useState<OrderContextResponse | null>(null);
  const [origQtyByPid, setOrigQtyByPid] = useState<Record<number, number>>({});

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const prodResp = await caixaApi<{
          products: ProductRecord[];
          categories: CategoryRecord[];
        }>(`/api/caixa/products?inStockOnly=${mode === 'edit' ? 'false' : 'true'}`, token);

        if (!active) return;
        setProducts(prodResp.products);
        setCategories(prodResp.categories);

        if ((mode === 'edit' || mode === 'add') && invoiceId) {
          const ctx = await caixaApi<OrderContextResponse>(
            `/api/caixa/orders/${invoiceId}`,
            token
          );
          if (!active) return;
          setEditCtx(ctx);

          if (mode === 'edit') {
            const origMap: Record<number, number> = {};
            const initialCart: OrderCartLine[] = ctx.details.map((d) => {
              origMap[d.product_id] = (origMap[d.product_id] ?? 0) + d.qty;
              const isFractional = !Number.isInteger(d.qty);
              return {
                product_id: d.product_id,
                product_name: d.product_name,
                qty: d.qty,
                price: d.price,
                total: d.total,
                t_iva: d.t_iva,
                unit: isFractional ? 'kg' : prefs.default_unit,
              };
            });
            setOrigQtyByPid(origMap);
            setCart(initialCart);
          }
        }
      } catch (err) {
        if (active) {
          onNotify(
            'error',
            'Erro ao Carregar Pedido',
            err instanceof Error ? err.message : 'Falha ao carregar produtos.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [token, mode, invoiceId, prefs.default_unit, onNotify]);

  // Stock disponível real considerando modo edit (que devolve itens antigos antes de validar)
  function getAvailableStock(pid: number): number {
    const prod = products.find((p) => p.pid === pid);
    const base = prod ? prod.pstock : 0;
    return mode === 'edit' ? base + (origQtyByPid[pid] ?? 0) : base;
  }

  function getProductIvaRate(pid: number): number {
    const prod = products.find((p) => p.pid === pid);
    return prod ? prod.iva : 0;
  }

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (mode !== 'edit' && p.pstock <= 0) return false;
      if (selectedCategory !== 'all' && p.pcategory !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.pname.toLowerCase().includes(q) ||
        p.pcategory.toLowerCase().includes(q) ||
        p.codebar.toLowerCase().includes(q)
      );
    });
  }, [products, mode, selectedCategory, search]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const pagedProducts = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);
  }, [filteredProducts, page, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [search, selectedCategory]);

  function handleAddProduct(prod: ProductRecord) {
    const maxAvail = getAvailableStock(prod.pid);
    const existingIdx = cart.findIndex((item) => item.product_id === prod.pid);

    if (existingIdx !== -1) {
      const existing = cart[existingIdx];
      const step = existing.unit === 'kg' ? 0.5 : 1;
      const nextQty = Number((existing.qty + step).toFixed(2));
      if (nextQty > maxAvail) {
        onNotify(
          'warning',
          'Stock Insuficiente',
          `${prod.pname} possui apenas ${maxAvail} em stock.`
        );
        return;
      }
      updateCartRow(existingIdx, nextQty, existing.unit || prefs.default_unit);
    } else {
      if (maxAvail <= 0) {
        onNotify('warning', 'Sem Stock', `${prod.pname} está esgotado.`);
        return;
      }
      const initQty = 1;
      const lineTotal = Number((initQty * prod.saleprice).toFixed(2));
      const lineIva = Number((lineTotal * (prod.iva / 100)).toFixed(2));
      setCart((prev) => [
        ...prev,
        {
          product_id: prod.pid,
          product_name: prod.pname,
          qty: initQty,
          price: prod.saleprice,
          total: lineTotal,
          t_iva: lineIva,
          unit: prefs.default_unit,
        },
      ]);
    }

    if (prefs.sound_feedback === 1) {
      playAddBeep();
    }
  }

  function updateCartRow(idx: number, nextQtyRaw: number, unit: 'un' | 'kg') {
    setCart((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const maxAvail = getAvailableStock(item.product_id);
        let qty = Number.isFinite(nextQtyRaw) ? nextQtyRaw : 0;
        if (unit === 'un') {
          qty = Math.max(1, Math.round(qty));
        } else {
          qty = Math.max(0.01, Number(qty.toFixed(2)));
        }
        if (qty > maxAvail) {
          onNotify(
            'warning',
            'Quantidade Ajustada',
            `Máximo disponível para ${item.product_name}: ${maxAvail}.`
          );
          qty = maxAvail;
        }
        const total = Number((qty * item.price).toFixed(2));
        const ivaRate = getProductIvaRate(item.product_id);
        const t_iva = Number((total * (ivaRate / 100)).toFixed(2));
        return { ...item, qty, unit, total, t_iva };
      })
    );
  }

  function handleRemoveLine(idx: number) {
    if (prefs.confirm_remove === 1 && confirmRemoveIdx !== idx) {
      setConfirmRemoveIdx(idx);
      return;
    }
    setConfirmRemoveIdx(null);
    setCart((prev) => prev.filter((_, i) => i !== idx));
  }

  const cartSubtotal = useMemo(
    () => Number(cart.reduce((acc, i) => acc + i.total, 0).toFixed(2)),
    [cart]
  );
  const cartIva = useMemo(
    () => Number(cart.reduce((acc, i) => acc + i.t_iva, 0).toFixed(2)),
    [cart]
  );
  const cartTotal = Number((cartSubtotal + cartIva).toFixed(2));

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      onNotify(
        'warning',
        'Nenhum Item Selecionado',
        'Adicione pelo menos um produto antes de processar o pedido.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const itemsPayload = cart.map((c) => ({
        product_id: c.product_id,
        qty: c.qty,
      }));

      if (mode === 'create') {
        const res = await caixaApi<{
          invoice: { invoice_id: number; mesa: string };
          redirectTo: 'pagar' | 'mesa';
        }>('/api/caixa/orders', token, {
          method: 'POST',
          body: JSON.stringify({
            mesa: codMesa,
            clientName,
            items: itemsPayload,
          }),
        });

        const invLabel = formatInvoiceNum(res.invoice.invoice_id);
        if (res.redirectTo === 'pagar') {
          onSavedToPay(
            res.invoice.invoice_id,
            '55',
            `Fatura #${invLabel} pronta para liquidação no balcão.`
          );
        } else {
          onSavedToMesas(`Mesa ${codMesa} atualizada com a fatura #${invLabel}.`);
        }
      } else if (mode === 'add' && invoiceId) {
        await caixaApi(`/api/caixa/orders/${invoiceId}/add`, token, {
          method: 'POST',
          body: JSON.stringify({ items: itemsPayload }),
        });
        onSavedToMesas(
          `Produtos adicionados à Mesa ${codMesa} (Fatura #${formatInvoiceNum(invoiceId)}).`
        );
      } else if (mode === 'edit' && invoiceId) {
        await caixaApi(`/api/caixa/orders/${invoiceId}`, token, {
          method: 'PUT',
          body: JSON.stringify({ items: itemsPayload }),
        });
        onSavedToPay(
          invoiceId,
          editCtx?.mesa || codMesa,
          `Venda #${formatInvoiceNum(invoiceId)} atualizada com sucesso.`
        );
      }
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Processar Pedido',
        err instanceof Error ? err.message : 'Falha ao gravar o pedido.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMesaAction(action: 'reactivate' | 'cancel') {
    const targetMesa = editCtx?.mesa || codMesa;
    setSubmitting(true);
    try {
      const res = await caixaApi<{ mesa: { status: 0 | 1 | 2 }; message: string }>(
        `/api/caixa/mesas/${encodeURIComponent(targetMesa)}/status`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        }
      );
      if (action === 'cancel') {
        onSavedToMesas(res.message);
      } else {
        onNotify('success', 'Mesa Reativada', res.message);
        if (editCtx) {
          setEditCtx({ ...editCtx, mesaStatus: res.mesa.status });
        }
      }
    } catch (err) {
      onNotify(
        'error',
        'Erro na Mesa',
        err instanceof Error ? err.message : 'Não foi possível alterar estado da mesa.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isBalcao = parseInt(codMesa, 10) === 55;
  const displayClient = editCtx?.clientName || clientName || (isBalcao ? 'Balcão' : codMesa);

  return (
    <div className="space-y-4">
      {/* Header do Pedido (botão Voltar próximo da navbar) */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Terminal de Vendas · Lançamento de Consumo
          </p>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            {mode === 'create'
              ? isBalcao
                ? 'Venda ao Balcão (55)'
                : `Novo Pedido — Mesa ${codMesa}`
              : mode === 'add'
              ? `Adicionar à Mesa ${codMesa} (#${formatInvoiceNum(invoiceId || 0)})`
              : `Editar Venda #${formatInvoiceNum(invoiceId || 0)} (Mesa ${editCtx?.mesa || codMesa})`}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Cliente: <strong className="font-semibold text-slate-900 dark:text-slate-200">{displayClient}</strong> · Data do Caixa:{' '}
            <span className="font-mono-tabular font-medium">{dataCaixa}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'edit' && !isBalcao && (
            <>
              {editCtx && editCtx.mesaStatus !== 1 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleMesaAction('reactivate')}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reativar Mesa</span>
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleMesaAction('cancel')}
                className="h-9 px-3.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Libertar / Cancelar Mesa</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-3.5 rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-100 hover:bg-sky-200 dark:bg-sky-900/45 dark:hover:bg-sky-900/75 text-[#0b264a] dark:text-sky-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar às Mesas</span>
          </button>
        </div>
      </div>

      {/* KPIs de Totais ao Vivo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-gradient-to-br from-amber-700 via-amber-600 to-orange-600 text-white p-4 shadow-sm shadow-amber-950/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-100">IVA Calculado</span>
            <Percent className="w-3.5 h-3.5 text-amber-200" />
          </div>
          <div className="font-mono-tabular text-xl font-extrabold mt-1.5 tracking-tight">
            {formatMt(cartIva)}
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 text-white p-4 shadow-sm shadow-emerald-950/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-100">
              {mode === 'add' ? 'Subtotal Adicional' : 'Subtotal'}
            </span>
            <Layers className="w-3.5 h-3.5 text-emerald-200" />
          </div>
          <div className="font-mono-tabular text-xl font-extrabold mt-1.5 tracking-tight">
            {formatMt(cartSubtotal)}
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#0b264a] via-[#123d73] to-[#1a5296] text-white p-4 shadow-sm shadow-slate-900/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sky-100">
              {mode === 'add' ? 'Total Adicional' : 'Total do Pedido'}
            </span>
            <ShoppingBag className="w-3.5 h-3.5 text-sky-200" />
          </div>
          <div className="font-mono-tabular text-xl font-extrabold mt-1.5 tracking-tight">
            {formatMt(cartTotal)}
          </div>
        </div>

        {mode === 'add' && editCtx?.invoice && (
          <>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Total Anterior
              </div>
              <div className="font-mono-tabular text-xl font-extrabold text-slate-900 dark:text-white mt-1.5 tracking-tight">
                {formatMt(editCtx.invoice.total)}
              </div>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-sky-700 to-indigo-700 text-white p-4 shadow-sm">
              <div className="text-xs font-semibold text-sky-100">Novo Total Final</div>
              <div className="font-mono-tabular text-xl font-extrabold mt-1.5 tracking-tight">
                {formatMt(editCtx.invoice.total + cartTotal)}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Área Principal: Catálogo (3 colunas x 4 linhas = 12 cards) + Carrinho encostado à direita */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Catálogo de Produtos (3 colunas x 4 linhas = 12 por página) */}
        <section className="xl:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="bg-gradient-to-r from-[#0b264a] via-[#12427a] to-[#165196] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-sky-200 shrink-0" />
              <span>Produtos Disponíveis</span>
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-sky-100">
              {filteredProducts.length} itens no catálogo
            </span>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Pesquisar produto ou código..."
                  className="w-full h-10 pl-10 pr-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
              >
                <option value="all">Todas as categorias</option>
                {categories.map((cat) => (
                  <option key={cat.catid} value={cat.category}>
                    {cat.category}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 py-2">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
                  />
                ))}
              </div>
            ) : pagedProducts.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum produto encontrado com stock disponível.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {pagedProducts.map((prod) => {
                  const avail = getAvailableStock(prod.pid);
                  const inCart = cart.find((c) => c.product_id === prod.pid);
                  const isLowStock = avail <= 5;
                  return (
                    <button
                      key={prod.pid}
                      type="button"
                      onClick={() => handleAddProduct(prod)}
                      className={`group text-left rounded-xl border overflow-hidden transition-all duration-150 flex flex-col cursor-pointer ${
                        inCart
                          ? 'border-emerald-500 dark:border-emerald-500 bg-gradient-to-br from-emerald-50 via-[#ecfdf5] to-teal-50/90 dark:from-emerald-950/55 dark:via-emerald-950/35 dark:to-slate-900 shadow-[0_6px_16px_-6px_rgba(5,150,105,0.28)] ring-1 ring-emerald-500/30'
                          : 'border-[#d3e3f5] dark:border-slate-700/80 bg-gradient-to-br from-[#eff6fe] via-[#f6fafe] to-[#e7f1fc] dark:from-slate-800/90 dark:via-slate-800/75 dark:to-slate-900/95 shadow-[0_2px_6px_-2px_rgba(11,38,74,0.06)] hover:border-orange-400 dark:hover:border-orange-400 hover:from-[#e4f0fd] hover:to-[#dcebfb] dark:hover:from-slate-800 dark:hover:to-slate-800/90 hover:shadow-[0_8px_18px_-8px_rgba(249,115,22,0.28)] hover:-translate-y-0.5'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-[2.5px] w-full bg-gradient-to-r from-orange-500 via-orange-500 to-amber-500 shrink-0"
                      />

                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 w-full">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-[10.5px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 truncate">
                              {prod.pcategory} ·{' '}
                              <span
                                className={`font-mono-tabular ${
                                  isLowStock
                                    ? 'text-amber-600 dark:text-amber-400 font-bold'
                                    : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                Stock {avail}
                              </span>
                            </div>
                            <div className="font-display font-extrabold text-[13.5px] text-[#0b264a] dark:text-white group-hover:text-[#0984e3] dark:group-hover:text-sky-300 leading-tight line-clamp-2 min-h-[2.05rem] transition-colors">
                              {prod.pname}
                            </div>
                          </div>

                          <span
                            className={`h-6 rounded-lg inline-flex items-center justify-center shrink-0 transition-all font-mono-tabular text-[11px] font-extrabold ${
                              inCart
                                ? 'px-2 bg-emerald-600 text-white shadow-xs'
                                : 'w-6 bg-gradient-to-br from-[#0b264a] to-[#12427a] text-white group-hover:from-[#0984e3] group-hover:to-[#0770c2] shadow-xs'
                            }`}
                          >
                            {inCart ? `×${inCart.qty}` : <Plus className="w-3.5 h-3.5" />}
                          </span>
                        </div>

                        <div
                          className={`flex items-baseline justify-between gap-2 pt-1.5 border-t ${
                            inCart
                              ? 'border-emerald-200/80 dark:border-emerald-800/60'
                              : 'border-slate-200/70 dark:border-slate-700/70'
                          }`}
                        >
                          <div className="flex items-baseline gap-1">
                            <span
                              className={`font-mono-tabular font-black text-[15px] tracking-tight ${
                                inCart
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-[#12427a] dark:text-sky-300'
                              }`}
                            >
                              {prod.saleprice.toLocaleString('pt-PT', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                            <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                              MT
                            </span>
                          </div>

                          {inCart ? (
                            <span className="font-mono-tabular text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                              {formatMt(inCart.total)}
                            </span>
                          ) : (
                            <span className="text-[10.5px] font-semibold text-[#0984e3] dark:text-sky-400 opacity-0 group-hover:opacity-100 transition-opacity">
                              Adicionar
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        aria-hidden="true"
                        className="h-[2.5px] w-full bg-gradient-to-r from-orange-500 via-orange-500 to-amber-500 shrink-0"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Paginação */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
                <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
                  Página {page} de {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <span>Seguinte</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Itens Selecionados do Pedido — topo colorido contínuo por trás do botão */}
        <section className="xl:col-span-5 xl:sticky xl:top-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <form onSubmit={handleSubmitOrder}>
            <div className="bg-gradient-to-r from-[#0b264a] via-[#12427a] to-[#165196] text-white px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <h2 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-sky-200 shrink-0" />
                  <span>Itens do Pedido ({cart.length})</span>
                </h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-xs font-semibold text-rose-200 hover:text-white hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Limpar
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || cart.length === 0}
                className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'A gravar...'
                    : mode === 'create'
                    ? isBalcao
                      ? 'Finalizar no Balcão'
                      : 'Processar Pedido na Mesa'
                    : mode === 'add'
                    ? 'Adicionar Produtos à Conta'
                    : 'Atualizar e Ir para Pagamento'}
                </span>
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="py-14 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500 dark:text-slate-400">
                  Selecione um produto à esquerda para iniciar a lista do pedido.
                </div>
              ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                      <th className="py-2.5 px-2.5">Produto</th>
                      <th className="py-2.5 px-2">Unid.</th>
                      <th className="py-2.5 px-2 w-16">Qtd</th>
                      <th className="py-2.5 px-2 text-right">Preço</th>
                      <th className="py-2.5 px-2 text-right">Total</th>
                      <th className="py-2.5 px-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                    {cart.map((item, idx) => {
                      const avail = getAvailableStock(item.product_id);
                      const unit = item.unit || 'un';
                      return (
                        <tr key={item.product_id}>
                          <td className="py-2.5 px-2.5">
                            <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                              {item.product_name}
                            </div>
                            <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                              Stock disp.: {avail}
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={unit}
                              onChange={(e) =>
                                updateCartRow(idx, item.qty, e.target.value as 'un' | 'kg')
                              }
                              className="h-8 px-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            >
                              <option value="un">Un</option>
                              <option value="kg">Kg</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              step={unit === 'kg' ? '0.01' : '1'}
                              min={unit === 'kg' ? '0.01' : '1'}
                              max={avail}
                              value={item.qty}
                              onChange={(e) =>
                                updateCartRow(idx, Number(e.target.value), unit)
                              }
                              className="w-16 h-8 px-1.5 text-xs sm:text-sm font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                            {item.price.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {item.total.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(idx)}
                              className={`h-8 px-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                confirmRemoveIdx === idx
                                  ? 'bg-red-600 text-white'
                                  : 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                              }`}
                              title="Remover item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {confirmRemoveIdx === idx && <span>Confirmar?</span>}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

              <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  Subtotal: {formatMt(cartSubtotal)} · IVA: {formatMt(cartIva)}
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  Total a processar:{' '}
                  <strong className="font-mono-tabular text-lg font-extrabold text-[#0b264a] dark:text-sky-300">
                    {formatMt(cartTotal)}
                  </strong>
                </div>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
