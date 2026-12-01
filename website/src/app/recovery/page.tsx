'use client';
import { useEffect, useRef, useState } from 'react';
export default function Recovery() {
  const ticket = useRef('');
  const heading=useRef<HTMLHeadingElement>(null);
  const [confirmed,setConfirmed]=useState(false),[copyMessage,setCopyMessage]=useState('');
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('Confirm that you want to restore Pro on the extension that requested it. Your plan keeps its original expiration date.');
  useEffect(() => {
    const value = new URLSearchParams(location.hash.slice(1)).get('ticket');
    if (value) { ticket.current = value; history.replaceState(null, '', location.pathname); setReady(true); }
    else if(!ticket.current)setMessage('This recovery link is missing or invalid. Use the full link from your support email. There’s no need to pay again.');
    // Do not POST on mount: email-link scanners must not consume recovery links.
  }, []);
  async function confirm() {
    setBusy(true);
    try {
      const r = await fetch('/api/recovery/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket: ticket.current }) });
      const data = await r.json();
      if (!r.ok||data.confirmed!==true) throw new Error(data.error);
      ticket.current = ''; setReady(false);setConfirmed(true);setMessage('Your recovery request is confirmed. Return to the extension to finish restoring Pro.');
    } catch (error) {
      const code=error instanceof Error?error.message:'';
      setMessage(code==='PLAN_EXPIRED'?'The original Pro plan has expired, so it can’t be restored. Contact support if you think this is a mistake.':code==='REVOKED'?'This purchase is no longer eligible for recovery. Contact support if you think this is a mistake.':'We couldn’t confirm this link. It may have expired or already been used. Try again or contact support for a new link.');
    }
    finally { setBusy(false); }
  }
  useEffect(()=>{if(confirmed)heading.current?.focus();},[confirmed]);
  async function copySteps(){
    try{await navigator.clipboard.writeText('Your recovery request is confirmed. In the same Chrome browser and Tab Copier installation, open Extensions, choose Tab Copier, and select Restore purchase. You’re done when Pro is active. Please don’t pay again or uninstall the extension.');setCopyMessage('Copied!');}
    catch{setCopyMessage('We couldn’t copy the instructions. Follow the steps on this page.');}
  }
  return <section className={'panel recovery-confirmation'+(confirmed?' recovery-confirmed':'')}>
    {confirmed&&<span className="recovery-success-mark" aria-hidden="true">✓</span>}
    <h1 tabIndex={-1} ref={heading}>{confirmed?'Recovery Confirmed':'Restore Pro Access'}</h1><p role="status" aria-live="polite">{message}</p>
    {confirmed?<><div className="recovery-next"><h2>Finish in the extension</h2><ol><li>Use the same Chrome browser and Tab Copier installation that requested recovery.</li><li>Open the <strong>Extensions</strong> menu, then open <strong>Tab Copier</strong>.</li><li>Select <strong>Restore purchase</strong>. In older versions, open <strong>Contact Support</strong> to find this option.</li></ol><p>You’re done when Pro is active. Your plan keeps its original expiration date.</p></div><button onClick={copySteps}>Copy instructions</button><p role="status">{copyMessage}</p></>:<button disabled={!ready || busy} onClick={confirm}>{busy?'Confirming your recovery...':'Confirm Recovery'}</button>}
    <p><a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Purchase%20Recovery">Contact Support</a></p><small>{confirmed?'You can close this page. Keep the extension installed to finish restoring Pro.':'If the link is invalid, reply to your support email to request a new one. There’s no need to pay again.'}</small>
  </section>;
}
