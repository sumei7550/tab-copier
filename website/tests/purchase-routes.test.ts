import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyCheckoutPath, orderPath, paymentResultPath, pricingEntry } from '../src/lib/purchase-routes.ts';

test('new and legacy entry URLs preserve one-time tickets in the fragment', () => {
  const ticket = 'sample+one-time/token';
  const entry = new URL(pricingEntry(ticket), 'https://checkout.example');
  assert.equal(entry.pathname, '/pricing');
  assert.equal(entry.search, '');
  assert.equal(new URLSearchParams(entry.hash.slice(1)).get('ticket'), ticket);
  assert.equal(legacyCheckoutPath('', ticket), pricingEntry(ticket));
  assert.equal(legacyCheckoutPath(''), '/pricing');
});

test('old PayPal cancellation URLs preserve the order reference where available', () => {
  assert.equal(legacyCheckoutPath('?cancelled=1'), '/checkout/cancel');
  assert.equal(legacyCheckoutPath('?cancelled=old-order'), '/checkout/cancel?order=old-order');
  assert.equal(orderPath('/checkout/resume', 'id&plan=trial'), '/checkout/resume?order=id%26plan%3Dtrial');
});

test('only a verified paid state routes to success', () => {
  assert.equal(paymentResultPath('paid', 'order-1'), '/checkout/success?order=order-1');
  for (const state of ['created', 'APPROVED', 'COMPLETED', 'review', 'refunded', 'reversed', 'unknown']) {
    assert.equal(paymentResultPath(state, 'order-1'), '/checkout/pending?order=order-1');
  }
  for (const state of ['cancelled', 'expired']) {
    assert.equal(paymentResultPath(state, 'order-1'), '/checkout/cancel?order=order-1');
  }
});
