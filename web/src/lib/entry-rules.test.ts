import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  byDay,
  clientSums,
  daysLate,
  dueChoiceOf,
  dueFor,
  moneyChange,
  moneyLook,
  newestFirst,
  parseAmount,
  shortText,
  threeMonthRange,
} from './entry-rules.ts';

const TODAY = '2026-12-08';
const e = (over: object) => ({ money_status: 'none' as const, amount: 0, entry_date: TODAY, due_date: null, ...over });

test('the money look: the day passed, waiting, late, paid, no charge', () => {
  assert.equal(moneyLook(e({}), TODAY), 'none');
  assert.equal(moneyLook(e({ entry_date: '2026-12-07' }), TODAY), 'past');
  assert.equal(moneyLook(e({ money_status: 'waiting', due_date: TODAY }), TODAY), 'waiting');
  assert.equal(moneyLook(e({ money_status: 'waiting', due_date: '2026-12-07' }), TODAY), 'late');
  assert.equal(moneyLook(e({ money_status: 'waiting', due_date: null }), TODAY), 'waiting');
  assert.equal(moneyLook(e({ money_status: 'paid', amount: 200 }), TODAY), 'paid');
  assert.equal(moneyLook(e({ money_status: 'paid', amount: 0, entry_date: '2026-11-01' }), TODAY), 'free');
});

test('days late', () => {
  assert.equal(daysLate('2026-12-03', TODAY), 5);
  assert.equal(daysLate('2026-11-30', TODAY), 8);
  assert.equal(daysLate(TODAY, TODAY), 0);
  assert.equal(daysLate(null, TODAY), 0);
  assert.equal(daysLate('2026-03-07', '2026-03-09'), 2); // across the clock change
});

test('due date buttons: today, in a week, another day', () => {
  assert.equal(dueFor('today', TODAY), TODAY);
  assert.equal(dueFor('week', TODAY), '2026-12-15');
  assert.equal(dueFor('other', TODAY, '2026-12-20'), '2026-12-20');
  assert.equal(dueFor('other', TODAY, TODAY), '2026-12-22');
  assert.equal(dueChoiceOf(TODAY, TODAY), 'today');
  assert.equal(dueChoiceOf('2026-12-15', TODAY), 'week');
  assert.equal(dueChoiceOf('2026-12-20', TODAY), 'other');
  assert.equal(dueChoiceOf(null, TODAY), '');
});

test('money buttons: on, off again, no charge', () => {
  assert.deepEqual(moneyChange('none', 'waiting', TODAY), { money_status: 'waiting', due_date: TODAY, paid_at: null });
  assert.deepEqual(moneyChange('waiting', 'paid', TODAY), { money_status: 'paid', paid_at: TODAY });
  assert.deepEqual(moneyChange('paid', 'paid', TODAY), { money_status: 'none', due_date: null, paid_at: null });
  assert.deepEqual(moneyChange('waiting', 'waiting', TODAY), { money_status: 'none', due_date: null, paid_at: null });
  assert.deepEqual(moneyChange('none', 'free', TODAY), { money_status: 'paid', paid_at: TODAY });
});

test('lists: by day with the time first, newest first, the client sums', () => {
  const rows = [
    { id: 'a', entry_date: TODAY, entry_time: '', created_at: '1' },
    { id: 'b', entry_date: TODAY, entry_time: '09:00', created_at: '2' },
    { id: 'c', entry_date: '2026-12-01', entry_time: '', created_at: '3' },
  ];
  assert.deepEqual(byDay(rows).get(TODAY)?.map((r) => r.id), ['b', 'a']);
  assert.deepEqual([...byDay(rows).keys()], ['2026-12-01', TODAY]);
  assert.deepEqual(newestFirst(rows).map((r) => r.id), ['a', 'b', 'c']);
  const sums = clientSums([
    { money_status: 'waiting', amount: 0.1 },
    { money_status: 'waiting', amount: 0.2 },
    { money_status: 'paid', amount: 100 },
    { money_status: 'none', amount: 50 },
  ]);
  assert.deepEqual(sums, { owes: 0.3, paid: 100 });
});

test('short text and the three months the calendar loads', () => {
  assert.equal(shortText('  Fix the sink\nand the door '), 'Fix the sink');
  assert.equal(shortText('x'.repeat(70), 10), 'xxxxxxxxx…');
  assert.equal(shortText(null), '');
  assert.deepEqual(threeMonthRange('2026-12'), { start: '2026-11-01', end: '2027-01-31' });
  assert.deepEqual(threeMonthRange('2026-01'), { start: '2025-12-01', end: '2026-02-28' });
});

test('the amount field', () => {
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount(' 0.00 '), 0);
  assert.equal(parseAmount('$1,234.50'), 1234.5);
  assert.equal(parseAmount('86,43'), 86.43);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-5'), null);
});
