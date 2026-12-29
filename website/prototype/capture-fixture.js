// Screenshot data only. The real extension scripts are excluded from this capture page.
// Markup and CSS are copied from the latest sandbox build by capture-built-ui.mjs.
const $ = id => document.getElementById(id);
const variant = new URLSearchParams(location.search).get('variant') || 'markdown';
const tabs = [
  ['Research brief', 'https://example.com/research-brief'],
  ['Design references', 'https://example.com/design-references'],
  ['Writing guide', 'https://example.com/writing-guide'],
  ['Release checklist', 'https://example.com/release-checklist']
];
const scopeChoices = [['tab','Current tab'],['group','Current tab group'],['window','Current window'],['all','All windows']];
const formatChoices = [['markdown','Markdown'],['titleUrl','Title + URL'],['urls','URLs only'],['html','HTML links']];
const styleChoices = [['plain','Plain links'],['bullet','Bullet list'],['ordered','Numbered list'],['task','Task list']];
function choices(id, items, selected) {
  const select = $(id);
  select.hidden = true;
  const group = document.createElement('div');
  group.className = 'choice-group';
  for (const [value, title] of items) {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = id;
    input.value = value;
    input.checked = value === selected;
    const span = document.createElement('span');
    span.textContent = title;
    label.append(input, span);
    group.append(label);
  }
  select.after(group);
}
$('upgradeBtn').textContent = 'Upgrade to Pro';
$('quotaLabel').textContent = '3 free copies left today · Up to 20 tabs per copy';
$('scopeLabel').textContent = 'Copy scope';
$('formatLabel').textContent = 'Output format';
$('markdownStyleLabel').textContent = 'Markdown style';
$('dedupLabel').textContent = 'Remove duplicate URLs';
$('dedupToggle').disabled = true;
$('dedupHelp').textContent = 'Available with Pro';
$('groupTitleRow').style.display = 'none';
$('preserveGroupsRow').style.display = 'none';
$('selectionHeading').textContent = 'Tabs';
$('countLabel').textContent = 'Selected 3';
$('selectAllBtn').textContent = 'Deselect all';
$('filterInput').placeholder = 'Filter tabs by title or URL';
$('previewHeading').textContent = 'Preview';
$('refreshPreviewBtn').textContent = 'Refresh';
$('copyBtn').disabled = false;
$('copyBtnText').textContent = 'Copy selected';
choices('scopeSelect', scopeChoices, 'window');
choices('formatSelect', formatChoices, variant === 'urls' ? 'urls' : 'markdown');
if (variant === 'markdown') {
  $('markdownStyleRow').hidden = false;
  choices('markdownStyleSelect', styleChoices, 'plain');
} else {
  $('markdownStyleRow').hidden = true;
}
const list = $('tabList');
for (const [index, [title, url]] of tabs.entries()) {
  const row = document.createElement('label');
  row.className = 'tab-item';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = index < 3;
  const favicon = document.createElement('span');
  favicon.className = 'favicon';
  favicon.textContent = '◉';
  favicon.style.color = ['#4278e5','#8057d9','#20a884','#d48a3d'][index];
  const name = document.createElement('span');
  name.className = 'tab-title';
  name.textContent = title;
  name.title = url;
  row.append(box, favicon, name);
  list.append(row);
}
const preview = $('previewText');
if (variant === 'urls') {
  preview.classList.add('raw');
  preview.textContent = tabs.slice(0,3).map(row => row[1]).join('\n');
} else {
  const links = document.createElement('div');
  for (const [title,url] of tabs.slice(0,3)) {
    const row = document.createElement('p');
    const link = document.createElement('span');
    link.className = 'markdown-link';
    link.textContent = title;
    link.title = url;
    row.append(link);
    links.append(row);
  }
  preview.append(links);
}
if (variant === 'recovery') {
  $('recoveryTitle').textContent = 'Restore with your purchase email';
  $('recoveryIntro').textContent = "Enter the email you used at checkout. We'll check for an eligible purchase and email a confirmation link if one is found. Open it, then reopen Tab Copier to finish restoring Pro.";
  $('recoveryEmailOptions').hidden = false;
  $('recoveryPrimary').hidden = true;
  $('recoveryHelpText').textContent = "Can't use this email?";
  $('recoveryContact').textContent = 'Contact support';
  $('recoveryDialog').showModal();
}
