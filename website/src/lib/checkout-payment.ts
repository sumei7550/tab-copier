import { isPlan, plans } from './plans.ts';

export function existingPaymentAction(provider: any, expectedId: string, environment: 'sandbox'|'live' = 'sandbox') {
  if (!provider || provider.id !== expectedId) throw new Error('PAYMENT_REQUIRES_REVIEW');
  const payments=(provider.purchase_units ?? []).flatMap((unit:any)=>[
    ...(unit.payments?.captures ?? []),...(unit.payments?.authorizations ?? []),
  ]);
  if (payments.length || ['APPROVED','COMPLETED'].includes(provider.status)) return {kind:'confirm'} as const;
  if (provider.status==='VOIDED') return {kind:'replace'} as const;
  if (!['CREATED','PAYER_ACTION_REQUIRED'].includes(provider.status)) throw new Error('PAYMENT_REQUIRES_REVIEW');
  return {kind:'resume',url:approvalLink(provider, environment)} as const;
}

export function approvalLink(provider:any, environment: 'sandbox'|'live' = 'sandbox'):string {
  const link=provider?.links?.find((link:any)=>['payer-action','approve'].includes(link.rel))?.href;
  let url:URL;try{url=new URL(link);}catch{throw new Error('PAYPAL_APPROVAL_UNAVAILABLE');}
  if(url.protocol!=='https:' || url.hostname!==(environment==='sandbox'?'www.sandbox.paypal.com':'www.paypal.com') || url.username || url.password || url.port) throw new Error('PAYPAL_APPROVAL_UNAVAILABLE');
  return url.href;
}

export function paymentPayload(order:any,merchant:string,origin:string) {
  const plan=order.plan;
  if(!isPlan(plan)||!Number.isSafeInteger(order.amount_minor)||order.amount_minor<=0||order.currency!=='USD') throw new Error('PAYMENT_REQUIRES_REVIEW');
  const query=new URLSearchParams({order:order.id});
  return {
    intent:'CAPTURE',purchase_units:[{custom_id:order.id,payee:{merchant_id:merchant},amount:{currency_code:order.currency,value:(order.amount_minor/100).toFixed(2)},description:`Tab Copier Pro — ${plans[plan].name}`}],
    payment_source:{paypal:{experience_context:{shipping_preference:'NO_SHIPPING',user_action:'PAY_NOW',return_url:origin+'/payment/return?'+query,cancel_url:origin+'/checkout/cancel?'+query}}},
  };
}

export function paymentCreateKey(orderId:string,previousProvider?:string|null) {
  return previousProvider ? `replace-${orderId}-${previousProvider}` : orderId;
}
