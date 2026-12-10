import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { CaixaWorkspace } from './components/caixa/CaixaWorkspace';
import { GestorWorkspace } from './components/gestor/GestorWorkspace';
import type {
  AuthSessionResponse,
  BootstrapResponse,
  SystemOverviewResponse,
} from './types/siva';

const SESSION_TOKEN_KEY = 'siva_auth_token';

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [overview, setOverview] = useState<SystemOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const fetchBootstrap = useCallback(async () => {
    try {
      setBootError(null);
      const res = await fetch('/api/system/bootstrap');
      if (!res.ok) {
        throw new Error('Falha ao carregar configuração inicial do SiVA.');
      }
      const data = (await res.json()) as BootstrapResponse;
      setBootstrap(data);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Erro de ligação ao servidor.');
    }
  }, []);

  const fetchOverview = useCallback(async (token: string) => {
    const res = await fetch('/api/system/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      if (res.status === 401) {
        sessionStorage.removeItem(SESSION_TOKEN_KEY);
        setSession(null);
        setOverview(null);
        return;
      }
      throw new Error('Não foi possível carregar o painel do sistema.');
    }
    const data = (await res.json()) as SystemOverviewResponse;
    setOverview(data);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      await fetchBootstrap();
      const savedToken = sessionStorage.getItem(SESSION_TOKEN_KEY);
      if (savedToken && active) {
        try {
          const res = await fetch('/api/auth/session', {
            headers: { Authorization: `Bearer ${savedToken}` },
          });
          if (res.ok && active) {
            const sessData = (await res.json()) as Omit<AuthSessionResponse, 'token'>;
            setSession({ ...sessData, token: savedToken });
            await fetchOverview(savedToken);
          } else {
            sessionStorage.removeItem(SESSION_TOKEN_KEY);
          }
        } catch {
          sessionStorage.removeItem(SESSION_TOKEN_KEY);
        }
      }
      if (active) {
        setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [fetchBootstrap, fetchOverview]);

  async function handleAuthenticated(newSession: AuthSessionResponse) {
    sessionStorage.setItem(SESSION_TOKEN_KEY, newSession.token);
    setSession(newSession);
    await fetchOverview(newSession.token);
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    sessionStorage.removeItem('siva_caixa_route');
    sessionStorage.removeItem('siva_gestor_route');
    setSession(null);
    setOverview(null);
    void fetchBootstrap();
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-24 w-full bg-slate-200 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (bootError || !bootstrap) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4">
          <h1 className="font-display text-lg font-bold text-slate-900">
            Erro de Inicialização
          </h1>
          <p className="text-sm text-slate-600">{bootError || 'Servidor indisponível.'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchBootstrap();
            }}
            className="px-4 py-2 rounded-lg bg-[#0984e3] text-white text-sm font-medium cursor-pointer"
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  if (!session || !overview) {
    return (
      <AuthGate
        bootstrap={bootstrap}
        onAuthenticated={handleAuthenticated}
        onRefreshBootstrap={fetchBootstrap}
      />
    );
  }

  // Isolamento estrito de perfis:
  // admin / dev / gestor -> Ambiente do Gestor / Administração (nunca Ambiente do Caixa)
  // Caixa / Balconista -> Ambiente do Caixa (nunca Ambiente do Gestor)
  if (session.permissions.canAccessAdminPanel) {
    return (
      <GestorWorkspace
        session={session}
        overview={overview}
        onRefreshOverview={() => fetchOverview(session.token)}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <CaixaWorkspace
      session={session}
      empresa={overview.empresa}
      onLogout={handleLogout}
    />
  );
}
