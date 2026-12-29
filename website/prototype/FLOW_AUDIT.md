# Checkout and recovery flow audit for visual review

This is a static behavior map of the current implementation. It does not change or execute checkout, payment, or recovery logic. All scenario links under `/prototype/` use illustrative data and local navigation.

| Existing behavior | Source | Prototype scene |
| --- | --- | --- |
| Three one-time passes: 3-Day $0.99 / 72 hours, 30-Day $4.99 / 720 hours, Lifetime $12 / no expiry | `website/src/lib/plans.ts` | Pricing cards; Checkout plan selector |
| Pricing requires a checkout ticket from the extension; status chooses new, unpaid resume, or terminal result | `website/src/lib/checkout-client.ts`, `website/src/app/pricing/page.tsx` | Checkout: new, resume, confirming, expired, session ended |
| New order collects purchase email and redirects to verified PayPal approval URL | `website/src/app/checkout/checkout-form.tsx` | Checkout: new, simulated PayPal handoff |
| Existing unpaid order shows plan, price and countdown. Continue uses its saved email without another form; cancel first verifies order closure | `website/src/app/pricing/page.tsx`, `website/src/app/checkout/resume/resume-payment.tsx` | Checkout: unpaid order, close check, close not confirmed, confirming |
| Email and order exceptions: invalid email, trial used/pending, stale or expired checkout, unavailable payment | `website/src/app/checkout/checkout-form.tsx` | Checkout exception scenes |
| PayPal return checks server order status and may attempt capture; outcomes include paid, pending, review, left, cancelled, expired, failed, refunded, reversed, trial email conflicts, unavailable. Continue Previous Order appears only when the server marks a left order resumable | `website/src/app/payment/return/payment-result.tsx` | Payment scene selector, including both left-order branches |
| Restore first checks the extension entitlement; if it cannot restore automatically, guide to purchase email | `extension/client.mjs` | Pricing FAQ explains the extension-first process |
| Recovery email request returns sent or no eligible purchase, and can be limited or unavailable | `extension/client.mjs`, `website/src/app/api/recovery/email/route.ts` | Covered by the Pricing FAQ at a summary level; extension-specific states are outside the website prototype |
| Opening the email link alone does not confirm; the page requires a button action and handles missing, expired, revoked, used or failed link | `website/src/app/recovery/page.tsx`, `website/src/app/api/recovery/confirm/route.ts` | Recovery: ready, confirming, success, missing, expired, revoked, used, network |
| Successful recovery retains original plan expiry and requires opening the same Chrome extension to sync | `website/src/app/recovery/page.tsx`, `background.mjs` | Recovery: success |

## Review boundaries

- The public prototype Pricing is a design review view. Its pass buttons open local checkout scenes, not `/checkout` or `/api/orders`.
- The real Pricing entry from the extension uses a short-lived ticket and server checkout state. The prototype cannot demonstrate those credentials or real order status.
- Payment scene switching does not call PayPal, capture payment, poll an order, or activate a license.
- Recovery scene switching never reads a ticket, looks up a purchase email, sends mail, or redeems a license.
- A selected payment or recovery outcome is a visual state, not evidence that the corresponding business action has happened.
- Payment success in this visual prototype ends with opening Tab Copier. The current live component also includes a fallback sentence about Restore purchase if Pro fails to sync; that sentence is deliberately excluded from the proposed success design after review feedback. Recovery remains a separate journey. This is a copy and information-architecture difference, not a change to payment or entitlement behavior.
- The live `/recovery` page is reached from a confirmation email. Without a valid ticket, it shows a missing-link error. `/prototype/recovery/` defaults to that error and offers review-only switches for valid, confirming, success, and failure states. The prototype website has no public navigation link to that route.

## Static review findings

The inspected UI paths expose distinct user-facing states for an existing unpaid order, payment confirmation, trial email conflict, and recovery errors. During a second line-by-line comparison, the prototype's direct cancel outcome, unconditional resume action after leaving PayPal, and “resolved status” shortcut were corrected to reflect the conditional live path. Website-specific checkout, payment, and email confirmation states are reviewable; extension restoration is summarized in Pricing FAQ. This review did not run live payment, webhook, or entitlement tests and makes no claim about their runtime correctness.
