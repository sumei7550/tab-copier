import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {watchLocalState} from '../../extension/watch-state.mjs';
import {outputModel,rights} from '../../extension/core.mjs';

test('opening popup automatically activates a paid purchase and updates controls even during initial load',async()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const config={apiBase:'https://sandbox.example',publicKey:publicKey.export({type:'spki',format:'pem'}),keyId:'test',environment:'sandbox'};
  const now=Date.now(),payload=Buffer.from(JSON.stringify({keyId:'test',environment:'sandbox',issuedAt:new Date(now).toISOString(),offlineUntil:new Date(now+3_600_000).toISOString(),expiresAt:new Date(now+72*3_600_000).toISOString(),plan:'trial',activationId:'activation',licenseId:'license',features:['unlimited','tab_groups','deduplicate','markdown_styles']})).toString('base64url');
  const entitlement={payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64url')};
  let data:any={schema13:true,installationId:'install',purchaseId:'purchase',pollToken:'private',markdownStyle:'ordered',removeDuplicates:true},handler:any;
  const listeners:any[]=[],calls:string[]=[];
  (globalThis as any).chrome={
    storage:{onChanged:{addListener(fn:any){listeners.push(fn);}},local:{async get(keys?:string|string[]){if(keys===undefined||keys===null)return structuredClone(data);const names=typeof keys==='string'?[keys]:keys;return structuredClone(Object.fromEntries(names.filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]])));},async set(values:any){Object.assign(data,structuredClone(values));for(const fn of listeners)fn(Object.fromEntries(Object.entries(values).map(([k,v])=>[k,{newValue:v}])),'local');},async remove(keys:any){for(const key of [keys].flat())delete data[key];}}},
    runtime:{id:'extension',getURL:(s:string)=>'chrome-extension://extension/'+s,onMessage:{addListener(fn:any){handler=fn;}},onInstalled:{addListener(){}}},
    alarms:{async create(){},async clear(){},onAlarm:{addListener(){}}},tabs:{async create(){throw Error('no checkout required');}},
    contextMenus:{create(){},onClicked:{addListener(){}}}
  };
  const originalFetch=globalThis.fetch;let recoveryConfirmed=false,legacyReview=false,expiredOldRefresh=false,revoked=false;
  globalThis.fetch=(async(url:any)=>{
    calls.push(String(url));
    if(revoked&&String(url).endsWith('/licenses/refresh'))return {ok:false,json:async()=>({error:'REVOKED'})};
    if(expiredOldRefresh&&(String(url).endsWith('/licenses/refresh')||String(url).endsWith('/activate')))return {ok:false,json:async()=>({error:'EXPIRED'})};
    if(String(url).endsWith('/recovery/requests'))return {ok:true,json:async()=>({recoveryId:'request',recoverySecret:'secret',expiresAt:new Date(Date.now()+86400000).toISOString()})};
    if(String(url).endsWith('/redeem')&&(!recoveryConfirmed||String(url).endsWith('/unconfirmed-activation/redeem')))return {ok:false,json:async()=>({error:'RECOVERY_PENDING'})};
    if(String(url).endsWith('/checkout')){legacyReview=false;return {ok:true,json:async()=>({status:'paid'})};}
    return {ok:true,json:async()=>String(url).endsWith('/status')?{status:legacyReview?'review':'paid'}:{entitlement,refreshToken:'refresh'}};
  }) as any;
  try{
    const entry=new URL('../../background.mjs',import.meta.url);
    const source=(await readFile(entry,'utf8')).replace("import { config } from './extension/config.mjs';",'const config='+JSON.stringify(config)+';').replace(/from '(\.\/[^']+)'/g,(_,path)=>"from '"+new URL(path,entry).href+"'");
    await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
    const send=(type:string,body:any={})=>new Promise<any>(resolve=>handler({type,...body},{id:'extension',url:'chrome-extension://extension/popup.html'},resolve));
    let rendered:any;
    const watcher=watchLocalState((globalThis as any).chrome.storage,async()=>{rendered=(await send('state')).result;},(e:any)=>{throw e;});
    await send('state');
    // Simulate activation completing while the first tab list is still loading.
    for(let i=0;i<50&&!data.entitlement;i++)await new Promise(resolve=>setTimeout(resolve,5));
    assert.ok(data.entitlement,'worker activated without a manual check');
    await watcher.ready();
    assert.equal(rendered.claims.plan,'trial');assert.equal(rendered.access.groups,true);assert.equal(rendered.access.dedup,true);assert.equal(rendered.access.lists,true);
    const copy=await send('prepareCopy',{scope:'group',groupName:'Research',tabs:[{title:'One',url:'https://example.com'},{title:'Duplicate',url:'https://example.com'}]});
    assert.equal(copy.ok,true);assert.equal(copy.result.count,1);assert.match(copy.result.text,/1\. \[One\]/);assert.equal(copy.result.limited,false);
    const large=await send('prepareCopy',{tabs:Array.from({length:100},(_,id)=>({title:'Tab '+id,url:'https://example.com/'+id}))});
    assert.equal(large.ok,true);assert.equal(large.result.count,100);assert.equal(large.result.limited,false);
    const groupedTabs=[{title:'Grouped',url:'https://example.com/a',windowId:1,groupId:10,groupTitle:'Research'},{title:'Loose',url:'https://example.com/b',windowId:1,groupId:-1,groupTitle:'Ungrouped'}];
    const outputSettings={scope:'window',format:'markdown',markdownStyle:'ordered',removeDuplicates:true,preserveGroups:true};
    const structured=await send('prepareCopy',{scope:'window',outputSettings,tabs:groupedTabs});
    assert.equal(structured.ok,true);
    assert.equal(structured.result.text,outputModel(groupedTabs,outputSettings,rights(true)).text,'worker copy must equal structured preview');
    assert.equal((await send('restore')).result.status,'active');
    assert.ok(!calls.some(url=>url.includes('/recovery/')),'same-device restore refreshes existing entitlement');
    delete data.entitlement;delete data.refreshToken;legacyReview=true;
    assert.equal((await send('restore')).result.status,'active','same restore action also retrieves a locally known paid purchase');
    assert.ok(calls.some(url=>url.endsWith('/checkout')),'legacy review is rechecked against original checkout before activation');
    const oldRecovery={schema13:true,installationId:'old-install',purchaseId:'old-purchase',pollToken:'old-poll',refreshToken:'old-refresh',recoveryId:'request',recoverySecret:'secret',recoveryExpiresAt:new Date(Date.now()+86400000).toISOString()};
    data=structuredClone(oldRecovery);expiredOldRefresh=true;recoveryConfirmed=true;
    let start=calls.length;
    assert.equal((await send('restore')).result.status,'active','expired old refresh must not prevent confirmed recovery');
    assert.ok(calls.slice(start).some(url=>url.endsWith('/licenses/refresh')));
    assert.ok(calls.slice(start).some(url=>url.endsWith('/redeem')));
    assert.ok(!calls.slice(start).some(url=>url.endsWith('/activate')),'old purchase activation must not block recovery');
    data=structuredClone(oldRecovery);start=calls.length;
    await send('state');
    for(let i=0;i<50&&data.refreshToken==='old-refresh';i++)await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(data.refreshToken,'refresh','opening the popup automatically redeems a confirmed recovery');
    assert.ok(calls.slice(start).some(url=>url.endsWith('/redeem')));
    assert.ok(!calls.slice(start).some(url=>url.endsWith('/activate')));
    data={...structuredClone(oldRecovery),websiteActivationId:'unconfirmed-activation',websiteActivationSecret:'activation-secret',websiteActivationExpiresAt:oldRecovery.recoveryExpiresAt};
    start=calls.length;
    await send('state');
    for(let i=0;i<50&&data.recoveryId;i++)await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(data.refreshToken,'refresh','an unconfirmed website activation must not block confirmed recovery');
    assert.deepEqual(calls.slice(start).filter(url=>url.endsWith('/redeem')).map(url=>new URL(url).pathname),[
      '/api/recovery/unconfirmed-activation/redeem',
      '/api/recovery/request/redeem',
    ]);
    data={...structuredClone(oldRecovery),entitlement};start=calls.length;
    await send('state');
    for(let i=0;i<50&&data.refreshToken==='old-refresh';i++)await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(data.refreshToken,'refresh','a cached entitlement must not suppress automatic recovery');
    assert.ok(calls.slice(start).some(url=>url.endsWith('/redeem')));
    expiredOldRefresh=false;recoveryConfirmed=false;
    data={schema13:true,installationId:'new-install'};
    const results=await Promise.all([send('restore'),send('restore')]);
    assert.ok(results.every(result=>result.result.status==='contact'));
    assert.equal(calls.filter(url=>url.endsWith('/recovery/requests')).length,1,'repeat clicks create one recovery request');
    assert.equal((await send('restore')).result.status,'contact','unconfirmed link cannot activate');
    recoveryConfirmed=true;
    assert.equal((await send('restore')).result.status,'active','confirmed recovery uses the same entry to redeem');
    data={schema13:true,installationId:'refunded-install',refreshToken:'refunded-refresh',entitlement,lastLicenseCheck:0};
    revoked=true;
    await send('state');
    for(let i=0;i<50&&data.entitlement;i++)await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(data.entitlement,undefined,'a revoked refresh clears cached Pro entitlement');
    const afterRefund=await send('state');
    assert.equal(afterRefund.result.claims,null);
    assert.equal(afterRefund.result.access.groups,false);
    assert.equal((await send('prepareCopy',{scope:'group',tabs:[{title:'One',url:'https://example.com'}]})).error,'PRO_REQUIRED');
  }finally{globalThis.fetch=originalFetch;}
});
