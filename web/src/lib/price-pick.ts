// WEB VERSION (owner, 2026-12-02, product-decisions §20): 💲 Fill in prices. The AI splits the work into jobs; each
// job is a TREE of questions asked one at a time (door: interior / exterior → swing / bifold / … → height → related
// works), each depending on the answers so far. A job's "groups" are the questions loaded so far, in order; each
// option has a range "from - to" (a "narrow" question has no price, an "addon" adds to the base).
// The person taps his order (chips) and types his own price next to each picked option (the LOW end of the range is
// there to start with: owner, 2026-12-02, "the middle looked a bit high; he raises it himself if he wants").
// "Apply" turns the picks into lines:
//   the job:          "<title>, <picked one-choice options>"   price = the sum of those options
//   each related work: its own line                            price = its box
// No "@/" imports: tested with plain Node.
import { parseAmount } from './invoice-math.ts';

export type PriceOption = { label: string; low: number; high: number; license?: boolean };
export type PriceRole = 'narrow' | 'base' | 'addon' | 'extras';
export type PriceGroup = { name: string; pick: 'one' | 'many'; options: PriceOption[]; role?: PriceRole; last?: boolean };
/** low / high: the whole range of the main work (from the AI); done: no more questions */
export type PriceJob = { title: string; groups: PriceGroup[]; low?: number; high?: number; done?: boolean };
/** one answer on the way down the tree, sent to ask the next question */
export type PriceAnswer = { question: string; role: PriceRole; answer: string };
/** picked options → the price typed in its box: key "job:group:option" */
export type Picks = Record<string, string>;
export type PriceLine = { text: string; qty: number; price: number; kind: 'work' };

export const pickKey = (j: number, g: number, o: number) => `${j}:${g}:${o}`;

/** The middle of a range, rounded to $5 (no longer the start price: the low end is, see startPrice). */
export function middle(low: number, high: number): number {
  return Math.round((low + high) / 2 / 5) * 5;
}

/** "$100–180", or "$0" for an option that adds nothing. */
export function rangeText(low: number, high: number): string {
  return low === high ? `$${low}` : `$${low}–${high}`;
}

/** The job's range on its closed line: the main work only, from its smallest to its biggest option. */
export function jobRange(job: PriceJob): { low: number; high: number } | null {
  if (Number(job.high) > 0) return { low: Number(job.low) || 0, high: Number(job.high) };
  const main = job.groups[0]?.options ?? [];
  if (!main.length) return null;
  return { low: Math.min(...main.map((o) => o.low)), high: Math.max(...main.map((o) => o.high)) };
}

/** The price written in the box when an option is picked: the low end of its range (owner, 2026-12-02). */
export const startPrice = (o: PriceOption) => o.low;

/** To start: the first (most common) option of every one-choice group, with its low price. */
export function startPicks(jobs: PriceJob[]): Picks {
  const picks: Picks = {};
  jobs.forEach((job, j) =>
    job.groups.forEach((g, gi) => {
      if (g.pick === 'one' && g.options[0]) picks[pickKey(j, gi, 0)] = String(startPrice(g.options[0]));
    }),
  );
  return picks;
}

/** Tap a chip: one-choice groups keep a single option (tap the picked one again to drop it); "many" just toggles. */
export function toggle(picks: Picks, jobs: PriceJob[], j: number, g: number, o: number): Picks {
  const key = pickKey(j, g, o);
  const next = { ...picks };
  if (key in next) {
    delete next[key];
    return next;
  }
  const group = jobs[j]?.groups[g];
  if (!group?.options[o]) return picks;
  if (group.pick === 'one') group.options.forEach((_, i) => delete next[pickKey(j, g, i)]);
  next[key] = String(startPrice(group.options[o]));
  return next;
}

const amount = (text: string | undefined) => {
  const n = parseAmount(text ?? '');
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** The sum of the job's picked options (its closed line shows it). */
export function jobTotal(picks: Picks, j: number): number {
  return Object.entries(picks)
    .filter(([k]) => k.startsWith(`${j}:`))
    .reduce((s, [, v]) => s + amount(v), 0);
}

/** The picked related works, by name (shown under the closed line). */
export function pickedExtras(job: PriceJob, picks: Picks, j: number): string[] {
  const out: string[] = [];
  job.groups.forEach((g, gi) => {
    if (g.pick !== 'many') return;
    g.options.forEach((o, oi) => {
      if (pickKey(j, gi, oi) in picks) out.push(o.label);
    });
  });
  return out;
}

/** Apply: the picks → lines. A job with nothing picked gives no line. An option that adds nothing ($0) isn't named. */
export function linesFromPicks(jobs: PriceJob[], picks: Picks): PriceLine[] {
  const lines: PriceLine[] = [];
  jobs.forEach((job, j) => {
    const named: string[] = [];
    let price = 0;
    let any = false;
    const extras: PriceLine[] = [];
    job.groups.forEach((g, gi) =>
      g.options.forEach((o, oi) => {
        const key = pickKey(j, gi, oi);
        if (!(key in picks)) return;
        if (g.pick === 'many') {
          extras.push({ text: o.label, qty: 1, price: amount(picks[key]), kind: 'work' });
          return;
        }
        any = true;
        price += amount(picks[key]);
        if (g.role ? g.role !== 'addon' || o.high > 0 : gi === 0 || o.high > 0) named.push(o.label);
      }),
    );
    if (any) lines.push({ text: [job.title, ...named].join(', '), qty: 1, price, kind: 'work' });
    lines.push(...extras);
  });
  return lines;
}

/** Apply on the lines screen: the priced lines take the place of the work lines that were sent (where the first of
 *  them stood); every other line stays, empty ones are dropped. */
export function replaceRows<R extends { key: string; text: string; price: string }>(rows: R[], sentKeys: string[], made: R[]): R[] {
  const sent = new Set(sentKeys);
  const at = rows.findIndex((r) => sent.has(r.key));
  const before = (at < 0 ? rows : rows.slice(0, at)).filter((r) => !sent.has(r.key));
  const after = (at < 0 ? [] : rows.slice(at)).filter((r) => !sent.has(r.key));
  return [...before, ...made, ...after].filter((r) => r.text.trim() || r.price.trim());
}

/** A one-choice answer changed: the questions after it no longer apply, so their picks go. */
export function cutAfter(picks: Picks, j: number, s: number): Picks {
  return Object.fromEntries(
    Object.entries(picks).filter(([k]) => {
      const [kj, ks] = k.split(':').map(Number);
      return kj !== j || ks <= s;
    }),
  );
}

/** The answers of job j's first `upTo` questions (to ask the next one); null while one of them has no answer. */
export function pathFor(job: PriceJob, picks: Picks, j: number, upTo: number): PriceAnswer[] | null {
  const out: PriceAnswer[] = [];
  for (let s = 0; s < upTo && s < job.groups.length; s++) {
    const g = job.groups[s];
    const o = g.options.findIndex((_, i) => pickKey(j, s, i) in picks);
    if (o < 0) return null;
    out.push({ question: g.name, role: g.role ?? 'narrow', answer: g.options[o].label });
  }
  return out;
}

/** The one-choice answers so far ("Interior · Swing · 80\""), shown on the closed line. */
export function pickedOnes(job: PriceJob, picks: Picks, j: number): string[] {
  const out: string[] = [];
  job.groups.forEach((g, s) => {
    if (g.pick !== 'one') return;
    g.options.forEach((o, i) => {
      if (pickKey(j, s, i) in picks) out.push(o.label);
    });
  });
  return out;
}
