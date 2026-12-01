// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readHashLogin } from './auth-links.ts';

test('web: a link from a letter brings the login in the address', () => {
  const h = readHashLogin('#access_token=a.b.c&refresh_token=r1&expires_at=1700000000&type=recovery');
  assert.deepEqual(h, { access_token: 'a.b.c', refresh_token: 'r1', expires_at: 1700000000, type: 'recovery', error: '' });
});

test('web: back from Google with only "expires_in": the end time is counted', () => {
  const before = Math.floor(Date.now() / 1000);
  const h = readHashLogin('access_token=x&refresh_token=y&expires_in=3600');
  assert.ok(h.expires_at >= before + 3600 && h.expires_at <= before + 3601);
  assert.equal(h.type, '');
});

test('web: an old link says why', () => {
  const h = readHashLogin('#error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(h.access_token, '');
  assert.equal(h.error, 'Email link is invalid or has expired');
  assert.equal(readHashLogin('').access_token, '');
});
