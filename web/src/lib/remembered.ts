// 🚀 The server's last answers, kept while the site is open (owner, 2026-12-12: "нажимаю на вкладку… опять довольно
// долго жду"). The tabs not opened yet are asked quietly after the first screen (lib/preload.ts); a tab opened for the
// first time shows its answer at once, then asks the server again quietly, as on every later visit.
// - In memory only: reloading the site or signing out forgets them.
// - Any change saved to the server forgets them all, and an answer asked before that change is not kept: a screen
//   never opens with something older than the last change.
// No "@/" imports: tested with plain Node (remembered.test.ts).

const answers = new Map<string, unknown>();
const listeners = new Set<() => void>();
let generation = 0;

/** Before a question to the server: its answer is kept only if nothing changed meanwhile. */
export const askedAt = () => generation;

export function remember(path: string, answer: unknown, asked: number): void {
  if (asked === generation) answers.set(path, answer);
}

export function recall<T>(path: string): T | undefined {
  return answers.get(path) as T | undefined;
}

/** Something changed on the server (or the user signed in or out): every kept answer is old now. */
export function forgetAll(): void {
  answers.clear();
  generation += 1;
  for (const fn of listeners) fn();
}

/** Called after each forgetAll (the quiet loading asks again). Returns the way to stop listening. */
export function onForget(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A request that changes data on the server: not a question (GET), and not the AI, a sign-in or an error report. */
export function changesData(method: string, path: string): boolean {
  return method.toUpperCase() !== 'GET' && !/^\/api\/(ai|auth|errors)(\/|$|\?)/.test(path);
}
