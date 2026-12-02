// The time a new task starts with (owner, 2026-12-02). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { defaultTime, MORNING } from './default-time.ts';

const at = (h: number, m: number) => new Date(2026, 11, 2, h, m);

test('today: the next half-hour from now', () => {
  assert.equal(defaultTime('2026-12-02', at(15, 20)), '15:30');
  assert.equal(defaultTime('2026-12-02', at(15, 30)), '16:00');
  assert.equal(defaultTime('2026-12-02', at(15, 59)), '16:00');
  assert.equal(defaultTime('2026-12-02', at(6, 0)), '06:30');
  assert.equal(defaultTime('2026-12-02', at(0, 5)), '00:30');
});

test('today, late evening: stays on the same day', () => {
  assert.equal(defaultTime('2026-12-02', at(23, 10)), '23:30');
  assert.equal(defaultTime('2026-12-02', at(23, 40)), '23:55');
});

test('another day: 9:00 AM', () => {
  assert.equal(defaultTime('2026-12-03', at(15, 20)), MORNING);
  assert.equal(defaultTime('2026-12-01', at(15, 20)), '09:00');
});
