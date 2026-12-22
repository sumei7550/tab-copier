import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trackWeb} from '../src/lib/web-analytics.ts';

test('web analytics keeps only approved event fields and public paths',()=>{
  const originalWindow=globalThis.window,originalStorage=globalThis.localStorage,originalFetch=globalThis.fetch;
  const originalNavigator=globalThis.navigator;
  const sent:unknown[]=[];
  const values=new Map<string,string>();
  Object.defineProperty(globalThis,'window',{configurable:true,value:{}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{language:'en-US',platform:'Win32'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)}});
  globalThis.fetch=(async(url:unknown,options:RequestInit)=>{
    const data=new URL(String(url)).searchParams.get('data');
    assert.ok(data);
    sent.push(JSON.parse(decodeURIComponent(escape(atob(data)))));
    assert.equal(options.headers,undefined);
    return {ok:true};
  }) as typeof fetch;
  try{
    trackWeb('web_page_viewed',{page_path:'/recovery',page_type:'recovery',email:'private@example.test',ticket:'secret'});
    trackWeb('web_page_viewed',{page_path:'/recovery/private-token',page_type:'recovery'});
    trackWeb('web_page_viewed',{page_path:'/features',page_type:'other'});
    trackWeb('web_page_viewed',{page_path:'/how-to-use',page_type:'other'});
    trackWeb('web_install_clicked',{placement:'header',email:'private@example.test'});
    trackWeb('web_plan_selected',{plan:'trial',source:'website',orderId:'private-order'});
    trackWeb('web_checkout_submit_result',{plan:'trial',result:'trial_used',email:'private@example.test'});
    trackWeb('web_recovery_confirmation_result',{result:'confirmed',purpose:'activation',ticket:'secret'});
    assert.equal(sent.length,7);
    const event=(sent[0] as Array<{event:string;properties:Record<string,unknown>}>)[0];
    assert.equal(event.event,'web_page_viewed');
    assert.equal(event.properties.page_path,'/recovery');
    assert.equal(event.properties.email,undefined);
    assert.equal(event.properties.ticket,undefined);
    assert.ok(event.properties.distinct_id);
    assert.equal(event.properties.$os,'Win32');
    assert.equal(event.properties.ui_language,'en-US');
    const events=sent.map(payload=>(payload as Array<{event:string;properties:Record<string,unknown>}>)[0]);
    assert.deepEqual(events.slice(1,3).map(item=>item.properties.page_path),['/features','/how-to-use']);
    assert.equal(events[3].properties.placement,'header');
    assert.equal(events[3].properties.email,undefined);
    assert.equal(events[4].properties.source,'website');
    assert.equal(events[4].properties.orderId,undefined);
    assert.equal(events[5].properties.result,'trial_used');
    assert.equal(events[5].properties.email,undefined);
    assert.equal(events[6].properties.purpose,'activation');
    assert.equal(events[6].properties.ticket,undefined);
  }finally{
    Object.defineProperty(globalThis,'window',{configurable:true,value:originalWindow});
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:originalNavigator});
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:originalStorage});
    globalThis.fetch=originalFetch;
  }
});
