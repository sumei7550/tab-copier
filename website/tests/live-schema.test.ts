import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { resolveDatabaseSchema } from '../src/lib/database-schema.mjs';

test('Supabase client schema defaults match the deployed sandbox and live databases', () => {
  assert.equal(resolveDatabaseSchema('live', undefined), 'public');
  assert.equal(resolveDatabaseSchema('sandbox', undefined), 'tab_copier');
  assert.equal(resolveDatabaseSchema('live', 'tab_copier'), 'tab_copier');
  assert.equal(resolveDatabaseSchema('sandbox', 'public'), 'public');
  assert.equal(resolveDatabaseSchema('live', 'other'), undefined);
});

test('fresh production schema creates live orders and rejects sandbox orders', async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
    await db.exec('create role anon; create role authenticated; create role service_role;');
    for (let number = 1; number <= 14; number++) {
      const files = ['001_sandbox','002_manual_recovery','003_resume_checkout','004_purchase_contact','005_transaction_aliases','006_checkout_order_expiry','007_trial_purchase_email','008_reconcile_legacy_trial_review','009_confirm_recovery_validity','010_email_recovery','011_recovery_lookup_limits','012_revoke_state_ordering','013_website_purchase','014_live_environment'];
      await db.exec(await readFile(new URL(`../supabase/migrations/${files[number-1]}.sql`, import.meta.url), 'utf8'));
    }
    const session = await db.query<{id:string}>("insert into purchase_sessions(installation_id,poll_hash,ticket_hash) values(gen_random_uuid(),'poll','ticket') returning id");
    const id = session.rows[0].id;
    const order = await db.query<{environment:string}>("insert into orders(purchase_id,plan,amount_minor) values($1,'month',499) returning environment", [id]);
    assert.equal(order.rows[0].environment, 'live');
    await assert.rejects(db.query("update orders set environment='sandbox' where purchase_id=$1", [id]), /orders_environment_check/);
    await assert.rejects(db.exec(await readFile(new URL('../supabase/migrations/014_live_environment.sql', import.meta.url), 'utf8')), /LIVE_SCHEMA_MUST_BE_EMPTY/);
  } finally { await db.close(); }
});
