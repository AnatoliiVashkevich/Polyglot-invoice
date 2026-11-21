// Money screen filters (owner, 2026-11-20): Received · Waiting · General expenses · Client expenses. Several can be on
// at once = all their rows together; none on = "All" (payments and expenses).
// No "@/" imports: tested with plain Node (money-filter.test.ts).

export type MoneyFilter = 'received' | 'waiting' | 'general' | 'clients';

/** The chips, in order, with their names (the Money page and the report window). */
export const MONEY_FILTERS: { key: MoneyFilter; label: string; title: string }[] = [
  { key: 'received', label: 'Received', title: 'Received' },
  { key: 'waiting', label: 'Waiting', title: 'Waiting for money' },
  { key: 'general', label: 'General expenses', title: 'General expenses' },
  { key: 'clients', label: 'Client expenses', title: 'Client expenses' },
];

type Entry = { type: string; date?: string; client_id?: string | null };

const fits = (e: Entry, f: MoneyFilter) =>
  f === 'received' ? e.type === 'payment' : f === 'general' ? e.type === 'expense' && !e.client_id : f === 'clients' ? e.type === 'expense' && !!e.client_id : false;

/** The list for a filter: everything = payments and expenses; Received = payments; General expenses = not linked to a
 *  client; Client expenses = bought for a client (owner, 2026-11-20); Waiting = the invoices still waiting for money
 *  (they are not in the period's list). */
export function filterMoney<T extends Entry>(entries: T[], waiting: T[], on: readonly MoneyFilter[]): T[] {
  if (!on.length) return entries;
  const rows = entries.filter((e) => on.some((f) => fits(e, f)));
  if (!on.includes('waiting')) return rows;
  if (!rows.length) return waiting; // only Waiting: late ones first, as the server sends them
  return [...rows, ...waiting].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

/** Tapping a chip turns only that one on or off. */
export const toggleFilter = (on: readonly MoneyFilter[], f: MoneyFilter): MoneyFilter[] =>
  on.includes(f) ? on.filter((x) => x !== f) : [...on, f];

/** For the report: "received,waiting" ("all" when none is on). */
export const filterParam = (on: readonly MoneyFilter[]) => (on.length ? on.join(',') : 'all');
