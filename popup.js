import { bindQuotaCountdown } from './extension/quota-clock.mjs';
import { effectiveSettings, outputModel, usableUrl, requiresPro, groupTabs, orderTabs, copyLimitExceeded, freeCopyLimit } from './extension/core.mjs';
import { label } from './extension/labels.mjs';
import { send, bindDialogs } from './extension/client.mjs';
import { watchLocalState } from './extension/watch-state.mjs';

document.addEventListener('DOMContentLoaded', async () => {
  const $=id=>document.getElementById(id),t=(k,...v)=>TabCopierI18n.t(k,v),track=(e,p={})=>TabCopierAnalytics.track(e,{...p,surface:'popup'});
  let state,settings,tabs=[],selected=new Set(),anchor,groupName='',request=0,copying=false;
  const previewOverrides={};
  const previewAccess={groups:true,lists:true,dedup:true};
  const collapsedGroups=new Set();
  const ui=key=>{
    const zh=chrome.i18n.getUILanguage().startsWith('zh');
    return ({preserve:zh?'保留标签组结构':'Preserve tab groups',ungrouped:zh?'未分组':'Ungrouped',unnamed:zh?'未命名标签组':'Unnamed group',window:zh?'窗口':'Window',urls:zh?'仅 URL 格式不包含组名。':'URL-only output does not include group names.'})[key];
  };
  let toastTimer;
  const clearToast=()=>{clearTimeout(toastTimer);$('toast').textContent='';$('toast').classList.add('hidden');};
  const toast=(text,error=false)=>{clearTimeout(toastTimer);$('toast').textContent=text;$('toast').style.color=error?'#a43a24':'#188038';$('toast').classList.remove('hidden');toastTimer=setTimeout(clearToast,5000);};
  const dialogs=bindDialogs(async()=>{await sync();render();});
  // Native radios provide keyboard navigation; existing selects retain the shared
  // settings/change handlers so every choice still passes the same Pro gates.
  const choiceGroups=new Map();
  for(const [id,labelId] of [['scopeSelect','scopeLabel'],['formatSelect','formatLabel'],['markdownStyleSelect','markdownStyleLabel']]){
    const select=$(id),group=document.createElement('div');
    group.className='choice-group';group.setAttribute('role','radiogroup');group.setAttribute('aria-labelledby',labelId);
    const order=id==='scopeSelect'?['tab','group','window','all']:id==='formatSelect'?['markdown','titleUrl','urls','html']:['plain','bullet','ordered','task'];
    for(const value of order){
      const item=document.createElement('label'),radio=document.createElement('input'),caption=document.createElement('span');
      item.className='choice';radio.type='radio';radio.name=id+'Choice';radio.value=value;
      radio.addEventListener('change',async()=>{select.value=value;try{await select.onchange?.();}catch{toast(label('serviceError'),true);}finally{syncChoices();}});
      item.append(radio,caption);group.append(item);
    }
    select.hidden=true;select.after(group);choiceGroups.set(id,group);
  }
  function syncChoices(){for(const [id,group] of choiceGroups){const select=$(id);for(const radio of group.querySelectorAll('input')){const option=[...select.options].find(o=>o.value===radio.value);radio.checked=select.value===radio.value;radio.disabled=copying||select.disabled||option.disabled;radio.parentElement.title=option.title||'';radio.nextElementSibling.textContent=option.textContent;}}}
  const more=$('moreMenu'),moreToggle=$('moreMenuToggle');
  const moreLabel=chrome.i18n.getUILanguage().startsWith('zh')?'更多':'More';
  moreToggle.title=moreLabel;moreToggle.setAttribute('aria-label',moreLabel);
  more.querySelector('nav').setAttribute('aria-label',moreLabel);
  more.addEventListener('toggle',()=>moreToggle.setAttribute('aria-expanded',String(more.open)));
  more.addEventListener('click',event=>{if(event.target.closest('a,button'))more.open=false;});
  document.addEventListener('click',event=>{if(!more.contains(event.target))more.open=false;});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&more.open){more.open=false;moreToggle.focus();event.preventDefault();}});
  const watcher=watchLocalState(chrome.storage,async()=>{const previous=settings.scope,pinned=settings.excludePinned;await sync();if(previous!==settings.scope||pinned!==settings.excludePinned)await loadTabs();else render();},()=>toast(label('serviceError'),true));
  function setLabels(){
    $('reviewLink').textContent=chrome.i18n.getUILanguage().startsWith('zh')?'评价此扩展':'Rate this extension';
    $('selectionHeading').textContent=chrome.i18n.getUILanguage().startsWith('zh')?'标签选择':'Tabs';
    $('formatLabel').textContent=t('format');$('scopeLabel').textContent=label('scope');$('markdownStyleLabel').textContent=t('markdownStyle');
    for(const value of ['window','tab','group','all'])$('scopeSelect').querySelector(`[value="${value}"]`).textContent=label(value);
    for(const [value,key] of Object.entries({markdown:'formatMarkdown',urls:'formatUrls',titleUrl:'formatTitleUrl',html:'formatHtml'}))$('formatSelect').querySelector(`[value="${value}"]`).textContent=t(key);
    for(const [value,key] of Object.entries({plain:'plain',bullet:'markdownStyleBullet',ordered:'markdownStyleOrdered',task:'markdownStyleTask'}))$('markdownStyleSelect').querySelector(`[value="${value}"]`).textContent=value==='plain'?label(key):t(key);
    $('dedupLabel').textContent=t('removeDuplicates');$('dedupHelp').textContent=label('duplicateHelp');$('includeGroupLabel').textContent=label('includeGroup');
    $('preserveGroupsLabel').textContent=ui('preserve');
    $('filterInput').placeholder=t('filterTabs');$('filterInput').setAttribute('aria-label',t('filterTabs'));$('previewHeading').textContent=t('preview');$('refreshPreviewBtn').textContent=t('refreshPreview');$('settingsLink').textContent=t('settings');
    $('upgradeBtn').textContent=label('upgrade');$('contactBtn').textContent=label('contact');
  }
  const updateQuotaCountdown=bindQuotaCountdown($('quotaResetLabel'),sync,chrome.i18n.getUILanguage().startsWith('zh'));
  async function sync(){
    state=await send('state');settings={...effectiveSettings(state.settings,state.access),...previewOverrides};
    dialogs.update(state);
    if(settings.scope==='group'&&anchor?.groupId===-1)settings.scope='window';
    $('scopeSelect').value=settings.scope;$('formatSelect').value=settings.format;$('markdownStyleSelect').value=settings.markdownStyle;
    $('dedupToggle').checked=settings.removeDuplicates;$('includeGroupName').checked=settings.includeGroupName;
    const zh=chrome.i18n.getUILanguage().startsWith('zh');
    $('quotaSummary').textContent=state.claims?(zh?'Pro 已激活':'Pro active'):state.access.unlimited?(zh?'原有权益':'Original access'):(zh?`免费 · 今日剩余 ${state.remaining} 次`:`Free · ${state.remaining} ${state.remaining===1?'copy':'copies'} left today`);
    $('quotaLabel').textContent=state.claims?label('pro'):state.access.unlimited?label('legacy'):label('free',state.remaining)+' · '+label('freeLimit',freeCopyLimit);updateQuotaCountdown(state);
    if(state.networkIssue)toast(label('serviceError'),true);
  }
  async function loadTabs(){
    const seq=++request;let result=[];groupName='';const scope=settings.scope;
    if(scope==='tab')result=[await chrome.tabs.get(anchor.id)];
    else if(scope==='group'&&anchor.groupId!==-1){result=await chrome.tabs.query({windowId:anchor.windowId,groupId:anchor.groupId});const group=await chrome.tabGroups.get(anchor.groupId);groupName=group.title||label('group');}
    else result=await chrome.tabs.query(scope==='all'?{}:{windowId:anchor.windowId});
    const filtered=orderTabs(result.filter(tab=>usableUrl(tab.url)&&!(settings.excludePinned&&tab.pinned)),anchor.windowId);
    const metadata=new Map();
    await Promise.all([...new Set(filtered.map(tab=>tab.groupId).filter(id=>id!==undefined&&id!==-1))].map(async id=>{metadata.set(id,await chrome.tabGroups.get(id));}));
    if(seq!==request)return;
    const windows=[...new Set(filtered.map(tab=>tab.windowId))];
    tabs=filtered.map(tab=>{const group=metadata.get(tab.groupId);return {...tab,groupTitle:group?(group.title||ui('unnamed')):ui('ungrouped'),groupColor:group?.color||'grey',windowTitle:ui('window')+' '+(windows.indexOf(tab.windowId)+1)+(tab.windowId===anchor.windowId?' · '+label('window'):'')};});
    selected=new Set(tabs.map(tab=>tab.id));render();
  }
  function visible(){const q=$('filterInput').value.trim().toLowerCase();return tabs.filter(tab=>`${tab.title} ${tab.url}`.toLowerCase().includes(q));}
  function model(){return outputModel(visible().filter(tab=>selected.has(tab.id)).map(tab=>({...tab,title:tab.title||t('untitled')})),settings,previewAccess,groupName);}
  function tabRow(tab){
    const row=document.createElement('label');row.className='tab-item';const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(tab.id);check.disabled=copying;check.onchange=()=>{check.checked?selected.add(tab.id):selected.delete(tab.id);track('Tab Selection Changed',{is_selected:check.checked,selected_count:selected.size});render();};const icon=document.createElement('img');icon.className='favicon';icon.src='icons/icon16.png';icon.alt='';const title=document.createElement('span');title.className='tab-title';title.textContent=tab.title||t('untitled');title.title=tab.title||'';row.append(check,icon,title);return row;
  }
  function renderSelection(list,rows){
    const grouped=['window','all'].includes(settings.scope)&&rows.some(tab=>tab.groupId!==undefined&&tab.groupId!==-1);
    if(!grouped&&settings.scope!=='all'){for(const tab of rows)list.append(tabRow(tab));return;}
    let lastWindow;
    for(const section of groupTabs(rows)){
      if(settings.scope==='all'&&lastWindow!==section.windowId){const heading=document.createElement('div');heading.className='window-heading';heading.textContent=section.windowTitle;list.append(heading);lastWindow=section.windowId;}
      const details=document.createElement('details');details.className='tab-group';details.open=!collapsedGroups.has(section.key);
      const summary=document.createElement('summary'),check=document.createElement('input'),name=document.createElement('span'),count=document.createElement('span'),dot=document.createElement('span');
      check.type='checkbox';check.disabled=copying;const checked=section.items.filter(tab=>selected.has(tab.id)).length;check.checked=checked===section.items.length;check.indeterminate=checked>0&&checked<section.items.length;
      check.setAttribute('aria-label',section.title);
      check.onclick=event=>event.stopPropagation();
      check.onchange=()=>{section.items.forEach(tab=>check.checked?selected.add(tab.id):selected.delete(tab.id));render();};
      dot.className='group-dot';dot.dataset.color=section.color;name.className='group-name';name.textContent=section.title;count.className='group-count';count.textContent=`${checked}/${section.items.length}`;
      summary.append(check,dot,name,count);details.append(summary);
      for(const tab of section.items)details.append(tabRow(tab));
      details.addEventListener('toggle',()=>{if(!details.isConnected)return;details.open?collapsedGroups.delete(section.key):collapsedGroups.add(section.key);});list.append(details);
    }
  }
  function render(){
    const v=visible(),list=$('tabList');list.replaceChildren();
    if(!v.length){const p=document.createElement('p');p.className='empty-state';p.textContent=t($('filterInput').value?'noMatchingTabs':'noTabs');list.append(p);}
    renderSelection(list,v);
    const count=v.filter(tab=>selected.has(tab.id)).length;$('countLabel').textContent=t('selectedCount',String(count));$('selectAllBtn').textContent=t(count===v.length?'deselectAll':'selectAll');
    $('markdownStyleRow').hidden=settings.format!=='markdown';$('groupTitleRow').hidden=settings.scope!=='group';$('groupHint').hidden=true;
    $('scopeSelect').querySelector('[value="group"]').disabled=false;
    $('scopeSelect').querySelector('[value="group"]').title=anchor.groupId===-1?label('noGroup'):'';
    $('scopeSelect').value=settings.scope;$('formatSelect').value=settings.format;$('markdownStyleSelect').value=settings.markdownStyle;
    $('dedupToggle').checked=settings.removeDuplicates;$('includeGroupName').checked=settings.includeGroupName;
    $('preserveGroupsRow').hidden=!['window','all'].includes(settings.scope);
    $('preserveGroups').checked=!!settings.preserveGroups&&settings.format!=='urls';
    $('preserveGroups').disabled=copying||settings.format==='urls';$('preserveGroupsRow').title=settings.format==='urls'?ui('urls'):'';
    $('includeGroupName').disabled=copying||settings.format==='urls';$('groupTitleRow').title=settings.format==='urls'?ui('urls'):'';
    const locked=requiresPro(settings,state.access),zh=chrome.i18n.getUILanguage().startsWith('zh');
    $('previewHeading').textContent=locked?(zh?'Pro 效果预览':'Pro preview'):t('preview');
    const m=model(),preview=$('previewText');preview.replaceChildren();preview.classList.toggle('raw',settings.format!=='markdown');
    if(!m.items.length)preview.textContent=t('previewEmpty');
    else if(settings.format!=='markdown')preview.textContent=m.text;
    else {
      const sections=m.sections.length?m.sections:[{title:m.group,items:m.items}];
      let lastWindow;
      for(const section of sections){
        if(m.sections.length&&settings.scope==='all'&&lastWindow!==section.windowId){const h=document.createElement('h2');h.className='preview-window-title';h.textContent=section.windowTitle;preview.append(h);lastWindow=section.windowId;}
        if(section.title){const h=document.createElement('h3');h.className='preview-group-title';h.textContent=section.title;preview.append(h);}
        const style=m.settings.markdownStyle,container=document.createElement(style==='ordered'?'ol':style==='plain'?'div':'ul');if(style==='task')container.className='task-list';
        for(const item of section.items){const row=document.createElement(style==='plain'?'p':'li');if(style==='task'){row.className='task-item';const check=document.createElement('input');check.type='checkbox';check.disabled=true;check.className='task-box';row.append(check);}const link=document.createElement('span');link.className='markdown-link';link.textContent=item.title||t('untitled');link.title=item.url;row.append(link);container.append(row);}preview.append(container);
      }
    }
    $('dedupSummary').textContent=settings.removeDuplicates?label('removed',m.removed,m.items.length):'';$('copyBtn').disabled=copying||!m.items.length;$('copyBtnText').textContent=locked||(!state.access.unlimited&&state.remaining===0)?label('upgrade'):t('copySelected');
    for(const id of ['scopeSelect','formatSelect','markdownStyleSelect','filterInput','dedupToggle','selectAllBtn'])$(id).disabled=copying;
    syncChoices();
  }
  function showTabLimit(){
    dialogs.upgrade();$('proContext').textContent=label('tabLimit',freeCopyLimit,model().items.length);
    track('Copy Limit Reached',{selected_count:model().items.length,limit:freeCopyLimit});
  }
  function showCopyUpgrade(){
    dialogs.upgrade();
    const features=[];
    if(!state.access.groups&&(settings.scope==='group'||(settings.preserveGroups&&['window','all'].includes(settings.scope)&&settings.format!=='urls')))features.push('Tab groups');
    if(settings.format==='markdown'&&settings.markdownStyle!=='plain'&&!state.access.lists)features.push('Markdown formatting');
    if(settings.removeDuplicates&&!state.access.dedup)features.push('Duplicate URL removal');
    if(features.length)$('proContext').textContent='This preview uses: '+features.join(' · ');
  }
  $('proClose').addEventListener('click',async()=>{
    if(!requiresPro(settings,state.access))return;
    const previous=settings.scope;
    for(const key of Object.keys(previewOverrides))delete previewOverrides[key];
    settings=effectiveSettings(settings,state.access);
    try{if(previous!==settings.scope)await loadTabs();else render();}catch{toast(label('serviceError'),true);}
  });
  async function save(values){
    const persist={};
    for(const [key,value] of Object.entries(values)){
      const paidChoice=(key==='scope'&&value==='group'&&!state.access.groups)||(key==='markdownStyle'&&value!=='plain'&&!state.access.lists)||(key==='removeDuplicates'&&value&&!state.access.dedup)||(key==='includeGroupName'&&settings.scope==='group'&&!state.access.groups)||(key==='preserveGroups'&&value&&!state.access.groups);
      if(paidChoice)previewOverrides[key]=value;else {delete previewOverrides[key];persist[key]=value;}
    }
    settings={...settings,...values};render();
    if(Object.keys(persist).length)await chrome.storage.local.set(persist);
  }
  try{const tabId=new URLSearchParams(location.search).get('tabId');[anchor]=tabId&&/^\d+$/.test(tabId)?[await chrome.tabs.get(Number(tabId))]:await chrome.tabs.query({active:true,currentWindow:true});if(!anchor)throw new Error('NO_ACTIVE_TAB');setLabels();try{const userSettings=await chrome.action.getUserSettings();if(!userSettings.isOnToolbar){$('pinHint').hidden=false;$('pinHint').textContent=chrome.i18n.getUILanguage().startsWith('zh')?'点击 Chrome 拼图图标，找到 Tab Copier 并点击固定。':'Open Chrome’s extensions menu and pin Tab Copier for easy access.';}}catch{}await sync();await loadTabs();const {contextCopyError}=await chrome.storage.session.get('contextCopyError');if(contextCopyError?.tabId===anchor.id){await chrome.storage.session.remove('contextCopyError');if(Date.now()-contextCopyError.at<30_000){if(contextCopyError.scope&&settings.scope!==contextCopyError.scope){settings.scope=contextCopyError.scope;await loadTabs();}if(contextCopyError.code==='QUOTA_EXHAUSTED'){dialogs.upgrade();$('proContext').textContent=label('quota');}else if(contextCopyError.code==='COPY_TAB_LIMIT')toast(label('tabLimit',freeCopyLimit,contextCopyError.count),true);else toast(contextCopyError.code==='COPY_UNRECORDED'?label('copyUnrecorded'):contextCopyError.code==='EMPTY_SELECTION'?(chrome.i18n.getUILanguage().startsWith('zh')?'没有可复制的标签页。':'No tabs available to copy.'):t('copyFailed'),true);}}track('Popup Opened',{scope:settings.scope,format:settings.format});}
  catch{toast(label('serviceError'),true);$('copyBtn').disabled=true;return;}
  $('scopeSelect').onchange=async()=>{const scope=$('scopeSelect').value;if(scope==='group'&&anchor.groupId===-1){$('scopeSelect').value=settings.scope;toast(label('noGroup'),true);return;}clearToast();try{await save({scope});await loadTabs();track('Window Scope Changed',{scope});}catch{toast(label('serviceError'),true);}};
  $('formatSelect').onchange=async()=>{await save({format:$('formatSelect').value});track('Format Changed',{format:settings.format});};
  $('markdownStyleSelect').onchange=async()=>{const value=$('markdownStyleSelect').value;await save({markdownStyle:value});track('Markdown Style Changed',{markdown_style:value});};
  $('dedupToggle').onchange=async()=>{const enabled=$('dedupToggle').checked;await save({removeDuplicates:enabled});track('Deduplication Changed',{enabled});};
  $('includeGroupName').onchange=async()=>{const enabled=$('includeGroupName').checked;await save({includeGroupName:enabled});track('Group Title Changed',{enabled});};
  $('preserveGroups').onchange=async()=>{const enabled=$('preserveGroups').checked;await save({preserveGroups:enabled});track('Group Structure Changed',{enabled});};
  $('filterInput').oninput=render;$('refreshPreviewBtn').onclick=()=>{render();track('Preview Refresh Clicked');};
  $('selectAllBtn').onclick=()=>{const v=visible(),all=v.every(tab=>selected.has(tab.id));v.forEach(tab=>all?selected.delete(tab.id):selected.add(tab.id));render();track('Tab Selection Bulk Changed',{action:all?'deselect_all':'select_all'});};
  $('upgradeBtn').onclick=dialogs.upgrade;$('contactBtn').onclick=dialogs.contact;
  $('coffeeLink').onclick=()=>track('Coffee Link Clicked',{destination:'ko-fi'});
  $('copyBtn').onclick=async()=>{
    if(requiresPro(settings,state.access)){showCopyUpgrade();return;}
    if(copyLimitExceeded(model().items.length,state.access)){showTabLimit();return;}
    copying=true;render();let prepared,written=false;
    try{prepared=await send('prepareCopy',{tabs:visible().filter(tab=>selected.has(tab.id)).map(tab=>({id:tab.id,title:tab.title||t('untitled'),url:tab.url,windowId:tab.windowId,windowTitle:tab.windowTitle,groupId:tab.groupId,groupTitle:tab.groupTitle})),scope:settings.scope,outputSettings:settings,groupName});if(prepared.text!==model().text)throw new Error('PREVIEW_CHANGED');await navigator.clipboard.writeText(prepared.text);written=true;if(prepared.limited)await send('commitCopy',{operation:prepared.operation});toast(t('copiedCount',String(prepared.count)));track('Tabs Copied',{success:true,scope:settings.scope,format:settings.format,selected_count:prepared.count});}
    catch(e){if(prepared?.limited&&!written)await send('releaseCopy',{operation:prepared.operation}).catch(()=>{});if(e.message==='COPY_TAB_LIMIT')showTabLimit();else if(['QUOTA_EXHAUSTED','PRO_REQUIRED'].includes(e.message)){dialogs.upgrade();if(e.message==='QUOTA_EXHAUSTED')$('proContext').textContent='You’ve used all your free copies for today.';}else toast(written?label('copyUnrecorded'):t('copyFailed'),true);track('Tabs Copied',{success:written});}
    finally{copying=false;try{await sync();}catch{toast(label('serviceError'),true);}render();}
  };
  await watcher.ready();
});
