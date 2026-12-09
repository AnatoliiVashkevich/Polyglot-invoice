// WEB VERSION (owner, 2026-11-30): sending an estimate / invoice PDF from a computer. The browser can't attach a file
// to Gmail or WhatsApp, so the PDF is downloaded and the letter / message opens filled in (lib/client-words.ts, in the
// client's language); the user attaches the PDF. No "@/" imports: tested with plain Node.

export type SendWay = 'gmail' | 'mailapp' | 'whatsapp' | 'download';

/** The ways offered, in order: Gmail and the mail app need the client's email, WhatsApp needs a phone. */
export function sendWays(email: string, phone: string): SendWay[] {
  return [
    ...(email.trim() ? (['gmail', 'mailapp'] as const) : []),
    ...(phone.replace(/\D/g, '').length >= 7 ? (['whatsapp'] as const) : []),
    'download',
  ];
}
