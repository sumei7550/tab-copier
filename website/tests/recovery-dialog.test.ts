import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('See Plans opens public pricing when sandbox payment is not configured',async()=>{
  const source=(await readFile(new URL('../../extension/client.mjs',import.meta.url),'utf8'))
    .replace("import { config } from './config.mjs';","const config={apiBase:'http://localhost:3000',publicKey:''};")
    .replace("from './labels.mjs'","from '"+new URL('../../extension/labels.mjs',import.meta.url).href+"'")
    .replace("from './payment-errors.mjs'","from '"+new URL('../../extension/payment-errors.mjs',import.meta.url).href+"'");
  const {bindDialogs}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const nodes=new Map<string,any>();let opened='',sent=0;
  function element(){return {open:false,hidden:false,disabled:false,textContent:'',className:'',classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){},append(){},after(){},close(){this.open=false;},showModal(){this.open=true;}};}
  const get=(id:string)=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
  (globalThis as any).document={getElementById:get,createElement:element,querySelector:()=>get('footer')};
  (globalThis as any).chrome={i18n:{getUILanguage:()=> 'en'},tabs:{create:async({url}:any)=>{opened=url;}},runtime:{sendMessage:async()=>{sent++;throw Error('buy should not start');}}};
  const dialogs=bindDialogs();dialogs.upgrade();const opening=get('plansBtn').onclick();
  assert.equal(get('plansBtn').textContent,'Opening plans...');
  await opening;
  assert.equal(opened,'http://localhost:3000/pricing');
  assert.equal(get('proDialog').open,false);
  assert.equal(get('proStatus').textContent,'');
  assert.equal(sent,0);
});

test('restore leaves paywall, shows loading, and opens guidance only after an unsuccessful result',async()=>{
  const entry=new URL('../../extension/client.mjs',import.meta.url);
  const source=(await readFile(entry,'utf8'))
    .replace("import { config } from './config.mjs';","const config={apiBase:'https://sandbox.example',publicKey:'test'};")
    .replace("from './labels.mjs'","from '"+new URL('../../extension/labels.mjs',import.meta.url).href+"'")
    .replace("from './payment-errors.mjs'","from '"+new URL('../../extension/payment-errors.mjs',import.meta.url).href+"'");
  const {bindDialogs,permission}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  for(const outcome of ['active','contact','network','verification','service','unexpected','cancel']){
    const nodes=new Map<string,any>(),created:any[]=[],tracked:{event:string;properties:Record<string,unknown>}[]=[];
    (globalThis as any).TabCopierAnalytics={track:(event:string,properties:Record<string,unknown>={})=>{tracked.push({event,properties});}};
    function element(){const classes=new Set<string>();return {open:false,hidden:false,disabled:false,textContent:'',className:'',value:'',attrs:{} as any,children:[] as any[],classList:{toggle(name:string,on:boolean){on?classes.add(name):classes.delete(name);},add(name:string){classes.add(name);},remove(name:string){classes.delete(name);},contains(name:string){return classes.has(name);}},reportValidity(){return true;},setAttribute(k:string,v:string){this.attrs[k]=v;},addEventListener(){},append(...children:any[]){this.children.push(...children);},after(){},close(){this.open=false;},showModal(){this.open=true;}};}
    const get=(id:string)=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
    let resolveRequest:any,updates=0,requests=0,copied='',mailUrl='',closeCount=0,closeLater:(()=>void)|undefined;
    const messages:string[]=[];
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async(text:string)=>{copied=text;}}}});
    (globalThis as any).document={getElementById:get,createElement(){const node=element();created.push(node);return node;},querySelector:()=>get('footer')};
    (globalThis as any).chrome={i18n:{getUILanguage:()=> 'zh-CN'},permissions:{contains:async()=>true},tabs:{create:async({url}:any)=>{mailUrl=url;}},runtime:{sendMessage:async(message:any)=>{if(message.type==='state')return {ok:true,result:{supportId:'TC-test-install'}};requests++;messages.push(message.type);return new Promise(resolve=>{resolveRequest=resolve;});}}};
    const dialogs=bindDialogs(async()=>{updates++;},()=>{closeCount++;},(callback:()=>void,delay:number)=>{assert.equal(delay,3000);closeLater=callback;return 0;});dialogs.upgrade();
    assert.equal(get('plansBtn').textContent,'See Plans');
    assert.equal(get('proClose').textContent,'Continue with Free');
    assert.equal(get('mailBtn').textContent,'Contact Us');
    assert.equal(get('recoveryContact').textContent,'Contact support');
    assert.equal(get('proDescription').textContent,'Unlock unlimited copies with no tab count limit, tab group support, duplicate URL removal, and advanced Markdown formatting.');
    const restore=created.find(node=>node.textContent==='Already purchased? Restore purchase');
    const pending=restore.onclick();
    assert.equal(get('proDialog').open,false);assert.equal(get('supportDialog').open,false);
    const notice=created.find(node=>node.className==='restore-notice'),loading=get('restoreLoading');
    assert.equal(notice.hidden,true);assert.equal(loading.open,true);assert.equal(loading.attrs['aria-busy'],'true');assert.equal(restore.disabled,true);
    assert.equal(get('restoreLoadingText').textContent,'Restoring your Pro access...');
    await Promise.resolve();await Promise.resolve();
    await get('restorePurchaseBtn').onclick();assert.equal(requests,1,'duplicate restore is ignored');
    if(outcome==='cancel'){
      get('restoreCancel').onclick();await pending;
      assert.ok(tracked.some(item=>item.event==='Restore Purchase Result'&&item.properties.status==='cancelled'));
      assert.equal(loading.open,false);assert.equal(restore.disabled,false);assert.equal(notice.hidden,true);
      resolveRequest({ok:true,result:{status:'contact'}});await Promise.resolve();await Promise.resolve();
      assert.equal(get('recoveryDialog').open,false,'late result after cancel does not open a dialog');
      assert.equal(updates,0);continue;
    }
    const errors:Record<string,string>={network:'NETWORK_UNAVAILABLE',verification:'LICENSE_VERIFICATION_FAILED',service:'SERVICE_UNAVAILABLE'};
    resolveRequest(errors[outcome]?{ok:false,error:errors[outcome]}:{ok:true,result:{status:outcome}});
    await pending;
    assert.equal(restore.disabled,false);assert.equal(loading.open,false);assert.equal(loading.attrs['aria-busy'],'false');
    assert.equal(get('proDialog').open,false);
    if(outcome==='active'){
      assert.equal(updates,1);assert.equal(get('supportDialog').open,false);
      assert.equal(get('recoveryDialog').open,false);
      const activation=get('activateWebsiteBtn').onclick();
      assert.equal(get('restoreLoadingText').textContent,'Checking your website purchase...');
      await Promise.resolve();await Promise.resolve();
      assert.equal(messages.at(-1),'activateWebsite');
      resolveRequest({ok:true,result:{status:'contact'}});await activation;
      assert.ok(tracked.some(item=>item.event==='Website Purchase Activation Clicked'));
      assert.ok(tracked.some(item=>item.event==='Website Purchase Activation Result'&&item.properties.status==='contact'));
      assert.ok(tracked.some(item=>item.event==='Recovery Guide Opened'&&item.properties.purpose==='activation'));
      assert.equal(get('recoverySendEmail').textContent,'Send link');
      get('recoveryContact').onclick();
      assert.equal(get('supportIntro').textContent,'Tell us about your website purchase and we’ll help you activate Pro.');
      await get('mailBtn').onclick();
      assert.equal(new URL(mailUrl).searchParams.get('subject'),'Tab Copier Website Purchase Activation');
      await get('copyTemplateBtn').onclick();
      assert.ok(copied.includes('Subject: Tab Copier Website Purchase Activation'));
      assert.ok(copied.includes('Please help activate my Tab Copier Pro website purchase.'));
      assert.ok(!copied.includes('Please help restore my Tab Copier purchase.'));
      assert.ok(copied.includes('Purchase Email:\nPayPal account (email or phone, if used):'));
      const retryActivation=get('activateWebsiteBtn').onclick();
      await Promise.resolve();await Promise.resolve();
      resolveRequest({ok:true,result:{status:'contact'}});await retryActivation;
      get('recoveryEmail').value='buyer@example.com';
      const activationEmail=get('recoverySendEmail').onclick();
      await Promise.resolve();await Promise.resolve();
      resolveRequest({ok:true,result:{sent:false}});await activationEmail;
      assert.ok(tracked.some(item=>item.event==='Activation Email Result'&&item.properties.result==='not_found'));
      assert.equal(get('recoveryEmailStatus').textContent,'No new purchase found for this email.');
      assert.equal(get('switchToRecoveryBtn').hidden,false);
      assert.equal(get('recoveryDialog').open,true);
      const switchToRecovery=get('switchToRecoveryBtn').onclick();
      assert.ok(tracked.some(item=>item.event==='Activation Switched To Restore'));
      assert.equal(get('recoveryDialog').open,false);
      await Promise.resolve();await Promise.resolve();
      assert.equal(messages.at(-1),'restore');
      resolveRequest({ok:true,result:{status:'contact'}});await switchToRecovery;
      assert.equal(get('recoveryTitle').textContent,'Restore with your purchase email');
      assert.equal(get('recoveryEmail').value,'buyer@example.com');
      assert.equal(get('switchToRecoveryBtn').hidden,true);
    }else{
      assert.equal(updates,0);assert.equal(get('supportDialog').open,false);
      assert.equal(get('recoveryDialog').open,true);
      assert.equal(notice.hidden,true,'result dialog replaces background status');
      assert.equal(get('recoveryPrimary').textContent,'Retry');
      assert.equal(get('recoveryPrimary').hidden,outcome==='contact');
      assert.equal(get('recoveryHelpText').textContent,outcome==='contact'?"Can't use this email?":'Still need help?');
      assert.equal(get('recoveryEmailOptions').hidden,outcome!=='contact');
      const titles:Record<string,string>={contact:'Restore with your purchase email',network:"Couldn't Connect",verification:"Couldn't Verify Your Purchase",service:"Couldn't Restore Your Purchase",unexpected:"Couldn't Restore Your Purchase"};
      assert.equal(get('recoveryTitle').textContent,titles[outcome]);
      if(outcome==='contact'){
        assert.equal(get('recoverySendEmail').textContent,'Send link');
        assert.equal(get('recoveryIntro').textContent,"Enter the email you used at checkout. We'll check for an eligible purchase and email a confirmation link if one is found. Open it, then reopen Tab Copier to finish restoring Pro.");
        get('recoveryEmail').value='buyer@example.com';
        const emailRequest=get('recoverySendEmail').onclick();
        await Promise.resolve();await Promise.resolve();
        resolveRequest({ok:true,result:{sent:false}});await emailRequest;
        assert.equal(get('recoverySendEmail').textContent,'Send link');
        assert.equal(get('recoveryEmailStatus').textContent,'No recoverable purchase found for this email address. Check the address above or contact support.');
        assert.equal(get('recoveryEmailStatus').classList.contains('is-error'),true);
        assert.equal(closeLater,undefined,'an unsuccessful lookup must keep the popup open');
        const matchingRequest=get('recoverySendEmail').onclick();
        await Promise.resolve();await Promise.resolve();
        resolveRequest({ok:true,result:{sent:true}});await matchingRequest;
        assert.ok(get('recoveryEmailStatus').textContent.startsWith('Recovery link sent.'));
        assert.equal(get('recoveryEmailStatus').classList.contains('is-error'),false);
        assert.equal(get('recoveryEmail').value,'buyer@example.com','keep the address visible so the user can check for typos');
        assert.equal(get('recoveryDialog').open,true,'show the sent confirmation before closing');
        assert.equal(closeCount,0);
        assert.ok(closeLater,'a successful send schedules popup closure');
        (closeLater as ()=>void)();
        assert.equal(get('recoveryDialog').open,false);
        assert.equal(closeCount,1);
        get('recoveryContact').onclick();
        assert.equal(get('recoveryDialog').open,false);
        assert.equal(get('supportDialog').open,true);
        assert.equal(get('supportIntro').textContent,'Tell us about your purchase and we’ll help you restore access.');
        await get('mailBtn').onclick();
        assert.equal(new URL(mailUrl).pathname,'sumei7550@outlook.com');
        assert.equal(new URL(mailUrl).searchParams.get('subject'),'Tab Copier Purchase Recovery');
        await get('copyTemplateBtn').onclick();
        assert.ok(copied.startsWith('To: sumei7550@outlook.com\nSubject: Tab Copier Purchase Recovery\n\n'));
        assert.ok(copied.includes('Reference: TC-test-install'));assert.ok(copied.includes('Purchase Email:\nPayPal account (email or phone, if used):'));
        assert.ok(get('supportStatus').textContent.startsWith('Email template copied.'));
        dialogs.contact();
        await get('copyTemplateBtn').onclick();
        assert.ok(copied.startsWith('To: sumei7550@outlook.com\nSubject: Tab Copier Support\n\n'));
        assert.ok(copied.includes('Reference: TC-test-install'));assert.ok(copied.includes('Describe your issue:'));
        assert.ok(get('supportStatus').textContent.startsWith('Copied!'));
        (globalThis as any).navigator.clipboard.writeText=async()=>{throw Error('denied');};
        await get('copyTemplateBtn').onclick();assert.ok(get('supportStatus').textContent.includes('try again'));
      }
      if(outcome==='network'){
        const retry=get('recoveryPrimary').onclick();
        assert.equal(get('recoveryDialog').open,false);assert.equal(loading.open,true);assert.equal(notice.hidden,true);
        await Promise.resolve();await Promise.resolve();
        resolveRequest({ok:true,result:{status:'contact'}});await retry;
        assert.equal(get('recoveryPrimary').hidden,true);assert.equal(notice.hidden,true);
      }
    }
  }
  let prompts=0;
  (globalThis as any).chrome.permissions={contains:async()=>false,request:async()=>{prompts++;return true;}};
  await assert.rejects(permission(),/PERMISSION_DENIED/);
  assert.equal(prompts,0,'withheld site access must not trigger a permission popup');
  (globalThis as any).chrome.permissions.contains=async()=>true;
  await permission();assert.equal(prompts,0);
});
