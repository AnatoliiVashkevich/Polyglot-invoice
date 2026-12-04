// WEB VERSION (owner, 2026-12-03, decisions §20 version 4): 💲 Fill in prices as a LIST that talks. The AI answers with
// items (usual price range + one short question + quick answers); the worker answers any item (a tap or 🎤 under it);
// the app keeps the whole talk and sends it every time. His own price box per item starts at the low end and is kept
// when the list updates. No "@/" imports: tested with plain Node.

export type TalkItem = { title: string; low: number; high: number; question: string; quick_answers: string[]; price?: number };
export type TalkMessage = { role: 'user' | 'assistant'; content: string };
export type TalkLine = { text: string; qty: number; price: number; kind: 'work' };

/** The worker's first message: the work from his lines, one per line. */
export const firstMessage = (texts: string[]) => texts.map((t) => t.trim()).filter(Boolean).join('\n');

/** His answer about one item, so the AI knows which item it is about ("About" in his language, from the screen). */
export const answerAbout = (title: string, answer: string, about = 'About') => `${about} «${title}»: ${answer.trim()}`;

/** The AI's reply kept in the talk (as the list it gave, so the next request sees it). */
export const replyContent = (items: TalkItem[]) =>
  items.map((i) => `- ${i.title}: $${i.low}-${i.high}${i.question ? ` (asked: ${i.question})` : ''}`).join('\n');

/** The price boxes after a new list: an item he already priced keeps his number (same title), a new one starts low. */
export function nextPrices(items: TalkItem[], before: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const it of items) out[it.title] = it.title in before ? before[it.title] : it.low > 0 ? String(it.low) : '';
  return out;
}

/** A typed price → a number (0 when empty or not a number). */
export function amount(text: string | undefined): number {
  const n = Number(String(text ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/** "Go — to the lines": one line per item with his price. */
export const talkLines = (items: TalkItem[], prices: Record<string, string>): TalkLine[] =>
  items.map((it) => ({ text: it.title, qty: 1, price: amount(prices[it.title]), kind: 'work' }));

/** The sum of the ranges and of his prices (the app adds up, never the AI). */
export function totals(items: TalkItem[], prices: Record<string, string>) {
  return {
    low: items.reduce((s, i) => s + i.low, 0),
    high: items.reduce((s, i) => s + i.high, 0),
    mine: items.reduce((s, i) => s + amount(prices[i.title]), 0),
  };
}

// The assistant chat (owner, 2026-12-03): the AI answers in plain text and also sends the list as data. When he
// agrees ("yes, create it"), the list becomes the lines: the price box starts at the AI's recommended price (or the low
// end) and the line is marked "suggested" until he confirms it on the next screen (he must SEE every AI price).
// His own price comes as low = high (the "just my words" tab): not a suggestion, so not marked.
export type ChatLine = TalkLine & { suggested?: { low: number; high: number } };
export const chatLines = (items: TalkItem[]): ChatLine[] =>
  items
    .filter((it) => it.title.trim())
    .map((it) => ({
      text: it.title.trim(),
      qty: 1,
      price: it.price && it.price > 0 ? it.price : it.low > 0 ? it.low : 0,
      kind: 'work',
      suggested: it.low > 0 && it.high > it.low ? { low: it.low, high: it.high } : undefined,
    }));
