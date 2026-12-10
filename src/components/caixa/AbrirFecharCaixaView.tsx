import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Coins,
  Lock,
  Printer,
  Receipt,
  Unlock,
} from 'lucide-react';
import type {
  AberturaFechoSheetData,
  CaixaRecord,
  DiarioResponse,
  ReceiptPayload,
} from '../../types/siva';
import { PaymentMethodIcon } from '../PaymentMethodIcon';
import { PrintReportModal, type PrintReportPayload } from '../PrintReportModal';
import { caixaApi, formatMt } from './api';

interface AbrirFecharCaixaViewProps {
  token: string;
  operatorName: string;
  onCaixaChanged: () => Promise<void>;
  onFechoComplete: (receipt: ReceiptPayload) => void;
  onGoMesas: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

interface CaixaStatusResponse {
  caixaAberto: CaixaRecord | null;
  dataCaixa: string;
  history: CaixaRecord[];
}

interface FecharPreviewResponse {
  caixa: CaixaRecord;
  totalVendasFecho: number;
  horaFechoPreview: string;
  dataFechoPreview: string;
  diario: DiarioResponse;
}

export function AbrirFecharCaixaView({
  token,
  operatorName,
  onCaixaChanged,
  onFechoComplete,
  onGoMesas,
  onNotify,
}: AbrirFecharCaixaViewProps) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<CaixaStatusResponse | null>(null);
  const [preview, setPreview] = useState<FecharPreviewResponse | null>(null);
  const [valorInicial, setValorInicial] = useState('0.00');
  const [confirmClose, setConfirmClose] = useState(false);
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);
  const [loadingSheetId, setLoadingSheetId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const st = await caixaApi<CaixaStatusResponse>('/api/caixa/status', token);
      setStatus(st);
      if (st.caixaAberto) {
        const pv = await caixaApi<FecharPreviewResponse>('/api/caixa/fechar-preview', token);
        setPreview(pv);
      } else {
        setPreview(null);
      }
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Carregar Caixa',
        err instanceof Error ? err.message : 'Falha ao obter estado do caixa.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAbrirCaixa(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const resp = await caixaApi<{ caixa: CaixaRecord; message: string }>(
        '/api/caixa/abrir',
        token,
        {
          method: 'POST',
          body: JSON.stringify({ valor_inicial: valorInicial }),
        }
      );
      onNotify('success', 'Caixa Aberto com Sucesso', resp.message);
      await onCaixaChanged();
      onGoMesas();
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Abrir Caixa',
        err instanceof Error ? err.message : 'Não foi possível abrir o caixa.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleFecharCaixa() {
    if (!status?.caixaAberto) return;
    setBusy(true);
    try {
      const resp = await caixaApi<{ caixa: CaixaRecord; receipt: ReceiptPayload }>(
        `/api/caixa/fechar/${status.caixaAberto.id}`,
        token,
        { method: 'POST' }
      );
      setConfirmClose(false);
      await onCaixaChanged();
      onNotify('success', 'Fecho Realizado', 'O turno foi encerrado com sucesso.');
      onFechoComplete(resp.receipt);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Fechar Caixa',
        err instanceof Error ? err.message : 'Não foi possível encerrar o caixa.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenFechoSheet(caixaId: number) {
    setLoadingSheetId(caixaId);
    try {
      const data = await caixaApi<AberturaFechoSheetData>(
        `/api/caixa/fecho-sheet/${caixaId}`,
        token
      );
      setPrintReport({ type: 'abertura-fecho', data });
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Gerar Folha',
        err instanceof Error ? err.message : 'Falha ao obter resumo do turno.'
      );
    } finally {
      setLoadingSheetId(null);
    }
  }

  if (loading || !status) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
        <div className="h-44 bg-slate-200 dark:bg-slate-800 rounded-2xl animate-pulse" />
      </div>
    );
  }

  const openCaixa = status.caixaAberto;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Tesouraria & Turno Operacional
          </p>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            {openCaixa ? 'Controlo e Fecho de Caixa' : 'Abertura de Caixa'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Operador: <strong className="font-semibold text-slate-900 dark:text-slate-200">{operatorName}</strong> · Data do sistema:{' '}
            <span className="font-mono-tabular font-medium">{status.dataCaixa}</span>
          </p>
        </div>
      </div>

      {!openCaixa ? (
        /* FORMULÁRIO ABRIR CAIXA (abrir_caixa.php) */
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="bg-gradient-to-r from-[#0b264a] to-[#164b8c] text-white px-6 py-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Unlock className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">Iniciar Novo Turno de Caixa</h2>
              <p className="text-xs text-sky-100/85">
                Informe o fundo inicial em numerário para desbloquear pedidos nas mesas e balcão.
              </p>
            </div>
          </div>

          <form onSubmit={handleAbrirCaixa} className="p-6 space-y-5 max-w-md">
            <div>
              <label
                htmlFor="txtValorInicial"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Valor Inicial / Fundo de Caixa (MT)
              </label>
              <input
                id="txtValorInicial"
                type="number"
                step="0.01"
                min="0"
                required
                value={valorInicial}
                onChange={(e) => setValorInicial(e.target.value)}
                className="w-full h-11 px-3.5 text-base font-mono-tabular font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-11 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{busy ? 'A abrir caixa...' : 'Abrir Caixa e Ir para Mesas'}</span>
            </button>
          </form>
        </section>
      ) : (
        /* CAIXA ATIVO & FECHO DE CAIXA (fechar_caixa.php) */
        <section className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-gradient-to-br from-sky-700 via-blue-700 to-indigo-700 text-white p-5 shadow-md shadow-blue-950/15">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-blue-100">Fundo Inicial</span>
                <Coins className="w-4 h-4 text-blue-200" />
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
                {formatMt(openCaixa.valor_inicial)}
              </div>
              <div className="font-mono-tabular text-xs text-blue-100/80 mt-1.5">
                Turno #{openCaixa.id} · {openCaixa.data} {openCaixa.hora}
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#0b264a] via-[#123c73] to-[#1a5296] text-white p-5 shadow-md shadow-slate-900/15">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-100">Total Apurado (Subtotal)</span>
                <Receipt className="w-4 h-4 text-sky-200" />
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
                {formatMt(preview?.totalVendasFecho ?? 0)}
              </div>
              <div className="text-xs text-sky-100/80 mt-1.5 font-medium">
                {preview?.diario.salesCount ?? 0} venda(s) no período
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 text-white p-5 shadow-md shadow-emerald-950/15">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-100">Meios Recebidos</span>
                <Banknote className="w-4 h-4 text-emerald-200" />
              </div>
              <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
                {formatMt(preview?.diario.totalMeios ?? 0)}
              </div>
              <div className="font-mono-tabular text-xs text-emerald-100/85 mt-1.5">
                Dívida em aberto: {formatMt(preview?.diario.dividaTotal ?? 0)}
              </div>
            </div>
          </div>

          {preview && (
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Calculator className="w-5 h-5 text-[#12427a] dark:text-sky-400" />
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Resumo para Fecho de Turno
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
                  Previsão fecho: {preview.dataFechoPreview} {preview.horaFechoPreview}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/55 dark:bg-emerald-950/20 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    <span>CASH</span>
                    <PaymentMethodIcon method="cash" size="xs" />
                  </div>
                  <div className="font-mono-tabular text-lg font-extrabold text-slate-900 dark:text-white mt-1.5">
                    {formatMt(preview.diario.cashTotal)}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200/70 dark:border-rose-800/50 bg-rose-50/55 dark:bg-rose-950/20 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                    <span>M-PESA</span>
                    <PaymentMethodIcon method="mpesa" size="xs" />
                  </div>
                  <div className="font-mono-tabular text-lg font-extrabold text-slate-900 dark:text-white mt-1.5">
                    {formatMt(preview.diario.mpesaTotal)}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200/70 dark:border-amber-800/50 bg-amber-50/55 dark:bg-amber-950/20 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    <span>E-MOLA</span>
                    <PaymentMethodIcon method="emola" size="xs" />
                  </div>
                  <div className="font-mono-tabular text-lg font-extrabold text-slate-900 dark:text-white mt-1.5">
                    {formatMt(preview.diario.emolaTotal)}
                  </div>
                </div>
                <div className="rounded-xl border border-sky-200/70 dark:border-sky-800/50 bg-sky-50/55 dark:bg-sky-950/20 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    <span>POS</span>
                    <PaymentMethodIcon method="pos" size="xs" />
                  </div>
                  <div className="font-mono-tabular text-lg font-extrabold text-slate-900 dark:text-white mt-1.5">
                    {formatMt(preview.diario.posTotal)}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Ao confirmar, o turno será encerrado com{' '}
                  <strong className="font-mono-tabular text-slate-900 dark:text-white">
                    {formatMt(preview.totalVendasFecho)}
                  </strong>{' '}
                  e será gerado o comprovativo de fecho.
                </p>

                {!confirmClose ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClose(true)}
                    className="h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Fechar Caixa</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmClose(false)}
                      className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFecharCaixa()}
                      className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {busy ? 'A encerrar...' : 'Confirmar Fecho Definitivo'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Histórico Recente de Turnos (tbl_caixa) */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
          Registos Recentes de Caixa
        </h3>
        {status.history.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Sem registos anteriores para este operador.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-3">ID</th>
                  <th className="py-3 px-3">Abertura</th>
                  <th className="py-3 px-3">Fecho</th>
                  <th className="py-3 px-3 text-right">Inicial</th>
                  <th className="py-3 px-3 text-right">Final</th>
                  <th className="py-3 px-3 text-right">Estado</th>
                  <th className="py-3 px-3 text-right">Recibo / PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {status.history.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-mono-tabular font-semibold text-slate-500 dark:text-slate-400">
                      #{c.id}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-800 dark:text-slate-200">
                      {c.data} {c.hora}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-600 dark:text-slate-400">
                      {c.data_final === '0000-00-00' ? '—' : `${c.data_final} ${c.hora_final}`}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular">
                      {formatMt(c.valor_inicial)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900 dark:text-white">
                      {formatMt(c.valor_final)}
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-bold">
                      <span
                        className={
                          c.estado === 1
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {c.estado === 1 ? 'Aberto' : 'Fechado'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={loadingSheetId === c.id}
                        onClick={() => void handleOpenFechoSheet(c.id)}
                        className="h-8 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-xs font-bold text-emerald-900 dark:text-emerald-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{loadingSheetId === c.id ? 'A gerar...' : 'Fecho / PDF'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
    </div>
  );
}
