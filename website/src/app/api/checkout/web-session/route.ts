import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ApiError, db, hash, rateLimit, requirePaymentEnvironment, token, websiteOrigin } from '@/lib/server';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    requirePaymentEnvironment(); websiteOrigin(req); await rateLimit(req, 'web-purchase-session', 10);
    // The browser never supplies an installation ID or receives a poll token.
    // Website purchases are claimed later through confirmed purchase email.
    const id = randomUUID(), secret = token();
    const { error } = await db().from('purchase_sessions').insert({
      id, installation_id: randomUUID(), source: 'website',
      poll_hash: hash(token()), ticket_hash: hash(token()),
      ticket_used_at: new Date().toISOString(), website_hash: hash(secret),
    });
    if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
    const response = NextResponse.json({ ready: true }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set('tc_checkout', `${id}.${secret}`, {
      httpOnly: true, secure: req.nextUrl.protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 86400,
    });
    return response;
  } catch (error) {
    const failure = error instanceof ApiError ? error : new ApiError('INTERNAL_ERROR', 500);
    return NextResponse.json({ error: failure.code }, { status: failure.status, headers: { 'Cache-Control': 'no-store' } });
  }
}
