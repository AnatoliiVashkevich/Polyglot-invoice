// The estimate / invoice SHEET (docs/SPEC.md §2): three blocks (Services, Materials for the client, Goods), each with
// its lines and ＋, and the totals. The Estimate and Invoice tabs show the same lines; only the PDF's title differs.
// On the screen a line's quantity and price are the text as typed; they become numbers when the entry is saved.
// No "@/" imports: tested with plain Node (sheet.test.ts).
import { parseMoney } from './expense-form.ts';
import { lineCents, MAX_PRICE, MAX_QTY, totals, type Totals } from './invoice-math.ts';

export type LineKind = 'work' | 'material' | 'product' | 'discount';
/** The PDF's translations of the line, kept by the server (the user's words → the client's language). */
export type Translations = Record<string, { src: string; text: string; v?: number; hand?: boolean }>;

/** A line as the server keeps it (server/main.py Line). */
export type SheetLine = {
  text: string;
  qty: number;
  price: number;
  kind: LineKind;
  pct?: number | null;
  ai_price?: boolean | null;
  /** the AI's usual price range for one (🎤 work said without a price): a hint under the price, kept when the price
   *  is changed, never on the PDF (owner, 2026-12-10) */
  ai_low?: number | null;
  ai_high?: number | null;
  tr?: Translations | null;
};

/** The AI's price range for one, to show under the line's price; null when the AI gave none. */
export function aiRange(line: Pick<SheetLine, 'ai_low' | 'ai_high'>): { low: number; high: number } | null {
  const high = Number(line.ai_high) || 0;
  return high > 0 ? { low: Number(line.ai_low) || 0, high } : null;
}

/** A line on the screen: the quantity and the price as typed. key = only for the list on the screen. */
export type EditLine = Omit<SheetLine, 'qty' | 'price'> & { key: string; qty: string; price: string };

/** The three blocks, top to bottom. A discount line (none is made by the app now) is kept but not shown. */
export const BLOCKS = ['work', 'material', 'product'] as const;
export type Block = (typeof BLOCKS)[number];

const plain = (n: number) => String(Math.round(n * 1000) / 1000);

let made = 0;
/** A key for a new line on the screen (the lines loaded from the server are l0, l1…). */
export const newKey = () => `n${++made}`;

export function toEdit(line: SheetLine, key: string): EditLine {
  return { ...line, key, qty: plain(Number(line.qty) || 1), price: Number(line.price) ? plain(Number(line.price)) : '' };
}

/** "2", "1.5", "1,5" → the number; empty = 1; NaN when it isn't a quantity. */
export function parseQty(text: string): number {
  const s = text.trim().replace(',', '.');
  if (!s) return 1;
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

/** "150", "$1,250.50", "86,43" → the number; empty (or 0) = 0; NaN when it isn't a price. */
export function parsePrice(text: string): number {
  const s = text.replace(/[$\s]/g, '');
  if (!s || /^0+([.,]0*)?$/.test(s)) return 0;
  return parseMoney(s) ?? NaN;
}

/** The sales tax field: empty = not set (null); "7", "6.5", "7,5" → the number; NaN when it isn't 0–30. */
export function parseRate(text: string): number | null {
  const s = text.replace(/[%\s]/g, '').replace(',', '.');
  if (!s) return null;
  const n = /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  return n >= 0 && n <= 30 ? n : NaN;
}

/** A line with something in it (an empty line made by ＋ is not saved). */
export const hasContent = (l: EditLine) => l.kind === 'discount' || !!l.text.trim() || parsePrice(l.price) !== 0;

export function fromEdit(l: EditLine): SheetLine {
  const { key: _key, qty, price, ...rest } = l;
  return { ...rest, text: l.text.trim(), qty: parseQty(qty), price: parsePrice(price) };
}

/** The user typed the price: it is theirs now, no longer the AI's suggestion (it stops being grey). */
export function withPrice(line: EditLine, price: string): EditLine {
  const { ai_price: _ai, ...rest } = line;
  return { ...rest, price };
}

/** The task's description made from the sheet, for a task that has none (owner, 2026-12-09: an invoice made without
 *  the task must not leave the task empty): the lines' texts, block by block, as one line for the calendar. */
export function describeSheet(lines: EditLine[] | null): string {
  const texts = BLOCKS.flatMap((kind) => (lines ?? []).filter((l) => l.kind === kind).map((l) => l.text.trim()));
  return texts.filter(Boolean).join(', ').slice(0, 5000);
}

/** What is saved: the lines with something in them. */
export const sheetLines = (lines: EditLine[] | null): SheetLine[] => (lines ?? []).filter(hasContent).map(fromEdit);

/** The saved estimate / invoice read as a document (components/sheet-doc.tsx): the blocks that have lines, in the
 *  sheet's order, each line with its sum. */
export function docBlocks(lines: SheetLine[]): { kind: Block; lines: (SheetLine & { sum: number })[] }[] {
  return BLOCKS.map((kind) => ({
    kind,
    lines: lines.filter((l) => l.kind === kind).map((l) => ({ ...l, sum: lineCents({ qty: l.qty, price: l.price }) / 100 })),
  })).filter((b) => b.lines.length > 0);
}

/** The job's address on the document, as on the PDF ("JOB SITE"): only when it is not the client's own address. */
export function jobSite(address: string, clientAddress: string): string {
  const site = address.trim();
  return site && site.toLowerCase() !== clientAddress.trim().toLowerCase() ? site : '';
}

/** The first line whose quantity or price can't be read (or is over the server's limit), else null. */
export function sheetProblem(lines: EditLine[] | null): { key: string; field: 'qty' | 'price' } | null {
  for (const l of (lines ?? []).filter(hasContent)) {
    const qty = parseQty(l.qty);
    const price = parsePrice(l.price);
    if (!Number.isFinite(qty) || qty > MAX_QTY) return { key: l.key, field: 'qty' };
    if (!Number.isFinite(price) || Math.abs(price) > MAX_PRICE) return { key: l.key, field: 'price' };
  }
  return null;
}

/** No sheet yet: the task as its first line (what to do, the amount). Shown until the sheet is changed, so a PDF of a
 *  simple job needs no typing again. */
export function draftOf(description: string, amountText: string): EditLine[] {
  const text = description.trim();
  const price = parsePrice(amountText);
  return text || price > 0 ? [{ key: 'task', text, qty: '1', price: price > 0 ? plain(price) : '', kind: 'work' }] : [];
}

/** The totals of what is on the screen (the same rules as the server: sales tax on Goods only). */
export function sheetTotals(lines: EditLine[] | null, rateText: string): Totals {
  const rate = parseRate(rateText);
  const valid = sheetLines(lines).map((l) => ({
    text: l.text,
    kind: l.kind,
    qty: Number.isFinite(l.qty) ? l.qty : 1,
    price: Number.isFinite(l.price) ? l.price : 0,
    pct: l.pct ?? undefined,
  }));
  return totals(valid, Number.isFinite(rate) ? (rate ?? 0) : 0);
}

/** One line's amount (qty × price) in dollars; 0 while it can't be read. */
export function lineAmount(l: EditLine): number {
  const qty = parseQty(l.qty);
  const price = parsePrice(l.price);
  return Number.isFinite(qty) && Number.isFinite(price) ? lineCents({ qty, price }) / 100 : 0;
}

/** A block's sum, for its title ("Services · $350"). */
export const blockSum = (lines: EditLine[], kind: Block) =>
  lines.filter((l) => l.kind === kind).reduce((cents, l) => cents + Math.round(lineAmount(l) * 100), 0) / 100;
