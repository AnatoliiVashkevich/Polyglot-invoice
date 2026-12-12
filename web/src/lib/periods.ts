// The Money screen's periods (product-decisions.md §10): This month · Last month · This quarter · This year.
// No "@/" imports: tested with plain Node (periods.test.ts).

export type PeriodKey = 'month' | 'lastMonth' | 'quarter' | 'year';

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'month', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'quarter', label: 'This quarter' },
  { key: 'year', label: 'This year' },
];

/** The Expenses list opens on this year (owner, 2026-12-10: receipts with old dates were saved, but "This month" hid
 *  them: "Год а не мес"). The Money screen keeps its own start. */
export const EXPENSES_PERIOD: PeriodKey = 'year';
/** The Money screen opens on this month. */
export const MONEY_PERIOD: PeriodKey = 'month';

const iso = (y: number, m: number, d: number) => {
  const x = new Date(y, m, d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** The first and last day of the period that holds `today` ("2026-11-20"). */
export function periodRange(key: PeriodKey, today: string): { start: string; end: string } {
  const [y, m1] = today.split('-').map(Number);
  const m = m1 - 1;
  if (key === 'lastMonth') return { start: iso(y, m - 1, 1), end: iso(y, m, 0) };
  if (key === 'quarter') {
    const q = Math.floor(m / 3) * 3;
    return { start: iso(y, q, 1), end: iso(y, q + 3, 0) };
  }
  if (key === 'year') return { start: iso(y, 0, 1), end: iso(y, 12, 0) };
  return { start: iso(y, m, 1), end: iso(y, m + 1, 0) };
}
