// One entry = one job (docs/SPEC.md §2). What its money looks like, the due-date buttons, and how lists are made.
// There are no job statuses: only the money mark (none → waiting → paid). "Late" and "the day passed" are
// worked out on the fly. No "@/" imports: tested with plain Node (entry-rules.test.ts).
import { addDays } from './dates.ts';
import { parseMoney } from './expense-form.ts';

export type MoneyStatus = 'none' | 'waiting' | 'paid';

export type EntryMoney = {
  money_status: MoneyStatus;
  amount: number;
  entry_date: string;
  due_date: string | null;
  paid_at?: string | null;
};

/**
 * past    the day passed and no money is marked ("The date passed. Were you there?")
 * none    no money marked yet, the day is today or later
 * waiting waiting for the money, the due date has not passed
 * late    waiting, and the due date passed: a debt (red)
 * paid    paid
 * free    closed with no money ("No charge" = paid, $0)
 */
export type MoneyLook = 'past' | 'none' | 'waiting' | 'late' | 'paid' | 'free';

export function moneyLook(e: EntryMoney, today: string): MoneyLook {
  if (e.money_status === 'paid') return Number(e.amount) > 0 ? 'paid' : 'free';
  if (e.money_status === 'waiting') return e.due_date && e.due_date < today ? 'late' : 'waiting';
  return e.entry_date < today ? 'past' : 'none';
}

/** How many days a debt is late (0 when it is not). */
export function daysLate(due: string | null | undefined, today: string): number {
  if (!due || due >= today) return 0;
  const ms = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)) -
    Date.UTC(+due.slice(0, 4), +due.slice(5, 7) - 1, +due.slice(8, 10));
  return Math.round(ms / 86_400_000);
}

/** "Waiting for payment" asks by when: today · in a week · another day. */
export type DueChoice = 'today' | 'week' | 'other';

export function dueChoiceOf(due: string | null | undefined, today: string): DueChoice | '' {
  if (!due) return '';
  if (due === today) return 'today';
  if (due === addDays(today, 7)) return 'week';
  return 'other';
}

export function dueFor(choice: DueChoice, today: string, current?: string | null): string {
  if (choice === 'today') return today;
  if (choice === 'week') return addDays(today, 7);
  return current && current !== today && current !== addDays(today, 7) ? current : addDays(today, 14);
}

/** The entry's status menu (owner, 2026-12-09): Scheduled (the default: nothing about money yet) · Waiting for
 *  payment · Paid. No charge is Claude's addition: closed without money, saved as paid with $0. */
export type MoneyChoice = 'scheduled' | 'waiting' | 'paid' | 'free';

/** What the status menu shows for a saved entry. */
export function moneyChoiceOf(e: { money_status: MoneyStatus; amount: number | string }): MoneyChoice {
  if (e.money_status === 'waiting') return 'waiting';
  if (e.money_status === 'paid') return Number(e.amount) > 0 ? 'paid' : 'free';
  return 'scheduled';
}

/** The server's mark for a choice (No charge is paid, with $0). */
export const statusOf = (c: MoneyChoice): MoneyStatus => (c === 'scheduled' ? 'none' : c === 'waiting' ? 'waiting' : 'paid');

/** The days after a pick: Waiting starts with "pay by today", Paid with "paid today"; a day already set is kept.
 *  Scheduled clears both; Paid keeps the due day (an invoice still prints it). */
export function moneyPick(c: MoneyChoice, now: { due_date: string | null; paid_at: string | null }, today: string) {
  if (c === 'scheduled') return { due_date: null, paid_at: null };
  if (c === 'waiting') return { due_date: now.due_date || today, paid_at: null };
  return { due_date: now.due_date, paid_at: now.paid_at || today };
}

/** Why the entry can't be saved yet ('' = it can): the amount must be a number, and Paid needs an amount (a job
 *  done for free is "No charge"). Waiting with $0 is allowed: the Money screen then asks "Amount?". */
export function entryProblem(c: MoneyChoice, amountText: string, hasSheet: boolean): '' | 'amount' | 'paid-amount' {
  const amount = parseAmount(amountText);
  if (amount === null) return 'amount';
  if (c === 'paid' && !amount && !hasSheet) return 'paid-amount';
  return '';
}

type Listed = { id: string; entry_date: string; entry_time?: string; created_at?: string };

/** The entries of each day, in the day's order (the time; no time = after the timed ones). */
export function byDay<T extends Listed>(entries: T[]): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const e of [...entries].sort(dayOrder)) {
    const list = days.get(e.entry_date) ?? [];
    list.push(e);
    days.set(e.entry_date, list);
  }
  return days;
}

export function dayOrder(a: Listed, b: Listed): number {
  return (
    a.entry_date.localeCompare(b.entry_date) ||
    (a.entry_time || '99:99').localeCompare(b.entry_time || '99:99') ||
    (a.created_at ?? '').localeCompare(b.created_at ?? '')
  );
}

/** Newest first (the client's history). */
export const newestFirst = <T extends Listed>(entries: T[]): T[] => [...entries].sort((a, b) => dayOrder(b, a));

/** The client's page: what they owe now (waiting) and what they paid in all. In dollars. */
export function clientSums(entries: { money_status: MoneyStatus; amount: number }[]): { owes: number; paid: number } {
  let owes = 0;
  let paid = 0;
  for (const e of entries) {
    const cents = Math.round((Number(e.amount) || 0) * 100);
    if (e.money_status === 'waiting') owes += cents;
    if (e.money_status === 'paid') paid += cents;
  }
  return { owes: owes / 100, paid: paid / 100 };
}

/** The first line of the description, short, for one-line rows ('' when there is none). A list's "- " is left out:
 *  "✨ Tidy up" writes several jobs one a line, each with "- " (owner, 2026-12-12). */
export function shortText(text: string | null | undefined, max = 60): string {
  const line = (text ?? '').trim().split('\n')[0].trim().replace(/^[-•*]\s+/, '');
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** The first day of the month before and the last day of the month after (the calendar loads 3 months at once). */
export function threeMonthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: iso(new Date(y, m - 2, 1)), end: iso(new Date(y, m + 1, 0)) };
}

/** The amount field: empty or 0 → 0; "$86.43", "1,234.50" → the number; null when it isn't a sum of money. */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[$\s]/g, '');
  if (!s || /^0+([.,]0*)?$/.test(s)) return 0;
  return parseMoney(s);
}
