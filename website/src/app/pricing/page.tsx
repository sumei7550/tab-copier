'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCheckout, readCheckout, orderDeadline, type CheckoutSession } from '@/lib/checkout-client';
import { terminalPaymentStates } from '@/lib/payment-poll';
import { plans, type Plan, price } from '@/lib/plans';
import { orderPath, paymentResultPath } from '@/lib/purchase-routes';
import {trackWeb} from '@/lib/web-analytics';
import { RestoreFaq, StoreButton, storeUrl } from '../marketing/components';
import StoreLink from '../marketing/store-link';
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
  const [publicAccess, setPublicAccess] = useState(false);
  const [closing, setClosing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState('');
  const [closeError, setCloseError] = useState('');
  const [startingPlan, setStartingPlan] = useState<Plan | null>(null);
  const initialization = useRef<Promise<CheckoutSession> | null>(null);
  const submitting = useRef(false);
  const expiredAttempt = useRef<string | null>(null);
  const ticketEntry = useRef<boolean | null>(null);

  useEffect(() => {
    let disposed = false;
    ticketEntry.current ??= new URLSearchParams(location.hash.slice(1)).has('ticket');
    // Strict Mode can replay effects. Exchange the one-time ticket only once.
    initialization.current ??= loadCheckout();
    initialization.current.then(next => {
      if (disposed) return;
      if (next.kind === 'result' && ticketEntry.current) location.replace(paymentResultPath(next.status, next.orderId));
      else if (next.kind === 'result') setPublicAccess(true);
      else {
        setNow(Date.now());
        setSession(next);
      }
    }).catch(error => {
      if (disposed) return;
      if (error instanceof Error && error.message.startsWith('To buy a plan')) setPublicAccess(true);
      else setSessionError(error instanceof Error ? error.message : 'We couldn’t prepare checkout. Please try again.');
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

  const publicPricing = !session && publicAccess;
  async function choosePlan(plan: Plan) {
    if (submitting.current || startingPlan) return;
    trackWeb('web_plan_selected', { plan, source: session ? 'extension' : 'website' });
    if (session) { location.assign(`/checkout?plan=${plan}`); return; }
    if (!publicPricing) return;
    submitting.current = true;
    setStartingPlan(plan);
    setSessionError('');
    try {
      const response = await fetch('/api/checkout/web-session', { method: 'POST', signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error('WEBSITE_CHECKOUT_UNAVAILABLE');
      location.assign(`/checkout?plan=${plan}`);
    } catch {
      submitting.current = false;
      setStartingPlan(null);
      setSessionError('We couldn’t start checkout. Please try again in a moment.');
    }
  }

  return (
    <div className="checkout-pricing marketing-pricing">
      <header className="checkout-intro">
        <p className="checkout-eyebrow">SIMPLE PRICING</p>
        <h1>More room for your links.<br /><em>Pay once.</em></h1>
        <p>Start with Free. When you need unlimited copying and advanced tab tools, choose the Pro access period that suits you.</p>
        <div className="marketing-pricing-pills"><span>One-time payments</span><span>No automatic renewal</span><span>Same Pro features in every pass</span></div>
      </header>

      {!session && (!publicPricing || !!sessionError) && <p className={sessionError ? 'checkout-error' : 'checkout-loading'} role="status">
        {sessionError || 'Preparing your checkout...'}
      </p>}
      <section className="marketing-free-card" aria-labelledby="free-plan-title"><div><span className="marketing-eyebrow">START HERE</span><h2 id="free-plan-title">Free</h2><p>3 copies per day · Up to 20 tabs per copy</p></div><div><strong>$0</strong><StoreButton placement="pricing_free">Start with Free</StoreButton></div></section>
      <section className={`checkout-plan-section${resume ? ' has-pending-order' : ''}`} aria-labelledby="choose-plan-title">
      <div className="checkout-plan-heading">
        <span className="marketing-eyebrow">CHOOSE YOUR ACCESS PERIOD</span>
        <h2 id="choose-plan-title">One Pro toolkit. Three ways in.</h2>
        <p>Each pass includes unlimited copying and all Pro features. Only the access period changes.</p>
      </div>
      {notice && !resume && <p className="checkout-pending" role="status">{notice}</p>}
      {resume && (
        <aside className="checkout-pending" aria-labelledby="pending-order-title">
          <div className="checkout-pending-details">
            <h3 id="pending-order-title">{plans[resume.plan].name} · ${price(resume.plan)} USD</h3>
            <p role="status">
              {closing ? 'Checking your order...' : resume.confirming ? 'We’re waiting for payment confirmation.'
                : expired ? 'Your order expired. We’re checking whether it can be closed.' : 'You have an unpaid order.'}
            </p>
            {!expired && !resume.confirming && <span role="timer">Time left: {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
          </div>
          <div className="checkout-pending-actions">
            {!expired && !resume.confirming && <button type="button" className="checkout-secondary" disabled={closing}
              onClick={() => {trackWeb('web_pending_order_action_clicked',{action:'cancel'});void closeOrder(resume.orderId, 'cancelled');}}>Cancel Order</button>}
            {(!expired || resume.confirming) && <button type="button" disabled={closing}
              onClick={() => {trackWeb('web_pending_order_action_clicked',{action:resume.confirming?'check_status':'continue'});location.assign(orderPath(resume.confirming ? '/checkout/pending' : '/checkout/resume', resume.orderId));}}>
              {resume.confirming ? 'Check Payment Status' : 'Continue Payment'}
            </button>}
          </div>
          {(closeError || (expired && resume.confirming)) && (
            <div>
              {closeError && <p className="checkout-error" role="alert">{closeError}</p>}
              {expired && <button type="button" className="checkout-secondary" disabled={closing}
                onClick={() => {trackWeb('web_pending_order_action_clicked',{action:'check_expired'});void closeOrder(resume.orderId, 'expired');}}>Check Order Again</button>}
            </div>
          )}
        </aside>
      )}
      <div className="checkout-plans">
        {(Object.keys(plans) as Plan[]).map(plan => {
          const pending = resume?.plan === plan;
          return (
            <article className={`checkout-plan${plan === 'month' ? ' checkout-plan-featured' : ''}${pending ? ' checkout-plan-pending' : ''}`} key={plan}>
              {plan === 'month' && <span className="marketing-popular">FOR REGULAR USE</span>}
              <p className="checkout-plan-duration">PRO ACCESS</p>
              <h3>{plans[plan].name}</h3>
              <p className="marketing-plan-description">{plan === 'trial' ? 'A short window for a focused project.' : plan === 'month' ? 'For a month of active research and sharing.' : 'One purchase for ongoing use.'}</p>
              <p className="checkout-price">${price(plan)} <small>USD · one-time</small></p>
              <div className="checkout-plan-detail"><ul><li>{planDescriptions[plan]}</li><li>All Pro features included</li></ul></div>
              {!resume && <button type="button" disabled={(!session && !publicPricing) || closing || !!startingPlan}
                onClick={() => void choosePlan(plan)}
                aria-label={`Choose Plan: ${plans[plan].name}`}>{startingPlan === plan ? 'Opening checkout...' : 'Choose Plan'}</button>}
            </article>
          );
        })}
      </div>
      <p className="marketing-plan-note">All prices are USD. Every plan is a one-time purchase. One 3-Day Pass per purchase email. Buy here, then connect your purchase in the Chrome extension.</p>
      </section>
      <section className="marketing-pricing-activation" id="activate-in-extension" aria-labelledby="activation-title">
        <div className="marketing-pricing-activation-heading">
          <span className="marketing-eyebrow">AFTER PURCHASE</span>
          <h2 id="activation-title">Start using Pro in Chrome.</h2>
          <p>How Pro becomes available depends on where you started your purchase.</p>
        </div>
        <div className="marketing-pricing-activation-paths">
          <div className="marketing-pricing-activation-card marketing-pricing-activation-website">
            <span className="marketing-pricing-path-label">Bought on this website</span>
            <h3>Activate Pro in the extension</h3>
            <ol className="marketing-pricing-activation-steps">
              <li><strong>Complete your purchase here.</strong><span>At checkout, enter an email you can open.</span></li>
              <li><strong>Open Tab Copier in Chrome.</strong><span>At the bottom of the popup, select Activate Pro. <StoreLink href={storeUrl} placement="activation_guide">Install Tab Copier</StoreLink> if needed.</span></li>
              <li><strong>Confirm your email.</strong><span>Enter the same Purchase Email, then open the confirmation link sent to that inbox in the same Chrome browser.</span></li>
              <li><strong>Reopen Tab Copier.</strong><span>Pro becomes available after activation. A timed pass starts when Pro activates.</span></li>
            </ol>
            <figure className="marketing-pricing-activation-shot"><img src="/images/tab-copier-activate-footer-current.png" width="720" height="76" alt="Tab Copier popup footer showing Activate Pro below Copy selected" /><figcaption>In the current popup, Activate Pro is below Copy selected.</figcaption></figure>
            <p className="marketing-pricing-activation-note">Already activated Pro before? Open More (⋯) → Restore purchase instead. A timed pass keeps its original end date.</p>
          </div>
          <div className="marketing-pricing-activation-card marketing-pricing-activation-extension">
            <span className="marketing-pricing-path-label">Started in the extension</span>
            <h3>Reopen Tab Copier after payment</h3>
            <p>The extension checks your purchase and usually activates Pro automatically.</p>
            <p>Still seeing Free? Open More (⋯) and select <strong>Restore purchase</strong> to check again.</p>
          </div>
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
          <span className="marketing-eyebrow">WHAT CHANGES WITH PRO</span>
          <h2 id="comparison-title">Free vs Pro</h2>
          <p>Free includes 3 copies a day with up to 20 tabs each. See what changes with Pro.</p>
        </div>
        <div className="checkout-comparison-scroll">
          <table>
            <thead><tr><th scope="col">Feature</th><th scope="col">Free</th><th scope="col">Pro</th></tr></thead>
            <tbody>{comparison.map(([feature, free, pro]) => <tr key={feature}><th scope="row">{feature}</th><td>{free}</td><td>{pro}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      <section className="marketing-pricing-faq"><div><span className="marketing-eyebrow">PRICING FAQ</span><h2>Before you choose.</h2></div><div><details className="marketing-faq-item"><summary>Is this a subscription?<span aria-hidden="true">+</span></summary><div className="marketing-faq-answer"><p>No. Each pass is a one-time payment with no automatic renewal.</p></div></details><details className="marketing-faq-item"><summary>Do the three passes have different features?<span aria-hidden="true">+</span></summary><div className="marketing-faq-answer"><p>No. All three include unlimited copying, no tab count limit, tab group support, duplicate URL removal, and advanced Markdown styles. Only the access period differs.</p></div></details><details className="marketing-faq-item"><summary>When does a pass begin?<span aria-hidden="true">+</span></summary><div className="marketing-faq-answer"><p>The 3-Day and 30-Day periods begin after activation in the extension. Lifetime access has no expiry period.</p></div></details><details className="marketing-faq-item"><summary>How do I activate a purchase made here?<span aria-hidden="true">+</span></summary><div className="marketing-faq-answer"><p>Open Tab Copier, select Activate Pro at the bottom of the popup, and confirm your Purchase Email. <a href="#activate-in-extension">See the activation steps</a>.</p></div></details><details className="marketing-faq-item"><summary>What if I started my purchase in the extension?<span aria-hidden="true">+</span></summary><div className="marketing-faq-answer"><p>Reopen Tab Copier after payment. It usually activates Pro automatically. If it still shows Free, open More (⋯) → Restore purchase. <a href="#activate-in-extension">See both paths</a>.</p></div></details><RestoreFaq /></div></section>
      <p className="checkout-note">All plans are one-time purchases. No subscriptions or automatic renewals.</p>
    </div>
  );
}
