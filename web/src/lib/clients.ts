// Clients, settings and invoice numbers from the server.
import { api } from '@/lib/api';
import type { Lang } from '@/i18n';
import type { ClientAddress } from '@/lib/client-tools';
import type { TaxAppliesTo } from '@/lib/invoice-math';

export type Client = {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  preferred_language: '' | Lang;
  addresses?: ClientAddress[]; // other job addresses (address = the billing one)
  last_used?: string; // when their newest job was created ('' = never)
  paid?: number; // the Clients list: all paid invoices
  owes?: number; // the Clients list: invoices sent and waiting for money
  flags?: string[]; // the Clients list filters: action, late, not_sent, upcoming (server job_flags)
};

export type ClientDraft = Omit<Client, 'id' | 'notes' | 'last_used' | 'paid' | 'owes' | 'addresses'> & { id?: string; fromContacts?: boolean };

export type Settings = {
  name: string;
  phone: string;
  email: string;
  address: string;
  payment_info: string;
  doc_language: Lang;
  app_language?: Lang; // the user's own language (writing, "Check in my language")
  trade?: string; // "What kind of work do you do?" — the AI reads words in this sense
  signature?: string; // web: the owner's signature (a PNG data URL) printed on invoices / estimates; '' = none
  tax_rate: number | string;
  tax_applies_to: TaxAppliesTo;
  due_days: 0 | 7 | 15 | 30;
  invoice_terms: string;
};

export const fetchClients = () => api<Client[]>('/api/clients');

export const getClient = (id: string) => api<Client>(`/api/clients/${id}`);

export type ClientFields = Pick<Client, 'name' | 'phone' | 'email' | 'address' | 'notes' | 'preferred_language'> & {
  addresses: ClientAddress[];
};

/** "＋ Another address" while making a job: added to the client, returns the client as it is now. */
export const addClientAddress = (client: Client, a: ClientAddress) =>
  api<Client>(`/api/clients/${client.id}`, { method: 'PATCH', body: { addresses: [...(client.addresses ?? []), a] } });

/** The client page's Edit / New client: create (id empty) or update. */
export const storeClient = (fields: ClientFields, id?: string) =>
  id
    ? api<Client>(`/api/clients/${id}`, { method: 'PATCH', body: fields })
    : api<Client>('/api/clients', { method: 'POST', body: fields });

export const deleteClient = (id: string) => api<void>(`/api/clients/${id}`, { method: 'DELETE' });

export const fetchSettings = () => api<Settings>('/api/settings');

export const fetchNextNumber = (kind: 'invoice' | 'estimate') =>
  api<{ number: string }>(`/api/next-number?kind=${kind}`).then((r) => r.number);

const FIELDS = ['name', 'phone', 'email', 'address', 'preferred_language'] as const;

/** Save the customer from step 2: new → created (a phone contact reuses a matching client), changed → updated. */
export async function saveClient(draft: ClientDraft, original?: Client): Promise<Client> {
  const body = Object.fromEntries(FIELDS.map((k) => [k, String(draft[k] ?? '').trim()]));
  if (!draft.id) {
    return api<Client>('/api/clients', { method: 'POST', body: { ...body, use_existing: !!draft.fromContacts } });
  }
  const changed = Object.fromEntries(Object.entries(body).filter(([k, v]) => original?.[k as keyof Client] !== v));
  if (!original || Object.keys(changed).length === 0) return original ?? (await api<Client>(`/api/clients/${draft.id}`));
  return api<Client>(`/api/clients/${draft.id}`, { method: 'PATCH', body: changed });
}

/** "The client's info could be tidier" (owner, 2026-12-03): suggested fixes, "was → becomes" — the address via the US
 *  Census Bureau's free checker (full, with the ZIP), name / phone / email by plain rules. Nothing changes until he
 *  says yes. address_checked = false: the address wasn't found, the app says "check it". */
export type TidyFix = { field: 'name' | 'phone' | 'email' | 'address'; before: string; after: string };
export const tidyClient = (c: { name: string; phone: string; email: string; address: string }) =>
  api<{ fixes: TidyFix[]; address_checked: boolean }>('/api/clients/tidy', {
    method: 'POST',
    body: { name: c.name, phone: c.phone, email: c.email, address: c.address },
  });
