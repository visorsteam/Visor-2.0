import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import type {
  AuthSessionResponse,
  BootstrapResponse,
  LicenseGenerateResponse,
} from '../types/siva';
import { SivaLogo } from './SivaLogo';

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

interface AuthGateProps {
  bootstrap: BootstrapResponse;
  onAuthenticated: (session: AuthSessionResponse) => void;
  onRefreshBootstrap: () => Promise<void>;
}

export function AuthGate({ bootstrap, onAuthenticated, onRefreshBootstrap }: AuthGateProps) {
  const { empresa, license, requiresAdminSetup } = bootstrap;

  // Login form state
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // First-run admin setup claim state
  const [adminUsername, setAdminUsername] = useState('Herculano Mahalambe');
  const [adminLogin, setAdminLogin] = useState('admin');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // License recovery & generator state
  const [licenseMode, setLicenseMode] = useState<'activate' | 'generate'>('activate');
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [genAdminLogin, setGenAdminLogin] = useState('admin');
  const [genAdminPassword, setGenAdminPassword] = useState('');
  const [showGenPassword, setShowGenPassword] = useState(false);
  const [genExpirationDate, setGenExpirationDate] = useState(() => getMaputoPlusMonths(1));
  const [genApplyDirectly, setGenApplyDirectly] = useState(true);
  const [generatedLicense, setGeneratedLicense] = useState<LicenseGenerateResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          login: loginId.trim(),
          password,
          rememberMe,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Não foi possível iniciar sessão.');
        if (data.code === 'LICENSE_EXPIRED') {
          await onRefreshBootstrap();
        }
        return;
      }
      onAuthenticated(data as AuthSessionResponse);
    } catch {
      setErrorMessage('Erro de comunicação com o servidor de acesso.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClaimAdminSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (setupPassword.length < 6) {
      setErrorMessage('A senha inicial deve ter pelo menos 6 caracteres.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setErrorMessage('As senhas introduzidas não coincidem.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername.trim(),
          useremail: adminLogin.trim(),
          password: setupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Erro ao configurar acesso administrativo.');
        await onRefreshBootstrap();
        return;
      }
      if (data.setupOnly) {
        setGenAdminLogin(adminLogin.trim() || 'admin');
        setSetupPassword('');
        setSetupConfirm('');
        setSuccessMessage(
          data.message || 'Credenciais de administrador definidas. Agora já pode gerar ou ativar a licença.'
        );
        await onRefreshBootstrap();
        return;
      }
      onAuthenticated(data as AuthSessionResponse);
    } catch {
      setErrorMessage('Falha ao contactar o servidor durante a configuração inicial.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivateLicense(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/system/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: licenseKeyInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Chave de licença inválida.');
        return;
      }
      setSuccessMessage('Licença ativada com sucesso. Já pode iniciar sessão.');
      setLicenseKeyInput('');
      await onRefreshBootstrap();
    } catch {
      setErrorMessage('Erro ao validar a licença no servidor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGenerateRecoveryLicense(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setCopiedKey(false);
    setSubmitting(true);

    try {
      const res = await fetch('/api/system/license/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminLogin: genAdminLogin.trim(),
          adminPassword: genAdminPassword,
          expirationDate: genExpirationDate,
          applyImmediately: genApplyDirectly,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Não foi possível gerar a licença.');
        return;
      }
      const generated = data as LicenseGenerateResponse;
      setGeneratedLicense(generated);
      setGenAdminPassword('');
      if (generated.applied) {
        setSuccessMessage(
          `Licença gerada e ativada até ${generated.expirationDate}. A desbloquear o acesso...`
        );
        await onRefreshBootstrap();
      } else {
        setLicenseKeyInput(generated.licenseKey);
        setSuccessMessage(
          `Licença gerada até ${generated.expirationDate}. Copie o código ou ative no separador Ativar Licença.`
        );
      }
    } catch {
      setErrorMessage('Erro de comunicação ao gerar a licença no servidor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyRecoveryKey() {
    if (!generatedLicense?.licenseKey) return;
    try {
      await navigator.clipboard.writeText(generatedLicense.licenseKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      setErrorMessage('Não foi possível copiar automaticamente. Selecione o código manualmente.');
    }
  }

  if (empresa.estadoSistema !== 1) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <section className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center">
          <div className="flex justify-center mb-5">
            <SivaLogo variant="dark" label={empresa.logoLabel} />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
            Serviço Temporariamente Indisponível
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            O acesso na nuvem encontra-se desativado para esta instância (OUT OF CLOUD). Contacte o
            suporte técnico da SIVA Software.
          </p>
          <p className="font-mono-tabular text-xs text-slate-500">
            Suporte: {empresa.supportPhone}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Painel Institucional (5 colunas) */}
      <aside className="relative lg:col-span-5 flex flex-col justify-between p-8 lg:p-12 bg-[#0b1324] text-white overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 18% 20%, rgba(9, 132, 227, 0.28), transparent 55%), linear-gradient(160deg, #0b1324 0%, #0f1c36 55%, #070d1a 100%)',
          }}
        />
        <div className="brand-grid-bg absolute inset-0 pointer-events-none" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <SivaLogo variant="light" label={empresa.logoLabel} />
          <span className="font-mono-tabular text-xs text-slate-300">{empresa.address}</span>
        </div>

        <div className="relative z-10 hidden lg:block my-auto py-10">
          <h2 className="font-display text-3xl xl:text-4xl font-bold leading-tight tracking-tight text-white max-w-[18ch] mb-4 [text-wrap:balance]">
            Gestão empresarial integrada com clareza e rigor.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300 max-w-[40ch] mb-7">
            Aceda aos módulos de faturação, controlo de stock, conexão à base de dados e relatórios
            fiscais da sua organização num ambiente seguro.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
            <span>Faturação</span>
            <span aria-hidden="true">·</span>
            <span>Inventário</span>
            <span aria-hidden="true">·</span>
            <span>Controlo Fiscal</span>
            <span aria-hidden="true">·</span>
            <span>Gestão de Acessos</span>
          </div>
        </div>

        <div className="relative z-10 hidden lg:flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-5">
          <span>Instância: {empresa.nome}</span>
          <span className="font-mono-tabular">
            {license.valid && license.expirationDate
              ? `Licença válida até ${license.expirationDate}`
              : 'Licença pendente'}
          </span>
        </div>
      </aside>

      {/* Painel de Formulário (7 colunas) */}
      <section className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:px-14 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span className="font-medium text-slate-700">{empresa.nome}</span>
          <div className="flex items-center gap-3 font-mono-tabular">
            {empresa.nuit && <span>NUIT {empresa.nuit}</span>}
            {empresa.contacto && (
              <>
                <span aria-hidden="true">·</span>
                <span>{empresa.contacto}</span>
              </>
            )}
          </div>
        </div>

        <div className="w-full max-w-[440px] mx-auto my-auto py-10">
          {!license.valid ? (
            <div>
              <div className="flex items-center gap-2 text-amber-700 mb-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Validação de Licença Necessária
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
                Licença Expirada ou Inválida
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                {license.expirationDate
                  ? `A licença atual (${license.expirationDate}) encontra-se ${
                      license.expired ? 'expirada' : 'com assinatura incompatível'
                    }. Ative uma chave válida ou gere uma nova licença como administrador.`
                  : 'Nenhuma licença válida foi encontrada. Introduza um código de licença ou gere uma nova licença como administrador.'}
              </p>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setLicenseMode('activate');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    licenseMode === 'activate'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ativar Licença
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLicenseMode('generate');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    licenseMode === 'generate'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Gerar Licença (Admin)
                </button>
              </div>

              {errorMessage && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {errorMessage}
                </div>
              )}
              {successMessage && (
                <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
                  {successMessage}
                </div>
              )}

              {licenseMode === 'activate' ? (
                <form onSubmit={handleActivateLicense} className="space-y-4">
                  <div>
                    <label
                      htmlFor="licenseKeyInput"
                      className="block text-sm font-medium text-slate-800 mb-1.5"
                    >
                      Código de Licença
                    </label>
                    <div className="relative flex items-center">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="licenseKeyInput"
                        type="text"
                        value={licenseKeyInput}
                        onChange={(e) => setLicenseKeyInput(e.target.value)}
                        placeholder="AAAA-MM-DD|hash"
                        required
                        className="w-full h-11 pl-10 pr-3.5 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-12 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {submitting ? 'A validar...' : 'Ativar Licença'}
                  </button>
                </form>
              ) : requiresAdminSetup ? (
                <form onSubmit={handleClaimAdminSubmit} className="space-y-3.5">
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    Nenhuma senha administrativa foi configurada ainda. Defina as credenciais iniciais de administrador para desbloquear o Gerador de Licenças.
                  </div>
                  <div>
                    <label
                      htmlFor="recoverySetupLogin"
                      className="block text-sm font-medium text-slate-800 mb-1"
                    >
                      Usuário Administrador
                    </label>
                    <input
                      id="recoverySetupLogin"
                      type="text"
                      value={adminLogin}
                      onChange={(e) => setAdminLogin(e.target.value)}
                      required
                      minLength={2}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="recoverySetupPass"
                      className="block text-sm font-medium text-slate-800 mb-1"
                    >
                      Definir Senha de Administrador (mín. 6 caracteres)
                    </label>
                    <input
                      id="recoverySetupPass"
                      type="password"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      required
                      minLength={6}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="recoverySetupConfirm"
                      className="block text-sm font-medium text-slate-800 mb-1"
                    >
                      Confirmar Senha
                    </label>
                    <input
                      id="recoverySetupConfirm"
                      type="password"
                      value={setupConfirm}
                      onChange={(e) => setSetupConfirm(e.target.value)}
                      required
                      minLength={6}
                      className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-12 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer"
                  >
                    {submitting ? 'A guardar...' : 'Definir Credenciais e Continuar'}
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  {bootstrap.envPasscodeConfigured && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-[#0b264a] leading-relaxed">
                      <strong>Passcode global ativo:</strong> utilize o utilizador{' '}
                      <span className="font-mono-tabular font-semibold">admin</span> com a sua senha
                      definida ou o valor configurado em{' '}
                      <span className="font-mono-tabular">SIVA_ADMIN_PASSCODE</span> (Settings → Secrets).
                    </div>
                  )}
                  <form onSubmit={handleGenerateRecoveryLicense} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="genAdminLogin"
                        className="block text-sm font-medium text-slate-800 mb-1"
                      >
                        Usuário Administrador
                      </label>
                      <div className="relative flex items-center">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                        <input
                          id="genAdminLogin"
                          type="text"
                          value={genAdminLogin}
                          onChange={(e) => setGenAdminLogin(e.target.value)}
                          placeholder="admin (ou vazio para verificar qualquer admin)"
                          autoComplete="username"
                          className="w-full h-11 pl-10 pr-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="genRecoveryPassword"
                        className="block text-sm font-medium text-slate-800 mb-1"
                      >
                        Senha de Administrador
                      </label>
                      <div className="relative flex items-center">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                        <input
                          id="genRecoveryPassword"
                          type={showGenPassword ? 'text' : 'password'}
                          value={genAdminPassword}
                          onChange={(e) => setGenAdminPassword(e.target.value)}
                          placeholder="Senha do admin, gerador ou passcode"
                          required
                          autoComplete="current-password"
                          className="w-full h-11 pl-10 pr-10 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowGenPassword((v) => !v)}
                          className="absolute right-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                          aria-label="Mostrar senha"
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
                        htmlFor="genRecoveryDate"
                        className="block text-sm font-medium text-slate-800 mb-1"
                      >
                        Data de Expiração (YYYY-MM-DD)
                      </label>
                      <input
                        id="genRecoveryDate"
                        type="date"
                        value={genExpirationDate}
                        onChange={(e) => setGenExpirationDate(e.target.value)}
                        required
                        className="w-full h-11 px-3.5 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                      />
                      <div className="flex flex-wrap gap-1.5 mt-2">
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
                            className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={genApplyDirectly}
                        onChange={(e) => setGenApplyDirectly(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 accent-[#0984e3] cursor-pointer"
                      />
                      <span>Aplicar licença diretamente no sistema</span>
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full h-12 rounded-lg bg-[#12427a] hover:bg-[#0d325e] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {submitting ? 'A gerar licença...' : 'Gerar Licença'}
                    </button>
                  </form>

                  {generatedLicense && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-600">
                          Código Gerado
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyRecoveryKey}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0984e3] hover:underline cursor-pointer"
                        >
                          {copiedKey ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="font-mono-tabular text-xs text-slate-900 bg-white border border-slate-200 rounded px-2.5 py-2 break-all select-all">
                        {generatedLicense.licenseKey}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : requiresAdminSetup ? (
            <div>
              <div className="flex items-center gap-2 text-[#0984e3] mb-2">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <span className="text-xs font-semibold">Primeiro Acesso ao Sistema</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
                Configurar Administrador
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Defina a senha inicial da conta principal para desbloquear o painel de conexão,
                utilizadores e licenciamento do SiVA.
              </p>

              {errorMessage && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleClaimAdminSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="adminUsername"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Nome do Administrador
                  </label>
                  <input
                    id="adminUsername"
                    type="text"
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    required
                    className="w-full h-11 px-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="adminLogin"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Usuário de Acesso
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="adminLogin"
                      type="text"
                      value={adminLogin}
                      onChange={(e) => setAdminLogin(e.target.value)}
                      required
                      className="w-full h-11 pl-10 pr-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setupPassword"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Nova Senha (mín. 6 caracteres)
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="setupPassword"
                      type={showPassword ? 'text' : 'password'}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Crie uma senha segura"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      className="w-full h-11 pl-10 pr-11 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Mostrar ou ocultar senha"
                      className="absolute right-1.5 w-9 h-9 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setupConfirm"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Confirmar Senha
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="setupConfirm"
                      type={showPassword ? 'text' : 'password'}
                      value={setupConfirm}
                      onChange={(e) => setSetupConfirm(e.target.value)}
                      placeholder="Repita a senha"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      className="w-full h-11 pl-10 pr-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {submitting ? 'A guardar...' : 'Guardar Acesso e Entrar'}
                </button>
              </form>
            </div>
          ) : (
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
                Bem-vindo ao SiVA
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-7">
                Introduza as suas credenciais para aceder à sua conta.
              </p>

              {errorMessage && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="txt_email"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Usuário
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="txt_email"
                      type="text"
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      placeholder="Nome de usuário ou e-mail"
                      required
                      autoComplete="username"
                      className="w-full h-11 pl-10 pr-3.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="txt_senha"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Senha
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                    <input
                      id="txt_senha"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Introduza a sua senha"
                      required
                      autoComplete="current-password"
                      className="w-full h-11 pl-10 pr-11 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-[#0984e3] focus:outline-none focus:ring-2 focus:ring-[#0984e3]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Mostrar ou ocultar senha"
                      className="absolute right-1.5 w-9 h-9 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 pb-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none min-h-9">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0984e3] accent-[#0984e3] cursor-pointer"
                    />
                    <span>Manter sessão iniciada</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-lg bg-[#0984e3] hover:bg-[#0770c2] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {submitting ? 'A autenticar...' : 'Acessar'}
                </button>
              </form>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-slate-200 text-xs text-slate-500">
          <span>
            Powered by <strong className="font-semibold text-slate-700">SIVA SOFTWARE</strong>
          </span>
          <span className="font-mono-tabular">Suporte: {empresa.supportPhone}</span>
        </footer>
      </section>
    </main>
  );
}
