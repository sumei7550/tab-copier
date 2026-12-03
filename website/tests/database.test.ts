import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

// Actual PostgreSQL/WASM, isolated in-memory. No Supabase or PayPal credentials used.
// This proves SQL/function behavior, not remote PostgREST settings or multi-connection races.
const db = new PGlite({ extensions: { pgcrypto } });
before(async () => {
  await db.exec('create role anon; create role authenticated; create role service_role;');
  for (const file of ['001_sandbox.sql', '002_manual_recovery.sql', '003_resume_checkout.sql','004_purchase_contact.sql','005_transaction_aliases.sql','006_checkout_order_expiry.sql','007_trial_purchase_email.sql','008_reconcile_legacy_trial_review.sql','009_confirm_recovery_validity.sql','010_email_recovery.sql','011_recovery_lookup_limits.sql','012_revoke_state_ordering.sql','013_website_purchase.sql']) {
    await db.exec(await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'));
  }
});
after(async () => { await db.close(); });
test('individually reverified legacy trial review receives one license without another payment',async()=>{
  const s=await seed('trial');await db.query("update orders set status='review',provider_capture_id=$2 where id=$1",[s.order.id,s.capture]);
  await assert.rejects(call('record_capture',[s.order.id,'wrong-capture',s.payer]),/REVOKED/);
  assert.equal((await paid(s)).status,'paid');const a=await activate(s);
  await paid(s);const b=await activate(s);assert.equal(a.license_id,b.license_id);assert.equal(a.expires_at,b.expires_at);
});
test('review repair cannot reopen refunded, closed, nontrial or already licensed orders',async()=>{
  for(const kind of ['refunded','closed','month','licensed']){
    const s=await seed(kind==='month'?'month':'trial');
    if(kind==='licensed')await paid(s);
    await db.query("update orders set status=$2,provider_capture_id=$3 where id=$1",[s.order.id,kind==='refunded'?'refunded':'review',s.capture]);
    if(kind==='closed')await db.query("update orders set closed_at=now(),close_reason='cancelled' where id=$1",[s.order.id]);
    await assert.rejects(paid(s),/REVOKED/);
  }
});
test('verified buyer aliases are idempotent, cannot be rebound and never bypass payment state',async()=>{
  const a=await seed(),b=await seed();await paid(a);await paid(b);
  assert.equal(await call('record_transaction_alias',['BUYER123456789012',a.order.id,'manual_paypal_dashboard','Checked seller dashboard']),true);
  assert.equal(await call('record_transaction_alias',['BUYER123456789012',a.order.id,'manual_paypal_dashboard','Retry same binding']),true);
  await assert.rejects(call('record_transaction_alias',['BUYER123456789012',b.order.id,'manual_paypal_dashboard','Wrong order association']),/TRANSACTION_ALIAS_CONFLICT/);
  const captures=await db.query<{provider_capture_id:string}>('select provider_capture_id from orders where id=$1',[a.order.id]);
  await assert.rejects(call('record_transaction_alias',[captures.rows[0].provider_capture_id,b.order.id,'manual_paypal_dashboard','Wrong capture association']),/TRANSACTION_ALIAS_CONFLICT/);
  const unpaid=await seed();await assert.rejects(call('record_transaction_alias',['BUYER999999999999',unpaid.order.id,'manual_paypal_dashboard','Unpaid must fail']),/NOT_PAID/);
  await db.exec('set role anon');try{await assert.rejects(db.query('select * from paypal_transaction_aliases'),/permission denied/);await assert.rejects(call('record_transaction_alias',['BUYER123456789012',a.order.id,'manual_paypal_dashboard','Anonymous must fail']),/permission denied/);}finally{await db.exec('reset role');}
});
test('verified capture stores PayPal email separately and retry never extends license',async()=>{
  const s=await seed();await call('record_capture',[s.order.id,s.capture,s.payer,'Payer@Example.com']);
  const first=await activate(s);await call('record_capture',[s.order.id,s.capture,s.payer,'Payer@Example.com']);const again=await activate(s);
  const r=await db.query<{paypal_payer_email:string;purchase_email:null}>('select paypal_payer_email,purchase_email from orders where id=$1',[s.order.id]);assert.equal(r.rows[0].paypal_payer_email,'payer@example.com');assert.equal(r.rows[0].purchase_email,null);assert.equal(first.expires_at,again.expires_at);
});
test('resume renews a single-use ticket while preserving the original order and poll credentials',async()=>{
  const s=await seed();
  const original=await db.query<{provider_order_id:string}>('select provider_order_id from orders where id=$1',[s.order.id]);
  await db.query("update purchase_sessions set created_at=now()-interval '2 days',ticket_created_at=now()-interval '2 days' where id=$1",[s.purchase]);
  await assert.rejects(call('resume_checkout',[s.purchase,'wrong','new-ticket']),/UNAUTHORIZED/);
  await call('resume_checkout',[s.purchase,s.poll,'new-ticket']);
  assert.equal(await call('exchange_checkout',['new-ticket','new-website']),s.purchase);
  await assert.rejects(call('exchange_checkout',['new-ticket','new-website']),/UNAUTHORIZED/);
  const order=await call('reserve_order',[s.purchase,'new-website','month',499]);
  assert.equal(order.id,s.order.id);assert.equal(order.provider_order_id,original.rows[0].provider_order_id);
  await paid(s);assert.equal((await call('resume_checkout',[s.purchase,s.poll,'unused'])).status,'paid');
});
async function call(name: string, params: unknown[]) {
  const r = await db.query<{ result: any }>(`select ${name}(${params.map((_, i) => '$' + (i + 1)).join(',')}) as result`, params);
  return r.rows[0].result;
}
async function seed(plan = 'month', payer = randomUUID()) {
  const installation = randomUUID(), purchase = randomUUID(), poll = randomUUID(), website = randomUUID();
  await db.query('insert into purchase_sessions(id,installation_id,poll_hash,ticket_hash,website_hash,ticket_used_at) values($1,$2,$3,$4,$5,now())', [purchase, installation, poll, randomUUID(), website]);
  const order = await call('reserve_order', [purchase, website, plan, plan === 'trial' ? 99 : plan === 'lifetime' ? 1200 : 499]);
  const provider = 'P' + randomUUID();
  await db.query('update orders set provider_order_id=$2 where id=$1', [order.id, provider]);
  return { installation, purchase, poll, website, order, provider, payer, capture: 'C' + randomUUID(), refresh: randomUUID() };
}
async function paid(s: Awaited<ReturnType<typeof seed>>) { return call('record_capture', [s.order.id, s.capture, s.payer]); }
async function activate(s: Awaited<ReturnType<typeof seed>>) { return call('activate_purchase', [s.purchase, s.poll, s.installation, s.refresh]); }
async function recovery(s: Awaited<ReturnType<typeof seed>>) {
  const id = randomUUID(), installation = randomUUID(), secret = randomUUID(), ticket = randomUUID(), refresh = randomUUID();
  await db.query('insert into recovery_sessions(id,installation_id,secret_hash) values($1,$2,$3)', [id, installation, secret]);
  await call('issue_recovery', [id, s.order.id, ticket, 'Sandbox ownership checked']);
  return { id, installation, secret, ticket, refresh };
}

test('website purchase requires paid email confirmation before extension activation',async()=>{
  const s=await seed('month');
  await db.query("update purchase_sessions set source='website' where id=$1",[s.purchase]);
  await db.query('update orders set purchase_email=$2 where id=$1',[s.order.id,`web-${randomUUID()}@example.com`]);
  await assert.rejects(activate(s),/UNAUTHORIZED/);
  await assert.rejects(recovery(s),/NOT_PAID/);
  await paid(s);
  const r=await recovery(s);
  await assert.rejects(call('redeem_recovery',[r.id,r.secret,r.installation,r.refresh]),/RECOVERY_PENDING/);
  await call('confirm_recovery',[r.ticket]);
  const result=await call('redeem_recovery',[r.id,r.secret,r.installation,r.refresh]);
  assert.equal(result.plan,'month');
  assert.ok(Date.parse(result.expires_at)>Date.now()+29*86400000);
  assert.equal((await call('redeem_recovery',[r.id,r.secret,r.installation,r.refresh])).activation_id,result.activation_id);
  await assert.rejects(activate(s),/UNAUTHORIZED/);
  const checked=await db.query<{count:number}>('select count(*)::int count from activations where license_id=$1 and revoked_at is null',[result.license_id]);
  assert.equal(checked.rows[0].count,1);
});

test('recovery lookup allows a different address immediately while limiting repeats',async()=>{
  const s=await seed();await paid(s);const r=await recovery(s),emailHash='a'.repeat(64),otherHash='b'.repeat(64);
  await assert.rejects(call('reserve_recovery_email',[r.id,'wrong',emailHash]),/UNAUTHORIZED/);
  assert.equal(await call('reserve_recovery_email',[r.id,r.secret,emailHash]),true);
  assert.equal(await call('reserve_recovery_email',[r.id,r.secret,otherHash]),true);
  assert.equal(await call('reserve_recovery_email',[r.id,r.secret,emailHash]),false);
  for(let i=0;i<4;i++){
    await db.query("update recovery_email_attempts set created_at=created_at-interval '2 minutes' where session_id=$1",[r.id]);
    assert.equal(await call('reserve_recovery_email',[r.id,r.secret,emailHash]),true);
  }
  assert.equal(await call('reserve_recovery_email',[r.id,r.secret,emailHash]),false);
});

test('capture and activation retries create one license and preserve first expiry', async () => {
  const s = await seed(); await paid(s); await paid(s);
  const a = await activate(s), b = await activate(s);
  assert.equal(a.license_id, b.license_id); assert.equal(a.activation_id, b.activation_id); assert.equal(a.expires_at, b.expires_at);
  const r = await db.query<{ count: number }>('select count(*)::int count from licenses where order_id=$1', [s.order.id]);
  assert.equal(r.rows[0].count, 1);
});
test('unpaid orders and incorrect private purchase credentials cannot activate', async () => {
  const s = await seed(); await assert.rejects(activate(s), /NOT_PAID/); await paid(s);
  await assert.rejects(call('activate_purchase', [s.purchase, 'wrong', s.installation, s.refresh]), /UNAUTHORIZED/);
  await assert.rejects(call('activate_purchase', [s.purchase, s.poll, randomUUID(), s.refresh]), /UNAUTHORIZED/);
});
test('same PayPal payer can buy trials with different purchase emails, including absent payer IDs', async () => {
  const payer = randomUUID(), a = await seed('trial', payer), b = await seed('trial', payer);
  await db.query('update orders set purchase_email=$2 where id=$1',[a.order.id,'a-'+randomUUID()+'@example.com']);
  await db.query('update orders set purchase_email=$2 where id=$1',[b.order.id,'b-'+randomUUID()+'@example.com']);
  assert.equal((await paid(a)).status, 'paid'); assert.equal((await paid(b)).status, 'paid');
  await activate(b);
  const c=await seed('trial');assert.equal((await call('record_capture',[c.order.id,c.capture,null])).status,'paid');
});

test('trial email is limited before payment, while abandoned reservations can be reused',async()=>{
  async function start(){
    const purchase=randomUUID(),website=randomUUID();
    await db.query('insert into purchase_sessions(id,installation_id,poll_hash,ticket_hash,website_hash,ticket_used_at) values($1,$2,$3,$4,$5,now())',[purchase,randomUUID(),randomUUID(),randomUUID(),website]);
    return {purchase,website};
  }
  const email=randomUUID()+'@example.com',a=await start(),b=await start();
  const args=(s:{purchase:string;website:string},contact=email)=>[s.purchase,s.website,'trial',99,contact];
  const first=await call('reserve_order',args(a));
  assert.equal((await call('reserve_order',args(a))).id,first.id);
  await assert.rejects(call('reserve_order',args(b,email.toUpperCase())),/TRIAL_EMAIL_PENDING/);
  await db.query("update orders set closed_at=now(),close_reason='cancelled' where id=$1",[first.id]);
  const next=await call('reserve_order',args(b));
  await call('record_capture',[next.id,'CAP'+randomUUID(),'same-payer']);
  const c=await start();await assert.rejects(call('reserve_order',args(c)),/TRIAL_EMAIL_USED/);
  const other=await start();assert.equal((await call('reserve_order',args(other,'new-'+email))).status,'created');
  await db.exec('set role anon');try{await assert.rejects(db.query('select * from trial_purchase_emails'),/permission denied/);}finally{await db.exec('reset role');}
});

test('late confirmed payments still activate rather than being rejected after capture',async()=>{
  const a=await seed('trial'),b=await seed('trial'),email=randomUUID()+'@example.com';
  await db.query('update orders set purchase_email=$1 where id in ($2,$3)',[email,a.order.id,b.order.id]);
  assert.equal((await paid(a)).status,'paid');
  await assert.rejects(call('claim_checkout_capture',[b.order.id,b.provider]),/TRIAL_EMAIL_USED/);
  assert.equal((await paid(b)).status,'paid');await activate(b);
});
test('refund revokes existing credentials and late success cannot restore them', async () => {
  const s = await seed(); await paid(s); await activate(s);
  const r = await db.query<{ provider_order_id: string }>('select provider_order_id from orders where id=$1', [s.order.id]);
  await call('revoke_order', [r.rows[0].provider_order_id, 'refunded']);
  await assert.rejects(call('refresh_activation', [s.refresh, s.installation]), /REVOKED/);
  await assert.rejects(paid(s), /REVOKED/);
});
test('replayed refund cannot downgrade a reversed order', async () => {
  const s = await seed(); await paid(s); await activate(s);
  assert.equal(await call('revoke_order', [s.provider, 'reversed']), true);
  assert.equal(await call('revoke_order', [s.provider, 'refunded']), true);
  const result = await db.query<{status:string}>('select status from orders where id=$1', [s.order.id]);
  assert.equal(result.rows[0].status, 'reversed');
  await assert.rejects(call('refresh_activation', [s.refresh, s.installation]), /REVOKED/);
});
test('manual recovery requires confirmation AND the requesting installation secret', async () => {
  const s = await seed(); await paid(s); const original = await activate(s); const r = await recovery(s);
  await assert.rejects(call('redeem_recovery', [r.id, r.secret, r.installation, r.refresh]), /RECOVERY_PENDING/);
  await call('confirm_recovery', [r.ticket]);
  await assert.rejects(call('redeem_recovery', [r.id, 'wrong', r.installation, r.refresh]), /UNAUTHORIZED/);
  await assert.rejects(call('redeem_recovery', [r.id, r.secret, s.installation, r.refresh]), /UNAUTHORIZED/);
  const restored = await call('redeem_recovery', [r.id, r.secret, r.installation, r.refresh]);
  assert.equal(restored.expires_at, original.expires_at);
  const retry = await call('redeem_recovery', [r.id, r.secret, r.installation, r.refresh]);
  assert.equal(retry.activation_id, restored.activation_id);
  await assert.rejects(call('refresh_activation', [s.refresh, s.installation]), /REVOKED/);
  await assert.rejects(call('confirm_recovery', [r.ticket]), /RECOVERY_USED/);
});
test('expired or superseded recovery tickets are rejected', async () => {
  const s = await seed(); await paid(s); await activate(s); const r = await recovery(s);
  const newTicket = randomUUID(); await call('issue_recovery', [r.id, s.order.id, newTicket, 'replacement']);
  await assert.rejects(call('confirm_recovery', [r.ticket]), /EXPIRED/);
  await db.query('update recovery_tokens set expires_at=now()-interval \'1 second\' where ticket_hash=$1', [newTicket]);
  await assert.rejects(call('confirm_recovery', [newTicket]), /EXPIRED/);
});
test('expired subscriptions cannot refresh or receive recovery links', async () => {
  const s = await seed(); await paid(s); const a = await activate(s);
  await db.query('update licenses set expires_at=now()-interval \'1 second\' where id=$1', [a.license_id]);
  await assert.rejects(call('refresh_activation', [s.refresh, s.installation]), /EXPIRED/);
  await assert.rejects(recovery(s), /EXPIRED/);
});
test('confirmation rejects a plan that expired after the link was issued', async () => {
  const s = await seed(); await paid(s); const a = await activate(s); const r = await recovery(s);
  await db.query("update licenses set expires_at=now()-interval '1 second' where id=$1", [a.license_id]);
  await assert.rejects(call('confirm_recovery', [r.ticket]), /PLAN_EXPIRED/);
  await assert.rejects(call('redeem_recovery', [r.id, r.secret, r.installation, r.refresh]), /RECOVERY_PENDING/);
});
test('recovery link validity never exceeds the original plan expiry', async () => {
  const s = await seed(); await paid(s); const a = await activate(s);
  const expiry = new Date(Date.now()+60_000).toISOString();
  await db.query('update licenses set expires_at=$2 where id=$1', [a.license_id, expiry]);
  const r = await recovery(s);
  const token = await db.query<{expires_at:string}>('select expires_at from recovery_tokens where ticket_hash=$1', [r.ticket]);
  assert.equal(new Date(token.rows[0].expires_at).getTime(),new Date(expiry).getTime());
});
test('one-time checkout tickets cannot be replayed', async () => {
  const ticket = randomUUID();
  await db.query('insert into purchase_sessions(installation_id,poll_hash,ticket_hash) values($1,$2,$3)', [randomUUID(), randomUUID(), ticket]);
  await call('exchange_checkout', [ticket, randomUUID()]);
  await assert.rejects(call('exchange_checkout', [ticket, randomUUID()]), /UNAUTHORIZED/);
});
test('anonymous clients cannot read orders or execute operator recovery RPCs', async () => {
  await db.exec('set role anon');
  try {
    await assert.rejects(db.query('select * from orders'), /permission denied/);
    await assert.rejects(call('issue_recovery', [randomUUID(), randomUUID(), 'x', 'x']), /permission denied/);
    await assert.rejects(call('reserve_order',[randomUUID(),'x','trial',99,'buyer@example.com']),/permission denied/);
  } finally { await db.exec('reset role'); }
});

test('checkout stores contact email atomically and retries cannot replace the original address',async()=>{
  const installation=randomUUID(),purchase=randomUUID(),website=randomUUID();
  await db.query('insert into purchase_sessions(id,installation_id,poll_hash,ticket_hash,website_hash,ticket_used_at) values($1,$2,$3,$4,$5,now())',[purchase,installation,randomUUID(),randomUUID(),website]);
  await assert.rejects(call('reserve_order',[purchase,website,'trial',99,'invalid']),/INVALID_PURCHASE_EMAIL/);
  const order=await call('reserve_order',[purchase,website,'trial',99,'Buyer@Example.com']);
  assert.equal(order.purchase_email,'buyer@example.com');
  assert.equal((await call('reserve_order',[purchase,website,'trial',99,'buyer@example.com'])).id,order.id);
  await assert.rejects(call('reserve_order',[purchase,website,'trial',99,'other@example.com']),/PURCHASE_EMAIL_LOCKED/);
  await assert.rejects(call('reserve_order',[purchase,'wrong','trial',99,'buyer@example.com']),/UNAUTHORIZED/);
  const previous=await seed();
  const result=await db.query<{purchase_email:string|null}>('select purchase_email from orders where id=$1',[previous.order.id]);assert.equal(result.rows[0].purchase_email,null);
});

test('checkout keeps a fixed ten-minute deadline and only replaces a confirmed closed order', async () => {
  const s = await seed();
  const email='checkout-'+randomUUID()+'@example.com';
  const close = (reason: string) => call('close_checkout_order', [s.order.id, s.provider, reason, false]);
  const reserve = (expected: string | null, plan = 'month', amount = 499) =>
    call('reserve_checkout_order', [s.purchase, s.website, plan, amount, email, expected]);

  assert.equal(Date.parse(s.order.checkout_expires_at) - Date.parse(s.order.created_at), 600_000);
  assert.equal((await reserve(s.order.id)).checkout_expires_at, s.order.checkout_expires_at);
  assert.equal(await close('expired'), false);
  await assert.rejects(reserve(null, 'trial', 99), /ORDER_PLAN_LOCKED/);
  await db.query("update orders set checkout_expires_at=now()-interval '1 second' where id=$1", [s.order.id]);
  assert.equal(await close('expired'), true);
  assert.equal(await close('expired'), false);
  assert.equal(await call('claim_checkout_capture', [s.order.id, s.provider]), false);
  await assert.rejects(paid(s), /REVOKED/);
  await assert.rejects(reserve(s.order.id), /ORDER_CHANGED/);
  const replacement = await reserve(null, 'trial', 99);
  assert.notEqual(replacement.id, s.order.id);
  assert.equal(replacement.plan, 'trial');
  assert.equal(await call('close_checkout_order', [replacement.id, null, 'cancelled', false]), true);
  assert.equal((await call('resume_checkout', [s.purchase, s.poll, randomUUID()])).status, 'not_created');
});

test('cancellation cannot release an order once capture is claimed or settled', async () => {
  const s = await seed();
  const close = () => call('close_checkout_order', [s.order.id, s.provider, 'cancelled', false]);
  assert.equal(await call('close_checkout_order', [s.order.id, null, 'cancelled', false]), false);
  assert.equal(await call('claim_checkout_capture', [s.order.id, s.provider]), true);
  assert.equal(await close(), false);
  assert.equal((await paid(s)).status, 'paid');
  assert.equal(await close(), false);
  assert.equal((await activate(s)).plan, 'month');
});
