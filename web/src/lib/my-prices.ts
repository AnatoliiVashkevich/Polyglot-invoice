// WEB VERSION (owner, 2026-12-02, product-decisions §20): 💲 Fill in prices remembers the person's OWN price for
// each picked option, so next time (any client) his price is in the box instead of the market's low end, marked
// "your price". The same work keeps the same price from client to client.
// Key: the job + the answers before + the option ("full"), and a shorter one (job + option) that still matches
// when the AI words an earlier answer a little differently. Kept on this device for now (browser storage).
// No "@/" imports: tested with plain Node.

export type MyPrices = Record<string, number>;
type Answer = { answer: string };

export const MY_PRICES_KEY = 'my-prices-v1';
export const MY_PRICES_MAX = 500;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** [full key, short key] for an option of a job, after the answers so far. */
export function myPriceKeys(title: string, path: Answer[], option: string): [string, string] {
  const job = norm(title);
  const opt = norm(option);
  return [`${job}|${path.map((p) => norm(p.answer)).join('>')}|${opt}`, `${job}||${opt}`];
}

/** His remembered price for the option, if any (the full key first). */
export function lookupMyPrice(map: MyPrices, keys: [string, string]): number | undefined {
  const v = map[keys[0]] ?? map[keys[1]];
  return typeof v === 'number' && v > 0 ? v : undefined;
}

/** Remember the prices he applied (0 / empty are skipped); the newest stay when there are too many. */
export function rememberMyPrices(map: MyPrices, entries: { keys: [string, string]; price: number }[]): MyPrices {
  const next: MyPrices = { ...map };
  for (const { keys, price } of entries) {
    if (!(price > 0)) continue;
    for (const k of keys) {
      delete next[k]; // re-added at the end = the newest
      next[k] = price;
    }
  }
  const all = Object.keys(next);
  return all.length > MY_PRICES_MAX ? Object.fromEntries(all.slice(-MY_PRICES_MAX).map((k) => [k, next[k]])) : next;
}

/** The stored text → the map (anything broken → empty). */
export function readMyPrices(text: string | null): MyPrices {
  try {
    const v = JSON.parse(text ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as MyPrices) : {};
  } catch {
    return {};
  }
}
