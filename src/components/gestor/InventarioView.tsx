import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  History,
  Lock,
  Play,
  Printer,
  Save,
  Search,
} from 'lucide-react';
import type {
  InventarioDetailResponse,
  InventarioItemRecord,
  InventarioRecord,
  InventarioTipo,
} from '../../types/siva';
import { fmtMt, gestorApi } from './api';

interface InventarioViewProps {
  token: string;
  initialView?: 'active' | 'history';
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, msg: string) => void;
}

export function InventarioView({
  token,
  initialView = 'active',
  onNotify,
}: InventarioViewProps) {
  const [subMode, setSubMode] = useState<'active' | 'history' | 'detail'>(initialView);
  const [tipo, setTipo] = useState<InventarioTipo>('produtos');
  const [openInv, setOpenInv] = useState<InventarioRecord | null>(null);
  const [items, setItems] = useState<InventarioItemRecord[]>([]);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<(InventarioRecord & { userName: string })[]>([]);
  const [detailData, setDetailData] = useState<InventarioDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [invSearch, setInvSearch] = useState('');
  const [histSearch, setHistSearch] = useState('');

  useEffect(() => {
    if (initialView === 'history') {
      setSubMode('history');
    } else if (subMode === 'history') {
      setSubMode('active');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialView]);

  const loadInventario = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await gestorApi<{
        tipo: InventarioTipo;
        openInventario: InventarioRecord | null;
        items: InventarioItemRecord[];
        history: (InventarioRecord & { userName: string })[];
      }>(`/api/gestor/inventarios?tipo=${tipo}`, token);
      setOpenInv(resp.openInventario);
      setItems(resp.items);
      setHistory(resp.history);

      const nextCounts: Record<string, string> = {};
      for (const it of resp.items) {
        nextCounts[String(it.id)] = it.qtd_fisica === null ? '' : String(it.qtd_fisica);
      }
      setCounts(nextCounts);
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar inventário.');
    } finally {
      setLoading(false);
    }
  }, [token, tipo, onNotify]);

  useEffect(() => {
    void loadInventario();
  }, [loadInventario]);

  async function handleStart() {
    setBusy(true);
    try {
      await gestorApi('/api/gestor/inventarios/iniciar', token, {
        method: 'POST',
        body: JSON.stringify({ tipo }),
      });
      onNotify('success', 'Inventário Iniciado', `Contagem aberta na aba "${tipo}".`);
      await loadInventario();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao iniciar inventário.');
    } finally {
      setBusy(false);
    }
  }

  function buildCountsPayload(): Record<string, number | null> {
    const out: Record<string, number | null> = {};
    for (const it of items) {
      const raw = counts[String(it.id)] ?? '';
      out[String(it.id)] = raw.trim() === '' ? null : Math.max(0, Math.floor(Number(raw)));
    }
    return out;
  }

  async function handleSaveCounts() {
    if (!openInv) return;
    setBusy(true);
    try {
      await gestorApi(`/api/gestor/inventarios/${openInv.id}/save`, token, {
        method: 'POST',
        body: JSON.stringify({ counts: buildCountsPayload() }),
      });
      onNotify('success', 'Contagem Salva', 'Quantidades físicas e totais atualizados.');
      await loadInventario();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao salvar contagem.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdjustItem(it: InventarioItemRecord) {
    if (!openInv) return;
    const raw = counts[String(it.id)] ?? '';
    if (raw.trim() === '') {
      onNotify('warning', 'Aviso', 'Insira a quantidade física antes de ajustar o stock.');
      return;
    }
    const qf = Math.max(0, Math.floor(Number(raw)));
    const dif = qf - it.qtd_sistema;
    if (dif === 0) return;

    const label = dif > 0 ? `Lançar Sobra (+${dif})` : `Dar Baixa (${dif})`;
    if (!window.confirm(`${label} para "${it.pname}" no stock POS?`)) return;

    setBusy(true);
    try {
      await gestorApi(`/api/gestor/inventarios/${openInv.id}/items/${it.id}/adjust`, token, {
        method: 'POST',
        body: JSON.stringify({ qtd_fisica: qf }),
      });
      onNotify('success', 'Stock Ajustado', `${label} aplicado em "${it.pname}".`);
      await loadInventario();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao ajustar item.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseInventario() {
    if (!openInv) return;
    if (
      !window.confirm(
        `Fechar definitivamente o Inventário #${openInv.numero}? Não será possível editar depois.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await gestorApi(`/api/gestor/inventarios/${openInv.id}/close`, token, {
        method: 'POST',
        body: JSON.stringify({ counts: buildCountsPayload() }),
      });
      onNotify('success', 'Inventário Fechado', `Inventário #${openInv.numero} concluído.`);
      await loadInventario();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao fechar inventário.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenDetail(invId: number) {
    setBusy(true);
    try {
      const resp = await gestorApi<InventarioDetailResponse>(
        `/api/gestor/inventarios/${invId}`,
        token
      );
      setDetailData(resp);
      setSubMode('detail');
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao abrir detalhe.');
    } finally {
      setBusy(false);
    }
  }

  if (subMode === 'detail' && detailData) {
    const { inventario, items: detItems, userName } = detailData;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => setSubMode('history')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 shadow-xs text-xs font-semibold cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao Histórico</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-xs font-semibold cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Relatório de Inventário</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold">
                Inventário #{inventario.numero} ({inventario.tipo.toUpperCase()})
              </h2>
              <p className="text-xs text-slate-500">
                Responsável: <strong>{userName}</strong> · Início: {inventario.data_inicio} · Fim:{' '}
                {inventario.data_fim || 'Em aberto'}
              </p>
            </div>
            <div className="text-right font-mono-tabular text-xs space-y-1">
              <div>Quebras Registadas: <strong>{fmtMt(inventario.total_quebra_valor)}</strong></div>
              <div>Diferença Contagem: <strong>{fmtMt(inventario.total_dif_valor)}</strong></div>
              <div className="text-sm font-bold text-[#0984e3]">
                Resultado Líquido: {fmtMt(inventario.perda_total_valor)}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-2.5 px-3">Categoria</th>
                  <th className="py-2.5 px-3">Produto</th>
                  <th className="py-2.5 px-3 text-right">Sistema</th>
                  <th className="py-2.5 px-3 text-right">Físico</th>
                  <th className="py-2.5 px-3 text-right">Quebra</th>
                  <th className="py-2.5 px-3 text-right">Diferença</th>
                  <th className="py-2.5 px-3 text-right">Preço Unit.</th>
                  <th className="py-2.5 px-3 text-right">Valor Dif.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {detItems.map((it) => {
                  const dif = it.qtd_fisica === null ? 0 : it.qtd_fisica - it.qtd_sistema;
                  const valDif = dif * it.custo_unitario;
                  return (
                    <tr key={it.id}>
                      <td className="py-2 px-3 text-slate-500">{it.pcategory}</td>
                      <td className="py-2 px-3 font-medium">{it.pname}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular">{it.qtd_sistema}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular">
                        {it.qtd_fisica === null ? '—' : it.qtd_fisica}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular">{it.qtd_quebra_registada}</td>
                      <td
                        className={`py-2 px-3 text-right font-mono-tabular font-semibold ${
                          dif < 0 ? 'text-red-600' : dif > 0 ? 'text-emerald-600' : 'text-slate-500'
                        }`}
                      >
                        {it.qtd_fisica === null ? '—' : dif > 0 ? `+${dif}` : dif}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular">{fmtMt(it.custo_unitario)}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                        {fmtMt(valDif)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Live totals calculation on client while typing
  let liveQuebraValor = 0;
  let liveDifValor = 0;
  for (const it of items) {
    liveQuebraValor += it.qtd_quebra_registada * it.custo_unitario;
    const raw = counts[String(it.id)] ?? '';
    if (raw.trim() !== '') {
      const qf = Math.max(0, Math.floor(Number(raw)));
      liveDifValor += (qf - it.qtd_sistema) * it.custo_unitario;
    }
  }
  const livePerdaTotal = liveQuebraValor + liveDifValor;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Inventário Físico & Auditoria de Stock
          </h2>
          <p className="text-xs text-slate-500">
            Contagem por setor (Produtos Bar, Cozinha, Bens), lançamento de sobras/baixas e histórico fechado.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setSubMode('active')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subMode === 'active' ? 'bg-[#12427a] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Contagem Ativa</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subMode === 'history' ? 'bg-[#12427a] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Relatórios Fechados ({history.length})</span>
          </button>
        </div>
      </div>

      {subMode === 'history' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={histSearch}
              onChange={(e) => setHistSearch(e.target.value)}
              placeholder="Pesquisar inventário por nº, tipo, responsável ou data..."
              className="flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-4">Nº</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Início</th>
                  <th className="py-3 px-4">Fecho</th>
                  <th className="py-3 px-4 text-right">Quebras</th>
                  <th className="py-3 px-4 text-right">Diferença</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(() => {
                  const filteredHist = history.filter((h) => {
                    const q = histSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      String(h.numero).includes(q) ||
                      h.tipo.toLowerCase().includes(q) ||
                      h.userName.toLowerCase().includes(q) ||
                      h.data_inicio.includes(q) ||
                      (h.data_fim ?? '').includes(q)
                    );
                  });
                  if (filteredHist.length === 0) {
                    return (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-400">
                          Nenhum inventário fechado encontrado.
                        </td>
                      </tr>
                    );
                  }
                  return filteredHist.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 px-4 font-mono-tabular font-bold">#{h.numero}</td>
                    <td className="py-2.5 px-4 capitalize font-semibold">{h.tipo}</td>
                    <td className="py-2.5 px-4">{h.userName}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{h.data_inicio}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{h.data_fim}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">
                      {fmtMt(h.total_quebra_valor)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular">
                      {fmtMt(h.total_dif_valor)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#0984e3]">
                      {fmtMt(h.perda_total_valor)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleOpenDetail(h.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 shadow-xs text-[11px] font-semibold cursor-pointer transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Ver / Imprimir</span>
                      </button>
                    </td>
                  </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* 3 Tabs (Produtos, Cozinha, Bens) */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'produtos', label: 'Produtos (Bar / Bebidas)' },
                { id: 'cozinha', label: 'Cozinha (Pratos / Petiscos)' },
                { id: 'bens', label: 'Bens & Equipamentos' },
              ] as { id: InventarioTipo; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTipo(tab.id)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  tipo === tab.id
                    ? 'bg-[#0984e3] border-[#0984e3] text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-400">
              A carregar inventário...
            </div>
          ) : !openInv ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Não existe nenhum inventário aberto na aba <strong className="capitalize">{tipo}</strong>.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStart()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Play className="w-4 h-4" />
                <span>Iniciar Novo Inventário ({tipo})</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold">
                    Inventário #{openInv.numero} — Aberto em {openInv.data_inicio}
                  </div>
                  <div className="text-xs text-slate-500">
                    {items.length} produto(s) fotografados do sistema para contagem física.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-5 text-xs font-mono-tabular">
                  <div>
                    <span className="text-slate-500">Quebras: </span>
                    <strong>{fmtMt(liveQuebraValor)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Diferença: </span>
                    <strong className={liveDifValor < 0 ? 'text-red-600' : 'text-emerald-600'}>
                      {fmtMt(liveDifValor)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Total: </span>
                    <strong className="text-[#0984e3]">{fmtMt(livePerdaTotal)}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveCounts()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar Contagem</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCloseInventario()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#12427a] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Fechar Inventário</span>
                  </button>
                </div>
              </div>

              {/* Pesquisa na Contagem */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center gap-3">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Pesquisar produto ou categoria na contagem ativa..."
                  className="flex-1 bg-transparent text-xs outline-none"
                />
              </div>

              {/* Counting Table */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                      <th className="py-3 px-4">Produto</th>
                      <th className="py-3 px-4">Categoria</th>
                      <th className="py-3 px-4 text-right">Stock Sistema</th>
                      <th className="py-3 px-4 text-right">Quebras</th>
                      <th className="py-3 px-4 text-center">Contagem Física</th>
                      <th className="py-3 px-4 text-right">Diferença</th>
                      <th className="py-3 px-4 text-right">Valor Dif.</th>
                      <th className="py-3 px-4 text-right">Ajuste Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {items
                      .filter((it) => {
                        const q = invSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          it.pname.toLowerCase().includes(q) ||
                          it.pcategory.toLowerCase().includes(q)
                        );
                      })
                      .map((it) => {
                      const raw = counts[String(it.id)] ?? '';
                      const hasCount = raw.trim() !== '';
                      const qf = hasCount ? Math.max(0, Math.floor(Number(raw))) : null;
                      const dif = qf === null ? 0 : qf - it.qtd_sistema;
                      const valDif = dif * it.custo_unitario;
                      return (
                        <tr key={it.id}>
                          <td className="py-2.5 px-4 font-semibold">{it.pname}</td>
                          <td className="py-2.5 px-4 text-slate-500">{it.pcategory}</td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular">{it.qtd_sistema}</td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-500">
                            {it.qtd_quebra_registada}
                          </td>
                          <td className="py-2 px-4 text-center">
                            <input
                              type="number"
                              min={0}
                              value={raw}
                              onChange={(e) =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [String(it.id)]: e.target.value,
                                }))
                              }
                              placeholder="—"
                              className="w-24 h-8 px-2 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono-tabular text-xs"
                            />
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono-tabular font-bold ${
                              !hasCount
                                ? 'text-slate-400'
                                : dif < 0
                                ? 'text-red-600'
                                : dif > 0
                                ? 'text-emerald-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {!hasCount ? '—' : dif > 0 ? `+${dif}` : dif}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular">
                            {hasCount ? fmtMt(valDif) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {it.diferenca_ajustada !== 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  Ajustado ({it.diferenca_ajustada > 0 ? `+${it.diferenca_ajustada}` : it.diferenca_ajustada})
                                </span>
                              </span>
                            ) : hasCount && dif !== 0 ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleAdjustItem(it)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold text-white cursor-pointer ${
                                  dif > 0
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-red-600 hover:bg-red-700'
                                }`}
                              >
                                {dif > 0 ? 'Lançar Sobra' : 'Dar Baixa'}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Sem ajuste</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
