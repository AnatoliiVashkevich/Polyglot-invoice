// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fromInputValue, toInputValue } from './date-input.ts';

test('web: a Date shows in the browser day / time field', () => {
  const d = new Date(2026, 0, 5, 9, 7);
  assert.equal(toInputValue(d, 'date'), '2026-01-05');
  assert.equal(toInputValue(d, 'time'), '09:07');
});

test('web: a picked day keeps the time, a picked time keeps the day', () => {
  const base = new Date(2026, 0, 5, 9, 7);
  const day = fromInputValue('2026-11-29', 'date', base)!;
  assert.deepEqual([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours(), day.getMinutes()], [2026, 10, 29, 9, 7]);
  const time = fromInputValue('14:30', 'time', base)!;
  assert.deepEqual([time.getDate(), time.getHours(), time.getMinutes()], [5, 14, 30]);
  assert.equal(base.getHours(), 9); // the old Date is not changed
});

test('web: an emptied field changes nothing', () => {
  const base = new Date(2026, 0, 5);
  assert.equal(fromInputValue('', 'date', base), null);
  assert.equal(fromInputValue('', 'time', base), null);
});
