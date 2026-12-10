import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CreditCard,
  Eye,
  FileDown,
  Layers,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  DiarioInvoiceRow,
  DiarioResponse,
  FechoDiaReportData,
  OrderContextResponse,
  ReceiptPayload,
  UserRole,
} from '../../types/siva';
import { PaymentMethodIcon } from '../PaymentMethodIcon';
import { PrintReportModal, type PrintReportPayload } from '../PrintReportModal';
import { caixaApi, formatInvoiceNum, formatMt } from './api';

interface DiarioViewProps {
  token: string;
  userRole: UserRole;
  defaultDate: string;
  onOpenReceipt: (receipt: ReceiptPayload) => void;
  onOpenLiquidateDebt: (invoiceId: number) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export function DiarioView({
  token,
  userRole,
  defaultDate,
  onOpenReceipt,
  onOpenLiquidateDebt,
  onNotify,
}: DiarioViewProps) {
  const canViewAll = userRole === 'admin' || userRole === 'dev' || userRole === 'gestor';

  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [scopeAll, setScopeAll] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [report, setReport] = useState<DiarioResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Modal Detalhes da Venda (detalhe_bar.php)
  const [detailModal, setDetailModal] = useState<OrderContextResponse | null>(null);

  // Modal Restaurar Venda (restaurar_venda.php)
  const [restoreRow, setRestoreRow] = useState<DiarioInvoiceRow | null>(null);
  const [rCash, setRCash] = useState('0');
  const [rMpesa, setRMpesa] = useState('0');
  const [rEmola, setREmola] = useState('0');
  const [rPos, setRPos] = useState('0');
  const [rRecebido, setRRecebido] = useState('0');
  const [restoring, setRestoring] = useState(false);
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);
  const [loadingFechoDia, setLoadingFechoDia] = useState(false);

  const loadReport = useCallback(
    async (dateStr: string, allOps: boolean, showToast = false) => {
      setLoading(true);
      try {
        const data = await caixaApi<DiarioResponse>(
          `/api/caixa/diario?date=${encodeURIComponent(dateStr)}&scope=${allOps ? 'all' : 'self'}`,
          token
        );
        setReport(data);
        if (showToast) {
          if (data.salesCount > 0) {
            onNotify(
              'success',
              'Relatório Carregado',
              `${data.salesCount} venda(s) encontrada(s) para ${dateStr}.`
            );
          } else {
            onNotify(
              'info',
              'Sem Movimentos',
              `Não existem vendas registadas para a data ${dateStr}.`
            );
          }
        }
      } catch (err) {
        onNotify(
          'error',
          'Erro ao Carregar Diário',
          err instanceof Error ? err.message : 'Falha ao consultar relatório diário.'
        );
      } finally {
        setLoading(false);
      }
    },
    [token, onNotify]
  );

  useEffect(() => {
    void loadReport(selectedDate, scopeAll, false);
  }, [loadReport, selectedDate, scopeAll]);

  async function handleInspectDetails(invoiceId: number) {
    try {
      const ctx = await caixaApi<OrderContextResponse>(
        `/api/caixa/orders/${invoiceId}`,
        token
      );
      setDetailModal(ctx);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Abrir Detalhes',
        err instanceof Error ? err.message : 'Não foi possível carregar itens da venda.'
      );
    }
  }

  async function handlePrintInvoice(invoiceId: number) {
    try {
      const res = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/receipt/${invoiceId}?kind=venda`,
        token
      );
      onOpenReceipt(res.receipt);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Gerar Recibo',
        err instanceof Error ? err.message : 'Falha ao preparar talão.'
      );
    }
  }

  async function handleOpenFechoDia() {
    setLoadingFechoDia(true);
    try {
      const data = await caixaApi<FechoDiaReportData>(
        `/api/caixa/fecho-dia?dia=${encodeURIComponent(selectedDate)}&dia2=${encodeURIComponent(selectedDate)}&scope=${scopeAll ? 'all' : 'self'}`,
        token
      );
      setPrintReport({ type: 'fecho-dia', data });
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Gerar Fecho do Dia',
        err instanceof Error ? err.message : 'Não foi possível gerar o mapa de fecho do dia.'
      );
    } finally {
      setLoadingFechoDia(false);
    }
  }

  function openRestoreModal(row: DiarioInvoiceRow) {
    setRestoreRow(row);
    setRCash(String(row.total));
    setRMpesa('0');
    setREmola('0');
    setRPos('0');
    setRRecebido(String(Math.round(row.total)));
  }

  async function handleConfirmRestore(e: React.FormEvent) {
    e.preventDefault();
    if (!restoreRow) return;
    const cash = Math.max(0, Number(rCash) || 0);
    const mpesa = Math.max(0, Number(rMpesa) || 0);
    const emola = Math.max(0, Number(rEmola) || 0);
    const pos = Math.max(0, Number(rPos) || 0);
    if (cash + mpesa + emola + pos <= 0) {
      onNotify('warning', 'Método Obrigatório', 'Deve informar pelo menos um método de pagamento!');
      return;
    }

    setRestoring(true);
    try {
      const res = await caixaApi<{ message: string }>(
        `/api/caixa/orders/${restoreRow.invoice_id}/restore-payment`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            cash,
            mpesa,
            emola,
            pos,
            valorRecebido: Math.max(0, Number(rRecebido) || 0),
          }),
        }
      );
      onNotify('success', 'Pagamento Restaurado', res.message);
      setRestoreRow(null);
      await loadReport(selectedDate, scopeAll, false);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Restaurar',
        err instanceof Error ? err.message : 'Não foi possível atualizar pagamento.'
      );
    } finally {
      setRestoring(false);
    }
  }

  const restoreMethodsSum =
    (Number(rCash) || 0) +
    (Number(rMpesa) || 0) +
    (Number(rEmola) || 0) +
    (Number(rPos) || 0);
  const restoreTroco = Math.max(0, (Number(rRecebido) || 0) - restoreMethodsSum);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Apuramento Diário de Turno
          </p>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Relatório Diário de Vendas
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Apuramento de faturação, meios de pagamento recebidos e dívidas para a data selecionada.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadReport(selectedDate, scopeAll, true);
          }}
          className="flex flex-wrap items-center gap-2.5"
        >
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-10 px-3 font-mono-tabular text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white shadow-xs"
          />
          {canViewAll && (
            <label className="inline-flex items-center gap-2 px-3.5 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs cursor-pointer">
              <input
                type="checkbox"
                checked={scopeAll}
                onChange={(e) => setScopeAll(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Todos os operadores</span>
            </label>
          )}
          <button
            type="submit"
            disabled={loading}
            className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>Buscar</span>
          </button>
          <button
            type="button"
            disabled={loadingFechoDia}
            onClick={() => void handleOpenFechoDia()}
            className="h-10 px-4 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-emerald-900 dark:text-emerald-100 text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>{loadingFechoDia ? 'A gerar...' : 'Fecho do Dia (PDF)'}</span>
          </button>
        </form>
      </div>

      {/* 6 KPIs Executivos do Diário (diario.php) */}
      {report && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-gradient-to-br from-[#0b264a] via-[#123c73] to-[#1a5296] text-white p-5 shadow-md shadow-slate-900/10">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-sky-100/90">Total de Vendas</span>
              <Receipt className="w-4 h-4 text-sky-200/85" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {report.salesCount}
            </div>
            <div className="font-mono-tabular text-xs text-sky-100/80 mt-1.5">
              Data consultada: {report.selectedDate}
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-slate-800 via-slate-700 to-slate-800 text-white p-5 shadow-md shadow-slate-900/10">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">Subtotal (Sem IVA)</span>
              <Layers className="w-4 h-4 text-slate-300" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {formatMt(report.subtotalTotal)}
            </div>
            <div className="text-xs text-slate-300 mt-1.5 font-medium">
              Total Líquido Base
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-sky-700 via-blue-700 to-indigo-700 text-white p-5 shadow-md shadow-blue-950/15">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-blue-100">Total com Imposto</span>
              <TrendingUp className="w-4 h-4 text-blue-200" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {formatMt(report.totalComIva)}
            </div>
            <div className="text-xs text-blue-100/80 mt-1.5 font-medium">
              Faturação bruta do período
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 text-white p-5 shadow-md shadow-emerald-950/15">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-100">
                Total Recebido (Meios)
              </span>
              <Banknote className="w-4 h-4 text-emerald-200" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {formatMt(report.totalMeios)}
            </div>
            <div className="text-xs text-emerald-100/80 mt-1.5 font-medium">
              Soma deduplicada de pagamentos
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Meios de Pagamento
              </span>
              <CreditCard className="w-4 h-4 text-[#12427a] dark:text-sky-400" />
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono-tabular text-xs">
              <div className="flex justify-between items-center py-0.5 border-b border-slate-100 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  <PaymentMethodIcon method="cash" size="xs" />
                  <span>CASH</span>
                </span>
                <strong className="text-slate-900 dark:text-white">{report.cashTotal.toFixed(2)}</strong>
              </div>
              <div className="flex justify-between items-center py-0.5 border-b border-slate-100 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-400">
                  <PaymentMethodIcon method="mpesa" size="xs" />
                  <span>M-PESA</span>
                </span>
                <strong className="text-slate-900 dark:text-white">{report.mpesaTotal.toFixed(2)}</strong>
              </div>
              <div className="flex justify-between items-center py-0.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                  <PaymentMethodIcon method="emola" size="xs" />
                  <span>E-MOLA</span>
                </span>
                <strong className="text-slate-900 dark:text-white">{report.emolaTotal.toFixed(2)}</strong>
              </div>
              <div className="flex justify-between items-center py-0.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-400">
                  <PaymentMethodIcon method="pos" size="xs" />
                  <span>POS</span>
                </span>
                <strong className="text-slate-900 dark:text-white">{report.posTotal.toFixed(2)}</strong>
              </div>
            </div>
          </div>

          <div
            className={`rounded-2xl text-white p-5 shadow-md ${
              report.dividaTotal > 0
                ? 'bg-gradient-to-br from-rose-700 via-red-600 to-rose-600 shadow-rose-950/15'
                : 'bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-700 shadow-emerald-950/10'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-white/90">Total de Dívida em Aberto</span>
              <AlertCircle className="w-4 h-4 text-white/85" />
            </div>
            <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
              {formatMt(report.dividaTotal)}
            </div>
            <div className="text-xs text-white/80 mt-1.5 font-medium">
              {report.dividaTotal > 0 ? 'Faturas pendentes de liquidação' : 'Sem dívidas em aberto na data'}
            </div>
          </div>
        </div>
      )}

      {/* Tabela de Faturas do Dia */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Vendas Registadas
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="Pesquisar fatura, cliente, mesa..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
            />
          </div>
        </div>

        {loading || !report ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            A carregar movimentos...
          </div>
        ) : report.invoices.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhuma venda registada para a data {report.selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-3">Fatura</th>
                  <th className="py-3 px-3">Mesa</th>
                  <th className="py-3 px-3">Cliente</th>
                  <th className="py-3 px-3">Operador</th>
                  <th className="py-3 px-3 text-right">Subtotal</th>
                  <th className="py-3 px-3 text-right">Total</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.invoices
                  .filter((row) => {
                    const q = invoiceSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      String(row.invoice_id).includes(q) ||
                      row.client_name.toLowerCase().includes(q) ||
                      row.customer_name.toLowerCase().includes(q) ||
                      row.mesa.toLowerCase().includes(q)
                    );
                  })
                  .map((row) => (
                    <tr key={row.invoice_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-3 font-mono-tabular font-bold text-slate-900 dark:text-white">
                        #{formatInvoiceNum(row.invoice_id)}
                      </td>
                      <td className="py-3 px-3 font-mono-tabular text-slate-700 dark:text-slate-300">
                        {row.mesa === '55' ? 'Balcão' : `Mesa ${row.mesa}`}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200">
                        {row.client_name}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                        {row.customer_name}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                        {row.subtotal.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900 dark:text-white">
                        {row.total.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-xs font-bold">
                        {row.debtStatus === 'unpaid' ? (
                          <span className="text-red-600 dark:text-red-400">
                            Dívida ({formatMt(row.debtAmount)})
                          </span>
                        ) : row.needsRestore ? (
                          <span className="text-amber-600 dark:text-amber-400">
                            Sem Pagamento
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Liquidada
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleInspectDetails(row.invoice_id)}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          title="Detalhes da venda"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Itens</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handlePrintInvoice(row.invoice_id)}
                          className="h-7 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-xs font-bold text-emerald-900 dark:text-emerald-100 inline-flex items-center gap-1 cursor-pointer transition-colors"
                          title="Reimprimir talão"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Recibo</span>
                        </button>

                        {row.needsRestore && row.debtStatus !== 'unpaid' && (
                          <button
                            type="button"
                            onClick={() => openRestoreModal(row)}
                            className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar</span>
                          </button>
                        )}

                        {row.debtStatus === 'unpaid' && (
                          <button
                            type="button"
                            onClick={() => onOpenLiquidateDebt(row.invoice_id)}
                            className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>Liquidar</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Conteúdo da Venda (detalhe_bar.php) */}
      {detailModal && detailModal.invoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Detalhes da Venda #{formatInvoiceNum(detailModal.invoice.invoice_id)}
              </h3>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="text-sm text-slate-600 dark:text-slate-400">
                Cliente: <strong className="text-slate-900 dark:text-white">{detailModal.clientName}</strong> ·{' '}
                {detailModal.mesa === '55' ? 'Balcão' : `Mesa ${detailModal.mesa}`}
              </div>

              <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white sticky top-0">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                      <th className="py-2.5 px-3">Produto</th>
                      <th className="py-2.5 px-3 text-right">Qtd</th>
                      <th className="py-2.5 px-3 text-right">Preço Unit.</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                      <th className="py-2.5 px-3 text-right">IVA</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-tabular">
                    {detailModal.details.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 px-3 font-sans font-medium text-slate-900 dark:text-white">
                          {d.product_name}
                        </td>
                        <td className="py-2 px-3 text-right">{d.qty}</td>
                        <td className="py-2 px-3 text-right">{d.price.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">{d.total.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">{d.t_iva.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right font-bold">
                          {(d.total + d.t_iva).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setDetailModal(null)}
                  className="h-9 px-4 rounded-xl bg-[#12427a] text-white text-xs font-semibold cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Restaurar Pagamento (restaurar_venda.php) */}
      {restoreRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Restaurar Método de Pagamento · Fatura #{formatInvoiceNum(restoreRow.invoice_id)}
              </h3>
              <button
                type="button"
                onClick={() => setRestoreRow(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRestore} className="p-5 space-y-4">
              <div className="text-sm text-slate-600 dark:text-slate-400">
                Total da Venda:{' '}
                <strong className="font-mono-tabular text-slate-900 dark:text-white">
                  {formatMt(restoreRow.total)}
                </strong>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    <PaymentMethodIcon method="cash" size="xs" />
                    <span>Cash (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={rCash}
                    onChange={(e) => setRCash(e.target.value)}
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
                    value={rMpesa}
                    onChange={(e) => setRMpesa(e.target.value)}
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
                    value={rEmola}
                    onChange={(e) => setREmola(e.target.value)}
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
                    value={rPos}
                    onChange={(e) => setRPos(e.target.value)}
                    className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Valor Recebido (MT)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={rRecebido}
                    onChange={(e) => setRRecebido(e.target.value)}
                    className="w-full h-10 px-3 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3.5 py-2 flex flex-col justify-center">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Troco</span>
                  <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                    {formatMt(restoreTroco)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestoreRow(null)}
                  className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={restoring}
                  className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {restoring ? 'A guardar...' : 'Salvar Método'}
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
