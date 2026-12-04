'use client';
import {useEffect,useRef,useState} from 'react';
import './recovery.css';
import {trackWeb} from '@/lib/web-analytics';

const supportHref='mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Purchase%20Recovery';

export default function Recovery(){
  const ticket=useRef('');
  const heading=useRef<HTMLHeadingElement>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [activation,setActivation]=useState(false);
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');

  useEffect(()=>{
    setActivation(new URLSearchParams(location.search).get('purpose')==='activation');
    const value=new URLSearchParams(location.hash.slice(1)).get('ticket');
    if(value){ticket.current=value;history.replaceState(null,'',location.pathname);setReady(true);}
    else if(!ticket.current)setError('This confirmation link is missing or invalid. Open the full link from your email.');
    // Email-link scanners must not consume recovery links on page load.
  },[]);

  async function confirm(){
    const purpose=activation?'activation':'recovery';
    trackWeb('web_recovery_confirm_clicked',{purpose});
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/recovery/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:ticket.current})});
      const data=await response.json();
      if(!response.ok||data.confirmed!==true)throw new Error(data.error);
      ticket.current='';setReady(false);setConfirmed(true);trackWeb('web_recovery_confirmation_result',{result:'confirmed',purpose});
    }catch(reason){
      const code=reason instanceof Error?reason.message:'';
      trackWeb('web_recovery_confirmation_result',{result:'failed',purpose});
      setError(code==='PLAN_EXPIRED'?'The original Pro plan has expired, so it can’t be restored. Contact support if you think this is a mistake.':code==='REVOKED'?'This purchase is no longer eligible for recovery. Contact support if you think this is a mistake.':'We couldn’t confirm this link. It may have expired or already been used. Try again or contact support for a new link.');
    }finally{setBusy(false);}
  }
  useEffect(()=>{if(confirmed)heading.current?.focus();},[confirmed]);

  return <section className={'recovery-page'+(confirmed?' is-confirmed':'')} aria-labelledby="recovery-title">
    <div className="recovery-card">
      <div className="recovery-topline"><span className="recovery-product">Tab Copier Pro</span></div>
      <div className="recovery-content">
        <div className={'recovery-icon'+(confirmed?' is-success':'')} aria-hidden="true">{confirmed?<svg viewBox="0 0 24 24" fill="none"><path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>:<svg viewBox="0 0 24 24" fill="none"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 5v3.8h3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}</div>
        <p className="recovery-kicker">{activation?(confirmed?'Activation confirmed':'Website purchase activation'):(confirmed?'Recovery confirmed':'Purchase recovery')}</p>
        <h1 id="recovery-title" tabIndex={-1} ref={heading}>{activation?(confirmed?'Open Tab Copier to activate Pro':'Confirm purchase activation'):(confirmed?'Open Tab Copier to restore Pro':'Confirm purchase recovery')}</h1>
        <p className="recovery-intro">{activation?(confirmed?'Open Tab Copier in the same Chrome browser to finish activation.':'Confirm the activation request from your Tab Copier extension. Your access period begins when Pro activates.'):(confirmed?'Open Tab Copier in the same Chrome browser. Pro will restore automatically when the extension opens.':'Confirm the recovery request from your Tab Copier extension. Your plan keeps its original expiration date.')}</p>
        {confirmed?<>
          <div className="recovery-next"><h2>Still showing Free?</h2><p>In Tab Copier, {activation?<>select <strong>Activate Pro</strong> at the bottom of the popup to retry.</>:<>open <strong>More (⋯)</strong> and select <strong>Restore purchase</strong> to retry.</>}</p></div>
        </>:<>
          {error&&<p className="recovery-error" role="alert">{error}</p>}
          <button type="button" className="recovery-primary" disabled={!ready||busy} onClick={confirm}>{busy?'Confirming…':activation?'Confirm activation':'Confirm recovery'}<span aria-hidden="true">→</span></button>
        </>}
      </div>
      <div className="recovery-footer"><span>{confirmed?'Keep the extension installed until Pro is active.':'Having trouble with the link? You don’t need to pay again.'}</span><a href={supportHref}>Contact Support <span aria-hidden="true">↗</span></a></div>
    </div>
  </section>;
}
