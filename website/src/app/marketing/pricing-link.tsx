'use client';

import Link from 'next/link';
import { trackWeb } from '@/lib/web-analytics';

export default function PricingLink({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Link className={className} href="/pricing" onClick={() => trackWeb('web_pricing_cta_clicked')}>{children}</Link>;
}
