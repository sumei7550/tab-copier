import 'server-only';
import {ApiError,env} from './server';

export async function sendRecoveryEmail(to:string,url:string){
  let response:Response;
  try{
    response=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{'Authorization':`Bearer ${env('RESEND_API_KEY')}`,'Content-Type':'application/json'},
      body:JSON.stringify({
        from:'Tab Copier <recovery@notify.tokentint.xyz>',to:[to],
        subject:'Confirm your Tab Copier purchase recovery',
        text:`You requested to restore Tab Copier Pro on your Chrome extension. Open this link to confirm:\n\n${url}\n\nThe link expires in 24 hours or when your original plan expires, whichever comes first. If you did not request this, ignore this email. Do not forward the link.`,
        html:`<p>You requested to restore Tab Copier Pro on your Chrome extension.</p><p><a href="${url}">Confirm recovery</a></p><p>This link expires in 24 hours or when your original plan expires, whichever comes first. If you did not request this, ignore this email. Do not forward the link.</p>`
      }),cache:'no-store',signal:AbortSignal.timeout(15_000)
    });
  }catch{throw new ApiError('EMAIL_UNAVAILABLE',503);}
  if(!response.ok)throw new ApiError('EMAIL_UNAVAILABLE',503);
}
