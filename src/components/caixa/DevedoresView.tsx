import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileDown,
  Lock,
  Printer,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ControlDevidaDetailResponse,
  DevedoresResponse,
  EmpresaInfo,
  ReceiptPayload,
} from '../../types/siva';
import { PaymentMethodIcon } from '../PaymentMethodIcon';
import { PrintReportModal, type PrintReportPayload } from '../PrintReportModal';
import { caixaApi, formatInvoiceNum, formatMt } from './api';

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

interface DevedoresViewProps {
  token: string;
  initialLiquidateInvoiceId?: number | null;
  onClearInitialLiquidate: () => void;
  onOpenReceipt: (receipt: ReceiptPayload) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export function DevedoresView({
  token,
  initialLiquidateInvoiceId,
  onClearInitialLiquidate,
  onOpenReceipt,
  onNotify,
}: DevedoresViewProps) {
  const [date1Filter, setDate1Filter] = useState('');
  const [date2Filter, setDate2Filter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState<DevedoresResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Modal Acesso Negado (preservado de relatorio_devedor.php)
  const [accessDeniedModal, setAccessDeniedModal] = useState(false);

  // Detalhe control_devida.php
  const [controlDetail, setControlDetail] = useState<ControlDevidaDetailResponse | null>(null);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [pCash, setPCash] = useState('0');
  const [pMpesa, setPMpesa] = useState('0');
  const [pEmola, setPEmola] = useState('0');
  const [pPos, setPPos] = useState('0');
  const [busy, setBusy] = useState(false);
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);

  const loadList = useCallback(
    async (d1: string, d2: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (d1) params.set('date_1', d1);
        if (d2) params.set('date_2', d2);
        const q = params.toString() ? `?${params.toString()}` : '';
        const resp = await caixaApi<DevedoresResponse>(`/api/caixa/devedores${q}`, token);
        setData(resp);
        return resp;
      } catch (err) {
        onNotify(
          'error',
          'Erro ao Carregar Devedores',
          err instanceof Error ? err.message : 'Falha ao obter lista de devedores.'
        );
        return null;
      } finally {
        setLoading(false);
      }
    },
    [token, onNotify]
  );

  const openControlDevida = useCallback(
    async (invoiceId: number, canLiquidateFlag: boolean) => {
      if (!canLiquidateFlag) {
        setAccessDeniedModal(true);
        return;
      }
      try {
        const detail = await caixaApi<ControlDevidaDetailResponse>(
          `/api/caixa/devida/${invoiceId}`,
          token
        );
        setControlDetail(detail);
        setPCash(String(detail.debt.valor));
        setPMpesa('0');
        setPEmola('0');
        setPPos('0');
      } catch (err) {
        onNotify(
          'error',
          'Erro ao Abrir Dívida',
          err instanceof Error ? err.message : 'Não foi possível abrir detalhe da dívida.'
        );
      }
    },
    [token, onNotify]
  );

  useEffect(() => {
    async function init() {
      const resp = await loadList(date1Filter, date2Filter);
      if (resp && initialLiquidateInvoiceId) {
        await openControlDevida(initialLiquidateInvoiceId, resp.canLiquidate);
        onClearInitialLiquidate();
      }
    }
    void init();
  }, [loadList, date1Filter, date2Filter, initialLiquidateInvoiceId, onClearInitialLiquidate, openControlDevida]);

  async function handlePayInstallment(e: React.FormEvent) {
    e.preventDefault();
    if (!controlDetail) return;
    setBusy(true);
    try {
      const resp = await caixaApi<{ message: string }>(
        `/api/caixa/devida/${controlDetail.invoice.invoice_id}/pay`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            cash: Number(pCash) || 0,
            mpesa: Number(pMpesa) || 0,
            emola: Number(pEmola) || 0,
            pos: Number(pPos) || 0,
          }),
        }
      );
      onNotify('success', 'Amortização Registada', resp.message);
      setPayModalOpen(false);
      await openControlDevida(controlDetail.invoice.invoice_id, true);
      await loadList(date1Filter, date2Filter);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Amortizar Dívida',
        err instanceof Error ? err.message : 'Não foi possível processar pagamento.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalizeDebt() {
    if (!controlDetail) return;
    setBusy(true);
    try {
      const resp = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/devida/${controlDetail.invoice.invoice_id}/finalize`,
        token,
        { method: 'POST' }
      );
      onNotify('success', 'Dívida Finalizada', 'Conta liquidada e marcada como paga.');
      setControlDetail(null);
      onOpenReceipt(resp.receipt);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Finalizar',
        err instanceof Error ? err.message : 'Não foi possível finalizar a dívida.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePrintDebtReceipt(invoiceId: number) {
    try {
      const resp = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/receipt/${invoiceId}?kind=divida`,
        token
      );
      onOpenReceipt(resp.receipt);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Gerar Recibo',
        err instanceof Error ? err.message : 'Não foi possível carregar o recibo da conta.'
      );
    }
  }

  if (controlDetail) {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
              Conta Corrente · Liquidação
            </p>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Liquidação da Venda #{formatInvoiceNum(controlDetail.invoice.invoice_id)}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Cliente: <strong className="font-semibold text-slate-900 dark:text-white">{controlDetail.clientName}</strong> · Celular:{' '}
              <span className="font-mono-tabular">{controlDetail.debt.celular}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePrintDebtReceipt(controlDetail.invoice.invoice_id)}
              className="h-9 px-3.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Recibo</span>
            </button>
            <button
              type="button"
              onClick={() => setControlDetail(null)}
              className="h-9 px-3.5 rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-100 hover:bg-sky-200 dark:bg-sky-900/45 dark:hover:bg-sky-900/75 text-xs sm:text-sm font-bold text-[#0b264a] dark:text-sky-100 inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar aos Devedores</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-r from-[#0b264a] to-[#164b8c] text-white p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
          <div>
            <div className="text-xs font-semibold text-sky-100/90">Saldo Devedor Atual</div>
            <div className="font-mono-tabular text-3xl font-extrabold tracking-tight mt-1">
              {formatMt(controlDetail.debt.valor)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {controlDetail.debt.valor > 0 && (
              <button
                type="button"
                onClick={() => setPayModalOpen(true)}
                className="h-10 px-5 rounded-xl bg-white text-[#0b264a] hover:bg-sky-50 text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                <span>Registar Pagamento</span>
              </button>
            )}

            {controlDetail.debt.valor === 0 && controlDetail.debt.estado === 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleFinalizeDebt()}
                className="h-10 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{busy ? 'A finalizar...' : 'Finalizar Dívida'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Itens da Venda */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Detalhes da Venda em Dívida
          </h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-2.5 px-3">Produto</th>
                  <th className="py-2.5 px-3 text-right">Qtd</th>
                  <th className="py-2.5 px-3 text-right">Preço Unit.</th>
                  <th className="py-2.5 px-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular">
                {controlDetail.details.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-white">
                      {d.product_name}
                    </td>
                    <td className="py-2.5 px-3 text-right">{d.qty}</td>
                    <td className="py-2.5 px-3 text-right">{d.price.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{d.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Pagamentos Parciais / Totais */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Histórico de Pagamentos desta Dívida
          </h2>
          {controlDetail.payments.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Ainda não foram registadas amortizações para esta dívida.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                    <th className="py-2.5 px-3">Data</th>
                    <th className="py-2.5 px-3 text-right">M-Pesa</th>
                    <th className="py-2.5 px-3 text-right">E-Mola</th>
                    <th className="py-2.5 px-3 text-right">Cash</th>
                    <th className="py-2.5 px-3 text-right">POS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular">
                  {controlDetail.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3">{p.data}</td>
                      <td className="py-2.5 px-3 text-right">{p.mpesa.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right">{p.emola.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right">{p.cash.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right">{p.pos.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Modal Amortização (control_devida.php) */}
        {payModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-4 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">
                  Amortizar Dívida · {formatMt(controlDetail.debt.valor)}
                </h3>
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handlePayInstallment} className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      <PaymentMethodIcon method="cash" size="xs" />
                      <span>CASH (MT)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pCash}
                      onChange={(e) => setPCash(e.target.value)}
                      className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      <PaymentMethodIcon method="mpesa" size="xs" />
                      <span>M-PESA (MT)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pMpesa}
                      onChange={(e) => setPMpesa(e.target.value)}
                      className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      <PaymentMethodIcon method="emola" size="xs" />
                      <span>E-MOLA (MT)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pEmola}
                      onChange={(e) => setPEmola(e.target.value)}
                      className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      <PaymentMethodIcon method="pos" size="xs" />
                      <span>POS (MT)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pPos}
                      onChange={(e) => setPPos(e.target.value)}
                      className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPayModalOpen(false)}
                    className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Fechar
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'A registar...' : 'Pagar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  const filteredItems = (data?.items ?? []).filter((row) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      row.clientName.toLowerCase().includes(q) ||
      String(row.id_invoice).includes(q) ||
      String(row.celular).toLowerCase().includes(q) ||
      row.operatorName.toLowerCase().includes(q)
    );
  });

  const openCount = filteredItems.filter((i) => i.estado === 0).length;
  const paidCount = filteredItems.filter((i) => i.estado !== 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Contas Correntes de Clientes
          </p>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Relatório de Devedores
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Controlo de contas correntes (<strong>tbl_devida</strong>) e liquidação autorizada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar cliente, celular ou nº..."
              className="h-10 w-56 pl-10 pr-3 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white shadow-xs"
            />
          </div>
          <input
            type="date"
            value={date1Filter}
            onChange={(e) => setDate1Filter(e.target.value)}
            title="Data inicial ou dia específico"
            className="h-10 px-3 font-mono-tabular text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white shadow-xs"
          />
          <input
            type="date"
            value={date2Filter}
            onChange={(e) => setDate2Filter(e.target.value)}
            title="Data final (opcional)"
            className="h-10 px-3 font-mono-tabular text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white shadow-xs"
          />
          {(date1Filter || date2Filter || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setDate1Filter('');
                setDate2Filter('');
                setSearchQuery('');
              }}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Limpar
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadList(date1Filter, date2Filter)}
            className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>Buscar</span>
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => {
              if (!data) return;
              const openTotal = filteredItems
                .filter((i) => i.estado === 0)
                .reduce((acc, i) => acc + i.valor, 0);
              setPrintReport({
                type: 'lista-devedores',
                empresa: data.empresa ?? FALLBACK_EMPRESA,
                dia1: date1Filter,
                dia2: date2Filter,
                rows: filteredItems,
                total: openTotal,
              });
            }}
            className="h-10 px-4 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-emerald-900 dark:text-emerald-100 text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>Mapa PDF</span>
          </button>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-gradient-to-br from-rose-700 via-red-600 to-rose-600 text-white p-5 shadow-md shadow-rose-950/15">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-rose-100">Total de Dívidas em Aberto</span>
              <AlertCircle className="w-4 h-4 text-rose-200" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {formatMt(data.totalOpenDebt)}
            </div>
            <div className="text-xs text-rose-100/85 mt-1.5 font-medium">
              {openCount} conta(s) por liquidar
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#0b264a] via-[#123c73] to-[#1a5296] text-white p-5 shadow-md shadow-slate-900/10">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-sky-100">Total de Registos</span>
              <BookOpen className="w-4 h-4 text-sky-200" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {filteredItems.length}
            </div>
            <div className="text-xs text-sky-100/80 mt-1.5 font-medium">
              Contas correntes listadas no filtro
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 text-white p-5 shadow-md shadow-emerald-950/15">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-100">Contas Liquidadas</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-200" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {paidCount}
            </div>
            <div className="text-xs text-emerald-100/80 mt-1.5 font-medium">
              Dívidas já regularizadas
            </div>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        {loading || !data ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            A carregar devedores...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhum resultado encontrado.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-3">Cod. Venda</th>
                  <th className="py-3 px-3">Operador</th>
                  <th className="py-3 px-3">Mesa</th>
                  <th className="py-3 px-3">Cliente</th>
                  <th className="py-3 px-3">Celular</th>
                  <th className="py-3 px-3">Data</th>
                  <th className="py-3 px-3 text-right">Dívida</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-3 font-mono-tabular font-bold text-slate-900 dark:text-white">
                      #{formatInvoiceNum(row.id_invoice)}
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      {row.operatorName}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-600 dark:text-slate-400">
                      {row.mesa === '55' ? 'Balcão' : row.mesa}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900 dark:text-white">
                      {row.clientName}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-700 dark:text-slate-300">
                      {row.celular || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-600 dark:text-slate-400">
                      {row.data}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold">
                      {row.estado === 0 ? (
                        <span className="text-red-600 dark:text-red-400">
                          {formatMt(row.valor)}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          SEM DÍVIDA
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs font-bold">
                      <span
                        className={
                          row.estado === 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {row.estado === 0 ? 'Não paga' : 'Pago'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handlePrintDebtReceipt(row.id_invoice)}
                          className="h-8 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-xs font-bold text-emerald-900 dark:text-emerald-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
                          title="Imprimir Recibo da Conta"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Recibo</span>
                        </button>
                        {row.estado === 0 && (
                          <button
                            type="button"
                            onClick={() => void openControlDevida(row.id_invoice, data.canLiquidate)}
                            className="h-8 px-2.5 rounded-lg bg-[#0984e3] hover:bg-[#0773c7] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>Processar</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Acesso Negado (relatorio_devedor.php) */}
      {accessDeniedModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="bg-amber-600 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Acesso Negado</h3>
              <button
                type="button"
                onClick={() => setAccessDeniedModal(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Só admin pode liquidar por enquanto a dívida
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Entre em contacto com o administrador do sistema para processar este pagamento.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setAccessDeniedModal(false)}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                OK, Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
    </div>
  );
}
