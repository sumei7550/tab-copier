import { terminalPaymentStates } from './payment-poll';
import { isPlan, type Plan } from './plans';

export type CheckoutSession =
  | { kind: 'choose' }
  | { kind: 'resume'; orderId: string; plan: Plan; email: string | null; deadline: number; confirming: boolean }
  | { kind: 'result'; orderId: string; status: string };

export function orderDeadline(expiresAt: string, serverTime: number) {
  const remaining = Date.parse(expiresAt) - serverTime;
  if (!Number.isFinite(remaining)) throw new Error('We couldn’t check when your order expires. Refresh the page to try again.');
  return Date.now() + remaining;
}

export async function readCheckout(): Promise<CheckoutSession> {
  const response = await fetch('/api/checkout/status', { cache: 'no-store', signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!response) throw new Error('We couldn’t connect to checkout. Check your connection and refresh the page.');
  if (response.status === 401) throw new Error('To buy a plan, open Tab Copier in Chrome and select Upgrade to Pro.');
  if (!response.ok) throw new Error('We couldn’t load your checkout session. Please refresh and try again.');
  const { status, orderId, plan, email, expiresAt, serverTime, confirming } = await response.json();
  if (terminalPaymentStates.has(status) && typeof orderId === 'string') return { kind: 'result', orderId, status };
  if (status === 'created' && isPlan(plan) && typeof orderId === 'string') return {
    kind: 'resume', orderId, plan,
    email: typeof email === 'string' && email ? email : null,
    deadline: orderDeadline(expiresAt, serverTime),
    confirming: confirming === true,
  };
  if (status === 'not_created') return { kind: 'choose' };
  throw new Error('We couldn’t confirm your order status. Please refresh and try again.');
}

export async function loadCheckout(): Promise<CheckoutSession> {
  const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
  if (ticket) {
    history.replaceState(history.state, '', location.pathname + location.search);
    const response = await fetch('/api/checkout/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    if (!response?.ok) throw new Error('We couldn’t open this checkout link. Open Tab Copier in Chrome and select Upgrade to Pro to try again.');
  }
  return readCheckout();
}
