// The list under the calendar (owner, 2026-12-13): "Неделя, месяц… Я не могу за весь месяц записи посмотреть внизу";
// "День, неделя, месяц, статус". Which days it shows, and its filter: "Требует внимания" = every task not closed,
// the other = closed (paid or no charge): "сделать всего 2 статуса". The filter changes the calendar's bars too.
// No "@/" imports: tested with plain Node (calendar-period.test.ts).
import { addDays, parseIso } from './dates.ts';
import type { MoneyStatus } from './entry-rules.ts';

export type CalendarPeriod = 'day' | 'week' | 'month';
export type CalendarFilter = '' | 'open' | 'closed'; // '' = everything

/** The days the list shows: the chosen day; its week, the calendar's row with that day ("в какой строке выбран
 *  день, ту неделю мы отображаем": Sunday to Saturday, like the grid); or the month on screen. */
export function periodDays(period: CalendarPeriod, day: string, month: string): string[] {
  if (period === 'day') return [day];
  if (period === 'week') {
    const sunday = addDays(day, -parseIso(day).getDay());
    return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
  }
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** "Требует внимания": not closed (scheduled, the day passed, waiting, late). Closed: paid, or no charge. */
export const passesFilter = (e: { money_status: MoneyStatus }, filter: CalendarFilter): boolean =>
  !filter || (e.money_status === 'paid') === (filter === 'closed');

/** The list of a period: only the days that have something, in date order. */
export function periodSections<T>(days: string[], byDay: Map<string, T[]>): { day: string; rows: T[] }[] {
  return days.filter((d) => (byDay.get(d) ?? []).length > 0).map((d) => ({ day: d, rows: byDay.get(d) ?? [] }));
}
