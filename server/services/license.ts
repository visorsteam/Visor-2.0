import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { LicenseInfo } from '../../src/types/siva.ts';

const ROOT_DIR = process.cwd();
const DEFAULT_LICENSE_FILE = path.resolve(ROOT_DIR, 'public/assets/aistudio/licenca_c55bd6f1.txt');
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(16).toString('hex');

export function getMaputoToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Maputo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function addMonthsToMaputoDate(months: number): string {
  const today = getMaputoToday();
  const [yStr, mStr, dStr] = today.split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const day = Number(dStr);

  const targetMonthTotal = monthIndex + months;
  const targetYear = year + Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const maxDayInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInTargetMonth);

  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export function readInitialLicenseRaw(): string | null {
  if (!fs.existsSync(DEFAULT_LICENSE_FILE)) {
    return null;
  }
  const raw = fs.readFileSync(DEFAULT_LICENSE_FILE, 'utf8').trim();
  return raw || null;
}

export function evaluateLicense(rawLicense: string | null): LicenseInfo {
  const envSecret = process.env.SIVA_LICENSE_SECRET?.trim() || '';
  const envSecretConfigured = envSecret.length > 0;

  if (!rawLicense) {
    return {
      valid: false,
      expired: true,
      expirationDate: null,
      daysRemaining: null,
      signatureMode: envSecretConfigured ? 'hmac-env' : 'format-check',
      envSecretConfigured,
      maskedKey: null,
    };
  }

  const parts = rawLicense.trim().split('|');
  if (parts.length !== 2) {
    return {
      valid: false,
      expired: true,
      expirationDate: null,
      daysRemaining: null,
      signatureMode: envSecretConfigured ? 'hmac-env' : 'format-check',
      envSecretConfigured,
      maskedKey: null,
    };
  }

  const [expirationDate, hash] = parts;
  if (!isValidCalendarDate(expirationDate) || !/^[a-fA-F0-9]{32}$/.test(hash)) {
    return {
      valid: false,
      expired: true,
      expirationDate: null,
      daysRemaining: null,
      signatureMode: envSecretConfigured ? 'hmac-env' : 'format-check',
      envSecretConfigured,
      maskedKey: null,
    };
  }

  const todayStr = getMaputoToday();
  const expired = todayStr > expirationDate;

  const expMs = new Date(`${expirationDate}T00:00:00Z`).getTime();
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const daysRemaining = Math.ceil((expMs - todayMs) / (1000 * 60 * 60 * 24));

  let signatureValid = true;
  if (envSecretConfigured) {
    const expected = crypto.createHash('md5').update(`${expirationDate}${envSecret}`).digest('hex');
    const actualBuf = Buffer.from(hash.toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
    signatureValid =
      actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
  }

  const maskedKey = `${expirationDate}|${hash.slice(0, 6)}...${hash.slice(-4)}`;

  return {
    valid: !expired && signatureValid,
    expired,
    expirationDate,
    daysRemaining,
    signatureMode: envSecretConfigured ? 'hmac-env' : 'format-check',
    envSecretConfigured,
    maskedKey,
  };
}

export function generateLicenseKey(expirationDate: string): {
  licenseKey: string;
  info: LicenseInfo;
} {
  if (!isValidCalendarDate(expirationDate)) {
    throw new Error('Formato de data inválido. Use o formato YYYY-MM-DD com uma data válida.');
  }

  const todayStr = getMaputoToday();
  if (expirationDate < todayStr) {
    throw new Error('A data de expiração não pode ser anterior à data atual.');
  }

  const envSecret = process.env.SIVA_LICENSE_SECRET?.trim() || '';
  const signingSecret = envSecret || EPHEMERAL_FALLBACK_KEY;
  const hash = crypto.createHash('md5').update(`${expirationDate}${signingSecret}`).digest('hex');
  const licenseKey = `${expirationDate}|${hash}`;
  const info = evaluateLicense(licenseKey);

  return { licenseKey, info };
}
