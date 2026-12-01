// "Sent" only when it really was sent, and the task message for a helper. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { shareOutcome, taskMessage } from './share-result.ts';

test('closing the share sheet is not sending', () => {
  assert.deepEqual(shareOutcome('dismissedAction'), { sent: false, via: '' });
  assert.deepEqual(shareOutcome('sharedAction', undefined), { sent: false, via: '' });
});

test('Messages, Mail, WhatsApp, Telegram… count as sent, with the app name', () => {
  assert.deepEqual(shareOutcome('sharedAction', 'com.apple.UIKit.activity.Message'), { sent: true, via: 'Messages' });
  assert.deepEqual(shareOutcome('sharedAction', 'com.apple.UIKit.activity.Mail'), { sent: true, via: 'Mail' });
  assert.deepEqual(shareOutcome('sharedAction', 'net.whatsapp.WhatsApp.ShareExtension'), { sent: true, via: 'WhatsApp' });
  assert.deepEqual(shareOutcome('sharedAction', 'ph.telegra.Telegraph.Share'), { sent: true, via: 'Telegram' });
  assert.deepEqual(shareOutcome('sharedAction', 'com.some.new.app.share'), { sent: true, via: 'another app' });
});

test('saving, printing or copying is not sending to the client', () => {
  for (const a of ['com.apple.DocumentManagerUICore.SaveToFiles', 'com.apple.UIKit.activity.Print', 'com.apple.UIKit.activity.CopyToPasteboard', 'com.apple.UIKit.activity.MarkupAsPDF']) {
    assert.equal(shareOutcome('sharedAction', a).sent, false, a);
  }
});

test('a task message for a helper: work, when, client, address and a map link, no prices', () => {
  const msg = taskMessage({ title: 'Mount TV and hide cables', when: 'Friday, November 27 at 9:00 AM', clientName: 'Ann Lee', phone: '(561) 555-0101', address: '5 Oak St, Boca Raton' });
  assert.equal(
    msg,
    'Job: Mount TV and hide cables\nWhen: Friday, November 27 at 9:00 AM\nClient: Ann Lee · (561) 555-0101\nAddress: 5 Oak St, Boca Raton\nMap: https://www.google.com/maps/dir/?api=1&destination=5%20Oak%20St%2C%20Boca%20Raton',
  );
  assert.equal(taskMessage({ title: 'Pick up tile', when: 'Today' }), 'Job: Pick up tile\nWhen: Today');
});
