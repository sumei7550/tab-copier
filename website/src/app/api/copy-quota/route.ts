import { NextRequest, NextResponse } from 'next/server';
import { body, ApiError, appUrl, env } from '../../../lib/server';
import { readCopyQuota, signCopyQuota, validCopyQuota } from '../../../lib/copy-quota';

const path = '/api/copy-quota';
const cookieName = 'tc_copy_quota';
const headers = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') {
      throw new ApiError('INVALID_CONTENT_TYPE', 415);
    }
    const now = Date.now();
    const incoming: unknown = await body(req);
    if (!validCopyQuota(incoming, now)) throw new ApiError('INVALID_COPY_QUOTA');
    const secret = env('TOKEN_DERIVATION_SECRET');
    const saved = readCopyQuota(req.cookies.get(cookieName)?.value, secret, now);
    const used = Math.max(incoming.used, saved?.day === incoming.day ? saved.used : 0);
    const response = NextResponse.json({ day: incoming.day, used }, { headers });
    if (used > 0 && (saved?.day !== incoming.day || saved.used !== used)) {
      const quota = { day: incoming.day, used, expiresAt: incoming.expiresAt };
      response.cookies.set(cookieName, signCopyQuota(quota, secret), {
        path, httpOnly: true, sameSite: 'strict',
        secure: appUrl().startsWith('https:'),
        expires: new Date(quota.expiresAt),
      });
    }
    return response;
  } catch (error) {
    const fault = error instanceof ApiError ? error : new ApiError('QUOTA_BACKUP_UNAVAILABLE', 503);
    return NextResponse.json({ error: fault.code }, { status: fault.status, headers });
  }
}
