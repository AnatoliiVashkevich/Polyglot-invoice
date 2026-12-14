// Money as US dollars: $1,250 or $764.50 (cents only when there are any). No "@/" imports: tested with plain Node.
export function money(amount: number | string | null | undefined): string {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  const cents = Math.round(n * 100) % 100 !== 0;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

/** Adds sums of money without the 0.1 + 0.2 problem (in cents). */
export function sum(amounts: (number | string | null | undefined)[]): number {
  return amounts.reduce<number>((total, a) => total + Math.round((Number(a) || 0) * 100), 0) / 100;
}

/** Earned = what came in minus what was spent, in cents; below 0 when more was spent (owner, 2026-12-13: "заработано
 *  — это разница между полученным и потраченным"). */
export function earnedFrom(received: number | string | null | undefined, spent: number | string | null | undefined): number {
  return sum([received, -(Number(spent) || 0)]);
}
