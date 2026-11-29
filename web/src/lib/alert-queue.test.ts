// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Alert, answer, buttonOrder, watchAlerts, type AlertBox } from './alert-queue.ts';

test('web: a question waits for its button, then runs that button', () => {
  let top: AlertBox | null = null;
  const stop = watchAlerts((b) => (top = b));
  const done: string[] = [];
  Alert.alert('Delete this card?', 'Sure?', [
    { text: 'Cancel', style: 'cancel', onPress: () => done.push('cancel') },
    { text: 'Delete', style: 'destructive', onPress: () => done.push('delete') },
  ]);
  Alert.alert('Second');
  const first = top as AlertBox | null;
  assert.equal(first?.title, 'Delete this card?');
  answer(first!.id, first!.buttons[1]);
  assert.deepEqual(done, ['delete']);
  const second = top as AlertBox | null;
  assert.equal(second?.title, 'Second'); // one at a time
  assert.deepEqual(second?.buttons, [{ text: 'OK' }]);
  answer(second!.id);
  assert.equal(top, null);
  stop();
});

test('web: closing the window runs Cancel', () => {
  let top: AlertBox | null = null;
  const stop = watchAlerts((b) => (top = b));
  let cancelled = false;
  Alert.alert('Discard?', '', [{ text: 'Keep', style: 'cancel', onPress: () => (cancelled = true) }, { text: 'Discard' }]);
  answer((top as AlertBox | null)!.id);
  assert.equal(cancelled, true);
  stop();
});

test('web: the main action first, Cancel last', () => {
  const order = buttonOrder([{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }, { text: 'Send' }]);
  assert.deepEqual(order.map((b) => b.text), ['Delete', 'Send', 'Cancel']);
});
