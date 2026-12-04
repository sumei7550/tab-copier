import Link from 'next/link';
import { plans, price } from '@/lib/plans';
import PricingLink from './pricing-link';
import StoreLink from './store-link';

export const storeUrl = 'https://chromewebstore.google.com/detail/tab-copier-copy-tabs-as-m/jokakblbincnhdmnhabpmdpobheebajf';

export function StoreButton({ children = 'Add to Chrome', secondary = false, placement = 'hero' }: { children?: React.ReactNode; secondary?: boolean; placement?: string }) {
  return <StoreLink className={`marketing-button${secondary ? ' is-secondary' : ''}`} href={storeUrl} placement={placement}>{children}</StoreLink>;
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <span className="marketing-eyebrow">{children}</span>;
}

export function ProductShot({ variant = 'markdown', caption }: { variant?: 'markdown' | 'urls'; caption?: string }) {
  const url = variant === 'markdown' ? '/images/tab-copier-markdown-current.png' : '/images/tab-copier-urls-current.png';
  return <figure className="marketing-shot"><img src={url} width="720" height="600" alt={variant === 'markdown' ? 'Current Tab Copier extension interface showing selected tabs and Markdown preview' : 'Current Tab Copier extension interface showing URLs-only output'} />{caption && <figcaption>{caption}</figcaption>}</figure>;
}

export function UpgradeCta() {
  return <section className="marketing-closing"><div><Eyebrow>READY WHEN YOU ARE</Eyebrow><h2>From open tabs to a tidy list.</h2><p>Choose the pages you need, check the output, and copy.</p></div><div className="marketing-closing-actions"><StoreButton placement="closing" /><Link className="marketing-button is-outline" href="/how-to-use">See how it works</Link></div></section>;
}

export function RestoreFaq() {
  return <details className="marketing-faq-item"><summary>How do I restore a Pro purchase?<span aria-hidden="true">+</span></summary><div className="marketing-faq-answer"><p>Open Tab Copier in the same Chrome browser, select More (⋯), then Restore purchase. The extension first checks your existing access. If it asks for your purchase email, enter the address used at checkout and open the confirmation link sent to that inbox. Confirm on the website, then reopen the extension. The original plan expiration date still applies.</p><figure className="marketing-recovery-shot"><img src="/images/tab-copier-recovery-current.png" width="720" height="600" alt="Current Tab Copier extension purchase email recovery dialog" /><figcaption>Current extension UI · purchase email step</figcaption></figure></div></details>;
}

export const freeProRows = [
  ['Copies per day', '3 per day', 'Unlimited'],
  ['Tabs per copy', 'Up to 20', 'Unlimited'],
  ['Tab group support', 'Not included', 'Included'],
  ['Duplicate URL removal', 'Not included', 'Included'],
  ['Advanced Markdown styles', 'Not included', 'Included'],
];

export function ComparisonTable() {
  return <div className="marketing-table-scroll"><table><thead><tr><th scope="col">Capability</th><th scope="col">Free</th><th scope="col">Every Pro pass</th></tr></thead><tbody>{freeProRows.map(([feature, free, pro]) => <tr key={feature}><th scope="row">{feature}</th><td>{free}</td><td>{pro}</td></tr>)}</tbody></table></div>;
}

export function PriceTeaser() {
  return <section className="marketing-section marketing-price-teaser"><div><Eyebrow>FREE OR PRO</Eyebrow><h2>Start free. Choose more room when you need it.</h2><p>Free includes three copies a day with up to 20 tabs per copy. Every Pro pass adds unlimited copying and all advanced features.</p><PricingLink className="marketing-button">Compare plans</PricingLink></div><div className="marketing-price-grid"><div><span>FREE</span><strong>$0</strong><small>3 copies per day</small></div><div><span>PRO FROM</span><strong>${price('trial')}</strong><small>{plans.trial.name} · one-time</small></div></div></section>;
}
