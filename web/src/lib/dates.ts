// Calendar dates as plain "YYYY-MM-DD" strings in the phone's local time (no time-zone surprises).

export const pad = (n: number) => String(n).padStart(2, '0');

export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayIso = () => isoDate(new Date());

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const addDays = (iso: string, days: number) => {
  const d = parseIso(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
};

/** Month key "YYYY-MM" shifted by n months. */
export function addMonths(monthKey: string, n: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export const monthOf = (iso: string) => iso.slice(0, 7);

/** The 42 days (6 weeks, Sunday first) shown for a month. */
export function monthGrid(monthKey: string): string[] {
  const first = parseIso(`${monthKey}-01`);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return isoDate(d);
  });
}

/** How many week rows a month needs (4, 5 or 6), like the iPhone calendar: no extra row of next month. */
export function weeksIn(monthKey: string): number {
  const first = parseIso(`${monthKey}-01`);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return Math.ceil((first.getDay() + daysInMonth) / 7);
}

export function formatMonth(monthKey: string, locale: string) {
  return parseIso(`${monthKey}-01`).toLocaleDateString(locale, { month: 'long' });
}

export function formatDay(iso: string, locale: string) {
  return capitalize(parseIso(iso).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' }));
}

/** A day with its year, for a period that can cross one: "December 1, 2026", "1 декабря 2026 г.". */
export function formatDate(iso: string, locale: string) {
  return parseIso(iso).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Short weekday names, Sunday first. */
/** The calendar's header, Sunday first: "Sun Mon …", "Вс Пн …". Not one letter: the Russian В would be both Sunday and Tuesday. */
export function weekdayNames(locale: string) {
  return Array.from({ length: 7 }, (_, i) =>
    capitalize(new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }).replace(/\.$/, '')),
  );
}

/** "14:30" -> "2:30 PM" */
export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Dec 3" in the screen's language. */
export function formatShort(iso: string, locale: string) {
  return parseIso(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

/** Two days in the screen's language, as a calendar writes a week: "13–19 декабря", "December 13 – 19",
 *  "27 декабря – 2 января" (no years: the browser adds them when the week crosses the new year, and the week's title
 *  then took two lines). */
export function formatRange(from: string, to: string, locale: string) {
  const f = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric' });
  const a = parseIso(from);
  const b = parseIso(to);
  const sameYear = a.getFullYear() === b.getFullYear();
  return sameYear && typeof f.formatRange === 'function' ? f.formatRange(a, b) : `${f.format(a)} – ${f.format(b)}`;
}

/** "14:30" → "2:30 PM" in English, "14:30" in Russian: the clock the screen's language uses. */
export function formatClock(hhmm: string, locale: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
}

/** The task's day, big on its "When" block: "Четверг, 10 декабря, 9:00", "Thursday, December 10, 9:00 AM"; no time, no clock. */
export function formatWhen(iso: string, hhmm: string, locale: string) {
  return hhmm ? `${formatDay(iso, locale)}, ${formatClock(hhmm, locale)}` : formatDay(iso, locale);
}

/** The first letter as a capital ("декабрь 2026 г." → "Декабрь 2026 г."; a CSS capitalize would make "Г."). */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
