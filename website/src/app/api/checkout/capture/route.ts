import { checkout } from '@/lib/checkout';
import { paypal } from '@/lib/paypal';
import { settle } from '@/lib/settle';
import { providerPaymentDeclined } from '@/lib/order-closure';
import { ApiError, db, rateLimit, route, rpc, uuid, websiteOrigin } from '@/lib/server';
export const runtime = 'nodejs';
export const maxDuration=60;
export const POST = route(async req => {
  websiteOrigin(req); await rateLimit(req, 'capture', 15);
  const session = await checkout(req);
  const orderId = req.nextUrl.searchParams.get('order');
  const token = req.nextUrl.searchParams.get('token');
  if ((orderId && !uuid(orderId)) || (token && !/^[A-Z0-9]{1,64}$/.test(token))) {
    throw new ApiError('ORDER_NOT_FOUND', 404);
  }
  let query = db().from('orders').select('id,status,provider_order_id').eq('purchase_id', session.id).is('closed_at', null);
  if (orderId) query = query.eq('id', orderId);
  if (token) query = query.eq('provider_order_id', token);
  const { data: order, error } = await query.maybeSingle();
  if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  if (!order?.provider_order_id) throw new ApiError('ORDER_NOT_FOUND', 404);
  if(order.status==='review')return settle(order.provider_order_id);
  if (order.status !== 'created') return { status: order.status };
  if (!orderId && !token) throw new ApiError('ORDER_NOT_FOUND', 404);
  const provider = await paypal(`/v2/checkout/orders/${encodeURIComponent(order.provider_order_id)}`);
  if (provider?.id === order.provider_order_id && providerPaymentDeclined(provider)) return { status: 'failed' };
  if (provider?.id !== order.provider_order_id || !['APPROVED','COMPLETED'].includes(provider.status)) {
    throw new ApiError('PAYMENT_NOT_APPROVED', 409);
  }
  // Completed money movement is reconciled, not rejected by a new eligibility rule.
  if(provider.status==='COMPLETED')return settle(order.provider_order_id);
  const claimed = await rpc('claim_checkout_capture', { p_order: order.id, p_provider: order.provider_order_id });
  if (!claimed) {
    // The order may have settled or closed while PayPal was being consulted.
    const { data: latest, error: readError } = await db().from('orders').select('status')
      .eq('id', order.id).is('closed_at', null).maybeSingle();
    if (readError) throw new ApiError('STORAGE_UNAVAILABLE', 503);
    if (!latest) throw new ApiError('ORDER_NOT_FOUND', 404);
    return latest;
  }
  if (provider.status === 'APPROVED') {
    await paypal(`/v2/checkout/orders/${encodeURIComponent(order.provider_order_id)}/capture`, 'POST', {}, `capture-${order.id}`);
  }
  return settle(order.provider_order_id);
});
