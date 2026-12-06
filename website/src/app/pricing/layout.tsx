import type { Metadata } from 'next';

export const metadata: Metadata = {
  alternates: { canonical: '/pricing' },
  title: 'Pricing — Free and Pro Passes | Tab Copier',
  description: 'Compare Tab Copier Free and three one-time Pro passes: 3-Day, 30-Day, and Lifetime. All Pro passes include the same features.',
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
