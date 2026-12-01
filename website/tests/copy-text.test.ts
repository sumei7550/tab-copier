import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyText} from '../src/lib/copy-text.ts';

test('copy action uses the async clipboard when available',async()=>{
  let copied='';
  assert.equal(await copyText('recovery link',{async writeText(value){copied=value;}},{} as Document),true);
  assert.equal(copied,'recovery link');
});

test('copy action falls back to a temporary selected field and removes it',async()=>{
  let field:any,selected=false,removed=false;
  const doc={body:{append(node:any){field=node;}},createElement(){return {style:{},select(){selected=true;},remove(){removed=true;}};},execCommand(command:string){assert.equal(command,'copy');return true;}} as unknown as Document;
  assert.equal(await copyText('recovery link',{async writeText(){throw Error('denied');}},doc),true);
  assert.equal(field.value,'recovery link');
  assert.equal(selected,true);
  assert.equal(removed,true);
});

test('copy action reports failure when both clipboard methods are unavailable',async()=>{
  let removed=false;
  const doc={body:{append(){}},createElement(){return {style:{},select(){},remove(){removed=true;}};},execCommand(){return false;}} as unknown as Document;
  assert.equal(await copyText('recovery link',null,doc),false);
  assert.equal(removed,true);
});
