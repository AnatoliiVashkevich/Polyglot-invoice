// WEB VERSION (owner, 2026-12-01): phone contacts in a browser. Android's Chrome has a contact picker (the person
// picks one contact; the site never reads the whole book) → "📇 Pick from phone contacts". The iPhone's Safari has
// none (Apple's rule), so there the row never shows and clients are typed. Same calls as the iPhone app's contacts.ts.
import { contactFromPicker, type PickedContact } from '@/lib/contact-picker';

export type PhoneContact = { id: string; name: string; phone: string; email: string; address: string };

// 'picker' = the browser can open its contact picker (web only); 'none' = no way to reach the contacts here
export type ContactsAccess = 'all' | 'limited' | 'denied' | 'undetermined' | 'picker' | 'none';

type Picker = { select: (props: string[], opts: { multiple: boolean }) => Promise<PickedContact[]>; getProperties?: () => Promise<string[]> };
const picker = () => (globalThis as { navigator?: { contacts?: Picker } }).navigator?.contacts;

export async function contactsAccess(): Promise<ContactsAccess> {
  return picker()?.select ? 'picker' : 'none';
}

export async function pickPhoneContact(): Promise<PhoneContact | 'cancelled' | 'unreadable'> {
  const p = picker();
  if (!p?.select) return 'unreadable';
  try {
    const have = (await p.getProperties?.().catch(() => null)) ?? ['name', 'tel', 'email'];
    const wanted = ['name', 'tel', 'email', 'address'].filter((x) => have.includes(x));
    const [c] = await p.select(wanted, { multiple: false });
    return c ? contactFromPicker(c) : 'cancelled';
  } catch {
    return 'cancelled'; // closed, or the browser said no
  }
}

/** A browser can't list the whole book: the picker shows it instead. */
export async function loadContacts(): Promise<PhoneContact[]> {
  return [];
}
