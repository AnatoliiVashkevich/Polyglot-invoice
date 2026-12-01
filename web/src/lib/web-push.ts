// WEB VERSION (owner, 2026-12-01): reminders on the web come from the server (server/push.py). This phone signs up:
// the site's helper (public/sw.js) + the browser's permission + the server's key → POST /api/push/subscribe.
// On an iPhone this works only in the app added to the Home Screen (Apple's rule).
import { api } from '@/lib/api';
import { keyBytes, reminderState, type ReminderState } from '@/lib/web-push-state';

export type { ReminderState };

type Nav = { serviceWorker?: ServiceWorkerContainer; standalone?: boolean; userAgent?: string };
const nav = () => (globalThis as { navigator?: Nav }).navigator;

/** Where this phone stands: on / can turn on / needs the Home Screen first / blocked / not possible. */
export async function currentReminderState(): Promise<ReminderState> {
  const n = nav();
  const g = globalThis as { Notification?: { permission: string }; PushManager?: unknown; matchMedia?: (q: string) => { matches: boolean } };
  const standalone = !!n?.standalone || !!g.matchMedia?.('(display-mode: standalone)').matches;
  let subscribed = false;
  if (n?.serviceWorker && g.PushManager) {
    const reg = await n.serviceWorker.getRegistration().catch(() => undefined);
    subscribed = !!(await reg?.pushManager.getSubscription().catch(() => null));
  }
  return reminderState({
    pushSupported: !!(n?.serviceWorker && g.PushManager && g.Notification),
    iPhone: /iPhone|iPad|iPod/.test(n?.userAgent ?? ''),
    standalone,
    permission: g.Notification?.permission ?? 'default',
    subscribed,
  });
}

/** Turn reminders on for this phone (call it from a button: the browser asks only after a tap). */
export async function turnOnReminders(): Promise<void> {
  const n = nav();
  const N = (globalThis as { Notification?: { requestPermission: () => Promise<string> } }).Notification;
  if (!n?.serviceWorker || !N) throw new Error('This browser can’t show reminders.');
  const permission = await N.requestPermission(); // first, while the tap still counts
  if (permission !== 'granted') throw new Error('Notifications are not allowed for this app.');
  const { key } = await api<{ key: string }>('/api/push/key');
  if (!key) throw new Error('Reminders are not set up on the server yet.');
  const reg = await n.serviceWorker.register('/sw.js');
  await n.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource }));
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  await api('/api/push/subscribe', { method: 'POST', body: { endpoint: json.endpoint, keys: json.keys } });
}

/** Turn reminders off for this phone. */
export async function turnOffReminders(): Promise<void> {
  const reg = await nav()?.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
  await sub.unsubscribe();
}

/** A test notification from the server to this login's phones, right now. */
export const sendTestReminder = () => api<{ sent: number }>('/api/push/test', { method: 'POST' });
