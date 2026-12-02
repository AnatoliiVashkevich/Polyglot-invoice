// WEB VERSION (owner, 2026-12-02): the time a NEW task starts with.
//   today      → the next half-hour from now (3:20 PM → 3:30 PM, 3:30 PM → 4:00 PM), so the time is never in the past
//   other days → 9:00 AM, as before
// Late in the evening it never jumps to the next day: it stops at 11:55 PM.
// No "@/" imports: tested with plain Node.
import { isoDate } from './dates.ts';

export const MORNING = '09:00';

const pad = (n: number) => String(n).padStart(2, '0');

/** "HH:MM" for a new task on `date` ("YYYY-MM-DD"), counted from `now`. */
export function defaultTime(date: string, now: Date): string {
  if (date !== isoDate(now)) return MORNING;
  const next = (Math.floor((now.getHours() * 60 + now.getMinutes()) / 30) + 1) * 30;
  if (next >= 24 * 60) return '23:55';
  return `${pad(Math.floor(next / 60))}:${pad(next % 60)}`;
}
