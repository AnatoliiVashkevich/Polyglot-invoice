// "Remind" (docs/SPEC.md §3), «💵 Запросить оплату» and «💬 Сообщение» in the task (owner, 2026-12-14): the message
// window (components/message-window.tsx) with the text on top, ready in the client's language (lib/reminder-text.ts)
// or empty for a message of one's own, to change, tidy or put into another language before it goes:
//   a phone    → SMS · WhatsApp · Email, each with the client's number or address and the text ready, and «Other…» =
//                the phone's share window (Telegram and the rest; the client is picked there)
//   a computer → Gmail · my mail app · WhatsApp · copy the text
// The window sends right from the tap in it, so the text may come after a wait (the payment request first puts the
// work's words into the client's language: the AI, as for the PDF).
import { askMessage } from '@/components/message-window';
import { t } from '@/i18n';
import { askAiConsent, translateTexts } from '@/lib/ai';
import type { Settings } from '@/lib/clients';
import { todayIso } from '@/lib/dates';
import type { Entry } from '@/lib/entries';
import {
  alreadyIn,
  isReminderLang,
  reminderSubject,
  reminderText,
  requestSubject,
  requestText,
  workLines,
  type ReminderLang,
} from '@/lib/reminder-text';

type Debtor = Pick<Entry, 'entry_date' | 'amount' | 'inv_number' | 'client_name' | 'client_phone' | 'client_email' | 'client_language'>;
/** The payment request: the debt, plus the job's words and the pay-by day. */
type Asked = Debtor & Pick<Entry, 'description' | 'due_date'>;

/** In the client's language when the client card has one, else in the documents' language. */
function langFor(client: string | null | undefined, settings: Settings | null): ReminderLang {
  if (isReminderLang(client)) return client;
  return isReminderLang(settings?.doc_language) ? settings.doc_language : 'en';
}

/** The reminder's message, in the client's language or the one given. */
export function reminderFor(debts: Debtor[], settings: Settings | null, lang = langFor(debts[0].client_language, settings)) {
  const first = debts[0];
  const text = reminderText(
    lang,
    first.client_name,
    debts.map((d) => ({ date: d.entry_date, amount: Number(d.amount), number: d.inv_number || undefined })),
    settings?.name ?? '',
    settings?.payment_info ?? '',
  );
  return { lang, text, subject: reminderSubject(lang) };
}

/** 📨 «Напомнить»: the window with the reminder. true = it went to an app (or was copied). */
export async function sendReminder(debts: Debtor[], settings: Settings | null, desktop: boolean): Promise<boolean> {
  if (!debts.length) return false;
  const { lang, text } = reminderFor(debts, settings);
  return askMessage({
    title: t('Reminder'),
    text,
    lang,
    client: debts[0].client_language,
    remake: async (other) => reminderFor(debts, settings, other).text,
    subject: reminderSubject,
    phone: debts[0].client_phone ?? '',
    email: (debts[0].client_email ?? '').trim(),
    desktop,
  });
}

/** The work («Что сделать», line by line) in the client's language: lines clearly in it already go as they are, the
 *  others through the AI (with the user's consent). [] = name the job by its day (no words, no consent, or the AI
 *  could not). */
async function workWords(description: string, lang: ReminderLang): Promise<string[]> {
  const lines = workLines(description);
  const todo = lines.filter((line) => !alreadyIn(line, lang));
  if (!todo.length) return lines;
  if (!(await askAiConsent())) return [];
  try {
    const done = await translateTexts(todo, lang);
    let i = 0;
    return lines.map((line) => (alreadyIn(line, lang) ? line : done[i++] || line));
  } catch {
    return [];
  }
}

/** «💵 Запросить оплату»: the window with the work, what it costs, «Пожалуйста, оплатите до…», how to pay. shown: the
 *  text is ready and the window opens (the button stops waiting). true = it went to an app. */
export async function sendPaymentRequest(job: Asked, settings: Settings | null, desktop: boolean, shown?: () => void): Promise<boolean> {
  const make = async (lang: ReminderLang) =>
    requestText(
      lang,
      job.client_name,
      { date: job.entry_date, amount: Number(job.amount), number: job.inv_number || undefined, due: job.due_date, work: await workWords(job.description, lang) },
      settings?.name ?? '',
      settings?.payment_info ?? '',
      todayIso(),
    );
  const lang = langFor(job.client_language, settings);
  const text = await make(lang);
  shown?.();
  return askMessage({
    title: t('Payment request'),
    text,
    lang,
    client: job.client_language,
    remake: make,
    subject: requestSubject,
    phone: job.client_phone ?? '',
    email: (job.client_email ?? '').trim(),
    desktop,
  });
}

/** «💬 Сообщение»: the window with an empty text, to write or say, then the way to send it. The email's subject is the
 *  business's name. true = it went to an app. */
export async function sendText(to: { phone: string; email: string; language: string | null | undefined }, settings: Settings | null, desktop: boolean): Promise<boolean> {
  return askMessage({
    title: t('Message'),
    text: '',
    lang: langFor(to.language, settings),
    client: to.language,
    subject: () => settings?.name ?? '',
    phone: to.phone,
    email: to.email.trim(),
    desktop,
  });
}
