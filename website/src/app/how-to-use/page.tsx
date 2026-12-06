import type { Metadata } from 'next';
import Link from 'next/link';
import { Eyebrow, ProductShot, StoreButton, UpgradeCta } from '../marketing/components';

export const metadata: Metadata = {
  alternates: { canonical: '/how-to-use' },
  title: 'How to Copy Multiple Chrome Tabs | Tab Copier',
  description: 'A simple guide to selecting Chrome tabs, choosing Markdown or another output format, previewing links, and copying the result with Tab Copier.',
};

export default function HowToUse() {
  return <div className="marketing-page">
    <section className="marketing-page-hero"><Eyebrow>HOW TO USE TAB COPIER</Eyebrow><h1>Copy the links you need<br /><em>in three steps.</em></h1><p className="marketing-lead">Tab Copier works with open tabs in Chrome. Select a scope, adjust the list, preview the output, and copy.</p><StoreButton /></section>
    <section className="marketing-section marketing-guide"><div className="marketing-guide-row"><div><span className="marketing-guide-number">01</span><h2>Open the extension</h2><p>Open Tab Copier from the Chrome toolbar while the pages you want to share are open.</p></div><ProductShot variant="markdown" /></div><div className="marketing-guide-row"><div><span className="marketing-guide-number">02</span><h2>Choose tabs and a format</h2><p>Choose a copy scope. Select the tabs you want, filter the list by title or URL, and pick Markdown, URLs only, title + URL, or HTML links.</p></div><ProductShot variant="urls" /></div><div className="marketing-guide-row"><div><span className="marketing-guide-number">03</span><h2>Preview, copy, paste</h2><p>Check the preview, then use Copy selected. Paste the result into your note, document, email, or chat.</p><Link className="marketing-text-link" href="/features">Explore the features ↗</Link></div><div className="marketing-guide-result"><Eyebrow>READY TO PASTE</Eyebrow><code>[Research brief](https://example.com/research-brief)<br />[Design references](https://example.com/design-references)<br />[Writing guide](https://example.com/writing-guide)</code><small>Illustrative output</small></div></div></section>
    <section className="marketing-band"><div className="marketing-section marketing-help"><div><Eyebrow>NEED MORE ROOM?</Eyebrow><h2>Start free. Upgrade when the limits get in your way.</h2><p>Free includes three copies per day and up to 20 tabs per copy. Pro removes those limits and adds tab group support, duplicate URL removal, and advanced Markdown styles.</p><Link className="marketing-button" href="/pricing">Compare plans</Link></div></div></section>
    <UpgradeCta />
  </div>;
}
