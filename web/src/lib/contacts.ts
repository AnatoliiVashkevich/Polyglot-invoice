// WEB VERSION (from the old app, owner 2026-12-01): phone contacts in a browser, for "Fill in from…" → Phone contacts.
// Android's Chrome has a contact picker: the person picks one contact, and the site never reads the whole book. The
// iPhone's Safari has none (Apple's rule): there the client screen asks for a contact file (.vcf, lib/vcard.ts).
import { contactFromPicker, type PickedContact } from '@/lib/contact-picker';

export type PhoneContact = { name: string; phone: string; email: string; address: string };

type Picker = { select: (props: string[], opts: { multiple: boolean }) => Promise<PickedContact[]>; getProperties?: () => Promise<string[]> };
const picker = () => (globalThis as { navigator?: { contacts?: Picker } }).navigator?.contacts;

/** The browser can open the phone's contact list (Android's Chrome). */
export const canPickContact = () => !!picker()?.select;

/** One contact the person picked, or null when they closed the list (or the browser said no). */
export async function pickPhoneContact(): Promise<PhoneContact | null> {
  const p = picker();
  if (!p?.select) return null;
  try {
    const have = (await p.getProperties?.().catch(() => null)) ?? ['name', 'tel', 'email'];
    const wanted = ['name', 'tel', 'email', 'address'].filter((x) => have.includes(x));
    const [c] = await p.select(wanted, { multiple: false });
    return c ? contactFromPicker(c) : null;
  } catch {
    return null;
  }
}
