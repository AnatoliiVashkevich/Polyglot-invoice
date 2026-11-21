// Money screen: tapping Received / Waiting / Expenses filters the list (owner, 2026-11-20); tap again = everything.
// No "@/" imports: tested with plain Node (money-filter.test.ts).

export type MoneyFilter = 'all' | 'received' | 'waiting' | 'general' | 'clients';

type Entry = { type: string; client_id?: string | null };

/** The list for a filter: everything = payments and expenses; Received = payments; General expenses = not linked to a
 *  client; Client expenses = bought for a client (owner, 2026-11-20); Waiting = the invoices still waiting for money
 *  (they are not in the period's list). */
export function filterMoney<T extends Entry>(entries: T[], waiting: T[], filter: MoneyFilter): T[] {
  if (filter === 'waiting') return waiting;
  if (filter === 'received') return entries.filter((e) => e.type === 'payment');
  if (filter === 'general') return entries.filter((e) => e.type === 'expense' && !e.client_id);
  if (filter === 'clients') return entries.filter((e) => e.type === 'expense' && !!e.client_id);
  return entries;
}

/** Tapping the filter that is on turns it off. */
export const toggleFilter = (now: MoneyFilter, tapped: MoneyFilter): MoneyFilter => (now === tapped ? 'all' : tapped);
