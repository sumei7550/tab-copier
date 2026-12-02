import { ApiError, db, env, route } from '@/lib/server';
import { cronAuthorized } from '@/lib/cron-auth';
import { paypal } from '@/lib/paypal';

export const runtime = 'nodejs';

// Temporary, single-transaction sandbox verification. Remove after the test.
const target = {
  id: '3f91b851-a8b6-4fc3-b539-5e74f954c047',
  orderId: '8DF18093PA565661J',
  captureId: '05U76695BG646522V',
};

export const GET = route(async req => {
  if (!cronAuthorized(req.headers.get('authorization'), env('CRON_SECRET'))) {
    throw new ApiError('UNAUTHORIZED', 401);
  }
  const { data: order, error } = await db().from('orders')
    .select('id,plan,amount_minor,currency,environment,status,provider_order_id,provider_capture_id')
    .eq('id', target.id).single();
  if (error || !order) throw new ApiError('TEST_ORDER_NOT_FOUND', 409);
  if (order.plan !== 'trial' || order.amount_minor !== 99 || order.currency !== 'USD' ||
      order.environment !== 'sandbox' || order.status !== 'paid' ||
      order.provider_order_id !== target.orderId || order.provider_capture_id !== target.captureId) {
    throw new ApiError('TEST_ORDER_CHANGED', 409);
  }
  const capture = await paypal(`/v2/payments/captures/${target.captureId}`);
  if (capture?.id !== target.captureId || capture?.status !== 'COMPLETED' ||
      capture?.amount?.value !== '0.99' || capture?.amount?.currency_code !== 'USD' ||
      capture?.supplementary_data?.related_ids?.order_id !== target.orderId ||
      capture?.payee?.merchant_id !== env('PAYPAL_MERCHANT_ID')) {
    throw new ApiError('TEST_CAPTURE_MISMATCH', 409);
  }
  const refund = await paypal(`/v2/payments/captures/${target.captureId}/refund`, 'POST',
    { amount: { value: '0.99', currency_code: 'USD' } }, target.id);
  if (typeof refund?.id !== 'string' || typeof refund?.status !== 'string') {
    throw new ApiError('INVALID_REFUND_RESPONSE', 502);
  }
  console.log('Sandbox test refund requested', target.id, refund.id, refund.status);
  return { orderId: target.id, refundId: refund.id, status: refund.status };
});
