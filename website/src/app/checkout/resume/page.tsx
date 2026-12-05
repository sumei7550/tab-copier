import ResumePayment from './resume-payment';

export default function ResumeCheckout() {
  return <ResumePayment environment={process.env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox'} />;
}
