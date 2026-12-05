'use client';

import { useEffect, useRef, useState } from 'react';
import '../pricing.css';

export default function ResumePayment({environment}:{environment:'sandbox'|'live'}) {
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const request=useRef<Promise<string>|null>(null);
  useEffect(()=>{
    let disposed=false;
    const orderId=new URLSearchParams(location.search).get('order');
    if(!orderId){setError('This payment link is missing an order. Open Pricing to find your previous order.');return;}
    setError('');
    // Strict Mode may replay the effect; one request is shared until explicitly retried.
    request.current??=(async()=>{
      const response=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderId}),signal:AbortSignal.timeout(60_000)});
      const result=await response.json();
      if(!response.ok){
        if(['UNAUTHORIZED','ORDER_NOT_FOUND','INVALID_ORDER'].includes(result.error))throw Error('We couldn’t access this order. Open Tab Copier and select Upgrade to Pro to reopen your checkout.');
        if(['ORDER_CHECKOUT_EXPIRED','ORDER_CHANGED','ORDER_ALREADY_PROCESSED'].includes(result.error))return '/pricing';
        if(result.error==='PURCHASE_EMAIL_MISSING')throw Error('This older order has no saved purchase email. Contact us for help continuing your payment.');
        throw Error('We couldn’t continue your payment. Try again, or contact us if you have already paid.');
      }
      const destination=new URL(result.approvalUrl,location.origin);
      const own=destination.origin===location.origin&&['/pricing','/checkout/success','/checkout/pending','/payment/return'].includes(destination.pathname);
      if(!own && !(destination.protocol==='https:'&&destination.hostname===(environment==='sandbox'?'www.sandbox.paypal.com':'www.paypal.com')&&!destination.username&&!destination.password&&!destination.port))throw Error('We couldn’t verify the payment link. Please contact us.');
      return destination.href;
    })();
    request.current.then(url=>{if(!disposed)location.replace(url);}).catch(error=>{
      if(!disposed)setError(error instanceof Error&&error.name!=='TimeoutError'&&error.name!=='TypeError'?error.message:'We couldn’t connect to PayPal. Try again, or contact us if you have already paid.');
    });
    return ()=>{disposed=true;};
  },[retry,environment]);
  return <section className="panel checkout-form" aria-labelledby="resume-title">
    <h1 id="resume-title">Continuing Your Payment</h1>
    {error ? <>
      <p className="checkout-error" role="alert">{error}</p>
      <div className="checkout-form-actions"><a href="/pricing">View Plans</a><button onClick={()=>{request.current=null;setRetry(value=>value+1);}}>Try Again</button></div>
      <p><a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Payment%20Support">Contact Us</a></p>
    </> : <p role="status">Opening your previous payment. You don’t need to enter your email again.</p>}
  </section>;
}
