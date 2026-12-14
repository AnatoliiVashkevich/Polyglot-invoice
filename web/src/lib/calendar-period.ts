// The list under the calendar (owner, 2026-12-13: "Я не могу за весь месяц записи посмотреть внизу"; 2026-12-14: "по
// дню определять неделю. И, соответственно, отображать день, неделю и дальше списком весь месяц"): on top the chosen
// day's week, the day itself first; below, the month's other days. The newest first ("в обратном порядке от более
// новых к более старым"): a month planned ahead would push this week down. No «День | Неделя | Месяц» switch any more
// ("Убрать нахрен эти фильтры и просто по дню определять неделю").
// The filter: "Требует внимания" = every task not closed, the other = closed (paid or no charge): "сделать всего 2
// статуса". The filter changes the calendar's bars too.
// No "@/" imports: tested with plain Node (calendar-period.test.ts).
import { addDays, parseIso } from './dates.ts';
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

/** The list, only the days that have something. `top`: the chosen day's week, the day itself first, then the newest
 *  first (its days in the next or last month too: the grid shows them). `rest`: the month's other days, the newest
 *  first. `week` is null when the chosen day's week is not in the month on screen (another month swiped to): then
 *  `rest` is the whole month. A day's own entries keep their order (by the time). */
export function calendarList<T>(
  day: string,
  month: string,
  byDay: Map<string, T[]>,
): { week: string[] | null; top: DaySection<T>[]; rest: DaySection<T>[] } {
  const has = (d: string) => (byDay.get(d) ?? []).length > 0;
  const section = (d: string): DaySection<T> => ({ day: d, rows: byDay.get(d) ?? [] });
  const newest = monthDays(month).reverse();
  const week = weekDays(day);
  if (!week.some((d) => d.startsWith(`${month}-`))) return { week: null, top: [], rest: newest.filter(has).map(section) };
  const top = [day, ...week.filter((d) => d !== day).reverse()].filter(has).map(section);
  const rest = newest.filter((d) => !week.includes(d) && has(d)).map(section);
  return { week, top, rest };
}
