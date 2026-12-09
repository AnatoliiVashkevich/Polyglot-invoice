// What the CLIENT reads, in the client's language (not the app's): the letter that goes with the estimate / invoice
// PDF, and the signature window the client signs on the master's phone. No "@/" imports: tested with plain Node.
import { money } from './money.ts';

export type ClientLang = 'en' | 'es' | 'pt' | 'ru' | 'uk';
export type DocKind = 'estimate' | 'invoice';

type Words = {
  doc: Record<DocKind, string>; // "Estimate" / "Invoice", as the PDF's title says it
  named: (kind: DocKind, number: string) => string; // the document inside a sentence: "invoice INV-0014", "смету EST-0001"
  hi: (name: string) => string;
  attached: (doc: string, total: string) => string; // "Please find invoice INV-0014 for $350 attached."
  from: string; // "from" in the subject
  thanks: [string, string]; // [before the business name, without one]
  sign: { title: string; hint: string; name: string; save: string; clear: string; cancel: string; signFirst: string; nameFirst: string };
};

const WORDS: Record<ClientLang, Words> = {
  en: {
    doc: { estimate: 'Estimate', invoice: 'Invoice' },
    named: (k, n) => (n ? `${k} ${n}` : `the ${k}`),
    hi: (n) => (n ? `Hi ${n},` : 'Hello,'),
    attached: (d, t) => `Please find ${d} for ${t} attached.`,
    from: 'from',
    thanks: ['Thank you,', 'Thank you!'],
    sign: {
      title: 'Approve the estimate',
      hint: 'By signing, you approve the work and the prices in this estimate.',
      name: 'Your name',
      save: 'Sign',
      clear: 'Clear',
      cancel: 'Cancel',
      signFirst: 'Please sign in the white box first.',
      nameFirst: 'Please write your name.',
    },
  },
  es: {
    doc: { estimate: 'Presupuesto', invoice: 'Factura' },
    named: (k, n) => `${k === 'estimate' ? 'el presupuesto' : 'la factura'}${n ? ` ${n}` : ''}`,
    hi: (n) => (n ? `Hola, ${n}:` : 'Hola:'),
    attached: (d, t) => `Le adjunto ${d} por ${t}.`,
    from: 'de',
    thanks: ['Gracias,', '¡Gracias!'],
    sign: {
      title: 'Aprobar el presupuesto',
      hint: 'Al firmar, usted aprueba el trabajo y los precios de este presupuesto.',
      name: 'Su nombre',
      save: 'Firmar',
      clear: 'Borrar',
      cancel: 'Cancelar',
      signFirst: 'Primero firme en el recuadro blanco.',
      nameFirst: 'Escriba su nombre.',
    },
  },
  pt: {
    doc: { estimate: 'Orçamento', invoice: 'Fatura' },
    named: (k, n) => `${k === 'estimate' ? 'o orçamento' : 'a fatura'}${n ? ` ${n}` : ''}`,
    hi: (n) => (n ? `Olá, ${n},` : 'Olá,'),
    attached: (d, t) => `Segue em anexo ${d} no valor de ${t}.`,
    from: 'de',
    thanks: ['Obrigado,', 'Obrigado!'],
    sign: {
      title: 'Aprovar o orçamento',
      hint: 'Ao assinar, você aprova o serviço e os preços deste orçamento.',
      name: 'Seu nome',
      save: 'Assinar',
      clear: 'Limpar',
      cancel: 'Cancelar',
      signFirst: 'Primeiro assine no quadro branco.',
      nameFirst: 'Escreva seu nome.',
    },
  },
  ru: {
    doc: { estimate: 'Смета', invoice: 'Счёт' },
    named: (k, n) => `${k === 'estimate' ? 'смету' : 'счёт'}${n ? ` ${n}` : ''}`,
    hi: (n) => (n ? `Здравствуйте, ${n}!` : 'Здравствуйте!'),
    attached: (d, t) => `Отправляю ${d} на ${t}, файл во вложении.`,
    from: 'от',
    thanks: ['Спасибо,', 'Спасибо!'],
    sign: {
      title: 'Подтвердить смету',
      hint: 'Подписывая, вы подтверждаете работы и цены в этой смете.',
      name: 'Ваше имя',
      save: 'Подписать',
      clear: 'Стереть',
      cancel: 'Отмена',
      signFirst: 'Сначала распишитесь в белом поле.',
      nameFirst: 'Напишите ваше имя.',
    },
  },
  uk: {
    doc: { estimate: 'Кошторис', invoice: 'Рахунок' },
    named: (k, n) => `${k === 'estimate' ? 'кошторис' : 'рахунок'}${n ? ` ${n}` : ''}`,
    hi: (n) => (n ? `Добрий день, ${n}!` : 'Добрий день!'),
    attached: (d, t) => `Надсилаю ${d} на ${t}, файл у вкладенні.`,
    from: 'від',
    thanks: ['Дякую,', 'Дякую!'],
    sign: {
      title: 'Підтвердити кошторис',
      hint: 'Підписуючи, ви підтверджуєте роботи й ціни в цьому кошторисі.',
      name: 'Ваше ім’я',
      save: 'Підписати',
      clear: 'Стерти',
      cancel: 'Скасувати',
      signFirst: 'Спершу розпишіться в білому полі.',
      nameFirst: 'Напишіть ваше ім’я.',
    },
  },
};

export const isClientLang = (x: unknown): x is ClientLang => typeof x === 'string' && x in WORDS;

/** The PDF's language: the client's, else the documents' language from Settings, else English (as the server). */
export function clientLangOf(clientLang: string | null | undefined, docLang: string | null | undefined): ClientLang {
  return isClientLang(clientLang) ? clientLang : isClientLang(docLang) ? docLang : 'en';
}

/** The letter that goes with the PDF (Gmail, the mail app, WhatsApp): subject and text. */
export function docLetter(
  lang: ClientLang,
  doc: { kind: DocKind; number?: string; total: number; clientName?: string },
  business = '',
): { subject: string; body: string } {
  const w = WORDS[lang];
  const first = (doc.clientName ?? '').trim().split(/\s+/)[0] ?? '';
  const name = business.trim();
  return {
    subject: [w.doc[doc.kind], doc.number, name ? `${w.from} ${name}` : ''].filter(Boolean).join(' '),
    body: `${w.hi(first)}\n\n${w.attached(w.named(doc.kind, doc.number ?? ''), money(doc.total))}\n\n${name ? `${w.thanks[0]}\n${name}` : w.thanks[1]}`,
  };
}

/** The signature window's words for the client, and the line with the estimate's number and total. */
export function signWords(lang: ClientLang, doc: { number?: string; total: number }) {
  const w = WORDS[lang];
  return { ...w.sign, what: [w.doc.estimate, doc.number, money(doc.total)].filter(Boolean).join(' · ') };
}
