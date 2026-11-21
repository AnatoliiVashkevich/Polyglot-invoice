// Day · Week · Month under the calendar (product-decisions.md §5c): which days the list shows, and a short summary
// of that period. No "@/" imports: tested with plain Node (calendar-range.test.ts).

export type RangeView = 'day' | 'week' | 'month';

type Dated = { date: string; kind: string; status: string; amount?: number };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** The days the list shows: the picked day; its week (Sunday to Saturday, like the grid); or the month on screen. */
export function rangeDays(view: RangeView, day: string, month: string): string[] {
  if (view === 'day') return [day];
  const days: string[] = [];
  if (view === 'week') {
    const start = parse(day);
    start.setDate(start.getDate() - start.getDay());
    for (let i = 0; i < 7; i++) days.push(iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
    return days;
  }
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  for (let i = 1; i <= count; i++) days.push(iso(new Date(y, m - 1, i)));
  return days;
}

/** The list for a period: only days that have something, in date order. */
export function groupByDay<T extends Dated>(days: string[], byDay: Map<string, T[]>): { day: string; data: T[] }[] {
  return days.filter((d) => (byDay.get(d) ?? []).length).map((d) => ({ day: d, data: byDay.get(d) ?? [] }));
}

export type RangeSummary = { invoices: number; total: number; notSent: number; waiting: number; estimates: number; tasks: number };

/** "3 invoices · $1,900 · 1 not sent · 1 waiting · 2 estimates · 4 tasks" — the numbers for the period. */
export function rangeSummary(items: Dated[]): RangeSummary {
  const s: RangeSummary = { invoices: 0, total: 0, notSent: 0, waiting: 0, estimates: 0, tasks: 0 };
  for (const it of items) {
    if (it.kind === 'invoice') {
      s.invoices++;
      s.total += it.amount ?? 0;
      if (it.status === 'created') s.notSent++;
      if (it.status === 'requested') s.waiting++;
    } else if (it.kind === 'estimate') {
      s.estimates++;
      if (it.status === 'created') s.notSent++;
    } else if (it.kind === 'task') s.tasks++;
  }
  s.total = Math.round(s.total * 100) / 100;
  return s;
}
