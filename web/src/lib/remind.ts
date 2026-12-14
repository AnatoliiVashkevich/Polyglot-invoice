// "Remind" (docs/SPEC.md §3): the ready message in the client's language.
//   a phone    → the app's list: SMS · WhatsApp · Email, each with the client's number or address and the text ready,
//                and «Other…» = the phone's share window (Telegram and the rest; the client is picked there). With no
//                number and no address, the share window at once (owner, 2026-12-13).
//   a computer → Gmail · my mail app · WhatsApp · copy the text
// Call it right from the tap: browsers open Messages / a new tab only then (so the screen loads the settings first).
import { askChoice } from '@/components/choice-host';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import type { Settings } from '@/lib/clients';
import type { Entry } from '@/lib/entries';
import { isReminderLang, phoneWays, reminderSubject, reminderText, smsUrl, type ReminderLang } from '@/lib/reminder-text';
import { gmailUrl, mailtoUrl, openUrl, whatsappUrl } from '@/lib/web-links';
import { copyText, shareText } from '@/lib/web-share';

type Debtor = Pick<Entry, 'entry_date' | 'amount' | 'inv_number' | 'client_name' | 'client_phone' | 'client_email' | 'client_language'>;

/** The message: in the client's language when the client card has one, else in the documents' language. */
export function reminderFor(debts: Debtor[], settings: Settings | null) {
  const first = debts[0];
  const lang: ReminderLang = isReminderLang(first.client_language)
    ? first.client_language
    : isReminderLang(settings?.doc_language)
      ? settings.doc_language
      : 'en';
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
  const phone = debts[0].client_phone ?? '';
  const email = (debts[0].client_email ?? '').trim();
  const copied = () => showToast({ text: t('Copied. Paste it into a message to the client.') });
  if (!desktop) {
    // the owner, 2026-12-13: "не по умолчанию сразу переходить в СМС-сообщение, а дать возможность выбрать, куда
    // перейти… WhatsApp, Telegram, СМС и так далее. Email"
    const ways = phoneWays(phone, email);
    const look = { sms: { icon: '📱', title: 'SMS', sub: phone }, whatsapp: { icon: '💬', title: 'WhatsApp', sub: phone }, mail: { icon: '✉️', title: t('Email'), sub: email } };
    const key = ways.length
      ? await askChoice(t('How to send the reminder?'), [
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
  const key = await askChoice(t('How to send the reminder?'), [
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
