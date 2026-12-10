import React, { useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AuthSessionResponse,
  BusinessMode,
  ConnectionDriver,
  LicenseGenerateResponse,
  SystemOverviewResponse,
  UserRole,
} from '../types/siva';
import { PrintReportModal, type PrintReportPayload } from './PrintReportModal';
import { SivaLogo } from './SivaLogo';

export type ConsoleTab = 'connection' | 'users' | 'license' | 'company' | 'session';

interface AccessConsoleProps {
  session: AuthSessionResponse;
  overview: SystemOverviewResponse;
  onRefreshOverview: () => Promise<void>;
  onLogout: () => void;
  embedded?: boolean;
  initialTab?: ConsoleTab;
}

const ROLE_OPTIONS: UserRole[] = ['admin', 'dev', 'gestor', 'Caixa', 'Balconista'];

function getMaputoPlusMonths(months: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Maputo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [yStr, mStr, dStr] = today.split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const day = Number(dStr);
  const totalMonths = monthIndex + months;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const dd = String(Math.min(day, maxDay)).padStart(2, '0');
  const mm = String(targetMonth + 1).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export function AccessConsole({
  session,
  overview,
  onRefreshOverview,
  onLogout,
  embedded = false,
  initialTab,
}: AccessConsoleProps) {
  const isAdminOrDev =
    session.user.role === 'admin' || session.user.role === 'dev';

  const availableTabs = useMemo(() => {
    const tabs: { id: ConsoleTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [];
    if (isAdminOrDev) {
      tabs.push({ id: 'connection', label: 'Conexão e Dados', icon: Database });
      tabs.push({ id: 'users', label: 'Utilizadores', icon: Users });
      tabs.push({ id: 'license', label: 'Licenciamento', icon: KeyRound });
      tabs.push({ id: 'company', label: 'Empresa e Sistema', icon: Building2 });
    }
    tabs.push({ id: 'session', label: 'Sessão e Senha', icon: Shield });
    return tabs;
  }, [isAdminOrDev]);

  const [activeTab, setActiveTab] = useState<ConsoleTab>(() => {
    if (initialTab && availableTabs.some((t) => t.id === initialTab)) {
      return initialTab;
    }
    return isAdminOrDev ? 'connection' : 'session';
  });

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Connection form state
  const [driver, setDriver] = useState<ConnectionDriver>(overview.connection.driver);
  const [primaryHost, setPrimaryHost] = useState(overview.connection.primary.host);
  const [primaryPort, setPrimaryPort] = useState(String(overview.connection.primary.port));
  const [primaryDatabase, setPrimaryDatabase] = useState(overview.connection.primary.database);
  const [primaryUser, setPrimaryUser] = useState(overview.connection.primary.user);
  const [tdmHost, setTdmHost] = useState(overview.connection.tdm.host);
  const [tdmDatabase, setTdmDatabase] = useState(overview.connection.tdm.database);
  const [tdmUser, setTdmUser] = useState(overview.connection.tdm.user);
  const [tableFilter, setTableFilter] = useState('');

  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [newUsername, setNewUsername] = useState('');
  const [newUseremail, setNewUseremail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('Caixa');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [printReport, setPrintReport] = useState<PrintReportPayload | null>(null);

  // License state
  const [licenseInput, setLicenseInput] = useState('');
  const [genAdminPassword, setGenAdminPassword] = useState('');
  const [showGenPassword, setShowGenPassword] = useState(false);
  const [genExpirationDate, setGenExpirationDate] = useState(() => getMaputoPlusMonths(1));
  const [genApplyDirectly, setGenApplyDirectly] = useState(true);
  const [generatedResult, setGeneratedResult] = useState<LicenseGenerateResponse | null>(null);
  const [copiedGenerated, setCopiedGenerated] = useState(false);

  // Redefine admin & license generator credentials state
  const [resetCredOpen, setResetCredOpen] = useState(
    () => !session.user.hasPassword && !overview.licenseGeneratorPasscodeConfigured
  );
  const [credMode, setCredMode] = useState<'both' | 'admin' | 'generator'>('both');
  const [credAdminLogin, setCredAdminLogin] = useState(session.user.useremail);
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [showCredPassword, setShowCredPassword] = useState(false);

  // Company state
  const [empresaNome, setEmpresaNome] = useState(overview.empresa.nome);
  const [empresaNuit, setEmpresaNuit] = useState(overview.empresa.nuit);
  const [empresaContacto, setEmpresaContacto] = useState(overview.empresa.contacto);
  const [empresaAddress, setEmpresaAddress] = useState(overview.empresa.address);
  const [estadoSistema, setEstadoSistema] = useState<1 | 2>(overview.empresa.estadoSistema);
  const [businessMode, setBusinessMode] = useState<BusinessMode>(overview.empresa.businessMode);
  const [supportPhone, setSupportPhone] = useState(overview.empresa.supportPhone);
  const [supportEmail, setSupportEmail] = useState(overview.empresa.supportEmail);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmNextPassword, setConfirmNextPassword] = useState('');

  async function apiFetch(url: string, options: RequestInit = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
        ...(options.headers || {}),
      },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao processar pedido.');
    }
    return data;
  }

  async function handleSaveConnection(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch('/api/system/connection', {
        method: 'PATCH',
        body: JSON.stringify({
          driver,
          primary: {
            host: primaryHost,
            port: Number(primaryPort) || 3306,
            database: primaryDatabase,
            user: primaryUser,
          },
          tdm: {
            host: tdmHost,
            database: tdmDatabase,
            user: tdmUser,
          },
        }),
      });
      await onRefreshOverview();
      setFeedback({ type: 'ok', text: 'Parâmetros de conexão guardados.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao guardar.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleTestConnection() {
    setFeedback(null);
    setBusy(true);
    try {
      const data = await apiFetch('/api/system/connection/test', { method: 'POST' });
      await onRefreshOverview();
      setFeedback({
        type: data.result.status === 'ok' ? 'ok' : 'err',
        text: `${data.result.message} (${data.result.latencyMs} ms)`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Falha no teste.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch('/api/system/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          useremail: newUseremail.trim(),
          role: newUserRole,
          password: newUserPassword,
        }),
      });
      setNewUsername('');
      setNewUseremail('');
      setNewUserPassword('');
      await onRefreshOverview();
      setFeedback({ type: 'ok', text: 'Utilizador criado e senha encriptada com sucesso.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao criar utilizador.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateUser(
    userid: number,
    patch: { role?: UserRole; active?: boolean; newPassword?: string }
  ) {
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch(`/api/system/users/${userid}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setResetTargetId(null);
      setResetPasswordValue('');
      await onRefreshOverview();
      setFeedback({ type: 'ok', text: 'Registo de utilizador atualizado.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateLicense(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch('/api/system/license', {
        method: 'POST',
        body: JSON.stringify({ licenseKey: licenseInput.trim() }),
      });
      setLicenseInput('');
      await onRefreshOverview();
      setFeedback({ type: 'ok', text: 'Licença atualizada com sucesso.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Chave inválida.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateLicense(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setCopiedGenerated(false);
    setBusy(true);
    try {
      const data = (await apiFetch('/api/system/license/generate', {
        method: 'POST',
        body: JSON.stringify({
          adminPassword: genAdminPassword,
          expirationDate: genExpirationDate,
          applyImmediately: genApplyDirectly,
        }),
      })) as LicenseGenerateResponse;

      setGeneratedResult(data);
      setGenAdminPassword('');
      if (data.applied) {
        await onRefreshOverview();
        setFeedback({
          type: 'ok',
          text: `Licença gerada e aplicada com sucesso (válida até ${data.expirationDate}).`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Licença gerada com sucesso (válida até ${data.expirationDate}).`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao gerar licença.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRedefineCredentials(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (credNewPassword.length < 6) {
      setFeedback({ type: 'err', text: 'A nova senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (credNewPassword !== credConfirmPassword) {
      setFeedback({ type: 'err', text: 'As novas senhas não coincidem.' });
      return;
    }

    setBusy(true);
    try {
      const data = await apiFetch('/api/system/license/credentials', {
        method: 'POST',
        body: JSON.stringify({
          mode: credMode,
          newAdminLogin: credMode === 'generator' ? undefined : credAdminLogin.trim(),
          newPassword: credNewPassword,
        }),
      });
      setCredNewPassword('');
      setCredConfirmPassword('');
      setGenAdminPassword('');
      setResetCredOpen(false);
      await onRefreshOverview();
      setFeedback({
        type: 'ok',
        text: data.message || 'Credenciais redefinidas com sucesso.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao redefinir credenciais.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleClearGeneratorPasscode() {
    setFeedback(null);
    setBusy(true);
    try {
      const data = await apiFetch('/api/system/license/credentials', {
        method: 'POST',
        body: JSON.stringify({ clearGeneratorPasscode: true }),
      });
      await onRefreshOverview();
      setFeedback({
        type: 'ok',
        text: data.message || 'Senha exclusiva do gerador removida.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover senha exclusiva.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyGeneratedKey() {
    if (!generatedResult?.licenseKey) return;
    try {
      await navigator.clipboard.writeText(generatedResult.licenseKey);
      setCopiedGenerated(true);
      setTimeout(() => setCopiedGenerated(false), 2000);
    } catch {
      setFeedback({
        type: 'err',
        text: 'Não foi possível copiar automaticamente. Selecione e copie o código manualmente.',
      });
    }
  }

  async function handleSaveCompany(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch('/api/system/company', {
        method: 'PATCH',
        body: JSON.stringify({
          nome: empresaNome,
          nuit: empresaNuit,
          contacto: empresaContacto,
          address: empresaAddress,
          estadoSistema,
          businessMode,
          supportPhone,
          supportEmail,
        }),
      });
      await onRefreshOverview();
      setFeedback({ type: 'ok', text: 'Dados da empresa e modo do sistema atualizados.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar empresa.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (nextPassword.length < 6) {
      setFeedback({ type: 'err', text: 'A nova senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (nextPassword !== confirmNextPassword) {
      setFeedback({ type: 'err', text: 'A confirmação da nova senha não coincide.' });
      return;
    }

    setBusy(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword: nextPassword,
        }),
      });
      setCurrentPassword('');
      setNextPassword('');
      setConfirmNextPassword('');
      setFeedback({ type: 'ok', text: 'Senha da conta atualizada com segurança.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao alterar senha.' });
    } finally {
      setBusy(false);
    }
  }

  const filteredTables = overview.tables.filter((t) =>
    t.name.toLowerCase().includes(tableFilter.trim().toLowerCase())
  );

  const filteredUsers = overview.users.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const q = userSearch.trim().toLowerCase();
    const matchesText =
      !q ||
      u.username.toLowerCase().includes(q) ||
      u.useremail.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q);
    return matchesRole && matchesText;
  });

  return (
    <div className={embedded ? 'space-y-6' : 'min-h-screen bg-slate-50 flex flex-col lg:flex-row'}>
      {!embedded && (
        <aside className="w-full lg:w-64 shrink-0 bg-[#0b1324] text-slate-200 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
          <div>
            <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
              <SivaLogo variant="light" label={overview.empresa.logoLabel} />
            </div>

            <div className="px-6 py-4 border-b border-white/10 text-xs text-slate-400 space-y-1">
              <div className="font-medium text-slate-200 truncate">{overview.empresa.nome}</div>
              <div className="font-mono-tabular">
                NUIT {overview.empresa.nuit || '—'} · {overview.empresa.address}
              </div>
            </div>

            <nav className="p-3 space-y-1" aria-label="Navegação do núcleo de acesso">
              {availableTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFeedback(null);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#0984e3] text-white'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-white/10 space-y-3">
            <div className="text-xs text-slate-400">
              <div className="text-slate-200 font-medium truncate">{session.user.username}</div>
              <div className="truncate">
                {session.user.useremail} · {session.user.role}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        </aside>
      )}

      {/* Área Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {embedded ? (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {availableTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFeedback(null);
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#12427a] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            {isAdminOrDev && (
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={busy}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>Testar Conexão</span>
              </button>
            )}
          </div>
        ) : (
          <header className="bg-white border-b border-slate-200 px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="truncate">{overview.empresa.nome}</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">
                {availableTabs.find((t) => t.id === activeTab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isAdminOrDev ? (
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>Testar Conexão</span>
                </button>
              ) : null}
            </div>
          </header>
        )}

        <main className={embedded ? 'pt-5 space-y-6' : 'flex-1 p-6 lg:p-8 max-w-[1200px] w-full mx-auto space-y-6'}>
          {feedback && (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm flex items-center gap-2.5 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* TAB 1: CONEXÃO E BASE DE DADOS */}
          {activeTab === 'connection' && (
            <div className="space-y-6">
              {/* Resumo de Estado (linha única 4 colunas) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500 mb-1">Estado da Conexão</div>
                  <div className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    {overview.connection.lastTestStatus === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span>
                      {overview.connection.lastTestStatus === 'ok' ? 'Conectado' : 'Sem resposta'}
                    </span>
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-500 mt-1">
                    Latência: {overview.connection.lastTestLatencyMs ?? '—'} ms
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500 mb-1">Base Principal</div>
                  <div className="font-mono-tabular text-base font-semibold text-slate-900 truncate">
                    {overview.connection.primary.database}
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-500 mt-1 truncate">
                    {overview.connection.primary.host}:{overview.connection.primary.port}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500 mb-1">Esquema SQL (visor)</div>
                  <div className="font-mono-tabular text-base font-semibold text-slate-900">
                    {overview.tables.length} tabelas
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {overview.sqlSourcePresent ? 'Dump SQL detetado' : 'Esquema padrão'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="text-xs text-slate-500 mb-1">Licença</div>
                  <div className="text-base font-semibold text-slate-900">
                    {overview.license.valid ? 'Ativa' : 'Expirada'}
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-500 mt-1">
                    Expira: {overview.license.expirationDate ?? '—'}
                  </div>
                </div>
              </div>

              {/* Formulário db_config */}
              <section className="rounded-lg border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Configuração de Conexão (db_config)
                    </h2>
                    <p className="text-sm text-slate-600">
                      Parâmetros das ligações principal e TDM. As palavras-passe residem apenas
                      em variáveis de ambiente no servidor.
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {overview.connection.primary.hasPassword
                      ? 'DB_PASS definida no servidor'
                      : 'DB_PASS vazia (ambiente local)'}
                  </span>
                </div>

                <form onSubmit={handleSaveConnection} className="space-y-6">
                  <div>
                    <label
                      htmlFor="connDriver"
                      className="block text-sm font-medium text-slate-800 mb-1.5"
                    >
                      Motor de Persistência Ativo
                    </label>
                    <select
                      id="connDriver"
                      value={driver}
                      disabled={!isAdminOrDev}
                      onChange={(e) => setDriver(e.target.value as ConnectionDriver)}
                      className="w-full sm:w-80 h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#0984e3] focus:outline-none disabled:opacity-60"
                    >
                      <option value="local-sqlite-json">
                        Armazenamento Local SiVA (Sincronizado com SQL)
                      </option>
                      <option value="mysql">MySQL / MariaDB Externo (TCP)</option>
                      <option value="postgres">PostgreSQL Externo (TCP)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Conexão Principal (maphezu)
                      </h3>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                          <label className="block text-xs text-slate-600 mb-1">Host</label>
                          <input
                            type="text"
                            value={primaryHost}
                            disabled={!isAdminOrDev}
                            onChange={(e) => setPrimaryHost(e.target.value)}
                            className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">Porta</label>
                          <input
                            type="number"
                            value={primaryPort}
                            disabled={!isAdminOrDev}
                            onChange={(e) => setPrimaryPort(e.target.value)}
                            className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">Base de Dados</label>
                          <input
                            type="text"
                            value={primaryDatabase}
                            disabled={!isAdminOrDev}
                            onChange={(e) => setPrimaryDatabase(e.target.value)}
                            className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">Utilizador</label>
                          <input
                            type="text"
                            value={primaryUser}
                            disabled={!isAdminOrDev}
                            onChange={(e) => setPrimaryUser(e.target.value)}
                            className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Conexão TDM / Exportação Excel
                      </h3>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Host TDM</label>
                        <input
                          type="text"
                          value={tdmHost}
                          disabled={!isAdminOrDev}
                          onChange={(e) => setTdmHost(e.target.value)}
                          className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">
                            Base de Dados TDM
                          </label>
                          <input
                            type="text"
                            value={tdmDatabase}
                            disabled={!isAdminOrDev}
                            onChange={(e) => setTdmDatabase(e.target.value)}
                            className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">Utilizador TDM</label>
                          <input
                            type="text"
                            value={tdmUser}
                            disabled={!isAdminOrDev}
                            onChange={(e) => setTdmUser(e.target.value)}
                            className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {isAdminOrDev && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        Último diagnóstico: {overview.connection.lastTestMessage}
                      </span>
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        Guardar Configuração
                      </button>
                    </div>
                  )}
                </form>
              </section>

              {/* Tabelas do Dump SQL */}
              <section className="rounded-lg border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Esquema Mapeado do Banco ({overview.tables.length} tabelas)
                    </h2>
                    <p className="text-sm text-slate-600">
                      Estrutura extraída do ficheiro SQL do sistema SiVA.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={tableFilter}
                      onChange={(e) => setTableFilter(e.target.value)}
                      placeholder="Filtrar tabela..."
                      className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none"
                    />
                  </div>
                </div>

                {filteredTables.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500">
                    Nenhuma tabela corresponde ao filtro aplicado.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                        <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                          <th className="py-3 px-4">Tabela</th>
                          <th className="py-3 px-4 text-right">Colunas</th>
                          <th className="py-3 px-4 text-right">Registos no Dump</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredTables.map((tbl) => (
                          <tr key={tbl.name} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-mono-tabular text-slate-900">
                              {tbl.name}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-600">
                              {tbl.columns}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-600">
                              {tbl.seedRows.toLocaleString('pt-PT')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: UTILIZADORES E PERFIS */}
          {activeTab === 'users' && isAdminOrDev && (
            <div className="space-y-6">
              <section className="rounded-lg border border-slate-200 bg-white p-6">
                <h2 className="font-display text-lg font-bold text-slate-900 mb-1">
                  Registar Novo Utilizador (tbl_user)
                </h2>
                <p className="text-sm text-slate-600 mb-5">
                  As senhas são encriptadas no servidor antes de serem guardadas.
                </p>

                <form
                  onSubmit={handleCreateUser}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Nome Completo</label>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="Ex: Maria Sitoe"
                      required
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Usuário / Login</label>
                    <input
                      type="text"
                      value={newUseremail}
                      onChange={(e) => setNewUseremail(e.target.value)}
                      placeholder="Ex: maria"
                      required
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Perfil (role)</label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Senha Inicial</label>
                    <input
                      type="password"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="Mín. 6 caracteres"
                      required
                      minLength={6}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-10 px-4 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar</span>
                  </button>
                </form>
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                    {(['all', ...ROLE_OPTIONS] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRoleFilter(r)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                          roleFilter === r
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {r === 'all' ? 'Todos' : r}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-64">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Pesquisar utilizador..."
                        className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPrintReport({
                          type: 'usuarios',
                          empresa: overview.empresa,
                          users: filteredUsers,
                        })
                      }
                      className="h-9 px-3.5 rounded-lg border border-emerald-300 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>PDF / Imprimir Usuários</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-gradient-to-r from-[#0984e3] via-[#0284c7] to-[#2563eb] text-white">
                      <tr className="text-[11px] font-bold uppercase tracking-wider text-white">
                        <th className="py-3 px-3">ID</th>
                        <th className="py-3 px-3">Nome</th>
                        <th className="py-3 px-3">Usuário</th>
                        <th className="py-3 px-3">Perfil</th>
                        <th className="py-3 px-3">Credencial</th>
                        <th className="py-3 px-3">Estado</th>
                        <th className="py-3 px-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredUsers.map((u) => (
                        <React.Fragment key={u.userid}>
                          <tr className="hover:bg-slate-50">
                            <td className="py-3 px-3 font-mono-tabular text-slate-500">
                              #{u.userid}
                            </td>
                            <td className="py-3 px-3 font-medium text-slate-900">{u.username}</td>
                            <td className="py-3 px-3 font-mono-tabular text-slate-700">
                              {u.useremail}
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={u.role}
                                disabled={busy || u.userid === session.user.userid}
                                onChange={(e) =>
                                  handleUpdateUser(u.userid, { role: e.target.value as UserRole })
                                }
                                className="h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded-md disabled:opacity-60"
                              >
                                {ROLE_OPTIONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-3 text-xs">
                              {u.hasPassword ? (
                                <span className="text-emerald-700 font-medium">
                                  Senha definida
                                </span>
                              ) : (
                                <span className="text-amber-700 font-medium">
                                  Pendente de senha
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-xs">
                              <span className={u.active ? 'text-slate-800' : 'text-red-600'}>
                                {u.active ? 'Ativo' : 'Inativo'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTargetId(resetTargetId === u.userid ? null : u.userid);
                                  setResetPasswordValue('');
                                }}
                                className="text-xs font-medium text-[#0984e3] hover:underline cursor-pointer"
                              >
                                Definir Senha
                              </button>
                              {u.userid !== session.user.userid && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateUser(u.userid, { active: !u.active })}
                                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  {u.active ? 'Desativar' : 'Ativar'}
                                </button>
                              )}
                            </td>
                          </tr>
                          {resetTargetId === u.userid && (
                            <tr className="bg-slate-50">
                              <td colSpan={7} className="p-3">
                                <div className="flex flex-wrap items-center gap-3">
                                  <span className="text-xs text-slate-600">
                                    Nova senha para <strong>{u.useremail}</strong>:
                                  </span>
                                  <input
                                    type="password"
                                    value={resetPasswordValue}
                                    onChange={(e) => setResetPasswordValue(e.target.value)}
                                    placeholder="Mín. 6 caracteres"
                                    className="h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    disabled={busy || resetPasswordValue.length < 6}
                                    onClick={() =>
                                      handleUpdateUser(u.userid, {
                                        newPassword: resetPasswordValue,
                                      })
                                    }
                                    className="h-9 px-3.5 rounded-lg bg-[#0984e3] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                                  >
                                    Guardar Senha
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setResetTargetId(null)}
                                    className="h-9 px-3 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: LICENCIAMENTO */}
          {activeTab === 'license' && isAdminOrDev && (
            <div className="space-y-6">
              <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 mb-1">
                    Controlo de Licença (licenca.txt)
                  </h2>
                  <p className="text-sm text-slate-600">
                    Validação de prazo e assinatura da instância SiVA.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="border border-slate-200 rounded-lg p-4">
                    <div className="text-xs text-slate-500 mb-1">Estado</div>
                    <div className="text-base font-semibold text-slate-900">
                      {overview.license.valid ? 'Licença Válida' : 'Expirada / Inválida'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-4">
                    <div className="text-xs text-slate-500 mb-1">Data de Expiração</div>
                    <div className="font-mono-tabular text-base font-semibold text-slate-900">
                      {overview.license.expirationDate ?? '—'}
                    </div>
                    <div className="font-mono-tabular text-xs text-slate-500 mt-0.5">
                      {overview.license.daysRemaining !== null
                        ? `${overview.license.daysRemaining} dias restantes`
                        : ''}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-4">
                    <div className="text-xs text-slate-500 mb-1">Modo de Verificação</div>
                    <div className="text-sm font-medium text-slate-900">
                      {overview.license.envSecretConfigured
                        ? 'Assinatura MD5 via SIVA_LICENSE_SECRET'
                        : 'Verificação estrutural e validade'}
                    </div>
                    <div className="font-mono-tabular text-xs text-slate-500 mt-0.5">
                      {overview.license.maskedKey ?? 'Sem chave'}
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleUpdateLicense}
                  className="space-y-3 pt-4 border-t border-slate-100"
                >
                  <label className="block text-sm font-medium text-slate-800">
                    Atualizar / Ativar Chave de Licença Existente
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="AAAA-MM-DD|hash32caracteres"
                      required
                      className="flex-1 h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="h-10 px-5 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-sm font-medium whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      Validar e Aplicar
                    </button>
                  </div>
                </form>
              </section>

              {/* Gerador de Licenças (gerar_licenca.php adaptado ao sistema) */}
              <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 mb-1">
                      Gerador de Licenças — {overview.empresa.nome}
                    </h2>
                    <p className="text-sm text-slate-600">
                      Gera códigos de licença assinados com a chave secreta ativa do sistema (
                      {overview.license.envSecretConfigured
                        ? 'SIVA_LICENSE_SECRET'
                        : 'modo estrutural local'}
                      ) mediante confirmação de administrador.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-mono-tabular text-slate-500">
                      NUIT {overview.empresa.nuit || '—'} · {overview.empresa.contacto || '—'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetCredOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-[#12427a] cursor-pointer transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0984e3]" />
                      <span>
                        {resetCredOpen ? 'Fechar Redefinição' : 'Redefinir Credenciais Admin'}
                      </span>
                    </button>
                  </div>
                </div>

                {resetCredOpen && (
                  <form
                    onSubmit={handleRedefineCredentials}
                    className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-sm font-bold text-[#0b264a]">
                          Redefinir Credenciais de Administrador e Gerador de Licenças
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Atualize o usuário e/ou senha aceites tanto no Gerador de Licenças como na conta de administrador ({overview.activeSessionUser.useremail}).
                        </p>
                      </div>
                      {overview.licenseGeneratorPasscodeConfigured && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleClearGeneratorPasscode()}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer disabled:opacity-60"
                        >
                          Usar apenas senha da conta
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'both', label: 'Administrador + Gerador' },
                          { id: 'generator', label: 'Apenas Senha do Gerador' },
                          { id: 'admin', label: 'Apenas Conta Admin' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCredMode(opt.id)}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold text-left cursor-pointer transition-colors ${
                            credMode === opt.id
                              ? 'border-[#0984e3] bg-white text-[#12427a] shadow-sm'
                              : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {credMode !== 'generator' && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Usuário Administrador
                          </label>
                          <input
                            type="text"
                            value={credAdminLogin}
                            onChange={(e) => setCredAdminLogin(e.target.value)}
                            required
                            minLength={2}
                            placeholder="admin"
                            className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#0984e3] focus:outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nova Senha (mín. 6 caracteres)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type={showCredPassword ? 'text' : 'password'}
                            value={credNewPassword}
                            onChange={(e) => setCredNewPassword(e.target.value)}
                            required
                            minLength={6}
                            placeholder="Introduza a nova senha"
                            autoComplete="new-password"
                            className="w-full h-10 pl-3 pr-9 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#0984e3] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCredPassword((v) => !v)}
                            className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                            aria-label="Mostrar senha"
                          >
                            {showCredPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Confirmar Nova Senha
                        </label>
                        <input
                          type={showCredPassword ? 'text' : 'password'}
                          value={credConfirmPassword}
                          onChange={(e) => setCredConfirmPassword(e.target.value)}
                          required
                          minLength={6}
                          placeholder="Repita a nova senha"
                          autoComplete="new-password"
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:border-[#0984e3] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setResetCredOpen(false)}
                        className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="h-9 px-4 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {busy ? 'A guardar...' : 'Guardar Novas Credenciais'}
                      </button>
                    </div>
                  </form>
                )}

                <form onSubmit={handleGenerateLicense} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="genAdminPassword"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Senha de Administrador ({overview.activeSessionUser.useremail}
                        {overview.licenseGeneratorPasscodeConfigured
                          ? ' · ou senha do gerador'
                          : ''}
                        )
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="genAdminPassword"
                          type={showGenPassword ? 'text' : 'password'}
                          value={genAdminPassword}
                          onChange={(e) => setGenAdminPassword(e.target.value)}
                          placeholder="Confirme a sua senha de admin ou do gerador"
                          required
                          autoComplete="current-password"
                          className="w-full h-10 pl-3 pr-9 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowGenPassword((v) => !v)}
                          className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label="Mostrar ou ocultar senha"
                        >
                          {showGenPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="genExpirationDate"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Data de Expiração (YYYY-MM-DD)
                      </label>
                      <input
                        id="genExpirationDate"
                        type="date"
                        value={genExpirationDate}
                        onChange={(e) => setGenExpirationDate(e.target.value)}
                        required
                        className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-500 mr-1">Atalhos de validade:</span>
                    {[
                      { label: '+1 Mês', months: 1 },
                      { label: '+3 Meses', months: 3 },
                      { label: '+6 Meses', months: 6 },
                      { label: '+1 Ano', months: 12 },
                    ].map((preset) => (
                      <button
                        key={preset.months}
                        type="button"
                        onClick={() => setGenExpirationDate(getMaputoPlusMonths(preset.months))}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={genApplyDirectly}
                        onChange={(e) => setGenApplyDirectly(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 accent-[#0984e3] cursor-pointer"
                      />
                      <span>Aplicar/atualizar licença diretamente no sistema</span>
                    </label>

                    <button
                      type="submit"
                      disabled={busy}
                      className="h-10 px-5 rounded-lg bg-[#12427a] hover:bg-[#0d325e] text-white text-sm font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {busy ? 'A gerar...' : 'Gerar Licença'}
                    </button>
                  </div>
                </form>

                {generatedResult && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Licença Gerada ({generatedResult.applied ? 'Ativa no Sistema' : 'Pronta para Copiar'})
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyGeneratedKey}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        {copiedGenerated ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Código</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="font-mono-tabular text-sm text-slate-900 bg-white border border-slate-200 rounded-md px-3.5 py-2.5 break-all select-all">
                      {generatedResult.licenseKey}
                    </div>
                    <p className="text-xs text-slate-500">
                      Expira em <span className="font-mono-tabular">{generatedResult.expirationDate}</span>.
                      {!generatedResult.applied &&
                        ' Pode colar este código no campo acima ou fornecer ao cliente para ativar o sistema.'}
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: EMPRESA E VISUAL */}
          {activeTab === 'company' && isAdminOrDev && (
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="font-display text-lg font-bold text-slate-900 mb-1">
                Dados da Organização e Modo Operacional
              </h2>
              <p className="text-sm text-slate-600 mb-6">
                Corresponde à tabela <span className="font-mono-tabular">empresa</span> e às
                definições de <span className="font-mono-tabular">config_imagem</span>.
              </p>

              <form onSubmit={handleSaveCompany} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Nome da Empresa</label>
                    <input
                      type="text"
                      value={empresaNome}
                      onChange={(e) => setEmpresaNome(e.target.value)}
                      required
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">NUIT</label>
                    <input
                      type="text"
                      value={empresaNuit}
                      onChange={(e) => setEmpresaNuit(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Contacto</label>
                    <input
                      type="text"
                      value={empresaContacto}
                      onChange={(e) => setEmpresaContacto(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Localização / Morada</label>
                    <input
                      type="text"
                      value={empresaAddress}
                      onChange={(e) => setEmpresaAddress(e.target.value)}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Modo de Operação (config_imagem)
                    </label>
                    <select
                      value={businessMode}
                      onChange={(e) => setBusinessMode(Number(e.target.value) as BusinessMode)}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value={1}>1 — Restaurante / Mesas</option>
                      <option value={2}>2 — Ponto de Venda (Caixa Rápida)</option>
                      <option value={3}>3 — Padrão Geral SiVA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Disponibilidade na Nuvem
                    </label>
                    <select
                      value={estadoSistema}
                      onChange={(e) => setEstadoSistema(Number(e.target.value) as 1 | 2)}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value={1}>1 — Ativo (Acesso Normal)</option>
                      <option value={2}>2 — Suspenso (OUT OF CLOUD)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Telefone de Suporte</label>
                    <input
                      type="text"
                      value={supportPhone}
                      onChange={(e) => setSupportPhone(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">E-mail de Suporte</label>
                    <input
                      type="email"
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-sm font-medium whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    Guardar Alterações
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* TAB 5: SESSÃO E TROCA DE SENHA */}
          {activeTab === 'session' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center gap-2 text-slate-900">
                  <Activity className="w-4 h-4 text-[#0984e3]" />
                  <h2 className="font-display text-lg font-bold">
                    Diagnóstico da Sessão (session / debug_user)
                  </h2>
                </div>

                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">ID do Utilizador</dt>
                    <dd className="font-mono-tabular font-medium text-slate-900">
                      #{session.user.userid}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">Nome Completo</dt>
                    <dd className="font-medium text-slate-900">{session.user.username}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">Usuário de Login</dt>
                    <dd className="font-mono-tabular text-slate-900">{session.user.useremail}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">Perfil (Role)</dt>
                    <dd className="font-medium text-slate-900">{session.user.role}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">Rota de Destino</dt>
                    <dd className="font-mono-tabular text-slate-900">{session.targetModule}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">Acesso Painel Admin / Dev</dt>
                    <dd className="text-slate-900">
                      {session.permissions.canAccessDevPanel ? 'Permitido' : 'Bloqueado (Caixa)'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500">Fator de Relatório (helper)</dt>
                    <dd className="font-mono-tabular text-slate-900">
                      {Math.round(session.permissions.reportVisibilityRatio * 100)}%
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2 text-slate-900 mb-1">
                  <Lock className="w-4 h-4 text-[#0984e3]" />
                  <h2 className="font-display text-lg font-bold">Troca de Senha</h2>
                </div>
                <p className="text-sm text-slate-600 mb-5">
                  Atualize a palavra-passe da sua conta ativa.
                </p>

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Senha Atual</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Nova Senha</label>
                    <input
                      type="password"
                      value={nextPassword}
                      onChange={(e) => setNextPassword(e.target.value)}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Confirmar Nova Senha
                    </label>
                    <input
                      type="password"
                      value={confirmNextPassword}
                      onChange={(e) => setConfirmNextPassword(e.target.value)}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-10 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Atualizar Senha
                  </button>
                </form>
              </section>
            </div>
          )}
        </main>
      </div>

      <PrintReportModal report={printReport} onClose={() => setPrintReport(null)} />
    </div>
  );
}
