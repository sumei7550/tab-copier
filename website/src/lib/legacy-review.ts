// Never reopen a revoked license or a general review/dispute as a trial-gate repair.
export function legacyTrialReview(order:any,hasLicense:boolean){
  return order?.status==='review'&&order.plan==='trial'&&order.closed_at===null&&order.paid_at===null&&order.payer_ref===null&&typeof order.provider_order_id==='string'&&!!order.provider_order_id&&typeof order.provider_capture_id==='string'&&!!order.provider_capture_id&&!hasLicense;
}
