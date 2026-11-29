export const pricingPath = '/pricing';

export function pricingEntry(ticket: string) {
  return `${pricingPath}#${new URLSearchParams({ ticket })}`;
}

export function orderPath(path: string, orderId: string) {
  return `${path}?${new URLSearchParams({ order: orderId })}`;
}

export function paymentResultPath(status: string, orderId: string) {
  const path = status === 'paid' ? '/checkout/success'
    : status === 'cancelled' || status === 'expired' ? '/checkout/cancel'
    : '/checkout/pending';
  return orderPath(path, orderId);
}

export function legacyCheckoutPath(search: string, ticket?: string | null) {
  if (ticket) return pricingEntry(ticket);
  const cancelled = new URLSearchParams(search).get('cancelled');
  if (cancelled === '1') return '/checkout/cancel';
  return cancelled ? orderPath('/checkout/cancel', cancelled) : pricingPath;
}
