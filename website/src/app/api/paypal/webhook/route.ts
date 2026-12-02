import { ApiError, body, env, route } from '@/lib/server';
import { paypal } from '@/lib/paypal';
import { recordPaymentEvent } from '@/lib/payment-event-service';
export const runtime = 'nodejs';
export const POST = route(async req => {
  const event = await body(req);
  const verification = await paypal('/v1/notifications/verify-webhook-signature', 'POST', {
    auth_algo: req.headers.get('paypal-auth-algo'), cert_url: req.headers.get('paypal-cert-url'),
    transmission_id: req.headers.get('paypal-transmission-id'), transmission_sig: req.headers.get('paypal-transmission-sig'),
    transmission_time: req.headers.get('paypal-transmission-time'), webhook_id: env('PAYPAL_WEBHOOK_ID'), webhook_event: event,
  });
  if (verification.verification_status !== 'SUCCESS') throw new ApiError('INVALID_WEBHOOK', 401);
  await recordPaymentEvent(event);
  return { received: true };
});
