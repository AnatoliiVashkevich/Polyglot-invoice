// "Remind" on the Money screen (docs/SPEC.md §3): a ready message in the CLIENT's language, one tap away.
// The job's description is in the master's own language, so the message names the job by its date (and the
// invoice number, when there is one), never by the description. No "@/" imports: tested with plain Node.
import { money } from './money.ts';
import { whatsappUrl } from './web-links.ts';

export type ReminderLang = 'en' | 'es' | 'pt' | 'ru' | 'uk';
export type Debt = { date: string; amount: number; number?: string };

const LOCALE: Record<ReminderLang, string> = { en: 'en-US', es: 'es-US', pt: 'pt-BR', ru: 'ru-RU', uk: 'uk-UA' };

const WORDS: Record<ReminderLang, {
  hi: (name: string) => string;
  one: (amount: string, job: string) => string;
  many: (total: string) => string;
  job: (date: string) => string;
  invoice: (n: string, date: string) => string;
  pay: string;
  thanks: string;
  subject: string;
}> = {
  en: {
    hi: (n) => (n ? `Hi ${n}!` : 'Hello!'),
    one: (a, j) => `A friendly reminder: ${a} for ${j} is still unpaid.`,
    many: (t) => `A friendly reminder: ${t} is still unpaid:`,
    job: (d) => `the job on ${d}`,
    invoice: (n, d) => `invoice ${n} (${d})`,
    pay: 'How to pay:',
    thanks: 'Thank you!',
    subject: 'Payment reminder',
  },
  es: {
    hi: (n) => (n ? `¡Hola, ${n}!` : '¡Hola!'),
    one: (a, j) => `Un recordatorio amable: ${a} por ${j} sigue pendiente de pago.`,
    many: (t) => `Un recordatorio amable: ${t} sigue pendiente de pago:`,
    job: (d) => `el trabajo del ${d}`,
    invoice: (n, d) => `la factura ${n} (${d})`,
    pay: 'Cómo pagar:',
    thanks: '¡Gracias!',
    subject: 'Recordatorio de pago',
  },
  pt: {
    hi: (n) => (n ? `Olá, ${n}!` : 'Olá!'),
    one: (a, j) => `Um lembrete amigável: ${a} pelo ${j} ainda não foi pago.`,
    many: (t) => `Um lembrete amigável: ${t} ainda não foi pago:`,
    job: (d) => `serviço de ${d}`,
    invoice: (n, d) => `fatura ${n} (${d})`,
    pay: 'Como pagar:',
    thanks: 'Obrigado!',
    subject: 'Lembrete de pagamento',
  },
  ru: {
    hi: (n) => (n ? `Здравствуйте, ${n}!` : 'Здравствуйте!'),
    one: (a, j) => `Напоминаю: ${a} за ${j} ещё не оплачено.`,
    many: (t) => `Напоминаю: ещё не оплачено ${t}:`,
    job: (d) => `работу ${d}`,
    invoice: (n, d) => `счёт ${n} (${d})`,
    pay: 'Как оплатить:',
    thanks: 'Спасибо!',
    subject: 'Напоминание об оплате',
  },
  uk: {
    hi: (n) => (n ? `Добрий день, ${n}!` : 'Добрий день!'),
    one: (a, j) => `Нагадую: ${a} за ${j} ще не сплачено.`,
    many: (t) => `Нагадую: ще не сплачено ${t}:`,
    job: (d) => `роботу ${d}`,
    invoice: (n, d) => `рахунок ${n} (${d})`,
    pay: 'Як оплатити:',
    thanks: 'Дякую!',
    subject: 'Нагадування про оплату',
  },
};

export const isReminderLang = (x: unknown): x is ReminderLang => typeof x === 'string' && x in WORDS;

function day(iso: string, lang: ReminderLang): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE[lang], { month: 'short', day: 'numeric' });
}

/** The message: hello by first name, what is unpaid, how to pay (if set), thanks and the business name. */
export function reminderText(
  lang: ReminderLang,
  clientName: string,
  debts: Debt[],
  business = '',
  payInfo = '',
): string {
  const w = WORDS[lang];
  const name = clientName.trim().split(/\s+/)[0] ?? '';
  const what = (d: Debt) => (d.number ? w.invoice(d.number, day(d.date, lang)) : w.job(day(d.date, lang)));
  const sorted = [...debts].sort((a, b) => a.date.localeCompare(b.date));
  const lines = [w.hi(name)];
  if (sorted.length === 1) lines.push(w.one(money(sorted[0].amount), what(sorted[0])));
  else {
    const total = sorted.reduce((s, d) => s + Math.round(d.amount * 100), 0) / 100;
    lines.push(w.many(money(total)), ...sorted.map((d) => `• ${what(d)} — ${money(d.amount)}`));
  }
  if (payInfo.trim()) lines.push(`${w.pay} ${payInfo.trim()}`);
  lines.push(business.trim() ? `${w.thanks} ${business.trim()}` : w.thanks);
  return lines.join('\n');
}

export const reminderSubject = (lang: ReminderLang) => WORDS[lang].subject;

/** A text message with the words ready: "?&body=" works on both the iPhone and Android. '' without a number. */
export function smsUrl(phone: string, text: string): string {
  const number = (phone ?? '').replace(/[^\d+]/g, '');
  return number ? `sms:${number}?&body=${encodeURIComponent(text)}` : '';
}

export type PhoneWay = 'sms' | 'whatsapp' | 'mail';

/** On a phone, «Напомнить» offers these, each with the client's number or address and the text ready (owner,
 *  2026-12-13: "не по умолчанию сразу переходить в СМС-сообщение, а дать возможность выбрать, куда перейти"): SMS and
 *  WhatsApp with a phone number, Email with an address. «Other…» (the phone's share window) is always there too. */
export function phoneWays(phone: string, email: string): PhoneWay[] {
  const ways: PhoneWay[] = [];
  if (smsUrl(phone, '')) ways.push('sms');
  if (whatsappUrl(phone)) ways.push('whatsapp');
  if ((email ?? '').trim()) ways.push('mail');
  return ways;
}
