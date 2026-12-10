// The Money screen's periods. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EXPENSES_PERIOD, periodRange } from './periods.ts';

test('this month, last month (also across the new year), this quarter, this year', () => {
  assert.deepEqual(periodRange('month', '2026-11-20'), { start: '2026-11-01', end: '2026-11-30' });
  assert.deepEqual(periodRange('month', '2028-02-10'), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(periodRange('lastMonth', '2026-11-20'), { start: '2026-10-01', end: '2026-10-31' });
  assert.deepEqual(periodRange('lastMonth', '2027-01-05'), { start: '2026-12-01', end: '2026-12-31' });
  assert.deepEqual(periodRange('quarter', '2026-11-20'), { start: '2026-10-01', end: '2026-12-31' });
  assert.deepEqual(periodRange('quarter', '2026-02-01'), { start: '2026-01-01', end: '2026-03-31' });
  assert.deepEqual(periodRange('year', '2026-11-20'), { start: '2026-01-01', end: '2026-12-31' });
});

test('the Expenses list opens on this year: a receipt from months ago is in it', () => {
  assert.equal(EXPENSES_PERIOD, 'year');
  const { start, end } = periodRange(EXPENSES_PERIOD, '2026-12-10');
  assert.ok(start <= '2026-03-15' && '2026-03-15' <= end);
});
