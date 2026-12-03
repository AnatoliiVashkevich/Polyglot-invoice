// WEB VERSION (owner, 2026-12-03, decisions §20 version 3): 💲 Fill in prices as SCOPE + "didn't forget?".
// Each job: a rough range (a hint) and his own price; its steps (what the standard includes) can be ticked to print
// under the line as the work done — one price, no haggling over each step; the extras (NOT included) can be ticked
// to become their own lines, each with a price box (the low end to start with). No "@/" imports: tested with Node.

export type ScopeExtra = { label: string; low: number; high: number; license?: boolean };
export type ScopeJob = { title: string; low: number; high: number; steps: string[]; extras: ScopeExtra[] };
export type ScopeLine = { text: string; qty: number; price: number; kind: 'work' };

/** price[j] = his price for job j · steps["j:s"] = step s ticked · extras["j:i"] = the price typed for extra i */
export type ScopeState = { price: string[]; steps: Record<string, boolean>; extras: Record<string, string> };

export const key = (j: number, i: number) => `${j}:${i}`;

/** A typed price → a number (0 when empty or not a number). */
export function amount(text: string): number {
  const n = Number(String(text ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/** Start: his price = the low end of the range (empty when there is none); no step and no extra ticked. */
export function startScope(jobs: ScopeJob[]): ScopeState {
  return { price: jobs.map((j) => (j.low > 0 ? String(j.low) : '')), steps: {}, extras: {} };
}

export function toggleStep(st: ScopeState, j: number, s: number): ScopeState {
  const k = key(j, s);
  return { ...st, steps: { ...st.steps, [k]: !st.steps[k] } };
}

/** Tick all the steps of a job, or untick all when they are all ticked. */
export function toggleAllSteps(st: ScopeState, j: number, count: number): ScopeState {
  const all = Array.from({ length: count }, (_, s) => !!st.steps[key(j, s)]).every(Boolean);
  const steps = { ...st.steps };
  for (let s = 0; s < count; s++) steps[key(j, s)] = !all;
  return { ...st, steps };
}

/** Tick an extra (its price starts at the low end) or untick it. */
export function toggleExtra(st: ScopeState, j: number, i: number, low: number): ScopeState {
  const k = key(j, i);
  const extras = { ...st.extras };
  if (k in extras) delete extras[k];
  else extras[k] = low > 0 ? String(low) : '';
  return { ...st, extras };
}

/** The main line: the job's name, and the ticked steps after it as the work done ("Door install: set the frame; …"). */
export function mainText(title: string, steps: string[]): string {
  return (steps.length ? `${title}: ${steps.join('; ')}` : title).slice(0, 500);
}

/** What goes into the lines: per job its line (+ ticked steps as its description), then each ticked extra. */
export function scopeLines(jobs: ScopeJob[], st: ScopeState): ScopeLine[] {
  const out: ScopeLine[] = [];
  jobs.forEach((job, j) => {
    const steps = job.steps.filter((_, s) => st.steps[key(j, s)]);
    out.push({ text: mainText(job.title, steps), qty: 1, price: amount(st.price[j] ?? ''), kind: 'work' });
    job.extras.forEach((e, i) => {
      const k = key(j, i);
      if (k in st.extras) out.push({ text: e.label, qty: 1, price: amount(st.extras[k]), kind: 'work' });
    });
  });
  return out;
}

/** "$250–450" (or "$250" when both ends are the same). */
export const range = (low: number, high: number) => (low === high ? `$${low}` : `$${low}–${high}`);
