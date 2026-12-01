// Local UI fixtures only: never submits payments or changes an order.
// Run a built Next.js server first. PLAYWRIGHT_MODULE may point to a temporary install.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.UI_ORIGIN || 'http://127.0.0.1:3107';
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'Fixtures are restricted to a local server');
const output=resolve('..','docs','1.3','screenshots');
await mkdir(output,{recursive:true});
const orderId='11111111-1111-4111-8111-111111111111';
const cases=[
  {name:'available',status:'created',resumable:true,title:'Payment Not Completed',resume:true},
  {name:'unresumable',status:'created',resumable:false,title:'Payment Not Completed'},
  {name:'cancelled',status:'cancelled',title:'Order Cancelled'},
  {name:'expired',status:'expired',title:'Order Expired'},
  {name:'processing',status:'created',confirming:true,title:'Payment Processing'},
  {name:'unavailable',error:true,title:'Payment Status Unavailable'},
];
const browser=await chromium.launch({channel:'chrome',headless:true});
const observations=[];
try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:320,height:740}]){
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    for(const fixture of cases){
      const page=await context.newPage(),errors=[],mutations=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/api/**',async route=>{
        const request=route.request();
        if(request.method()!=='GET')mutations.push(request.method()+' '+new URL(request.url()).pathname);
        assert.equal(new URL(request.url()).pathname,'/api/checkout/status','Result view must only check order state');
        await route.fulfill({status:fixture.error?503:200,contentType:'application/json',body:JSON.stringify(fixture.error?{error:'STORAGE_UNAVAILABLE'}:{orderId,...fixture})});
      });
      await page.goto(origin+'/checkout/cancel?order='+orderId);
      await page.getByRole('heading',{name:fixture.title,exact:true}).waitFor();
      const resume=page.getByRole('link',{name:'Continue Previous Order',exact:true});
      assert.equal(await resume.count(),fixture.resume?1:0);
      assert.equal(await page.getByRole('heading',{name:'Your order is still available',exact:true}).count(),fixture.resume?1:0);
      if(fixture.resume){
        assert.equal(await resume.getAttribute('href'),'/checkout/resume?order='+orderId);
        assert.equal(await page.getByRole('link',{name:'View Plans',exact:true}).getAttribute('href'),'/pricing');
        const main=await resume.evaluate(el=>({background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,height:el.getBoundingClientRect().height}));
        assert.equal(main.background,'rgb(26, 115, 232)');assert.equal(main.color,'rgb(255, 255, 255)');assert.ok(main.height>=44);
        const secondary=page.getByRole('link',{name:'View Plans',exact:true});
        assert.equal(await secondary.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
        assert.ok(await resume.evaluate(el=>Math.abs(el.getBoundingClientRect().width-el.parentElement.getBoundingClientRect().width)<1),'Primary action fills the action area');
        await resume.focus();assert.equal(await resume.evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press('Tab');assert.equal(await secondary.evaluate(el=>el===document.activeElement),true);
        await page.getByRole('heading',{name:fixture.title,exact:true}).click();
        const filename=viewport.width===1440?'checkout-cancel-desktop.png':viewport.width===390?'checkout-cancel-mobile.png':'checkout-cancel-narrow.png';
        await page.screenshot({path:resolve(output,filename),fullPage:true});
      }
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
      assert.equal(overflow,false,'No horizontal overflow at '+viewport.width);
      assert.deepEqual(errors,[]);assert.deepEqual(mutations,[]);
      observations.push({viewport,fixture:fixture.name,title:fixture.title,resume:!!fixture.resume,horizontalOverflow:overflow,mutatingRequests:mutations,status:'passed'});
      await page.close();
    }
    await context.close();
  }
  await writeFile(resolve(output,'checkout-cancel-observations.json'),JSON.stringify({collectedAt:new Date().toISOString(),environment:'Local Next.js production build; browser-intercepted status fixtures; not live PayPal',browser:browser.version(),checks:observations},null,2)+'\n');
  console.log('Cancel UI: '+observations.length+' state/viewport checks passed; screenshots saved to '+output);
}finally{await browser.close();}
