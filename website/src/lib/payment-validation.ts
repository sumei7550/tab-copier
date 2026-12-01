import { isPlan, price } from './plans.ts';

// Provider payloads are untrusted even after browser approval.
export function verifiedCapture(payload: any, order: { id: string; provider_order_id: string; plan: string }, merchantId: string) {
  if (!isPlan(order.plan) || !merchantId || payload.id !== order.provider_order_id || payload.status !== 'COMPLETED') throw new Error('PAYMENT_MISMATCH');
  const units = payload.purchase_units;
  if (!Array.isArray(units) || units.length !== 1) throw new Error('PAYMENT_MISMATCH');
  const unit = units[0];
  const captures = unit.payments?.captures;
  if (unit.custom_id !== order.id || unit.payee?.merchant_id !== merchantId ||
      !Array.isArray(captures) || captures.length !== 1) throw new Error('PAYMENT_MISMATCH');
  const capture = captures[0];
  if (capture.status !== 'COMPLETED' || capture.final_capture !== true ||
      capture.amount?.currency_code !== 'USD' || capture.amount?.value !== price(order.plan) ||
      typeof capture.id !== 'string' || !capture.id) throw new Error('PAYMENT_MISMATCH');
  // Orders v2 may return payer details under payment_source.paypal rather than payer.
  const source=payload.payment_source?.paypal;
  const rawEmail=[payload.payer?.email_address,source?.email_address].find(email=>typeof email==='string'&&email.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email));
  const payerEmail=typeof rawEmail==='string'?rawEmail.toLowerCase():null;
  const payerId=[payload.payer?.payer_id,source?.account_id].find(id=>typeof id==='string'&&id.trim().length>0);
  return { captureId: capture.id, payerId:typeof payerId==='string'?payerId:null,payerEmail };
}
