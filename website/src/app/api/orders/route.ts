import { checkout } from '@/lib/checkout';
import { isPlan, plans, price } from '@/lib/plans';
import { paypal } from '@/lib/paypal';
import { purchaseEmail } from '@/lib/purchase-contact';
import { orderPath } from '@/lib/purchase-routes';
import { ApiError, appUrl, body, db, hash, rateLimit, route, rpc, websiteOrigin, env, uuid } from '@/lib/server';
export const runtime = 'nodejs';
export const POST = route(async req => {
  websiteOrigin(req); await rateLimit(req, 'order', 10);
  const session = await checkout(req), { plan,email,orderId } = await body(req);
  if (!isPlan(plan)) throw new ApiError('INVALID_PLAN');
  if (orderId != null && !uuid(orderId)) throw new ApiError('INVALID_ORDER');
  let contact;try{contact=purchaseEmail(email);}catch{throw new ApiError('INVALID_PURCHASE_EMAIL');}
  const order = await rpc('reserve_checkout_order', { p_purchase: session.id, p_website: hash(session.secret), p_plan: plan, p_amount: plans[plan].cents,p_email:contact,p_expected:orderId??null });
  if (order.status !== 'created') throw new ApiError('ORDER_ALREADY_PROCESSED', 409);
  const receipt = appUrl() + orderPath('/payment/return', order.id);
  if(order.provider_order_id){
    const existing=await paypal(`/v2/checkout/orders/${encodeURIComponent(order.provider_order_id)}`);
    if(order.capture_started_at || ['APPROVED','COMPLETED'].includes(existing.status))return {orderId:order.id,approvalUrl:receipt};
    if(Date.parse(order.checkout_expires_at)<=Date.now())throw new ApiError('ORDER_CHECKOUT_EXPIRED',409);
    const link=existing.links?.find((x:any)=>['payer-action','approve'].includes(x.rel))?.href;
    if(!link||new URL(link).hostname!=='www.sandbox.paypal.com')throw new ApiError('PAYMENT_REQUIRES_REVIEW',409);
    return {orderId:order.id,approvalUrl:link};
  }
  if(Date.parse(order.checkout_expires_at)<=Date.now())throw new ApiError('ORDER_CHECKOUT_EXPIRED',409);
  // Stable idempotency key makes a lost create response safely retryable.
  const created = await paypal('/v2/checkout/orders', 'POST', {
    intent: 'CAPTURE', purchase_units: [{ custom_id: order.id, payee: { merchant_id: env('PAYPAL_MERCHANT_ID') }, amount: { currency_code: 'USD', value: price(plan) }, description: `Tab Copier Pro — ${plans[plan].name}` }],
    payment_source: { paypal: { experience_context: { shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW', return_url: receipt, cancel_url: appUrl() + orderPath('/checkout/cancel', order.id) } } },
  }, order.id);
  const { data: attached, error } = await db().from('orders').update({ provider_order_id: created.id })
    .eq('id', order.id).eq('status','created').is('closed_at',null)
    .or(`provider_order_id.is.null,provider_order_id.eq.${created.id}`).select('id').maybeSingle();
  if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  if (!attached || Date.parse(order.checkout_expires_at) <= Date.now()) throw new ApiError('ORDER_CHECKOUT_EXPIRED', 409);
  const approval = created.links?.find((x: any) => ['payer-action', 'approve'].includes(x.rel))?.href;
  if (!approval || new URL(approval).hostname !== 'www.sandbox.paypal.com') throw new ApiError('PAYPAL_APPROVAL_UNAVAILABLE', 502);
  return { orderId: order.id, approvalUrl: approval };
});
