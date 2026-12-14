// ✉️ The one window for every message to the client (owner, 2026-12-14: "Использовать этот экран для отправки любого
// сообщения… Добавить сверху окно ввода такое же по сути как в таске. С кнопкой структурировать и кнопку выбора
// языка… перед отправкой шаблона запроса оплаты можно сменить язык… или отредактировать готовый шаблон"): the rules
// of components/message-window.tsx.
// No "@/" imports: tested with plain Node.
import { phoneWays, smsUrl } from './reminder-text.ts';
import { gmailUrl, mailtoUrl, whatsappUrl } from './web-links.ts';

export type MessageWay = 'sms' | 'whatsapp' | 'mail' | 'share' | 'gmail' | 'copy';

/** The ways under the text, each with the client's number or address and the text ready (owner, 2026-12-13: "дать
 *  возможность выбрать, куда перейти… WhatsApp, Telegram, СМС и так далее. Email").
 *  A phone: SMS and WhatsApp with a number, Email with an address, and «Other…» (the phone's share window: Telegram
 *  and the rest) always. A computer: Gmail and the mail app with an address, WhatsApp with a number, and «Copy the
 *  text» always. */
export function messageWays(phone: string, email: string, desktop: boolean): MessageWay[] {
  if (!desktop) return [...phoneWays(phone, email), 'share'];
  const ways: MessageWay[] = [];
  if ((email ?? '').trim()) ways.push('gmail', 'mail');
  if (whatsappUrl(phone)) ways.push('whatsapp');
  ways.push('copy');
  return ways;
}

/** The link that opens the app with the message ready; '' for the ways without one («Other…», «Copy the text»). */
export function wayUrl(way: MessageWay, m: { text: string; subject: string; phone: string; email: string }): string {
  if (way === 'sms') return smsUrl(m.phone, m.text);
  if (way === 'whatsapp') return whatsappUrl(m.phone, m.text);
  if (way === 'mail') return mailtoUrl(m.email, m.subject, m.text);
  if (way === 'gmail') return gmailUrl(m.email, m.subject, m.text);
  return '';
}

/** 🌐 «Перевести»: every language, the client's own marked under it. Nothing is ticked: the app doesn't know which
 *  language the user's own words are in. */
export function translateChoices<L extends string>(names: Record<L, string>, client: string | null | undefined, clientMark: string) {
  return (Object.keys(names) as L[]).map((key) => ({ key, title: names[key], ...(key === client ? { sub: clientMark } : {}) }));
}

/** The text is still the ready one as the app made it (the payment request, the reminder): «Перевести» makes it
 *  again in the new language, from the app's own words (no AI). Changed by hand, by 🎤 or by ✨: the AI translates
 *  the text as it is. ready: the app's last ready text, null = none (the user's own message). */
export const isReady = (text: string, ready: string | null): boolean => ready !== null && text.trim() === ready.trim();

/** Closing would lose words the user wrote (typed, said, tidied, translated by the AI), so the window asks first. An
 *  empty text or the app's ready text closes at once: nothing of the user's is lost. */
export const wouldLose = (text: string, ready: string | null): boolean => !!text.trim() && !isReady(text, ready);
