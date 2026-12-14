// "Remind" on the Money screen (docs/SPEC.md §3) and «💵 Запросить оплату» in the task (owner, 2026-12-14): a ready
// message in the CLIENT's language, one tap away. Polite, never blaming (owner: "Мне не очень нравится формулировка,
// типа «все еще не оплачено»… как будто бы обвинение"). The reminder names the job by its date (and the invoice
// number, when there is one); the payment request also says what was done, in words the app has put into the
// client's language (lib/remind.ts). No "@/" imports: tested with plain Node.
import { money } from './money.ts';
import { whatsappUrl } from './web-links.ts';

export type ReminderLang = 'en' | 'es' | 'pt' | 'ru' | 'uk';
export type Debt = { date: string; amount: number; number?: string };
/** The payment request: the job's day and amount; the invoice number, the pay-by day and its words if there are. */
export type Job = Debt & { due?: string | null; what?: string };

const LOCALE: Record<ReminderLang, string> = { en: 'en-US', es: 'es-US', pt: 'pt-BR', ru: 'ru-RU', uk: 'uk-UA' };

const WORDS: Record<ReminderLang, {
  hi: (name: string) => string;
  one: (amount: string, job: string) => string; // the reminder of one debt
  many: (total: string) => string; // the reminder of several: the list follows
  job: (date: string) => string; // "for the job on Dec 3"
  invoice: (n: string, date: string) => string; // "for invoice INV-0007 (Dec 5)"
  item: (date: string) => string; // a line of the list
  invoiceItem: (n: string, date: string) => string;
  ignore: string; // the reminder: maybe the money is already on its way
  done: (what: string, date: string) => string; // the payment request
  doneOn: (date: string) => string; // … when the job has no words
  due: (amount: string) => string;
  dueInvoice: (n: string) => string;
  dueBy: (date: string) => string;
  pay: string;
  thanks: string;
  subject: string;
  requestSubject: string;
}> = {
  en: {
    hi: (n) => (n ? `Hi ${n}!` : 'Hello!'),
    one: (a, j) => `Just a friendly reminder about the payment of ${a} ${j}`,
    many: (t) => `Just a friendly reminder about the payment of ${t}:`,
    job: (d) => `for the job on ${d}`,
    invoice: (n, d) => `for invoice ${n} (${d})`,
    item: (d) => `the job on ${d}`,
    invoiceItem: (n, d) => `invoice ${n} (${d})`,
    ignore: "If you've already paid, please ignore this message.",
    done: (w, d) => `The job is done: ${w} (${d})`,
    doneOn: (d) => `The job on ${d} is done`,
    due: (a) => `Amount due: ${a}`,
    dueInvoice: (n) => ` (invoice ${n})`,
    dueBy: (d) => `, by ${d}`,
    pay: 'How to pay:',
    thanks: 'Thank you!',
    subject: 'Payment reminder',
    requestSubject: 'Payment for the job',
  },
  es: {
    hi: (n) => (n ? `¡Hola, ${n}!` : '¡Hola!'),
    one: (a, j) => `Solo un recordatorio amable del pago de ${a} ${j}`,
    many: (t) => `Solo un recordatorio amable del pago de ${t}:`,
    job: (d) => `por el trabajo del ${d}`,
    invoice: (n, d) => `por la factura ${n} (${d})`,
    item: (d) => `el trabajo del ${d}`,
    invoiceItem: (n, d) => `la factura ${n} (${d})`,
    ignore: 'Si ya pagó, no tenga en cuenta este mensaje.',
    done: (w, d) => `El trabajo está terminado: ${w} (${d})`,
    doneOn: (d) => `El trabajo del ${d} está terminado`,
    due: (a) => `Total a pagar: ${a}`,
    dueInvoice: (n) => ` (factura ${n})`,
    dueBy: (d) => `, hasta el ${d}`,
    pay: 'Cómo pagar:',
    thanks: '¡Gracias!',
    subject: 'Recordatorio de pago',
    requestSubject: 'Pago del trabajo',
  },
  pt: {
    hi: (n) => (n ? `Olá, ${n}!` : 'Olá!'),
    one: (a, j) => `Só um lembrete amigável sobre o pagamento de ${a} ${j}`,
    many: (t) => `Só um lembrete amigável sobre o pagamento de ${t}:`,
    job: (d) => `pelo serviço de ${d}`,
    invoice: (n, d) => `pela fatura ${n} (${d})`,
    item: (d) => `serviço de ${d}`,
    invoiceItem: (n, d) => `fatura ${n} (${d})`,
    ignore: 'Se você já pagou, desconsidere esta mensagem.',
    done: (w, d) => `O serviço está concluído: ${w} (${d})`,
    doneOn: (d) => `O serviço de ${d} está concluído`,
    due: (a) => `Valor a pagar: ${a}`,
    dueInvoice: (n) => ` (fatura ${n})`,
    dueBy: (d) => `, até ${d}`,
    pay: 'Como pagar:',
    thanks: 'Obrigado!',
    subject: 'Lembrete de pagamento',
    requestSubject: 'Pagamento do serviço',
  },
  ru: {
    hi: (n) => (n ? `Здравствуйте, ${n}!` : 'Здравствуйте!'),
    one: (a, j) => `Небольшое напоминание об оплате: ${a} ${j}`,
    many: (t) => `Небольшое напоминание об оплате, всего ${t}:`,
    job: (d) => `за работу ${d}`,
    invoice: (n, d) => `по счёту ${n} (${d})`,
    item: (d) => `работа ${d}`,
    invoiceItem: (n, d) => `счёт ${n} (${d})`,
    ignore: 'Если вы уже оплатили, просто не обращайте внимания на это сообщение.',
    done: (w, d) => `Работа выполнена: ${w} (${d})`,
    doneOn: (d) => `Работа ${d} выполнена`,
    due: (a) => `К оплате: ${a}`,
    dueInvoice: (n) => ` (счёт ${n})`,
    dueBy: (d) => `, до ${d}`,
    pay: 'Как оплатить:',
    thanks: 'Спасибо!',
    subject: 'Напоминание об оплате',
    requestSubject: 'Оплата за работу',
  },
  uk: {
    hi: (n) => (n ? `Добрий день, ${n}!` : 'Добрий день!'),
    one: (a, j) => `Невелике нагадування про оплату: ${a} ${j}`,
    many: (t) => `Невелике нагадування про оплату, всього ${t}:`,
    job: (d) => `за роботу ${d}`,
    invoice: (n, d) => `за рахунком ${n} (${d})`,
    item: (d) => `робота ${d}`,
    invoiceItem: (n, d) => `рахунок ${n} (${d})`,
    ignore: 'Якщо ви вже оплатили, просто не зважайте на це повідомлення.',
    done: (w, d) => `Роботу виконано: ${w} (${d})`,
    doneOn: (d) => `Роботу ${d} виконано`,
    due: (a) => `До сплати: ${a}`,
    dueInvoice: (n) => ` (рахунок ${n})`,
    dueBy: (d) => `, до ${d}`,
    pay: 'Як оплатити:',
    thanks: 'Дякую!',
    subject: 'Нагадування про оплату',
    requestSubject: 'Оплата за роботу',
  },
};

export const isReminderLang = (x: unknown): x is ReminderLang => typeof x === 'string' && x in WORDS;

function day(iso: string, lang: ReminderLang): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE[lang], { month: 'short', day: 'numeric' });
}

/** A sentence's end: a date may end with a period already («3 дек.»), so never two. */
const dot = (text: string) => (text.endsWith('.') ? text : `${text}.`);

const firstName = (clientName: string) => clientName.trim().split(/\s+/)[0] ?? '';

/** The end of every message: how to pay (if set), then thanks and the business name. */
function closing(lang: ReminderLang, business: string, payInfo: string, extra: string[] = []): string[] {
  const w = WORDS[lang];
  return [
    ...(payInfo.trim() ? [`${w.pay} ${payInfo.trim()}`] : []),
    ...extra,
    business.trim() ? `${w.thanks} ${business.trim()}` : w.thanks,
  ];
}

/** The reminder: hello by first name, what is unpaid (gently), how to pay, "already paid? ignore this", thanks. */
export function reminderText(
  lang: ReminderLang,
  clientName: string,
  debts: Debt[],
  business = '',
  payInfo = '',
): string {
  const w = WORDS[lang];
  const sorted = [...debts].sort((a, b) => a.date.localeCompare(b.date));
  const lines = [w.hi(firstName(clientName))];
  if (sorted.length === 1) {
    const d = sorted[0];
    lines.push(dot(w.one(money(d.amount), d.number ? w.invoice(d.number, day(d.date, lang)) : w.job(day(d.date, lang)))));
  } else {
    const total = sorted.reduce((s, d) => s + Math.round(d.amount * 100), 0) / 100;
    const item = (d: Debt) => (d.number ? w.invoiceItem(d.number, day(d.date, lang)) : w.item(day(d.date, lang)));
    lines.push(w.many(money(total)), ...sorted.map((d) => `• ${item(d)} — ${money(d.amount)}`));
  }
  return [...lines, ...closing(lang, business, payInfo, [w.ignore])].join('\n');
}

export const reminderSubject = (lang: ReminderLang) => WORDS[lang].subject;

/** «💵 Запросить оплату»: hello, the job is done (what it was, when), the amount (the invoice number; the pay-by day
 *  when it is later than today), how to pay, thanks. what: the job's words in the client's language ('' = by date). */
export function requestText(
  lang: ReminderLang,
  clientName: string,
  job: Job,
  business = '',
  payInfo = '',
  today = '',
): string {
  const w = WORDS[lang];
  const date = day(job.date, lang);
  const what = (job.what ?? '').trim().replace(/[\s.;:,!]+$/, '');
  const short = what.length > 120 ? `${what.slice(0, 119).trimEnd()}…` : what;
  const due = [
    w.due(money(job.amount)),
    job.number ? w.dueInvoice(job.number) : '',
    job.due && job.due > today ? w.dueBy(day(job.due, lang)) : '',
  ].join('');
  const done = short ? w.done(short, date) : w.doneOn(date);
  return [w.hi(firstName(clientName)), dot(done), dot(due), ...closing(lang, business, payInfo)].join('\n');
}

export const requestSubject = (lang: ReminderLang) => WORDS[lang].requestSubject;

/** The words are clearly in this language already (Cyrillic for ru / uk; server/ai.py already_in): they go into the
 *  message as they are, with no AI. Other languages can't be told apart by their letters, so the AI is asked. */
export function alreadyIn(text: string, lang: ReminderLang): boolean {
  if (lang !== 'ru' && lang !== 'uk') return false;
  const letters = [...text].filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
  const cyrillic = letters.filter((ch) => ch >= 'Ѐ' && ch <= 'ӿ').length;
  if (!letters.length || cyrillic / letters.length < 0.8) return false;
  const ukrainian = /[іїєґ]/i.test(text);
  return lang === 'uk' ? ukrainian : !ukrainian;
}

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
