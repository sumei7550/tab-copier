import { createQuotaClock } from './extension/quota-clock.mjs';
import { config } from './extension/config.mjs';
import { defaults, rights, quotaState, reserveCopy, commitCopy, outputModel, requiresPro, effectiveSettings, copyLimitExceeded, orderTabs, usableUrl } from './extension/core.mjs';
import { verifyEntitlement } from './extension/verify.mjs';
import { createPurchaseFlow } from './extension/purchase.mjs';
let queue = Promise.resolve();
let checkFlight,refreshFlight,restoreFlight,recoveryFlight,websiteActivationFlight,websiteActivationRequestFlight;
let initFlight;
let offscreenFlight;
const quotaClock = createQuotaClock();
let quotaBackupRetryAt = 0;
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };
// Called on the same queue as copy reservations and commits.
async function syncQuotaBackup(quota) {
  if (performance.now() < quotaBackupRetryAt) return quota;
  const { copyQuotaBackup } = await chrome.storage.local.get('copyQuotaBackup');
  if (quotaClock.current(quota.day) && copyQuotaBackup?.day === quota.day && copyQuotaBackup.used === quota.used) return quota;
  let result;
  try {
    const response = await fetch(config.apiBase + '/api/copy-quota', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: quota.day, used: quota.used }),
      signal: AbortSignal.timeout(1500),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('QUOTA_BACKUP_UNAVAILABLE');
    result = await response.json();
    if (!Number.isInteger(result.used) || result.used < 0 || (result.day === quota.day && result.used < quota.used) || result.used > 3) {
      throw new Error('INVALID_QUOTA_BACKUP');
    }
    quotaClock.accept(result);
  } catch {
    quotaBackupRetryAt = performance.now() + 30_000;
    return quota;
  }
  const merged = { ...quotaState(quota.day === result.day ? quota : undefined, result.day, Date.now()), used: result.used };
  await chrome.storage.local.set({
    copyQuotaBackup: { day: result.day, used: merged.used },
    ...((merged.used !== quota.used || merged.day !== quota.day) ? { copyQuota: merged } : {}),
  });
  return merged;
}
async function api(path, data, credential) {
  let response;
  try {
    response = await fetch(config.apiBase + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(credential ? { Authorization: 'Bearer ' + credential } : {}) }, body: JSON.stringify(data), signal: AbortSignal.timeout(path.endsWith('/checkout')?45_000:20_000) });
  } catch {
    throw new Error('NETWORK_UNAVAILABLE');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'SERVICE_UNAVAILABLE'); return result;
}
async function initializeStorage() {
  const s = await chrome.storage.local.get(null), update = {};
  if (!s.installationId) update.installationId = crypto.randomUUID();
  if (!s.schema13) {
    for (const [k, v] of Object.entries(defaults)) if (s[k] === undefined) update[k] = k === 'scope' && s.allWindows ? 'all' : s.legacyOriginal && k === 'markdownStyle' ? 'bullet' : s.legacyOriginal && k === 'removeDuplicates' ? true : v;
    update.schema13 = true;
  }
  if (Object.keys(update).length) await chrome.storage.local.set(update);
}
function initialize(){if(!initFlight)initFlight=initializeStorage().finally(()=>{initFlight=undefined;});return initFlight;}
async function verify(envelope) {
  if (!config.publicKey) throw new Error('PAYMENT_NOT_CONFIGURED');
  const claims = await verifyEntitlement(envelope, config.publicKey, Date.now(), config.environment).catch(() => { throw new Error('LICENSE_VERIFICATION_FAILED'); });
  if (claims.keyId !== config.keyId || claims.environment !== config.environment) throw new Error('UNTRUSTED_LICENSE');
  return claims;
}
async function state(refresh = false) {
  await initialize(); let s = await chrome.storage.local.get(null), networkIssue = false, refreshError;
  if (refresh && s.refreshToken) {
    try {
      const r = await api('/api/licenses/refresh', { installationId: s.installationId }, s.refreshToken);
      await verify(r.entitlement); await chrome.storage.local.set({ entitlement: r.entitlement, lastLicenseCheck: Date.now() }); s = await chrome.storage.local.get(null);
    } catch (e) {
      if (['REVOKED', 'EXPIRED', 'UNAUTHORIZED'].includes(e.message)) {
        await chrome.storage.local.remove('entitlement'); s.entitlement = null;
      } else { networkIssue = true; refreshError = e.message; }
    }
  }
  let claims = null;
  try { if (s.entitlement) claims = await verify(s.entitlement); } catch { /* No trusted active cached entitlement. */ }
  const access = rights(!!claims, !!s.legacyOriginal);
  const quota = quotaState(s.copyQuota, s.copyQuota?.day || 'pending', Date.now());
  return { access, claims, networkIssue, ...(refreshError ? { refreshError } : {}), remaining: Math.max(0, 3 - quota.used - quota.leases.length), settings: { ...defaults, ...Object.fromEntries(Object.keys(defaults).map(k => [k, s[k] ?? defaults[k]])) }, supportId: 'TC-' + s.installationId, paymentConfigured: !!config.publicKey };
}
async function performPurchaseCheck() {
  const s = await chrome.storage.local.get(null);
  if (!s.purchaseId || !s.pollToken) return { status: 'not_created' };
  let order = await api(`/api/purchases/${s.purchaseId}/status`, {}, s.pollToken);
  if(order.status==='review'){
    try{order=await api(`/api/purchases/${s.purchaseId}/checkout`,{},s.pollToken);}
    catch(error){if(error.message==='PAYMENT_UNDER_REVIEW')return {status:'review'};throw error;}
  }
  if (order.status !== 'paid') return order;
  const r = await api(`/api/purchases/${s.purchaseId}/activate`, { installationId: s.installationId }, s.pollToken);
  await verify(r.entitlement);
  const latest=await chrome.storage.local.get('refreshToken');
  if(latest.refreshToken&&latest.refreshToken!==s.refreshToken)return {status:'active'};
  await chrome.storage.local.set({ refreshToken: r.refreshToken, entitlement: r.entitlement, lastLicenseCheck: Date.now() });
  await chrome.alarms.clear('purchase-check'); return { status: 'active' };
}
function checkPurchase(){if(!checkFlight)checkFlight=performPurchaseCheck().finally(()=>{checkFlight=undefined;});return checkFlight;}
const buy=createPurchaseFlow({
  configured:()=>!!config.publicKey,
  get:async()=>{const s=await chrome.storage.local.get(null);return {...s,active:!!(await state()).claims};},
  set:values=>chrome.storage.local.set(values),api,
  open:url=>chrome.tabs.create({url}),activate:checkPurchase,
  schedule:async()=>{await chrome.storage.local.set({purchaseStartedAt:Date.now()});await chrome.alarms.create('purchase-check',{delayInMinutes:0.5,periodInMinutes:0.5});},
});
function refreshInBackground(){if(!refreshFlight)refreshFlight=state(true).catch(()=>{}).finally(()=>{refreshFlight=undefined;});}
async function redeemPendingRecovery(purpose='recovery'){
  const s=await chrome.storage.local.get(null);
  const website=purpose==='activation';
  const id=website?s.websiteActivationId:s.recoveryId;
  const secret=website?s.websiteActivationSecret:s.recoverySecret;
  const expiresAt=website?s.websiteActivationExpiresAt:s.recoveryExpiresAt;
  if(!id||!secret||Date.parse(expiresAt)<=Date.now())return 'invalid';
  try{
    const r=await api(`/api/recovery/${id}/redeem`,{installationId:s.installationId},secret);
    await verify(r.entitlement);
    await chrome.storage.local.set({refreshToken:r.refreshToken,entitlement:r.entitlement,lastLicenseCheck:Date.now()});
    await chrome.storage.local.remove(['purchaseId','pollToken','recoveryId','recoverySecret','recoveryExpiresAt','websiteActivationId','websiteActivationSecret','websiteActivationExpiresAt']);
    return 'active';
  }catch(e){
    if(e.message==='RECOVERY_PENDING')return 'pending';
    if(['EXPIRED','REVOKED','UNAUTHORIZED'].includes(e.message))return 'invalid';
    throw e;
  }
}
function attemptRecovery(purpose='recovery'){
  if(purpose==='activation'){
    if(!websiteActivationFlight)websiteActivationFlight=Promise.resolve(recoveryFlight).catch(()=>{}).then(result=>result==='active'?result:redeemPendingRecovery('activation')).finally(()=>{websiteActivationFlight=undefined;});
    return websiteActivationFlight;
  }
  if(!recoveryFlight)recoveryFlight=Promise.resolve(websiteActivationFlight).catch(()=>{}).then(result=>result==='active'?result:redeemPendingRecovery()).finally(()=>{recoveryFlight=undefined;});return recoveryFlight;
}
async function resumePurchasePolling(s){
  if(!s.purchaseStartedAt||Date.now()-s.purchaseStartedAt>600_000){
    await chrome.storage.local.set({purchaseStartedAt:Date.now()});
    await chrome.alarms.create('purchase-check',{delayInMinutes:0.5,periodInMinutes:0.5});
  }
  await checkPurchase();
}
async function restorePurchase() {
    if(!config.publicKey)throw new Error('PAYMENT_NOT_CONFIGURED');
    const s = await chrome.storage.local.get(null);
    if (s.refreshToken) { const current = await state(true); if (current.claims) return { status: 'active' }; if (current.networkIssue) throw new Error(current.refreshError || 'SERVICE_UNAVAILABLE'); }
    if (s.recoveryId && s.recoverySecret && Date.parse(s.recoveryExpiresAt) > Date.now()) {
      const recovery=await attemptRecovery();
      if(recovery==='active')return {status:'active'};
      if(recovery==='pending')return {status:'contact'};
    }
    if(s.purchaseId&&s.pollToken&&!s.refreshToken){const purchase=await checkPurchase();if(purchase.status==='active')return purchase;}
    const r = await api('/api/recovery/requests', { installationId: s.installationId });
    await chrome.storage.local.set({ recoveryId: r.recoveryId, recoverySecret: r.recoverySecret, recoveryExpiresAt: r.expiresAt });
    return { status: 'contact' };
  }

async function activateWebsitePurchase(){
    if(!config.publicKey)throw new Error('PAYMENT_NOT_CONFIGURED');
    const s=await chrome.storage.local.get(null);
    if((await state()).claims)return {status:'active'};
    if(s.websiteActivationId&&s.websiteActivationSecret&&Date.parse(s.websiteActivationExpiresAt)>Date.now()){
      const result=await attemptRecovery('activation');
      if(result==='active')return {status:'active'};
      if(result==='pending')return {status:'contact'};
    }
    const r=await api('/api/recovery/requests',{installationId:s.installationId});
    await chrome.storage.local.set({websiteActivationId:r.recoveryId,websiteActivationSecret:r.recoverySecret,websiteActivationExpiresAt:r.expiresAt});
    return {status:'contact'};
}

async function handle(message) {
  await initialize();
  if (message.type === 'state') {
    const s = await chrome.storage.local.get(['purchaseId', 'refreshToken', 'recoveryId', 'recoverySecret', 'recoveryExpiresAt','websiteActivationId','websiteActivationSecret','websiteActivationExpiresAt', 'entitlement', 'lastLicenseCheck','purchaseStartedAt']);
    const cached=await state();
    const hasWebsiteActivation=s.websiteActivationId&&s.websiteActivationSecret&&Date.parse(s.websiteActivationExpiresAt)>Date.now();
    const hasRecovery=s.recoveryId&&s.recoverySecret&&Date.parse(s.recoveryExpiresAt)>Date.now();
    if(hasWebsiteActivation)void attemptRecovery('activation').catch(()=>{});
    if(hasRecovery)void attemptRecovery().catch(()=>{});
    if(!hasWebsiteActivation&&!hasRecovery&&s.purchaseId&&!s.refreshToken&&!cached.claims)void resumePurchasePolling(s).catch(()=>{});
    if(!s.recoveryId&&(!s.lastLicenseCheck||Date.now()-s.lastLicenseCheck>12*3_600_000))refreshInBackground();
    if (cached.access.unlimited) return cached;
    return serial(async () => {
      const { copyQuota } = await chrome.storage.local.get('copyQuota');
      const now = Date.now();
      const quota = await syncQuotaBackup(quotaState(copyQuota, copyQuota?.day || 'pending', now));
      return { ...cached, remaining: Math.max(0, 3 - quota.used - quota.leases.length), quotaResetInMs: quotaClock.current(quota.day) ? quotaClock.remainingMs() : null };
    });
  }
  if (message.type === 'buy') {
    return buy();
  }
  if (message.type === 'checkPurchase') return checkPurchase();
  if (message.type === 'restore') {if(!restoreFlight)restoreFlight=restorePurchase().finally(()=>{restoreFlight=undefined;});return restoreFlight;}
  if (message.type === 'activateWebsite') {if(!websiteActivationRequestFlight)websiteActivationRequestFlight=activateWebsitePurchase().finally(()=>{websiteActivationRequestFlight=undefined;});return websiteActivationRequestFlight;}
  if (message.type === 'emailRecovery') {
    const s=await chrome.storage.local.get(['recoveryId','recoverySecret','recoveryExpiresAt','websiteActivationId','websiteActivationSecret','websiteActivationExpiresAt']);
    const website=message.purpose==='activation';
    const id=website?s.websiteActivationId:s.recoveryId,secret=website?s.websiteActivationSecret:s.recoverySecret,expiresAt=website?s.websiteActivationExpiresAt:s.recoveryExpiresAt;
    if(!id||!secret||Date.parse(expiresAt)<=Date.now())throw new Error('RECOVERY_REQUEST_NOT_FOUND');
    return api('/api/recovery/email',{recoveryId:id,email:message.email,purpose:website?'activation':'recovery'},secret);
  }
  if (message.type === 'prepareCopy') {
    const current = await state();
    const requested = message.outputSettings || {};
    const settings = { ...effectiveSettings(current.settings,current.access), ...Object.fromEntries(Object.keys(defaults).filter(k=>Object.hasOwn(requested,k)).map(k=>[k,requested[k]])), scope: message.scope || requested.scope || current.settings.scope };
    if (requiresPro(settings, current.access)) throw new Error('PRO_REQUIRED');
    const model = outputModel(message.tabs || [], settings, current.access, message.groupName || '');
    if (!model.items.length) throw new Error('EMPTY_SELECTION');
    if (copyLimitExceeded(model.items.length, current.access)) throw new Error('COPY_TAB_LIMIT');
    const operation = crypto.randomUUID();
    if (!current.access.unlimited) {
      const { copyQuota } = await chrome.storage.local.get('copyQuota');
      const now = Date.now();
      const quota = await syncQuotaBackup(quotaState(copyQuota, copyQuota?.day || 'pending', now));
      await chrome.storage.local.set({ copyQuota: reserveCopy(quota, quota.day, Date.now(), operation) });
    }
    return { text: model.text, count: model.items.length, operation, limited: !current.access.unlimited };
  }
  if (message.type === 'commitCopy' || message.type === 'releaseCopy') {
    const s = await chrome.storage.local.get('copyQuota');
    if (s.copyQuota) {
      const quota = message.type === 'commitCopy' ? commitCopy(s.copyQuota, message.operation) : { ...s.copyQuota, leases: s.copyQuota.leases.filter(l => l.id !== message.operation) };
      await chrome.storage.local.set({ copyQuota: quota });
      if (message.type === 'commitCopy' && quota.used !== s.copyQuota.used) await syncQuotaBackup(quota);
    }
    return { ok: true };
  }
  throw new Error('UNKNOWN_ACTION');
}
const contextTitle=(zh,en)=>chrome.i18n.getUILanguage().startsWith('zh')?zh:en;
async function openContextPopup(tab,error) {
  if(error)await chrome.storage.session.set({contextCopyError:{...error,tabId:tab.id,at:Date.now()}});
  else await chrome.storage.session.remove('contextCopyError').catch(()=>{});
  const fallback=()=>chrome.windows.create({url:chrome.runtime.getURL('popup.html?tabId='+tab.id),type:'popup',width:760,height:640});
  await (chrome.action.openPopup?chrome.action.openPopup({windowId:tab.windowId}).catch(fallback):fallback());
}
async function ensureOffscreen() {
  if(!offscreenFlight)offscreenFlight=(async()=>{
    const existing=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[chrome.runtime.getURL('offscreen.html')]});
    if(!existing.length)await chrome.offscreen.createDocument({url:'offscreen.html',reasons:['CLIPBOARD'],justification:'Copy selected tab links from the browser context menu'});
  })().finally(()=>{offscreenFlight=undefined;});
  return offscreenFlight;
}
async function copyFromContext(scope,tab) {
  let prepared,written=false,count=0;
  try {
    const current=await state();
    const settings={...effectiveSettings(current.settings,current.access),scope};
    const found=scope==='tab'?[await chrome.tabs.get(tab.id)]:await chrome.tabs.query({windowId:tab.windowId});
    const filtered=orderTabs(found.filter(item=>usableUrl(item.url)&&(scope==='tab'||!settings.excludePinned||!item.pinned)),tab.windowId);
    count=filtered.length;
    const groupIds=[...new Set(filtered.map(item=>item.groupId).filter(id=>id!==undefined&&id!==-1))];
    const groups=new Map(await Promise.all(groupIds.map(async id=>[id,await chrome.tabGroups.get(id)])));
    const tabs=filtered.map(item=>({id:item.id,title:item.title||'Untitled',url:item.url,windowId:item.windowId,windowTitle:contextTitle('窗口 1','Window 1'),groupId:item.groupId,groupTitle:groups.get(item.groupId)?.title||contextTitle('未命名标签组','Unnamed group')}));
    prepared=await serial(()=>handle({type:'prepareCopy',tabs,scope,outputSettings:settings}));
    await ensureOffscreen();
    const result=await chrome.runtime.sendMessage({type:'writeContextClipboard',text:prepared.text});
    if(!result?.ok)throw new Error('CLIPBOARD_WRITE_FAILED');
    written=true;
    if(prepared.limited)await serial(()=>handle({type:'commitCopy',operation:prepared.operation}));
    await chrome.storage.session.remove('contextCopyError').catch(()=>{});
    if(chrome.action.setBadgeText)try{
      await chrome.action.setBadgeBackgroundColor({color:'#188038',tabId:tab.id});
      await chrome.action.setBadgeText({text:'✓',tabId:tab.id});
      setTimeout(()=>{void chrome.action.setBadgeText({text:'',tabId:tab.id}).catch(()=>{});},3000);
    }catch{/* Clipboard and quota commit already succeeded. */}
  } catch(error) {
    if(prepared?.limited&&!written)await serial(()=>handle({type:'releaseCopy',operation:prepared.operation})).catch(()=>{});
    await openContextPopup(tab,{code:written?'COPY_UNRECORDED':error.message,count,scope}).catch(()=>{});
  }
}
chrome.runtime.onInstalled.addListener(details => { void (async()=>{
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({id:'tab-copier-menu',title:'Tab Copier',contexts:['page']});
  chrome.contextMenus.create({id:'copy-current-tab',parentId:'tab-copier-menu',title:contextTitle('复制当前标签页','Copy current tab'),contexts:['page']});
  chrome.contextMenus.create({id:'copy-current-window',parentId:'tab-copier-menu',title:contextTitle('复制当前窗口的标签页','Copy current window tabs'),contexts:['page']});
  chrome.contextMenus.create({id:'open-tab-copier',parentId:'tab-copier-menu',title:contextTitle('打开 Tab Copier…','Open Tab Copier…'),contexts:['page']});
})().catch(()=>{}); void serial(async () => {
  if (details.reason === 'update' && /^1\.[012]\./.test(details.previousVersion || '') && config.preserveOriginalOnUpgrade) await chrome.storage.local.set({ legacyOriginal: true });
  await initialize();
}); });
chrome.contextMenus.onClicked.addListener((info,tab)=>{
  if(!tab?.id)return;
  if(info.menuItemId==='open-tab-copier')void openContextPopup(tab).catch(()=>{});
  else if(info.menuItemId==='copy-current-tab')void copyFromContext('tab',tab);
  else if(info.menuItemId==='copy-current-window')void copyFromContext('window',tab);
});
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return false;
  const localCritical=['prepareCopy','commitCopy','releaseCopy'];
  (localCritical.includes(message.type)?serial(()=>handle(message)):queue.then(()=>handle(message))).then(result => sendResponse({ ok: true, result }), e => sendResponse({ ok: false, error: e.message })); return true;
});
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name !== 'purchase-check') return; void (async () => {
  const s = await chrome.storage.local.get('purchaseStartedAt');
  if (!s.purchaseStartedAt || Date.now() - s.purchaseStartedAt > 600_000) return chrome.alarms.clear('purchase-check');
  try { await checkPurchase(); } catch { /* Limited retry window; popup provides manual retry. */ }
})(); });
