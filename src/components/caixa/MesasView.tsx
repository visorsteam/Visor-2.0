import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileText,
  Layers,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { CaixaDashboardResponse, MesaDashboardItem } from '../../types/siva';
import { caixaApi, formatInvoiceNum, formatMt } from './api';
import { MesaBistroIcon } from './MesaBistroIcon';

interface MesasViewProps {
  token: string;
  dashboard: CaixaDashboardResponse;
  onRefresh: () => Promise<void>;
  onOpenAbrirCaixa: () => void;
  onStartOrderCreated: (codMesa: string, clientName: string) => void;
  onLaunchBalcao: () => Promise<void>;
  onOpenAddOrder: (invoiceId: number, codMesa: string) => void;
  onOpenEditOrder: (invoiceId: number) => void;
  onOpenPay: (invoiceId: number, codMesa: string) => void;
  onOpenPreConta: (invoiceId: number) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export function MesasView({
  token,
  dashboard,
  onRefresh,
  onOpenAbrirCaixa,
  onStartOrderCreated,
  onLaunchBalcao,
  onOpenAddOrder,
  onOpenEditOrder,
  onOpenPay,
  onOpenPreConta,
  onNotify,
}: MesasViewProps) {
  const [filter, setFilter] = useState<'all' | '1' | '0'>(dashboard.prefs.default_filter);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Modal Iniciar Pedido (start_order.php)
  const [startModalMesa, setStartModalMesa] = useState<MesaDashboardItem | null>(null);
  const [clientNameInput, setClientNameInput] = useState('');
  const [startingOrder, setStartingOrder] = useState(false);

  useEffect(() => {
    setFilter(dashboard.prefs.default_filter);
  }, [dashboard.prefs.default_filter]);

  useEffect(() => {
    const secs = dashboard.prefs.auto_refresh;
    if (!secs || secs <= 0) return;
    const timer = window.setInterval(() => {
      void onRefresh();
    }, secs * 1000);
    return () => window.clearInterval(timer);
  }, [dashboard.prefs.auto_refresh, onRefresh]);

  const filteredMesas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dashboard.mesas.filter((m) => {
      if (filter === '1' && m.status !== 1) return false;
      if (filter === '0' && m.status !== 0) return false;
      if (!q) return true;
      const numMatch = m.cod_mesa.toLowerCase().includes(q);
      const clientMatch = (m.clientName || '').toLowerCase().includes(q);
      const invMatch = m.activeInvoiceId
        ? formatInvoiceNum(m.activeInvoiceId).includes(q)
        : false;
      return numMatch || clientMatch || invMatch;
    });
  }, [dashboard.mesas, filter, search]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  function handleClickMesaVender(mesa: MesaDashboardItem) {
    if (!dashboard.caixaAberto) {
      onNotify(
        'warning',
        'Caixa Fechado',
        'Abra um caixa antes de iniciar pedidos nas mesas.'
      );
      onOpenAbrirCaixa();
      return;
    }
    setStartModalMesa(mesa);
    setClientNameInput('');
  }

  async function handleConfirmStartOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!startModalMesa) return;
    const trimmed = clientNameInput.trim();
    if (!trimmed) {
      onNotify('warning', 'Nome Obrigatório', 'Informe o nome do cliente para abrir a mesa.');
      return;
    }
    setStartingOrder(true);
    try {
      const resp = await caixaApi<{ codMesa: string; clientName: string }>(
        '/api/caixa/start-order',
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            codMesa: startModalMesa.cod_mesa,
            clientName: trimmed,
          }),
        }
      );
      setStartModalMesa(null);
      onStartOrderCreated(resp.codMesa, resp.clientName);
    } catch (err) {
      onNotify(
        'error',
        'Erro ao Iniciar Mesa',
        err instanceof Error ? err.message : 'Não foi possível abrir a mesa.'
      );
    } finally {
      setStartingOrder(false);
    }
  }

  const freeCount = Math.max(0, dashboard.totalMesas - dashboard.occupiedCount);

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Ações Rápidas */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Frente de Loja · Ponto de Atendimento
          </p>
          <h1 className="font-display text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Gestão de Mesas e Atendimento
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Selecione uma mesa disponível para iniciar pedido ou acompanhe contas abertas em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onLaunchBalcao()}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#0b264a] to-[#164b8c] hover:from-[#091e3b] hover:to-[#123d73] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-sky-200" />
            <span>Venda Rápida (Balcão)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Alerta se Caixa Fechado */}
      {!dashboard.caixaAberto && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-950/50 dark:to-slate-900 px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="text-sm text-amber-950 dark:text-amber-100">
            <strong className="font-display font-bold">Turno fechado:</strong>{' '}
            É necessário abrir o caixa antes de iniciar novos pedidos ou registar pagamentos.
          </div>
          <button
            type="button"
            onClick={onOpenAbrirCaixa}
            className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs cursor-pointer"
          >
            Abrir Caixa Agora
          </button>
        </div>
      )}

      {/* 4 KPIs Executivos do Caixa */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-400 text-slate-950 p-5 shadow-md shadow-amber-500/20 border border-yellow-400/80">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-bold text-slate-900">Data do Caixa</span>
            <Calendar className="w-4 h-4 text-amber-950 shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2 text-slate-950">
            {dashboard.dataCaixa}
          </div>
          <div className="text-xs text-slate-900/85 mt-1.5 font-semibold">
            {dashboard.caixaAberto
              ? `Turno #${dashboard.caixaAberto.id} · Aberto às ${dashboard.caixaAberto.hora}`
              : 'Sem turno aberto no momento'}
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-emerald-600 via-green-600 to-emerald-500 text-white p-5 shadow-md shadow-emerald-950/15">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-emerald-50">
              Total Faturado no Dia
            </span>
            <Banknote className="w-4 h-4 text-emerald-100 shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
            {formatMt(dashboard.dayTotal)}
          </div>
          <div className="text-xs text-emerald-50/90 mt-1.5 font-medium">
            Operador atual · Turno corrente
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-blue-600 via-[#0984e3] to-blue-500 text-white p-5 shadow-md shadow-blue-950/15">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-blue-50">Nº de Vendas</span>
            <Receipt className="w-4 h-4 text-blue-100 shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
            {dashboard.daySalesCount}
          </div>
          <div className="text-xs text-blue-50/90 mt-1.5 font-medium">
            Faturas processadas na data
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-red-600 via-rose-600 to-red-500 text-white p-5 shadow-md shadow-red-950/15">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-rose-50">Ocupação do Salão</span>
            <Layers className="w-4 h-4 text-rose-100 shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl font-extrabold tracking-tight mt-2">
            {dashboard.occupiedCount} / {dashboard.totalMesas}
          </div>
          <div className="text-xs text-rose-50/90 mt-1.5 font-medium">
            {freeCount} {freeCount === 1 ? 'mesa livre disponível' : 'mesas livres disponíveis'}
          </div>
        </div>
      </div>

      {/* Filtros & Pesquisa */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800/90 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
          {(
            [
              { id: 'all', label: `Todas (${dashboard.totalMesas})` },
              { id: '1', label: `A Pagar (${dashboard.occupiedCount})` },
              { id: '0', label: `Livres (${freeCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar mesa, cliente ou nº de fatura..."
            className="w-full h-10 pl-10 pr-3.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none shadow-xs"
          />
        </div>
      </div>

      {/* Grelha Compacta de Mesas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {filteredMesas.map((mesa) => {
          const isOccupied = mesa.status === 1;
          return (
            <div
              key={mesa.cod_mesa}
              className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-all duration-200 ${
                isOccupied
                  ? 'border-amber-300/90 dark:border-amber-600/50 bg-gradient-to-b from-amber-50/75 via-white to-white dark:from-amber-950/25 dark:via-slate-900 dark:to-slate-900 shadow-sm hover:shadow-md'
                  : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:border-[#12427a]/40 dark:hover:border-sky-600/50 hover:shadow-md'
              }`}
            >
              {/* Faixa muito fina laranja na borda superior do card */}
              <div className="h-[3px] w-full bg-gradient-to-r from-orange-500 via-orange-400 to-amber-500 shrink-0" />

              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div className="space-y-2">
                  {/* Cabeçalho da Mesa */}
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                        Mesa {mesa.cod_mesa}
                      </div>
                      <div
                        className={`text-[11px] font-semibold mt-0.5 truncate ${
                          isOccupied
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isOccupied ? 'A Pagar' : 'Livre'}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-flex items-center justify-center min-w-[1.75rem] h-6 px-1.5 rounded-md font-mono-tabular text-[11px] font-bold ${
                          isOccupied
                            ? 'bg-amber-600 text-white'
                            : 'bg-[#12427a] text-white dark:bg-sky-900/70 dark:text-sky-200'
                        }`}
                      >
                        #{mesa.cod_mesa}
                      </span>
                      {isOccupied && mesa.activeInvoiceId ? (
                        <div className="font-mono-tabular text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                          Fat. {formatInvoiceNum(mesa.activeInvoiceId)}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Ilustração Central da Mesa: 2 Cadeiras + Garrafa de Vinho ao Centro */}
                  <div className="py-0.5 flex items-center justify-center">
                    <MesaBistroIcon occupied={isOccupied} className="w-16 h-11" />
                  </div>

                  {/* Detalhes do Cliente / Valor */}
                  {isOccupied ? (
                    <div className="pt-1.5 border-t border-amber-200/70 dark:border-slate-800 space-y-0.5">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        <strong className="font-semibold text-slate-800 dark:text-slate-100">
                          {mesa.clientName || 'Consumidor Final'}
                        </strong>
                      </div>
                      {mesa.activeTotal !== null && (
                        <div className="font-mono-tabular text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                          {formatMt(mesa.activeTotal)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 text-center truncate">
                      Pronta para atendimento
                    </div>
                  )}
                </div>

                {/* Ações da Mesa */}
                <div className="pt-1">
                  {!isOccupied ? (
                    <button
                      type="button"
                      onClick={() => handleClickMesaVender(mesa)}
                      className="w-full h-8 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" />
                      <span>Vender / Abrir</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {mesa.activeInvoiceId ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenPay(mesa.activeInvoiceId!, mesa.cod_mesa)}
                            className="h-7 px-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>Pagar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenAddOrder(mesa.activeInvoiceId!, mesa.cod_mesa)}
                            className="h-7 px-1.5 rounded-lg bg-[#12427a] hover:bg-[#0d325e] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Adicionar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenEditOrder(mesa.activeInvoiceId!)}
                            className="h-7 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPreConta(mesa.activeInvoiceId!)}
                            className="h-7 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Conta</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleClickMesaVender(mesa)}
                          className="col-span-2 h-8 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Iniciar Pedido
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Iniciar Pedido / Cliente (start_order.php) */}
      {startModalMesa && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-8 rounded-lg bg-white/15 flex items-center justify-center p-0.5">
                  <MesaBistroIcon className="w-9 h-7 [&_path]:fill-white [&_rect]:fill-white [&_path]:stroke-white/80" />
                </div>
                <h2 className="font-display text-base font-bold">
                  Abrir Mesa {startModalMesa.cod_mesa}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStartModalMesa(null)}
                className="text-white/80 hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmStartOrder} className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="startClientName"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Nome do Cliente ou Referência da Mesa
                </label>
                <input
                  id="startClientName"
                  type="text"
                  autoFocus
                  required
                  value={clientNameInput}
                  onChange={(e) => setClientNameInput(e.target.value)}
                  placeholder="Ex: João Paulo / Mesa Esplanada"
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:border-[#0984e3] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStartModalMesa(null)}
                  className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={startingOrder}
                  className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{startingOrder ? 'A abrir...' : 'Avançar para Pedido'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
