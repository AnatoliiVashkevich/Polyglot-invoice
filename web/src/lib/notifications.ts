// The web version (web/, owner 2026-11-29): no iPhone reminders in a browser. Same calls as the iPhone app's
// notifications.ts, doing nothing, so the screens stay the same (docs/web-plan.md: "Not on the web").

export function setUpNotifications() {}

export async function notificationsAllowed(): Promise<boolean> {
  return false;
}

export async function askForNotifications(): Promise<boolean> {
  return false;
}

export async function syncNotifications(): Promise<void> {}
