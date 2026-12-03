import 'server-only';
import {ApiError,env} from './server';
import {recoveryEmailTemplate} from './recovery-email-template';

export async function sendRecoveryEmail(to:string,url:string,purpose:'recovery'|'activation'='recovery'){
  const content=recoveryEmailTemplate(url,purpose);
  let response:Response;
  try{
    response=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{'Authorization':`Bearer ${env('RESEND_API_KEY')}`,'Content-Type':'application/json'},
      body:JSON.stringify({
        from:'Tab Copier <recovery@notify.tokentint.xyz>',to:[to],
        reply_to:'sumei7550@outlook.com',
        subject:purpose==='activation'?'Activate your Tab Copier Pro purchase':'Restore your Tab Copier Pro access',
        text:content.text,
        html:content.html
      }),cache:'no-store',signal:AbortSignal.timeout(15_000)
    });
  }catch{throw new ApiError('EMAIL_UNAVAILABLE',503);}
  if(!response.ok)throw new ApiError('EMAIL_UNAVAILABLE',503);
}
