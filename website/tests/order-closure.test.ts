import { test } from 'node:test';
import assert from 'node:assert/strict';
import { providerClosure, providerPaymentDeclined } from '../src/lib/order-closure.ts';

test('only orders without approval or with terminal nonpayment can close', () => {
  assert.equal(providerClosure({ status: 'CREATED' }), 'unapproved');
  assert.equal(providerClosure({ status: 'PAYER_ACTION_REQUIRED' }), 'unapproved');
  assert.equal(providerClosure({ status: 'VOIDED' }), 'terminal_unpaid');
  assert.equal(providerClosure({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ status: 'DECLINED' }] } }] }), 'terminal_unpaid');
  for (const status of ['APPROVED', 'COMPLETED', 'SAVED', 'FUTURE_STATE']) {
    assert.equal(providerClosure({ status }), 'confirming');
  }
  assert.equal(providerClosure({ status: 'VOIDED', purchase_units: [{ payments: { captures: [{ status: 'PENDING' }] } }] }), 'confirming');
  assert.equal(providerClosure({ status: 'CREATED', purchase_units: [{ payments: { authorizations: [{}] } }] }), 'confirming');
});

test('failure requires explicit declined capture evidence and never labels pending or mixed payments failed', () => {
  const data = (status: string, ...captures: string[]) => ({ status, purchase_units: [{ payments: { captures: captures.map(status => ({ status })) } }] });
  assert.equal(providerPaymentDeclined(data('COMPLETED', 'DECLINED')), true);
  assert.equal(providerPaymentDeclined(data('COMPLETED', 'DECLINED', 'PENDING')), false);
  assert.equal(providerPaymentDeclined(data('COMPLETED', 'DECLINED', 'COMPLETED')), false);
  assert.equal(providerPaymentDeclined(data('APPROVED')), false);
  assert.equal(providerPaymentDeclined(data('COMPLETED')), false);
});
