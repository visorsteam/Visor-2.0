import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileDown,
  Printer,
  Search,
  X,
} from 'lucide-react';
import type {
  AberturaFechoSheetData,
  AcessoUserReportResponse,
  ControlDevidaDetailResponse,
  DevedoresResponse,
  DevedorRow,
  DiariobarReportResponse,
  DiarioMargensReportData,
  DiarioStockReportData,
  DiarioVendasRow,
  EmpresaInfo,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FechoCaixaReportRow,
  FechoDiaReportData,
  FechoUsuarioReportData,
  FinanceiroDreResponse,
  PeriodicoStockReportData,
  PeriodicoVendasDetalhadoData,
  PeriodicReportResponse,
  PeriodicoVendasResponse,
  ReceiptPayload,
} from '../../types/siva';
import { downloadReciboPdf } from '../../utils/pdfReports';
import { PaymentMethodIcon } from '../PaymentMethodIcon';
import { PrintReportModal, type PrintReportPayload } from '../PrintReportModal';
import { fmtMt, gestorApi, getMaputoFirstOfMonth, getMaputoToday } from './api';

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

export type ReportKind =
  | 'diariobar'
  | 'periodico'
  | 'diario-vendas'
  | 'periodico-vendas'
  | 'despesas'
  | 'financeiro'
  | 'fechos'
  | 'acesso-user'
  | 'devedores';

interface ReportsCenterViewProps {
  token: string;
  kind: ReportKind;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, msg: string) => void;
}

export function ReportsCenterView({ token, kind, onNotify }: ReportsCenterViewProps) {
  const [date1, setDate1] = useState(getMaputoToday);
  const [date2, setDate2] = useState(getMaputoToday);
  const [loading, setLoading] = useState(false);

  // Report datasets
  const [diariobar, setDiariobar] = useState<DiariobarReportResponse | null>(null);
  const [periodico, setPeriodico] = useState<PeriodicReportResponse | null>(null);
  const [diarioVendas, setDiarioVendas] = useState<{
    date_1: string;
    items: DiarioVendasRow[];
    total_sum: number;
  } | null>(null);
  const [periodicoVendas, setPeriodicoVendas] = useState<PeriodicoVendasResponse | null>(null);
  const [despesasRep, setDespesasRep] = useState<{
    total_geral: number;
    total_pago: number;
    total_pendente: number;
    items: (ExpenseRecord & { category_name: string })[];
    categories: ExpenseCategoryRecord[];
  } | null>(null);
  const [despCatId, setDespCatId] = useState('');
  const [despStatus, setDespStatus] = useState<'all' | 'paid' | 'pending'>('all');

  const [financeiro, setFinanceiro] = useState<FinanceiroDreResponse | null>(null);
  const [fechos, setFechos] = useState<FechoCaixaReportRow[]>([]);
  const [expandedFecho, setExpandedFecho] = useState<number | null>(null);
  const [fechoDate1, setFechoDate1] = useState('');
  const [fechoDate2, setFechoDate2] = useState('');

  const [acessoUser, setAcessoUser] = useState<AcessoUserReportResponse | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string>('');

  const [devedores, setDevedores] = useState<DevedoresResponse | null>(null);
  const [devEstado, setDevEstado] = useState<'0' | '1' | 'all'>('0');
  const [devSearch, setDevSearch] = useState('');
  const [devDate1, setDevDate1] = useState('');
  const [devDate2, setDevDate2] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [liqDetail, setLiqDetail] = useState<ControlDevidaDetailResponse | null>(null);
  const [liqCash, setLiqCash] = useState('');
  const [liqMpesa, setLiqMpesa] = useState('0');
  const [liqEmola, setLiqEmola] = useState('0');
  const [liqPos, setLiqPos] = useState('0');
  const [busyLiq, setBusyLiq] = useState(false);
  const [debtReceipt, setDebtReceipt] = useState<ReceiptPayload | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<number | null>(null);
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);
  const [printingKey, setPrintingKey] = useState<string | null>(null);

  // Reset contextual search when switching report tab; default month start for financeiro
  useEffect(() => {
    setTableSearch('');
    if (kind === 'financeiro') {
      setDate1(getMaputoFirstOfMonth());
      setDate2(getMaputoToday());
    }
  }, [kind]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      if (kind === 'diariobar') {
        const res = await gestorApi<DiariobarReportResponse>(
          `/api/gestor/reports/diariobar?date_1=${encodeURIComponent(date1)}`,
          token
        );
        setDiariobar(res);
      } else if (kind === 'periodico') {
        const res = await gestorApi<PeriodicReportResponse>(
          `/api/gestor/reports/periodico?date_1=${encodeURIComponent(date1)}&date_2=${encodeURIComponent(date2)}`,
          token
        );
        setPeriodico(res);
      } else if (kind === 'diario-vendas') {
        const res = await gestorApi<{
          date_1: string;
          items: DiarioVendasRow[];
          total_sum: number;
        }>(`/api/gestor/reports/diario-vendas?date_1=${encodeURIComponent(date1)}`, token);
        setDiarioVendas(res);
      } else if (kind === 'periodico-vendas') {
        const res = await gestorApi<PeriodicoVendasResponse>(
          `/api/gestor/reports/periodico-vendas?date_1=${encodeURIComponent(date1)}&date_2=${encodeURIComponent(date2)}`,
          token
        );
        setPeriodicoVendas(res);
      } else if (kind === 'despesas') {
        const params = new URLSearchParams({
          date_1: date1,
          date_2: date2,
          status: despStatus,
        });
        if (despCatId) params.set('category_id', despCatId);
        const res = await gestorApi<NonNullable<typeof despesasRep>>(
          `/api/gestor/reports/despesas?${params.toString()}`,
          token
        );
        setDespesasRep(res);
      } else if (kind === 'financeiro') {
        const res = await gestorApi<FinanceiroDreResponse>(
          `/api/gestor/reports/financeiro?date_1=${encodeURIComponent(date1)}&date_2=${encodeURIComponent(date2)}`,
          token
        );
        setFinanceiro(res);
      } else if (kind === 'fechos') {
        const params = new URLSearchParams();
        if (fechoDate1) params.set('date_1', fechoDate1);
        if (fechoDate2) params.set('date_2', fechoDate2);
        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await gestorApi<{ rows: FechoCaixaReportRow[] }>(
          `/api/gestor/reports/fechos${qs}`,
          token
        );
        setFechos(res.rows);
      } else if (kind === 'acesso-user') {
        const params = new URLSearchParams({ date_1: date1, date_2: date2 });
        if (selectedUserId) params.set('user_id', selectedUserId);
        const res = await gestorApi<AcessoUserReportResponse>(
          `/api/gestor/reports/acesso-user?${params.toString()}`,
          token
        );
        setAcessoUser(res);
        if (!selectedUserId && res.userId) {
          setSelectedUserId(String(res.userId));
        }
      } else if (kind === 'devedores') {
        const params = new URLSearchParams({ estado: devEstado });
        if (devDate1) params.set('date_1', devDate1);
        if (devDate2) params.set('date_2', devDate2);
        const res = await gestorApi<DevedoresResponse>(
          `/api/gestor/devedores?${params.toString()}`,
          token
        );
        setDevedores(res);
      }
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao gerar relatório.');
    } finally {
      setLoading(false);
    }
  }, [
    kind,
    token,
    date1,
    date2,
    despCatId,
    despStatus,
    selectedUserId,
    devEstado,
    devDate1,
    devDate2,
    fechoDate1,
    fechoDate2,
    onNotify,
  ]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  async function openLiquidarModal(row: DevedorRow) {
    try {
      const res = await gestorApi<ControlDevidaDetailResponse>(
        `/api/gestor/devedores/${row.id_invoice}`,
        token
      );
      setLiqDetail(res);
      setLiqCash(String(res.debt.valor));
      setLiqMpesa('0');
      setLiqEmola('0');
      setLiqPos('0');
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar fatura.');
    }
  }

  async function handleConfirmLiquidate(e: React.FormEvent) {
    e.preventDefault();
    if (!liqDetail) return;
    setBusyLiq(true);
    try {
      await gestorApi(`/api/gestor/devedores/${liqDetail.debt.id_invoice}/liquidate`, token, {
        method: 'POST',
        body: JSON.stringify({
          valor_recebido: Number(liqCash) || 0,
          mpesa: Number(liqMpesa) || 0,
          emola: Number(liqEmola) || 0,
          pos: Number(liqPos) || 0,
        }),
      });
      onNotify(
        'success',
        'Dívida Liquidada',
        `Fatura #${liqDetail.debt.id_invoice} marcada como paga.`
      );
      setLiqDetail(null);
      await loadReport();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha na liquidação.');
    } finally {
      setBusyLiq(false);
    }
  }

  async function handleOpenDebtReceipt(invoiceId: number) {
    setLoadingReceiptId(invoiceId);
    try {
      const res = await gestorApi<{ receipt: ReceiptPayload }>(
        `/api/gestor/devedores/${invoiceId}/receipt`,
        token
      );
      setDebtReceipt(res.receipt);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Carregar Recibo',
        err instanceof Error ? err.message : 'Não foi possível obter o recibo da conta.'
      );
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function handleOpenReportSheet(
    key: string,
    fetcher: () => Promise<PrintReportPayload>
  ) {
    setPrintingKey(key);
    try {
      const payload = await fetcher();
      setPrintReport(payload);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Gerar Relatório',
        err instanceof Error ? err.message : 'Falha ao gerar pré-visualização PDF.'
      );
    } finally {
      setPrintingKey(null);
    }
  }

  const reportTitles: Record<ReportKind, { title: string; subtitle: string }> = {
    diariobar: {
      title: 'Relatório de Movimentos Diários (Caixa/Bar)',
      subtitle: 'Faturamento diário detalhado por meios de pagamento e faturas.',
    },
    periodico: {
      title: 'Relatório de Movimentos Periódicos',
      subtitle: 'Consolidação de receitas e meios de pagamento por intervalo de datas.',
    },
    'diario-vendas': {
      title: 'Vendas Diárias por Produto',
      subtitle: 'Quantidades vendidas no dia e stock atual de cada artigo.',
    },
    'periodico-vendas': {
      title: 'Vendas Periódicas por Produto',
      subtitle: 'Ranking de saída de produtos no intervalo selecionado.',
    },
    despesas: {
      title: 'Relatório de Despesas Operacionais',
      subtitle: 'Despesas pagas e pendentes por categoria e vencimento.',
    },
    financeiro: {
      title: 'Relatório Financeiro (DRE)',
      subtitle: 'Demonstrativo de Receitas, Custo das Mercadorias Vendidas (CMV), Despesas e Margem Líquida.',
    },
    fechos: {
      title: 'Relatório de Fechos de Caixa',
      subtitle: 'Auditoria dos turnos fechados pelos operadores com resumo de produtos vendidos.',
    },
    'acesso-user': {
      title: 'Acesso & Faturamento por Utilizador',
      subtitle: 'Movimentos individuais de operadores de Caixa num período.',
    },
    devedores: {
      title: 'Relatório & Liquidação de Devedores',
      subtitle: 'Controlo de contas fiadas e receção de pagamentos pendentes.',
    },
  };

  const showSingleDate = kind === 'diariobar' || kind === 'diario-vendas';
  const showDateRange =
    kind === 'periodico' ||
    kind === 'periodico-vendas' ||
    kind === 'despesas' ||
    kind === 'financeiro' ||
    kind === 'acesso-user';

  return (
    <>
      <div className={debtReceipt || printReport ? 'print:hidden space-y-5' : 'space-y-5'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {reportTitles[kind].title}
          </h2>
          <p className="text-xs text-slate-500">{reportTitles[kind].subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {kind === 'diariobar' && (
            <>
              <button
                type="button"
                disabled={printingKey === 'fecho-dia'}
                onClick={() =>
                  void handleOpenReportSheet('fecho-dia', async () => ({
                    type: 'fecho-dia',
                    data: await gestorApi<FechoDiaReportData>(
                      `/api/gestor/reports/fecho-dia?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date1)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{printingKey === 'fecho-dia' ? 'A gerar...' : 'Fecho do Dia (PDF)'}</span>
              </button>
              <button
                type="button"
                disabled={printingKey === 'diario-stock'}
                onClick={() =>
                  void handleOpenReportSheet('diario-stock', async () => ({
                    type: 'diario-stock',
                    data: await gestorApi<DiarioStockReportData>(
                      `/api/gestor/reports/diario-stock?dia=${encodeURIComponent(date1)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'diario-stock' ? 'A gerar...' : 'Mapa Stock Diário (PDF)'}
                </span>
              </button>
            </>
          )}

          {kind === 'periodico' && (
            <>
              <button
                type="button"
                disabled={printingKey === 'fecho-periodo'}
                onClick={() =>
                  void handleOpenReportSheet('fecho-periodo', async () => ({
                    type: 'fecho-dia',
                    data: await gestorApi<FechoDiaReportData>(
                      `/api/gestor/reports/fecho-dia?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date2)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'fecho-periodo' ? 'A gerar...' : 'Fecho Período (PDF)'}
                </span>
              </button>
              <button
                type="button"
                disabled={printingKey === 'periodico-stock'}
                onClick={() =>
                  void handleOpenReportSheet('periodico-stock', async () => ({
                    type: 'periodico-stock',
                    data: await gestorApi<PeriodicoStockReportData>(
                      `/api/gestor/reports/periodico-stock?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date2)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'periodico-stock'
                    ? 'A gerar...'
                    : 'Mapa Stock Periódico (PDF)'}
                </span>
              </button>
            </>
          )}

          {kind === 'diario-vendas' && (
            <>
              <button
                type="button"
                disabled={printingKey === 'diario-margens'}
                onClick={() =>
                  void handleOpenReportSheet('diario-margens', async () => ({
                    type: 'diario-margens',
                    data: await gestorApi<DiarioMargensReportData>(
                      `/api/gestor/reports/diario-margens?dia=${encodeURIComponent(date1)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'diario-margens' ? 'A gerar...' : 'Mapa Margens (PDF)'}
                </span>
              </button>
              <button
                type="button"
                disabled={printingKey === 'diario-stock'}
                onClick={() =>
                  void handleOpenReportSheet('diario-stock', async () => ({
                    type: 'diario-stock',
                    data: await gestorApi<DiarioStockReportData>(
                      `/api/gestor/reports/diario-stock?dia=${encodeURIComponent(date1)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'diario-stock' ? 'A gerar...' : 'Mapa Stock Diário (PDF)'}
                </span>
              </button>
            </>
          )}

          {kind === 'periodico-vendas' && (
            <>
              <button
                type="button"
                disabled={printingKey === 'periodico-vendas'}
                onClick={() =>
                  void handleOpenReportSheet('periodico-vendas', async () => ({
                    type: 'periodico-vendas',
                    data: await gestorApi<PeriodicoVendasDetalhadoData>(
                      `/api/gestor/reports/periodico-vendas-detalhado?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date2)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'periodico-vendas'
                    ? 'A gerar...'
                    : 'Mapa Vendas / Margens (PDF)'}
                </span>
              </button>
              <button
                type="button"
                disabled={printingKey === 'periodico-stock'}
                onClick={() =>
                  void handleOpenReportSheet('periodico-stock', async () => ({
                    type: 'periodico-stock',
                    data: await gestorApi<PeriodicoStockReportData>(
                      `/api/gestor/reports/periodico-stock?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date2)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'periodico-stock'
                    ? 'A gerar...'
                    : 'Mapa Stock Periódico (PDF)'}
                </span>
              </button>
            </>
          )}

          {kind === 'acesso-user' && (
            <>
              <button
                type="button"
                disabled={printingKey === 'fecho-usuario' || !selectedUserId}
                onClick={() =>
                  void handleOpenReportSheet('fecho-usuario', async () => ({
                    type: 'fecho-usuario',
                    data: await gestorApi<FechoUsuarioReportData>(
                      `/api/gestor/reports/fecho-usuario?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date2)}&user=${encodeURIComponent(selectedUserId)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'fecho-usuario'
                    ? 'A gerar...'
                    : 'Relatório Operador (PDF)'}
                </span>
              </button>
              <button
                type="button"
                disabled={printingKey === 'fecho-op' || !selectedUserId}
                onClick={() =>
                  void handleOpenReportSheet('fecho-op', async () => ({
                    type: 'fecho-dia',
                    data: await gestorApi<FechoDiaReportData>(
                      `/api/gestor/reports/fecho-dia?dia=${encodeURIComponent(date1)}&dia2=${encodeURIComponent(date2)}&user=${encodeURIComponent(selectedUserId)}`,
                      token
                    ),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {printingKey === 'fecho-op' ? 'A gerar...' : 'Fecho Operador (PDF)'}
                </span>
              </button>
            </>
          )}

          {kind === 'devedores' && (
            <button
              type="button"
              disabled={!devedores}
              onClick={() => {
                if (!devedores) return;
                const q = devSearch.trim().toLowerCase();
                const rows = devedores.items.filter((d) => {
                  if (!q) return true;
                  return (
                    d.clientName.toLowerCase().includes(q) ||
                    String(d.id_invoice).includes(q) ||
                    String(d.celular).toLowerCase().includes(q) ||
                    d.operatorName.toLowerCase().includes(q)
                  );
                });
                const openTotal = rows
                  .filter((d) => d.estado === 0)
                  .reduce((acc, d) => acc + d.valor, 0);
                setPrintReport({
                  type: 'lista-devedores',
                  empresa: devedores.empresa ?? FALLBACK_EMPRESA,
                  dia1: devDate1,
                  dia2: devDate2,
                  rows,
                  total: openTotal,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Mapa Devedores (PDF)</span>
            </button>
          )}

          {(kind === 'despesas' || kind === 'financeiro' || kind === 'fechos') && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-semibold cursor-pointer print:hidden transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar — sempre presente com pesquisa e filtro por dia/período específico de cada página */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end gap-3 print:hidden">
        {kind !== 'devedores' && (
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-slate-500 mb-1">
              {kind === 'fechos'
                ? 'Pesquisar Operador / Nº Turno'
                : kind === 'diario-vendas' || kind === 'periodico-vendas'
                ? 'Pesquisar Produto / Categoria'
                : kind === 'despesas' || kind === 'financeiro'
                ? 'Pesquisar Despesa / Categoria'
                : 'Pesquisar Fatura / Cliente / Mesa'}
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Digite para filtrar nesta página..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
        )}

        {showSingleDate && (
          <div>
            <label className="block text-xs text-slate-500 mb-1">Data</label>
            <input
              type="date"
              value={date1}
              onChange={(e) => setDate1(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
        )}

        {showDateRange && (
          <>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Data Inicial</label>
              <input
                type="date"
                value={date1}
                onChange={(e) => setDate1(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Data Final</label>
              <input
                type="date"
                value={date2}
                onChange={(e) => setDate2(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </>
        )}

        {kind === 'fechos' && (
          <>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Dia / Início</label>
              <input
                type="date"
                value={fechoDate1}
                onChange={(e) => setFechoDate1(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Data Final (Período)</label>
              <input
                type="date"
                value={fechoDate2}
                onChange={(e) => setFechoDate2(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            {(fechoDate1 || fechoDate2 || tableSearch) && (
              <button
                type="button"
                onClick={() => {
                  setFechoDate1('');
                  setFechoDate2('');
                  setTableSearch('');
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Limpar
              </button>
            )}
          </>
        )}

        {kind === 'despesas' && despesasRep && (
          <>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Categoria</label>
              <select
                value={despCatId}
                onChange={(e) => setDespCatId(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="">Todas</option>
                {despesasRep.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={despStatus}
                onChange={(e) => setDespStatus(e.target.value as 'all' | 'paid' | 'pending')}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="all">Todas</option>
                <option value="paid">Pagas</option>
                <option value="pending">Pendentes</option>
              </select>
            </div>
          </>
        )}

        {kind === 'acesso-user' && acessoUser && (
          <div>
            <label className="block text-xs text-slate-500 mb-1">Operador (Caixa)</label>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {acessoUser.caixa_users.map((u) => (
                <option key={u.userid} value={u.userid}>
                  {u.username} ({u.useremail})
                </option>
              ))}
            </select>
          </div>
        )}

        {kind === 'devedores' && (
          <>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs text-slate-500 mb-1">Pesquisar Cliente / Fatura</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={devSearch}
                  onChange={(e) => setDevSearch(e.target.value)}
                  placeholder="Nome, celular, operador ou nº fatura..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Dia / Início</label>
              <input
                type="date"
                value={devDate1}
                onChange={(e) => setDevDate1(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Data Final (Período)</label>
              <input
                type="date"
                value={devDate2}
                onChange={(e) => setDevDate2(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Estado</label>
              <select
                value={devEstado}
                onChange={(e) => setDevEstado(e.target.value as '0' | '1' | 'all')}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="0">Em Aberto</option>
                <option value="1">Liquidadas</option>
                <option value="all">Todas</option>
              </select>
            </div>
            {(devDate1 || devDate2 || devSearch) && (
              <button
                type="button"
                onClick={() => {
                  setDevDate1('');
                  setDevDate2('');
                  setDevSearch('');
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Limpar
              </button>
            )}
          </>
        )}

        <button
          type="button"
          onClick={() => void loadReport()}
          className="h-9 px-4 rounded-lg bg-[#12427a] hover:bg-[#0d325e] text-white text-xs font-semibold cursor-pointer"
        >
          {loading ? 'A carregar...' : 'Atualizar'}
        </button>
      </div>

      {/* DIARIOBAR */}
      {kind === 'diariobar' && diariobar && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-500 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>Cash</span>
                <PaymentMethodIcon method="cash" size="sm" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(diariobar.cash_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-rose-600 to-red-500 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>M-Pesa</span>
                <PaymentMethodIcon method="mpesa" size="sm" className="ring-1 ring-white/40" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(diariobar.mpesa_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-600 to-orange-500 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>e-Mola</span>
                <PaymentMethodIcon method="emola" size="sm" className="ring-1 ring-white/40" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(diariobar.emola_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>POS / Cartão</span>
                <PaymentMethodIcon method="pos" size="sm" className="drop-shadow-[0_0_2px_rgba(255,255,255,0.65)]" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(diariobar.pos_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-[#0b264a] to-[#0984e3] text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                Total Faturado ({diariobar.invoices.length})
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(diariobar.total)}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Fatura</th>
                  <th className="py-3 px-4">Mesa / Balcão</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Operador</th>
                  <th className="py-3 px-4 text-right">Subtotal</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = diariobar.invoices.filter((inv) =>
                    !q
                      ? true
                      : String(inv.invoice_id).includes(q) ||
                        inv.client_name.toLowerCase().includes(q) ||
                        inv.customer_name.toLowerCase().includes(q) ||
                        inv.mesa.toLowerCase().includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          Sem movimentos para os filtros selecionados.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((inv) => (
                    <tr key={inv.invoice_id}>
                      <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#0984e3]">
                        #{String(inv.invoice_id).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4">{inv.mesa === '55' ? 'Balcão' : `Mesa ${inv.mesa}`}</td>
                      <td className="py-2.5 px-4">{inv.client_name}</td>
                      <td className="py-2.5 px-4 text-slate-500">{inv.customer_name}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(inv.subtotal)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{fmtMt(inv.total)}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PERIODICO (tablereport.php) */}
      {kind === 'periodico' && periodico && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="rounded-xl bg-gradient-to-br from-cyan-600 to-sky-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Pedidos</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{periodico.total_orders}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-500 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>Cash</span>
                <PaymentMethodIcon method="cash" size="sm" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(periodico.cash_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-rose-600 to-red-500 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>M-Pesa</span>
                <PaymentMethodIcon method="mpesa" size="sm" className="ring-1 ring-white/40" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(periodico.mpesa_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-600 to-orange-500 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>e-Mola</span>
                <PaymentMethodIcon method="emola" size="sm" className="ring-1 ring-white/40" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(periodico.emola_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/85">
                <span>POS</span>
                <PaymentMethodIcon method="pos" size="sm" className="drop-shadow-[0_0_2px_rgba(255,255,255,0.65)]" />
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(periodico.pos_total)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-[#0b264a] to-[#0984e3] text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">Total Período</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(periodico.total)}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Fatura</th>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Mesa</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Operador</th>
                  <th className="py-3 px-4 text-right">Subtotal</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = periodico.invoices.filter((inv) =>
                    !q
                      ? true
                      : String(inv.invoice_id).includes(q) ||
                        inv.client_name.toLowerCase().includes(q) ||
                        inv.customer_name.toLowerCase().includes(q) ||
                        inv.mesa.toLowerCase().includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Sem registos para os filtros aplicados.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((inv) => (
                    <tr key={inv.invoice_id}>
                      <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#0984e3]">
                        #{String(inv.invoice_id).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{inv.order_date}</td>
                      <td className="py-2.5 px-4">{inv.mesa === '55' ? 'Balcão' : `Mesa ${inv.mesa}`}</td>
                      <td className="py-2.5 px-4">{inv.client_name}</td>
                      <td className="py-2.5 px-4 text-slate-500">{inv.customer_name}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(inv.subtotal)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{fmtMt(inv.total)}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DIARIO VENDAS */}
      {kind === 'diario-vendas' && diarioVendas && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between text-sm">
            <span>Produtos vendidos em <strong>{diarioVendas.date_1}</strong></span>
            <span className="font-mono-tabular font-bold text-[#0984e3]">
              Total: {fmtMt(diarioVendas.total_sum)}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Produto</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">Preço</th>
                  <th className="py-3 px-4 text-right">Qtd Vendida</th>
                  <th className="py-3 px-4 text-right">Stock Atual</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = diarioVendas.items.filter((r) =>
                    !q
                      ? true
                      : r.product_name.toLowerCase().includes(q) ||
                        r.pcategory.toLowerCase().includes(q) ||
                        String(r.product_id).includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Nenhuma venda encontrada para os filtros aplicados.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((r) => (
                    <tr key={r.product_id}>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                        {String(r.product_id).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{r.product_name}</td>
                      <td className="py-2.5 px-4 text-slate-500">{r.pcategory}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(r.price)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{r.q}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.stock_atual}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#0984e3]">
                        {fmtMt(r.total)}
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PERIODICO VENDAS */}
      {kind === 'periodico-vendas' && periodicoVendas && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between text-sm">
            <span>
              Vendas de <strong>{periodicoVendas.date_1}</strong> a <strong>{periodicoVendas.date_2}</strong>
            </span>
            <span className="font-mono-tabular font-bold text-[#0984e3]">
              Total: {fmtMt(periodicoVendas.total_sum)}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Produto</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">Preço</th>
                  <th className="py-3 px-4 text-right">Qtd Vendida</th>
                  <th className="py-3 px-4 text-right">Stock Atual</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = periodicoVendas.items.filter((r) =>
                    !q
                      ? true
                      : r.product_name.toLowerCase().includes(q) ||
                        r.pcategory.toLowerCase().includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          Sem vendas encontradas para os filtros selecionados.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((r) => (
                    <tr key={`${r.product_id}-${r.price}`}>
                      <td className="py-2.5 px-4 font-semibold">{r.product_name}</td>
                      <td className="py-2.5 px-4 text-slate-500">{r.pcategory}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{fmtMt(r.price)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{r.q}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{r.pstock}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#0984e3]">
                        {fmtMt(r.total)}
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DESPESAS REPORT */}
      {kind === 'despesas' && despesasRep && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-gradient-to-br from-[#12427a] to-[#0984e3] text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Total Geral</div>
              <div className="mt-1 text-xl font-extrabold font-mono-tabular">{fmtMt(despesasRep.total_geral)}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-green-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Total Pago</div>
              <div className="mt-1 text-xl font-extrabold font-mono-tabular">
                {fmtMt(despesasRep.total_pago)}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-600 to-orange-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Total Pendente</div>
              <div className="mt-1 text-xl font-extrabold font-mono-tabular">
                {fmtMt(despesasRep.total_pendente)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Descrição</th>
                  <th className="py-3 px-4">Vencimento</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = despesasRep.items.filter((e) =>
                    !q
                      ? true
                      : e.description.toLowerCase().includes(q) ||
                        e.category_name.toLowerCase().includes(q) ||
                        e.due_date.includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">
                          Sem despesas encontradas para os filtros aplicados.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 font-semibold">{e.category_name}</td>
                      <td className="py-2.5 px-4">{e.description}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{e.due_date}</td>
                      <td className="py-2.5 px-4">
                        <span className={e.paid === 1 ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                          {e.paid === 1 ? `Pago (${e.payment_date})` : 'Pendente'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{fmtMt(e.amount)}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FINANCEIRO DRE */}
      {kind === 'financeiro' && financeiro && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-gradient-to-br from-[#12427a] to-[#0984e3] text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Receitas (Subtotal)</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">
                {fmtMt(financeiro.total_receitas)}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-600 to-orange-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">CMV (Custo Mercadoria)</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">
                -{fmtMt(financeiro.cmv)}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Lucro Bruto</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">
                {fmtMt(financeiro.lucro_bruto)}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-rose-600 to-red-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Despesas Pagas</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">
                -{fmtMt(financeiro.total_despesas)}
              </div>
            </div>
            <div
              className={`rounded-xl bg-gradient-to-br p-4 text-white shadow-sm ${
                financeiro.margem_liquida >= 0
                  ? 'from-emerald-600 to-green-500'
                  : 'from-rose-700 to-red-600'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Resultado Líquido</div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">
                {fmtMt(financeiro.margem_liquida)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase text-slate-500">
              Despesas Pagas no Período ({financeiro.date_1} a {financeiro.date_2})
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-2.5 px-4">Data Pagamento</th>
                  <th className="py-2.5 px-4">Categoria</th>
                  <th className="py-2.5 px-4">Descrição</th>
                  <th className="py-2.5 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = financeiro.despesas_detalhes.filter((d) =>
                    !q
                      ? true
                      : d.description.toLowerCase().includes(q) ||
                        d.category_name.toLowerCase().includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          Nenhuma despesa paga encontrada neste intervalo.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{d.payment_date}</td>
                      <td className="py-2.5 px-4 font-semibold">{d.category_name}</td>
                      <td className="py-2.5 px-4">{d.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-red-600">
                        {fmtMt(d.amount)}
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FECHOS (rela_acesso.php) */}
      {kind === 'fechos' && (
        <div className="space-y-3">
          {(() => {
            const q = tableSearch.trim().toLowerCase();
            const filteredFechos = fechos.filter((f) =>
              !q
                ? true
                : f.username.toLowerCase().includes(q) ||
                  f.closed_by_name.toLowerCase().includes(q) ||
                  String(f.id).includes(q) ||
                  f.data.includes(q) ||
                  f.data_final.includes(q)
            );
            if (filteredFechos.length === 0) {
              return (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-400">
                  Nenhum fecho de caixa encontrado para os filtros aplicados.
                </div>
              );
            }
            return filteredFechos.map((f) => {
              const isOpen = expandedFecho === f.id;
              return (
                <div
                  key={f.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <div className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <button
                      type="button"
                      onClick={() => setExpandedFecho(isOpen ? null : f.id)}
                      className="flex-1 min-w-[240px] flex flex-wrap items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-bold">
                          Turno #{f.id} — {f.username}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-tabular">
                          Abertura: {f.data} {f.hora} · Fecho: {f.data_final} {f.hora_final} (por {f.closed_by_name})
                        </div>
                      </div>
                      <div className="flex items-center gap-6 text-xs font-mono-tabular">
                        <div>
                          <span className="text-slate-400">Inicial: </span>
                          <strong>{fmtMt(f.valor_inicial)}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Final: </span>
                          <strong className="text-[#0984e3]">{fmtMt(f.valor_final)}</strong>
                        </div>
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={printingKey === `fecho-sheet-${f.id}`}
                      onClick={() =>
                        void handleOpenReportSheet(`fecho-sheet-${f.id}`, async () => ({
                          type: 'abertura-fecho',
                          data: await gestorApi<AberturaFechoSheetData>(
                            `/api/gestor/reports/fecho-sheet/${f.id}`,
                            token
                          ),
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 text-emerald-900 dark:text-emerald-100 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>
                        {printingKey === `fecho-sheet-${f.id}`
                          ? 'A gerar...'
                          : 'Abertura & Fecho (PDF)'}
                      </span>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/50 dark:bg-slate-800/20">
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto bg-white dark:bg-slate-900">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                            <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                              <th className="py-2.5 px-3">Produto Vendido</th>
                              <th className="py-2.5 px-3 text-right">Qtd</th>
                              <th className="py-2.5 px-3 text-right">Preço Unit.</th>
                              <th className="py-2.5 px-3 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {f.products.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="py-4 px-3 text-center text-slate-400">
                                  Sem itens vendidos na data de fecho ({f.data_final}).
                                </td>
                              </tr>
                            ) : (
                              f.products.map((p) => (
                                <tr key={p.product_name}>
                                  <td className="py-2 px-3 font-medium">{p.product_name}</td>
                                  <td className="py-2 px-3 text-right font-mono-tabular">{p.total_qty}</td>
                                  <td className="py-2 px-3 text-right font-mono-tabular">{fmtMt(p.unit_price)}</td>
                                  <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                                    {fmtMt(p.total_sales)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            });
          })()}
        </div>
      )}

      {/* ACESSO POR USUARIO */}
      {kind === 'acesso-user' && acessoUser && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Operador Selecionado</div>
              <div className="mt-1 text-lg font-extrabold">{acessoUser.username}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-cyan-600 to-sky-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Turno Fechado no Período</div>
              <div className="mt-1 text-xs font-mono-tabular font-semibold">
                {acessoUser.caixa
                  ? `Inicial: ${fmtMt(acessoUser.caixa.valor_inicial)} · Final: ${fmtMt(acessoUser.caixa.valor_final)}`
                  : 'Sem turno fechado neste período'}
              </div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-[#0b264a] to-[#0984e3] text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                Vendas Registadas ({acessoUser.invoices.length})
              </div>
              <div className="mt-1 text-lg font-extrabold font-mono-tabular">{fmtMt(acessoUser.total_vendas)}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Fatura</th>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Mesa</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const q = tableSearch.trim().toLowerCase();
                  const rows = acessoUser.invoices.filter((inv) =>
                    !q
                      ? true
                      : String(inv.invoice_id).includes(q) ||
                        inv.client_name.toLowerCase().includes(q) ||
                        inv.mesa.toLowerCase().includes(q)
                  );
                  if (rows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">
                          Nenhuma venda encontrada para os filtros aplicados.
                        </td>
                      </tr>
                    );
                  }
                  return rows.map((inv) => (
                    <tr key={inv.invoice_id}>
                      <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#0984e3]">
                        #{String(inv.invoice_id).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{inv.order_date}</td>
                      <td className="py-2.5 px-4">{inv.mesa === '55' ? 'Balcão' : `Mesa ${inv.mesa}`}</td>
                      <td className="py-2.5 px-4">{inv.client_name}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{fmtMt(inv.total)}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DEVEDORES */}
      {kind === 'devedores' && devedores && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-gradient-to-br from-[#12427a] to-[#0984e3] text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Contas Listadas</div>
              <div className="mt-1 text-xl font-extrabold font-mono-tabular">{devedores.items.length}</div>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-amber-600 to-orange-500 text-white p-4 shadow-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">Total em Aberto</div>
              <div className="mt-1 text-xl font-extrabold font-mono-tabular">{fmtMt(devedores.totalOpenDebt)}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Fatura</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Celular</th>
                  <th className="py-3 px-4">Operador</th>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {devedores.items
                  .filter((d) => {
                    const q = devSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      d.clientName.toLowerCase().includes(q) ||
                      String(d.id_invoice).includes(q) ||
                      String(d.celular).toLowerCase().includes(q) ||
                      d.operatorName.toLowerCase().includes(q)
                    );
                  })
                  .map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#0984e3]">
                        #{String(d.id_invoice).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{d.clientName}</td>
                      <td className="py-2.5 px-4 font-mono-tabular">{d.celular || '—'}</td>
                      <td className="py-2.5 px-4 text-slate-500">{d.operatorName}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{d.data}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">
                        {fmtMt(d.valor)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`font-semibold ${
                            d.estado === 1 ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          {d.estado === 1 ? 'Liquidada' : 'Em Aberto'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={loadingReceiptId === d.id_invoice}
                            onClick={() => void handleOpenDebtReceipt(d.id_invoice)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-[11px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60 transition-colors"
                            title="Imprimir Recibo da Conta"
                          >
                            <Printer className="w-3 h-3" />
                            <span>{loadingReceiptId === d.id_invoice ? 'A abrir...' : 'Recibo'}</span>
                          </button>
                          {d.estado === 0 ? (
                            <button
                              type="button"
                              onClick={() => void openLiquidarModal(d)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>Liquidar</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-semibold whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pago</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Liquidação de Dívida (control_devida.php) */}
      {liqDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Liquidar Dívida — Fatura #{String(liqDetail.debt.id_invoice).padStart(5, '0')}
              </h3>
              <button
                type="button"
                onClick={() => setLiqDetail(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-xs space-y-1">
              <div>Cliente: <strong>{liqDetail.clientName}</strong> · Tel: {liqDetail.debt.celular}</div>
              <div>
                Valor em Dívida:{' '}
                <strong className="font-mono-tabular text-sm text-[#0984e3]">
                  {fmtMt(liqDetail.debt.valor)}
                </strong>
              </div>
            </div>

            <form onSubmit={handleConfirmLiquidate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                    <PaymentMethodIcon method="cash" size="xs" />
                    <span>Cash Recebido (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={liqCash}
                    onChange={(e) => setLiqCash(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                    <PaymentMethodIcon method="mpesa" size="xs" />
                    <span>M-Pesa (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={liqMpesa}
                    onChange={(e) => setLiqMpesa(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                    <PaymentMethodIcon method="emola" size="xs" />
                    <span>e-Mola (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={liqEmola}
                    onChange={(e) => setLiqEmola(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                    <PaymentMethodIcon method="pos" size="xs" />
                    <span>POS / Cartão (MT)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={liqPos}
                    onChange={(e) => setLiqPos(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLiqDetail(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyLiq}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  Confirmar Pagamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {/* Modal Recibo de Dívida (Imprimível — Paga ou Em Aberto) */}
      {debtReceipt && debtReceipt.invoice && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-start justify-center p-4 overflow-y-auto print:static print:bg-transparent print:p-0 print:overflow-visible"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md my-4 space-y-3 print:my-0 print:max-w-none">
            <div className="no-print flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 shadow-lg">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Recibo #{String(debtReceipt.invoice.invoice_id).padStart(5, '0')}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadReciboPdf(debtReceipt)}
                  className="h-8 px-3 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDebtReceipt(null)}
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Fechar</span>
                </button>
              </div>
            </div>

            <div className="print-only-sheet mx-auto max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 p-6 shadow-xl space-y-4">
              <div className="text-center border-b border-dashed border-slate-300 pb-4 space-y-1">
                <div className="font-display text-xl font-extrabold tracking-tight">
                  {debtReceipt.empresa.nome}
                </div>
                <div className="font-mono-tabular text-xs text-slate-600">
                  NUIT: {debtReceipt.empresa.nuit || '—'} · Tel: {debtReceipt.empresa.contacto || '—'}
                </div>
                <div className="text-xs text-slate-600">{debtReceipt.empresa.address}</div>
                <div className="pt-2 font-display text-xs font-bold uppercase tracking-wider text-[#12427a]">
                  Comprovativo de Conta Corrente (Dívida)
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div className="space-y-1 text-xs font-mono-tabular">
                  <div className="flex justify-between">
                    <span>Fatura:</span>
                    <strong>#{String(debtReceipt.invoice.invoice_id).padStart(5, '0')}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Data do Caixa:</span>
                    <span>{debtReceipt.invoice.order_date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Mesa / Balcão:</span>
                    <span>
                      {debtReceipt.invoice.mesa === '55'
                        ? 'Balcão (55)'
                        : `Mesa ${debtReceipt.invoice.mesa}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cliente:</span>
                    <span>{debtReceipt.clientName || 'Consumidor Final'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Operador:</span>
                    <span>{debtReceipt.operatorName}</span>
                  </div>
                </div>

                <div className="border-t border-b border-dashed border-slate-300 py-3">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1 text-left">Item</th>
                        <th className="py-1 text-right">Qtd</th>
                        <th className="py-1 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono-tabular">
                      {(debtReceipt.details ?? []).map((item) => (
                        <tr key={item.id}>
                          <td className="py-1.5 pr-2 font-sans">{item.product_name}</td>
                          <td className="py-1.5 text-right">{item.qty}</td>
                          <td className="py-1.5 text-right">{item.total.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-1 text-xs font-mono-tabular">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>{fmtMt(debtReceipt.invoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IVA:</span>
                    <span>{fmtMt(debtReceipt.ivaTotal ?? 0)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold pt-1">
                    <span>TOTAL:</span>
                    <span>{fmtMt(debtReceipt.invoice.total)}</span>
                  </div>
                </div>

                {debtReceipt.payment && (
                  <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-xs font-mono-tabular">
                    {debtReceipt.payment.cash > 0 && (
                      <div className="flex justify-between">
                        <span>Pago CASH:</span>
                        <span>{fmtMt(debtReceipt.payment.cash)}</span>
                      </div>
                    )}
                    {debtReceipt.payment.mpesa > 0 && (
                      <div className="flex justify-between">
                        <span>Pago M-PESA:</span>
                        <span>{fmtMt(debtReceipt.payment.mpesa)}</span>
                      </div>
                    )}
                    {debtReceipt.payment.emola > 0 && (
                      <div className="flex justify-between">
                        <span>Pago E-MOLA:</span>
                        <span>{fmtMt(debtReceipt.payment.emola)}</span>
                      </div>
                    )}
                    {debtReceipt.payment.pos > 0 && (
                      <div className="flex justify-between">
                        <span>Pago POS:</span>
                        <span>{fmtMt(debtReceipt.payment.pos)}</span>
                      </div>
                    )}
                    {debtReceipt.payment.valor_recebido > 0 && (
                      <div className="flex justify-between">
                        <span>Valor Recebido:</span>
                        <span>{fmtMt(debtReceipt.payment.valor_recebido)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold">
                      <span>Troco:</span>
                      <span>{fmtMt(debtReceipt.payment.troco)}</span>
                    </div>
                  </div>
                )}

                {debtReceipt.debt && (
                  <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-xs font-mono-tabular">
                    <div className="flex justify-between">
                      <span>Celular Associado:</span>
                      <strong>{debtReceipt.debt.celular || '—'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Estado da Dívida:</span>
                      <strong>
                        {debtReceipt.debt.estado === 1 ? 'Pago / Liquidada' : 'Em Aberto'}
                      </strong>
                    </div>
                    <div className="flex justify-between font-bold">
                      <span>Saldo Devedor:</span>
                      <span>{fmtMt(debtReceipt.debt.valor)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="text-center border-t border-dashed border-slate-300 pt-3 text-[11px] text-slate-500 space-y-0.5">
                <div>Este talão é apenas comprovativo de pagamento, não substitui recibo.</div>
                <div className="font-semibold text-slate-600">
                  Obrigado pela preferência · Volte Sempre! · Emitido em {debtReceipt.issuedAt}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
    </>
  );
}
