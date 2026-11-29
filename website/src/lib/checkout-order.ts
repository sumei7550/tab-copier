import 'server-only';
import { ApiError, db } from './server';

export async function currentCheckoutOrder(purchaseId: string) {
  const { data, error } = await db().from('orders')
    .select('id,status,plan,purchase_email,checkout_expires_at,capture_started_at,provider_order_id')
    .eq('purchase_id', purchaseId).is('closed_at', null).maybeSingle();
  if (error) throw new ApiError('STORAGE_UNAVAILABLE', 503);
  return data;
}
