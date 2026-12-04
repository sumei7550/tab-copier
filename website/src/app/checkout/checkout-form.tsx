'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { readCheckout } from '@/lib/checkout-client';
import { isPlan, planAccess, plans, price, type Plan } from '@/lib/plans';
import { legacyCheckoutPath, orderPath, paymentResultPath, pricingPath } from '@/lib/purchase-routes';
import {trackWeb} from '@/lib/web-analytics';
import './pricing.css';

type Selection = { plan: Plan; orderId?: string; savedEmail?: string; deadline?: number };

export default function CheckoutForm({ resumeEntry = false }: { resumeEntry?: boolean }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    let disposed = false;
    const params = new URLSearchParams(location.search);
    const plan = params.get('plan');
    const order = params.get('order');
    const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
    if (ticket || (!resumeEntry && !order && !isPlan(plan))) {
      location.replace(legacyCheckoutPath(location.search, ticket));
      return;
    }
    if(order){location.replace(orderPath('/checkout/resume',order));return;}

    void readCheckout().then(session => {
      if (disposed) return;
      if (order && (session.kind === 'choose' || session.orderId !== order)) {
        location.replace(pricingPath);
      } else if (session.kind === 'result') {
        location.replace(paymentResultPath(session.status, session.orderId));
      } else if (session.kind === 'resume') {
        if (session.confirming) location.replace(paymentResultPath('created', session.orderId));
        else if (session.deadline <= Date.now() || (!order && !resumeEntry && session.plan !== plan)) location.replace(pricingPath);
        else if (resumeEntry || !order) location.replace(orderPath('/checkout/resume', session.orderId));
        else setSelection({ plan: session.plan, orderId: session.orderId, savedEmail: session.email ?? undefined, deadline: session.deadline });
      } else if (!resumeEntry && !order && isPlan(plan)) {
        setSelection({ plan });
      } else {
        location.replace(pricingPath);
      }
    }).catch(error => {
      if (!disposed) setError(error instanceof Error ? error.message : 'We couldn’t prepare checkout. Please try again.');
    });
    return () => { disposed = true; };
  }, [resumeEntry]);

  useEffect(() => {
    if (selection?.deadline === undefined) return;
    const timer = window.setTimeout(() => {
      if (!submitting.current) location.replace(pricingPath);
    }, Math.max(0, selection.deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [selection]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || submitting.current) return;
    if (selection.deadline !== undefined && selection.deadline <= Date.now()) {
      location.replace(pricingPath);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    trackWeb('web_checkout_submit_clicked',{plan:selection.plan});
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: selection.plan, email: selection.savedEmail ?? email, orderId: selection.orderId }),
        signal: AbortSignal.timeout(60_000),
      });
      const result = await response.json();
      if (response.ok) {
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'redirected'});
        trackWeb('web_paypal_redirected',{plan:selection.plan});
        location.assign(result.approvalUrl);
        return;
      }
      if (['ORDER_ALREADY_PROCESSED', 'ORDER_CHANGED', 'ORDER_PLAN_LOCKED', 'ORDER_CHECKOUT_EXPIRED', 'PURCHASE_EMAIL_LOCKED'].includes(result.error)) {
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'order_changed'});
        location.replace(pricingPath);
        return;
      }
      if (result.error === 'INVALID_PURCHASE_EMAIL') {
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'invalid_email'});
        setError('Enter a valid purchase email.');
      } else if(result.error==='TRIAL_EMAIL_USED'){
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'trial_used'});
        setError('This purchase email has already used the 3-Day Pass. Choose another plan, or use a different purchase email. No new payment has been taken.');
      } else if(result.error==='TRIAL_EMAIL_PENDING'){
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'trial_pending'});
        setError('This email has an unfinished 3-Day Pass order. Continue or cancel that order before starting another. No new payment has been taken.');
      } else if (result.error === 'UNAUTHORIZED' || result.error === 'EXPIRED') {
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'session_expired'});
        setError('Your checkout session ended. Open Tab Copier in Chrome and select Upgrade to Pro to try again.');
      } else if (result.error === 'PAYMENT_REQUIRES_REVIEW') {
        trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'review'});
        setError('We couldn’t continue this order. Contact support for help.');
      } else {
        throw new Error('PAYMENT_UNAVAILABLE');
      }
    } catch {
      trackWeb('web_checkout_submit_result',{plan:selection.plan,result:'unavailable'});
      setError('We couldn’t open PayPal. Please try again. If you already paid, check your existing order first.');
    }
    submitting.current = false;
    setBusy(false);
  }

  return (
    <section className="panel checkout-form" aria-labelledby="checkout-title">
      <h1 id="checkout-title">Complete Your Purchase</h1>
      {!selection && !error && <p role="status">Preparing your checkout...</p>}
      {selection && (
        <form onSubmit={submit}>
          <div className="checkout-order-summary">
            <span>{plans[selection.plan].name}</span>
            <strong>${price(selection.plan)} USD</strong>
            <p>{planAccess(selection.plan)}</p>
          </div>
          <label htmlFor="purchase-email">Purchase Email</label>
          <input id="purchase-email" type="email" autoComplete="email" required maxLength={254}
            value={selection.savedEmail ?? email} readOnly={busy || !!selection.savedEmail}
            onChange={event => setEmail(event.target.value)} aria-describedby="purchase-email-help" placeholder="you@example.com" />
          <p id="purchase-email-help">We'll use this email to identify your purchase and help restore your access if needed. <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy notice</a></p>
          {error && <p className="checkout-error" role="alert">{error}</p>}
          <div className="checkout-form-actions">
            <a href="/pricing">View Plans</a>
            <button type="submit" disabled={busy}>{busy ? 'Redirecting to PayPal...' : 'Continue to PayPal'}</button>
          </div>
        </form>
      )}
      {!selection && error && <><p className="checkout-error" role="alert">{error}</p><a href="/pricing">View Plans</a></>}
    </section>
  );
}
