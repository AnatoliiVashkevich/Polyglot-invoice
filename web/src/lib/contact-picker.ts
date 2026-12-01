// WEB VERSION: what a browser's contact picker gives → the app's contact. No "@/" imports: tested with plain Node.

export type PickedContact = {
  name?: string[];
  tel?: string[];
  email?: string[];
  address?: { addressLine?: string[]; city?: string; region?: string; postalCode?: string; country?: string }[];
};

export function contactFromPicker(c: PickedContact): { id: string; name: string; phone: string; email: string; address: string } {
  const a = c.address?.[0];
  const address = a
    ? [(a.addressLine ?? []).join(' '), a.city, [a.region, a.postalCode].filter(Boolean).join(' ')].map((x) => (x ?? '').trim()).filter(Boolean).join(', ')
    : '';
  return {
    id: '',
    name: (c.name?.[0] ?? '').trim(),
    phone: (c.tel?.[0] ?? '').trim(),
    email: (c.email?.[0] ?? '').trim(),
    address,
  };
}
