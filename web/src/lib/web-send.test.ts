// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sendWays } from './web-send.ts';

test('web: Gmail / mail app only with an email, WhatsApp only with a phone, Download always', () => {
  assert.deepEqual(sendWays('ann@x.com', '(561) 555-0101'), ['gmail', 'mailapp', 'whatsapp', 'download']);
  assert.deepEqual(sendWays('', ''), ['download']);
  assert.deepEqual(sendWays(' ', '555'), ['download']);
});
