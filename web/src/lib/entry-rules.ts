// One entry = one job (docs/SPEC.md §2). What its money looks like, the due-date buttons, and how lists are made.
// There are no job statuses: only the money mark (none → waiting → paid). "Late" and "the day passed" are
// worked out on the fly. No "@/" imports: tested with plain Node (entry-rules.test.ts).
import { addDays } from './dates.ts';
import { parseMoney } from './expense-form.ts';
import { sum } from './money.ts';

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
 *  Scheduled clears the paid day and keeps the due day (it can be set with any status); Paid keeps the due day too. */
export function moneyPick(c: MoneyChoice, now: { due_date: string | null; paid_at: string | null }, today: string) {
  if (c === 'scheduled') return { due_date: now.due_date, paid_at: null }; // «Оплатить до» stays (owner, 2026-12-14)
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

/** The client's page: what they owe now (waiting) and what they paid in all. In dollars. With clientId, only the
 *  entries they pay for: a job at their place that another client pays for («Куда ехать») is in their history, but
 *  the money is the payer's. */
export function clientSums(
  entries: { money_status: MoneyStatus; amount: number; client_id?: string | null }[],
  clientId?: string,
): { owes: number; paid: number } {
  let owes = 0;
  let paid = 0;
  for (const e of entries) {
    if (clientId && e.client_id !== clientId) continue;
    const cents = Math.round((Number(e.amount) || 0) * 100);
    if (e.money_status === 'waiting') owes += cents;
    if (e.money_status === 'paid') paid += cents;
  }
  return { owes: owes / 100, paid: paid / 100 };
}

type Linked = { client_id: string | null; client_name: string; site_client_id?: string | null; site_client_name?: string };

/** «Куда ехать» on a client's own page (owner, 2026-12-10): a job at their place that another client pays for names
 *  the payer (via), and a job they pay for at another client's place names that client (at). null: neither. */
export function otherClient(e: Linked, pageClient: string): { via: string } | { at: string } | null {
  if (e.site_client_id && e.site_client_id === pageClient) return e.client_name ? { via: e.client_name } : null;
  if (e.client_id === pageClient && e.site_client_id && e.site_client_name) return { at: e.site_client_name };
  return null;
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

// ---------- 🔄 An entry saved on one screen shows on the others at once ----------
// Owner, 2026-12-13: «Оплачено» on the Money tab, and the Calendar showed the old mark for a while: "после того, как
// статус изменился в одном месте, в других местах его тоже менять сразу, не дожидаясь, пока человек перейдет на ту
// страницу". The server's answer to a change is the entry as it is now: lib/entries.ts passes it to the screens, each
// puts it in its lists at once, then asks the server again quietly (components/use-fresh.ts).

/** An entry saved (as the server answered) or deleted (its id). */
export type News<T> = { saved: T; deleted?: undefined } | { deleted: string; saved?: undefined };

/** The list with the news in it: the saved entry takes its old copy's place, joins the list when it belongs there
 *  now, or leaves it when it no longer does; a deleted one leaves. In `order` when given; the same list when the news
 *  is not about it. */
export function withNews<T extends { id: string }>(list: T[], news: News<T>, belongs: (e: T) => boolean, order?: (a: T, b: T) => number): T[] {
  const saved = news.saved;
  const id = saved ? saved.id : news.deleted;
  const had = list.some((e) => e.id === id);
  if (!saved || !belongs(saved)) return had ? list.filter((e) => e.id !== id) : list;
  const out = had ? list.map((e) => (e.id === id ? saved : e)) : [...list, saved];
  return order ? out.sort(order) : out;
}

type Loose = { id: string; entry_date: string; due_date: string | null; late: boolean; past: boolean };

/** The Calendar's loose ends with the news in them, as the server makes them (server/main.py attention): the day
 *  passed with no money marked (by the day), and money late (by the due date). */
export function looseWithNews<T extends Loose>(loose: { past: T[]; late: T[] }, news: News<T>): { past: T[]; late: T[] } {
  const past = withNews(loose.past, news, (e) => e.past, (a, b) => a.entry_date.localeCompare(b.entry_date));
  const late = withNews(loose.late, news, (e) => e.late, (a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  return past === loose.past && late === loose.late ? loose : { past, late };
}

type Owed = Loose & { money_status: MoneyStatus; amount: number; paid_at?: string | null };
type MoneyLists<T> = { owed: T[]; owed_total: number; late_total: number; paid: T[]; earned: number };

const owedOrder = (a: Owed, b: Owed) =>
  Number(!a.late) - Number(!b.late) || (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.entry_date.localeCompare(b.entry_date);

/** The Money tab with the news in it, as the server makes it (server/main.py money_screen): who owes (late first, then
 *  by the due date), the payments of the period start…end (newest first), and their sums. */
export function moneyWithNews<T extends Owed, M extends MoneyLists<T>>(data: M, news: News<T>, start: string, end: string): M {
  const inPeriod = (e: T) => !!e.paid_at && e.paid_at.slice(0, 10) >= start && e.paid_at.slice(0, 10) <= end;
  const owed = withNews(data.owed, news, (e) => e.money_status === 'waiting', owedOrder);
  const paid = withNews(data.paid, news, (e) => e.money_status === 'paid' && inPeriod(e), (a, b) => (b.paid_at ?? '').localeCompare(a.paid_at ?? ''));
  if (owed === data.owed && paid === data.paid) return data;
  const total = (rows: T[]) => sum(rows.map((e) => e.amount));
  return { ...data, owed, paid, owed_total: total(owed), late_total: total(owed.filter((e) => e.late)), earned: total(paid) } as M;
}

/** The Money tab's «Мне должны» (owner, 2026-12-13: "сколько, допустим, клиентов должно… Сколько из них там
 *  просрочено"): how many clients owe and how many of them are late. A debt without a client counts on its own. */
export function debtorCounts(owed: { id: string; client_id: string | null; late: boolean }[]): { clients: number; late: number } {
  const all = new Set<string>();
  const late = new Set<string>();
  for (const e of owed) {
    const who = e.client_id || `entry:${e.id}`;
    all.add(who);
    if (e.late) late.add(who);
  }
  return { clients: all.size, late: late.size };
}

/** «📨 Напомнить» on a debt (the Money tab): the client's debts with the same status (late, or not yet) go in one
 *  message, this one first (owner, 2026-12-13: "если у клиента несколько долгов, с одинаковым статусом, наверное,
 *  можно… вставлять"). A debt without a client goes alone; the client's debts without an amount stay out. */
export function remindTogether<T extends EntryMoney & { id: string; client_id: string | null }>(owed: T[], debt: T, today: string): T[] {
  if (!debt.client_id) return [debt];
  const look = moneyLook(debt, today);
  const same = (e: T) => e.id !== debt.id && e.client_id === debt.client_id && Number(e.amount) > 0 && moneyLook(e, today) === look;
  return [debt, ...owed.filter(same)];
}
