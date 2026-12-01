// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { monthAfterSwipe, threeMonths } from './month-pages.ts';

test('web calendar: 3 pages around the month shown, across the year', () => {
  assert.deepEqual(threeMonths('2026-12'), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(threeMonths('2026-01'), ['2025-12', '2026-01', '2026-02']);
});

test('web calendar: a swipe moves one month; stopping in the middle keeps it', () => {
  assert.equal(monthAfterSwipe('2026-12', 0, 400), '2026-11');
  assert.equal(monthAfterSwipe('2026-12', 800, 400), '2027-01');
  assert.equal(monthAfterSwipe('2026-12', 400, 400), null);
  assert.equal(monthAfterSwipe('2026-12', 520, 400), null); // let go before half: back to the same month
  assert.equal(monthAfterSwipe('2026-12', 0, 0), null); // not measured yet
});
