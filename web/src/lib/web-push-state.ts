// WEB VERSION (owner, 2026-12-01): the rules behind the "Reminders on this phone" card (lib/web-push.ts).
// No "@/" imports: tested with plain Node.

export type ReminderState = 'on' | 'off' | 'home-screen' | 'blocked' | 'unsupported';

/** on: signed up · off: can be turned on · home-screen: an iPhone in Safari, add to the Home Screen first ·
 *  blocked: the phone said no (change it in its Settings) · unsupported: this browser can't. */
export function reminderState(p: { pushSupported: boolean; iPhone: boolean; standalone: boolean; permission: string; subscribed: boolean }): ReminderState {
  if (p.iPhone && !p.standalone) return 'home-screen';
  if (!p.pushSupported) return 'unsupported';
  if (p.permission === 'denied') return 'blocked';
  return p.permission === 'granted' && p.subscribed ? 'on' : 'off';
}

/** The server's public key (base64url) → the bytes the browser wants. */
export function keyBytes(base64url: string): Uint8Array {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
