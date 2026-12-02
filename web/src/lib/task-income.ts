// WEB VERSION (owner, 2026-12-03): money for a task finished without an invoice — "Did the client pay?" Yes / Later /
// No payment, then "How much?". Behind it the app makes a quiet invoice linked to the task (paid, or waiting), so the
// income is counted once, in the same place as every other payment. No "@/" imports: tested with plain Node.

type Line = { text: string; qty: number; price: number; kind?: string } & Record<string, unknown>;

const cents = (x: number) => Math.round(x * 100);

/** The sum of the priced work (what "How much?" starts with); 0 = no prices, the person types it. */
export const pricedTotal = (lines: Line[]) => lines.reduce((s, l) => s + cents(Number(l.qty || 1) * Number(l.price || 0)), 0) / 100;

/** The quiet invoice's lines: the work itself when its prices make this amount, else one line "the task" × amount. */
export function incomeLines(done: Line[], amount: number, title: string): Line[] {
  const priced = done.filter((l) => Number(l.price) > 0);
  if (priced.length && cents(pricedTotal(priced)) === cents(amount)) return priced.map((l) => ({ ...l, kind: l.kind ?? 'work' }));
  const what = done.map((l) => l.text.trim()).filter(Boolean).join(', ') || title.trim() || 'Work';
  return [{ text: what.slice(0, 500), qty: 1, price: amount, kind: 'work' }];
}

/** A typed amount → a number, or null when it isn't a real amount ("", "abc", 0, negative). */
export function amountOf(text: string): number | null {
  const n = Number(String(text).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** "Is this payment already in one of these?" — the client's invoices of the last 60 days not linked to any job yet,
 *  newest first (owner, 2026-12-03: pick one to link it to the task instead of counting the money twice). */
export function unlinkedInvoices<T extends { kind: string; from_item_id?: string | null; date: string; id: string }>(
  items: T[],
  today: string,
  taskId: string,
  linkedIds: string[] = [],
): T[] {
  const since = new Date(`${today}T00:00:00`);
  since.setDate(since.getDate() - 60);
  const from = since.toISOString().slice(0, 10);
  const taken = new Set(linkedIds);
  return items
    .filter((i) => i.kind === 'invoice' && !i.from_item_id && i.id !== taskId && !taken.has(i.id) && i.date >= from)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
}
