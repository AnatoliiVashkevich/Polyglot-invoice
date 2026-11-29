// The web version (web/, owner 2026-11-29): a question with buttons in the app's own window. In a browser the
// iPhone's Alert shows nothing for questions with buttons, so Alert.alert(...) here queues them for <AlertHost />.
// The same call as React Native's Alert.alert, so the screens stay the same. No "@/" imports: tested with plain Node.

export type AlertButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type AlertBox = { id: number; title: string; message: string; buttons: AlertButton[] };

let queue: AlertBox[] = [];
let nextId = 1;
const listeners = new Set<(top: AlertBox | null) => void>();
const tell = () => listeners.forEach((l) => l(queue[0] ?? null));

/** Show a question; with no buttons it gets one "OK" (the text is translated by the window). */
function alert(title: string, message?: string, buttons?: AlertButton[]): void {
  const list = buttons?.length ? buttons : [{ text: 'OK' }];
  queue = [...queue, { id: nextId++, title, message: message ?? '', buttons: list }];
  tell();
}

/** A button was tapped (or the window closed: then the Cancel button's action, if any). */
export function answer(id: number, button?: AlertButton): void {
  const box = queue.find((b) => b.id === id);
  if (!box) return;
  queue = queue.filter((b) => b.id !== id);
  tell();
  (button ?? box.buttons.find((b) => b.style === 'cancel'))?.onPress?.();
}

export function watchAlerts(listener: (top: AlertBox | null) => void): () => void {
  listeners.add(listener);
  listener(queue[0] ?? null);
  return () => listeners.delete(listener);
}

/** The order on the screen: the main action first, Cancel last (like the app's other windows). */
export function buttonOrder(buttons: AlertButton[]): AlertButton[] {
  return [...buttons.filter((b) => b.style !== 'cancel'), ...buttons.filter((b) => b.style === 'cancel')];
}

export const Alert = { alert };
