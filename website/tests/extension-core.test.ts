import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outputModel, rights, effectiveSettings, reserveCopy, commitCopy, quotaState, groupTabs, requiresPro, orderTabs } from '../../extension/core.mjs';
const tabs=[{title:'First',url:'https://example.com/a?utm_source=one'},{title:'Second',url:'https://example.com/a?utm_source=two'},{title:'Other',url:'https://example.com/a?id=2'}];
test('free output ignores paid preference flags from storage',()=>{
  const model=outputModel(tabs,{format:'markdown',scope:'window',removeDuplicates:true,removeTracking:true,markdownStyle:'ordered'},rights(false));
  assert.equal(model.items.length,3);assert.ok(!model.text.startsWith('1.'));assert.equal(model.settings.removeDuplicates,false);
});
test('dedup compares cleaned complete URLs and preserves first selected title',()=>{
  const m=outputModel(tabs,{scope:'window',removeTracking:true,removeDuplicates:true},rights(true));
  assert.equal(m.removed,1);assert.equal(m.items[0].title,'First');assert.equal(m.items[1].url,'https://example.com/a?id=2');
  const raw=outputModel(tabs,{removeTracking:false,removeDuplicates:true},rights(true));assert.equal(raw.removed,0);
  const secondOnly=outputModel(tabs.slice(1),{removeTracking:true,removeDuplicates:true},rights(true));assert.equal(secondOnly.items[0].title,'Second');
});
test('different hash, meaningful parameters and parameter order are preserved',()=>{
  const urls=['https://example.com/a#one','https://example.com/a#two','https://example.com/a?a=1&b=2','https://example.com/a?b=2&a=1'];
  assert.equal(outputModel(urls.map(url=>({title:'same',url})),{removeTracking:true,removeDuplicates:true},rights(true)).items.length,4);
});
test('unsafe HTML titles and group names are escaped in text export',()=>{
  const m=outputModel([{title:'<script>&"',url:'https://example.com/?x="'}],{scope:'group',format:'html',includeGroupName:true},rights(true),'<img>');
  assert.ok(!m.text.includes('<script>'));assert.ok(m.text.includes('&lt;img&gt;'));assert.ok(m.text.includes('&amp;'));
});
test('free/legacy/pro have separate group and original capabilities',()=>{
  assert.equal(rights(false,true).groups,false);assert.equal(rights(false,true).dedup,true);
  assert.equal(effectiveSettings({scope:'group'},rights(false)).scope,'window');
  assert.equal(rights(true).groups,true);
});
test('reserving quota prevents parallel oversubscription, committing is idempotent',()=>{
  let q=reserveCopy(undefined,'2026-11-27',1000,'a');q=reserveCopy(q,'2026-11-27',1000,'b');q=reserveCopy(q,'2026-11-27',1000,'c');
  assert.throws(()=>reserveCopy(q,'2026-11-27',1000,'d'),/QUOTA_EXHAUSTED/);
  q=commitCopy(q,'a');const again=commitCopy(q,'a');assert.equal(again.used,1);
  assert.throws(()=>commitCopy(q,'unknown'),/COPY_LEASE_LOST/);
});
test('abandoned leases expire; rolling the clock back does not refill quota',()=>{
  let q=reserveCopy(undefined,'2026-11-27',1000,'a');assert.equal(quotaState(q,'2026-11-27',32000).leases.length,0);
  q=commitCopy(q,'a');assert.equal(quotaState(q,'2026-11-26',2000).used,1);assert.equal(quotaState(q,'2026-11-28',2000).used,0);
});
const grouped=[
  {title:'First',url:'https://example.com/a',windowId:1,windowTitle:'Window 1',groupId:10,groupTitle:'Research'},
  {title:'Second',url:'https://example.com/b',windowId:1,windowTitle:'Window 1',groupId:10,groupTitle:'Research'},
  {title:'Duplicate',url:'https://example.com/a',windowId:1,windowTitle:'Window 1',groupId:11,groupTitle:'Research'},
  {title:'Loose',url:'https://example.com/c',windowId:1,windowTitle:'Window 1',groupId:-1,groupTitle:'Ungrouped'},
  {title:'Other window',url:'https://example.com/d',windowId:2,windowTitle:'Window 2',groupId:10,groupTitle:'Research'},
];
test('group selection buckets use window/group IDs, retaining order and ungrouped tabs',()=>{
  const buckets=groupTabs(grouped);
  assert.equal(buckets.length,4);assert.deepEqual(buckets.map(g=>g.items.length),[2,1,1,1]);
  assert.notEqual(buckets[0].key,buckets[1].key);assert.notEqual(buckets[0].key,buckets[3].key);
});
test('grouped Markdown output matches sections, resets numbering, and drops deduplicated empty groups',()=>{
  const model=outputModel(grouped.slice(0,4),{scope:'window',format:'markdown',markdownStyle:'ordered',preserveGroups:true,removeDuplicates:true},rights(true));
  assert.equal(model.sections.length,2);assert.equal(model.removed,1);
  assert.equal(model.text,'## Research\n1. [First](https://example.com/a)\n2. [Second](https://example.com/b)\n\n## Ungrouped\n1. [Loose](https://example.com/c)');
});
test('group identification does not change free flat output or require Pro',()=>{
  const flat=outputModel(grouped,{scope:'window',format:'markdown',preserveGroups:true},rights(false));
  assert.equal(flat.sections.length,0);assert.ok(!flat.text.includes('## '));
  assert.equal(requiresPro({scope:'window',format:'markdown'},rights(false)),false);
  assert.equal(requiresPro({scope:'window',format:'markdown',preserveGroups:true},rights(false)),true);
  assert.equal(requiresPro({scope:'window',format:'markdown',preserveGroups:true},rights(false,true)),true);
});
test('URL output stays pure even with group headings enabled',()=>{
  for(const scope of ['window','all','group']){
    const settings={scope,format:'urls',preserveGroups:true,includeGroupName:true};
    const model=outputModel(grouped,settings,rights(true),'Research');
    assert.equal(model.text,grouped.map(t=>t.url).join('\n'));assert.equal(model.sections.length,0);
  }
  assert.equal(requiresPro({scope:'window',format:'urls',preserveGroups:true},rights(false)),false);
});
test('all-window structure distinguishes names and escapes headings in HTML and Markdown',()=>{
  const html=outputModel([{...grouped[0],groupTitle:'<img>&"'}],{scope:'all',format:'html',preserveGroups:true},rights(true));
  assert.ok(html.text.includes('<h2>Window 1</h2>\n\n<h3>&lt;img&gt;&amp;&quot;</h3>'));assert.ok(!html.text.includes('<img>'));
  const md=outputModel([{...grouped[0],groupTitle:'[unsafe]\nheading'}],{scope:'window',format:'markdown',preserveGroups:true},rights(true));
  assert.ok(md.text.startsWith('## \\[unsafe\\] heading\n'));
  const plain=outputModel(grouped,{scope:'all',format:'titleUrl',preserveGroups:true},rights(true));
  assert.ok(plain.text.includes('Window 1\n\nResearch'));assert.ok(plain.text.includes('Window 2\n\nResearch'));
});
test('current window is ordered first without mutating source and tabs retain browser order',()=>{
  const source=[{id:1,windowId:1,index:0},{id:2,windowId:9,index:2},{id:3,windowId:9,index:0},{id:4,windowId:2,index:0}];
  assert.deepEqual(orderTabs(source,9).map(t=>t.id),[3,2,1,4]);
  assert.deepEqual(source.map(t=>t.id),[1,2,3,4]);
});
test('all-window export emits each window once with nested groups and retains title for one selected window',()=>{
  const input=grouped.map(tab=>({...tab,windowTitle:tab.windowId===1?'Window 1 · Current window':'Window 2'}));
  const model=outputModel(input,{scope:'all',format:'markdown',preserveGroups:true},rights(true));
  assert.equal((model.text.match(/^## Window 1 · Current window$/gm)||[]).length,1);
  assert.equal((model.text.match(/^## Window 2$/gm)||[]).length,1);
  assert.ok(model.text.includes('### Research\n[First]'));assert.ok(model.text.includes('### Ungrouped\n[Loose]'));
  assert.ok(!model.text.includes(' / Research'));
  const single=outputModel(input.slice(-1),{scope:'all',format:'markdown',preserveGroups:true},rights(true));
  assert.ok(single.text.startsWith('## Window 2\n\n### Research\n'));
  const flat=outputModel(input,{scope:'all',format:'markdown',preserveGroups:false},rights(true));
  assert.ok(!flat.text.includes('## Window'));
});
