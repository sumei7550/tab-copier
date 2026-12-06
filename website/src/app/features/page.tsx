import type { Metadata } from 'next';
import Link from 'next/link';
import { Eyebrow, ProductShot, StoreButton, UpgradeCta } from '../marketing/components';

export const metadata: Metadata = {
  alternates: { canonical: '/features' },
  title: 'Features — Copy Chrome Tabs Your Way | Tab Copier',
  description: 'Copy selected Chrome tabs as Markdown, URLs, title and URL, or HTML. Preview output, filter tabs, and use Pro tools for duplicate removal and advanced Markdown.',
};

export default function Features() {
  return <div className="marketing-page">
    <section className="marketing-page-hero"><Eyebrow>FEATURES</Eyebrow><h1>Open tabs in.<br /><em>Useful links out.</em></h1><p className="marketing-lead">Tab Copier keeps the job focused: choose the open tabs you want, choose the format, and copy the result where you need it.</p><StoreButton /></section>
    <section className="marketing-section marketing-detail"><div><Eyebrow>MULTIPLE TABS COPY</Eyebrow><h2>Copy a set of pages at once.</h2><p>Work with the current tab, current tab group, current window, or all windows. Select individual tabs and filter the list by title or URL before copying.</p><ul><li>Choose the copy scope</li><li>Select and deselect tabs</li><li>Filter by title or URL</li></ul></div><ProductShot variant="markdown" /></section>
    <section className="marketing-band"><div className="marketing-section"><div className="marketing-section-head"><Eyebrow>OUTPUT FORMATS</Eyebrow><h2>Links that fit your next step.</h2><p>Choose a format for a document, note, email, or chat. Preview the output before copying.</p></div><div className="marketing-format-grid"><article><span>01</span><h3>Markdown</h3><p>Clean links for notes and documents. Pro adds list and task styles.</p></article><article><span>02</span><h3>URLs only</h3><p>Plain addresses ready to paste into another tool.</p></article><article><span>03</span><h3>Title + URL</h3><p>Readable page names alongside their addresses.</p></article><article><span>04</span><h3>HTML links</h3><p>Anchor tags for HTML-based workflows.</p></article></div></div></section>
    <section className="marketing-section marketing-detail is-reversed"><ProductShot variant="urls" /><div><Eyebrow>PREVIEW AND COPY</Eyebrow><h2>Check the list before it leaves Chrome.</h2><p>Tab Copier previews what will be copied. You can change the selected tabs or output format, then copy the updated result.</p><p>Options include excluding pinned tabs and cleaning common tracking parameters from URLs.</p></div></section>
    <section className="marketing-section"><div className="marketing-section-head"><Eyebrow>PRO FEATURES</Eyebrow><h2>More control when you need it.</h2><p>Every Pro pass includes the same capabilities.</p></div><div className="marketing-feature-grid is-three"><article className="marketing-feature-card"><span className="marketing-glyph">∞</span><h3>No daily or tab limit</h3><p>Copy as often as you need, with no tab count limit per copy.</p></article><article className="marketing-feature-card"><span className="marketing-glyph">◎</span><h3>Remove duplicate URLs</h3><p>Keep the result clean when multiple selected tabs lead to the same URL.</p></article><article className="marketing-feature-card"><span className="marketing-glyph">≡</span><h3>Advanced Markdown</h3><p>Choose plain links, bullets, numbered lists, or task lists. Pro also supports tab groups.</p></article></div><Link className="marketing-text-link marketing-below-link" href="/pricing">Compare Free and Pro ↗</Link></section>
    <UpgradeCta />
  </div>;
}
