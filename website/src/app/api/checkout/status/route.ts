import { checkout } from '@/lib/checkout';
import { currentCheckoutOrder } from '@/lib/checkout-order';
import { ApiError, db, route, uuid } from '@/lib/server';
export const runtime = 'nodejs';
export const GET = route(async req => {
  const session = await checkout(req);
  const orderId = req.nextUrl.searchParams.get('order');
  const token = req.nextUrl.searchParams.get('token');
  if (orderId !== null || token !== null) {
    if ((orderId !== null && !uuid(orderId)) || (token !== null && !/^[A-Z0-9]{1,64}$/.test(token))) {
      throw new ApiError('ORDER_NOT_FOUND', 404);
    }
    let query = db().from('orders').select('id,status,close_reason,capture_started_at,checkout_expires_at').eq('purchase_id', session.id);
    if (orderId) query = query.eq('id', orderId);
    if (token) query = query.eq('provider_order_id', token);
    const { data, error } = await query.maybeSingle();
    if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
    if (!data) throw new ApiError('ORDER_NOT_FOUND', 404);
    return {
      orderId: data.id,
      status: data.close_reason ?? data.status,
      source: session.source,
      confirming: !!data.capture_started_at,
      resumable: !data.close_reason && data.status === 'created' && !data.capture_started_at
        && Date.parse(data.checkout_expires_at) > Date.now(),
    };
  }
  const order = await currentCheckoutOrder(session.id);
  return {
    status: order?.status ?? 'not_created',
    source: session.source,
    orderId: order?.id ?? null,
    plan: order?.plan ?? null,
    email: order?.purchase_email ?? null,
    expiresAt: order?.checkout_expires_at ?? null,
    confirming: !!order?.capture_started_at,
    serverTime: Date.now(),
  };
});
