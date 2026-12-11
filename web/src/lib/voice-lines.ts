// 🎤 on the estimate / invoice sheet (docs/SPEC.md §2, PLAN step 3): the work said by voice → the AI's lines (server:
// POST /api/ai/lines, ai.text_to_lines, in the words and language the user spoke) → the sheet's lines.
//   prices said            → the lines go straight onto the sheet
//   work without a price   → first a list with the AI's usual price range, and two buttons: "Insert with AI prices"
//                            (near the low end of the range, grey on the sheet until the user types the price) or "Insert
//                            without prices"
//   the AI is not sure     → its question shows in that list: an unclear word (my words / the AI's guess), or "is this
//                            purchase already in the whole price?" (extra / already included)
// Nothing is decided for the user: my own words and "extra" until they tap otherwise.
// No "@/" imports: tested with plain Node (voice-lines.test.ts).
import type { SheetLine } from './sheet.ts';

/** A line as the AI gives it (server ai.clean_lines). */
export type AiLine = {
  text: string;
  qty: number;
  price: number;
  kind: 'work' | 'material' | 'product';
  /** work said without a price: the usual price range for one */
  market?: { low: number; high: number };
  /** the AI is not sure: a question to the user, in their language */
  question?: string;
  /** its best guess for the text ("" = none) */
  suggestion?: string;
  /** the question is "is this purchase already in the whole-job price?" */
  ask_included?: boolean;
};

/** The answer to a line's question: my words or the AI's guess; the purchase is extra or already included. */
export type Answer = 'mine' | 'suggestion' | 'extra' | 'included';

/** The answer before the user taps anything: their own words, and a purchase is extra (nothing changes by itself). */
export function firstAnswer(line: AiLine): Answer | null {
  if (line.ask_included) return 'extra';
  if (line.question && line.suggestion) return 'mine';
  return null;
}

const hasRange = (l: AiLine) => !l.price && !!l.market && l.market.high > 0;

/** The AI's price for one: its low price plus 16.36% of the way to its high one, to the dollar (owner, 2026-12-10:
 *  the middle looked too high, and a price that isn't round looks like a real one: $80–400 → $132). */
export const AI_PRICE_SHARE = 0.1636;

export function aiPrice(market: { low: number; high: number }): number {
  return Math.round(market.low + AI_PRICE_SHARE * (market.high - market.low));
}

/** Some work has no price and the AI has one to suggest: the two buttons (with / without AI prices). */
export const offersPrices = (lines: AiLine[]) => lines.some(hasRange);

/** The list shows first (else the lines go straight onto the sheet): AI prices to choose, or a question. */
export const needsLook = (lines: AiLine[]) => offersPrices(lines) || lines.some((l) => !!l.question || !!l.ask_included);

/** The text the line will have, with this answer. */
export const textWith = (line: AiLine, answer: Answer | null) => (answer === 'suggestion' && line.suggestion ? line.suggestion : line.text);

/** The lines that go onto the sheet. answers: by the line's place in the AI's list (none = the first answer). */
export function sheetFrom(lines: AiLine[], answers: Partial<Record<number, Answer>>, withAiPrices: boolean): SheetLine[] {
  const out: SheetLine[] = [];
  lines.forEach((l, i) => {
    const answer = answers[i] ?? firstAnswer(l);
    if (l.ask_included && answer === 'included') return; // already in the whole price: no line of its own
    const guess = withAiPrices && hasRange(l) ? aiPrice(l.market!) : 0;
    // the range stays on the line as a hint under the price, with or without AI prices (owner, 2026-12-10)
    const range = hasRange(l) ? { ai_low: l.market!.low, ai_high: l.market!.high } : {};
    out.push({ text: textWith(l, answer), qty: l.qty || 1, price: l.price || guess, kind: l.kind, ...(guess ? { ai_price: true } : {}), ...range });
  });
  return out;
}
