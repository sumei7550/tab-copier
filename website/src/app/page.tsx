'use client';
import {trackWeb} from '@/lib/web-analytics';

export default function Home() {
  return <section className="panel"><h1>Tab Copier Pro</h1><p>Unlock unlimited copying and all Pro features. To buy a plan, open Tab Copier in Chrome and select Upgrade to Pro.</p><a href="/pricing" onClick={()=>trackWeb('web_pricing_cta_clicked')}>See Plans</a></section>;
}
