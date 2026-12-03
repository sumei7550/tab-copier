import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recoveryEmailTemplate} from '../src/lib/recovery-email-template.ts';

test('recovery email identifies the link as opening the confirmation page',()=>{
  const link='https://example.test/recovery#ticket=sample_token';
  const message=recoveryEmailTemplate(link);
  assert.match(message.html,/Open recovery page/);
  assert.match(message.html,/confirm your request there/);
  assert.equal(message.html.match(/https:\/\/example\.test\/recovery#ticket=sample_token/g)?.length,3);
  assert.ok(message.text.includes(link));
  assert.match(message.html,/mailto:sumei7550@outlook.com/);
  assert.match(message.text,/same Chrome browser/);
});

test('recovery link cannot inject HTML into the email',()=>{
  const message=recoveryEmailTemplate('https://example.test/?a="<script>');
  assert.ok(!message.html.includes('<script>'));
  assert.ok(message.html.includes('&quot;&lt;script&gt;'));
});

test('website purchase activation email uses activation instructions and escapes its link',()=>{
  const message=recoveryEmailTemplate('https://example.test/recovery?purpose=activation#ticket="<x>','activation');
  assert.match(message.text,/Confirm activation/);
  assert.match(message.text,/Pro access starts when activation completes in the extension/);
  assert.match(message.html,/confirmation link expires in 24 hours/);
  assert.doesNotMatch(message.html,/3-Day or 30-Day/);
  assert.match(message.html,/Activate your website purchase/);
  assert.ok(!message.html.includes('<x>'));
  assert.ok(message.html.includes('&quot;&lt;x&gt;'));
});
