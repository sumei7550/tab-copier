import { checkout } from '@/lib/checkout';
import { currentCheckoutOrder } from '@/lib/checkout-order';
import { providerClosure } from '@/lib/order-closure';
import { paypal } from '@/lib/paypal';
import { ApiError, body, rateLimit, route, rpc, uuid, websiteOrigin } from '@/lib/server';

export const runtime = 'nodejs';

export const POST = route(async req => {
  websiteOrigin(req);
  await rateLimit(req, 'close-order', 20);
  const session = await checkout(req);
  const input = await body(req);
  if (!uuid(input?.orderId) || !['cancelled', 'expired'].includes(input?.reason)) {
    throw new ApiError('INVALID_ORDER_CLOSE');
  }

  const order = await currentCheckoutOrder(session.id);
  if (!order) return { status: 'not_created' };
  if (order.id !== input.orderId) return { status: 'changed' };
  if (order.status !== 'created') return { status: order.status, orderId: order.id };
  if (input.reason === 'expired' && Date.parse(order.checkout_expires_at) > Date.now()) {
    return { status: 'created', expiresAt: order.checkout_expires_at, serverTime: Date.now() };
  }

  let providerUnpaid = false;
  if (order.provider_order_id) {
    const provider = await paypal(`/v2/checkout/orders/${encodeURIComponent(order.provider_order_id)}`);
    if (!provider || provider.id !== order.provider_order_id) throw new ApiError('PAYMENT_REQUIRES_REVIEW', 409);
    const state = providerClosure(provider);
    if (state === 'confirming' || (order.capture_started_at && state !== 'terminal_unpaid')) {
      return { status: 'confirming', orderId: order.id };
    }
    providerUnpaid = state === 'terminal_unpaid';
  }

  const closed = await rpc('close_checkout_order', {
    p_order: order.id,
    p_provider: order.provider_order_id,
    p_reason: input.reason,
    p_provider_unpaid: providerUnpaid,
  });
  if (closed) return { status: input.reason };

  // A concurrent provider attachment, capture or settlement may have won.
  const latest = await currentCheckoutOrder(session.id);
  if (!latest || latest.id !== order.id) return { status: 'changed' };
  if (latest.status !== 'created') return { status: latest.status, orderId: latest.id };
  if (latest.capture_started_at) return { status: 'confirming', orderId: latest.id };
  return { status: 'changed' };
});
