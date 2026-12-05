export const paymentEventTypes = new Set([
  'PAYMENT.CAPTURE.COMPLETED',
  'PAYMENT.CAPTURE.REFUNDED',
  'PAYMENT.CAPTURE.REVERSED',
]);

export type PaymentEvent = { id: string; event_type: string; resource?: any };
export type PaymentEventActions = {
  environment?: 'sandbox' | 'live';
  paypal: (path: string) => Promise<any>;
  orderStatus: (providerOrderId: string) => Promise<string | null>;
  settle: (providerOrderId: string) => Promise<unknown>;
  revoke: (providerOrderId: string, state: 'refunded' | 'reversed') => Promise<boolean>;
};

export function validPaymentEvent(event: any): event is PaymentEvent {
  return !!event && typeof event.id === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(event.id)
    && typeof event.event_type === 'string' && event.event_type.length <= 100;
}

export async function paymentEventOrderId(event: PaymentEvent, paypal: PaymentEventActions['paypal'], environment: 'sandbox'|'live' = 'sandbox'): Promise<string | null> {
  let orderId = event.resource?.supplementary_data?.related_ids?.order_id;
  if (!orderId) {
    const up = event.resource?.links?.find((link: any) => link?.rel === 'up')?.href;
    const hosts = environment === 'sandbox' ? ['api-m.sandbox.paypal.com','api.sandbox.paypal.com'] : ['api-m.paypal.com','api.paypal.com'];
    let upUrl: URL | null = null;
    try { if (typeof up === 'string') upUrl = new URL(up); } catch { /* Ignore invalid provider links. */ }
    const match = upUrl?.protocol === 'https:' && hosts.includes(upUrl.hostname) && !upUrl.port && !upUrl.username && !upUrl.password && !upUrl.search && !upUrl.hash
      ? upUrl.pathname.match(/^\/v2\/payments\/captures\/([A-Z0-9]+)$/) : null;
    if (match) {
      const capture = await paypal(`/v2/payments/captures/${match[1]}`);
      orderId = capture?.supplementary_data?.related_ids?.order_id;
    }
  }
  return typeof orderId === 'string' && /^[A-Z0-9]+$/.test(orderId) ? orderId : null;
}

export async function applyPaymentEvent(event: PaymentEvent, actions: PaymentEventActions): Promise<'applied' | 'ignored' | 'unknown_order'> {
  if (!paymentEventTypes.has(event.event_type)) return 'ignored';
  const orderId = await paymentEventOrderId(event, actions.paypal, actions.environment);
  if (!orderId) throw new Error('EVENT_REQUIRES_RECONCILIATION');
  const status = await actions.orderStatus(orderId);
  if (status === null) return 'unknown_order';
  if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
    // Success after a refund or review must not reissue access.
    if (['paid', 'refunded', 'reversed', 'review'].includes(status)) return 'ignored';
    await actions.settle(orderId);
  } else {
    const state = event.event_type === 'PAYMENT.CAPTURE.REFUNDED' ? 'refunded' : 'reversed';
    if (status === 'reversed' || status === state) return 'ignored';
    if (!await actions.revoke(orderId, state)) throw new Error('EVENT_REQUIRES_RECONCILIATION');
  }
  return 'applied';
}

export function nextPayPalEventsPath(links: any, environment: 'sandbox'|'live' = 'sandbox'): string | null {
  const href = Array.isArray(links) ? links.find(link => link?.rel === 'next')?.href : null;
  if (!href) return null;
  let url: URL;
  try { url = new URL(href); } catch { throw new Error('INVALID_PAYPAL_PAGE'); }
  const hosts = environment === 'sandbox' ? ['api-m.sandbox.paypal.com','api.sandbox.paypal.com'] : ['api-m.paypal.com','api.paypal.com'];
  if (url.protocol !== 'https:' || !hosts.includes(url.hostname) || url.port ||
      url.username || url.password || url.pathname !== '/v1/notifications/webhooks-events') {
    throw new Error('INVALID_PAYPAL_PAGE');
  }
  return url.pathname + url.search;
}

export async function scanRecentPaymentEvents(
  paypal: PaymentEventActions['paypal'], onEvent: (event: PaymentEvent) => Promise<void>, now = Date.now(), environment: 'sandbox'|'live' = 'sandbox',
): Promise<number> {
  const query = new URLSearchParams({
    start_time: new Date(now - 7 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    end_time: new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    page_size: '100',
  });
  let path: string | null = '/v1/notifications/webhooks-events?' + query;
  let seen = 0;
  for (let page = 0; page < 5 && path; page++) {
    const result = await paypal(path);
    if (!Array.isArray(result?.events)) throw new Error('INVALID_PAYPAL_PAGE');
    for (const event of result.events) {
      if (!validPaymentEvent(event)) throw new Error('INVALID_PAYPAL_PAGE');
      if (paymentEventTypes.has(event.event_type)) { await onEvent(event); seen++; }
    }
    path = nextPayPalEventsPath(result.links, environment);
  }
  if (path) throw new Error('PAYPAL_PAGE_LIMIT');
  return seen;
}
