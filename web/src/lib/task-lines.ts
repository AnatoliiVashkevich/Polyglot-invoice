// WEB VERSION (owner, 2026-12-01): a task has lines like an invoice — kind, work, qty × price — but the price is
// optional (a task is not a bill). A line with a price becomes a card (server), and "Create invoice" from the task
// starts with these lines. No "@/" imports: tested with plain Node.
import { parseAmount, type Line, type LineKind } from './invoice-math.ts';

export type TaskRow = { key: string; text: string; qty: string; price: string; kind: LineKind; cost?: number; notDone?: boolean };

let n = 0;
export const newRowKey = () => `r${Date.now()}-${n++}`;
export const emptyRow = (): TaskRow => ({ key: newRowKey(), text: '', qty: '1', price: '', kind: 'work' });

/** A saved task → its rows: its lines, or (an older task) its title as one line without a price. */
export function rowsFromTask(lines: Line[] | undefined, title: string): TaskRow[] {
  const rows = (lines ?? [])
    .filter((l) => l.kind !== 'discount' && (l.text ?? '').trim())
    .map((l) => ({
      key: newRowKey(),
      text: l.text,
      qty: String(l.qty ?? 1),
      price: Number(l.price) > 0 ? String(l.price) : '',
      kind: l.kind ?? 'work',
      cost: l.cost,
      ...(l.done === false ? { notDone: true } : {}), // not done when the job was finished (owner, 2026-12-03)
    }));
  if (rows.length) return rows;
  return title.trim() ? [{ ...emptyRow(), text: title.trim() }] : [emptyRow()];
}

/** The rows to save: only rows with words; no price = 0; a Product picked from a card keeps its purchase price. */
export function linesFromRows(rows: TaskRow[]): Line[] {
  return rows
    .filter((r) => r.text.trim())
    .map((r) => {
      const qty = r.qty.trim() ? parseAmount(r.qty) : 1;
      const price = r.price.trim() ? parseAmount(r.price) : 0;
      return {
        text: r.text.trim(),
        qty: Number.isNaN(qty) ? 1 : qty,
        price: Number.isNaN(price) ? 0 : price,
        kind: r.kind,
        ...(r.kind === 'product' && r.cost ? { cost: r.cost } : {}),
        ...(r.notDone ? { done: false } : {}), // kept when another line is changed
      };
    });
}

/** The task's title (the calendar and the job page show it): the works, joined. */
export function titleFromRows(rows: TaskRow[]): string {
  return rows
    .map((r) => r.text.trim())
    .filter(Boolean)
    .join(', ')
    .slice(0, 300);
}

/** A typed price that is not a number (blocks Next): "abc". An empty price is fine. */
export const badPrice = (rows: TaskRow[]) => rows.some((r) => r.text.trim() && r.price.trim() && Number.isNaN(parseAmount(r.price)));

/** The kind chips on a TASK's lines, worded for a job still to do (owner, 2026-12-01: "to buy", not "bought";
 *  no sales tax words — a task is not a bill). The kinds are the same as the invoice's, so the invoice keeps them. */
export const TASK_KINDS: { kind: LineKind; icon: string; label: string; hint: string; example: string }[] = [
  { kind: 'work', icon: '🔧', label: 'Work', hint: 'What you will do: install, repair, paint.', example: 'e.g. Mount TV and hide the cables' },
  {
    kind: 'material',
    icon: '🛒',
    label: 'To buy for the job',
    hint: 'Something to buy at a store for this job. The client pays you back.',
    example: 'e.g. 3 door hinges and screws, Home Depot',
  },
  { kind: 'product', icon: '📦', label: 'Product', hint: 'Your own item to bring and sell to the client.', example: 'e.g. TV wall mount, 32-70 inch' },
];
