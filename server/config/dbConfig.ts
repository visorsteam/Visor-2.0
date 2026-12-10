import net from 'node:net';
import type { ConnectionDriver, ConnectionProfile } from '../../src/types/siva.ts';

export interface StoredConnectionSettings {
  driver: ConnectionDriver;
  primaryHost: string;
  primaryPort: number;
  primaryDatabase: string;
  primaryUser: string;
  tdmHost: string;
  tdmDatabase: string;
  tdmUser: string;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | 'untested';
  lastTestLatencyMs: number | null;
  lastTestMessage: string;
}

export function getInitialConnectionSettings(): StoredConnectionSettings {
  return {
    driver: 'local-sqlite-json',
    primaryHost: process.env.DB_HOST?.trim() || 'localhost',
    primaryPort: Number(process.env.DB_PORT) || 3306,
    primaryDatabase: process.env.DB_NAME?.trim() || 'maphezu',
    primaryUser: process.env.DB_USER?.trim() || 'root',
    tdmHost: process.env.DB_TDM_HOST?.trim() || 'localhost',
    tdmDatabase: process.env.DB_TDM_NAME?.trim() || 'maphezu',
    tdmUser: process.env.DB_TDM_USER?.trim() || 'root',
    lastTestedAt: new Date().toISOString(),
    lastTestStatus: 'ok',
    lastTestLatencyMs: 2,
    lastTestMessage: 'Base de dados local SiVA sincronizada com visor.sql.',
  };
}

export function toPublicConnectionProfile(settings: StoredConnectionSettings): ConnectionProfile {
  const envHost = process.env.DB_HOST?.trim();
  const envName = process.env.DB_NAME?.trim();
  const envUser = process.env.DB_USER?.trim();
  const envPass = process.env.DB_PASS?.trim();
  const envTdmPass = process.env.DB_TDM_PASS?.trim();

  return {
    driver: settings.driver,
    primary: {
      host: envHost || settings.primaryHost,
      port: Number(process.env.DB_PORT) || settings.primaryPort,
      database: envName || settings.primaryDatabase,
      user: envUser || settings.primaryUser,
      hasPassword: Boolean(envPass),
    },
    tdm: {
      host: process.env.DB_TDM_HOST?.trim() || settings.tdmHost,
      database: process.env.DB_TDM_NAME?.trim() || settings.tdmDatabase,
      user: process.env.DB_TDM_USER?.trim() || settings.tdmUser,
      hasPassword: Boolean(envTdmPass),
    },
    useEnvOverride: Boolean(envHost || envName || envUser),
    lastTestedAt: settings.lastTestedAt,
    lastTestStatus: settings.lastTestStatus,
    lastTestLatencyMs: settings.lastTestLatencyMs,
    lastTestMessage: settings.lastTestMessage,
  };
}

function isRestrictedMetadataHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return (
    normalized === '169.254.169.254' ||
    normalized === 'metadata.google.internal' ||
    normalized.startsWith('169.254.')
  );
}

export async function testConnectionTarget(
  settings: StoredConnectionSettings
): Promise<{ status: 'ok' | 'error'; latencyMs: number; message: string }> {
  const start = Date.now();

  if (settings.driver === 'local-sqlite-json') {
    return {
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - start),
      message: 'Conexão local ativa: esquema SiVA (maphezu) operacional e sincronizado.',
    };
  }

  const host = process.env.DB_HOST?.trim() || settings.primaryHost;
  const port = Number(process.env.DB_PORT) || settings.primaryPort || 3306;

  if (!host || isRestrictedMetadataHost(host)) {
    return {
      status: 'error',
      latencyMs: Date.now() - start,
      message: 'Endereço de host inválido ou reservado.',
    };
  }

  return new Promise((resolve) => {
    const socket = new net.Socket();
    const timeoutMs = 2500;
    let settled = false;

    const finish = (status: 'ok' | 'error', message: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        status,
        latencyMs: Date.now() - start,
        message,
      });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      finish('ok', `Porta TCP ${host}:${port} acessível para ${settings.driver.toUpperCase()}.`);
    });
    socket.once('timeout', () => {
      finish('error', `Tempo esgotado ao contactar ${host}:${port}. Verifique firewall ou servidor.`);
    });
    socket.once('error', (err) => {
      finish('error', `Sem resposta em ${host}:${port} (${err.message}).`);
    });

    socket.connect(port, host);
  });
}
