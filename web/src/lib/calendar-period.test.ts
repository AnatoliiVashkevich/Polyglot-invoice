// The list under the calendar: the month in its order, the chosen day's week framed; the filter. Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calendarList, monthDays, passesFilter, weekDays, weekRow } from './calendar-period.ts';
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

test("the list: the month in its order from the 1st, the chosen day's week framed in its place", () => {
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

  // nothing moved: before the week, the week, after it ("Путаешься из-за того, что даты идут не по порядку")
  const wed = calendarList('2026-12-16', '2026-12', byDay);
  assert.deepEqual(wed.week, weekDays('2026-12-16'));
  assert.deepEqual(days(wed.before), ['2026-12-01', '2026-12-03', '2026-12-10']);
  assert.deepEqual(days(wed.inWeek), ['2026-12-13', '2026-12-15', '2026-12-16']); // the chosen day with nothing: there
  assert.deepEqual(wed.inWeek[2].rows, []); // (the list comes up to it); another empty day is not
  assert.deepEqual(days(wed.after), ['2026-12-20']);

  const sun = calendarList('2026-12-13', '2026-12', byDay);
  assert.deepEqual(days(sun.inWeek), ['2026-12-13', '2026-12-15']);
  assert.deepEqual(sun.inWeek[0].rows, ['a', 'a2']); // a day's own entries keep their order

  const thu = calendarList('2026-12-03', '2026-12', byDay); // its week has November 30: framed with it
  assert.deepEqual(days(thu.before), []);
  assert.deepEqual(days(thu.inWeek), ['2026-11-30', '2026-12-01', '2026-12-03']);
  assert.deepEqual(days(thu.after), ['2026-12-10', '2026-12-13', '2026-12-15', '2026-12-20']);

  // another month swiped to: no frame, its whole month in order
  assert.deepEqual(calendarList('2026-12-16', '2027-01', byDay), { week: null, before: [], inWeek: [], after: [] });
  assert.deepEqual(days(calendarList('2026-12-16', '2026-11', byDay).before), ['2026-11-30']);
  // a week that is partly in the month on screen is framed there too (the grid shows it)
  const nov = calendarList('2026-12-03', '2026-11', byDay);
  assert.deepEqual(days(nov.inWeek), ['2026-11-30', '2026-12-01', '2026-12-03']);
  assert.deepEqual([nov.before, nov.after], [[], []]);
});

test('the framed row of the grid: the row with the chosen day, or none when the month on screen does not show it', () => {
  assert.equal(weekRow('2026-12-01', '2026-12'), 0); // December 2026 starts on a Tuesday: Nov 29 – Dec 5
  assert.equal(weekRow('2026-11-30', '2026-12'), 0); // the last month's day in the first row
  assert.equal(weekRow('2026-12-14', '2026-12'), 2);
  assert.equal(weekRow('2026-12-31', '2026-12'), 4);
  assert.equal(weekRow('2027-01-02', '2026-12'), 4); // the next month's day in the last row
  assert.equal(weekRow('2027-01-03', '2026-12'), -1); // a 6th row is not drawn: December needs 5
  assert.equal(weekRow('2026-12-31', '2027-01'), 0);
  assert.equal(weekRow('2026-12-14', '2027-01'), -1);
});
