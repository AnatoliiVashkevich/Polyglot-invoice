// WEB VERSION (2026-12-02): the rules behind the app's error reports (lib/error-report.ts → server/errors.py).
// No "@/" imports: tested with plain Node.

export const MAX_PER_VISIT = 20; // one broken screen must not send hundreds

/** Anything thrown (an Error, a string, an object) → a message and a stack, short. */
export function errorText(reason: unknown): { message: string; stack: string } {
  if (reason instanceof Error) return { message: `${reason.name}: ${reason.message}`.slice(0, 2000), stack: (reason.stack ?? '').slice(0, 6000) };
  if (typeof reason === 'string') return { message: reason.slice(0, 2000), stack: '' };
  try {
    return { message: JSON.stringify(reason).slice(0, 2000), stack: '' };
  } catch {
    return { message: String(reason).slice(0, 2000), stack: '' };
  }
}

/** Send this one? Not the same message twice in a visit, at most MAX_PER_VISIT, never our own report failing. */
export function shouldSend(seen: Set<string>, message: string): boolean {
  if (!message || seen.size >= MAX_PER_VISIT || seen.has(message) || message.includes('/api/errors')) return false;
  seen.add(message);
  return true;
}
