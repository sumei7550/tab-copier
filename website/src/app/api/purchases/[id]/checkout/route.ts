import { ApiError, appUrl, bearer, db, hash, rateLimit, route, rpc, token, uuid } from '@/lib/server';
import { pricingEntry } from '@/lib/purchase-routes';
import {settle} from '@/lib/settle';
export const runtime = 'nodejs';
export const maxDuration=60;
export const POST = route(async (req, context) => {
  await rateLimit(req,'resume-checkout',15);
  const {id}=await context.params;if(!uuid(id))throw new ApiError('INVALID_PURCHASE');
  const ticket=token();
  let result;
  try{result=await rpc('resume_checkout',{p_purchase:id,p_poll:hash(bearer(req)),p_ticket:hash(ticket)});}
  catch(error){
    // REVOKED is raised only after the private purchase credential is verified.
    // Report the actual payment condition without erasing the original receipt.
    if(error instanceof ApiError&&error.code==='REVOKED'){
      const {data,error:readError}=await db().from('orders').select('status,provider_order_id').eq('purchase_id',id).is('closed_at',null).maybeSingle();
      if(readError)throw new ApiError('STORAGE_UNAVAILABLE',503);
      if(data?.status==='review'&&data.provider_order_id){
        try{
          const reconciled=await settle(data.provider_order_id);
          if(reconciled.status==='paid')return {status:'paid'};
        }catch(reconcileError){
          if(reconcileError instanceof ApiError&&['REVOKED','PAYMENT_UNDER_REVIEW','PAYMENT_NOT_CONFIRMED'].includes(reconcileError.code))throw new ApiError('PAYMENT_UNDER_REVIEW',409);
          throw reconcileError;
        }
      }
      const code:Record<string,string>={review:'PAYMENT_UNDER_REVIEW',refunded:'PURCHASE_REFUNDED',reversed:'PURCHASE_REVERSED'};
      if(data&&code[data.status])throw new ApiError(code[data.status],409);
    }
    throw error;
  }
  return result.status==='paid'?result:{...result,checkoutUrl:appUrl()+pricingEntry(ticket)};
});
