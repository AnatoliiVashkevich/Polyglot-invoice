// WEB VERSION (owner, 2026-12-02): the screen stays on while recording the voice (it went dark and the phone locked
// mid-sentence). The browser's Screen Wake Lock (Safari on the iPhone, Chrome); where there is none, nothing changes.
// No "@/" imports.

type Lock = { release: () => Promise<void>; released?: boolean };
type Nav = { wakeLock?: { request: (type: 'screen') => Promise<Lock> } };

let lock: Lock | null = null;
let wanted = false;
let asking = false; // one request at a time: the tap and the recording both ask

async function take() {
  const n = (globalThis as { navigator?: Nav }).navigator;
  if (!wanted || asking || !n?.wakeLock || (lock && !lock.released)) return;
  asking = true;
  try {
    const got = await n.wakeLock.request('screen');
    if (wanted) lock = got;
    else got.release().catch(() => {}); // recording ended while asking
  } catch {
    lock = null; // the browser said no (e.g. low battery): the screen just behaves as usual
  } finally {
    asking = false;
  }
}

// the browser drops the lock when the page is hidden; take it again when it comes back
function onVisible() {
  if ((globalThis as { document?: Document }).document?.visibilityState === 'visible') take();
}

/** Keep the screen on (call when recording starts). */
export function keepScreenOn(): void {
  wanted = true;
  (globalThis as { document?: Document }).document?.addEventListener('visibilitychange', onVisible);
  take();
}

/** Let the screen sleep again (call when recording stops). */
export function letScreenSleep(): void {
  wanted = false;
  (globalThis as { document?: Document }).document?.removeEventListener('visibilitychange', onVisible);
  lock?.release().catch(() => {});
  lock = null;
}
