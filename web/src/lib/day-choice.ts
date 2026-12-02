// WEB VERSION (owner, 2026-12-02): the quick day buttons — Today · Yesterday · Another day — for when a client paid
// and for an invoice's date. People mark payments later (e.g. at the end of the week, checking their texts), and
// the date picker alone went unnoticed: invoices paid yesterday were saved as paid today.
// No "@/" imports: tested with plain Node.
import { addDays } from './dates.ts';

export type DayChoice = 'today' | 'yesterday' | 'other';

/** Which quick button a date matches ('' = none chosen yet). */
export function dayChoice(date: string, today: string): DayChoice | '' {
  if (!date) return '';
  if (date === today) return 'today';
  if (date === addDays(today, -1)) return 'yesterday';
  return 'other';
}

/** The date a quick button stands for (Another day keeps the date shown, or yesterday's if none). */
export function dateFor(choice: DayChoice, today: string, current: string): string {
  if (choice === 'today') return today;
  if (choice === 'yesterday') return addDays(today, -1);
  return current && current !== today ? current : addDays(today, -1);
}
