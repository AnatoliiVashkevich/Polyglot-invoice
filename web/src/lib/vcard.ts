// WEB VERSION (owner, 2026-12-01): "📇 From a contact file". A browser on an iPhone can't open the phone's contacts
// (Apple's rule), but the iPhone saves any contact — or a whole list of them — as a contact file (.vcf, vCard):
// Contacts → Share Contact → Save to Files. This reads that file. No "@/" imports: tested with plain Node.
import { phoneKey } from './client-tools.ts';

export type FileContact = { name: string; phone: string; email: string; address: string };

/** Every contact in a .vcf file (one or many); a card without any name is left out. */
export function parseVCards(text: string): FileContact[] {
  // a long line goes on in the next line that starts with a space or a tab
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const found: FileContact[] = [];
  let card: { fn: string; n: string; tel: string[]; email: string[]; adr: string[]; org: string } | null = null;
  for (const raw of lines) {
    const colon = raw.indexOf(':');
    if (colon < 0) continue;
    const head = raw.slice(0, colon);
    let value = raw.slice(colon + 1);
    const params = head.split(';');
    const key = params[0].replace(/^item\d+\./i, '').toUpperCase(); // iPhone: "item1.TEL"
    if (/ENCODING=QUOTED-PRINTABLE/i.test(head)) value = quotedPrintable(value); // old phones
    if (key === 'BEGIN' && value.trim().toUpperCase() === 'VCARD') card = { fn: '', n: '', tel: [], email: [], adr: [], org: '' };
    else if (!card) continue;
    else if (key === 'END') {
      const name = card.fn || card.n || card.org;
      if (name) found.push({ name, phone: best(card.tel), email: card.email[0] ?? '', address: card.adr[0] ?? '' });
      card = null;
    } else if (key === 'FN') card.fn = unescape(value).trim();
    else if (key === 'N') card.n = nameFromN(value);
    else if (key === 'ORG') card.org = unescape(value.split(';')[0]).trim();
    else if (key === 'TEL') card.tel.push((/PREF|CELL|MOBILE/i.test(head) ? '!' : '') + unescape(value).trim());
    else if (key === 'EMAIL') card.email.push(unescape(value).trim());
    else if (key === 'ADR') {
      const a = addressFromAdr(value);
      if (a) card.adr.push(a);
    }
  }
  return found;
}

/** Which contacts are already clients (same phone number or email): those are not added again. */
export function alreadyClient(c: FileContact, clients: { phone: string; email: string }[]): boolean {
  const phone = phoneKey(c.phone);
  const email = c.email.trim().toLowerCase();
  return clients.some((k) => (!!phone && phoneKey(k.phone) === phone) || (!!email && k.email.trim().toLowerCase() === email));
}

// the mobile or preferred number first, else the first one
function best(tels: string[]): string {
  const pick = tels.find((x) => x.startsWith('!')) ?? tels[0] ?? '';
  return pick.replace(/^!/, '');
}

// N:Last;First;Middle;Prefix;Suffix → "First Middle Last"
function nameFromN(value: string): string {
  const [last = '', first = '', middle = ''] = splitParts(value);
  return [first, middle, last].map((x) => x.trim()).filter(Boolean).join(' ');
}

// ADR:PO box;extended;street;city;region;zip;country → "street, city, region zip"
function addressFromAdr(value: string): string {
  const [, extended = '', street = '', city = '', region = '', zip = ''] = splitParts(value);
  const streetLine = [street, extended].map((x) => x.replace(/\n/g, ' ').trim()).filter(Boolean).join(' ');
  return [streetLine, city.trim(), [region.trim(), zip.trim()].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

// split on ";" that is not "\;", then undo the escapes
function splitParts(value: string): string[] {
  return value.split(/(?<!\\);/).map(unescape);
}

function unescape(v: string): string {
  return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

function quotedPrintable(v: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '=' && /^[0-9A-F]{2}$/i.test(v.slice(i + 1, i + 3))) {
      bytes.push(parseInt(v.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(v.charCodeAt(i));
  }
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

/** Clients → a contact file (.vcf) the phone's Contacts can add ("Add all contacts"), and our reader reads back. */
export function toVCards(people: { name: string; phone?: string; email?: string; address?: string }[]): string {
  const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  return people
    .map((p) => {
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(p.name.trim())}`, `N:;${esc(p.name.trim())};;;`];
      if (p.phone?.trim()) lines.push(`TEL;TYPE=CELL:${esc(p.phone.trim())}`);
      if (p.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${esc(p.email.trim())}`);
      if (p.address?.trim()) lines.push(`ADR;TYPE=WORK:;;${esc(p.address.trim())};;;;`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    })
    .join('\r\n');
}
