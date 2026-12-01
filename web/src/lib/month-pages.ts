// WEB VERSION (owner, 2026-12-01): the web month calendar keeps only 3 months on screen — the one before, the one
// shown, the one after — and rebuilds them around the new month after every swipe. (A list of 121 months lost its
// place in the browser: the title said November while the grid showed February 2022.)
// No "@/" imports: tested with plain Node.
import { addMonths } from './dates.ts';

/** The 3 pages around the month shown ("2026-12" → ["2026-11", "2026-12", "2027-01"]). */
export function threeMonths(month: string): [string, string, string] {
  return [addMonths(month, -1), month, addMonths(month, 1)];
}

/** Where the swipe stopped (scrolled x, page width) → the month to show now, or null when it is still the same one. */
export function monthAfterSwipe(month: string, x: number, width: number): string | null {
  if (!(width > 0)) return null;
  const page = Math.round(x / width);
  if (page <= 0) return addMonths(month, -1);
  if (page >= 2) return addMonths(month, 1);
  return null;
}
