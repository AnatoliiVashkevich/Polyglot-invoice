// WEB VERSION (owner, 2026-12-01): the live sound wave while recording. No words are shown while speaking (the
// phone's own recognizer hears one language and garbles mixed speech like "поставил drywall"); the wave shows the
// app hears you, and the text comes after Stop from the whole recording. No "@/" imports: tested with plain Node.

export const WAVE_BARS = 28;

/** The sound level in dBFS (-160 = silence, 0 = loudest) → a bar height from 0.08 to 1 (speech is about -45…-10). */
export function barHeight(db: number | undefined): number {
  if (db === undefined || !Number.isFinite(db)) return 0.08;
  return Math.min(1, Math.max(0.08, (db + 55) / 45));
}

/** The newest level on the right; the oldest falls off the left. */
export function pushLevel(levels: number[], level: number, max = WAVE_BARS): number[] {
  return [...levels, level].slice(-max);
}
