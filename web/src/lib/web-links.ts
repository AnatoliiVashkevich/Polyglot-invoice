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
