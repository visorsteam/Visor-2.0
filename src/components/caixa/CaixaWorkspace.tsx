import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronDown,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingCart,
  Sliders,
  UserCircle,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AttendantPrefs,
  AuthSessionResponse,
  CaixaDashboardResponse,
  EmpresaInfo,
  ReceiptPayload,
} from '../../types/siva';
import { SivaLogo } from '../SivaLogo';
import { AbrirFecharCaixaView } from './AbrirFecharCaixaView';
import { AjusteStockView } from './AjusteStockView';
import { caixaApi } from './api';
import { DevedoresView } from './DevedoresView';
import { DiarioView } from './DiarioView';
import { MesasView } from './MesasView';
import { OrderBuilderView, type OrderMode } from './OrderBuilderView';
import { PaymentView } from './PaymentView';
import { ReceiptView } from './ReceiptView';

type CaixaRoute =
  | { view: 'mesas' }
  | { view: 'caixa' }
  | { view: 'ajuste' }
    | {
      view: 'order';
      mode: OrderMode;
      codMesa: string;
      clientName: string;
      invoiceId?: number;
    }
  | { view: 'diario' }
  | { view: 'devedores'; liquidateInvoiceId?: number | null }
  | { view: 'receipt'; receipt: ReceiptPayload };

interface ToastMsg {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

interface CaixaWorkspaceProps {
  session: AuthSessionResponse;
  empresa: EmpresaInfo;
  onLogout: () => void;
}

const CAIXA_ROUTE_STORAGE_KEY = 'siva_caixa_route';
const CAIXA_SIDEBAR_STORAGE_KEY = 'siva_caixa_sidebar_collapsed';

function loadInitialCaixaRoute(): CaixaRoute {
  try {
    const raw = sessionStorage.getItem(CAIXA_ROUTE_STORAGE_KEY);
    if (!raw) return { view: 'mesas' };
    const parsed = JSON.parse(raw) as { view?: string } | null;
    if (!parsed || typeof parsed.view !== 'string' || parsed.view === 'receipt' || parsed.view === 'pagar') {
      return { view: 'mesas' };
    }
    return parsed as CaixaRoute;
  } catch {
    return { view: 'mesas' };
  }
}

export function CaixaWorkspace({
  session,
  empresa,
  onLogout,
}: CaixaWorkspaceProps) {
  const [route, setRoute] = useState<CaixaRoute>(loadInitialCaixaRoute);
  const [dashboard, setDashboard] = useState<CaixaDashboardResponse | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    const initialRoute = loadInitialCaixaRoute();
    if (initialRoute.view === 'mesas') {
      return true;
    }
    const stored = localStorage.getItem(CAIXA_SIDEBAR_STORAGE_KEY);
    return stored === null ? true : stored === 'true';
  });
  const [reportsExpanded, setReportsExpanded] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [paymentOverlay, setPaymentOverlay] = useState<{
    invoiceId: number;
    codMesa: string;
  } | null>(null);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  // Modal Configurações do Atendente (config_atendente.php)
  const [prefsModalOpen, setPrefsModalOpen] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<AttendantPrefs>({
    theme: 'light',
    auto_refresh: 15,
    default_filter: 'all',
    comfort_scale: 'normal',
    default_unit: 'un',
    sound_feedback: 1,
    confirm_remove: 0,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Modal Alterar Senha (changepassword.php)
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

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

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await caixaApi<CaixaDashboardResponse>(
        '/api/caixa/dashboard',
        session.token
      );
      setDashboard(data);
      setDraftPrefs(data.prefs);
    } catch (err) {
      notify(
        'error',
        'Erro de Ligação',
        err instanceof Error ? err.message : 'Não foi possível atualizar o painel.'
      );
    } finally {
      setLoadingDash(false);
    }
  }, [session.token, notify]);

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  useEffect(() => {
    try {
      if (route.view !== 'receipt') {
        sessionStorage.setItem(CAIXA_ROUTE_STORAGE_KEY, JSON.stringify(route));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [route]);

  useEffect(() => {
    if (!paymentOverlay) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPaymentOverlay(null);
        void refreshDashboard();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paymentOverlay, refreshDashboard]);

  function navigateToMesas() {
    setPaymentOverlay(null);
    setSidebarCollapsed(true);
    localStorage.setItem(CAIXA_SIDEBAR_STORAGE_KEY, 'true');
    setRoute({ view: 'mesas' });
    setSidebarOpen(false);
  }

  function handleToggleSidebar() {
    if (window.innerWidth < 1024) {
      setSidebarOpen((s) => !s);
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(CAIXA_SIDEBAR_STORAGE_KEY, String(next));
      return next;
    });
  }

  async function handleLaunchBalcao() {
    if (!dashboard?.caixaAberto) {
      notify('warning', 'Caixa Fechado', 'Abra um caixa antes de iniciar pedidos no balcão.');
      setRoute({ view: 'caixa' });
      setSidebarOpen(false);
      return;
    }
    try {
      const resp = await caixaApi<{ codMesa: string; clientName: string }>(
        '/api/caixa/balcao',
        session.token,
        { method: 'POST' }
      );
      setRoute({
        view: 'order',
        mode: 'create',
        codMesa: resp.codMesa,
        clientName: resp.clientName,
      });
      setSidebarOpen(false);
    } catch (err) {
      notify(
        'error',
        'Erro ao Abrir Balcão',
        err instanceof Error ? err.message : 'Falha ao iniciar venda ao balcão.'
      );
    }
  }

  async function handleOpenPreConta(invoiceId: number) {
    try {
      const res = await caixaApi<{ receipt: ReceiptPayload }>(
        `/api/caixa/receipt/${invoiceId}?kind=conta`,
        session.token
      );
      setRoute({ view: 'receipt', receipt: res.receipt });
    } catch (err) {
      notify(
        'error',
        'Erro ao Abrir Pré-Conta',
        err instanceof Error ? err.message : 'Falha ao carregar conta da mesa.'
      );
    }
  }

  async function handleSavePrefs(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await caixaApi<{ prefs: AttendantPrefs }>('/api/caixa/prefs', session.token, {
        method: 'PUT',
        body: JSON.stringify({ prefs: draftPrefs }),
      });
      setDashboard((prev) => (prev ? { ...prev, prefs: res.prefs } : prev));
      setPrefsModalOpen(false);
      notify('success', 'Configurações Guardadas', 'As suas preferências foram aplicadas.');
    } catch (err) {
      notify(
        'error',
        'Erro ao Guardar',
        err instanceof Error ? err.message : 'Falha ao atualizar preferências.'
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleResetPrefs() {
    setSavingPrefs(true);
    try {
      const res = await caixaApi<{ prefs: AttendantPrefs }>('/api/caixa/prefs', session.token, {
        method: 'PUT',
        body: JSON.stringify({ action: 'reset' }),
      });
      setDraftPrefs(res.prefs);
      setDashboard((prev) => (prev ? { ...prev, prefs: res.prefs } : prev));
      notify('info', 'Preferências Repostas', 'Restauradas para o padrão do SiVA.');
    } catch (err) {
      notify(
        'error',
        'Erro',
        err instanceof Error ? err.message : 'Não foi possível repor preferências.'
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      notify('warning', 'Senha Curta', 'A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('warning', 'Confirmação Inválida', 'A confirmação da nova senha não coincide.');
      return;
    }
    setSavingPwd(true);
    try {
      await caixaApi('/api/auth/change-password', session.token, {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdModalOpen(false);
      notify('success', 'Senha Alterada', 'A sua senha de acesso foi atualizada.');
    } catch (err) {
      notify(
        'error',
        'Erro ao Alterar Senha',
        err instanceof Error ? err.message : 'Senha atual incorreta.'
      );
    } finally {
      setSavingPwd(false);
    }
  }

  const prefs = dashboard?.prefs ?? draftPrefs;
  const isDark = prefs.theme === 'dark';
  const isLarge = prefs.comfort_scale === 'large';

  function requireOpenCaixaOrRedirect(next: CaixaRoute) {
    if (!dashboard?.caixaAberto) {
      notify('warning', 'Caixa Fechado', 'Abra um caixa antes de realizar esta operação.');
      setRoute({ view: 'caixa' });
      return;
    }
    setRoute(next);
  }

  return (
    <div className={`${isDark ? 'dark' : ''} ${isLarge ? 'text-[15.5px]' : ''}`}>
      <div className="h-screen overflow-hidden bg-[#eef2f7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col print:h-auto print:overflow-visible">
        {/* Top Navbar Fixo */}
        <header className="no-print shrink-0 z-30 h-14 bg-gradient-to-r from-[#0b264a] to-[#12427a] text-white border-b border-white/10 px-4 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleSidebar}
              className="p-2 rounded-lg hover:bg-white/10 text-white/90 hover:text-white cursor-pointer transition-colors"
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
              onClick={navigateToMesas}
              className="flex items-center gap-2.5 cursor-pointer text-left"
            >
              <SivaLogo variant="light" label={empresa.logoLabel} />
              <span className="hidden sm:inline text-xs text-white/75 font-medium truncate">
                · {empresa.nome}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setRoute({ view: 'caixa' })}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                dashboard?.caixaAberto
                  ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">
                {dashboard?.caixaAberto
                  ? `Caixa #${dashboard.caixaAberto.id} · ${dashboard.dataCaixa}`
                  : 'Caixa Fechado'}
              </span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-white/10 text-sm font-medium cursor-pointer"
              >
                <UserCircle className="w-4 h-4" />
                <span className="hidden sm:inline truncate max-w-[160px]">
                  {session.user.username}
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xl overflow-hidden z-40">
                  <div className="bg-gradient-to-br from-[#0b264a] to-[#12427a] text-white px-4 py-3">
                    <div className="font-display font-bold text-sm truncate">
                      {session.user.username}
                    </div>
                    <div className="text-xs text-white/75">
                      {session.user.role} · {empresa.nome}
                    </div>
                  </div>
                  <div className="p-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setPwdModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <Lock className="w-4 h-4 text-slate-500" />
                      <span>Alterar Senha</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Terminar Sessão</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 flex min-h-0 overflow-hidden print:overflow-visible">
          {/* Sidebar Esquerda Fixa com Collapse persistente (cabecalho_user.php) */}
          <aside
            className={`no-print ${
              sidebarOpen ? 'fixed inset-y-14 left-0 z-30 flex w-60' : 'hidden lg:flex'
            } ${
              sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-60'
            } h-full shrink-0 bg-gradient-to-b from-[#0b264a] to-[#091f3d] text-slate-200 flex-col justify-between border-r border-white/10 transition-[width] duration-200 overflow-hidden`}
          >
            <nav
              className={`flex-1 overflow-y-auto space-y-1 ${sidebarCollapsed ? 'p-2' : 'p-3'}`}
              aria-label="Menu do Caixa"
            >
              <button
                type="button"
                onClick={navigateToMesas}
                title="Mesas"
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  route.view === 'mesas'
                    ? 'bg-[#0984e3] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Mesas</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRoute({ view: 'caixa' });
                  setSidebarOpen(false);
                }}
                title="Caixa"
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  route.view === 'caixa'
                    ? 'bg-[#0984e3] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Caixa</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRoute({ view: 'ajuste' });
                  setSidebarOpen(false);
                }}
                title="Ajuste"
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  route.view === 'ajuste'
                    ? 'bg-[#0984e3] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Sliders className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Ajuste</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLaunchBalcao()}
                title="Balcão"
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  route.view === 'order' && route.codMesa === '55'
                    ? 'bg-[#0984e3] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Balcão</span>
              </button>

              {/* Submenu Relatório */}
              <div className="pt-1">
                {!sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setReportsExpanded((r) => !r)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-3">
                      <BarChart3 className="w-4 h-4 shrink-0" />
                      <span>Relatório</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        reportsExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}

                {(reportsExpanded || sidebarCollapsed) && (
                  <div
                    className={
                      sidebarCollapsed
                        ? 'space-y-1 border-t border-white/10 pt-1.5 mt-1'
                        : 'mt-1 ml-4 pl-3 border-l border-white/15 space-y-1'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRoute({ view: 'diario' });
                        setSidebarOpen(false);
                      }}
                      title="Relatório Diário"
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5' : 'px-3 py-2'
                      } gap-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        route.view === 'diario'
                          ? 'bg-[#0984e3] text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Calendar className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                      <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Diário</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRoute({ view: 'devedores', liquidateInvoiceId: null });
                        setSidebarOpen(false);
                      }}
                      title="Devedores"
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'lg:justify-center lg:px-0 py-2.5' : 'px-3 py-2'
                      } gap-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        route.view === 'devedores'
                          ? 'bg-[#0984e3] text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <BookOpen className={sidebarCollapsed ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
                      <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Devedores</span>
                    </button>
                  </div>
                )}
              </div>
            </nav>

            <div className={`${sidebarCollapsed ? 'p-2' : 'p-3'} border-t border-white/10 space-y-1`}>
              <button
                type="button"
                onClick={() => setPrefsModalOpen(true)}
                title="Configurações"
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap`}
              >
                <Settings className="w-4 h-4 text-cyan-300 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Configurações</span>
              </button>
            </div>
          </aside>

          {/* Conteúdo Principal com scroll independente */}
          <main className="flex-1 min-w-0 h-full overflow-y-auto print:h-auto print:overflow-visible">
            <div
              className={
                route.view === 'order'
                  ? 'pt-2.5 px-4 pb-5 lg:pt-3 lg:pb-6 lg:pl-6 lg:pr-4 w-full max-w-none'
                  : 'pt-3 px-5 pb-6 lg:pt-3.5 lg:pb-7 lg:px-7 max-w-[1400px] w-full mx-auto'
              }
            >
            {loadingDash || !dashboard ? (
              <div className="space-y-4">
                <div className="h-8 w-56 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse"
                    />
                  ))}
                </div>
              </div>
            ) : route.view === 'mesas' ? (
              <MesasView
                token={session.token}
                dashboard={dashboard}
                onRefresh={refreshDashboard}
                onOpenAbrirCaixa={() => setRoute({ view: 'caixa' })}
                onStartOrderCreated={(codMesa, clientName) =>
                  requireOpenCaixaOrRedirect({
                    view: 'order',
                    mode: 'create',
                    codMesa,
                    clientName,
                  })
                }
                onLaunchBalcao={handleLaunchBalcao}
                onOpenAddOrder={(invoiceId, codMesa) =>
                  requireOpenCaixaOrRedirect({
                    view: 'order',
                    mode: 'add',
                    codMesa,
                    clientName: '',
                    invoiceId,
                  })
                }
                onOpenEditOrder={(invoiceId) =>
                  requireOpenCaixaOrRedirect({
                    view: 'order',
                    mode: 'edit',
                    codMesa: '',
                    clientName: '',
                    invoiceId,
                  })
                }
                onOpenPay={(invoiceId, codMesa) => {
                  if (!dashboard?.caixaAberto) {
                    notify('warning', 'Caixa Fechado', 'Abra um caixa antes de realizar esta operação.');
                    setRoute({ view: 'caixa' });
                    return;
                  }
                  setPaymentOverlay({ invoiceId, codMesa });
                }}
                onOpenPreConta={(invoiceId) => void handleOpenPreConta(invoiceId)}
                onNotify={notify}
              />
            ) : route.view === 'caixa' ? (
              <AbrirFecharCaixaView
                token={session.token}
                operatorName={session.user.username}
                onCaixaChanged={refreshDashboard}
                onFechoComplete={(receipt) => setRoute({ view: 'receipt', receipt })}
                onGoMesas={navigateToMesas}
                onNotify={notify}
              />
            ) : route.view === 'order' ? (
              <OrderBuilderView
                token={session.token}
                mode={route.mode}
                codMesa={route.codMesa}
                clientName={route.clientName}
                invoiceId={route.invoiceId}
                dataCaixa={dashboard.dataCaixa}
                prefs={prefs}
                onCancel={() => {
                  void refreshDashboard();
                  navigateToMesas();
                }}
                onSavedToMesas={(msg) => {
                  notify('success', 'Pedido Registado', msg);
                  void refreshDashboard();
                  navigateToMesas();
                }}
                onSavedToPay={(invoiceId, codMesa, msg) => {
                  notify('success', 'Pedido Pronto', msg);
                  void refreshDashboard();
                  if (route.view === 'order' && route.mode === 'create') {
                    setRoute({
                      view: 'order',
                      mode: 'edit',
                      codMesa,
                      clientName: route.clientName,
                      invoiceId,
                    });
                  }
                  setPaymentOverlay({ invoiceId, codMesa });
                }}
                onNotify={notify}
              />
            ) : route.view === 'receipt' ? (
              <ReceiptView
                receipt={route.receipt}
                onBackToMesas={() => {
                  void refreshDashboard();
                  navigateToMesas();
                }}
              />
            ) : route.view === 'diario' ? (
              <DiarioView
                token={session.token}
                userRole={session.user.role}
                defaultDate={dashboard.dataCaixa}
                onOpenReceipt={(receipt) => setRoute({ view: 'receipt', receipt })}
                onOpenLiquidateDebt={(invId) =>
                  setRoute({ view: 'devedores', liquidateInvoiceId: invId })
                }
                onNotify={notify}
              />
            ) : route.view === 'devedores' ? (
              <DevedoresView
                token={session.token}
                initialLiquidateInvoiceId={route.liquidateInvoiceId}
                onClearInitialLiquidate={() =>
                  setRoute((prev) =>
                    prev.view === 'devedores' ? { ...prev, liquidateInvoiceId: null } : prev
                  )
                }
                onOpenReceipt={(receipt) => setRoute({ view: 'receipt', receipt })}
                onNotify={notify}
              />
            ) : (
              <AjusteStockView token={session.token} onNotify={notify} />
            )}
            </div>
          </main>
        </div>

        {/* Menu Suspenso Flutuante de Pagamento da Conta */}
        {paymentOverlay && (
          <div
            className="no-print fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center p-3 sm:p-5 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Pagamento da Conta"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setPaymentOverlay(null);
                void refreshDashboard();
              }
            }}
          >
            <div className="w-full max-w-5xl my-2 sm:my-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#f4f7fb] dark:bg-slate-900 shadow-[0_28px_80px_-15px_rgba(11,38,74,0.55)] overflow-hidden">
              <PaymentView
                token={session.token}
                invoiceId={paymentOverlay.invoiceId}
                isOverlay
                onBack={() => {
                  setPaymentOverlay(null);
                  void refreshDashboard();
                }}
                onPaymentSuccess={(receipt, msg) => {
                  setPaymentOverlay(null);
                  notify('success', 'Operação Concluída', msg);
                  void refreshDashboard();
                  setRoute({ view: 'receipt', receipt });
                }}
                onNotify={notify}
              />
            </div>
          </div>
        )}

        {/* Notificações Toast */}
        {toasts.length > 0 && (
          <div className="no-print fixed top-16 right-4 z-50 space-y-2.5 w-[min(390px,calc(100vw-2rem))]">
            {toasts.map((t) => (
              <div
                key={t.id}
                role={t.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl border p-3.5 shadow-lg flex items-start gap-3 bg-white dark:bg-slate-900 ${
                  t.type === 'success'
                    ? 'border-emerald-300 dark:border-emerald-800'
                    : t.type === 'error'
                    ? 'border-red-300 dark:border-red-800'
                    : t.type === 'warning'
                    ? 'border-amber-300 dark:border-amber-800'
                    : 'border-sky-300 dark:border-sky-800'
                }`}
              >
                {t.type === 'error' ? (
                  <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      t.type === 'success'
                        ? 'text-emerald-600'
                        : t.type === 'warning'
                        ? 'text-amber-600'
                        : 'text-sky-600'
                    }`}
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {t.title}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {t.message}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Modal Configurações do Atendente (config_atendente.php) */}
        {prefsModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <form
              onSubmit={handleSavePrefs}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-3.5 flex items-center justify-between">
                <h3 className="font-display text-base font-bold inline-flex items-center gap-2">
                  <Settings className="w-4 h-4 text-cyan-300" />
                  <span>Configurações do Atendente</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setPrefsModalOpen(false)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-sm divide-y divide-slate-100 dark:divide-slate-800">
                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Tema Global</span>
                  <select
                    value={draftPrefs.theme}
                    onChange={(e) =>
                      setDraftPrefs({ ...draftPrefs, theme: e.target.value as 'light' | 'dark' })
                    }
                    className="h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="light">Modo Claro</option>
                    <option value="dark">Modo Escuro</option>
                  </select>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Escala do Texto</span>
                  <select
                    value={draftPrefs.comfort_scale}
                    onChange={(e) =>
                      setDraftPrefs({
                        ...draftPrefs,
                        comfort_scale: e.target.value as 'normal' | 'large',
                      })
                    }
                    className="h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="normal">Normal</option>
                    <option value="large">Ampliado</option>
                  </select>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Auto-Atualização Mesas</span>
                  <select
                    value={draftPrefs.auto_refresh}
                    onChange={(e) =>
                      setDraftPrefs({
                        ...draftPrefs,
                        auto_refresh: Number(e.target.value) as 0 | 15 | 30 | 60,
                      })
                    }
                    className="h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value={15}>15 segundos</option>
                    <option value={30}>30 segundos</option>
                    <option value={60}>60 segundos</option>
                    <option value={0}>Desativado</option>
                  </select>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Filtro Inicial</span>
                  <select
                    value={draftPrefs.default_filter}
                    onChange={(e) =>
                      setDraftPrefs({
                        ...draftPrefs,
                        default_filter: e.target.value as 'all' | '1' | '0',
                      })
                    }
                    className="h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="all">Todas</option>
                    <option value="1">A Pagar</option>
                    <option value="0">Livres</option>
                  </select>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Unidade Padrão</span>
                  <select
                    value={draftPrefs.default_unit}
                    onChange={(e) =>
                      setDraftPrefs({
                        ...draftPrefs,
                        default_unit: e.target.value as 'un' | 'kg',
                      })
                    }
                    className="h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="un">Unidade (un)</option>
                    <option value="kg">Quilograma (kg)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Som ao Adicionar</span>
                  <input
                    type="checkbox"
                    checked={draftPrefs.sound_feedback === 1}
                    onChange={(e) =>
                      setDraftPrefs({ ...draftPrefs, sound_feedback: e.target.checked ? 1 : 0 })
                    }
                    className="h-4 w-4"
                  />
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-medium">Confirmar Remoção de Item</span>
                  <input
                    type="checkbox"
                    checked={draftPrefs.confirm_remove === 1}
                    onChange={(e) =>
                      setDraftPrefs({ ...draftPrefs, confirm_remove: e.target.checked ? 1 : 0 })
                    }
                    className="h-4 w-4"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={() => void handleResetPrefs()}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  Repor Padrão
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPrefsModalOpen(false)}
                    className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Fechar
                  </button>
                  <button
                    type="submit"
                    disabled={savingPrefs}
                    className="h-9 px-4 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingPrefs ? 'A guardar...' : 'Guardar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* Modal Alterar Senha (changepassword.php) */}
        {pwdModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <form
              onSubmit={handleChangePassword}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div className="bg-gradient-to-r from-[#0b264a] to-[#144b8f] text-white px-5 py-3.5 flex items-center justify-between">
                <h3 className="font-display text-base font-bold">Alterar Senha do Operador</h3>
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Senha Atual
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nova Senha (mín. 6 caracteres)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Confirmar Nova Senha
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="h-9 px-4 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingPwd ? 'A guardar...' : 'Atualizar Senha'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
