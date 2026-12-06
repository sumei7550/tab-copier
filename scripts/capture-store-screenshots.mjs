// Render store illustrations from the current production popup HTML/CSS.
// Sample tabs are local fixtures; browser, account, and payment APIs do not run.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { outputModel, rights } from '../extension/core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const built = join(root, 'build', 'extension-live');
const outputDir = join(root, 'store-assets');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const popup = await readFile(join(built, 'popup.html'), 'utf8');
const css = await readFile(join(built, 'popup.css'));
const popupJs = await readFile(join(built, 'popup.js'));
const manifest = JSON.parse(await readFile(join(built, 'manifest.json'), 'utf8'));
if (manifest.version !== '1.3.0' || manifest.version_name?.includes('sandbox')) {
  throw new Error('Capture requires the 1.3.0 production build.');
}
const sampleTabs = [
  ['Research brief', 'https://example.com/research-brief'],
  ['Design references', 'https://example.com/design-references'],
  ['Writing guide', 'https://example.com/writing-guide'],
  ['Release checklist', 'https://example.com/release-checklist'],
  ['Project notes', 'https://example.com/project-notes'],
  ['Team resources', 'https://example.com/team-resources'],
];
const pastedMarkdown = outputModel(
  sampleTabs.slice(0,5).map(([title,url],index)=>({title,url,index,windowId:1,groupId:-1})),
  {format:'markdown',scope:'window',markdownStyle:'ordered'}, rights(true),
).text;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

const fixture = String.raw`
const $ = id => document.getElementById(id);
const shot = new URLSearchParams(location.search).get('shot') || 'markdown';
const sample = ${JSON.stringify(sampleTabs)};
const groups = shot === 'groups';
const urls = shot === 'urls';
const html = shot === 'html';
$('upgradeLabel').textContent = 'View Pro';
$('upgradeBtn').hidden = groups;
$('quotaSummary').textContent = groups ? 'Pro active' : 'Free · 3 copies left today';
$('scopeLabel').textContent = 'Copy scope';
$('formatLabel').textContent = 'Format';
$('markdownStyleLabel').textContent = 'Markdown style';
$('dedupLabel').textContent = 'Remove duplicate URLs';
$('dedupHelp').textContent = 'Keep the first matching URL after tracking cleanup.';
$('preserveGroupsLabel').textContent = 'Preserve tab groups';
$('selectionHeading').textContent = 'Tabs';
$('countLabel').textContent = 'Selected 5';
$('selectAllBtn').textContent = 'Deselect all';
$('filterInput').placeholder = 'Filter tabs...';
$('previewHeading').textContent = 'Preview';
$('refreshPreviewBtn').textContent = 'Refresh';
$('copyBtn').disabled = false;
$('copyBtnText').textContent = 'Copy selected';
const setOptions = (id, values, selected) => {
  const node = $(id);
  for (const option of node.options) option.textContent = values[option.value] || option.value;
  node.value = selected;
};
setOptions('scopeSelect', {window:'Current window',tab:'Current tab',group:'Current tab group',all:'All windows'}, 'window');
setOptions('formatSelect', {markdown:'Markdown',urls:'URLs only',titleUrl:'Title + URL',html:'HTML links'}, urls ? 'urls' : html ? 'html' : 'markdown');
setOptions('markdownStyleSelect', {plain:'Plain links',bullet:'Unordered list',ordered:'Ordered list',task:'Task list'}, 'plain');
for (const [id,labelId] of [['scopeSelect','scopeLabel'],['formatSelect','formatLabel'],['markdownStyleSelect','markdownStyleLabel']]) {
  const select=$(id), group=document.createElement('div');
  group.className='choice-group'; group.setAttribute('role','radiogroup'); group.setAttribute('aria-labelledby',labelId);
  const order=id==='scopeSelect'?['tab','group','window','all']:id==='formatSelect'?['markdown','titleUrl','urls','html']:['plain','bullet','ordered','task'];
  for (const value of order) {
    const option=[...select.options].find(o=>o.value===value);
    const item=document.createElement('label'), radio=document.createElement('input'), caption=document.createElement('span');
    item.className='choice'; radio.type='radio'; radio.name=id+'Choice'; radio.value=value;
    radio.checked=select.value===value; caption.textContent=option.textContent;
    item.append(radio,caption); group.append(item);
  }
  select.hidden=true; select.after(group);
}
$('markdownStyleRow').hidden = urls || html;
$('dedupToggle').checked = false;
$('preserveGroups').checked = groups;
$('preserveGroups').disabled = !groups;
$('activateWebsitePrompt').hidden = groups;
const list = $('tabList');
const addTab = ([tabTitle,url], checked) => {
  const row = document.createElement('label'); row.className = 'tab-item';
  const check = document.createElement('input'); check.type = 'checkbox'; check.checked = checked;
  const icon = document.createElement('img'); icon.className = 'favicon'; icon.src = 'icons/icon16.png'; icon.alt = '';
  const label = document.createElement('span'); label.className = 'tab-title'; label.textContent = tabTitle; label.title = url;
  row.append(check, icon, label); return row;
};
const addGroup = (title, rows, checkedCount) => {
  const section = document.createElement('details'); section.className = 'tab-group'; section.open = true;
  const summary = document.createElement('summary');
  const groupCheck = document.createElement('input'); groupCheck.type = 'checkbox'; groupCheck.checked = checkedCount === rows.length;
  const dot = document.createElement('span'); dot.className = 'group-dot';
  const name = document.createElement('span'); name.className = 'group-name'; name.textContent = title;
  const count = document.createElement('span'); count.className = 'group-count'; count.textContent = checkedCount + '/' + rows.length;
  summary.append(groupCheck, dot, name, count); section.append(summary);
  for (const [index, row] of rows.entries()) section.append(addTab(row,index<checkedCount));
  list.append(section);
};
if (groups) { addGroup('Research', sample.slice(0,3), 3); addGroup('Project', sample.slice(3), 2); }
else sample.forEach((row,index)=>list.append(addTab(row,index<5)));
const selected = sample.slice(0,5);
if (urls) { $('previewText').classList.add('raw'); $('previewText').textContent = selected.map(x => x[1]).join('\n'); }
else if (html) { $('previewText').classList.add('raw'); $('previewText').textContent = selected.map(x => '<a href="' + x[1] + '">' + x[0] + '</a>').join('\n'); }
else {
  const sections=groups?[['Research',selected.slice(0,3)],['Project',selected.slice(3)]]:[['',selected]];
  for (const [name,rows] of sections) {
    if(name){const heading=document.createElement('h3'); heading.className='preview-group-title';heading.textContent=name;$('previewText').append(heading);}
    const container=document.createElement('div');
    for(const [title,url] of rows){const p=document.createElement('p'); const span=document.createElement('span');span.className='markdown-link';span.textContent=title;span.title=url;p.append(span);container.append(p);}
    $('previewText').append(container);
  }
}
`;

const shots = [
  { id:'markdown', file:'01-markdown-preview.png', eyebrow:'COPY TABS IN SECONDS', title:'Tabs to clean Markdown.', body:'Choose the tabs you need, preview the result, and copy a ready-to-paste list.' },
  { id:'urls', file:'02-urls-only.png', eyebrow:'FOUR OUTPUT FORMATS', title:'Just the links you need.', body:'Switch between Markdown, title + URL, URL-only, and HTML link output.' },
  { id:'groups', file:'03-pro-tab-groups.png', eyebrow:'PRO FEATURE', title:'Keep your tab groups.', body:'Select tabs by group and preserve their structure in your output.' },
  { id:'html', file:'04-html-links.png', eyebrow:'FLEXIBLE EXPORT', title:'HTML links, ready to paste.', body:'Generate link markup alongside the everyday text formats.' },
  { id:'pasted', file:'05-pasted-markdown.png', eyebrow:'READY TO PASTE', title:'Your links, organized.', body:'Copy an ordered Markdown list and paste it straight into your notes.' },
];
const temp = await mkdtemp(join(tmpdir(), 'tab-copier-store-'));
try {
  await mkdir(join(temp, 'icons'));
  await copyFile(join(built, 'icons', 'icon16.png'), join(temp, 'icons', 'icon16.png'));
  await copyFile(join(built, 'icons', 'icon24.png'), join(temp, 'icons', 'icon24.png'));
  await writeFile(join(temp, 'popup.css'), css);
  await writeFile(join(temp, 'fixture.js'), fixture);
  await writeFile(join(temp, 'popup.html'), popup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace('</body>', '<script src="fixture.js"></script></body>'));
  for (const shot of shots) {
    const pastedStage = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${shot.title}</title><style>
      *{box-sizing:border-box}html,body{margin:0;width:1280px;height:800px;overflow:hidden;font-family:Arial,Helvetica,sans-serif}
      body{background:linear-gradient(125deg,#f6f9ff,#e8efff 64%,#dce8ff);color:#14254a}
      .brand{position:absolute;left:72px;top:58px;display:flex;align-items:center;gap:12px;font-size:20px;font-weight:700}
      .brand img{width:32px;height:32px}.copy{position:absolute;left:72px;top:225px;width:480px}
      .eyebrow{color:#315de0;font-size:15px;font-weight:700;letter-spacing:2px}.title{font-size:58px;line-height:1.05;letter-spacing:-2px;margin:24px 0}
      .body{font-size:22px;line-height:1.5;color:#53617c;width:440px}.rule{position:absolute;left:72px;bottom:66px;width:110px;height:5px;border-radius:5px;background:#315de0}
      .editor{position:absolute;left:590px;top:112px;width:630px;height:570px;background:#fff;border:1px solid #dce3f1;border-radius:18px;box-shadow:0 26px 70px #203d7d25;overflow:hidden}
      .editor-bar{height:52px;background:#f8faff;border-bottom:1px solid #e9edf5;display:flex;align-items:center;justify-content:space-between;padding:0 24px;color:#52617d;font-size:14px}
      .editor-bar strong{color:#223250;font-size:16px}.badge{font-size:12px;color:#315de0;background:#ebf1ff;padding:5px 9px;border-radius:12px}
      .document{padding:38px 34px}.document h2{font-size:27px;margin:0 0 26px}.document pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:16px/2.05 Consolas,'Courier New',monospace;color:#263a61}
      .status{position:absolute;left:34px;bottom:25px;color:#7a869d;font-size:12px}
    </style><div class="brand"><img src="icons/icon24.png">Tab Copier</div><div class="copy"><div class="eyebrow">${shot.eyebrow}</div><h1 class="title">${shot.title}</h1><p class="body">${shot.body}</p></div><div class="rule"></div><div class="editor"><div class="editor-bar"><strong>Research links.md</strong><span class="badge">Markdown note</span></div><div class="document"><h2>Research links</h2><pre>${escapeHtml(pastedMarkdown)}</pre></div><div class="status">Example content · Generated by Tab Copier</div></div></html>`;
    const stage = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${shot.title}</title><style>
      *{box-sizing:border-box}html,body{margin:0;width:1280px;height:800px;overflow:hidden;font-family:Arial,Helvetica,sans-serif}
      body{background:linear-gradient(125deg,#f6f9ff,#e8efff 64%,#dce8ff);color:#14254a}
      .brand{position:absolute;left:72px;top:58px;display:flex;align-items:center;gap:12px;font-size:20px;font-weight:700}
      .brand img{width:32px;height:32px}.copy{position:absolute;left:72px;top:225px;width:500px}
      .eyebrow{color:#315de0;font-size:15px;font-weight:700;letter-spacing:2px}.title{font-size:58px;line-height:1.05;letter-spacing:-2px;margin:24px 0}
      .body{font-size:22px;line-height:1.5;color:#53617c;width:470px}.rule{position:absolute;left:72px;bottom:66px;width:110px;height:5px;border-radius:5px;background:#315de0}
      .window{position:absolute;left:625px;top:100px;width:610px;height:600px;background:white;border:1px solid #dce3f1;border-radius:22px;box-shadow:0 26px 70px #203d7d25;overflow:hidden}
      .bar{height:40px;background:#f9fbff;border-bottom:1px solid #e9edf5;display:flex;align-items:center;gap:7px;padding:0 17px}
      .bar i{display:block;width:8px;height:8px;border-radius:50%;background:#cbd5e5}.viewport{height:560px;overflow:hidden;padding:30px 16px}
      iframe{width:720px;height:600px;border:0;background:white;transform:scale(.8);transform-origin:top left}
    </style><div class="brand"><img src="icons/icon24.png">Tab Copier</div><div class="copy"><div class="eyebrow">${shot.eyebrow}</div><h1 class="title">${shot.title}</h1><p class="body">${shot.body}</p></div><div class="rule"></div><div class="window"><div class="bar"><i></i><i></i><i></i></div><div class="viewport"><iframe src="popup.html?shot=${shot.id}"></iframe></div></div></html>`;
    const page = join(temp, `${shot.id}.html`);
    await writeFile(page, shot.id==='pasted'?pastedStage:stage);
    const profile = join(temp, `profile-${shot.id}`);
    const result = spawnSync(chrome, ['--headless=new','--no-first-run','--no-default-browser-check','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1',`--user-data-dir=${profile}`,'--window-size=1280,800','--virtual-time-budget=1000',`--screenshot=${join(outputDir, shot.file)}`,pathToFileURL(page).href], { encoding:'utf8', timeout:30000 });
    if (result.status !== 0) throw new Error(`${shot.id}: ${result.stderr || result.error}`);
    console.log(shot.file);
  }
  await writeFile(join(outputDir, 'screenshot-source.json'), JSON.stringify({version:manifest.version, popupSha256:createHash('sha256').update(popup).digest('hex'), cssSha256:createHash('sha256').update(css).digest('hex'), popupJsSha256:createHash('sha256').update(popupJs).digest('hex'), pastedMarkdown, note:'Illustrative store images use the 1.3.0 live popup HTML/CSS and recreate its runtime choice buttons with sample tabs. The pasted Markdown example is generated by extension/core.mjs outputModel. Browser APIs and clipboard actions did not run.'}, null, 2)+'\n');
} finally {
  if (!temp.startsWith(join(tmpdir(), 'tab-copier-store-'))) throw new Error('Unexpected temporary path');
  await rm(temp, {recursive:true,force:true});
}
