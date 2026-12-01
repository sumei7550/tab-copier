import {test} from 'node:test';
import assert from 'node:assert/strict';
import {legacyTrialReview} from '../src/lib/legacy-review.ts';
const order={status:'review',plan:'trial',closed_at:null,paid_at:null,payer_ref:null,provider_order_id:'PROVIDER',provider_capture_id:'CAPTURE'};
test('only the legacy unfulfilled trial-gate shape is eligible for a fresh PayPal verification',()=>{
  assert.equal(legacyTrialReview(order,false),true);
  assert.equal(legacyTrialReview(order,true),false);
  for(const patch of [{status:'refunded'},{status:'reversed'},{plan:'month'},{closed_at:'date'},{paid_at:'date'},{payer_ref:'payer'},{provider_capture_id:null},{provider_order_id:null}])assert.equal(legacyTrialReview({...order,...patch},false),false);
});
