// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { errorText, MAX_PER_VISIT, shouldSend } from './error-rules.ts';

test('error reports: an Error, a string or an object becomes a message', () => {
  const e = new TypeError('x is undefined');
  assert.equal(errorText(e).message, 'TypeError: x is undefined');
  assert.ok(errorText(e).stack.length > 0);
  assert.deepEqual(errorText('GO_BACK was not handled'), { message: 'GO_BACK was not handled', stack: '' });
  assert.equal(errorText({ code: 7 }).message, '{"code":7}');
});

test('error reports: the same message once a visit, a limit, never about the report itself', () => {
  const seen = new Set<string>();
  assert.equal(shouldSend(seen, 'boom'), true);
  assert.equal(shouldSend(seen, 'boom'), false);
  assert.equal(shouldSend(seen, ''), false);
  assert.equal(shouldSend(seen, 'Failed to fetch https://x/api/errors'), false);
  for (let i = 0; i < MAX_PER_VISIT * 2; i++) shouldSend(seen, `e${i}`);
  assert.equal(seen.size, MAX_PER_VISIT);
});
