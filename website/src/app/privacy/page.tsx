export default function Privacy() {
  return <section className="panel">
    <h1>Purchase and recovery data</h1>
    <p>This notice covers Tab Copier purchases, email and manual purchase recovery, and the daily free copy allowance.</p>
    <h2>Daily free copies</h2>
    <p>The extension sends the local date, the number of free copies used, and the reset time to our API. A signed site cookie remembers this allowance in the same browser profile until local midnight. The allowance request does not include an account or tab contents.</p>
    <h2>What we store</h2>
    <p>We store your purchase email, the payer email returned by PayPal, your plan, order and PayPal transaction IDs, payment status, license expiry, and a randomly generated extension installation ID. For recovery, we also store the request, verification notes or email request timestamps, and processing timestamps.</p>
    <h2>How we use it</h2>
    <p>We use this data to verify payments, activate Pro, handle refunds and reversals, and restore purchases. Vercel hosts the site and API, Supabase stores order and license records, PayPal processes payments, and Resend delivers recovery confirmation emails. We do not share your purchase email with Mixpanel or use it for marketing.</p>
    <p>The website also sends pseudonymous usage events to Mixpanel, including an anonymous browser ID saved in local storage, page path without query parameters, plan choice, and payment or recovery outcome. These events do not contain your email, order ID, PayPal details, recovery link, or form contents. Mixpanel receives the request IP address to infer location.</p>
    <h2>Email and purchase verification</h2>
    <p>Your purchase email is not verified at checkout. Email recovery requires access to that inbox and a confirmation link sent to it. If you no longer control the address or your older purchase has no saved email, contact support for manual recovery. You can buy without creating a Tab Copier account. We do not receive or store PayPal passwords, card details, tab titles, URLs, or copied content.</p>
    <p>To access, correct, or request deletion of your purchase contact data, email <a href="mailto:sumei7550@outlook.com">sumei7550@outlook.com</a>. We need to verify ownership, and deleting records may affect your ability to restore your purchase.</p>
  </section>;
}
