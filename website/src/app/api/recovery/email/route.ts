import {ApiError,appUrl,bearer,body,db,env,hash,paymentEnvironment,rateLimit,route,rpc,token,uuid} from '@/lib/server';
import {purchaseEmail} from '@/lib/purchase-contact';
import {paypalClient} from '@/lib/paypal';
import {verifiedCapture} from '@/lib/payment-validation';
import {sendRecoveryEmail} from '@/lib/recovery-email';

export const runtime='nodejs';
export const maxDuration=60;
export const POST=route(async req=>{
  await rateLimit(req,'recovery-email',10);
  const input=await body(req),recoveryId=input?.recoveryId,rawEmail=input?.email;
  const purpose=input?.purpose===undefined?'recovery':input.purpose;
  if(!['recovery','activation'].includes(purpose))throw new ApiError('INVALID_RECOVERY_INPUT');
  if(!uuid(recoveryId))throw new ApiError('INVALID_RECOVERY_INPUT');
  let email:string;try{email=purchaseEmail(rawEmail);}catch{throw new ApiError('INVALID_PURCHASE_EMAIL');}
  const secret=bearer(req);
  env('RESEND_API_KEY');
  const emailHash=hash(`${env('TOKEN_DERIVATION_SECRET')}:recovery-email:${email}`);
  const reserved=await rpc('reserve_recovery_email',{p_session:recoveryId,p_secret:hash(secret),p_email_hash:emailHash});
  if(!reserved)throw new ApiError('RATE_LIMITED',429);

  // The caller has a recovery session; rate limits bound purchase-email lookups.
  const store=db();
  const {data:orders,error}=await store.from('orders')
    .select('id,purchase_id,plan,provider_order_id,provider_capture_id,status,purchase_email,paid_at')
    .eq('environment',paymentEnvironment()).eq('purchase_email',email).eq('status','paid')
    .order('paid_at',{ascending:false}).limit(20);
  if(error)throw new ApiError('STORAGE_UNAVAILABLE',503);
  const candidates=[];
  for(const order of orders??[]){
    const {data:license,error:licenseError}=await store.from('licenses').select('id,first_activated_at,expires_at,revoked_at').eq('order_id',order.id).maybeSingle();
    if(licenseError)throw new ApiError('STORAGE_UNAVAILABLE',503);
    if(!license||license.revoked_at||(license.expires_at&&Date.parse(license.expires_at)<=Date.now()))continue;
    if(purpose==='activation'){
      if(license.first_activated_at)continue;
      const {data:purchase,error:purchaseError}=await store.from('purchase_sessions').select('source').eq('id',order.purchase_id).maybeSingle();
      if(purchaseError)throw new ApiError('STORAGE_UNAVAILABLE',503);
      if(purchase?.source!=='website')continue;
    }
    candidates.push({order,license});
  }
  const planRank=(plan:string)=>plan==='lifetime'?3:plan==='month'?2:1;
  candidates.sort((a,b)=>(purpose==='activation'?0:planRank(b.order.plan)-planRank(a.order.plan))||
    (Date.parse(b.license.expires_at??b.order.paid_at??'1970-01-01')-Date.parse(a.license.expires_at??a.order.paid_at??'1970-01-01')));
  const paypal=paypalClient();
  for(const {order} of candidates){
    if(!order.provider_order_id||!order.provider_capture_id)continue;
    let payment;try{payment=verifiedCapture(await paypal(`/v2/checkout/orders/${encodeURIComponent(order.provider_order_id)}`),order,env('PAYPAL_MERCHANT_ID'));}
    catch(error){if(error instanceof Error&&error.message==='PAYMENT_MISMATCH')continue;throw error;}
    if(payment.captureId!==order.provider_capture_id)continue;
    const ticket=token();
    await rpc('issue_recovery',{p_session:recoveryId,p_order:order.id,p_ticket:hash(ticket),p_note:purpose==='activation'?'Website purchase activation':'Automated purchase email confirmation'});
    await sendRecoveryEmail(email,`${appUrl()}/recovery${purpose==='activation'?'?purpose=activation':''}#ticket=${ticket}`,purpose);
    return {sent:true};
  }
  return {sent:false};
});
