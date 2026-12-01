// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keyBytes, reminderState } from './web-push-state.ts';

const base = { pushSupported: true, iPhone: false, standalone: false, permission: 'default', subscribed: false };

test('web reminders: an iPhone in Safari first adds the app to the Home Screen', () => {
  assert.equal(reminderState({ ...base, iPhone: true }), 'home-screen');
  assert.equal(reminderState({ ...base, iPhone: true, standalone: true }), 'off');
});

test('web reminders: on only when allowed and signed up; a "no" is blocked; old browsers cannot', () => {
  assert.equal(reminderState(base), 'off');
  assert.equal(reminderState({ ...base, permission: 'granted' }), 'off'); // allowed but not signed up yet
  assert.equal(reminderState({ ...base, permission: 'granted', subscribed: true }), 'on');
  assert.equal(reminderState({ ...base, permission: 'denied' }), 'blocked');
  assert.equal(reminderState({ ...base, pushSupported: false }), 'unsupported');
});

test('web reminders: the server key becomes the bytes the browser wants', () => {
  assert.deepEqual([...keyBytes('BAEC')], [4, 1, 2]);
  assert.equal(keyBytes('BAEC_w').length, 4); // base64url without padding
});
