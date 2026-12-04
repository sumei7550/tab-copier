// Capture illustrative website images from the current sandbox build's popup
// markup and stylesheet. The fixture supplies sample tabs; it never runs the
// extension's payment, storage, or browser APIs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const built = join(root, 'build', 'extension-sandbox');
const images = join(root, 'website', 'public', 'images');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const popup = await readFile(join(built, 'popup.html'), 'utf8');
const css = await readFile(join(built, 'popup.css'));
const manifest = JSON.parse(await readFile(join(built, 'manifest.json'), 'utf8'));
if (!manifest.version_name?.includes('sandbox')) throw new Error('Build the sandbox extension before capturing screenshots.');

const fixture = String.raw`
const $ = id => document.getElementById(id);
const shot = new URLSearchParams(location.search).get('shot') || 'markdown';
const urlsOnly = shot === 'urls';
const sample = [
  ['Research brief', 'https://example.com/research-brief'],
  ['Design references', 'https://example.com/design-references'],
  ['Writing guide', 'https://example.com/writing-guide'],
  ['Release checklist', 'https://example.com/release-checklist'],
  ['Project notes', 'https://example.com/project-notes'],
  ['Team resources', 'https://example.com/team-resources']
];
function choices(id, values, selected) {
  const select = $(id);
  select.hidden = true;
  const group = document.createElement('div');
  group.className = 'choice-group';
  group.setAttribute('role', 'radiogroup');
  for (const [value, title] of values) {
    const label = document.createElement('label');
    label.className = 'choice';
    const radio = document.createElement('input');
    radio.type = 'radio'; radio.name = id + 'Choice'; radio.value = value;
    radio.checked = value === selected;
    const caption = document.createElement('span'); caption.textContent = title;
    label.append(radio, caption); group.append(label);
  }
  select.after(group);
}
$('upgradeLabel').textContent = 'Upgrade';
$('quotaSummary').textContent = 'Free · 3 copies left today';
$('quotaTooltip').hidden = true;
$('scopeLabel').textContent = 'Copy scope';
$('formatLabel').textContent = 'Format';
$('markdownStyleLabel').textContent = 'Markdown style';
$('dedupLabel').textContent = 'Remove duplicate URLs';
$('dedupHelp').textContent = 'Keep the first matching URL after tracking cleanup.';
$('preserveGroupsLabel').textContent = 'Preserve tab groups';
$('preserveGroups').disabled = urlsOnly;
$('selectionHeading').textContent = 'Tabs';
$('countLabel').textContent = 'Selected 5';
$('selectAllBtn').textContent = 'Deselect all';
$('filterInput').placeholder = 'Filter tabs...';
$('previewHeading').textContent = 'Preview';
$('refreshPreviewBtn').textContent = 'Refresh';
$('copyBtn').disabled = false;
$('copyBtnText').textContent = 'Copy selected';
choices('scopeSelect', [['tab','Current tab'],['group','Current tab group'],['window','Current window'],['all','All windows']], 'window');
choices('formatSelect', [['markdown','Markdown'],['titleUrl','Title + URL'],['urls','URLs only'],['html','HTML links']], urlsOnly ? 'urls' : 'markdown');
$('markdownStyleRow').hidden = urlsOnly;
if (!urlsOnly) choices('markdownStyleSelect', [['plain','Plain links'],['bullet','Unordered list'],['ordered','Ordered list'],['task','Task list']], 'plain');
const list = $('tabList');
const section = document.createElement('details'); section.className = 'tab-group'; section.open = true;
const summary = document.createElement('summary');
const groupCheck = document.createElement('input'); groupCheck.type = 'checkbox'; groupCheck.indeterminate = true;
const dot = document.createElement('span'); dot.className = 'group-dot';
const name = document.createElement('span'); name.className = 'group-name'; name.textContent = 'Ungrouped';
const count = document.createElement('span'); count.className = 'group-count'; count.textContent = '5/6';
summary.append(groupCheck, dot, name, count); section.append(summary);
for (const [index, [title, url]] of sample.entries()) {
  const row = document.createElement('label'); row.className = 'tab-item';
  const check = document.createElement('input'); check.type = 'checkbox'; check.checked = index < 5;
  const icon = document.createElement('img'); icon.className = 'favicon'; icon.src = 'icons/icon16.png'; icon.alt = '';
  const text = document.createElement('span'); text.className = 'tab-title'; text.textContent = title; text.title = url;
  row.append(check, icon, text); section.append(row);
}
list.append(section);
const preview = $('previewText');
if (urlsOnly) {
  preview.classList.add('raw');
  preview.textContent = sample.slice(0,5).map(row => row[1]).join('\n');
} else {
  for (const [title, url] of sample.slice(0,5)) {
    const row = document.createElement('p');
    const link = document.createElement('span'); link.className = 'markdown-link';
    link.textContent = title; link.title = url;
    row.append(link); preview.append(row);
  }
}
if (shot === 'recovery') {
  $('recoveryTitle').textContent = 'Restore with your purchase email';
  $('recoveryIntro').textContent = "Enter the email you used at checkout. We'll check for an eligible purchase and email a confirmation link if one is found. Open it, then reopen Tab Copier to finish restoring Pro.";
  $('recoveryEmailOptions').hidden = false;
  $('recoveryPrimary').hidden = true;
  $('recoveryHelpText').textContent = "Can't use this email?";
  $('recoveryContact').textContent = 'Contact support';
  $('recoveryDialog').showModal();
  document.activeElement?.blur();
}
if (shot === 'activate') {
  document.documentElement.classList.add('capture-footer');
}
`;

const temp = await mkdtemp(join(tmpdir(), 'tab-copier-shots-'));
try {
  await mkdir(join(temp, 'icons'));
  await copyFile(join(built, 'icons', 'icon16.png'), join(temp, 'icons', 'icon16.png'));
  await copyFile(join(built, 'icons', 'icon24.png'), join(temp, 'icons', 'icon24.png'));
  await writeFile(join(temp, 'popup.css'), css);
  await writeFile(join(temp, 'fixture.js'), fixture);
  let isolated = popup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace('</body>', '<script src="fixture.js"></script></body>');
  await writeFile(join(temp, 'popup.html'), isolated);
  const footerCss = `\nhtml.capture-footer { overflow:hidden; height:76px; }\nhtml.capture-footer body { overflow:hidden; }\nhtml.capture-footer .container { transform:translateY(-524px); }\n`;
  await writeFile(join(temp, 'popup.css'), Buffer.concat([css, Buffer.from(footerCss)]));
  const output = {
    markdown: 'tab-copier-markdown-current.png',
    urls: 'tab-copier-urls-current.png',
    recovery: 'tab-copier-recovery-current.png',
    activate: 'tab-copier-activate-footer-current.png',
  };
  for (const [shot, filename] of Object.entries(output)) {
    const profile = join(temp, `profile-${shot}`);
    const url = pathToFileURL(join(temp, 'popup.html')).href + `?shot=${shot}`;
    const args = [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu',
      '--hide-scrollbars', '--force-device-scale-factor=1', '--virtual-time-budget=500',
      `--user-data-dir=${profile}`, `--window-size=720,${shot === 'activate' ? 76 : 600}`,
      `--screenshot=${join(images, filename)}`, url,
    ];
    const result = spawnSync(chrome, args, { encoding: 'utf8', timeout: 30_000 });
    if (result.status !== 0) throw new Error(`Screenshot ${shot} failed: ${result.stderr || result.error}`);
    console.log(`${shot}: ${filename}`);
  }
  const source = {
    version: manifest.version,
    versionName: manifest.version_name,
    builtPopupSha256: createHash('sha256').update(popup).digest('hex'),
    builtCssSha256: createHash('sha256').update(css).digest('hex'),
    note: 'Rendered from sandbox build HTML/CSS with illustrative tab data; no extension APIs or payment actions ran.',
  };
  await writeFile(join(images, 'tab-copier-screenshot-source.json'), JSON.stringify(source, null, 2) + '\n');
} finally {
  if (!temp.startsWith(join(tmpdir(), 'tab-copier-shots-'))) throw new Error('Unexpected capture directory');
  await rm(temp, { recursive: true, force: true });
}
