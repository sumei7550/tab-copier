'use client';
import {useEffect,useRef,useState} from 'react';
import './recovery.css';

const supportHref='mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Purchase%20Recovery';

export default function Recovery(){
  const ticket=useRef('');
  const heading=useRef<HTMLHeadingElement>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [copyMessage,setCopyMessage]=useState(''),[copyFailed,setCopyFailed]=useState(false);

  useEffect(()=>{
    const value=new URLSearchParams(location.hash.slice(1)).get('ticket');
    if(value){ticket.current=value;history.replaceState(null,'',location.pathname);setReady(true);}
    else if(!ticket.current)setError('This recovery link is missing or invalid. Open the full link from your support email.');
    // Email-link scanners must not consume recovery links on page load.
  },[]);

  async function confirm(){
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/recovery/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket:ticket.current})});
      const data=await response.json();
      if(!response.ok||data.confirmed!==true)throw new Error(data.error);
      ticket.current='';setReady(false);setConfirmed(true);
    }catch(reason){
      const code=reason instanceof Error?reason.message:'';
      setError(code==='PLAN_EXPIRED'?'The original Pro plan has expired, so it can’t be restored. Contact support if you think this is a mistake.':code==='REVOKED'?'This purchase is no longer eligible for recovery. Contact support if you think this is a mistake.':'We couldn’t confirm this link. It may have expired or already been used. Try again or contact support for a new link.');
    }finally{setBusy(false);}
  }
  useEffect(()=>{if(confirmed)heading.current?.focus();},[confirmed]);

  async function copySteps(){
    try{
      await navigator.clipboard.writeText('Your recovery request is confirmed. In the same Chrome browser and Tab Copier installation, open Extensions and choose Tab Copier. Pro should restore automatically. If it still shows Free, select Restore purchase to retry (under Contact Support in older versions). You’re done when Pro is active. Please don’t pay again or uninstall the extension.');
      setCopyFailed(false);setCopyMessage('Instructions copied');
    }catch{setCopyFailed(true);setCopyMessage('Couldn’t copy. Follow the steps above.');}
  }

  return <section className={'recovery-page'+(confirmed?' is-confirmed':'')} aria-labelledby="recovery-title">
    <div className="recovery-card">
      <div className="recovery-topline"><span className="recovery-product">Tab Copier Pro</span><span className="recovery-stage">{confirmed?'Step 2 of 2':'Step 1 of 2'}</span></div>
      <div className="recovery-progress" aria-hidden="true"><span/><span className={confirmed?'is-complete':''}/></div>
      <div className="recovery-content">
        <div className={'recovery-icon'+(confirmed?' is-success':'')} aria-hidden="true">{confirmed?<svg viewBox="0 0 24 24" fill="none"><path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>:<svg viewBox="0 0 24 24" fill="none"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 5v3.8h3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}</div>
        <p className="recovery-kicker">{confirmed?'Request confirmed':'Purchase recovery'}</p>
        <h1 id="recovery-title" tabIndex={-1} ref={heading}>{confirmed?'Finish restoring in Tab Copier':'Restore Pro access'}</h1>
        <p className="recovery-intro">{confirmed?'Your request is confirmed. Return to the same Chrome installation to finish restoring Pro.':'Confirm this request to restore Pro on the extension that asked for it. Your plan keeps its original expiration date.'}</p>
        {confirmed?<>
          <div className="recovery-steps"><h2>What to do next</h2><ol><li><span className="recovery-step-number">1</span><span>In the same Chrome browser, open the <strong>Extensions</strong> menu and choose <strong>Tab Copier</strong>.</span></li><li><span className="recovery-step-number">2</span><span>Pro should restore automatically when the extension opens.</span></li><li><span className="recovery-step-number">3</span><span>If it still shows Free, select <strong>Restore purchase</strong> to retry. In older versions, find it under <strong>Contact Support</strong>.</span></li></ol><p>When Pro shows as active, you’re done.</p></div>
          <div className="recovery-actions"><button type="button" className="recovery-copy" onClick={copySteps}>Copy instructions</button>{copyMessage&&<span className={'recovery-copy-status'+(copyFailed?' is-error':'')} role={copyFailed?'alert':'status'} aria-live="polite">{copyMessage}</span>}</div>
        </>:<>
          {error&&<p className="recovery-error" role="alert">{error}</p>}
          <button type="button" className="recovery-primary" disabled={!ready||busy} onClick={confirm}>{busy?'Confirming…':'Confirm recovery'}<span aria-hidden="true">→</span></button>
          <p className="recovery-action-note">This confirms your request. You’ll finish the restore in the extension.</p>
        </>}
      </div>
      <div className="recovery-footer"><span>{confirmed?'Keep the extension installed until Pro is active.':'Having trouble with the link? You don’t need to pay again.'}</span><a href={supportHref}>Contact Support <span aria-hidden="true">↗</span></a></div>
    </div>
  </section>;
}
