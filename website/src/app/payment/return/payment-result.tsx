'use client';

import { useEffect, useRef, useState } from 'react';
import { pollPayment } from '@/lib/payment-poll';
import { orderPath, paymentResultPath } from '@/lib/purchase-routes';
import {trackWeb} from '@/lib/web-analytics';
import {storeUrl} from '@/app/marketing/components';
import StoreLink from '@/app/marketing/store-link';
import './receipt.css';

const copy = {
  checking: { title: 'Verifying your payment...', detail: 'Please keep this page open while we check your order.', tone: 'waiting' },
  pending: { title: 'Payment Processing', detail: "We're waiting for payment confirmation.", tone: 'waiting' },
  paid: { title: 'Payment Successful', detail: 'Your purchase is confirmed.', tone: 'success' },
  review: { title: 'Payment Needs Review', detail: 'Contact support to verify your order and activate Pro. Please don’t pay again.', tone: 'attention' },
  trial_email_used: {title:'3-Day Pass Already Used',detail:'This purchase email has already used the 3-Day Pass. This checkout was stopped. Choose another plan; if PayPal shows a completed payment, contact support.',tone:'attention'},
  trial_email_pending: {title:'Another Order Is Still Open',detail:'This purchase email has an unfinished 3-Day Pass order. Continue or cancel that order first. If PayPal shows a completed payment, contact support.',tone:'attention'},
  refunded: { title: 'Payment Refunded', detail: 'Check PayPal for refund details, or contact support for help.', tone: 'attention' },
  reversed: { title: 'Payment Reversed', detail: 'Check PayPal for transaction details, or contact support for help.', tone: 'attention' },
  left: { title: 'Payment Not Completed', detail: 'You left PayPal before completing your payment.', tone: 'attention' },
  cancelled: { title: 'Order Cancelled', detail: 'You can now choose a new plan.', tone: 'attention' },
  expired: { title: 'Order Expired', detail: 'You can now choose a new plan.', tone: 'attention' },
  failed: { title: 'Payment Failed', detail: "We couldn't complete your payment. Please try again.", tone: 'attention' },
  unavailable: { title: 'Payment Status Unavailable', detail: 'We couldn’t verify the status of this order. If you already paid, reopen Tab Copier to check your purchase, or contact support.', tone: 'attention' },
} as const;

type ReceiptState = keyof typeof copy;

export default function PaymentResult({ view }: { view: 'return' | 'success' | 'pending' | 'cancel' }) {
  const [status, setStatus] = useState<ReceiptState>('checking');
  const [orderId, setOrderId] = useState<string>();
  const [canResume, setCanResume] = useState(false);
  const [purchaseSource, setPurchaseSource] = useState<'extension' | 'website'>('extension');
  const purchaseSourceRef=useRef<'extension'|'website'|'unknown'>('unknown');
  const trackedStatus=useRef<ReceiptState|undefined>(undefined);

  useEffect(()=>{
    if(status==='checking'||trackedStatus.current===status)return;
    trackedStatus.current=status;
    trackWeb('web_payment_status_viewed',{status,source:purchaseSourceRef.current});
  },[status]);

  useEffect(() => {
    const controller = new AbortController();
    const source = new URLSearchParams(location.search);
    const target = new URLSearchParams();
    for (const key of view === 'return' ? ['order', 'token'] : ['order']) {
      if (source.has(key)) target.set(key, source.get(key) ?? '');
    }

    async function readResult() {
      if (!target.size && view !== 'return') {
        if (!controller.signal.aborted) setStatus(view === 'cancel' ? 'left' : 'unavailable');
        return;
      }
      let boundOrder: string | undefined;
      try {
        const response = await fetch(`/api/checkout/status?${target}`, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        });
        const result = await response.json();
        controller.signal.throwIfAborted();
        if (!response.ok || typeof result.orderId !== 'string') throw new Error('ORDER_NOT_FOUND');
        purchaseSourceRef.current=result.source === 'website' ? 'website' : 'extension';
        setPurchaseSource(purchaseSourceRef.current);
        boundOrder = result.orderId;
        setOrderId(boundOrder);
        let state = result.status;

        if (view === 'return' && state === 'created' && !target.size) {
          setStatus('unavailable');
          return;
        }
        if (view === 'return' && ['created','review'].includes(state)) {
          const captured = await pollPayment({
            signal: controller.signal,
            attempts: 2,
            delay: 2000,
            onRetry: () => {},
            request: async () => {
              const capture = await fetch(orderPath('/api/checkout/capture', result.orderId), {
                method: 'POST', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]),
              });
              const data = await capture.json();
              if (!capture.ok) throw new Error(data.error || 'SERVICE_UNAVAILABLE');
              return data;
            },
          });
          state = captured.status;
          if (state === 'failed') {
            setStatus('failed');
            return;
          }
        }
        controller.signal.throwIfAborted();

        if (view === 'cancel' && state === 'created' && !result.confirming) {
          setCanResume(result.resumable === true);
          setStatus('left');
          return;
        }
        const canonical = paymentResultPath(state, result.orderId);
        if (new URL(canonical, location.origin).pathname !== location.pathname) {
          location.replace(canonical);
          return;
        }
        switch (state) {
          case 'paid':
          case 'review':
          case 'refunded':
          case 'reversed':
          case 'cancelled':
          case 'expired':
            setStatus(state);
            break;
          default:
            setStatus('pending');
        }
      } catch(error) {
        if (controller.signal.aborted) return;
        if(error instanceof Error&&['TRIAL_EMAIL_USED','TRIAL_EMAIL_PENDING'].includes(error.message)){setStatus(error.message==='TRIAL_EMAIL_USED'?'trial_email_used':'trial_email_pending');return;}
        if (view === 'return' && boundOrder) location.replace(paymentResultPath('created', boundOrder));
        else setStatus('unavailable');
      }
    }
    void readResult();
    return () => controller.abort();
  }, [view]);

  const receipt = copy[status];
  return (
    <section className="panel payment-receipt" data-view={view} aria-labelledby="payment-result-title">
      <div role="status" aria-atomic="true">
        <span className="payment-receipt-mark" data-tone={receipt.tone} aria-hidden="true">
          {status === 'paid' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12 4 4L19 6" />
            </svg>
          ) : ['left', 'cancelled', 'expired'].includes(status) ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              {status === 'expired' ? <path d="M12 7v5l3 2" /> : <path d="m12 8-4 4 4 4m-4-4h8" />}
            </svg>
          ) : status === 'checking' ? (
            <span className="payment-receipt-spinner" />
          ) : '!'}
        </span>
        <h1 id="payment-result-title">{receipt.title}</h1>
        <p className="payment-receipt-summary">{receipt.detail}</p>
      </div>

      {status === 'left' && canResume && orderId && (
        <div className="payment-receipt-available">
          <h2>Your order is still available</h2>
          <p>You can continue your previous order or choose a different plan.</p>
        </div>
      )}

      {status === 'paid' && (
        <div className="payment-receipt-next">
          <h2>{purchaseSource === 'website' ? 'Activate Pro in Tab Copier' : 'Open Tab Copier to use Pro'}</h2>
          {purchaseSource === 'website' ? <>
            <p>Open Tab Copier and select <strong>Activate Pro</strong> at the bottom of the popup. Use the same Purchase Email you entered at checkout.</p>
            <p><a href="/pricing#activate-in-extension">See the activation steps</a> · <StoreLink href={storeUrl} placement="payment_success">Install Tab Copier</StoreLink></p>
          </> : <>
            <p>Pro usually activates automatically after payment.</p>
            <p>Still showing Free? Choose <strong>More (⋯) → Restore purchase</strong>.</p>
          </>}
        </div>
      )}
      {['pending','review'].includes(status) && orderId && <button className="payment-receipt-retry"
        onClick={() => location.assign(orderPath('/payment/return', orderId))}>Check Payment Status</button>}
      {['left', 'cancelled', 'expired', 'failed', 'unavailable','trial_email_used','trial_email_pending'].includes(status) && (
        <div className="payment-receipt-actions">
          {status === 'left' && canResume && orderId && <a className="payment-receipt-action payment-receipt-action-primary" href={orderPath('/checkout/resume', orderId)}>Continue Previous Order</a>}
          <a className="payment-receipt-action payment-receipt-action-secondary" href="/pricing">View Plans</a>
        </div>
      )}
      {status !== 'checking' && (
        <div className="payment-receipt-support">
          {view === 'cancel' && <span>Need help?</span>}
          <a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Payment%20Support">{view === 'cancel' ? 'Contact Us' : 'Contact Support'}</a>
        </div>
      )}
    </section>
  );
}
