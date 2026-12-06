import type { Metadata } from 'next';
import Link from 'next/link';
import './style.css';
import './marketing/marketing.css';
import WebAnalytics from './web-analytics';
import { storeUrl } from './marketing/components';
import StoreLink from './marketing/store-link';

export const metadata: Metadata = {
  metadataBase: new URL('https://tab-copier.vercel.app'),
  title: 'Tab Copier',
  description: 'Copy the Chrome tabs you choose as clean, ready-to-paste links.',
  verification: {
    google: '-1t7qtzy1DcFD03YxrjvuYazuZgi0DpPgzqf24Fwlro',
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  const sandbox = process.env.PAYPAL_ENV === 'sandbox';
  return <html lang="en"><body><WebAnalytics />
    <div className="site-ribbon">Tab Copier Website {sandbox && <span>Sandbox · No real payments</span>}</div>
    <header className="site-header"><div className="site-nav-inner"><Link className="site-brand" href="/"><img src="/images/tab-copier-icon.png" alt="" />Tab Copier</Link><nav className="site-nav-links" aria-label="Main navigation"><Link href="/">Home</Link><Link href="/features">Features</Link><Link href="/how-to-use">How to use</Link><Link href="/pricing">Pricing</Link></nav><StoreLink className="site-install" href={storeUrl} placement="header">Add to Chrome</StoreLink><details className="site-mobile-nav"><summary aria-label="Toggle navigation">☰</summary><nav aria-label="Mobile navigation"><Link href="/">Home</Link><Link href="/features">Features</Link><Link href="/how-to-use">How to use</Link><Link href="/pricing">Pricing</Link></nav></details></div></header>
    <main className="site-main">{children}</main>
    <footer className="site-footer"><div className="site-footer-grid"><div><Link className="site-brand" href="/"><img src="/images/tab-copier-icon.png" alt="" />Tab Copier</Link><p>Turn open Chrome tabs into useful links.</p></div><div><strong>Explore</strong><Link href="/features">Features</Link><Link href="/how-to-use">How to use</Link><Link href="/pricing">Pricing</Link></div><div><strong>More</strong><Link href="/privacy">Privacy</Link><a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Support">Contact</a></div></div><div className="site-footer-bottom">© 2026 Tab Copier</div></footer>
  </body></html>;
}
