// The list under the calendar: Day / Week / Month and the filter (lib/calendar-period.ts). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { periodDays, periodSections, passesFilter } from './calendar-period.ts';
import { monthGrid } from './dates.ts';

test('the period: the day, the week of its calendar row, the whole month', () => {
  assert.deepEqual(periodDays('day', '2026-12-16', '2026-12'), ['2026-12-16']);
  const week = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
  assert.deepEqual(periodDays('week', '2026-12-16', '2026-12'), week); // a Wednesday
  assert.deepEqual(periodDays('week', '2026-12-13', '2026-12'), week); // the Sunday starts it
  assert.deepEqual(periodDays('week', '2026-12-19', '2026-12'), week); // the Saturday ends it
  assert.deepEqual(periodDays('week', '2026-12-31', '2026-12'), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  // the week is exactly the grid's row with the chosen day
  const grid = monthGrid('2026-12');
  for (let row = 0; row < 5; row++) {
    const days = grid.slice(row * 7, row * 7 + 7);
    for (const d of days) assert.deepEqual(periodDays('week', d, '2026-12'), days);
  }
  const month = periodDays('month', '2026-12-16', '2026-02');
  assert.equal(month.length, 28);
  assert.equal(month[0], '2026-02-01');
  assert.equal(month[27], '2026-02-28');
  assert.equal(periodDays('month', '2028-02-10', '2028-02').length, 29);
  assert.equal(periodDays('month', '2026-12-16', '2026-12').at(-1), '2026-12-31');
});

test('the filter: "Требует внимания" is all not closed, the other is paid or no charge', () => {
  const open = ['none', 'waiting'] as const;
  for (const s of open) {
    assert.equal(passesFilter({ money_status: s }, 'open'), true);
    assert.equal(passesFilter({ money_status: s }, 'closed'), false);
  }
  assert.equal(passesFilter({ money_status: 'paid' }, 'open'), false);
  assert.equal(passesFilter({ money_status: 'paid' }, 'closed'), true); // paid, and "No charge" (paid, $0)
  for (const s of ['none', 'waiting', 'paid'] as const) assert.equal(passesFilter({ money_status: s }, ''), true);
});

test('the list of a period: only the days with something, in date order', () => {
  const byDay = new Map([
    ['2026-12-15', ['b']],
    ['2026-12-13', ['a', 'a2']],
    ['2026-12-20', ['c']], // the next week
    ['2026-12-17', []],
  ]);
  assert.deepEqual(periodSections(periodDays('week', '2026-12-16', '2026-12'), byDay), [
    { day: '2026-12-13', rows: ['a', 'a2'] },
    { day: '2026-12-15', rows: ['b'] },
  ]);
  assert.deepEqual(periodSections(['2026-12-14'], byDay), []);
});
