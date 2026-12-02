// The three kinds of invoice lines and the products and services cards (product-decisions.md §10b, owner 2026-11-22).
// No `@/` imports: the tests run with plain Node.
import { t } from '../i18n/index.ts';

export type LineKindKey = 'work' | 'material' | 'product';

/** The chips on each line, with the grey hint shown under the chosen one. */
export const LINE_KINDS: { kind: LineKindKey; icon: string; label: string; hint: string }[] = [
  { kind: 'work', icon: '🔧', label: 'Work', hint: 'Your labor: installing, repairing, painting. No sales tax.' },
  {
    kind: 'material',
    icon: '🛒',
    label: 'Bought for the client',
    hint: 'You bought it at a store for this job and the client pays you back. No sales tax: the store already charged it.',
  },
  { kind: 'product', icon: '📦', label: 'Product', hint: 'Your own item that you sell at your price. Sales tax is added.' },
];

/** A card: a name, a description and a price, filled in when the same work or product is typed again. */
export type Card = {
  id: string;
  kind: 'work' | 'product';
  name: string;
  description?: string;
  price: number | string;
  /** products: the purchase price, only for counting the profit (§10b) */
  cost?: number | string;
};

/** A product's profit for 1: sale price − purchase price, and the % of the sale price. null when unknown. */
export function unitProfit(price: number, cost: number): { amount: number; pct: number } | null {
  if (!(price > 0) || !(cost > 0)) return null;
  const amount = Math.round((price - cost) * 100) / 100;
  return { amount, pct: Math.round((amount / price) * 100) };
}

/** The invoice line a card fills in: "Name, description" (the line style: details after a comma), like the server. */
export function cardLine(card: Pick<Card, 'name' | 'description'>): string {
  const name = card.name.trim();
  const desc = (card.description ?? '').trim();
  return desc ? `${name}, ${desc}` : name;
}

/** "  Door  installation " and "door installation" are the same card (like the server). */
export const cardKey = (name: string) => name.toLowerCase().split(/\s+/).filter(Boolean).join(' ');

/**
 * Cards to suggest under a line while it is typed (2 letters or more): names that start with the text first, then
 * names that contain it; never the card the line already is. At most `limit`.
 */
export function suggestCards(cards: Card[], text: string, limit = 3): Card[] {
  const q = cardKey(text);
  if (q.length < 2) return [];
  const starts = cards.filter((c) => cardKey(c.name).startsWith(q));
  const inside = cards.filter((c) => !cardKey(c.name).startsWith(q) && cardKey(c.name).includes(q));
  return [...starts, ...inside].filter((c) => cardKey(c.name) !== q && cardKey(cardLine(c)) !== q).slice(0, limit);
}

/**
 * After the sales tax % was changed on an invoice: ask "Make it the default?" (owner, 2026-11-22) only when it is a
 * valid % (0–30), differs from the default in Settings, and wasn't just asked for this same number.
 */
export function askTaxDefault(typed: number, current: number, lastAsked: number | null): boolean {
  if (!Number.isFinite(typed) || typed < 0 || typed > 30) return false;
  return typed !== (Number(current) || 0) && typed !== lastAsked;
}

/** The short note after Create: "Saved to your products and services: Door, Faucet install". */
export function savedNote(added: { name: string }[]): string {
  if (!added.length) return '';
  const names = added.map((a) => a.name);
  const shown = names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ');
  return t('Saved to your products and services: {names}', { names: shown });
}

/** 💲 His own price for a line said without one (owner, 2026-12-02, §20): a Work card with the same name (or the
 *  same name + description) and a price; 0 when none. */
export function ownPrice(cards: Card[], text: string): number {
  const q = cardKey(text);
  const c = cards.find((x) => x.kind === 'work' && Number(x.price) > 0 && (cardKey(x.name) === q || cardKey(cardLine(x)) === q));
  return c ? Number(c.price) : 0;
}
