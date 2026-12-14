// Pure helpers for clients (no @/ imports, so Node can test them: client-tools.test.ts).
//   search, Call / Text / Navigate links, and the two numbers on the client's page.

/** Phone numbers compared by their last 10 digits: "+1 (561) 555-0101" == "561-555-0101". '' if too short. */
export const phoneKey = (p: string) => {
  const digits = (p ?? '').replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-10) : '';
};

/** Search: every typed word is somewhere in the fields, or 3+ typed digits are inside a phone number. */
export function matches(q: string, ...fields: string[]) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = fields.join(' ').toLowerCase();
  const digits = q.replace(/\D/g, '');
  return words.every((w) => hay.includes(w)) || (digits.length >= 3 && fields.some((f) => (f ?? '').replace(/\D/g, '').includes(digits)));
}

const dialable = (phone: string) => (phone ?? '').replace(/[^\d+]/g, '');

/** tel: link, or '' when there is no number. */
export const callUrl = (phone: string) => (dialable(phone) ? `tel:${dialable(phone)}` : '');

/** sms: link (Messages), or '' when there is no number. */
export const textUrl = (phone: string) => (dialable(phone) ? `sms:${dialable(phone)}` : '');

/** Directions in Apple Maps, or '' when there is no address. */
export const mapsUrl = (address: string) =>
  (address ?? '').trim() ? `https://maps.apple.com/?daddr=${encodeURIComponent(address.trim())}` : '';

type MoneyItem = { kind: string; status: string; amount?: number };

/** The client's page: Paid total (paid invoices) and Owes now (invoices sent, waiting for money). In dollars. */
export function clientMoney(items: MoneyItem[]): { paid: number; owes: number } {
  let paid = 0;
  let owes = 0;
  for (const it of items) {
    if (it.kind !== 'invoice') continue;
    const cents = Math.round((it.amount ?? 0) * 100);
    if (it.status === 'paid') paid += cents;
    else if (it.status === 'requested') owes += cents;
  }
  return { paid: paid / 100, owes: owes / 100 };
}

/** Their jobs, newest first (by date, then time). */
export function newestFirst<T extends { date: string; time?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));
}

/** The filter buttons on the client's page. */
export const JOB_FILTERS = ['all', 'invoice', 'estimate', 'task', 'owes'] as const;
export type JobFilter = (typeof JOB_FILTERS)[number];

export function filterJobs<T extends MoneyItem>(items: T[], f: JobFilter): T[] {
  if (f === 'all') return items;
  if (f === 'owes') return items.filter((it) => it.kind === 'invoice' && it.status === 'requested');
  return items.filter((it) => it.kind === f);
}

/** Jobs (already newest first) grouped by month: "2026-11" with how many and the invoiced amount. */
export function monthGroups<T extends MoneyItem & { date: string }>(items: T[]) {
  const groups: { month: string; items: T[]; invoiced: number }[] = [];
  for (const it of items) {
    const month = it.date.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.month !== month) groups.push((g = { month, items: [], invoiced: 0 }));
    g.items.push(it);
    if (it.kind === 'invoice') g.invoiced = Math.round(g.invoiced * 100 + (it.amount ?? 0) * 100) / 100;
  }
  return groups;
}

export type ClientAddress = { label: string; address: string };

/** A client's addresses for "Where is the job?": the main (billing) one first, then the others; no empty or repeated ones. */
export function addressOptions(main: string, others: ClientAddress[] = []): (ClientAddress & { main: boolean })[] {
  const out: (ClientAddress & { main: boolean })[] = [];
  const seen = new Set<string>();
  const add = (a: ClientAddress, isMain: boolean) => {
    const key = a.address.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ label: a.label.trim(), address: a.address.trim(), main: isMain });
  };
  add({ label: '', address: main ?? '' }, true);
  others.forEach((a) => add(a, false));
  return out;
}

type Card = { address: string; addresses?: ClientAddress[] };
const sameAddress = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const onCard = (address: string, card: Card) => addressOptions(card.address, card.addresses).some((o) => sameAddress(o.address, address));

/**
 * The task's address once a person in it is chosen, changed or removed (owner, 2026-12-14: "адрес меняем на тот,
 * который к этому клиенту привязан. Если даже я вручную забил этот адрес… один хрен"): an address on the card of the
 * one we go to (the person at the job, else the one who pays). One of theirs stays (an address button may have chosen
 * it); any other becomes their first one. With none on their card, an address from the other cards goes, and one
 * typed by hand stays.
 */
export function addressAfterPick(current: string, goTo: Card | null, others: (Card | null)[]): string {
  const theirs = goTo ? addressOptions(goTo.address, goTo.addresses) : [];
  if (theirs.some((o) => sameAddress(o.address, current))) return current;
  if (theirs.length) return theirs[0].address;
  return others.some((c) => c && onCard(current, c)) ? '' : current;
}

/** An address that is not on the card of the one we go to: «Добавить новый адрес клиенту?» (owner, 2026-12-14). */
export const isNewAddress = (address: string, card: Card) => !!address.trim() && !onCard(address, card);

/** What the card gets: the address itself when it has none, else one more address. */
export function withAddress(card: Card, address: string): { address: string } | { addresses: ClientAddress[] } {
  const a = address.trim();
  return card.address.trim() ? { addresses: [...(card.addresses ?? []), { label: '', address: a }] } : { address: a };
}

/**
 * The client's page: Upcoming (after today, soonest first; a repeating series only once, its next visit) and
 * History (today and before, newest first). Otherwise a year of weekly visits would bury the real history.
 */
export function splitByToday<T extends { id: string; date: string; time?: string; seriesId?: string }>(items: T[], today: string) {
  const later = items.filter((it) => it.date > today).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const seen = new Set<string>();
  const upcoming = later.filter((it) => {
    if (!it.seriesId) return true;
    if (seen.has(it.seriesId)) return false;
    seen.add(it.seriesId);
    return true;
  });
  const history = newestFirst(items.filter((it) => it.date <= today));
  return { upcoming, history };
}

/** The Clients tab's chips (owner, 2026-12-14: «Ожидаю оплаты "сумма", Оплата просрочена "сумма", запланировано»):
 *  waiting is the money not late yet and late is the money past its day, so the two sums never overlap. */
export type MoneyChip = '' | 'waiting' | 'late' | 'scheduled';
type Counted = { owes?: number; owes_late?: number; scheduled?: number };

/** What a client owes in a chip: waiting = not late yet, late = past its day; with no chip (or «Запланировано») all. */
export function owedIn(c: Counted, chip: MoneyChip): number {
  const late = c.owes_late ?? 0;
  if (chip === 'late') return late;
  if (chip === 'waiting') return Math.round(((c.owes ?? 0) - late) * 100) / 100;
  return c.owes ?? 0;
}

/** The client is in the chip's list (no chip: everyone). */
export const inChip = (c: Counted, chip: MoneyChip) => !chip || (chip === 'scheduled' ? (c.scheduled ?? 0) > 0 : owedIn(c, chip) > 0);

/** The sum on a chip, in cents (no 0.1 + 0.2 problem). */
export const chipSum = (clients: Counted[], chip: 'waiting' | 'late') =>
  clients.reduce((cents, c) => cents + Math.round(owedIn(c, chip) * 100), 0) / 100;

/** Clients tab filters (owner, 2026-11-20). Several can be on at once = clients with ANY of them; none = everyone. */
export const CLIENT_FILTERS = [
  { key: 'action', label: '⚠️ Needs action' },
  { key: 'owes', label: 'Owes you' },
  { key: 'late', label: 'Late payment' },
  { key: 'not_sent', label: 'Not sent' },
  { key: 'upcoming', label: 'Upcoming job' },
] as const;
export type ClientFilter = (typeof CLIENT_FILTERS)[number]['key'];

type Filterable = { name: string; owes?: number; flags?: string[] };

export const hasFilter = (c: Filterable, f: ClientFilter) => (f === 'owes' ? (c.owes ?? 0) > 0 : !!c.flags?.includes(f));

/** The list for the chips that are on; with "Owes you" on, the biggest debt comes first. */
export function filterClients<T extends Filterable>(clients: T[], on: readonly ClientFilter[]): T[] {
  if (!on.length) return clients;
  const shown = clients.filter((c) => on.some((f) => hasFilter(c, f)));
  return on.includes('owes') ? shown.sort((a, b) => (b.owes ?? 0) - (a.owes ?? 0) || a.name.localeCompare(b.name)) : shown;
}

/**
 * 📤 Share on the client's page (owner, 2026-11-22): the client's info as plain text — name, phone, email, every
 * address (with its name). Notes and money stay private.
 */
export function clientCard(c: { name: string; phone: string; email: string; address: string; addresses?: ClientAddress[] }, other = 'Other') {
  const lines = [c.name.trim(), c.phone.trim() && `📞 ${c.phone.trim()}`, c.email.trim() && `✉️ ${c.email.trim()}`];
  for (const a of addressOptions(c.address, c.addresses)) lines.push(`📍 ${a.main ? '' : `${a.label || other}: `}${a.address}`);
  return lines.filter(Boolean).join('\n');
}

/** What a client's card lacks for a document (owner, 2026-12-03: Review points it out): 'address', 'email', 'phone'
 *  (English: the screen translates them). */
export function missingInfo(c: { address?: string; email?: string; phone?: string }): string[] {
  return [
    !(c.address ?? '').trim() && 'address',
    !(c.email ?? '').trim() && 'email',
    !(c.phone ?? '').trim() && 'phone',
  ].filter(Boolean) as string[];
}
