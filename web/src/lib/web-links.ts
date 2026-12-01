// The web version (web/, owner 2026-11-29): links that work from a computer's browser.
//   Email: Gmail in the browser, or the computer's own mail app (mailto:). WhatsApp: wa.me (the app or WhatsApp Web).
//   Navigate: Google Maps (Apple Maps is only on Apple devices).
// No "@/" imports: tested with plain Node.

const q = encodeURIComponent;

/** A new Gmail letter, filled in. */
export function gmailUrl(to: string, subject = '', body = ''): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${q(to.trim())}&su=${q(subject)}&body=${q(body)}`;
}

/** A letter in the computer's own mail app (Outlook, Mail…). */
export function mailtoUrl(to: string, subject = '', body = ''): string {
  const parts = [subject && `subject=${q(subject)}`, body && `body=${q(body)}`].filter(Boolean);
  return `mailto:${to.trim()}${parts.length ? `?${parts.join('&')}` : ''}`;
}

/** WhatsApp to this number with the text ready ('' without a number). US numbers of 10 digits get the 1 in front. */
export function whatsappUrl(phone: string, text = ''): string {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) digits = `1${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${q(text)}` : ''}`;
}

/** Directions in Google Maps ('' without an address). */
export function googleMapsUrl(address: string): string {
  return (address ?? '').trim() ? `https://www.google.com/maps/dir/?api=1&destination=${q(address.trim())}` : '';
}

/** tel:, sms:, mailto: hand off to the phone's own app (Phone, Messages, Mail). */
export const opensAnApp = (url: string) => /^(tel|sms|mailto):/i.test(url);

/** Open a link the way a phone's browser passes it on: tel: / sms: / mailto: in the same tab (iPhone Safari does not
 *  hand a new tab with them to Messages: owner, 2026-12-01, "Text does not open Messages"), web pages in a new tab. */
export function openUrl(url: string, w: { location: { href: string }; open: (u: string, target: string, features: string) => unknown } = globalThis as never): void {
  if (opensAnApp(url)) w.location.href = url;
  else w.open(url, '_blank', 'noopener');
}
