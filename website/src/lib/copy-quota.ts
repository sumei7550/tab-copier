import { createHmac, timingSafeEqual } from 'node:crypto';

const hour = 3_600_000;
type CopyQuota = { day: string; used: number; expiresAt: number };

export function utcQuotaWindow(now: number) {
  const day = new Date(now).toISOString().slice(0, 10);
  return { day, serverNow: now, resetAt: Date.parse(day + 'T00:00:00Z') + 24 * hour };
}

export function mergeDailyQuota(incoming: {day: string; used: number}, saved: CopyQuota | null, now: number) {
  const window = utcQuotaWindow(now);
  return { ...window, used: Math.max(incoming.day === window.day || incoming.day === 'pending' ? incoming.used : 0, saved?.day === window.day ? saved.used : 0) };
}

export function validCopyQuota(value: unknown, now: number): value is CopyQuota {
  if (!value || typeof value !== 'object') return false;
  const { day, used, expiresAt } = value as Partial<CopyQuota>;
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (typeof used !== 'number' || !Number.isInteger(used) || used < 0 || used > 3) return false;
  if (typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + 26 * hour) return false;
  const utcMidnight = Date.parse(day + 'T00:00:00.000Z');
  return Number.isFinite(utcMidnight) && day === utcQuotaWindow(now).day &&
    expiresAt === utcMidnight + 24 * hour;
}

function signature(payload: string, secret: string) {
  return createHmac('sha256', secret).update('tab-copier:copy-quota:v1:' + payload).digest();
}

export function signCopyQuota(quota: CopyQuota, secret: string) {
  const payload = Buffer.from(JSON.stringify(quota)).toString('base64url');
  return payload + '.' + signature(payload, secret).toString('base64url');
}

export function readCopyQuota(cookie: string | undefined, secret: string, now: number): CopyQuota | null {
  const match = cookie?.match(/^([a-zA-Z0-9_-]{1,256})\.([a-zA-Z0-9_-]{43})$/);
  if (!match) return null;
  const proof = Buffer.from(match[2], 'base64url');
  if (!timingSafeEqual(proof, signature(match[1], secret))) return null;
  try {
    const quota: unknown = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    return validCopyQuota(quota, now) ? quota : null;
  } catch {
    return null;
  }
}
