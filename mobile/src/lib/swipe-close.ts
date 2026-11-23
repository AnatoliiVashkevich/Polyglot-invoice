// Closing a bottom window by pulling its handle down (owner, 2026-11-22: "I see the handle, I expect to pull it
// down and close"). No imports: the tests run with plain Node.

/** Pulled far enough (a third of a typical window) or flicked down fast → close; else it springs back. */
export function shouldClose(dy: number, vy: number): boolean {
  return dy > 90 || (dy > 20 && vy > 0.8);
}

/** A downward drag that should move the window (not a tap, not a sideways swipe). */
export function isPullDown(dx: number, dy: number): boolean {
  return dy > 6 && Math.abs(dy) > Math.abs(dx);
}
