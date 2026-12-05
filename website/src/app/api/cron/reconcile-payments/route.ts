import { ApiError, db, env, paymentEnvironment, route } from '@/lib/server';
import { paypal } from '@/lib/paypal';
import { cronAuthorized } from '@/lib/cron-auth';
import { recordPaymentEvent } from '@/lib/payment-event-service';
import { paymentEventOrderId, scanRecentPaymentEvents } from '@/lib/payment-events';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const GET = route(async req => {
  if (!cronAuthorized(req.headers.get('authorization'), env('CRON_SECRET'))) {
    throw new ApiError('UNAUTHORIZED', 401);
  }
  const store = db();
  const { data: pending, error } = await store.from('payment_events')
    .select('id,event_type').is('processed_at', null)
    .order('received_at', { ascending: true }).limit(20);
  if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  let retried = 0, discovered = 0, failed = 0;
  for (const row of pending ?? []) {
    try {
      const event = await paypal(`/v1/notifications/webhooks-events/${encodeURIComponent(row.id)}`);
      if (event?.id !== row.id || event?.event_type !== row.event_type) throw new Error('EVENT_MISMATCH');
      await recordPaymentEvent(event);
      retried++;
    } catch (failure) {
      failed++;
      console.error('Payment event retry failed', row.id, failure instanceof ApiError ? failure.code : 'PROCESSING_FAILED');
    }
  }
  try {
    await scanRecentPaymentEvents(paypal, async event => {
      try {
        const orderId = await paymentEventOrderId(event, paypal, paymentEnvironment());
        if (!orderId) throw new Error('EVENT_REQUIRES_RECONCILIATION');
        const { data: order, error: lookupError } = await store.from('orders')
          .select('id').eq('provider_order_id', orderId).maybeSingle();
        if (lookupError) throw new ApiError('STORAGE_UNAVAILABLE', 503);
        if (!order) return; // Another app event, or an order that has not yet attached.
        const outcome = await recordPaymentEvent(event);
        if (outcome !== 'already_processed') discovered++;
      } catch (failure) {
        failed++;
        console.error('Payment event reconciliation failed', event.id, failure instanceof ApiError ? failure.code : 'PROCESSING_FAILED');
      }
    }, Date.now(), paymentEnvironment());
  } catch (failure) {
    failed++;
    console.error('PayPal event scan failed', failure instanceof Error ? failure.message : 'UNKNOWN');
  }
  if (failed) throw new ApiError('RECONCILIATION_INCOMPLETE', 503);
  return { retried, discovered };
});
