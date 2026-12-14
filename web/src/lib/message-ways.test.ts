// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isReady, messageWays, translateChoices, wayUrl, wouldLose } from './message-ways.ts';

const NAMES = { en: 'English', es: 'Español', pt: 'Português', ru: 'Русский', uk: 'Українська' };

test('a phone: SMS and WhatsApp with a number, Email with an address, «Other…» always', () => {
  assert.deepEqual(messageWays('561-555-0101', 'ann@example.com', false), ['sms', 'whatsapp', 'mail', 'share']);
  assert.deepEqual(messageWays('561-555-0101', '', false), ['sms', 'whatsapp', 'share']);
  assert.deepEqual(messageWays('', ' ann@example.com ', false), ['mail', 'share']);
  assert.deepEqual(messageWays('', '', false), ['share']); // the window still shows: the share window from its tap
});

test('a computer: Gmail and the mail app with an address, WhatsApp with a number, «Copy the text» always', () => {
  assert.deepEqual(messageWays('561-555-0101', 'ann@example.com', true), ['gmail', 'mail', 'whatsapp', 'copy']);
  assert.deepEqual(messageWays('561-555-0101', '', true), ['whatsapp', 'copy']);
  assert.deepEqual(messageWays('', '', true), ['copy']);
});

test('each way opens its app with the text as it is in the window', () => {
  const m = { text: 'Hi Ann!\nSee you at 9.', subject: 'Fix-It Pro', phone: '(561) 555-0101', email: 'ann@example.com' };
  assert.equal(wayUrl('sms', m), 'sms:5615550101?&body=Hi%20Ann!%0ASee%20you%20at%209.');
  assert.equal(wayUrl('whatsapp', m), 'https://wa.me/15615550101?text=Hi%20Ann!%0ASee%20you%20at%209.');
  assert.equal(wayUrl('mail', m), 'mailto:ann@example.com?subject=Fix-It%20Pro&body=Hi%20Ann!%0ASee%20you%20at%209.');
  assert.ok(wayUrl('gmail', m).startsWith('https://mail.google.com/mail/?view=cm&fs=1&to=ann%40example.com&su=Fix-It%20Pro&body=Hi%20Ann!'));
  assert.equal(wayUrl('share', m), ''); // the phone's share window, from the tap
  assert.equal(wayUrl('copy', m), '');
});

test('«Перевести»: every language, the client’s own marked, nothing ticked', () => {
  const list = translateChoices(NAMES, 'es', 'Client’s language');
  assert.deepEqual(list.map((c) => c.title), ['English', 'Español', 'Português', 'Русский', 'Українська']);
  assert.deepEqual(list.filter((c) => c.sub).map((c) => [c.key, c.sub]), [['es', 'Client’s language']]);
  assert.equal(list.some((c) => 'on' in c), false);
  assert.equal(translateChoices(NAMES, '', 'x').some((c) => c.sub), false); // no language on the client's card
});

test('the ready text is made again in the new language; changed by the user, the AI translates it', () => {
  const ready = 'Hi Ann!\nTotal: $200.';
  assert.equal(isReady(ready, ready), true);
  assert.equal(isReady(`${ready}\n`, ready), true); // a line break at the end is not a change
  assert.equal(isReady('Hi Ann!\nTotal: $200. Thanks!', ready), false);
  assert.equal(isReady('Hello', null), false); // the user's own message
});

test('closing asks first only when words the user wrote would be lost', () => {
  assert.equal(wouldLose('', null), false);
  assert.equal(wouldLose('  ', 'Hi Ann!'), false); // all cleared: nothing to lose
  assert.equal(wouldLose('Hi Ann!', 'Hi Ann!'), false); // the app's ready text: it can make it again
  assert.equal(wouldLose('Hi Ann! See you at 9.', 'Hi Ann!'), true);
  assert.equal(wouldLose('Буду в 9', null), true);
});
