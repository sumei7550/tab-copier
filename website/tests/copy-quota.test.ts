import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCopyQuota, signCopyQuota, validCopyQuota } from '../src/lib/copy-quota.ts';

const now = Date.parse('2026-11-30T15:55:00Z');
const quota = { day: '2026-11-30', used: 3, expiresAt: Date.parse('2026-11-30T16:00:00Z') };
const secret = 'test-only';

test('signed daily backup expires at the browser-supplied local midnight', () => {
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
});
