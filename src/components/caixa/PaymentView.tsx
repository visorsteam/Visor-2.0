import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Phone,
  Printer,
  Wallet,
} from 'lucide-react';
import type { OrderContextResponse, ReceiptPayload } from '../../types/siva';
import { PaymentMethodIcon } from '../PaymentMethodIcon';
import { caixaApi, formatInvoiceNum, formatMt } from './api';

interface PaymentViewProps {
  token: string;
  invoiceId: number;
  isOverlay?: boolean;
  onBack: () => void;
  onPaymentSuccess: (receipt: ReceiptPayload, message: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export function PaymentView({
  token,
  invoiceId,
  isOverlay = false,
  onBack,
  onPaymentSuccess,
  onNotify,
}: PaymentViewProps) {
  const [ctx, setCtx] = useState<OrderContextResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<'pronto' | 'divida'>('pronto');

  // Pronto Pagamento
  const [cash, setCash] = useState('0');
  const [mpesa, setMpesa] = useState('0');
  const [emola, setEmola] = useState('0');
  const [pos, setPos] = useState('0');
  const [valorRecebido, setValorRecebido] = useState('0');

  // POS Pagamento / Dívida
  const [celular, setCelular] = useState('');
  const [valorDivida, setValorDivida] = useState('0');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await caixaApi<OrderContextResponse>(
          `/api/caixa/orders/${invoiceId}`,
          token
        );
        if (!active) return;
        setCtx(data);
        if (data.invoice) {
          setCash(String(data.invoice.total));
          setValorRecebido(String(Math.round(data.invoice.total)));
          setValorDivida(String(Math.round(data.invoice.total)));
        }
      } catch (err) {
        if (active) {
          onNotify(
            'error',
            'Erro ao Carregar Fatura',
            err instanceof Error ? err.message : 'Fatura não localizada.'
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
  }, [token, invoiceId, onNotify]);

  if (loading) {
    return (
      <div className={`${isOverlay ? 'p-6' : ''} space-y-4`}>
        <div className="h-8 w-64 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!ctx || !ctx.invoice) {
    return (
      <div className={`${isOverlay ? 'm-5' : ''} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4 shadow-xs`}>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Pedido #{formatInvoiceNum(invoiceId)} não encontrado.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="h-10 px-4 rounded-xl bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>
      </div>
    );
  }

  const totalDue = ctx.invoice.total;
  const nCash = Math.max(0, Number(cash) || 0);
  const nMpesa = Math.max(0, Number(mpesa) || 0);
  const nEmola = Math.max(0, Number(emola) || 0);
  const nPos = Math.max(0, Number(pos) || 0);
  const nRecebido = Math.max(0, Number(valorRecebido) || 0);

  const sumMethods = nCash + nMpesa + nEmola + nPos;
  const effectivePaid = Math.max(nRecebido, sumMethods);
  const troco = Math.max(0, Number((effectivePaid - totalDue).toFixed(2)));
  const falta = Math.max(0, Number((totalDue - effectivePaid).toFixed(2)));

  function handleMethodChange(target: 'cash' | 'mpesa' | 'emola' | 'pos', rawValue: string) {
    const nextCash = target === 'cash' ? Math.max(0, Number(rawValue) || 0) : nCash;
    const nextMpesa = target === 'mpesa' ? Math.max(0, Number(rawValue) || 0) : nMpesa;
    const nextEmola = target === 'emola' ? Math.max(0, Number(rawValue) || 0) : nEmola;
    const nextPos = target === 'pos' ? Math.max(0, Number(rawValue) || 0) : nPos;

    if (target === 'cash') setCash(rawValue);
    else if (target === 'mpesa') setMpesa(rawValue);
    else if (target === 'emola') setEmola(rawValue);
    else setPos(rawValue);

    const nextSum = Number((nextCash + nextMpesa + nextEmola + nextPos).toFixed(2));
    setValorRecebido(String(nextSum));
  }

  function fillMethod(target: 'cash' | 'mpesa' | 'emola' | 'pos') {
    const val = String(Number(totalDue.toFixed(2)));
    setCash(target === 'cash' ? val : '0');
    setMpesa(target === 'mpesa' ? val : '0');
    setEmola(target === 'emola' ? val : '0');
    setPos(target === 'pos' ? val : '0');
    setValorRecebido(val);
  }

  async function handleSubmitPronto(e: React.FormEvent) {
    e.preventDefault();
    if (sumMethods <= 0 && nRecebido <= 0) {
      onNotify(
        'warning',
        'Valor Inválido',
        'Informe pelo menos um método de pagamento ou valor recebido maior que zero.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/orders/${invoiceId}/pay`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            cash: nCash,
            mpesa: nMpesa,
            emola: nEmola,
            pos: nPos,
            valorRecebido: nRecebido,
          }),
        }
      );
      onPaymentSuccess(
        res.receipt,
        `Fatura #${formatInvoiceNum(invoiceId)} liquidada com sucesso.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Falha ao Registar Pagamento',
        err instanceof Error ? err.message : 'Erro ao processar pagamento.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitDivida(e: React.FormEvent) {
    e.preventDefault();
    const digits = celular.replace(/\D+/g, '');
    if (digits.length < 9) {
      onNotify(
        'warning',
        'Contacto Inválido',
        'Introduza um número de celular válido (mínimo 9 dígitos) para registar a dívida.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/orders/${invoiceId}/debt`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            celular: digits,
            valor: Number(valorDivida) || totalDue,
          }),
        }
      );
      onPaymentSuccess(
        res.receipt,
        `Fatura #${formatInvoiceNum(invoiceId)} registada em conta corrente.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Registar Dívida',
        err instanceof Error ? err.message : 'Falha ao registar dívida.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewPreConta() {
    try {
      const res = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/receipt/${invoiceId}?kind=conta`,
        token
      );
      onPaymentSuccess(res.receipt, `Pré-conta da fatura #${formatInvoiceNum(invoiceId)} aberta.`);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Abrir Conta',
        err instanceof Error ? err.message : 'Falha ao gerar pré-conta.'
      );
    }
  }

  return (
    <div className={isOverlay ? 'w-full' : 'max-w-5xl mx-auto space-y-5'}>
      {/* Cabeçalho do Menu Suspenso de Pagamento */}
      <div
        className={
          isOverlay
            ? 'bg-gradient-to-r from-[#0b264a] via-[#12427a] to-[#165196] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-white/10'
            : 'flex flex-wrap items-start justify-between gap-4'
        }
      >
        <div className="space-y-0.5">
          <p
            className={`text-xs font-semibold uppercase tracking-wider ${
              isOverlay ? 'text-sky-200' : 'text-[#12427a] dark:text-sky-400'
            }`}
          >
            Faturação & Recebimento
          </p>
          <h1
            className={`font-display text-xl sm:text-2xl font-extrabold tracking-tight ${
              isOverlay ? 'text-white' : 'text-slate-900 dark:text-white'
            }`}
          >
            Liquidação da Fatura #{formatInvoiceNum(ctx.invoice.invoice_id)}
          </h1>
          <p className={`text-xs sm:text-sm ${isOverlay ? 'text-sky-100/90' : 'text-slate-600 dark:text-slate-400'}`}>
            {ctx.mesa === '55' ? 'Balcão (55)' : `Mesa ${ctx.mesa}`} · Cliente:{' '}
            <strong className={`font-semibold ${isOverlay ? 'text-white' : 'text-slate-900 dark:text-slate-200'}`}>
              {ctx.clientName}
            </strong>{' '}
            · Data: <span className="font-mono-tabular">{ctx.invoice.order_date}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePreviewPreConta()}
            className="h-9 px-3.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/50 dark:hover:bg-emerald-900/80 dark:border-emerald-700 dark:text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Pré-Conta</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3.5 rounded-xl bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/50 dark:hover:bg-sky-900/80 dark:border-sky-700 dark:text-sky-100 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
        </div>
      </div>

      <div className={`${isOverlay ? 'p-4 sm:p-5' : ''} grid grid-cols-1 lg:grid-cols-12 gap-5 items-start`}>
        {/* Resumo dos Itens */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 space-y-3.5">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Itens Consumidos ({ctx.details.length})
            </h2>

            <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white sticky top-0">
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                    <th className="py-2.5 px-3">Produto</th>
                    <th className="py-2.5 px-2.5 text-right">Qtd</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ctx.details.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">
                        <div className="font-medium">{d.product_name}</div>
                        <div className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                          {d.price.toFixed(2)} MT/un
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                        {d.qty}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                        {d.total.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono-tabular font-medium">{formatMt(ctx.invoice.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>IVA</span>
                <span className="font-mono-tabular font-medium">{formatMt(ctx.ivaTotal)}</span>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-4 flex items-center justify-between">
            <span className="font-display text-sm font-semibold text-sky-100">Total a Pagar</span>
            <span className="font-mono-tabular text-2xl font-extrabold tracking-tight">
              {formatMt(totalDue)}
            </span>
          </div>
        </section>

        {/* Formulário de Pagamento (Pronto Pagamento ou POS Dívida) */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setTab('pronto')}
              className={`py-3.5 px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                tab === 'pronto'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>Pronto Pagamento</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('divida')}
              className={`py-3.5 px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                tab === 'divida'
                  ? 'border-amber-600 text-amber-700 dark:text-amber-400 bg-white dark:bg-slate-900'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Phone className="w-4 h-4" />
              <span>POS Pagamento (Dívida)</span>
            </button>
          </div>

          {tab === 'pronto' ? (
            <form onSubmit={handleSubmitPronto} className="p-6 space-y-5">
              {/* Demonstração dos valores da conta no topo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    Valor Recebido (MT)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorRecebido}
                    onChange={(e) => setValorRecebido(e.target.value)}
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>

                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 px-4 py-2.5 flex flex-col justify-center">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Troco a Devolver
                  </span>
                  <span className="font-mono-tabular text-lg font-extrabold text-emerald-800 dark:text-emerald-300 mt-0.5">
                    {formatMt(troco)}
                  </span>
                </div>

                <div
                  className={`rounded-xl border px-4 py-2.5 flex flex-col justify-center transition-colors ${
                    falta > 0
                      ? 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-700'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  <span
                    className={`text-xs font-semibold ${
                      falta > 0
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Em Falta
                  </span>
                  <span
                    className={`font-mono-tabular text-lg font-extrabold mt-0.5 ${
                      falta > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formatMt(falta)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Atalho 100% num método:
                </span>
                {(
                  [
                    { id: 'cash', label: 'CASH' },
                    { id: 'mpesa', label: 'M-PESA' },
                    { id: 'emola', label: 'E-MOLA' },
                    { id: 'pos', label: 'POS' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => fillMethod(m.id)}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-[#12427a] hover:text-white hover:border-[#12427a] text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <PaymentMethodIcon method={m.id} size="xs" />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    <PaymentMethodIcon method="cash" size="sm" />
                    <span>CASH (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={cash}
                    onChange={(e) => handleMethodChange('cash', e.target.value)}
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    <PaymentMethodIcon method="mpesa" size="sm" />
                    <span>M-PESA (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={mpesa}
                    onChange={(e) => handleMethodChange('mpesa', e.target.value)}
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    <PaymentMethodIcon method="emola" size="sm" />
                    <span>E-MOLA (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={emola}
                    onChange={(e) => handleMethodChange('emola', e.target.value)}
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    <PaymentMethodIcon method="pos" size="sm" />
                    <span>POS / Cartão (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={pos}
                    onChange={(e) => handleMethodChange('pos', e.target.value)}
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{busy ? 'A finalizar...' : 'Finalizar Pagamento e Gerar Talão'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmitDivida} className="p-6 space-y-5">
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-200">
                A mesa será libertada e o valor ficará registado em conta corrente (<strong>tbl_devida</strong>) para liquidação posterior.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    Número de Celular do Cliente (mín. 9 dígitos)
                  </label>
                  <input
                    type="tel"
                    required
                    value={celular}
                    onChange={(e) => setCelular(e.target.value)}
                    placeholder="Ex: 841234567"
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    Valor da Dívida (MT)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={valorDivida}
                    onChange={(e) => setValorDivida(e.target.value)}
                    className="w-full h-11 px-3.5 font-mono-tabular text-base font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                <CreditCard className="w-5 h-5" />
                <span>{busy ? 'A registar dívida...' : 'Registar Dívida e Emitir Comprovativo'}</span>
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
