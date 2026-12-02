import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trackWeb} from '../src/lib/web-analytics.ts';

test('web analytics keeps only approved event fields and public paths',()=>{
  const originalWindow=globalThis.window,originalStorage=globalThis.localStorage,originalFetch=globalThis.fetch;
  const sent:unknown[]=[];
  const values=new Map<string,string>();
  Object.defineProperty(globalThis,'window',{configurable:true,value:{}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)}});
  globalThis.fetch=(async(_url:unknown,options:RequestInit)=>{sent.push(JSON.parse(String(options.body)));return {ok:true};}) as typeof fetch;
  try{
    trackWeb('web_page_viewed',{page_path:'/recovery',page_type:'recovery',email:'private@example.test',ticket:'secret'});
    trackWeb('web_page_viewed',{page_path:'/recovery/private-token',page_type:'recovery'});
    assert.equal(sent.length,1);
    const event=(sent[0] as Array<{event:string;properties:Record<string,unknown>}>)[0];
    assert.equal(event.event,'web_page_viewed');
    assert.equal(event.properties.page_path,'/recovery');
    assert.equal(event.properties.email,undefined);
    assert.equal(event.properties.ticket,undefined);
    assert.ok(event.properties.distinct_id);
  }finally{
    Object.defineProperty(globalThis,'window',{configurable:true,value:originalWindow});
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:originalStorage});
    globalThis.fetch=originalFetch;
  }
});
