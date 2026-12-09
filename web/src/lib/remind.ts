// "Remind" (docs/SPEC.md §3): the ready message in the client's language goes out in one tap.
//   a phone    → Messages with the words ready (no phone number: the email app; neither: the phone's share window)
//   a computer → Gmail · my mail app · WhatsApp · copy the text
// Call it right from the tap: browsers open Messages / a new tab only then (so the screen loads the settings first).
import { askChoice } from '@/components/choice-host';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import type { Settings } from '@/lib/clients';
import type { Entry } from '@/lib/entries';
import { isReminderLang, reminderSubject, reminderText, smsUrl, type ReminderLang } from '@/lib/reminder-text';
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
    if (smsUrl(phone, text)) {
      openUrl(smsUrl(phone, text));
      return true;
    }
    if (email) {
      openUrl(mailtoUrl(email, subject, text));
      return true;
    }
    const how = await shareText(text);
    if (how === 'copied') copied();
    return how === 'shared' || how === 'copied';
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
