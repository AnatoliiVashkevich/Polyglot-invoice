// Day · Week · Month under the calendar. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupByDay, rangeDays, rangeSummary } from './calendar-range.ts';

test('Day shows the picked day only', () => {
  assert.deepEqual(rangeDays('day', '2026-11-20', '2026-11'), ['2026-11-20']);
});

test('Week is Sunday to Saturday around the picked day, also across months', () => {
  const w = rangeDays('week', '2026-11-20', '2026-11'); // a Friday
  assert.equal(w.length, 7);
  assert.equal(w[0], '2026-11-15');
  assert.equal(w[6], '2026-11-21');
  const across = rangeDays('week', '2026-12-01', '2026-12');
  assert.equal(across[0], '2026-11-29');
  assert.equal(across[6], '2026-12-05');
});

test('Month is every day of the month on screen', () => {
  assert.equal(rangeDays('month', '2026-11-20', '2026-02').length, 28);
  const nov = rangeDays('month', '2026-11-20', '2026-11');
  assert.equal(nov.length, 30);
  assert.equal(nov[0], '2026-11-01');
  assert.equal(nov[29], '2026-11-30');
});

test('the list keeps only days with something, in date order', () => {
  const a = { date: '2026-11-16', kind: 'task', status: 'created' };
  const b = { date: '2026-11-18', kind: 'invoice', status: 'paid', amount: 100 };
  const byDay = new Map([['2026-11-18', [b]], ['2026-11-16', [a]], ['2026-11-17', []]]);
  assert.deepEqual(groupByDay(rangeDays('week', '2026-11-17', '2026-11'), byDay), [
    { day: '2026-11-16', data: [a] },
    { day: '2026-11-18', data: [b] },
  ]);
});

test('the summary counts invoices, money, not sent, waiting, estimates and tasks (notes are not counted)', () => {
  const s = rangeSummary([
    { date: 'x', kind: 'invoice', status: 'created', amount: 700 },
    { date: 'x', kind: 'invoice', status: 'requested', amount: 1000.1 },
    { date: 'x', kind: 'invoice', status: 'paid', amount: 200.2 },
    { date: 'x', kind: 'estimate', status: 'created', amount: 50 },
    { date: 'x', kind: 'estimate', status: 'sent', amount: 50 },
    { date: 'x', kind: 'task', status: 'done' },
    { date: 'x', kind: 'note', status: 'created' },
  ]);
  assert.deepEqual(s, { invoices: 3, total: 1900.3, notSent: 2, waiting: 1, estimates: 2, tasks: 1 });
});
