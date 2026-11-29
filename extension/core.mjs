export const defaults = Object.freeze({ format: 'markdown', scope: 'window', markdownStyle: 'plain', removeDuplicates: false, removeTracking: true, excludePinned: false, includeGroupName: true, preserveGroups: false });
export function rights(pro, legacy = false) {
  return { unlimited: pro || legacy, groups: pro, lists: pro || legacy, dedup: pro || legacy };
}
export function requiresPro(settings, access) {
  return (settings.scope === 'group' && !access.groups) ||
    (settings.format === 'markdown' && settings.markdownStyle !== 'plain' && !!settings.markdownStyle && !access.lists) ||
    (!!settings.removeDuplicates && !access.dedup) ||
    (!!settings.preserveGroups && ['window','all'].includes(settings.scope) && settings.format !== 'urls' && !access.groups);
}
export function effectiveSettings(settings, access) {
  return { ...defaults, ...settings, scope: settings.scope === 'group' && !access.groups ? 'window' : (settings.scope || 'window'),
    markdownStyle: access.lists ? (settings.markdownStyle || 'plain') : 'plain', removeDuplicates: access.dedup && !!settings.removeDuplicates,
    preserveGroups: access.groups && !!settings.preserveGroups };
}
// IDs, not titles, distinguish identically named groups and separate windows.
export function groupTabs(tabs) {
  const groups=new Map();
  for(const tab of tabs){
    const key=`${tab.windowId ?? 0}:${tab.groupId ?? -1}`;
    if(!groups.has(key))groups.set(key,{key,windowId:tab.windowId,windowTitle:tab.windowTitle||'',groupId:tab.groupId??-1,title:tab.groupTitle||'',color:tab.groupColor||'grey',items:[]});
    groups.get(key).items.push(tab);
  }
  return [...groups.values()];
}
export function orderTabs(tabs,currentWindowId) {
  return [...tabs].sort((a,b)=>Number(b.windowId===currentWindowId)-Number(a.windowId===currentWindowId)||a.windowId-b.windowId||a.index-b.index);
}
export function cleanUrl(raw, tracking) {
  if (!tracking) return raw;
  try { const u = new URL(raw); [...u.searchParams.keys()].filter(k => /^(utm_|fbclid$|gclid$|mc_[ce]id$)/i.test(k)).forEach(k => u.searchParams.delete(k)); return u.toString(); } catch { return raw; }
}
export function usableUrl(raw) { return typeof raw === 'string' && /^(https?|file|ftp):/i.test(raw); }
const md = text => String(text).replace(/[\r\n]+/g, ' ').replace(/([\\\[\]])/g, '\\$1');
const html = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function outputModel(tabs, settings, access, groupName = '') {
  const s = effectiveSettings(settings, access), seen = new Set();
  const selected = tabs.filter(t => usableUrl(t.url)).map(t => ({ ...t, url: cleanUrl(t.url, s.removeTracking) }));
  const items = selected.filter(t => { if (!s.removeDuplicates) return true; if (seen.has(t.url)) return false; seen.add(t.url); return true; });
  const group = s.scope === 'group' && access.groups && s.includeGroupName && s.format !== 'urls' ? groupName : '';
  const sections=s.preserveGroups && ['window','all'].includes(s.scope) && s.format!=='urls'?groupTabs(items):[];
  const heading = (title,level=2) => s.format==='markdown'?`${'#'.repeat(level)} ${md(title)}`:s.format==='html'?`<h${level}>${html(title)}</h${level}>`:String(title).replace(/[\r\n]+/g,' ');
  const lines = rows => rows.map((t, i) => {
    if (s.format === 'urls') return t.url;
    if (s.format === 'titleUrl') return `${t.title}\n${t.url}`;
    if (s.format === 'html') return `<a href="${html(t.url)}">${html(t.title)}</a>`;
    const link = `[${md(t.title)}](${t.url.replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/[\r\n]/g, '')})`;
    return ({ bullet: '- ', ordered: `${i + 1}. `, task: '- [ ] ', plain: '' }[s.markdownStyle] || '') + link;
  }).join('\n');
  let text=lines(items);
  if(sections.length){
    let lastWindow;
    text=sections.map(section=>{
      let windowHeading='';
      if(s.scope==='all'&&lastWindow!==section.windowId){windowHeading=heading(section.windowTitle)+'\n\n';lastWindow=section.windowId;}
      return windowHeading+heading(section.title,s.scope==='all'?3:2)+'\n'+lines(section.items);
    }).join('\n\n');
  }
  else if (group && items.length) text = heading(group) + '\n' + text;
  return { text, items, sections, removed: selected.length - items.length, group, settings: s };
}
export function localDay(now = Date.now()) { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
export function quotaState(old, day, now) {
  const q = !old || day > old.day ? { day, used: 0, leases: [], committed: [] } : { ...old, leases: [...(old.leases || [])], committed: [...(old.committed || [])] };
  q.leases = q.leases.filter(l => l.until > now);
  return q;
}
export function reserveCopy(old, day, now, operation) {
  const q = quotaState(old, day, now);
  if (q.used + q.leases.length >= 3) throw new Error('QUOTA_EXHAUSTED');
  q.leases.push({ id: operation, until: now + 30_000 }); return q;
}
export function commitCopy(old, operation) {
  if (!old || old.committed?.includes(operation)) return old;
  if (!old.leases.some(l => l.id === operation)) throw new Error('COPY_LEASE_LOST');
  return { ...old, used: old.used + 1, leases: old.leases.filter(l => l.id !== operation), committed: [...(old.committed || []), operation].slice(-32) };
}
