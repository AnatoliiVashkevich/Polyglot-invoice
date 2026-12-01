// WEB VERSION (owner, 2026-11-30): a browser can't read the phone's contacts, so the "search your phone contacts"
// rows never show ('none'); clients are found in the app's own list. Same calls as the iPhone app's contacts.ts.

export type PhoneContact = { id: string; name: string; phone: string; email: string; address: string };

export type ContactsAccess = 'all' | 'limited' | 'denied' | 'undetermined' | 'none';

export async function contactsAccess(): Promise<ContactsAccess> {
  return 'none';
}

export async function pickPhoneContact(): Promise<PhoneContact | 'cancelled' | 'unreadable'> {
  return 'cancelled';
}

export async function loadContacts(): Promise<PhoneContact[]> {
  return [];
}
