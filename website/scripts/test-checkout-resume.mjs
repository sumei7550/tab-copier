// Real Next.js routes + local Supabase/PayPal fixtures. Never contacts real payment APIs.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url);
const purchase=randomUUID(),secret='local-test-session-secret',orders=new Map(),providers=new Map(),idempotency=new Map();
let internalCreates=0,providerCreates=0,createRequests=[],capturingRequests=0;
const fixture=createServer(async(req,res)=>{
  let raw='';for await(const part of req)raw+=part;
  const input=raw?JSON.parse(raw.startsWith('{')?raw:'{}'):{},url=new URL(req.url,'http://fixture');
  const send=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
  if(url.pathname==='/paypal/v1/oauth2/token')return send({access_token:'fixture-only'});
  if(url.pathname==='/paypal/v2/checkout/orders'&&req.method==='POST'){
    const key=req.headers['paypal-request-id'];createRequests.push({key,payload:input});
    if(!idempotency.has(key)){
      const id='PROVIDER'+(++providerCreates);
      idempotency.set(key,id);providers.set(id,{id,status:'CREATED',links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/checkoutnow?token='+id}]});
    }
    return send(providers.get(idempotency.get(key)));
  }
  if(url.pathname.startsWith('/paypal/v2/checkout/orders/')){
    if(req.method!=='GET')capturingRequests++;
    const value=providers.get(url.pathname.split('/').pop());return send(value??{error:'NOT_FOUND'},value?200:404);
  }
  if(url.pathname.endsWith('/rpc/consume_rate'))return send(true);
  if(url.pathname.endsWith('/rpc/reserve_checkout_order')){
    let order=[...orders.values()].find(order=>order.purchase_id===input.p_purchase&&!order.closed_at);
    if(input.p_expected&&order?.id!==input.p_expected)return send({message:'ORDER_CHANGED'},400);
    if(!order){order={id:randomUUID(),purchase_id:purchase,status:'created',plan:input.p_plan,amount_minor:input.p_amount,currency:'USD',purchase_email:input.p_email,checkout_expires_at:new Date(Date.now()+600_000).toISOString(),provider_order_id:null,capture_started_at:null,closed_at:null};orders.set(order.id,order);internalCreates++;}
    return send(order);
  }
  if(url.pathname.endsWith('/purchase_sessions'))return send([{id:purchase,ticket_used_at:new Date().toISOString(),expires_at:new Date(Date.now()+86_400_000).toISOString()}]);
  if(url.pathname.endsWith('/orders')){
    let rows=[...orders.values()];
    for(const column of ['id','purchase_id','status','provider_order_id']){
      const value=url.searchParams.get(column);if(value?.startsWith('eq.'))rows=rows.filter(row=>row[column]===value.slice(3));
      if(value?.startsWith('in.'))rows=rows.filter(row=>value.slice(4,-1).split(',').includes(row[column]));
    }
    for(const column of ['closed_at','capture_started_at'])if(url.searchParams.get(column)==='is.null')rows=rows.filter(row=>row[column]==null);
    if(url.searchParams.get('checkout_expires_at')?.startsWith('gt.'))rows=rows.filter(row=>Date.parse(row.checkout_expires_at)>Date.parse(url.searchParams.get('checkout_expires_at').slice(3)));
    if(req.method==='PATCH')for(const row of rows)Object.assign(row,input);
    return send(rows);
  }
  send([]);
});
await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve));
const fixtureOrigin='http://127.0.0.1:'+fixture.address().port;
const reserve=createServer();await new Promise(resolve=>reserve.listen(0,'127.0.0.1',resolve));const port=reserve.address().port;await new Promise(resolve=>reserve.close(resolve));
const origin='http://127.0.0.1:'+port;
const app=spawn(process.execPath,['--import',new URL('./checkout-test-preload.mjs',import.meta.url).href,require.resolve('next/dist/bin/next'),'start','--hostname','127.0.0.1','--port',String(port)],{cwd:new URL('..',import.meta.url),windowsHide:true,env:{...process.env,APP_URL:origin,PAYPAL_ENV:'sandbox',PAYPAL_CLIENT_ID:'test-only',PAYPAL_CLIENT_SECRET:'test-only',PAYPAL_MERCHANT_ID:'TESTMERCHANT',SUPABASE_URL:fixtureOrigin,SUPABASE_SERVICE_ROLE_KEY:'fixture-only',CHECKOUT_TEST_FIXTURE:fixtureOrigin},stdio:['ignore','pipe','pipe']});
let log='';app.stdout.on('data',s=>{log+=s;});app.stderr.on('data',s=>{log+=s;});
const post=data=>fetch(origin+'/api/orders',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:`tc_checkout=${purchase}.${secret}`},body:JSON.stringify(data)});
let browser;
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/checkout/resume')).ok){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
  assert.ok(ready,log.slice(-1000));
  let r=await post({plan:'month',email:'first@example.com'});assert.equal(r.status,200);let result=await r.json();
  const id=result.orderId,order=orders.get(id),provider=order.provider_order_id;
  assert.equal(internalCreates,1);assert.equal(providerCreates,1);assert.equal(order.purchase_email,'first@example.com');
  order.amount_minor=449; // Saved historical price must survive a later catalog price.
  r=await post({orderId:id,plan:'lifetime',email:'changed@example.com'});assert.equal(r.status,200);assert.equal((await r.json()).approvalUrl,result.approvalUrl);
  assert.equal(order.plan,'month');assert.equal(order.amount_minor,449);assert.equal(order.purchase_email,'first@example.com');assert.equal(internalCreates,1);assert.equal(providerCreates,1);
  providers.get(provider).status='VOIDED';
  const replaced=await Promise.all([post({orderId:id}),post({orderId:id})]);assert.ok(replaced.every(response=>response.status===200));
  assert.equal(internalCreates,1);assert.equal(providerCreates,2);
  assert.equal(createRequests.at(-1).payload.purchase_units[0].amount.value,'4.49');
  assert.equal(createRequests.at(-1).payload.purchase_units[0].custom_id,id);
  const current=order.provider_order_id;providers.get(current).status='APPROVED';
  assert.ok((await (await post({orderId:id})).json()).approvalUrl.includes('/payment/return?'));
  providers.get(current).status='CREATED';
  for(const [patch,path] of [[{status:'paid'},'/checkout/success'],[{status:'created',capture_started_at:new Date().toISOString()},'/checkout/pending'],[{status:'created',capture_started_at:null,closed_at:new Date().toISOString()},'/pricing'],[{closed_at:null,checkout_expires_at:new Date(Date.now()-1000).toISOString()},'/pricing']]){
    Object.assign(order,patch);assert.equal(new URL((await (await post({orderId:id})).json()).approvalUrl).pathname,path);
  }
  order.checkout_expires_at=new Date(Date.now()+600_000).toISOString();
  assert.equal((await post({orderId:randomUUID()})).status,404);
  const originalOwner=order.purchase_id;order.purchase_id=randomUUID();assert.equal((await post({orderId:id})).status,404);order.purchase_id=originalOwner;
  assert.equal(capturingRequests,0);assert.equal(internalCreates,1);
  console.log('Checkout HTTP passed: first purchase, saved email/price/plan, reuse, concurrent VOIDED replacement, approved/paid/processing/closed/expired/foreign/missing states; no capture or duplicate internal order.');
  if(process.env.PLAYWRIGHT_MODULE){
    const {chromium}=require(process.env.PLAYWRIGHT_MODULE);browser=await chromium.launch({channel:'chrome',headless:true});
    const output=resolve('..','docs','1.3','screenshots');await mkdir(output,{recursive:true});const checks=[];
    for(const width of [1440,390]){
      orders.clear();
      const context=await browser.newContext({viewport:{width,height:900}});
      await context.addCookies([{name:'tc_checkout',value:`${purchase}.${secret}`,url:origin,httpOnly:true,sameSite:'Strict'}]);
      const page=await context.newPage();await page.route('https://www.sandbox.paypal.com/**',route=>route.fulfill({contentType:'text/html',body:'<h1>Local test: PayPal destination reached</h1>'}));
      await page.goto(origin+'/checkout?plan=month');await page.getByLabel('Purchase Email',{exact:true}).fill('browser@example.com');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.screenshot({path:resolve(output,`checkout-first-${width}.png`),fullPage:true});
      await page.getByRole('button',{name:'Continue to PayPal',exact:true}).click();await page.waitForURL('https://www.sandbox.paypal.com/**');
      const saved=[...orders.values()][0],before=internalCreates,createsBefore=providerCreates;
      await page.goto(origin+'/pricing');await page.getByRole('button',{name:'Continue Payment',exact:true}).waitFor();
      let release;const gate=new Promise(resolve=>{release=resolve;});
      await page.route('**/api/orders',async route=>{await gate;await route.continue();});
      await page.getByRole('button',{name:'Continue Payment',exact:true}).click();
      await page.getByRole('heading',{name:'Continuing Your Payment',exact:true}).waitFor();
      assert.equal(await page.locator('input[type=email]').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.screenshot({path:resolve(output,`checkout-resume-${width}.png`),fullPage:true});release();
      await page.waitForURL('https://www.sandbox.paypal.com/**');assert.equal(internalCreates,before);assert.equal(providerCreates,createsBefore);
      await page.unroute('**/api/orders');
      await page.goto(origin+'/checkout/cancel?order='+saved.id);await page.getByRole('link',{name:'Continue Previous Order',exact:true}).click();await page.waitForURL('https://www.sandbox.paypal.com/**');
      await page.goto(origin+'/checkout/resume?order='+saved.id);await page.waitForURL('https://www.sandbox.paypal.com/**');
      await page.goto(origin+'/checkout?order='+saved.id);await page.waitForURL('https://www.sandbox.paypal.com/**');
      assert.equal(internalCreates,before);assert.equal(saved.purchase_email,'browser@example.com');
      await page.goto(origin+'/checkout/resume?order='+randomUUID());
      await page.getByRole('alert').filter({hasText:'We couldn’t access this order.'}).waitFor();
      assert.equal(await page.locator('input[type=email]').count(),0);
      checks.push({width,firstPurchase:'passed',pricingResume:'passed',cancelResume:'passed',directResume:'passed',legacyResume:'passed',invalidOrderError:'passed',emailFormOnResume:false,duplicateInternalOrders:false,horizontalOverflow:false});await context.close();
    }
    await writeFile(resolve(output,'checkout-resume-observations.json'),JSON.stringify({collectedAt:new Date().toISOString(),environment:'Local production Next.js with fake Supabase and PayPal APIs; sandbox destination intercepted, not real PayPal',checks},null,2)+'\n');
    console.log('Checkout browser passed: first purchase and all resume entry points at desktop/mobile widths; screenshots saved.');
  }
}finally{await browser?.close();app.kill();fixture.closeAllConnections();await new Promise(resolve=>fixture.close(resolve));}
