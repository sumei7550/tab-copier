import { before, test } from 'node:test';
import assert from 'node:assert/strict';
let data:Record<string,any>={},sessionData:Record<string,any>={},listener:any,installed:any,contextClick:any,contextMenus:any[]=[],openedPopup:any,fallbackWindow:any,popupError=false,clipboardText='',clipboardOk=true,offscreenCreated=false,queryTabs:any[]|undefined;
before(async()=>{
  (globalThis as any).chrome={
    storage:{local:{async get(){return structuredClone(data);},async set(v:any){Object.assign(data,structuredClone(v));},async remove(keys:any){for(const k of Array.isArray(keys)?keys:[keys])delete data[k];}},session:{async get(){return structuredClone(sessionData);},async set(v:any){Object.assign(sessionData,structuredClone(v));},async remove(key:string){delete sessionData[key];}}},
    runtime:{id:'test-extension',getURL:(s:string)=>'chrome-extension://test-extension/'+s,async getContexts(){return offscreenCreated?[{}]:[];},async sendMessage(message:any){clipboardText=message.text;return {ok:clipboardOk};},onMessage:{addListener(fn:any){listener=fn;}},onInstalled:{addListener(fn:any){installed=fn;}}},
    alarms:{async clear(){},async create(){},onAlarm:{addListener(){}}},tabs:{async create(){throw new Error('unexpected external navigation');},async get(id:number){return {id,windowId:3,index:0,title:'Clicked',url:'https://example.com/clicked',pinned:true};},async query(){return queryTabs||[{id:7,windowId:3,index:0,title:'Clicked',url:'https://example.com/clicked',pinned:true},{id:8,windowId:3,index:1,title:'Other',url:'https://example.com/other',pinned:false}];}},tabGroups:{async get(){return {title:'Group'};}},
    i18n:{getUILanguage:()=> 'en'},contextMenus:{async removeAll(){contextMenus=[];},create(item:any){contextMenus.push(item);},onClicked:{addListener(fn:any){contextClick=fn;}}},offscreen:{async createDocument(){offscreenCreated=true;}},
    action:{async openPopup(options:any){if(popupError)throw Error('popup unavailable');openedPopup=options;},async setBadgeBackgroundColor(){},async setBadgeText(){}},windows:{async create(options:any){fallbackWindow=options;}},
  };
  await import('../../background.mjs');
});
function send(type:string,body:Record<string,any>={}){return new Promise<any>(resolve=>{listener({type,...body},{id:'test-extension',url:'chrome-extension://test-extension/popup.html'},resolve);});}
const tabs=[{id:1,title:'Title',url:'https://example.com/a'},{id:2,title:'Duplicate',url:'https://example.com/a'}];
test('page context menu offers direct tab and window copies plus the popup', async () => {
  installed({reason:'install'});
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(contextMenus.map(menu=>menu.id),['tab-copier-menu','copy-current-tab','copy-current-window','open-tab-copier']);
  assert.ok(contextMenus.slice(1).every(menu=>menu.parentId==='tab-copier-menu'));
  contextClick({menuItemId:'open-tab-copier'},{id:7,windowId:3});
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(openedPopup,{windowId:3});
});
test('context copy writes the clicked tab using the saved format and commits one use', async () => {
  const original=globalThis.fetch;
  let backedUp=0;globalThis.fetch=async(_url,options)=>{backedUp=Math.max(backedUp,JSON.parse(String(options?.body)).used);const day=new Date().toISOString().slice(0,10);return Response.json({day,used:backedUp,serverNow:Date.now(),resetAt:Date.parse(day+'T00:00:00Z')+86_400_000});};
  data={format:'urls',copyQuota:{day:new Date().toISOString().slice(0,10),used:0,leases:[],committed:[]}};
  try{
    contextClick({menuItemId:'copy-current-tab'},{id:7,windowId:3});
    for(let i=0;i<30&&data.copyQuota.used!==1;i++)await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(clipboardText,'https://example.com/clicked');
    assert.equal(data.copyQuota.used,1);
    assert.equal(offscreenCreated,true);
  }finally{globalThis.fetch=original;}
});
test('failed context clipboard copy releases the free quota reservation', async () => {
  const original=globalThis.fetch;
  let backedUp=0;globalThis.fetch=async(_url,options)=>{backedUp=Math.max(backedUp,JSON.parse(String(options?.body)).used);const day=new Date().toISOString().slice(0,10);return Response.json({day,used:backedUp,serverNow:Date.now(),resetAt:Date.parse(day+'T00:00:00Z')+86_400_000});};
  data={format:'urls',copyQuota:{day:new Date().toISOString().slice(0,10),used:0,leases:[],committed:[]}};clipboardOk=false;sessionData={};
  try{
    contextClick({menuItemId:'copy-current-window'},{id:7,windowId:3});
    for(let i=0;i<30&&!sessionData.contextCopyError;i++)await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(clipboardText,'https://example.com/clicked\nhttps://example.com/other');
    assert.equal(data.copyQuota.used,0);
    assert.equal(data.copyQuota.leases.length,0);
    assert.equal(sessionData.contextCopyError.code,'CLIPBOARD_WRITE_FAILED');
  }finally{clipboardOk=true;globalThis.fetch=original;}
});
test('window context copy honors pinned exclusion and refuses over 20 tabs without writing', async () => {
  const original=globalThis.fetch;
  let backedUp=0;globalThis.fetch=async(_url,options)=>{backedUp=Math.max(backedUp,JSON.parse(String(options?.body)).used);const day=new Date().toISOString().slice(0,10);return Response.json({day,used:backedUp,serverNow:Date.now(),resetAt:Date.parse(day+'T00:00:00Z')+86_400_000});};
  data={format:'urls',excludePinned:true,copyQuota:{day:new Date().toISOString().slice(0,10),used:0,leases:[],committed:[]}};sessionData={};
  try{
    contextClick({menuItemId:'copy-current-window'},{id:7,windowId:3});
    for(let i=0;i<30&&data.copyQuota.used!==1;i++)await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(clipboardText,'https://example.com/other');
    clipboardText='';sessionData={};
    backedUp=0;data={format:'urls',excludePinned:true,copyQuota:{day:new Date().toISOString().slice(0,10),used:0,leases:[],committed:[]}};
    queryTabs=Array.from({length:21},(_,index)=>({id:index+10,windowId:3,index,title:'Tab '+index,url:'https://example.com/'+index}));
    contextClick({menuItemId:'copy-current-window'},{id:7,windowId:3});
    for(let i=0;i<30&&!sessionData.contextCopyError;i++)await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(sessionData.contextCopyError.code,'COPY_TAB_LIMIT');
    assert.equal(clipboardText,'');
    assert.equal(data.copyQuota.used,0);
  }finally{queryTabs=undefined;globalThis.fetch=original;}
});
test('older Chrome opens a popup window tied to the clicked tab', async () => {
  popupError=true;
  contextClick({menuItemId:'open-tab-copier'},{id:7,windowId:3});
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.deepEqual(fallbackWindow,{url:'chrome-extension://test-extension/popup.html?tabId=7',type:'popup',width:760,height:640});
  popupError=false;
});
test('validated site backup restores the local count after reinstall', async () => {
  const original = globalThis.fetch;
  let saved = 0;
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /\/api\/copy-quota$/);
    assert.equal(options?.credentials, 'include');
    const { used } = JSON.parse(String(options?.body));
    const serverNow=Date.now(),day=new Date(serverNow).toISOString().slice(0,10),resetAt=Date.parse(day+'T00:00:00Z')+86_400_000;
    saved = Math.max(used, saved);
    return Response.json({ day, used: saved, serverNow, resetAt });
  };
  data = {};
  try {
    for (let i = 0; i < 3; i++) {
      const prepared = await send('prepareCopy', { tabs });
      assert.equal(prepared.ok, true);
      assert.equal((await send('commitCopy', { operation: prepared.result.operation })).ok, true);
    }
    assert.equal(saved, 3);
    data = {}; // Extension storage disappears while the site cookie survives.
    assert.equal((await send('state')).result.remaining, 0);
    assert.equal((await send('prepareCopy', { tabs })).error, 'QUOTA_EXHAUSTED');
  } finally {
    globalThis.fetch = original;
  }
});
test('worker enforces free features even if settings page flags were manipulated',async()=>{
  data={removeDuplicates:true,markdownStyle:'ordered',scope:'window',format:'markdown'};
  const r=await send('prepareCopy',{tabs,scope:'window'});assert.equal(r.ok,true);assert.equal(r.result.count,2);assert.ok(!r.result.text.startsWith('1.'));
  await send('releaseCopy',{operation:r.result.operation});
  assert.equal((await send('prepareCopy',{tabs,scope:'group'})).error,'PRO_REQUIRED');
});
test('worker serializes concurrent free copies and charges only committed copies',async()=>{
  data={};
  const results=await Promise.all(Array.from({length:4},()=>send('prepareCopy',{tabs,scope:'window'})));
  assert.equal(results.filter(r=>r.ok).length,3);assert.equal(results[3].error,'QUOTA_EXHAUSTED');
  const operations=results.slice(0,3).map(r=>r.result.operation);
  await send('commitCopy',{operation:operations[0]});await send('commitCopy',{operation:operations[0]});
  await send('releaseCopy',{operation:operations[1]});await send('releaseCopy',{operation:operations[2]});
  assert.equal(data.copyQuota.used,1);assert.equal((await send('state')).result.remaining,2);
});
test('worker rejects explicit Pro preview output before reserving free quota',async()=>{
  data={};
  for(const outputSettings of [{format:'markdown',markdownStyle:'ordered'},{removeDuplicates:true},{scope:'group'},{scope:'window',format:'markdown',preserveGroups:true}]){
    const r=await send('prepareCopy',{tabs,outputSettings});
    assert.equal(r.error,'PRO_REQUIRED');assert.equal(data.copyQuota,undefined);
  }
  // A hidden Markdown style does not require Pro when copying a free URL format.
  const r=await send('prepareCopy',{tabs,outputSettings:{format:'urls',markdownStyle:'ordered'}});
  assert.equal(r.ok,true);assert.equal(r.result.text,tabs.map(t=>t.url).join('\n'));
  await send('releaseCopy',{operation:r.result.operation});
});
test('upgrade-only provisional legacy policy preserves originals without unlocking groups',async()=>{
  data={};installed({reason:'update',previousVersion:'1.2.0'});
  const r=await send('state');assert.equal(r.result.access.unlimited,true);assert.equal(r.result.access.groups,false);
  assert.equal(r.result.settings.markdownStyle,'bullet');assert.equal(r.result.settings.removeDuplicates,true);
});
test('unconfigured payments fail closed without opening external checkout',async()=>{
  data={};const r=await send('buy');assert.equal(r.ok,false);assert.equal(r.error,'PAYMENT_NOT_CONFIGURED');
});

test('slow payment polling never blocks cached state or local copy actions',async()=>{
  const original=globalThis.fetch;let finish:any;
  globalThis.fetch=((url:string)=>String(url).includes('/api/copy-quota')
    ? Promise.reject(Error('quota backup offline'))
    : new Promise(resolve=>{finish=()=>resolve({ok:true,json:async()=>({status:'created'})});})) as any;
  data={purchaseId:'pending',pollToken:'private'};
  try{
    const result=await Promise.race([send('state'),new Promise((_,reject)=>setTimeout(()=>reject(Error('state blocked on network')),500))]) as any;
    assert.equal(result.ok,true);
    const copy=await send('prepareCopy',{tabs,scope:'window'});assert.equal(copy.ok,true);
    await send('releaseCopy',{operation:copy.result.operation});
  }finally{finish?.();await new Promise(resolve=>setTimeout(resolve,0));globalThis.fetch=original;}
});

test('worker resets only on server UTC rollover and preserves remaining allowance offline',async()=>{
  const originalFetch=globalThis.fetch, originalPerformance=globalThis.performance, originalNow=Date.now;
  let elapsed=1_000_000_000, serverNow=Date.parse('2026-12-01T23:59:59Z'),offline=false;
  Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>elapsed}});
  globalThis.fetch=async()=>{
    if(offline)throw Error('offline');
    const day=new Date(serverNow).toISOString().slice(0,10);
    return Response.json({day,used:day===data.copyQuota?.day?data.copyQuota.used:0,serverNow,resetAt:Date.parse(day+'T00:00:00Z')+86_400_000});
  };
  data={copyQuota:{day:'2026-12-01',used:3,leases:[],committed:[]}};
  try{
    assert.equal((await send('state')).result.remaining,0);
    Date.now=()=>Date.parse('2035-01-01T00:00:00Z');
    assert.equal((await send('state')).result.remaining,0,'changing computer date cannot reset allowance');
    elapsed+=1100;serverNow+=1100;
    assert.equal((await send('state')).result.remaining,3);
    assert.equal(data.copyQuota.day,'2026-12-02');
    data.copyQuota.used=2;data.copyQuotaBackup.used=2;
    offline=true;elapsed+=86_400_000;
    const result=await send('state');
    assert.equal(result.result.remaining,1);
    assert.equal(result.result.quotaResetInMs,null);
    const prepared=await send('prepareCopy',{tabs});assert.equal(prepared.ok,true);
    await send('commitCopy',{operation:prepared.result.operation});
    assert.equal((await send('prepareCopy',{tabs})).error,'QUOTA_EXHAUSTED');
  }finally{
    globalThis.fetch=originalFetch;Date.now=originalNow;
    Object.defineProperty(globalThis,'performance',{configurable:true,value:originalPerformance});
  }
});

test('free copies accept 20 final tabs and reject 21 before reserving or charging quota',async()=>{
  const many=Array.from({length:21},(_,id)=>({id,title:'Tab '+id,url:'https://example.com/'+id}));
  data={};
  for(const format of ['markdown','urls','titleUrl','html']){
    const denied=await send('prepareCopy',{tabs:many,outputSettings:{format}});
    assert.equal(denied.error,'COPY_TAB_LIMIT');
    assert.equal(data.copyQuota,undefined,'rejection must not reserve or charge a copy');
  }
  const allowed=await send('prepareCopy',{tabs:many.slice(0,20)});
  assert.equal(allowed.ok,true);assert.equal(allowed.result.count,20);
  assert.match(allowed.result.text,/Tab 19/);
  await send('releaseCopy',{operation:allowed.result.operation});
  const withUnavailable=await send('prepareCopy',{tabs:[...many.slice(0,20),{title:'Unavailable',url:'chrome://settings'}]});
  assert.equal(withUnavailable.result.count,20,'limit counts output, not unavailable pages');
  await send('releaseCopy',{operation:withUnavailable.result.operation});
  data={legacyOriginal:true};
  const legacy=await send('prepareCopy',{tabs:many});
  assert.equal(legacy.ok,true);assert.equal(legacy.result.count,21);assert.equal(legacy.result.limited,false);
});
