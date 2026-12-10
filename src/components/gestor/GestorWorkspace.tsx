import React, { useCallback, useState } from 'react';
import {
  Archive,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Database,
  DollarSign,
  Download,
  FileSpreadsheet,
  FolderKanban,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  PackageMinus,
  PackagePlus,
  PackageX,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  Shield,
  Sliders,
  Sun,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Utensils,
  Warehouse,
  X,
  XCircle,
} from 'lucide-react';
import type { AuthSessionResponse, SystemOverviewResponse } from '../../types/siva';
import { AccessConsole } from '../AccessConsole';
import { SivaLogo } from '../SivaLogo';
import { gestorApi } from './api';
import { ArmazemStockView } from './ArmazemStockView';
import { EntitiesCrudView } from './EntitiesCrudView';
import { GestorDashboardView } from './GestorDashboardView';
import { InventarioView } from './InventarioView';
import { ProductsCatalogView } from './ProductsCatalogView';
import { ReportsCenterView } from './ReportsCenterView';

type GestorRoute =
  | 'dashboard'
  | 'categories'
  | 'fornecedores'
  | 'mesas'
  | 'expense-categories'
  | 'expenses'
  | 'armazem'
  | 'transfer-history'
  | 'entradas'
  | 'products'
  | 'stock0'
  | 'lucros'
  | 'quebras'
  | 'inventario'
  | 'inventario-history'
  | 'report-diariobar'
  | 'report-periodico'
  | 'report-diario-vendas'
  | 'report-periodico-vendas'
  | 'report-despesas'
  | 'report-financeiro'
  | 'report-fechos'
  | 'report-acesso-user'
  | 'report-devedores'
  | 'system-connection'
  | 'system-users'
  | 'system-license'
  | 'system-company'
  | 'dev-backup';

interface ToastMsg {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

interface GestorWorkspaceProps {
  session: AuthSessionResponse;
  overview: SystemOverviewResponse;
  onRefreshOverview: () => Promise<void>;
  onLogout: () => void;
}

const GESTOR_ROUTE_STORAGE_KEY = 'siva_gestor_route';
const GESTOR_SIDEBAR_STORAGE_KEY = 'siva_gestor_sidebar_collapsed';

export function GestorWorkspace({
  session,
  overview,
  onRefreshOverview,
  onLogout,
}: GestorWorkspaceProps) {
  const [route, setRoute] = useState<GestorRoute>(() => {
    try {
      const saved = sessionStorage.getItem(GESTOR_ROUTE_STORAGE_KEY);
      return (saved as GestorRoute) || 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem(GESTOR_SIDEBAR_STORAGE_KEY) === 'true';
  });
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Accordion groups matching header_c7e32a79.php
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    registos: true,
    stock: true,
    inventario: false,
    relatorios: true,
    sistema: false,
  });

  // Toast messages
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  // Password modal
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  const isAdminOrDev =
    session.user.role === 'admin' || session.user.role === 'dev';

  const notify = useCallback(
    (type: ToastMsg['type'], title: string, message: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  function navigate(target: string) {
    setRoute(target as GestorRoute);
    try {
      sessionStorage.setItem(GESTOR_ROUTE_STORAGE_KEY, target);
    } catch {
      // ignore storage errors
    }
    setSidebarOpen(false);
  }

  function handleToggleSidebar() {
    if (window.innerWidth < 1024) {
      setSidebarOpen((v) => !v);
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(GESTOR_SIDEBAR_STORAGE_KEY, String(next));
      return next;
    });
  }

  function expandGroupFromRail(key: string) {
    setSidebarCollapsed(false);
    localStorage.setItem(GESTOR_SIDEBAR_STORAGE_KEY, 'false');
    setOpenGroups((prev) => ({ ...prev, [key]: true }));
  }

  function toggleGroup(key: string) {
    if (sidebarCollapsed && window.innerWidth >= 1024) {
      expandGroupFromRail(key);
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      notify('error', 'Erro', 'A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('error', 'Erro', 'A confirmação da nova senha não coincide.');
      return;
    }
    setSavingPwd(true);
    try {
      await gestorApi('/api/auth/change-password', session.token, {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwdOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify('success', 'Senha Atualizada', 'A sua senha foi alterada com sucesso.');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : 'Falha ao alterar senha.');
    } finally {
      setSavingPwd(false);
    }
  }

  async function handleDownloadBackup() {
    setDownloadingBackup(true);
    try {
      const res = await fetch('/api/gestor/backup', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao exportar backup.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `siva-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('success', 'Backup Exportado', 'Cópia sanitizada da base de dados descarregada.');
    } catch (err) {
      notify('error', 'Erro no Backup', err instanceof Error ? err.message : 'Falha ao descarregar.');
    } finally {
      setDownloadingBackup(false);
    }
  }

  const navLinkClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-[#0984e3] text-white'
        : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="h-screen overflow-hidden bg-[#f4f7f9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col print:h-auto print:overflow-visible">
        {/* Topbar Uniforme com Sidebar Navy */}
        <header className="shrink-0 z-30 h-14 bg-gradient-to-r from-[#0b264a] to-[#12427a] text-white border-b border-white/10 px-4 lg:px-6 flex items-center justify-between gap-4 shadow-sm print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleSidebar}
              className="p-2 rounded-lg text-white/85 hover:bg-white/10 cursor-pointer transition-colors"
              aria-label={sidebarCollapsed ? 'Expandir menu lateral' : 'Colapsar menu lateral'}
              title={sidebarCollapsed ? 'Expandir menu lateral' : 'Colapsar menu lateral'}
            >
              <Menu className="w-5 h-5 lg:hidden" />
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-5 h-5 hidden lg:block" />
              ) : (
                <PanelLeftClose className="w-5 h-5 hidden lg:block" />
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
            >
              <SivaLogo variant="light" label={overview.empresa.logoLabel} />
              <span className="hidden sm:inline text-xs font-medium text-sky-200/90 truncate">
                · {overview.empresa.nome}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              className="p-2 rounded-lg border border-white/20 text-white/90 hover:bg-white/10 cursor-pointer transition-colors"
              title="Alternar tema"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="max-w-[140px] truncate">{session.user.username}</span>
                <span className="text-[11px] text-sky-200 uppercase">({session.user.role})</span>
                <ChevronDown className="w-3.5 h-3.5 text-sky-200" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xl overflow-hidden z-50">
                  <div className="bg-gradient-to-br from-[#0b264a] to-[#12427a] text-white px-4 py-3">
                    <div className="font-bold text-xs truncate">{session.user.username}</div>
                    <div className="text-[11px] text-sky-200 truncate">
                      {session.user.useremail} · {session.user.role}
                    </div>
                  </div>
                  <div className="p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setPwdOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#0984e3]" />
                      <span>Alterar Senha</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-left cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Terminar Sessão</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 flex min-h-0 overflow-hidden print:overflow-visible">
          {/* Sidebar Fixa com Collapse (não rola com a página) */}
          <aside
            className={`fixed lg:static inset-y-0 left-0 z-40 h-full shrink-0 bg-gradient-to-b from-[#0b264a] to-[#12427a] text-white border-r border-white/10 flex flex-col transition-[width,transform] duration-200 overflow-hidden print:hidden ${
              sidebarOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
            } ${sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64'}`}
          >
            <div className="lg:hidden px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <SivaLogo variant="light" label={overview.empresa.logoLabel} />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1 text-white/70 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className={`flex-1 overflow-y-auto space-y-2 ${sidebarCollapsed ? 'p-2' : 'p-3'}`}>
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                title="Dashboard"
                className={`${navLinkClass(route === 'dashboard')} ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5' : ''
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Dashboard</span>
              </button>

              {/* Registos */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('registos')}
                  title="Registos"
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5 rounded-lg hover:bg-white/10' : 'justify-between px-3 py-2'
                  } text-[11px] font-bold uppercase tracking-wider text-sky-200/80 hover:text-white cursor-pointer`}
                >
                  <span className="flex items-center gap-2">
                    <FolderKanban className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                    <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Registos</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.registos ? 'rotate-180' : ''
                    } ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                  />
                </button>
                {openGroups.registos && !sidebarCollapsed && (
                  <div className="pl-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigate('categories')}
                      className={navLinkClass(route === 'categories')}
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Categorias</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('fornecedores')}
                      className={navLinkClass(route === 'fornecedores')}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Fornecedores</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('mesas')}
                      className={navLinkClass(route === 'mesas')}
                    >
                      <Utensils className="w-3.5 h-3.5" />
                      <span>Mesas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('expense-categories')}
                      className={navLinkClass(route === 'expense-categories')}
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Categorias Despesa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('expenses')}
                      className={navLinkClass(route === 'expenses')}
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Despesas</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Armazém & Stock */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('stock')}
                  title="Armazém & Stock"
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5 rounded-lg hover:bg-white/10' : 'justify-between px-3 py-2'
                  } text-[11px] font-bold uppercase tracking-wider text-sky-200/80 hover:text-white cursor-pointer`}
                >
                  <span className="flex items-center gap-2">
                    <Warehouse className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                    <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Armazém & Stock</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.stock ? 'rotate-180' : ''
                    } ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                  />
                </button>
                {openGroups.stock && !sidebarCollapsed && (
                  <div className="pl-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigate('armazem')}
                      className={navLinkClass(route === 'armazem')}
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Armazém & Transferir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('transfer-history')}
                      className={navLinkClass(route === 'transfer-history')}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Hist. Transferências</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('entradas')}
                      className={navLinkClass(route === 'entradas')}
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>Entradas & Ajustes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('products')}
                      className={navLinkClass(route === 'products')}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Produtos POS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('stock0')}
                      className={navLinkClass(route === 'stock0')}
                    >
                      <PackageMinus className="w-3.5 h-3.5" />
                      <span>Produtos Stock 0</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('lucros')}
                      className={navLinkClass(route === 'lucros')}
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Lucros Produtos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('quebras')}
                      className={navLinkClass(route === 'quebras')}
                    >
                      <PackageX className="w-3.5 h-3.5" />
                      <span>Quebras de Stock</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Inventário */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('inventario')}
                  title="Inventário"
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5 rounded-lg hover:bg-white/10' : 'justify-between px-3 py-2'
                  } text-[11px] font-bold uppercase tracking-wider text-sky-200/80 hover:text-white cursor-pointer`}
                >
                  <span className="flex items-center gap-2">
                    <ClipboardCheck className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                    <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Inventário</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.inventario ? 'rotate-180' : ''
                    } ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                  />
                </button>
                {openGroups.inventario && !sidebarCollapsed && (
                  <div className="pl-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigate('inventario')}
                      className={navLinkClass(route === 'inventario')}
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Fazer Inventário</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('inventario-history')}
                      className={navLinkClass(route === 'inventario-history')}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Relatórios Inventário</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Relatórios */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('relatorios')}
                  title="Relatórios"
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5 rounded-lg hover:bg-white/10' : 'justify-between px-3 py-2'
                  } text-[11px] font-bold uppercase tracking-wider text-sky-200/80 hover:text-white cursor-pointer`}
                >
                  <span className="flex items-center gap-2">
                    <BarChart3 className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                    <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Relatórios</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.relatorios ? 'rotate-180' : ''
                    } ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                  />
                </button>
                {openGroups.relatorios && !sidebarCollapsed && (
                  <div className="pl-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigate('report-diariobar')}
                      className={navLinkClass(route === 'report-diariobar')}
                    >
                      <span>Movimentos Diários</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-periodico')}
                      className={navLinkClass(route === 'report-periodico')}
                    >
                      <span>Movimentos Periódicos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-diario-vendas')}
                      className={navLinkClass(route === 'report-diario-vendas')}
                    >
                      <span>Vendas Diárias</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-periodico-vendas')}
                      className={navLinkClass(route === 'report-periodico-vendas')}
                    >
                      <span>Vendas Periódicas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-despesas')}
                      className={navLinkClass(route === 'report-despesas')}
                    >
                      <span>Relatório Despesas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-financeiro')}
                      className={navLinkClass(route === 'report-financeiro')}
                    >
                      <span>Financeiro (DRE)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-fechos')}
                      className={navLinkClass(route === 'report-fechos')}
                    >
                      <span>Fechos de Caixa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-acesso-user')}
                      className={navLinkClass(route === 'report-acesso-user')}
                    >
                      <span>Acesso por Usuário</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('report-devedores')}
                      className={navLinkClass(route === 'report-devedores')}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Devedores</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Sistema & Acesso (exclusivo Admin/Dev — nunca visível ao Gestor) */}
              {isAdminOrDev && (
                <div>
                  <button
                    type="button"
                    onClick={() => toggleGroup('sistema')}
                    title="Sistema & Acesso"
                    className={`w-full flex items-center ${
                      sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5 rounded-lg hover:bg-white/10' : 'justify-between px-3 py-2'
                    } text-[11px] font-bold uppercase tracking-wider text-sky-200/80 hover:text-white cursor-pointer`}
                  >
                    <span className="flex items-center gap-2">
                      <Settings className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                      <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Sistema & Acesso</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        openGroups.sistema ? 'rotate-180' : ''
                      } ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                    />
                  </button>
                  {openGroups.sistema && !sidebarCollapsed && (
                    <div className="pl-2 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => navigate('system-connection')}
                        className={navLinkClass(route === 'system-connection')}
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>Conexão & Tabelas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('system-users')}
                        className={navLinkClass(route === 'system-users')}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Utilizadores</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('system-license')}
                        className={navLinkClass(route === 'system-license')}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Licenciamento</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('system-company')}
                        className={navLinkClass(route === 'system-company')}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Empresa & Modo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('dev-backup')}
                        className={navLinkClass(route === 'dev-backup')}
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>Painel Dev & Backup</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </nav>

            <div className="p-3 border-t border-white/10 text-[11px] text-sky-200/75">
              {sidebarCollapsed ? (
                <button
                  type="button"
                  onClick={handleToggleSidebar}
                  title="Expandir menu lateral"
                  className="hidden lg:flex w-full items-center justify-center p-1.5 rounded-lg text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              ) : (
                <div className="truncate">
                  NUIT {overview.empresa.nuit} · {overview.empresa.address}
                </div>
              )}
            </div>
          </aside>

          {/* Main Workspace com scroll independente */}
          <main className="flex-1 min-w-0 h-full overflow-y-auto print:h-auto print:overflow-visible">
            <div className="pt-3 px-4 pb-6 lg:pt-3.5 lg:px-7 lg:pb-7 max-w-[1400px] w-full mx-auto">
            {(route === 'dashboard' ||
              (!isAdminOrDev &&
                (route === 'system-connection' ||
                  route === 'system-users' ||
                  route === 'system-license' ||
                  route === 'system-company' ||
                  route === 'dev-backup'))) && (
              <GestorDashboardView token={session.token} onNavigate={navigate} />
            )}

            {(route === 'categories' ||
              route === 'fornecedores' ||
              route === 'mesas' ||
              route === 'expense-categories' ||
              route === 'expenses') && (
              <EntitiesCrudView token={session.token} kind={route} onNotify={notify} />
            )}

            {(route === 'armazem' || route === 'transfer-history' || route === 'entradas') && (
              <ArmazemStockView token={session.token} mode={route} onNotify={notify} />
            )}

            {route === 'products' && (
              <ProductsCatalogView token={session.token} mode="all" onNotify={notify} />
            )}
            {route === 'stock0' && (
              <ProductsCatalogView token={session.token} mode="zero" onNotify={notify} />
            )}
            {route === 'lucros' && (
              <ProductsCatalogView token={session.token} mode="lucros" onNotify={notify} />
            )}
            {route === 'quebras' && (
              <ProductsCatalogView token={session.token} mode="quebras" onNotify={notify} />
            )}

            {route === 'inventario' && (
              <InventarioView token={session.token} initialView="active" onNotify={notify} />
            )}
            {route === 'inventario-history' && (
              <InventarioView token={session.token} initialView="history" onNotify={notify} />
            )}

            {route === 'report-diariobar' && (
              <ReportsCenterView token={session.token} kind="diariobar" onNotify={notify} />
            )}
            {route === 'report-periodico' && (
              <ReportsCenterView token={session.token} kind="periodico" onNotify={notify} />
            )}
            {route === 'report-diario-vendas' && (
              <ReportsCenterView token={session.token} kind="diario-vendas" onNotify={notify} />
            )}
            {route === 'report-periodico-vendas' && (
              <ReportsCenterView token={session.token} kind="periodico-vendas" onNotify={notify} />
            )}
            {route === 'report-despesas' && (
              <ReportsCenterView token={session.token} kind="despesas" onNotify={notify} />
            )}
            {route === 'report-financeiro' && (
              <ReportsCenterView token={session.token} kind="financeiro" onNotify={notify} />
            )}
            {route === 'report-fechos' && (
              <ReportsCenterView token={session.token} kind="fechos" onNotify={notify} />
            )}
            {route === 'report-acesso-user' && (
              <ReportsCenterView token={session.token} kind="acesso-user" onNotify={notify} />
            )}
            {route === 'report-devedores' && (
              <ReportsCenterView token={session.token} kind="devedores" onNotify={notify} />
            )}

            {isAdminOrDev &&
              (route === 'system-connection' ||
                route === 'system-users' ||
                route === 'system-license' ||
                route === 'system-company') && (
                <AccessConsole
                  key={route}
                  embedded
                  initialTab={
                    route === 'system-users'
                      ? 'users'
                      : route === 'system-license'
                      ? 'license'
                      : route === 'system-company'
                      ? 'company'
                      : 'connection'
                  }
                  session={session}
                  overview={overview}
                  onRefreshOverview={onRefreshOverview}
                  onLogout={onLogout}
                />
              )}

            {route === 'dev-backup' && isAdminOrDev && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold">
                    Painel de Desenvolvimento & Backup
                  </h2>
                  <p className="text-xs text-slate-500">
                    Exportação sanitizada da base de dados (sem hashes de senhas ou segredos) e diagnóstico do servidor.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-lg bg-sky-50 text-[#0984e3]">
                        <Download className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm">Backup Completo (JSON Sanitizado)</h3>
                        <p className="text-xs text-slate-500">
                          Inclui produtos, armazém, faturas, entradas, transferências, despesas e inventários.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingBackup}
                      onClick={() => void handleDownloadBackup()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#12427a] hover:bg-[#0d325e] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {downloadingBackup ? 'A preparar exportação...' : 'Descarregar Backup JSON'}
                      </span>
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2 text-xs">
                    <h3 className="font-bold text-sm mb-2">Resumo da Instância</h3>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Empresa</span>
                      <span className="font-semibold">{overview.empresa.nome}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Modo Negócio</span>
                      <span className="font-semibold">Modo {overview.empresa.businessMode}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Licença</span>
                      <span className="font-semibold">
                        {overview.license.valid
                          ? `Ativa (${overview.license.daysRemaining} dias)`
                          : 'Expirada / Inválida'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">Tabelas Mapeadas</span>
                      <span className="font-mono-tabular font-semibold">{overview.tables.length}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            </div>
          </main>
        </div>

        {/* Toasts */}
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none px-4 print:hidden">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg flex items-start gap-2.5 text-xs ${
                t.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : t.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              )}
              <div>
                <div className="font-bold">{t.title}</div>
                <div>{t.message}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Modal Alterar Senha */}
        {pwdOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base">Alterar Minha Senha</h3>
                <button
                  type="button"
                  onClick={() => setPwdOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Senha Atual</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Nova Senha</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Confirmar Nova Senha</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPwdOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingPwd}
                    className="px-4 py-2 rounded-lg bg-[#0984e3] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    Guardar Senha
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
