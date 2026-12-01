// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sendLetter, sendWays } from './web-send.ts';

test('web: the letter to the client names the invoice, the amount and the business', () => {
  const l = sendLetter({ kind: 'invoice', number: 'INV-0014', total: 350, clientName: 'Ann Lee' }, 'Vash Handyman');
  assert.equal(l.subject, 'Invoice INV-0014 from Vash Handyman');
  assert.match(l.body, /^Hi Ann,/);
  assert.match(l.body, /invoice INV-0014 for \$350/);
  assert.match(l.body, /Thank you,\nVash Handyman$/);
  assert.equal(sendLetter({ kind: 'estimate', total: 10 }).subject, 'Estimate');
});

test('web: Gmail / mail app only with an email, WhatsApp only with a phone, Download always', () => {
  assert.deepEqual(sendWays('ann@x.com', '(561) 555-0101'), ['gmail', 'mailapp', 'whatsapp', 'download']);
  assert.deepEqual(sendWays('', ''), ['download']);
  assert.deepEqual(sendWays(' ', '555'), ['download']);
});
