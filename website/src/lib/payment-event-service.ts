import 'server-only';
import { ApiError, db, paymentEnvironment, rpc } from './server';
import { paypal } from './paypal';
import { settle } from './settle';
import { applyPaymentEvent, validPaymentEvent, type PaymentEvent } from './payment-events';

export async function recordPaymentEvent(event: PaymentEvent) {
  if (!validPaymentEvent(event)) throw new ApiError('INVALID_EVENT');
  const store = db();
  const { error: insertError } = await store.from('payment_events').upsert(
    { id: event.id, event_type: event.event_type }, { onConflict: 'id', ignoreDuplicates: true });
  if (insertError) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  const { data: saved, error: readError } = await store.from('payment_events')
    .select('event_type,processed_at').eq('id', event.id).single();
  if (readError || !saved) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  if (saved.event_type !== event.event_type) throw new ApiError('EVENT_REQUIRES_RECONCILIATION', 503);
  if (saved.processed_at) return 'already_processed';
  let result: Awaited<ReturnType<typeof applyPaymentEvent>>;
  try {
    result = await applyPaymentEvent(event, {
      environment: paymentEnvironment(),
      paypal,
      orderStatus: async providerOrderId => {
        const { data, error } = await store.from('orders').select('status')
          .eq('provider_order_id', providerOrderId).maybeSingle();
        if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
        return data?.status ?? null;
      },
      settle,
      revoke: async (providerOrderId, state) => !!await rpc('revoke_order', {
        p_provider_order: providerOrderId, p_state: state,
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'EVENT_REQUIRES_RECONCILIATION') {
      throw new ApiError('EVENT_REQUIRES_RECONCILIATION', 503);
    }
    throw error;
  }
  if (result === 'unknown_order') {
    throw new ApiError('EVENT_REQUIRES_RECONCILIATION', 503);
  }
  const { error } = await store.from('payment_events').update({ processed_at: new Date().toISOString() }).eq('id', event.id);
  if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  return result;
}
