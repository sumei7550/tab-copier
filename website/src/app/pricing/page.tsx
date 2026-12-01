'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCheckout, readCheckout, orderDeadline, type CheckoutSession } from '@/lib/checkout-client';
import { terminalPaymentStates } from '@/lib/payment-poll';
import { plans, type Plan, price } from '@/lib/plans';
import { orderPath, paymentResultPath } from '@/lib/purchase-routes';
import '../checkout/pricing.css';

const planDescriptions: Record<Plan, string> = {
  trial: 'Access for 72 hours after activation.',
  month: 'Access for 30 days after activation.',
  lifetime: 'Lifetime access to Pro features.',
};
const features = ['Unlimited copying', 'No tab count limit', 'Tab group support', 'Duplicate URL removal', 'Advanced Markdown formatting'];
const comparison = [
  ['Daily copies', '3 per day', 'Unlimited'],
  ['Tabs per copy', 'Up to 20', 'Unlimited'],
  ['Tab group support', 'Not included', 'Included'],
  ['Duplicate URL removal', 'Not included', 'Included'],
  ['Advanced Markdown styles', 'Not included', 'Included'],
];

export default function Pricing() {
  const [session, setSession] = useState<CheckoutSession | null>(null);
  const [sessionError, setSessionError] = useState('');
  const [closing, setClosing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState('');
  const [closeError, setCloseError] = useState('');
  const initialization = useRef<Promise<CheckoutSession> | null>(null);
  const submitting = useRef(false);
  const expiredAttempt = useRef<string | null>(null);

  useEffect(() => {
    let disposed = false;
    // Strict Mode can replay effects. Exchange the one-time ticket only once.
    initialization.current ??= loadCheckout();
    initialization.current.then(next => {
      if (disposed) return;
      if (next.kind === 'result') location.replace(paymentResultPath(next.status, next.orderId));
      else {
        setNow(Date.now());
        setSession(next);
      }
    }).catch(error => {
      if (!disposed) setSessionError(error instanceof Error ? error.message : 'We couldn’t prepare checkout. Please try again.');
    });
    return () => { disposed = true; };
  }, []);

  const resume = session?.kind === 'resume' ? session : null;
  const seconds = resume ? Math.max(0, Math.ceil((resume.deadline - now) / 1000)) : 0;
  const expired = !!resume && seconds === 0;
  const activeOrderId = resume?.orderId;

  const closeOrder = useCallback(async (orderId: string, reason: 'expired' | 'cancelled') => {
    if (submitting.current) return;
    submitting.current = true;
    setClosing(true);
    setCloseError('');
    try {
      const response = await fetch('/api/checkout/close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, reason }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!response.ok) throw new Error('ORDER_CLOSE_NOT_CONFIRMED');
      const result = await response.json();
      if (result.status === 'confirming') {
        setSession(previous => previous?.kind === 'resume' && previous.orderId === orderId
          ? { ...previous, confirming: true }
          : previous);
        return;
      }
      if (result.status === 'created') {
        const deadline = orderDeadline(result.expiresAt, result.serverTime);
        expiredAttempt.current = null;
        setNow(Date.now());
        setSession(previous => previous?.kind === 'resume' && previous.orderId === orderId
          ? { ...previous, deadline }
          : previous);
        return;
      }
      if (terminalPaymentStates.has(result.status)) {
        location.replace(paymentResultPath(result.status, orderId));
        return;
      }

      // Re-read rather than assuming another tab did not already open a new order.
      const next = await readCheckout();
      if (next.kind === 'result') {
        location.replace(paymentResultPath(next.status, next.orderId));
        return;
      }
      if (next.kind === 'choose') {
        setNotice(reason === 'expired' ? 'Your order expired. You can now choose a plan.' : 'Your order was cancelled. You can now choose a plan.');
      } else if (next.orderId === orderId) {
        throw new Error('ORDER_CLOSE_NOT_CONFIRMED');
      }
      setNow(Date.now());
      setSession(next);
    } catch {
      setCloseError('We couldn’t confirm that this order can be closed. Please try again.');
    } finally {
      submitting.current = false;
      setClosing(false);
    }
  }, []);

  useEffect(() => {
    if (!activeOrderId || expired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeOrderId, expired]);

  useEffect(() => {
    if (!activeOrderId || !expired || closing || expiredAttempt.current === activeOrderId) return;
    expiredAttempt.current = activeOrderId;
    void closeOrder(activeOrderId, 'expired');
  }, [activeOrderId, expired, closing, closeOrder]);

  return (
    <div className="checkout-pricing">
      <div className="checkout-hero">
        <header className="checkout-intro">
          <p className="checkout-eyebrow">TAB COPIER PRO</p>
          <h1>Get More Done with Tab Copier Pro</h1>
          <p>Choose the plan that fits your workflow. Unlock unlimited copying and powerful tab management features.</p>
        </header>
        <section className="checkout-free" aria-labelledby="free-plan-title">
          <p className="checkout-free-label">YOUR STARTING POINT</p>
          <h2 id="free-plan-title">Currently on the Free plan?</h2>
          <div className="checkout-free-limits">
            <p><strong>3</strong><span>copies per day</span></p>
            <p><strong>20</strong><span>tabs per copy</span></p>
          </div>
          <p className="checkout-free-upgrade">Upgrade to Pro for unlimited copying and advanced features.</p>
        </section>
      </div>

      {!session && <p className={sessionError.startsWith('To buy a plan') ? 'checkout-session-guidance' : sessionError ? 'checkout-error' : 'checkout-loading'} role="status">
        {sessionError || 'Preparing your checkout...'}
      </p>}
      {notice && !resume && <p className="checkout-pending" role="status">{notice}</p>}
      {resume && (
        <aside className="checkout-pending" aria-labelledby="pending-order-title">
          <div className="checkout-pending-details">
            <h2 id="pending-order-title">{plans[resume.plan].name} · ${price(resume.plan)} USD</h2>
            <p role="status">
              {closing ? 'Checking your order...' : resume.confirming ? 'We’re waiting for payment confirmation.'
                : expired ? 'Your order expired. We’re checking whether it can be closed.' : 'You have an unpaid order.'}
            </p>
            {!expired && !resume.confirming && <span role="timer">Time left: {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
          </div>
          <div className="checkout-pending-actions">
            {!expired && !resume.confirming && <button type="button" className="checkout-secondary" disabled={closing}
              onClick={() => void closeOrder(resume.orderId, 'cancelled')}>Cancel Order</button>}
            {(!expired || resume.confirming) && <button type="button" disabled={closing}
              onClick={() => location.assign(orderPath(resume.confirming ? '/checkout/pending' : '/checkout/resume', resume.orderId))}>
              {resume.confirming ? 'Check Payment Status' : 'Continue Payment'}
            </button>}
          </div>
          {(closeError || (expired && resume.confirming)) && (
            <div>
              {closeError && <p className="checkout-error" role="alert">{closeError}</p>}
              {expired && <button type="button" className="checkout-secondary" disabled={closing}
                onClick={() => void closeOrder(resume.orderId, 'expired')}>Check Order Again</button>}
            </div>
          )}
        </aside>
      )}
      <section className="checkout-plan-section" aria-labelledby="choose-plan-title">
      <div className="checkout-plan-heading">
        <h2 id="choose-plan-title">Choose Your Plan</h2>
        <p>Full Pro access with every option. Pick the duration that works for you.</p>
      </div>
      <div className="checkout-plans">
        {(Object.keys(plans) as Plan[]).map(plan => {
          const pending = resume?.plan === plan;
          return (
            <article className={`checkout-plan${plan === 'month' ? ' checkout-plan-featured' : ''}${pending ? ' checkout-plan-pending' : ''}`} key={plan}>
              <p className="checkout-plan-duration">{plan === 'trial' ? '72 HOURS' : plan === 'month' ? '30 DAYS' : 'FOREVER'}</p>
              <h3>{plans[plan].name}</h3>
              <p className="checkout-price">${price(plan)} <small>USD</small></p>
              <div className="checkout-plan-detail"><p>{planDescriptions[plan]}</p></div>
              <p className="checkout-plan-payment">One-time payment</p>
              {!resume && <button type="button" disabled={!session || closing}
                onClick={() => location.assign(`/checkout?plan=${plan}`)}
                aria-label={`Choose Plan: ${plans[plan].name}`}>Choose Plan</button>}
            </article>
          );
        })}
      </div>
      </section>
      <section className="checkout-features" aria-labelledby="pro-features-title">
        <div className="checkout-section-heading">
          <h2 id="pro-features-title">Every Pro Plan Includes</h2>
          <p>All Pro plans include the same features. Only the access duration differs.</p>
        </div>
        <ul>{features.map(feature => <li key={feature}>{feature}</li>)}</ul>
      </section>
      <section className="checkout-comparison" aria-labelledby="comparison-title">
        <div className="checkout-section-heading">
          <h2 id="comparison-title">Free vs Pro</h2>
          <p>See what changes when you upgrade.</p>
        </div>
        <div className="checkout-comparison-scroll">
          <table>
            <thead><tr><th scope="col">Feature</th><th scope="col">Free</th><th scope="col">Pro</th></tr></thead>
            <tbody>{comparison.map(([feature, free, pro]) => <tr key={feature}><th scope="row">{feature}</th><td>{free}</td><td>{pro}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      <p className="checkout-note">All plans are one-time purchases. No subscriptions or automatic renewals.</p>
    </div>
  );
}
