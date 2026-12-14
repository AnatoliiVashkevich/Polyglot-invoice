// "Remind" (docs/SPEC.md §3) and «💵 Запросить оплату» in the task (owner, 2026-12-14): the ready message in the
// client's language (lib/reminder-text.ts), sent the same way:
//   a phone    → the app's list: SMS · WhatsApp · Email, each with the client's number or address and the text ready,
//                and «Other…» = the phone's share window (Telegram and the rest; the client is picked there). With no
//                number and no address, the share window at once (owner, 2026-12-13).
//   a computer → Gmail · my mail app · WhatsApp · copy the text
// Call it right from the tap: browsers open Messages / a new tab only then (so the screen loads the settings first).
// The payment request first puts the work's words into the client's language (the AI, as for the PDF), so its tap
// in the list is a new one: the list always shows there.
import { askChoice } from '@/components/choice-host';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { askAiConsent, translateTexts } from '@/lib/ai';
import type { Settings } from '@/lib/clients';
import { todayIso } from '@/lib/dates';
import type { Entry } from '@/lib/entries';
import {
  alreadyIn,
  isReminderLang,
  phoneWays,
  reminderSubject,
  reminderText,
  requestSubject,
  requestText,
  smsUrl,
  workLines,
  type ReminderLang,
} from '@/lib/reminder-text';
import { gmailUrl, mailtoUrl, openUrl, whatsappUrl } from '@/lib/web-links';
import { copyText, shareText } from '@/lib/web-share';

type Debtor = Pick<Entry, 'entry_date' | 'amount' | 'inv_number' | 'client_name' | 'client_phone' | 'client_email' | 'client_language'>;
/** The payment request: the debt, plus the job's words and the pay-by day. */
type Asked = Debtor & Pick<Entry, 'description' | 'due_date'>;
type Message = { text: string; subject: string; phone: string; email: string };

/** In the client's language when the client card has one, else in the documents' language. */
function langFor(client: string | null | undefined, settings: Settings | null): ReminderLang {
  if (isReminderLang(client)) return client;
  return isReminderLang(settings?.doc_language) ? settings.doc_language : 'en';
}

/** The reminder's message. */
export function reminderFor(debts: Debtor[], settings: Settings | null) {
  const first = debts[0];
  const lang = langFor(first.client_language, settings);
  const text = reminderText(
    lang,
    first.client_name,
    debts.map((d) => ({ date: d.entry_date, amount: Number(d.amount), number: d.inv_number || undefined })),
    settings?.name ?? '',
    settings?.payment_info ?? '',
  );
  return { lang, text, subject: reminderSubject(lang) };
}

/** true = it went to an app (or was copied). */
export async function sendReminder(debts: Debtor[], settings: Settings | null, desktop: boolean): Promise<boolean> {
  if (!debts.length) return false;
  const { text, subject } = reminderFor(debts, settings);
  const to = { phone: debts[0].client_phone ?? '', email: (debts[0].client_email ?? '').trim() };
  return sendMessage({ text, subject, ...to }, t('How to send the reminder?'), desktop, false);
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

/** «💵 Запросить оплату»: the work, what it costs, «Пожалуйста, оплатите до…», how to pay. true = it went to an app. */
export async function sendPaymentRequest(job: Asked, settings: Settings | null, desktop: boolean): Promise<boolean> {
  const lang = langFor(job.client_language, settings);
  const work = await workWords(job.description, lang);
  const text = requestText(
    lang,
    job.client_name,
    { date: job.entry_date, amount: Number(job.amount), number: job.inv_number || undefined, due: job.due_date, work },
    settings?.name ?? '',
    settings?.payment_info ?? '',
    todayIso(),
  );
  const to = { phone: job.client_phone ?? '', email: (job.client_email ?? '').trim() };
  return sendMessage({ text, subject: requestSubject(lang), ...to }, t('How to send the payment request?'), desktop, true);
}

/** The list of ways, then the chosen app with the text ready. waited: the text came after a wait, so even with no
 *  number and no address the list shows (with «Other…»): the share window opens only from a fresh tap. */
async function sendMessage({ text, subject, phone, email }: Message, question: string, desktop: boolean, waited: boolean): Promise<boolean> {
  const copied = () => showToast({ text: t('Copied. Paste it into a message to the client.') });
  if (!desktop) {
    // the owner, 2026-12-13: "не по умолчанию сразу переходить в СМС-сообщение, а дать возможность выбрать, куда
    // перейти… WhatsApp, Telegram, СМС и так далее. Email"
    const ways = phoneWays(phone, email);
    const look = { sms: { icon: '📱', title: 'SMS', sub: phone }, whatsapp: { icon: '💬', title: 'WhatsApp', sub: phone }, mail: { icon: '✉️', title: t('Email'), sub: email } };
    const key =
      ways.length || waited
        ? await askChoice(question, [
            ...ways.map((way) => ({ key: way, ...look[way] })),
            { key: 'share', icon: '📤', title: `${t('Other')}…`, sub: t('Telegram and others: you pick the client there') },
          ])
        : 'share';
    if (!key) return false;
    // each right from the tap in the list: a browser opens another app only then
    if (key === 'sms') openUrl(smsUrl(phone, text));
    else if (key === 'whatsapp') openUrl(whatsappUrl(phone, text));
    else if (key === 'mail') openUrl(mailtoUrl(email, subject, text));
    else {
      const how = await shareText(text);
      if (how === 'copied') copied();
      return how === 'shared' || how === 'copied';
    }
    return true;
  }
  const key = await askChoice(question, [
    ...(email
      ? [
          { key: 'gmail', icon: '📧', title: 'Gmail', sub: email },
          { key: 'mail', icon: '✉️', title: t('My mail app'), sub: t('Outlook, Mail and others') },
        ]
      : []),
    ...(whatsappUrl(phone) ? [{ key: 'whatsapp', icon: '💬', title: 'WhatsApp', sub: phone }] : []),
    { key: 'copy', icon: '📋', title: t('Copy the text'), sub: t('Paste it where you write to the client') },
  ]);
  if (!key) return false;
  if (key === 'gmail') openUrl(gmailUrl(email, subject, text));
  else if (key === 'mail') openUrl(mailtoUrl(email, subject, text));
  else if (key === 'whatsapp') openUrl(whatsappUrl(phone, text));
  else {
    const ok = await copyText(text);
    if (ok) copied();
    else showToast({ text: t('Could not copy.') });
    return ok;
  }
  return true;
}
