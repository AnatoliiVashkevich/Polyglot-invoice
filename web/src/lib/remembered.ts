// 🚀 The server's last answers, kept while the site is open (owner, 2026-12-12: "нажимаю на вкладку… опять довольно
// долго жду"). The tabs not opened yet are asked quietly after the first screen (lib/preload.ts); a tab opened for the
// first time shows its answer at once, then asks the server again quietly, as on every later visit.
// - In memory only: reloading the site or signing out forgets them.
// - Any change saved to the server forgets them all, and an answer asked before that change is not kept: a screen
//   never opens with something older than the last change.
// - A question waits for the changes still on their way, and an answer that left the server before a change was saved
//   is asked again (askFresh). Owner, 2026-12-13: «Оплачено» on the Money tab, then the Calendar at once, and it kept
//   the old marks until an entry was opened: on Render the change takes a moment, and the Calendar's question got
//   there first.
// No "@/" imports: tested with plain Node (remembered.test.ts).

const answers = new Map<string, unknown>();
const onTheWay = new Map<string, Promise<unknown>>(); // the questions on their way, by address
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
  onTheWay.clear(); // a question asked from now on is not answered by one asked before the change
  generation += 1;
  for (const fn of listeners) fn();
}

/** Called after each forgetAll (the quiet loading asks again). Returns the way to stop listening. */
export function onForget(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A request that changes data on the server: not a question (GET), and not the AI, a sign-in, an error report or the
 *  client's tidy-up suggestions (they change nothing until the user says yes). */
export function changesData(method: string, path: string): boolean {
  return method.toUpperCase() !== 'GET' && !/^\/api\/(ai|auth|errors|clients\/tidy)(\/|$|\?)/.test(path);
}

const changing = new Set<Promise<unknown>>();

/** A change on its way to the server: the questions asked meanwhile wait for it. Gives back the same promise. */
export function sending<T>(change: Promise<T>): Promise<T> {
  changing.add(change);
  const done = () => {
    changing.delete(change);
  };
  change.then(done, done);
  return change;
}

/** The changes on their way are done (saved or failed). At most `ms`: one stuck on a bad connection does not hold up
 *  every screen. */
export async function changesDone(ms = 10_000): Promise<void> {
  if (!changing.size) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.allSettled([...changing]), new Promise<void>((r) => (timer = setTimeout(r, ms)))]);
  clearTimeout(timer);
}

/** A question to the server (`ask` sends it): after the changes on their way, and asked once more if a change was
 *  saved while it travelled. So a screen never shows something older than a change the app already sent.
 *  The same question already on its way (a screen shown while it reloads after a change) is not sent twice. */
export function askFresh<T>(path: string, ask: () => Promise<T>): Promise<T> {
  const same = onTheWay.get(path) as Promise<T> | undefined;
  if (same) return same;
  const answer = (async () => {
    for (let tries = 1; ; tries++) {
      await changesDone();
      const asked = generation;
      const got = await ask();
      if (asked === generation || tries === 2) {
        remember(path, got, asked); // a tab opened later shows it at once
        return got;
      }
    }
  })();
  onTheWay.set(path, answer);
  const done = () => {
    if (onTheWay.get(path) === answer) onTheWay.delete(path);
  };
  answer.then(done, done);
  return answer;
}
