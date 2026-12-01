import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCopyQuota, signCopyQuota, validCopyQuota, mergeDailyQuota, utcQuotaWindow } from '../src/lib/copy-quota.ts';
import { createQuotaClock } from '../../extension/quota-clock.mjs';

const now = Date.parse('2026-11-30T15:55:00Z');
const quota = { day: '2026-11-30', used: 3, expiresAt: Date.parse('2026-12-01T00:00:00Z') };
const secret = 'test-only';

test('signed daily backup expires at server UTC midnight', () => {
  const cookie = signCopyQuota(quota, secret);
  assert.deepEqual(readCopyQuota(cookie, secret, now), quota);
  assert.equal(readCopyQuota(cookie, secret, quota.expiresAt), null);
  assert.equal(readCopyQuota(cookie, 'wrong secret', now), null);
  const edited = Buffer.from(JSON.stringify({ ...quota, used: 0 })).toString('base64url');
  assert.equal(readCopyQuota(edited + '.' + cookie.split('.')[1], secret, now), null);
});

test('backup rejects invalid dates, counts, and expiry outside the daily window', () => {
  assert.equal(validCopyQuota(quota, now), true);
  assert.equal(validCopyQuota({ ...quota, day: '2026-11-31' }, now), false);
  assert.equal(validCopyQuota({ ...quota, used: 4 }, now), false);
  assert.equal(validCopyQuota({ ...quota, expiresAt: now + 48 * 3_600_000 }, now), false);
  assert.equal(validCopyQuota({ ...quota, expiresAt: Date.parse('2026-11-30T16:00:00Z') }, now), false);
});

test('server controls day and reset even when client clock is ahead or behind', () => {
  for (const day of ['2026-11-29','2026-12-02']) {
    assert.equal(mergeDailyQuota({day,used:3},null,now).used,0);
    assert.equal(mergeDailyQuota({day,used:0},quota,now).used,3);
  }
  assert.equal(mergeDailyQuota({day:'pending',used:2},null,now).used,2);
  const midnight=quota.expiresAt;
  assert.equal(mergeDailyQuota(quota,quota,midnight-1).used,3);
  assert.deepEqual(mergeDailyQuota(quota,quota,midnight),{
    day:'2026-12-01',used:0,serverNow:midnight,resetAt:midnight+86_400_000,
  });
});

test('extension countdown uses elapsed monotonic time and requires server confirmation to reset', () => {
  let elapsed=0;
  const clock=createQuotaClock(()=>elapsed);
  assert.equal(clock.remainingMs(),null);
  clock.accept(utcQuotaWindow(quota.expiresAt-2000));
  assert.equal(clock.current(quota.day),true);
  elapsed=1500;assert.equal(clock.remainingMs(),500);
  elapsed=2001;assert.equal(clock.current(quota.day),false);
  assert.equal(clock.remainingMs(),0);
  assert.throws(()=>clock.accept({...utcQuotaWindow(now),resetAt:now+1000}));
});
