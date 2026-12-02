// WEB VERSION (owner, 2026-12-02): the signature drawn with a finger. Only the part with ink is kept (cut to the
// strokes plus a small margin), so the PDF shows it at a good size. No "@/" imports: tested with plain Node.

export type Point = [number, number];

/** The box around every stroke, with a margin, inside the pad; null when nothing was drawn. */
export function inkBox(strokes: Point[][], width: number, height: number, margin = 8): { x: number; y: number; w: number; h: number } | null {
  const pts = strokes.flat();
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.max(0, Math.floor(Math.min(...xs) - margin));
  const y = Math.max(0, Math.floor(Math.min(...ys) - margin));
  const right = Math.min(width, Math.ceil(Math.max(...xs) + margin));
  const bottom = Math.min(height, Math.ceil(Math.max(...ys) + margin));
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
}

/** A tap is not a signature: there must be some real ink. */
export function enoughInk(strokes: Point[][]): boolean {
  let length = 0;
  for (const s of strokes) for (let i = 1; i < s.length; i++) length += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  return length >= 40;
}
