import { createHash, timingSafeEqual } from 'node:crypto';

export function cronAuthorized(header: string | null, secret: string): boolean {
  if (!secret || !header?.startsWith('Bearer ')) return false;
  const supplied = header.slice(7);
  if (!supplied || supplied.length > 512) return false;
  return timingSafeEqual(createHash('sha256').update(supplied).digest(),
    createHash('sha256').update(secret).digest());
}
