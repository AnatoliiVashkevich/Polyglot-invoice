// WEB VERSION (2026-12-02, owner: "logging is very useful for debugging"): the app sends its own errors to our server
// (server/errors.py), so a problem on a user's phone can be seen without asking them for logs. Caught: errors nobody
// handled, failed promises, and the app's console errors (e.g. "GO_BACK was not handled"). The server blanks out
// emails and phone numbers; no screen content is sent, only the error, the screen's address and the browser.
import { accessToken, API_URL } from '@/lib/api';
import { errorText, shouldSend } from '@/lib/error-rules';

const seen = new Set<string>();
let installed = false;

function send(kind: 'error' | 'rejection' | 'console' | 'crash', reason: unknown) {
  const { message, stack } = errorText(reason);
  if (!API_URL || !shouldSend(seen, message)) return;
  const g = globalThis as { location?: Location; navigator?: Navigator };
  const token = accessToken();
  fetch(`${API_URL}/api/errors`, {
    method: 'POST',
    keepalive: true, // still goes out when the page is closing
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ kind, message, stack, page: g.location?.pathname ?? '', agent: g.navigator?.userAgent ?? '' }),
  }).catch(() => {}); // reporting must never cause an error of its own
}

/** Report a caught error from a screen (e.g. the crash screen). */
export const reportError = (reason: unknown) => send('crash', reason);

/** Start catching (once, when the app opens). */
export function installErrorReports() {
  const w = globalThis as unknown as Window;
  if (installed || typeof w.addEventListener !== 'function') return;
  installed = true;
  w.addEventListener('error', (e) => send('error', e.error ?? e.message));
  w.addEventListener('unhandledrejection', (e) => send('rejection', e.reason));
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    original(...args);
    send('console', args.length === 1 ? args[0] : args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(' '));
  };
}
