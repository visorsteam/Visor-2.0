import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CategoryRecord,
  ExpenseCategoryRecord,
  ExpenseRecord,
  FornecedorRecord,
  MesaRecord,
} from '../../types/siva';
import { fmtMt, gestorApi, getMaputoToday } from './api';

export type EntityKind =
  | 'categories'
  | 'fornecedores'
  | 'mesas'
  | 'expense-categories'
  | 'expenses';

interface EntitiesCrudViewProps {
  token: string;
  kind: EntityKind;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, msg: string) => void;
}

export function EntitiesCrudView({ token, kind, onNotify }: EntitiesCrudViewProps) {
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [fornecedores, setFornecedores] = useState<FornecedorRecord[]>([]);
  const [mesas, setMesas] = useState<MesaRecord[]>([]);
  const [expCategories, setExpCategories] = useState<ExpenseCategoryRecord[]>([]);
  const [expenses, setExpenses] = useState<(ExpenseRecord & { category_name: string })[]>([]);
  const [loading, setLoading] = useState(true);

  // Form states
  const [field1, setField1] = useState('');
  const [field2, setField2] = useState('');
  const [field3, setField3] = useState('');
  const [field4, setField4] = useState(getMaputoToday);
  const [fieldPaid, setFieldPaid] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [expStatusFilter, setExpStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');

  const resetForm = useCallback(() => {
    setEditingId(null);
    setField1('');
    setField2('');
    setField3('');
    setField4(getMaputoToday());
    setFieldPaid(false);
    setSearch('');
    setExpStatusFilter('all');
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (kind === 'categories') {
        const res = await gestorApi<{ items: CategoryRecord[] }>('/api/gestor/categories', token);
        setCategories(res.items);
      } else if (kind === 'fornecedores') {
        const res = await gestorApi<{ items: FornecedorRecord[] }>('/api/gestor/fornecedores', token);
        setFornecedores(res.items);
      } else if (kind === 'mesas') {
        const res = await gestorApi<{ items: MesaRecord[] }>('/api/gestor/mesas', token);
        setMesas(res.items);
      } else if (kind === 'expense-categories') {
        const res = await gestorApi<{ items: ExpenseCategoryRecord[] }>('/api/gestor/expense-categories', token);
        setExpCategories(res.items);
      } else {
        const res = await gestorApi<{
          items: (ExpenseRecord & { category_name: string })[];
          categories: ExpenseCategoryRecord[];
        }>('/api/gestor/expenses', token);
        setExpenses(res.items);
        setExpCategories(res.categories);
        if (!field1 && res.categories.length > 0) {
          setField1(String(res.categories[0].id));
        }
      }
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao carregar registos.');
    } finally {
      setLoading(false);
    }
  }, [kind, token, field1, onNotify]);

  useEffect(() => {
    resetForm();
    void loadData();
  }, [kind, resetForm, loadData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (kind === 'categories') {
        if (editingId) {
          await gestorApi(`/api/gestor/categories/${editingId}`, token, {
            method: 'PATCH',
            body: JSON.stringify({ category: field1 }),
          });
        } else {
          await gestorApi('/api/gestor/categories', token, {
            method: 'POST',
            body: JSON.stringify({ category: field1 }),
          });
        }
      } else if (kind === 'fornecedores') {
        if (editingId) {
          await gestorApi(`/api/gestor/fornecedores/${editingId}`, token, {
            method: 'PATCH',
            body: JSON.stringify({ marca: field1, produto: field2 }),
          });
        } else {
          await gestorApi('/api/gestor/fornecedores', token, {
            method: 'POST',
            body: JSON.stringify({ marca: field1, produto: field2 }),
          });
        }
      } else if (kind === 'mesas') {
        if (editingId) {
          await gestorApi(`/api/gestor/mesas/${editingId}`, token, {
            method: 'PATCH',
            body: JSON.stringify({ cod_mesa: field1, descricao: field2 }),
          });
        } else {
          await gestorApi('/api/gestor/mesas', token, {
            method: 'POST',
            body: JSON.stringify({ cod_mesa: field1, descricao: field2 }),
          });
        }
      } else if (kind === 'expense-categories') {
        if (editingId) {
          await gestorApi(`/api/gestor/expense-categories/${editingId}`, token, {
            method: 'PATCH',
            body: JSON.stringify({ name: field1, description: field2 }),
          });
        } else {
          await gestorApi('/api/gestor/expense-categories', token, {
            method: 'POST',
            body: JSON.stringify({ name: field1, description: field2 }),
          });
        }
      } else {
        await gestorApi('/api/gestor/expenses', token, {
          method: 'POST',
          body: JSON.stringify({
            category_id: Number(field1 || expCategories[0]?.id),
            description: field2,
            amount: Number(field3),
            due_date: field4,
            paid: fieldPaid ? 1 : 0,
          }),
        });
      }
      onNotify('success', 'Guardado', 'Registo guardado com sucesso.');
      resetForm();
      await loadData();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao guardar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number, label: string) {
    if (!window.confirm(`Eliminar "${label}"?`)) return;
    try {
      const endpoint =
        kind === 'categories'
          ? `/api/gestor/categories/${id}`
          : kind === 'fornecedores'
          ? `/api/gestor/fornecedores/${id}`
          : kind === 'mesas'
          ? `/api/gestor/mesas/${id}`
          : kind === 'expense-categories'
          ? `/api/gestor/expense-categories/${id}`
          : `/api/gestor/expenses/${id}`;
      await gestorApi(endpoint, token, { method: 'DELETE' });
      onNotify('success', 'Eliminado', `"${label}" removido.`);
      await loadData();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao eliminar.');
    }
  }

  async function handleTogglePaid(expId: number) {
    try {
      await gestorApi(`/api/gestor/expenses/${expId}/toggle-paid`, token, { method: 'POST' });
      onNotify('success', 'Atualizado', 'Estado de pagamento da despesa atualizado.');
      await loadData();
    } catch (err) {
      onNotify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao atualizar estado.');
    }
  }

  const titles: Record<EntityKind, { title: string; subtitle: string }> = {
    categories: {
      title: 'Categorias de Produtos',
      subtitle: 'Organize os grupos do catálogo no Armazém e no POS.',
    },
    fornecedores: {
      title: 'Fornecedores & Marcas',
      subtitle: 'Gestão de fornecedores associados às compras de stock.',
    },
    mesas: {
      title: 'Mesas & Pontos de Atendimento',
      subtitle: 'Configuração de mesas visíveis no Ambiente do Caixa.',
    },
    'expense-categories': {
      title: 'Categorias de Despesas',
      subtitle: 'Classificação de custos operacionais para a DRE financeira.',
    },
    expenses: {
      title: 'Registo de Despesas Operacionais',
      subtitle: 'Lançamento e liquidação de contas a pagar do estabelecimento.',
    },
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          {titles[kind].title}
        </h2>
        <p className="text-xs text-slate-500">{titles[kind].subtitle}</p>
      </div>

      {/* Formulário */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {editingId ? 'Editar Registo' : 'Novo Registo'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-500 hover:text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancelar Edição</span>
            </button>
          )}
        </div>

        {kind === 'categories' && (
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Nome da Categoria
              </label>
              <input
                type="text"
                required
                value={field1}
                onChange={(e) => setField1(e.target.value)}
                placeholder="Ex: Cervejas"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-lg bg-[#0984e3] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{editingId ? 'Atualizar' : 'Adicionar'}</span>
            </button>
          </div>
        )}

        {(kind === 'fornecedores' || kind === 'mesas' || kind === 'expense-categories') && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {kind === 'fornecedores'
                  ? 'Marca / Fornecedor'
                  : kind === 'mesas'
                  ? 'Código da Mesa'
                  : 'Nome da Categoria'}
              </label>
              <input
                type="text"
                required
                value={field1}
                onChange={(e) => setField1(e.target.value)}
                placeholder={kind === 'mesas' ? 'Ex: 21' : ''}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {kind === 'fornecedores'
                  ? 'Tipo de Produto'
                  : kind === 'mesas'
                  ? 'Descrição'
                  : 'Descrição'}
              </label>
              <input
                type="text"
                required={kind === 'fornecedores'}
                value={field2}
                onChange={(e) => setField2(e.target.value)}
                placeholder={kind === 'fornecedores' ? 'Ex: Bebidas' : 'Opcional'}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="h-10 px-5 rounded-lg bg-[#0984e3] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{editingId ? 'Guardar' : 'Registar'}</span>
            </button>
          </div>
        )}

        {kind === 'expenses' && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Categoria
              </label>
              <select
                value={field1}
                onChange={(e) => setField1(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {expCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Descrição da Despesa
              </label>
              <input
                type="text"
                required
                value={field2}
                onChange={(e) => setField2(e.target.value)}
                placeholder="Ex: Energia elétrica do mês"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Valor (MT)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={field3}
                onChange={(e) => setField3(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-tabular"
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Vencimento
                </label>
                <input
                  type="date"
                  required
                  value={field4}
                  onChange={(e) => setField4(e.target.value)}
                  className="w-full h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="self-end h-10 px-4 rounded-lg bg-[#0984e3] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Lançar
              </button>
            </div>
            <label className="md:col-span-5 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={fieldPaid}
                onChange={(e) => setFieldPaid(e.target.checked)}
              />
              <span>Marcar como despesa já paga hoje (entrará na DRE financeira)</span>
            </label>
          </div>
        )}
      </form>

      {/* Barra de pesquisa da página */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              kind === 'categories'
                ? 'Pesquisar categoria...'
                : kind === 'fornecedores'
                ? 'Pesquisar fornecedor ou produto...'
                : kind === 'mesas'
                ? 'Pesquisar código ou descrição da mesa...'
                : kind === 'expense-categories'
                ? 'Pesquisar categoria de despesa...'
                : 'Pesquisar despesa por descrição, categoria ou data...'
            }
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          />
        </div>
        {kind === 'expenses' && (
          <select
            value={expStatusFilter}
            onChange={(e) => setExpStatusFilter(e.target.value as 'all' | 'paid' | 'pending')}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value="all">Todas as Despesas</option>
            <option value="paid">Pagas</option>
            <option value="pending">Pendentes</option>
          </select>
        )}
      </div>

      {/* Tabela */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">A carregar...</div>
        ) : kind === 'categories' ? (
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Categoria</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {categories
                .filter((c) => c.category.toLowerCase().includes(search.trim().toLowerCase()))
                .map((c) => (
                <tr key={c.catid}>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{c.catid}</td>
                  <td className="py-2.5 px-4 font-semibold">{c.category}</td>
                  <td className="py-2.5 px-4 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.catid);
                        setField1(c.category);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.catid, c.category)}
                      className="p-1.5 rounded border border-red-200 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : kind === 'fornecedores' ? (
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Marca / Fornecedor</th>
                <th className="py-3 px-4">Produto Fornecido</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {fornecedores
                .filter((f) => {
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return f.marca.toLowerCase().includes(q) || f.produto.toLowerCase().includes(q);
                })
                .map((f) => (
                <tr key={f.id}>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{f.id}</td>
                  <td className="py-2.5 px-4 font-semibold">{f.marca}</td>
                  <td className="py-2.5 px-4">{f.produto}</td>
                  <td className="py-2.5 px-4 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(f.id);
                        setField1(f.marca);
                        setField2(f.produto);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(f.id, f.marca)}
                      className="p-1.5 rounded border border-red-200 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : kind === 'mesas' ? (
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-4">Descrição</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {mesas
                .filter((m) => {
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    m.cod_mesa.toLowerCase().includes(q) ||
                    m.descricao.toLowerCase().includes(q)
                  );
                })
                .map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 font-mono-tabular font-bold">{m.cod_mesa}</td>
                  <td className="py-2.5 px-4">{m.descricao || `Mesa ${m.cod_mesa}`}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`font-semibold ${
                        m.status === 1
                          ? 'text-red-600'
                          : m.status === 2
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {m.status === 1 ? 'Ocupada' : m.status === 2 ? 'Reservada' : 'Livre'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(m.id);
                        setField1(m.cod_mesa);
                        setField2(m.descricao);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(m.id, `Mesa ${m.cod_mesa}`)}
                      className="p-1.5 rounded border border-red-200 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : kind === 'expense-categories' ? (
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">Nome</th>
                <th className="py-3 px-4">Descrição</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {expCategories
                .filter((c) => {
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    c.name.toLowerCase().includes(q) ||
                    c.description.toLowerCase().includes(q)
                  );
                })
                .map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-semibold">{c.name}</td>
                  <td className="py-2.5 px-4 text-slate-500">{c.description || '—'}</td>
                  <td className="py-2.5 px-4 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setField1(c.name);
                        setField2(c.description);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id, c.name)}
                      className="p-1.5 rounded border border-red-200 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                <th className="py-3 px-4">Categoria</th>
                <th className="py-3 px-4">Descrição</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4">Vencimento</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(() => {
                const filteredExp = expenses.filter((e) => {
                  if (expStatusFilter === 'paid' && e.paid !== 1) return false;
                  if (expStatusFilter === 'pending' && e.paid !== 0) return false;
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    e.description.toLowerCase().includes(q) ||
                    e.category_name.toLowerCase().includes(q) ||
                    e.due_date.includes(q)
                  );
                });
                if (filteredExp.length === 0) {
                  return (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Nenhuma despesa encontrada para os filtros aplicados.
                      </td>
                    </tr>
                  );
                }
                return filteredExp.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-semibold">{e.category_name}</td>
                    <td className="py-2.5 px-4">{e.description}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">
                      {fmtMt(e.amount)}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{e.due_date}</td>
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => void handleTogglePaid(e.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          e.paid === 1
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {e.paid === 1 ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Pago ({e.payment_date})</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3" />
                            <span>Pendente (Marcar Pago)</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(e.id, e.description)}
                        className="p-1.5 rounded border border-red-200 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
