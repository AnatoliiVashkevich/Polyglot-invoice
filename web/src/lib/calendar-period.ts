// The list under the calendar (owner, 2026-12-13: "Я не могу за весь месяц записи посмотреть внизу"; 2026-12-14:
// "Путаешься из-за того, что даты идут не по порядку… отображать записи по порядку… при выборе дня выделять…
// рамочкой неделю… и день отдельно подсвечивать"; the picture was approved): the month's days in their order, from the
// 1st, nothing moved. The chosen day's week is framed in its place, in the grid and in the list, and the day itself is
// highlighted; a tap on a day brings it up (app/(tabs)/index.tsx). No «День | Неделя | Месяц» switch ("Убрать нахрен
// эти фильтры и просто по дню определять неделю").
// The filter: "Требует внимания" = every task not closed, the other = closed (paid or no charge): "сделать всего 2
// статуса". The filter changes the calendar's bars too.
// No "@/" imports: tested with plain Node (calendar-period.test.ts).
import { addDays, monthGrid, parseIso, weeksIn } from './dates.ts';
import type { MoneyStatus } from './entry-rules.ts';

export type CalendarFilter = '' | 'open' | 'closed'; // '' = everything

/** The chosen day's week: the calendar's row with that day ("в какой строке выбран день, ту неделю мы отображаем"),
 *  Sunday to Saturday like the grid. */
export function weekDays(day: string): string[] {
  const sunday = addDays(day, -parseIso(day).getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
}

/** Every day of a month ("2026-12"). */
export function monthDays(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** "Требует внимания": not closed (scheduled, the day passed, waiting, late). Closed: paid, or no charge. */
export const passesFilter = (e: { money_status: MoneyStatus }, filter: CalendarFilter): boolean =>
  !filter || (e.money_status === 'paid') === (filter === 'closed');

export type DaySection<T> = { day: string; rows: T[] };

/** The list, the month's days in their order, only those that have something. `week`: the chosen day's week, framed;
 *  null when it is not in the month on screen (another month swiped to): then `before` is the whole month. `inWeek`:
 *  its days in the next or last month too (the grid shows them), and the chosen day even with nothing on it, so the
 *  list can come up to it. A day's own entries keep their order (by the time). */
export function calendarList<T>(
  day: string,
  month: string,
  byDay: Map<string, T[]>,
): { week: string[] | null; before: DaySection<T>[]; inWeek: DaySection<T>[]; after: DaySection<T>[] } {
  const has = (d: string) => (byDay.get(d) ?? []).length > 0;
  const section = (d: string): DaySection<T> => ({ day: d, rows: byDay.get(d) ?? [] });
  const days = monthDays(month).filter(has);
  const week = weekDays(day);
  if (weekRow(day, month) < 0) return { week: null, before: days.map(section), inWeek: [], after: [] };
  return {
    week,
    before: days.filter((d) => d < week[0]).map(section),
    inWeek: week.filter((d) => d === day || has(d)).map(section),
    after: days.filter((d) => d > week[6]).map(section),
  };
}

/** The grid's row with the chosen day's week (0 = the first), framed; -1 when the month on screen does not show it. */
export function weekRow(day: string, month: string): number {
  const at = monthGrid(month).slice(0, weeksIn(month) * 7).indexOf(day);
  return at < 0 ? -1 : Math.floor(at / 7);
}
