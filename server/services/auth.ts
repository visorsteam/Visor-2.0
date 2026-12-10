import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AuthSessionResponse, UserRole } from '../../src/types/siva.ts';
import { loadStore, toSafeUser, type StoredUserRecord } from './store.ts';

const IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || IN_MEMORY_SESSION_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3) {
    return false;
  }
  const [, salt, expectedHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function verifyEnvAdminPasscode(password: string): boolean {
  const passcode = process.env.SIVA_ADMIN_PASSCODE?.trim();
  if (!passcode) {
    return false;
  }
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(passcode).digest();
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload {
  userid: number;
  useremail: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(user: StoredUserRecord, rememberLong = false): string {
  const ttlMs = rememberLong ? 1000 * 60 * 60 * 24 * 7 : 1000 * 60 * 60 * 12;
  const payload: TokenPayload = {
    userid: user.userid,
    useremail: user.useremail,
    role: user.role,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.userid !== 'number' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function computePermissions(role: UserRole): AuthSessionResponse['permissions'] {
  const isAdmin = role === 'admin';
  const isDev = role === 'dev';
  const isGestor = role === 'gestor';
  const isCaixa = role === 'Caixa' || role === 'Balconista';

  return {
    canAccessAdminPanel: isAdmin || isDev || isGestor,
    canAccessDevPanel: isAdmin || isDev,
    canAccessPos: isCaixa,
    reportVisibilityRatio: isGestor ? 1 / 3 : 1,
  };
}

export function resolveTargetModule(role: UserRole): string {
  if (role === 'Caixa' || role === 'Balconista') {
    return 'venda/mesa';
  }
  return 'gestor/dashboard';
}

export interface AuthenticatedRequest extends Request {
  authUser?: StoredUserRecord;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão não iniciada ou token em falta.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Inicie sessão novamente.' });
    return;
  }

  const store = loadStore();
  const user = store.users.find((u) => u.userid === payload.userid && u.active);
  if (!user) {
    res.status(401).json({ error: 'Utilizador inativo ou não encontrado.' });
    return;
  }

  req.authUser = user;
  next();
}

export function requireRoles(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autenticação obrigatória.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Acesso restrito. O perfil "${req.authUser.role}" não tem permissão para esta operação.`,
      });
      return;
    }
    next();
  };
}
