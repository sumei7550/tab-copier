import { NextRequest, NextResponse } from 'next/server';
import { body, ApiError, appUrl, env } from '../../../lib/server';
import { readCopyQuota, signCopyQuota, mergeDailyQuota } from '../../../lib/copy-quota';

const path = '/api/copy-quota';
const cookieName = 'tc_copy_quota';
const headers = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') {
      throw new ApiError('INVALID_CONTENT_TYPE', 415);
    }
    const now = Date.now();
    const incoming = await body(req);
    if (!incoming || typeof incoming !== 'object' || typeof incoming.day !== 'string' || !/^(pending|\d{4}-\d{2}-\d{2})$/.test(incoming.day) ||
        !Number.isInteger(incoming.used) || incoming.used < 0 || incoming.used > 3) throw new ApiError('INVALID_COPY_QUOTA');
    const secret = env('TOKEN_DERIVATION_SECRET');
    const saved = readCopyQuota(req.cookies.get(cookieName)?.value, secret, now);
    const result = mergeDailyQuota(incoming, saved, now);
    const { day, used, resetAt } = result;
    const response = NextResponse.json(result, { headers });
    if (used > 0 && (saved?.day !== day || saved.used !== used)) {
      const quota = { day, used, expiresAt: resetAt };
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
