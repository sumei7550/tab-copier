# Tab Copier Website V1 visual prototype

Local preview only. This directory is isolated from the Next.js app, production Pricing and Checkout pages, payment APIs, and plan configuration. It makes no payment, order, recovery, or analytics requests. The pass buttons on prototype Pricing open local checkout scenes. The Add to Chrome button opens a local explanation dialog.

## Preview

From `website/`, run `node prototype/preview-server.mjs` and open:

| Page | Route | Primary planned keyword |
| --- | --- | --- |
| Home | `/prototype/` | Tab Copier Chrome extension; copy Chrome tabs |
| Features | `/prototype/features/` | copy multiple Chrome tabs; tabs to Markdown |
| How to use | `/prototype/how-to-use/` | how to copy multiple tabs in Chrome |
| Pricing | `/prototype/pricing/` | Tab Copier pricing |
| Privacy | `/prototype/privacy/` | Tab Copier privacy |
| Checkout scenes | `/prototype/checkout/` | No SEO target; review flow only |
| Payment outcomes | `/prototype/payment/` | No SEO target; review flow only |
| Recovery email confirmation | `/prototype/recovery/` | No SEO target; direct-link review only |

Each HTML document has a unique title and meta description, one H1, and H2/H3 section hierarchy. The shared navigation, contextual links, CTA, and footer connect the pages. These are keyword hypotheses; no search volume is claimed. This static JavaScript prototype is for visual review, not a production SEO implementation.

## Design direction

Clean SaaS for a lightweight Chrome productivity extension: white canvas, pale blue sections, compact blue actions, Manrope headings, restrained cards, and generous spacing. The home page follows the visitor's sequence: what it does, real UI imagery, what can be copied, use cases, three steps, Free versus Pro, FAQ, and CTA. Pricing leads with the Free allowance, then groups the three Pro passes by access period and shows the full comparison table.

The visual and information architecture references were [Yodo](https://withyodo.com/), [Toby](https://www.gettoby.com/), [PureTab](https://www.puretab.life/), [Excerpt Pricing](https://www.excerpt.pro/pricing), [Toby Pricing](https://www.gettoby.com/pricing), and [Intentional Pricing](https://www.tryintentional.com/pricing). No layouts, copy, or capabilities were copied. Toby's workspaces and collaboration concepts were intentionally excluded because Tab Copier copies links rather than managing saved tabs.

## Product fact check

- Source of plan names, prices and durations: `website/src/lib/plans.ts`. 3-Day Pass $0.99 / 72 hours after activation; 30-Day Pass $4.99 / 30 days after activation; Lifetime $12.00 / no expiry. Every pass is a one-time purchase. The 3-Day Pass is limited to one per purchase email.
- Source of Free/Pro entitlements: `website/src/app/pricing/page.tsx` and `extension/core.mjs`. Free: 3 copies per day and up to 20 tabs per copy. Pro: unlimited copies and tabs, tab group support, duplicate URL removal, advanced Markdown styles.
- Source of extension capabilities: `popup.html`, `popup.js`, `extension/core.mjs`, and `options.js`. Select tabs and scopes, filter by title or URL, Markdown / URLs / title + URL / HTML output, preview, optional pinned-tab exclusion and tracking-parameter cleanup. Chrome shortcut opens the popup, not a direct copy action.
- Privacy summary is based on `privacy.html` and `website/src/app/privacy/page.tsx`. Tab titles, URLs, copied content and filter terms remain in the browser; pseudonymous Mixpanel events, allowance data, and purchase/recovery data have separate handling.
- The product images now come from the freshly built 1.3.0 Sandbox popup. Run `node scripts/build-extension.mjs`, then `node website/prototype/capture-built-ui.mjs`. The capture page uses the built UI markup, `popup.css`, and icon; `source.json` records the original popup and CSS SHA-256 hashes. It replaces extension runtime scripts with local fixture data solely for screenshot capture. The sample tab names and URLs are illustrative and do not come from the user's browser. The prototype uses the resulting Markdown and URL-only screenshots. Before production implementation, capture the published extension itself and verify that its interface and privacy notice match the source.
- The Pricing FAQ includes `assets/current-build-recovery.jpg`, captured from the same freshly built 1.3.0 Sandbox popup markup and CSS with its recovery dialog open. The email field is empty and the tab names behind the dialog are fixture data.

## Review notes

Prototype routes are served by `preview-server.mjs` on port 4173, not by the production Next.js server. The preview server is development-only. The standalone HTML files hold planned metadata; the shared page content is rendered by `site.js`. A production build would move that content to server-rendered routes and connect the real install and purchase journeys after approval.

The checkout, payment, and recovery scenes map to current source behavior in [FLOW_AUDIT.md](FLOW_AUDIT.md). Follow the primary action on each page to review the normal purchase journey. Expand “Review other states” to inspect exceptions or alternate outcomes. Pricing FAQ explains how to start purchase restoration inside the extension, using a screenshot from the latest build. The website has no public recovery entry: its recovery confirmation prototype is only for reviewing the page reached from an emailed link. These controls use local navigation and sample data; they do not verify or trigger business outcomes.
