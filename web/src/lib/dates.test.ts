// The calendar's date math. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, addMonths, formatDate, formatDay, formatMonth, formatRange, formatTime, formatWhen, monthGrid, monthOf, weekdayNames, weeksIn } from './dates.ts';

test('a month shows only the weeks it needs (no extra row of next month)', () => {
  assert.equal(weeksIn('2026-11'), 5); // starts on Sunday, 30 days
  assert.equal(weeksIn('2026-02'), 4); // starts on Sunday, 28 days: exactly 4 weeks
  assert.equal(weeksIn('2026-08'), 6); // starts on Saturday, 31 days
  assert.equal(weeksIn('2027-02'), 5);
});

test('the grid starts on Sunday and covers the whole month', () => {
  const grid = monthGrid('2026-11');
  assert.equal(grid[0], '2026-11-01');
  const aug = monthGrid('2026-08').slice(0, weeksIn('2026-08') * 7);
  assert.equal(aug[0], '2026-07-26'); // the Sunday before Saturday, Aug 1
  assert.ok(aug.includes('2026-08-31'));
  assert.equal(aug.at(-1), '2026-09-05');
});

test('moving between months and days, across the year', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(monthOf('2026-11-19'), '2026-11');
});

test('times show as AM / PM', () => {
  assert.equal(formatTime('14:30'), '2:30 PM');
  assert.equal(formatTime('00:05'), '12:05 AM');
  assert.equal(formatTime('12:00'), '12:00 PM');
});

test('month, day and weekday names for the calendar', () => {
  assert.equal(formatMonth('2026-11', 'en-US'), 'November');
  assert.equal(formatDay('2026-11-19', 'en-US'), 'Thursday, November 19');
  assert.equal(formatDate('2026-12-01', 'en-US'), 'December 1, 2026'); // the report's period: with the year
  assert.deepEqual(weekdayNames('en-US'), ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  assert.deepEqual(weekdayNames('ru-RU'), ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']);
});

test("the task's When block shows the day big: weekday, date, and the time when there is one", () => {
  assert.equal(formatWhen('2026-12-10', '09:00', 'ru-RU'), 'Четверг, 10 декабря, 9:00');
  assert.equal(formatWhen('2026-12-10', '', 'ru-RU'), 'Четверг, 10 декабря');
  // English puts a thin space before PM
  assert.equal(formatWhen('2026-12-10', '14:30', 'en-US').replace(/\s/g, ' '), 'Thursday, December 10, 2:30 PM');
});

test('a week as a calendar writes it, in the screen language (the list under the calendar)', () => {
  const ru = formatRange('2026-12-13', '2026-12-19', 'ru');
  assert.ok(ru.includes('13') && ru.includes('19 декабря') && !ru.includes('13 декабря'), ru); // "13–19 декабря"
  const cross = formatRange('2026-12-27', '2027-01-02', 'ru');
  assert.equal(cross, '27 декабря – 2 января'); // no years: they made the week's title two lines
  const en = formatRange('2026-12-13', '2026-12-19', 'en-US');
  assert.ok(en.startsWith('December 13') && en.includes('19'), en);
});
