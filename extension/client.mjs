import { config } from './config.mjs';
import { label } from './labels.mjs';
import { purchaseErrorMessage } from './payment-errors.mjs';
const supportEmail = 'sumei7550@outlook.com';
const contactButton = 'Contact Us';
const proDescription = 'Unlock unlimited copies with no tab count limit, tab group support, duplicate URL removal, and advanced Markdown formatting.';
const copiedTemplate = 'Email template copied. Paste it into your email app and send it to our support team.';
const actionError = 'Unable to complete this action. Please try again or contact support.';

const restoreMessages = {
  manual: ['Restore with your purchase email', "Enter the email you used at checkout. We'll check for an eligible purchase and email a confirmation link if one is found. Open it, then reopen Tab Copier to finish restoring Pro."],
  permission: ['Access Required', 'Allow access to the purchase site in your Chrome extension settings, then try again.'],
  config: ['Restore Unavailable', 'Purchase restoration is not available in this build. Contact support for help.'],
  network: ["Couldn't Connect", 'Check your internet connection, then try restoring your purchase again.'],
  verification: ["Couldn't Verify Your Purchase", 'We couldn’t verify your purchase at this time. Try again or contact support for help.'],
  service: ["Couldn't Restore Your Purchase", 'Restoration is temporarily unavailable. Try again or contact support for help.'],
};

function restoreErrorMode(error) {
  if (error.message === 'PERMISSION_DENIED') return 'permission';
  if (error.message === 'PAYMENT_NOT_CONFIGURED') return 'config';
  if (['UNTRUSTED_LICENSE', 'LICENSE_VERIFICATION_FAILED', 'UNAUTHORIZED', 'REVOKED', 'EXPIRED', 'DEVICE_LIMIT', 'NOT_PAID'].includes(error.message)) return 'verification';
  if (error.name === 'TypeError' || error.name === 'TimeoutError' || error.message === 'NETWORK_UNAVAILABLE') return 'network';
  return 'service';
}

export async function send(type,data={}) { const r=await chrome.runtime.sendMessage({type,...data});if(!r?.ok)throw new Error(r?.error||'SERVICE_UNAVAILABLE');return r.result; }
// Required host permission is declared at build time. Never trigger a runtime
// prompt here: moving focus away can destroy the popup before restore starts.
export async function permission() { const origin=new URL(config.apiBase).origin+'/*';if(!await chrome.permissions.contains({origins:[origin]}))throw new Error('PERMISSION_DENIED'); }
export function bindDialogs(onChange=()=>{}, closePopup=()=>window.close(), scheduleClose=setTimeout) {
  const $=id=>document.getElementById(id), result=t=>{$('supportStatus').textContent=t;};
  const surface=typeof location!=='undefined'&&location.pathname.endsWith('/options.html')?'options':'popup';
  const track=(event,properties={})=>{if(typeof TabCopierAnalytics!=='undefined')void TabCopierAnalytics.track(event,{...properties,surface});};
  const pro=$('proDialog'),support=$('supportDialog'),recovery=$('recoveryDialog'),loading=$('restoreLoading');
  const restoreNotice=document.createElement('div'),restoreStatus=document.createElement('span');
  restoreNotice.className='restore-notice';restoreNotice.hidden=true;
  restoreStatus.setAttribute('role','status');
  const proRecovery=document.createElement('div'),proRestore=document.createElement('button');
  proRecovery.className='pro-recovery';
  proRestore.type='button';proRestore.className='pro-restore-link';
  const proRestoreLabel='Already purchased? Restore purchase';
  const activateLabel=$('activateWebsiteBtn').textContent;
  proRestore.textContent=proRestoreLabel;
  proRecovery.append(proRestore);pro.append(proRecovery);
  restoreNotice.append(restoreStatus);
  const footer=document.querySelector('.footer');
  if(footer)footer.append(restoreNotice);else $('restorePurchaseBtn').after(restoreNotice);
  let active=false,restoring=false,successTimer,recoveryCloseTimer,recoveryPurpose='recovery';
  $('restoreLoadingText').textContent='Restoring your Pro access...';
  $('restoreSlowHint').textContent='This is taking longer than usual. You can stop waiting.';
  $('restoreCancel').textContent='Stop waiting';
  loading.addEventListener('cancel',event=>{event.preventDefault();if(!$('restoreCancel').hidden)$('restoreCancel').onclick?.();});
  function openRecoveryGuide(mode='manual'){
    const manual=mode==='manual';
    track('Recovery Guide Opened',{mode,purpose:recoveryPurpose});
    restoreNotice.hidden=true;
    const [title,intro]=restoreMessages[mode];
    $('recoveryTitle').textContent=manual&&recoveryPurpose==='activation'?'Activate your website purchase':title;
    $('recoveryIntro').textContent=manual&&recoveryPurpose==='activation'?"Enter the purchase email used on the website. We'll send a confirmation link for your paid purchase. Open it, then reopen Tab Copier to activate Pro.":intro;
    $('recoveryPrimary').textContent='Retry';
    $('recoveryPrimary').onclick=()=>restore(recoveryPurpose);
    $('recoveryPrimary').hidden=mode==='config'||manual;
    $('recoveryEmailOptions').hidden=!manual;
    $('recoverySendEmail').textContent='Send link';
    $('recoveryHelpText').textContent=manual?"Can't use this email?":'Still need help?';
    $('recoveryEmailStatus').textContent='';
    $('recoveryEmailStatus').classList.remove('is-error');
    $('switchToRecoveryBtn').hidden=true;
    if(!recovery.open)recovery.showModal();
  }
  $('proTitle').textContent='Tab Copier Pro';$('proDescription').textContent=proDescription;$('plansBtn').textContent=label('viewPlans');$('proClose').textContent=label('cancel');
  $('proClose').onclick=()=>pro.close();$('supportTitle').textContent=label('contact');$('supportIntro').textContent=label('supportIntro');
  $('supportFallbackHint').textContent='Email app not opening?';
  recovery.addEventListener('close',()=>clearTimeout(recoveryCloseTimer));
  $('recoveryClose').setAttribute('aria-label','Close');$('recoveryClose').title='Close';$('recoveryClose').onclick=()=>recovery.close();
  $('recoveryContact').textContent='Contact support';
  $('recoveryContact').onclick=()=>showSupport(true);
  $('supportClose').setAttribute('aria-label','Close');$('supportClose').title='Close';$('supportClose').onclick=()=>support.close();
  $('plansBtn').onclick=async()=>{
    if($('plansBtn').disabled)return;
    $('plansBtn').disabled=true;$('plansBtn').textContent='Opening plans...';$('proStatus').textContent='';
    try{
      if(!config.publicKey){await chrome.tabs.create({url:new URL('/pricing',config.apiBase).href});pro.close();return;}
      await permission();const r=await send('buy');if(r.status==='pending')track('Checkout Opened');pro.close();await onChange();if(r.status==='active')result('Pro is active.');
    }
    catch(e){
      const paymentIssue=purchaseErrorMessage(e.message);
      $('proStatus').textContent=paymentIssue||(e.message==='PAYMENT_NOT_CONFIGURED'?label('notConfigured'):actionError);
      if(paymentIssue){proRestore.textContent=contactButton;proRestore.onclick=()=>showSupport(false,paymentIssue);}
    }
    finally{$('plansBtn').disabled=false;$('plansBtn').textContent=label('viewPlans');}
  };
  async function emailTemplate(kind){
    const state=await send('state').catch(()=>null);
    const reference='Reference: '+(state?.supportId??'');
    const paymentDetails='Purchase Email:\nPayPal account (email or phone, if used):\nPayPal transaction ID (if available):';
    const intro=kind==='activation'?'Please help activate my Tab Copier Pro website purchase.\n\n'+reference+'\n'+paymentDetails+'\nIssue description:'
      :kind==='recovery'?'Please help restore my Tab Copier purchase.\n\n'+reference+'\n'+paymentDetails+'\nIssue description:'
      :'Describe your issue:\n\n'+reference+'\n\nFor payment or recovery only:\n'+paymentDetails;
    return intro+'\n\nDo not include passwords or authorization tokens.';
  }
  function mailActions(kind,mailButton,copyButton,feedback){
    const subject=kind==='activation'?'Tab Copier Website Purchase Activation':kind==='recovery'?'Tab Copier Purchase Recovery':'Tab Copier Support';
    let sending=false;
    async function run(copy){
      if(sending)return;
      sending=true;
      mailButton.disabled=true;copyButton.disabled=true;
      feedback.textContent=copy?'Copying email template...':'';
      try{
        const body=await emailTemplate(kind);
        if(copy){
          await navigator.clipboard.writeText('To: '+supportEmail+'\nSubject: '+subject+'\n\n'+body);
          feedback.textContent=kind!=='general'?copiedTemplate:'Copied! Paste the template into your email app and send it to our support team.';
        }else{
          await chrome.tabs.create({url:'mailto:'+supportEmail+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)});
          feedback.textContent='If a draft opened, add your details and send it. Otherwise, copy the email template below.';
        }
      }catch{
        feedback.textContent=copy?'Couldn’t copy the email template. Please try again.':'Couldn’t open your email app. Copy the email template below.';
      }finally{sending=false;mailButton.disabled=false;copyButton.disabled=false;}
    }
    copyButton.textContent='Copy email template';
    copyButton.onclick=()=>run(true);
    return ()=>run(false);
  }
  function showSupport(isRecovery=false,message=''){
    track('Support Opened',{purpose:isRecovery?recoveryPurpose:'general'});
    if(pro.open)pro.close();if(recovery.open)recovery.close();
    const kind=isRecovery?recoveryPurpose:'general';
    $('supportIntro').textContent=kind==='activation'?'Tell us about your website purchase and we’ll help you activate Pro.':kind==='recovery'?'Tell us about your purchase and we’ll help you restore access.':label('supportIntro');
    $('mailBtn').onclick=mailActions(kind,$('mailBtn'),$('copyTemplateBtn'),$('supportStatus'));
    result(message);
    if(!support.open)support.showModal();
  }
  $('recoverySendEmail').onclick=async()=>{
    const field=$('recoveryEmail'),status=$('recoveryEmailStatus'),button=$('recoverySendEmail');
    if(!field.reportValidity())return;
    button.disabled=true;button.textContent='Checking…';status.textContent='';status.classList.remove('is-error');$('switchToRecoveryBtn').hidden=true;
    track(recoveryPurpose==='activation'?'Activation Email Requested':'Recovery Email Requested');
    try{
      await permission();const result=await send('emailRecovery',{email:field.value.trim(),purpose:recoveryPurpose});
      if(result.sent===true){
        status.textContent=recoveryPurpose==='activation'?'Activation link sent. Check this email address and its spam folder, then open the link to confirm.':'Recovery link sent. Check this email address and its spam folder, then open the link to confirm.';
        track(recoveryPurpose==='activation'?'Activation Email Result':'Recovery Email Result',{result:'sent'});
        recoveryCloseTimer=scheduleClose(()=>{if(recovery.open){recovery.close();closePopup();}},3000);
      }
      else if(result.sent===false){status.textContent=recoveryPurpose==='activation'?'No new purchase found for this email.':'No recoverable purchase found for this email address. Check the address above or contact support.';status.classList.add('is-error');$('switchToRecoveryBtn').hidden=recoveryPurpose!=='activation';track(recoveryPurpose==='activation'?'Activation Email Result':'Recovery Email Result',{result:'not_found'});}
      else throw new Error('INVALID_RESPONSE');
    }catch(e){
      status.classList.add('is-error');
      track(recoveryPurpose==='activation'?'Activation Email Result':'Recovery Email Result',{result:e.message==='RATE_LIMITED'?'rate_limited':e.message==='EMAIL_UNAVAILABLE'?'unavailable':'error'});
      status.textContent=e.message==='RATE_LIMITED'?'Please wait a minute before retrying this address. If you tried it several times today, try tomorrow or contact support.':e.message==='EMAIL_UNAVAILABLE'?'Email is temporarily unavailable. Please try again later or contact support.':e.message==='INVALID_PURCHASE_EMAIL'?'Enter a valid purchase email.':actionError;
    }finally{button.disabled=false;button.textContent='Send link';}
  };
  $('mailBtn').textContent=contactButton;
  $('mailBtn').onclick=mailActions('general',$('mailBtn'),$('copyTemplateBtn'),$('supportStatus'));
  async function restore(purpose='recovery'){
    if(restoring)return;
    recoveryPurpose=purpose;
    restoring=true;
    $('restoreLoadingText').textContent=purpose==='activation'?'Checking your website purchase...':'Restoring your Pro access...';
    if(pro.open)pro.close();if(support.open)support.close();if(recovery.open)recovery.close();
    clearTimeout(successTimer);
    const buttons=[$('restorePurchaseBtn'),proRestore,$('activateWebsiteBtn')];
    for(const button of buttons){button.disabled=true;button.textContent=purpose==='activation'?'Checking website purchase...':'Restoring your Pro access...';}
    restoreNotice.hidden=true;
    $('restoreSlowHint').hidden=true;$('restoreCancel').hidden=true;
    loading.setAttribute('aria-busy','true');loading.showModal();
    let cancelled=false,cancelWait;
    const cancelledResult=new Promise(resolve=>{cancelWait=()=>{cancelled=true;resolve(null);};});
    $('restoreCancel').onclick=cancelWait;
    const slowTimer=setTimeout(()=>{$('restoreSlowHint').hidden=false;$('restoreCancel').hidden=false;},8000);
    const closeLoading=()=>{clearTimeout(slowTimer);if(loading.open)loading.close();loading.setAttribute('aria-busy','false');};
    const showRestore=t=>{restoreStatus.textContent=t;};
    try{
      track(purpose==='activation'?'Website Purchase Activation Clicked':'Restore Purchase Clicked');if(!config.publicKey)throw new Error('PAYMENT_NOT_CONFIGURED');
      const operation=(async()=>{await permission();if(cancelled)return null;return send(purpose==='activation'?'activateWebsite':'restore');})();
      const r=await Promise.race([operation,cancelledResult]);
      closeLoading();
      if(cancelled||!r){if(cancelled)track(purpose==='activation'?'Website Purchase Activation Result':'Restore Purchase Result',{status:'cancelled'});return;}
      track(purpose==='activation'?'Website Purchase Activation Result':'Restore Purchase Result',{status:r.status});
      if(r.status==='active'){
        restoreNotice.hidden=false;showRestore('Pro is active.');successTimer=setTimeout(()=>{restoreNotice.hidden=true;},3000);await onChange();
      }else if(r.status==='contact'){
        openRecoveryGuide();
      }else openRecoveryGuide('service');
    }catch(e){
      closeLoading();if(cancelled)return;
      const mode=restoreErrorMode(e);track(purpose==='activation'?'Website Purchase Activation Result':'Restore Purchase Result',{status:mode});openRecoveryGuide(mode);
    }
    finally{closeLoading();restoring=false;for(const button of buttons){button.disabled=false;button.textContent=button===proRestore?proRestoreLabel:button===$('activateWebsiteBtn')?activateLabel:label('restore');}}
  }
  proRestore.onclick=()=>restore();
  $('restorePurchaseBtn').textContent=label('restore');$('restorePurchaseBtn').onclick=()=>restore();
  $('activateWebsiteBtn').onclick=()=>restore('activation');
  $('switchToRecoveryBtn').onclick=()=>{track('Activation Switched To Restore');return restore('recovery');};
  return {
    update(state){active=!!state.claims;$('upgradeBtn').hidden=active;$('restorePurchaseBtn').hidden=active;$('activateWebsiteBtn').hidden=active;const activationPrompt=document.getElementById('activateWebsitePrompt');if(activationPrompt)activationPrompt.hidden=active;if(active&&pro.open)pro.close();},
    upgrade(){if(active||restoring)return;$('proClose').textContent=label('cancel');proRestore.textContent=proRestoreLabel;proRestore.onclick=()=>restore();track('Upgrade Viewed');if(support.open)support.close();if(recovery.open)recovery.close();$('proContext').textContent='';$('proStatus').textContent='';if(!pro.open)pro.showModal();},
    contact(){showSupport(false);}
  };
}
