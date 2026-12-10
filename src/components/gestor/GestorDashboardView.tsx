import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Boxes,
  DollarSign,
  PieChart,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type { GestorDashboardResponse } from '../../types/siva';
import { fmtMt, gestorApi } from './api';

interface GestorDashboardViewProps {
  token: string;
  onNavigate: (view: string) => void;
}

const CHART_COLORS = [
  '#0984e3',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#06b6d4',
  '#ec4899',
  '#64748b',
];

export function GestorDashboardView({ token, onNavigate }: GestorDashboardViewProps) {
  const [data, setData] = useState<GestorDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'peaks' | 'pie'>('peaks');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await gestorApi<GestorDashboardResponse>('/api/gestor/dashboard', token);
      setData(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar painel.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const pieSlices = useMemo(() => {
    if (!data || data.revenueByDate.length === 0) return [];
    let rows = [...data.revenueByDate];
    if (rows.length > 8) {
      const sortedDesc = [...rows].sort((a, b) => b.total - a.total);
      const top7 = sortedDesc.slice(0, 7);
      const others = sortedDesc.slice(7).reduce((acc, r) => acc + r.total, 0);
      rows = [...top7, { order_date: 'Outros', total: others }];
    }
    const sum = rows.reduce((acc, r) => acc + r.total, 0) || 1;
    let currentAngle = -Math.PI / 2;
    return rows.map((r, idx) => {
      const fraction = r.total / sum;
      const sweep = fraction * Math.PI * 2;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;
      return {
        label: r.order_date,
        total: r.total,
        pct: Math.round(fraction * 1000) / 10,
        startAngle,
        endAngle,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      };
    });
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
        <p className="text-sm text-red-700 font-medium">{error || 'Dados indisponíveis.'}</p>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="px-4 py-2 rounded-lg bg-[#12427a] text-white text-xs font-semibold cursor-pointer"
        >
          Recarregar Painel
        </button>
      </div>
    );
  }

  const { kpis } = data;

  const kpiCards = [
    {
      label: 'Total Produtos',
      value: String(kpis.total_produto),
      sub: `${kpis.total_stock.toLocaleString('pt-PT')} un. em stock`,
      icon: Boxes,
      gradient: 'from-[#12427a] to-[#0984e3]',
      action: () => onNavigate('products'),
    },
    {
      label: 'Stock Esgotado (0)',
      value: String(kpis.stock_0),
      sub: 'Produtos para reposição',
      icon: AlertTriangle,
      gradient: kpis.stock_0 > 0 ? 'from-rose-600 to-red-500' : 'from-emerald-600 to-teal-500',
      action: () => onNavigate('stock0'),
    },
    {
      label: 'Valor de Compra (Stock)',
      value: fmtMt(kpis.total_compras),
      sub: 'Capital investido no POS',
      icon: Archive,
      gradient: 'from-indigo-600 to-violet-600',
      action: () => onNavigate('lucros'),
    },
    {
      label: 'Valor de Venda (Stock)',
      value: fmtMt(kpis.total_vendas),
      sub: 'Potencial de realização',
      icon: TrendingUp,
      gradient: 'from-emerald-600 to-green-500',
      action: () => onNavigate('lucros'),
    },
    {
      label: 'Total de Pedidos',
      value: kpis.total_order.toLocaleString('pt-PT'),
      sub: 'Faturas emitidas no sistema',
      icon: ShoppingBag,
      gradient: 'from-cyan-600 to-sky-500',
      action: () => onNavigate('report-periodico'),
    },
    {
      label: 'Receita Acumulada',
      value: fmtMt(kpis.net_total),
      sub: 'Volume bruto de vendas',
      icon: DollarSign,
      gradient: 'from-teal-700 to-emerald-600',
      action: () => onNavigate('report-financeiro'),
    },
    {
      label: 'Devedores Pendentes',
      value: String(kpis.total_devedores),
      sub: 'Contas por liquidar',
      icon: UserCheck,
      gradient:
        kpis.total_devedores > 0
          ? 'from-amber-600 to-orange-500'
          : 'from-slate-600 to-slate-500',
      action: () => onNavigate('report-devedores'),
    },
    {
      label: 'Utilizadores Registados',
      value: String(kpis.total_user),
      sub: 'Equipa operacional e gestão',
      icon: Users,
      gradient: 'from-slate-800 to-slate-700',
      action: () => onNavigate('report-acesso-user'),
    },
  ];

  // SVG Peaks chart geometry
  const revRows = data.revenueByDate;
  const maxRev = Math.max(1, ...revRows.map((r) => r.total));
  const svgW = 760;
  const svgH = 220;
  const padL = 56;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const points = revRows.map((r, i) => {
    const x =
      revRows.length === 1
        ? padL + plotW / 2
        : padL + (i / (revRows.length - 1)) * plotW;
    const y = padT + plotH - (r.total / maxRev) * plotH;
    return { x, y, ...r };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Painel Executivo
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Resumo operacional de stock, vendas, faturamento e contas pendentes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar Indicadores</span>
        </button>
      </div>

      {/* 8 KPI Cards com cores ricas e tipografia destacada */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className={`text-left rounded-xl bg-gradient-to-br ${card.gradient} text-white p-4.5 shadow-md shadow-slate-900/10 hover:shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85 truncate">
                    {card.label}
                  </div>
                  <div className="mt-1.5 text-2xl font-extrabold text-white font-mono-tabular tracking-tight truncate">
                    {card.value}
                  </div>
                  <div className="mt-1 text-[11px] text-white/80 truncate">
                    {card.sub}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl shrink-0 bg-white/20 text-white backdrop-blur-xs">
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Receita por Data (Picos vs Pizza) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Receita por Data ({data.chartPeriodLabel})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {revRows.length} dia(s) com faturamento registado
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setChartMode('peaks')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                chartMode === 'peaks'
                  ? 'bg-[#12427a] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Picos</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('pie')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                chartMode === 'pie'
                  ? 'bg-[#12427a] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <PieChart className="w-3.5 h-3.5" />
              <span>Pizza</span>
            </button>
          </div>
        </div>

        {revRows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Ainda sem vendas registadas para exibir no gráfico.
          </div>
        ) : chartMode === 'peaks' ? (
          <div className="relative">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-56 overflow-visible"
              role="img"
              aria-label="Gráfico de receita por data"
            >
              <defs>
                <linearGradient id="sivaPeakFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0984e3" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0984e3" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                const val = maxRev * t;
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono-tabular"
                    >
                      {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#sivaPeakFill)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#0984e3"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {points.map((pt, i) => (
                <g
                  key={pt.order_date}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredIdx === i ? 6 : 4}
                    fill="#0984e3"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  {(revRows.length <= 10 || i % 2 === 0 || i === revRows.length - 1) && (
                    <text
                      x={pt.x}
                      y={svgH - 10}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono-tabular"
                    >
                      {pt.order_date.slice(5)}
                    </text>
                  )}
                </g>
              ))}
            </svg>
            {hoveredIdx !== null && points[hoveredIdx] && (
              <div className="mt-2 inline-flex items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-mono-tabular">
                <span>{points[hoveredIdx].order_date}</span>
                <span className="font-bold text-sky-300">
                  {fmtMt(points[hoveredIdx].total)}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="flex justify-center">
              <svg viewBox="0 0 220 220" className="w-52 h-52">
                {pieSlices.map((sl) => {
                  const cx = 110;
                  const cy = 110;
                  const r = 88;
                  const ir = 48;
                  const large = sl.endAngle - sl.startAngle > Math.PI ? 1 : 0;
                  const x1 = cx + r * Math.cos(sl.startAngle);
                  const y1 = cy + r * Math.sin(sl.startAngle);
                  const x2 = cx + r * Math.cos(sl.endAngle);
                  const y2 = cy + r * Math.sin(sl.endAngle);
                  const ix1 = cx + ir * Math.cos(sl.endAngle);
                  const iy1 = cy + ir * Math.sin(sl.endAngle);
                  const ix2 = cx + ir * Math.cos(sl.startAngle);
                  const iy2 = cy + ir * Math.sin(sl.startAngle);

                  const d =
                    pieSlices.length === 1
                      ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
                      : `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${ir} ${ir} 0 ${large} 0 ${ix2} ${iy2} Z`;

                  return <path key={sl.label} d={d} fill={sl.color} stroke="#fff" strokeWidth="1.5" />;
                })}
              </svg>
            </div>
            <div className="space-y-2">
              {pieSlices.map((sl) => (
                <div key={sl.label} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: sl.color }}
                    />
                    <span className="text-slate-700 dark:text-slate-300 font-mono-tabular truncate">
                      {sl.label}
                    </span>
                  </div>
                  <div className="font-mono-tabular font-semibold text-slate-900 dark:text-white shrink-0">
                    {fmtMt(sl.total)} ({sl.pct}%)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Bottom 2-column tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top 15 Produtos Mais Vendidos */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Produtos Mais Vendidos (Top 15)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('report-periodico-vendas')}
              className="text-xs font-semibold text-[#0984e3] hover:underline cursor-pointer"
            >
              Ver relatório
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Produto</th>
                  <th className="py-2.5 px-4 text-right">Qtd</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.topSelling.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Sem vendas registadas.
                    </td>
                  </tr>
                ) : (
                  data.topSelling.map((row) => (
                    <tr key={`${row.product_id}-${row.product_name}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                        {String(row.product_id).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                        {row.product_name}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                        {row.q}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                        {fmtMt(row.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Últimos 15 Pedidos Recentes */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Pedidos Recentes (Últimos 15)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('report-diariobar')}
              className="text-xs font-semibold text-[#0984e3] hover:underline cursor-pointer"
            >
              Ver movimentos
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-2.5 px-4">Fatura</th>
                  <th className="py-2.5 px-4">Operador / Cliente</th>
                  <th className="py-2.5 px-4">Data</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.recentOrders.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Sem pedidos recentes.
                    </td>
                  </tr>
                ) : (
                  data.recentOrders.map((inv) => (
                    <tr key={inv.invoice_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#0984e3]">
                        #{String(inv.invoice_id).padStart(5, '0')}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[160px]">
                          {inv.customer_name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                          {inv.mesa === '55' ? 'Balcão' : `Mesa ${inv.mesa}`} · {inv.client_name}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                        {inv.order_date}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                        {fmtMt(inv.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
