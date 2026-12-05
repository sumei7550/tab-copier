import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existingPaymentAction, approvalLink, paymentPayload, paymentCreateKey } from '../src/lib/checkout-payment.ts';
const link={rel:'payer-action',href:'https://www.sandbox.paypal.com/checkoutnow?token=PROVIDER'};
test('resume reuses a live approval, confirms money movement, and only replaces voided unpaid sessions',()=>{
  assert.deepEqual(existingPaymentAction({id:'P',status:'CREATED',links:[link]},'P'),{kind:'resume',url:link.href});
  for(const status of ['APPROVED','COMPLETED'])assert.equal(existingPaymentAction({id:'P',status},'P').kind,'confirm');
  assert.equal(existingPaymentAction({id:'P',status:'VOIDED'},'P').kind,'replace');
  for(const status of ['CREATED','VOIDED'])assert.equal(existingPaymentAction({id:'P',status,purchase_units:[{payments:{captures:[{status:'PENDING'}]}}]},'P').kind,'confirm');
  assert.throws(()=>existingPaymentAction({id:'OTHER',status:'VOIDED'},'P'),/PAYMENT_REQUIRES_REVIEW/);
  assert.throws(()=>existingPaymentAction({id:'P',status:'UNKNOWN'},'P'),/PAYMENT_REQUIRES_REVIEW/);
  assert.throws(()=>existingPaymentAction({id:'P',status:'CREATED'},'P'),/PAYPAL_APPROVAL_UNAVAILABLE/);
});
test('PayPal payload keeps stored amount, currency, plan and internal order reference',()=>{
  const order={id:'internal',plan:'month',amount_minor:449,currency:'USD',purchase_email:'saved@example.com'};
  const payload=paymentPayload(order,'MERCHANT','https://checkout.example');
  assert.deepEqual(payload.purchase_units[0].amount,{currency_code:'USD',value:'4.49'});
  assert.equal(payload.purchase_units[0].custom_id,'internal');
  assert.equal(payload.payment_source.paypal.experience_context.cancel_url,'https://checkout.example/checkout/cancel?order=internal');
  assert.throws(()=>paymentPayload({...order,currency:'EUR'},'M','https://checkout.example'));
  assert.equal(order.purchase_email,'saved@example.com');
  assert.equal(paymentCreateKey('internal'),paymentCreateKey('internal'));
  assert.equal(paymentCreateKey('internal','OLD'),paymentCreateKey('internal','OLD'));
  assert.notEqual(paymentCreateKey('internal','OLD'),paymentCreateKey('internal'));
});
test('approval links must use trusted HTTPS PayPal origin',()=>{
  for(const href of ['http://www.sandbox.paypal.com/a','https://evil.example/a','https://user@www.sandbox.paypal.com/a','https://www.sandbox.paypal.com:444/a'])assert.throws(()=>approvalLink({links:[{rel:'approve',href}]}));
  assert.equal(approvalLink({links:[{rel:'approve',href:'https://www.paypal.com/checkoutnow?token=LIVE'}]},'live'),'https://www.paypal.com/checkoutnow?token=LIVE');
  assert.throws(()=>approvalLink({links:[link]},'live'),/PAYPAL_APPROVAL_UNAVAILABLE/);
  assert.throws(()=>approvalLink({links:[{rel:'approve',href:'https://www.paypal.com/checkoutnow'}]},'sandbox'),/PAYPAL_APPROVAL_UNAVAILABLE/);
});
