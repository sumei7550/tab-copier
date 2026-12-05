import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPaymentEvent, nextPayPalEventsPath, scanRecentPaymentEvents, validPaymentEvent } from '../src/lib/payment-events.ts';
import { cronAuthorized } from '../src/lib/cron-auth.ts';

const event = (type: string, resource: any = { supplementary_data: { related_ids: { order_id: 'ORDER123' } } }) =>
  ({ id: 'EVT123', event_type: type, resource });

test('accepts PayPal webhook IDs with hyphens and rejects unsafe IDs', () => {
  assert.equal(validPaymentEvent({ ...event('PAYMENT.CAPTURE.COMPLETED'), id: 'WH-3F562076HD293871E-75F399086E414290U' }), true);
  assert.equal(validPaymentEvent({ ...event('PAYMENT.CAPTURE.COMPLETED'), id: '../other' }), false);
});

test('reconciliation settles only unpaid captures and never reopens revoked orders', async () => {
  let status: string | null = 'created', settled = 0, revoked = 0;
  const actions = {
    paypal: async () => { throw Error('unexpected PayPal lookup'); },
    orderStatus: async () => status,
    settle: async () => { settled++; },
    revoke: async () => { revoked++; return true; },
  };
  const completed = event('PAYMENT.CAPTURE.COMPLETED');
  assert.equal(await applyPaymentEvent(completed, actions), 'applied');
  assert.equal(settled, 1);
  for (status of ['paid', 'refunded', 'reversed', 'review']) {
    assert.equal(await applyPaymentEvent(completed, actions), 'ignored');
  }
  assert.equal(settled, 1);
  status = null;
  assert.equal(await applyPaymentEvent(completed, actions), 'unknown_order');
  assert.equal(settled, 1);
  assert.equal(revoked, 0);
});

test('refund and reversal remain idempotent and cannot downgrade a reversed order', async () => {
  let status = 'paid';
  const changes: string[] = [];
  const actions = {
    paypal: async () => { throw Error('unexpected PayPal lookup'); },
    orderStatus: async () => status,
    settle: async () => { throw Error('refund must not settle'); },
    revoke: async (_order: string, state: 'refunded' | 'reversed') => { changes.push(state); status = state; return true; },
  };
  const refund = event('PAYMENT.CAPTURE.REFUNDED');
  const reversal = event('PAYMENT.CAPTURE.REVERSED');
  assert.equal(await applyPaymentEvent(refund, actions), 'applied');
  assert.equal(await applyPaymentEvent(refund, actions), 'ignored');
  assert.equal(await applyPaymentEvent(reversal, actions), 'applied');
  assert.equal(await applyPaymentEvent(refund, actions), 'ignored');
  assert.deepEqual(changes, ['refunded', 'reversed']);
});

test('refund may resolve its order through the trusted PayPal capture link', async () => {
  const lookedUp: string[] = [], revoked: string[] = [];
  const refund = event('PAYMENT.CAPTURE.REFUNDED', {
    links: [{ rel: 'up', href: 'https://api-m.sandbox.paypal.com/v2/payments/captures/CAP123' }],
  });
  const actions = {
    paypal: async (path: string) => { lookedUp.push(path); return { supplementary_data: { related_ids: { order_id: 'ORDER123' } } }; },
    orderStatus: async () => 'paid',
    settle: async () => { throw Error('unexpected settle'); },
    revoke: async (order: string) => { revoked.push(order); return true; },
  };
  assert.equal(await applyPaymentEvent(refund, actions), 'applied');
  assert.deepEqual(lookedUp, ['/v2/payments/captures/CAP123']);
  assert.deepEqual(revoked, ['ORDER123']);
  refund.resource.links[0].href = 'https://example.com/v2/payments/captures/CAP123';
  await assert.rejects(applyPaymentEvent(refund, actions), /EVENT_REQUIRES_RECONCILIATION/);
  assert.equal(lookedUp.length, 1);
});

test('live event links accept only live PayPal hosts', async () => {
  const live = event('PAYMENT.CAPTURE.REFUNDED', { links: [{ rel: 'up', href: 'https://api-m.paypal.com/v2/payments/captures/CAP123' }] });
  const actions = { environment: 'live' as const, paypal: async () => ({ supplementary_data: { related_ids: { order_id: 'ORDER123' } } }), orderStatus: async () => 'paid', settle: async () => {}, revoke: async () => true };
  assert.equal(await applyPaymentEvent(live, actions), 'applied');
  live.resource.links[0].href = 'https://api-m.sandbox.paypal.com/v2/payments/captures/CAP123';
  await assert.rejects(applyPaymentEvent(live, actions), /EVENT_REQUIRES_RECONCILIATION/);
  assert.equal(nextPayPalEventsPath([{ rel: 'next', href: 'https://api-m.paypal.com/v1/notifications/webhooks-events?page=2' }], 'live'), '/v1/notifications/webhooks-events?page=2');
  assert.throws(() => nextPayPalEventsPath([{ rel: 'next', href: 'https://api-m.sandbox.paypal.com/v1/notifications/webhooks-events?page=2' }], 'live'), /INVALID_PAYPAL_PAGE/);
});

test('recent PayPal event scan follows only trusted pagination and rejects incomplete scans', async () => {
  const visited: string[] = [], processed: string[] = [];
  const paypal = async (path: string) => {
    visited.push(path);
    return visited.length === 1
      ? { events: [event('PAYMENT.CAPTURE.COMPLETED')], links: [{ rel: 'next', href: 'https://api-m.sandbox.paypal.com/v1/notifications/webhooks-events?page=2' }] }
      : { events: [{ ...event('OTHER.EVENT'), id: 'EVT999' }, { ...event('PAYMENT.CAPTURE.REFUNDED'), id: 'EVT456' }], links: [] };
  };
  const count = await scanRecentPaymentEvents(paypal, async item => { processed.push(item.id); }, Date.parse('2026-12-02T00:00:00Z'));
  assert.equal(count, 2);
  assert.deepEqual(processed, ['EVT123', 'EVT456']);
  assert.match(visited[0], /start_time=2026-11-25/);
  assert.match(visited[0], /start_time=2026-11-25T00%3A00%3A00Z/);
  assert.match(visited[0], /end_time=2026-12-02T00%3A00%3A00Z/);
  assert.doesNotMatch(visited[0], /\.000Z/);
  assert.equal(visited[1], '/v1/notifications/webhooks-events?page=2');
  assert.throws(() => nextPayPalEventsPath([{ rel: 'next', href: 'https://evil.example/v1/notifications/webhooks-events' }]), /INVALID_PAYPAL_PAGE/);
  let pages = 0;
  await assert.rejects(scanRecentPaymentEvents(async () => {
    pages++;
    return { events: [], links: [{ rel: 'next', href: 'https://api-m.sandbox.paypal.com/v1/notifications/webhooks-events?page=2' }] };
  }, async () => {}), /PAYPAL_PAGE_LIMIT/);
  assert.equal(pages, 5);
});

test('cron endpoint secret requires an exact bearer token', () => {
  assert.equal(cronAuthorized('Bearer secret', 'secret'), true);
  for (const header of [null, 'secret', 'Bearer wrong', 'Bearer secret-extra']) {
    assert.equal(cronAuthorized(header, 'secret'), false);
  }
  assert.equal(cronAuthorized('Bearer secret', ''), false);
});
