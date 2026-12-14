// The list under the calendar: the chosen day's week on top, then the month; the filter. Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calendarList, monthDays, passesFilter, weekDays } from './calendar-period.ts';
import { monthGrid } from './dates.ts';

test('the week of the chosen day is its calendar row; the month is every day', () => {
  const week = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
  assert.deepEqual(weekDays('2026-12-16'), week); // a Wednesday
  assert.deepEqual(weekDays('2026-12-13'), week); // the Sunday starts it
  assert.deepEqual(weekDays('2026-12-19'), week); // the Saturday ends it
  assert.deepEqual(weekDays('2026-12-31'), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  // the week is exactly the grid's row with the chosen day
  const grid = monthGrid('2026-12');
  for (let row = 0; row < 5; row++) {
    const days = grid.slice(row * 7, row * 7 + 7);
    for (const d of days) assert.deepEqual(weekDays(d), days);
  }
  const feb = monthDays('2026-02');
  assert.equal(feb.length, 28);
  assert.equal(feb[0], '2026-02-01');
  assert.equal(feb[27], '2026-02-28');
  assert.equal(monthDays('2028-02').length, 29);
  assert.equal(monthDays('2026-12').at(-1), '2026-12-31');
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

test('the list: the chosen day, the rest of its week, then the rest of the month, the newest first', () => {
  const byDay = new Map([
    ['2026-11-30', ['nov']], // the week of Dec 1 starts in November
    ['2026-12-01', ['d1']],
    ['2026-12-03', ['d3']],
    ['2026-12-10', ['d10']],
    ['2026-12-13', ['a', 'a2']],
    ['2026-12-15', ['b']],
    ['2026-12-17', []],
    ['2026-12-20', ['c']],
  ]);
  const days = (list: { day: string }[]) => list.map((s) => s.day);

  const wed = calendarList('2026-12-16', '2026-12', byDay); // nothing on the chosen day
  assert.deepEqual(wed.week, weekDays('2026-12-16'));
  assert.deepEqual(days(wed.top), ['2026-12-15', '2026-12-13']);
  assert.deepEqual(days(wed.rest), ['2026-12-20', '2026-12-10', '2026-12-03', '2026-12-01']);

  const sun = calendarList('2026-12-13', '2026-12', byDay); // the chosen day first, then its week, the newest first
  assert.deepEqual(days(sun.top), ['2026-12-13', '2026-12-15']);
  assert.deepEqual(sun.top[0].rows, ['a', 'a2']); // a day's own entries keep their order

  const thu = calendarList('2026-12-03', '2026-12', byDay); // its week has November 30: it goes up too
  assert.deepEqual(days(thu.top), ['2026-12-03', '2026-12-01', '2026-11-30']);
  assert.deepEqual(days(thu.rest), ['2026-12-20', '2026-12-15', '2026-12-13', '2026-12-10']);

  // another month swiped to: no week on top, its whole month
  assert.deepEqual(calendarList('2026-12-16', '2027-01', byDay), { week: null, top: [], rest: [] });
  assert.deepEqual(days(calendarList('2026-12-16', '2026-11', byDay).rest), ['2026-11-30']);
  // a week that is partly in the month on screen still goes up (the grid shows it)
  assert.deepEqual(days(calendarList('2026-12-03', '2026-11', byDay).top), ['2026-12-03', '2026-12-01', '2026-11-30']);
  assert.deepEqual(calendarList('2026-12-03', '2026-11', byDay).rest, []);
});
