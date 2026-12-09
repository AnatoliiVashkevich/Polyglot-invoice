// WEB VERSION (owner, 2026-11-30): sending an invoice / estimate from a computer. The browser can't attach a file to
// Gmail or WhatsApp, so the PDF is downloaded and the letter / message opens filled in; the user attaches the PDF.
// Then "Did you send it?" decides Sent (§6x: "Sent" only when really sent). No "@/" imports: tested with plain Node.

import { money as usd } from './money.ts';

export type SendWay = 'gmail' | 'mailapp' | 'whatsapp' | 'download';

/** The letter to the client (in English, like the reminder message): subject and text. */
export function sendLetter(doc: { kind: 'invoice' | 'estimate'; number?: string; total: number; clientName?: string }, business?: string) {
  const what = doc.kind === 'estimate' ? 'Estimate' : 'Invoice';
  const hello = doc.clientName ? `Hi ${doc.clientName.split(' ')[0]},` : 'Hello,';
  const name = doc.number ? `${what.toLowerCase()} ${doc.number}` : `the ${what.toLowerCase()}`;
  const sign = business ? `\n\nThank you,\n${business}` : '\n\nThank you!';
  return {
    subject: `${what}${doc.number ? ` ${doc.number}` : ''}${business ? ` from ${business}` : ''}`,
    body: `${hello}\n\nPlease find ${name} for ${usd(doc.total)} attached.${sign}`,
  };
}

/** The ways offered, in order: Gmail and the mail app need the client's email, WhatsApp needs a phone. */
export function sendWays(email: string, phone: string): SendWay[] {
  return [
    ...(email.trim() ? (['gmail', 'mailapp'] as const) : []),
    ...(phone.replace(/\D/g, '').length >= 7 ? (['whatsapp'] as const) : []),
    'download',
  ];
}

/** How the toast names the way ("Marked as sent via Gmail"). */
export const WAY_NAME: Record<SendWay, string> = { gmail: 'Gmail', mailapp: 'email', whatsapp: 'WhatsApp', download: 'another app' };
