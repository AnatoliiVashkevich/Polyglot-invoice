// Day · Week · Month under the calendar (product-decisions.md §5c): which days the list shows, and a short summary
// of that period. No "@/" imports: tested with plain Node (calendar-range.test.ts).

export type RangeView = 'day' | 'week' | 'month';

type Dated = { date: string; kind: string; status: string; amount?: number; clientName?: string };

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

type Ranked = Dated & { time?: string; dueDate?: string };

/** ⚠️ Needs action (§5c): something the user still has to do. A task for today or earlier that isn't done; an invoice
 *  not sent or not paid; an estimate not sent. Future tasks, notes, done tasks, paid invoices and sent estimates: no. */
export function needsAction(it: Ranked, today: string): boolean {
  if (it.kind === 'task') return it.status !== 'done' && it.date <= today;
  if (it.kind === 'invoice') return it.status === 'created' || it.status === 'requested';
  if (it.kind === 'estimate') return it.status === 'created';
  return false;
}

/** Why it needs action, shown on its row in orange (§5c); '' when nothing is needed. English: the screen translates. */
export function actionReason(it: Ranked, today: string): string {
  if (!needsAction(it, today)) return '';
  if (it.status === 'created' && (it.kind === 'invoice' || it.kind === 'estimate')) return 'Not sent yet';
  if (it.kind === 'invoice') return it.dueDate && it.dueDate < today ? 'Payment is late' : 'Waiting for money';
  return it.date < today ? 'Not marked done' : 'To do today';
}

/** The calendar's filters (§5c): the kind chips (Tasks, Estimates, Invoices, Notes, Unpaid, Expenses; several at once
 *  = any of them; none = everything; Unpaid narrows Invoices to the unpaid ones) AND, on its own, ⚠️ Needs action ("Needs action + Invoices" = invoices still to
 *  send or to get paid). */
export function passesFilters(it: Ranked, kinds: readonly string[], action: boolean, today: string): boolean {
  if (action && !needsAction(it, today)) return false;
  if (!kinds.length) return true;
  // WEB VERSION (owner, 2026-12-02): Unpaid NARROWS Invoices — "Invoices + Unpaid" showed paid invoices too
  const unpaidOnly = kinds.includes('unpaid');
  const isUnpaid = it.kind === 'invoice' && it.status === 'requested';
  const kindChips = kinds.filter((k) => k !== 'unpaid');
  if (unpaidOnly && isUnpaid) return true; // unpaid invoices always pass when Unpaid is on
  return kindChips.some((k) => {
    // expenses apart (owner, 2026-11-20): general business = no client; client = bought for a client's job
    if (k === 'expense_general') return it.kind === 'expense' && !it.clientName;
    if (k === 'expense_client') return it.kind === 'expense' && !!it.clientName;
    if (k === 'invoice' && unpaidOnly) return false; // only the unpaid ones (above)
    return it.kind === k;
  });
}

/** Tapping a kind chip turns it on or off; the others stay as they are. */
export const toggleKind = <T extends string>(kinds: readonly T[], k: T): T[] =>
  kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k];

/** Important first (§5c): 0 an overdue invoice · 1 waiting for money · 2 not sent · 3 a task to do (today or late) ·
 *  4 nothing to do yet (future tasks, notes) · 5 finished (done, paid, sent). */
export function importance(it: Ranked, today: string): number {
  if (it.kind === 'invoice' && it.status === 'requested') return it.dueDate && it.dueDate < today ? 0 : 1;
  if ((it.kind === 'invoice' || it.kind === 'estimate') && it.status === 'created') return 2;
  if (it.kind === 'task' && it.status !== 'done') return it.date <= today ? 3 : 4;
  if (it.kind === 'note' || it.kind === 'expense') return 4;
  return 5;
}

/** A day's list: important first, then by time (no time last). */
export function byImportance<T extends Ranked>(today: string): (a: T, b: T) => number {
  return (a, b) => importance(a, today) - importance(b, today) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99');
}

export type RangeSummary = {
  invoices: number;
  total: number;
  notSent: number;
  waiting: number;
  estimates: number;
  tasks: number;
  spent: number; // expenses in the period
};

/** "3 invoices · $1,900 · 1 not sent · 1 waiting · 2 estimates · 4 tasks" — the numbers for the period. */
export function rangeSummary(items: Dated[]): RangeSummary {
  const s: RangeSummary = { invoices: 0, total: 0, notSent: 0, waiting: 0, estimates: 0, tasks: 0, spent: 0 };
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
    else if (it.kind === 'expense') s.spent += it.amount ?? 0;
  }
  s.total = Math.round(s.total * 100) / 100;
  s.spent = Math.round(s.spent * 100) / 100;
  return s;
}
