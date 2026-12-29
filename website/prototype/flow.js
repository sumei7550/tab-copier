const root='/prototype/';
const page=document.body.dataset.page;
const query=new URLSearchParams(location.search);
const selectedPlan=['trial','month','lifetime'].includes(query.get('plan'))?query.get('plan'):'month';
const plans={
  trial:{name:'3-Day Pass',price:'$0.99',term:'72 hours after activation'},
  month:{name:'30-Day Pass',price:'$4.99',term:'30 days after activation'},
  lifetime:{name:'Lifetime',price:'$12.00',term:'Lifetime access to Pro features'}
};
const scenario=query.get('scenario')||query.get('state')||'new';
const icon='<img src="'+root+'assets/icon48.png" alt="" width="30" height="30">';
const header='<div class="ribbon">Tab Copier Website V1 <span>Flow prototype · no payment or recovery requests</span></div><header class="nav"><a class="brand" href="'+root+'">'+icon+'Tab Copier</a><nav id="links"><a href="'+root+'">Home</a><a href="'+root+'features/">Features</a><a href="'+root+'how-to-use/">How to use</a><a href="'+root+'pricing/">Pricing</a></nav><div class="nav-right"><a class="button" href="'+root+'pricing/">View plans</a><button class="menu" aria-label="Toggle navigation" aria-expanded="false">☰</button></div></header>';
const footer='<footer><div class="footer-main"><div><a class="brand" href="'+root+'">'+icon+'Tab Copier</a><p>Visual prototype. No service or payment connection.</p></div><div class="footer-col"><b>Website</b><a href="'+root+'">Home</a><a href="'+root+'features/">Features</a><a href="'+root+'how-to-use/">How to use</a></div><div class="footer-col"><b>More</b><a href="'+root+'pricing/">Pricing</a><a href="'+root+'privacy/">Privacy</a></div></div><div class="footer-bottom">© 2026 Tab Copier <span>Prototype states are illustrative</span></div></footer>';
const safeLink=(path,label,klass='button secondary')=>'<a class="'+klass+'" href="'+root+path+'">'+label+'</a>';
const sceneNav=(title,items,current,key='scenario')=>{
  const selected=items.find(([id])=>id===current)?.[1]||items[0][1];
  return '<details class="scene-nav"><summary><span class="scene-summary-copy"><span class="eyebrow">REVIEW OTHER STATES</span><strong>'+title+'</strong><small>Showing: '+selected+'</small></span><span class="scene-chevron" aria-hidden="true">⌄</span></summary><div class="scene-links">'+items.map(([id,label])=>'<a href="?'+key+'='+id+(page==='checkout'?'&plan='+selectedPlan:'')+'" '+(current===id?'aria-current="true"':'')+'>'+label+'</a>').join('')+'</div></details>';
};
const stepStrip='<div class="flow-steps"><span>Choose a plan</span><i></i><span>Purchase email</span><i></i><span>PayPal</span><i></i><span>Activate Pro</span></div>';
const planSummary='<div class="flow-summary"><span>SELECTED PASS</span><strong>'+plans[selectedPlan].name+'</strong><b>'+plans[selectedPlan].price+' <small>USD</small></b><p>'+plans[selectedPlan].term+' · One-time payment</p></div>';
const checkoutScenarios=[
  ['new','New order'],['paypal','PayPal handoff'],['resume','Unpaid order'],['confirming','Confirmation in progress'],
  ['expired','Order expired'],['invalid_email','Invalid email'],['trial_used','3-Day Pass already used'],
  ['trial_pending','3-Day Pass order open'],['session_ended','Session ended'],['unavailable','PayPal unavailable'],
  ['close_check','Checking order close'],['close_failed','Close not confirmed'],['resume_error','Continue payment failed']
];
function checkoutState(){
  let body='';
  if(scenario==='new'){
    body='<div class="flow-state"><span class="eyebrow">NEW ORDER</span><h2>Complete your purchase</h2><p>Review the pass and enter a purchase email. This email helps identify and restore the purchase later.</p>'+planSummary+'<label class="flow-label" for="demo-email">Purchase email</label><input id="demo-email" type="email" value="demo@example.com" aria-describedby="email-note"><p class="flow-help" id="email-note">Example only. The email is not verified at checkout and is never sent from this prototype. <a href="'+root+'privacy/">Privacy notice</a></p><a class="button flow-primary" href="'+root+'checkout/?scenario=paypal&plan='+selectedPlan+'">Continue to PayPal preview</a><a class="flow-sub-link" href="'+root+'pricing/">View plans</a></div>';
  }else if(scenario==='paypal'){
    body='<div class="flow-state"><span class="eyebrow">PAYPAL HANDOFF · SIMULATED</span><h2>Opening PayPal</h2><p>In the live checkout, the browser opens a verified PayPal approval URL. This local prototype skips PayPal and continues to the payment return screen.</p>'+planSummary+'<div class="flow-choice-stack">'+safeLink('payment/?state=checking','Preview payment return','button')+'</div><p class="flow-help">No PayPal page opens and no order is created. Use “Review other states” to inspect payment outcomes.</p></div>';
  }else if(scenario==='resume'){
    body='<div class="flow-state"><span class="eyebrow">EXISTING UNPAID ORDER</span><h2>You have an unpaid order.</h2><p>The current plan and price appear with a remaining-time countdown. Continuing uses its saved purchase email without asking you to enter it again.</p>'+planSummary+'<div class="locked-email"><span>Time left · illustrative</span><strong>14:59</strong><small>The live timer uses the order deadline returned by checkout status.</small></div><div class="flow-choice-stack">'+safeLink('checkout/?scenario=paypal&plan='+selectedPlan,'Continue payment','button')+safeLink('checkout/?scenario=close_check&plan='+selectedPlan,'Cancel order')+'</div></div>';
  }else if(scenario==='confirming'){
    body='<div class="flow-state"><span class="eyebrow">ORDER CONFIRMING</span><h2>We’re waiting for payment confirmation.</h2><p>The order is being checked. Starting another order or cancelling at this moment is not offered in the live Pricing state.</p>'+planSummary+safeLink('payment/?state=pending','Check payment status','button')+'</div>';
  }else{
    const states={
      expired:['Order expired','The previous checkout window ended. The live flow checks whether the order can be closed before another plan can be chosen.'],
      invalid_email:['Enter a valid purchase email','The email field needs a valid address before the order request can continue.'],
      trial_used:['3-Day Pass already used','This purchase email has already used the 3-Day Pass. Choose another plan or use a different purchase email. No new payment has been taken.'],
      trial_pending:['Another 3-Day Pass order is open','Continue or cancel the unfinished 3-Day Pass order before starting another. No new payment has been taken.'],
      session_ended:['Checkout session ended','Open Tab Copier in Chrome and select Upgrade to Pro to start a new checkout session.'],
      unavailable:['We couldn’t open PayPal','Try again. If a payment may already have completed, check the existing order first.'],
      close_check:['Checking your order...','Cancelling or expiring an unpaid order first asks the server whether it can be closed. It may still be confirming or already paid.'],
      close_failed:['Order close not confirmed','We couldn’t confirm that this order can be closed. The live Pricing page offers Check Order Again; it does not unlock a new purchase yet.'],
      resume_error:['Couldn’t continue payment','The live resume page may show a missing order, inaccessible order, expired checkout, older order without a saved email, or PayPal connection error. It offers View Plans, Try Again, and Contact Us.']
    };
    const [title,detail]=states[scenario]||states.unavailable;
    const actions=scenario==='close_check'?safeLink('payment/?state=checking','Preview payment status check','button')
      :scenario==='close_failed'?safeLink('checkout/?scenario=close_check&plan='+selectedPlan,'Check Order Again','button')
      :scenario==='expired'?safeLink('checkout/?scenario=close_check&plan='+selectedPlan,'Preview close check','button')
      :scenario==='resume_error'?safeLink('checkout/?scenario=resume&plan='+selectedPlan,'Try Again','button')+safeLink('pricing/','View Plans')
      :safeLink('pricing/','View plans','button');
    body='<div class="flow-state"><span class="eyebrow">CHECKOUT EXCEPTION</span><div class="flow-mark attention">!</div><h2>'+title+'</h2><p>'+detail+'</p><div class="flow-choice-stack">'+actions+'</div></div>';
  }
  return '<main class="flow-page wrap"><div class="flow-intro"><span class="eyebrow">PURCHASE JOURNEY · PROTOTYPE</span><h1>Checkout preview</h1><p>Follow a sample purchase. Other states are available below.</p>'+stepStrip+'</div><div class="flow-grid"><section class="flow-card">'+body+'</section>'+sceneNav('Checkout states',checkoutScenarios,scenario)+'</div><div class="flow-note">The existing product starts checkout from Upgrade to Pro inside the Chrome extension. This prototype never exchanges a ticket or calls an order API.</div></main>';
}
const paymentStates={
  checking:['Verifying your payment...','Please keep this page open while we check your order.','waiting'],
  pending:['Payment Processing',"We're waiting for payment confirmation.",'waiting'],
  paid:['Payment Successful','Your purchase is confirmed.','success'],
  review:['Payment Needs Review','Contact support to verify your order and activate Pro. Please don’t pay again.','attention'],
  trial_email_used:['3-Day Pass Already Used','This purchase email has already used the 3-Day Pass. This checkout was stopped. Choose another plan; if PayPal shows a completed payment, contact support.','attention'],
  trial_email_pending:['Another Order Is Still Open','This purchase email has an unfinished 3-Day Pass order. Continue or cancel that order first. If PayPal shows a completed payment, contact support.','attention'],
  refunded:['Payment Refunded','Check PayPal for refund details, or contact support for help.','attention'],
  reversed:['Payment Reversed','Check PayPal for transaction details, or contact support for help.','attention'],
  left:['Payment Not Completed','You left PayPal before completing your payment.','attention'],
  left_no_resume:['Payment Not Completed','You left PayPal before completing your payment. This order is no longer available to continue.','attention'],
  cancelled:['Order Cancelled','You can now choose a new plan.','attention'],
  expired:['Order Expired','You can now choose a new plan.','attention'],
  failed:['Payment Failed',"We couldn't complete your payment. Please try again.",'attention'],
  unavailable:['Payment Status Unavailable','We couldn’t verify the status of this order. If you already paid, reopen Tab Copier to check your purchase, or contact support.','attention']
};
const paymentOrder=['checking','pending','paid','review','left','left_no_resume','cancelled','expired','failed','unavailable','trial_email_used','trial_email_pending','refunded','reversed'];
function paymentState(){
  const key=Object.hasOwn(paymentStates,scenario)?scenario:'checking';
  const [title,detail,tone]=paymentStates[key];
  let next='';
  if(key==='checking')next='<div class="next-box"><h2>Payment return preview</h2><p>The live page checks the order and may attempt payment capture before showing a result. This demo continues with a successful example.</p>'+safeLink('payment/?state=paid','Preview successful result','button')+'</div>';
  if(key==='paid')next='<div class="next-box"><h2>Open Tab Copier to use Pro</h2><p>Open Tab Copier from the Chrome toolbar or Extensions menu to sync your purchase.</p></div>';
  if(key==='left')next='<div class="next-box"><h2>Your order is still available</h2><p>The server marked this order resumable. Continue it without re-entering the saved purchase email.</p>'+safeLink('checkout/?scenario=resume','Continue previous order','button')+'</div>';
  if(['pending','review'].includes(key))next='<div class="next-box"><h2>'+ (key==='review'?'Do not pay again':'Still checking') +'</h2><p>'+(key==='review'?'Contact support to verify the payment and activation.':'The status may settle after the first return check.')+'</p>'+safeLink('payment/?state=checking','Check Payment Status','button secondary')+'</div>';
  if(['left_no_resume','cancelled','expired','failed','unavailable','trial_email_used','trial_email_pending'].includes(key))next='<div class="flow-choice-stack">'+safeLink('pricing/','View plans','button secondary')+'</div>';
  const paymentLabels={left:'Left PayPal · resumable',left_no_resume:'Left PayPal · cannot resume'};
  const support=key==='checking'?'':'<div class="flow-support"><a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Payment%20Support">Contact support</a></div>';
  return '<main class="flow-page wrap"><div class="flow-intro"><span class="eyebrow">PAYMENT OUTCOMES · PROTOTYPE</span><h1>Payment result preview</h1><p>The live site checks the order after PayPal. Other outcomes are available below.</p></div><div class="flow-grid"><section class="flow-card receipt"><span class="eyebrow">PAYMENT STATUS</span><div class="flow-mark '+tone+'">'+(tone==='success'?'✓':tone==='waiting'?'…':'!')+'</div><h2>'+title+'</h2><p>'+detail+'</p>'+next+support+'</section>'+sceneNav('Payment states',paymentOrder.map(id=>[id,paymentLabels[id]||paymentStates[id][0]]),key,'state')+'</div><div class="flow-note">These are static views of states from the existing payment result component. Switching a state does not query payment status or call PayPal.</div></main>';
}
const recoveryStates=[
  ['missing','Missing or invalid link'],['ready','Valid link, ready to confirm'],['confirming','Confirming'],['success','Confirmed'],
  ['expired','Original plan expired'],['revoked','Purchase no longer eligible'],
  ['used','Link expired or already used'],['network','Confirmation unavailable']
];
function recoveryState(){
  const key=recoveryStates.some(x=>x[0]===scenario)?scenario:'missing';
  const success=key==='success',ready=key==='ready';
  const errors={
    missing:'This recovery link is missing or invalid. Open the full link from your recovery email.',
    expired:'The original Pro plan has expired, so it can’t be restored. Contact support if you think this is a mistake.',
    revoked:'This purchase is no longer eligible for recovery. Contact support if you think this is a mistake.',
    used:'We couldn’t confirm this link. It may have expired or already been used. Try again or contact support for a new link.',
    network:'We couldn’t confirm this link. It may have expired or already been used. Try again or contact support for a new link.'
  };
  const title=success?'Open Tab Copier to restore Pro':'Confirm purchase recovery';
  const intro=success?'Open Tab Copier in the same Chrome browser. Pro will restore automatically when the extension opens.':'Confirm the recovery request from your Tab Copier extension. Your plan keeps its original expiration date.';
  const button=ready?safeLink('recovery/?scenario=success','Confirm recovery · preview','button flow-primary'):key==='confirming'?'<button class="button flow-primary" disabled>Confirming…</button>':key==='missing'?'<button class="button flow-primary" disabled>Confirm recovery</button>':safeLink('recovery/?scenario=confirming','Retry confirmation · preview','button flow-primary');
  const special=success?'<div class="next-box"><h2>Still showing Free?</h2><p>In Tab Copier, open More (⋯) and choose Restore purchase to retry. Keep the extension installed until Pro is active.</p></div>':errors[key]?'<p class="flow-alert" role="alert">'+errors[key]+'</p>':'';
  return '<main class="flow-page wrap"><div class="flow-intro"><span class="eyebrow">PURCHASE RECOVERY · PROTOTYPE</span><h1>Purchase recovery preview</h1><p>Preview the email confirmation page. No ticket is read or sent.</p></div><div class="flow-grid"><section class="flow-card recovery-card"><span class="eyebrow">TAB COPIER PRO</span><div class="flow-mark '+(success?'success':'waiting')+'">'+(success?'✓':'↻')+'</div><span class="recovery-kicker">'+(success?'RECOVERY CONFIRMED':'PURCHASE RECOVERY')+'</span><h2>'+title+'</h2><p>'+intro+'</p>'+special+button+'<div class="flow-support">'+(success?'Open the extension to finish syncing Pro.':'Having trouble with the link? You don’t need to pay again.')+' <a href="mailto:sumei7550@outlook.com?subject=Tab%20Copier%20Purchase%20Recovery">Contact support</a></div></section>'+sceneNav('Recovery states',recoveryStates,key)+'</div><div class="flow-note">In the live flow, merely opening an email link does not consume it. Confirmation requires the button action, and successful recovery retains the original plan expiry.</div></main>';
}
document.getElementById('app').innerHTML=header+(page==='checkout'?checkoutState():page==='payment'?paymentState():recoveryState())+footer;
const menu=document.querySelector('.menu');
menu.onclick=()=>{const open=menu.getAttribute('aria-expanded')==='true';menu.setAttribute('aria-expanded',String(!open));document.getElementById('links').classList.toggle('open',!open);};
