import { checkout } from '@/lib/checkout';
import { isPlan, plans } from '@/lib/plans';
import { existingPaymentAction, approvalLink, paymentPayload, paymentCreateKey } from '@/lib/checkout-payment';
import { paypal } from '@/lib/paypal';
import { purchaseEmail } from '@/lib/purchase-contact';
import { orderPath } from '@/lib/purchase-routes';
import { ApiError, appUrl, body, db, hash, paymentEnvironment, rateLimit, route, rpc, websiteOrigin, env, uuid } from '@/lib/server';
export const runtime = 'nodejs';
export const maxDuration = 60;
export const POST = route(async req => {
  websiteOrigin(req); await rateLimit(req, 'order', 10);
  const session = await checkout(req), { plan,email,orderId } = await body(req);
  if (orderId != null && !uuid(orderId)) throw new ApiError('INVALID_ORDER');
  let order;
  if(orderId){
    const {data,error}=await db().from('orders').select('*').eq('id',orderId).eq('purchase_id',session.id).maybeSingle();
    if(error)throw new ApiError('STORAGE_UNAVAILABLE',503);
    if(!data)throw new ApiError('ORDER_NOT_FOUND',404);
    if(data.status==='paid')return {orderId,approvalUrl:appUrl()+orderPath('/checkout/success',orderId)};
    if(data.closed_at||['cancelled','expired'].includes(data.status))return {orderId,approvalUrl:appUrl()+'/pricing'};
    if(data.capture_started_at||data.status!=='created')return {orderId,approvalUrl:appUrl()+orderPath('/checkout/pending',orderId)};
    if(Date.parse(data.checkout_expires_at)<=Date.now())return {orderId,approvalUrl:appUrl()+'/pricing'};
    if(!data.purchase_email)throw new ApiError('PURCHASE_EMAIL_MISSING',409);
    // Expected-order guard prevents a concurrent close from creating another internal order.
    order=await rpc('reserve_checkout_order',{p_purchase:session.id,p_website:hash(session.secret),p_plan:data.plan,p_amount:data.amount_minor,p_email:data.purchase_email,p_expected:data.id});
  }else{
    if (!isPlan(plan)) throw new ApiError('INVALID_PLAN');
    let contact;try{contact=purchaseEmail(email);}catch{throw new ApiError('INVALID_PURCHASE_EMAIL');}
    order = await rpc('reserve_checkout_order', { p_purchase: session.id, p_website: hash(session.secret), p_plan: plan, p_amount: plans[plan].cents,p_email:contact,p_expected:null });
  }
  if (order.status !== 'created') throw new ApiError('ORDER_ALREADY_PROCESSED', 409);
  const receipt = appUrl() + orderPath('/payment/return', order.id);
  try{
  if(order.provider_order_id){
    const existing=await paypal(`/v2/checkout/orders/${encodeURIComponent(order.provider_order_id)}`);
    const action=existingPaymentAction(existing,order.provider_order_id,paymentEnvironment());
    if(order.capture_started_at || action.kind==='confirm')return {orderId:order.id,approvalUrl:receipt};
    if(Date.parse(order.checkout_expires_at)<=Date.now())throw new ApiError('ORDER_CHECKOUT_EXPIRED',409);
    if(action.kind==='resume')return {orderId:order.id,approvalUrl:action.url};
    // Only an explicitly VOIDED provider order with no payments can be replaced.
  }
  if(Date.parse(order.checkout_expires_at)<=Date.now())throw new ApiError('ORDER_CHECKOUT_EXPIRED',409);
  const created = await paypal('/v2/checkout/orders', 'POST',paymentPayload(order,env('PAYPAL_MERCHANT_ID'),appUrl()),paymentCreateKey(order.id,order.provider_order_id));
  const approval=approvalLink(created,paymentEnvironment());
  let attach=db().from('orders').update({provider_order_id:created.id})
    .eq('id',order.id).eq('purchase_id',session.id).eq('status','created').is('closed_at',null).is('capture_started_at',null)
    .gt('checkout_expires_at',new Date().toISOString());
  attach=order.provider_order_id ? attach.in('provider_order_id',[order.provider_order_id,created.id]) : attach.or(`provider_order_id.is.null,provider_order_id.eq.${created.id}`);
  const {data:attached,error}=await attach.select('id').maybeSingle();
  if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  if (!attached || Date.parse(order.checkout_expires_at) <= Date.now()) throw new ApiError('ORDER_CHECKOUT_EXPIRED', 409);
  return { orderId: order.id, approvalUrl: approval };
  }catch(error){
    if(error instanceof ApiError)throw error;
    if(error instanceof Error&&['PAYMENT_REQUIRES_REVIEW','PAYPAL_APPROVAL_UNAVAILABLE'].includes(error.message))throw new ApiError(error.message,409);
    throw error;
  }
});
