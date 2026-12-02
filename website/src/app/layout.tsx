import type { Metadata } from 'next';
import './style.css';
import WebAnalytics from './web-analytics';
export const metadata: Metadata = { title: 'Tab Copier Pro', description: 'Compare Tab Copier Pro plans and manage your purchase.' };
export default function Layout({ children }: { children: React.ReactNode }) {
  const sandbox = process.env.PAYPAL_ENV === 'sandbox';
  return <html lang="en"><body><WebAnalytics />
    <header className="site-header"><nav aria-label="Main navigation">
      <a className="site-brand" href="/">Tab Copier</a>
      {sandbox && <span className="site-sandbox">Sandbox · No real payments</span>}
      <a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Support">Contact Support</a>
    </nav></header>
    <main>{children}</main>
  </body></html>;
}
