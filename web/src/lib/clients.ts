// Clients and settings from the server.
import { api } from '@/lib/api';
import type { Lang } from '@/i18n';
import { withAddress, type ClientAddress } from '@/lib/client-tools';
import { recall } from '@/lib/remembered';

export type Client = {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  preferred_language: '' | Lang;
  addresses?: ClientAddress[]; // other job addresses (address = the billing one)
  last_used?: string; // the Clients list: when their newest entry was made ('' = never)
  owes?: number; // the Clients list: money waited for
  late?: boolean; // the Clients list: some of it is past its due date
  owes_late?: number; // the Clients list: the part of owes past its due date
  scheduled?: number; // the Clients list: how many jobs are «Запланировано»
};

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
  due_days: 0 | 7 | 15 | 30;
  invoice_terms: string;
};

export const fetchClients = () => api<Client[]>('/api/clients');
/** The same answer as last asked while the site is open (lib/remembered.ts), or undefined. */
export const knownClients = () => recall<Client[]>('/api/clients');

export const getClient = (id: string) => api<Client>(`/api/clients/${id}`);

export type ClientFields = Pick<Client, 'name' | 'phone' | 'email' | 'address' | 'notes' | 'preferred_language'> & {
  addresses: ClientAddress[];
};

/** «Добавить новый адрес клиенту?» when a task is saved (owner, 2026-12-14): the card's own address when it has
 *  none, else one more. Returns the client as it is now. */
export const addClientAddress = (client: Client, address: string) =>
  api<Client>(`/api/clients/${client.id}`, { method: 'PATCH', body: withAddress(client, address) });

/** The client page's Edit / New client: create (id empty) or update. */
export const storeClient = (fields: ClientFields, id?: string) =>
  id
    ? api<Client>(`/api/clients/${id}`, { method: 'PATCH', body: fields })
    : api<Client>('/api/clients', { method: 'POST', body: fields });

export const deleteClient = (id: string) => api<void>(`/api/clients/${id}`, { method: 'DELETE' });

export const fetchSettings = () => api<Settings>('/api/settings');
export const knownSettings = () => recall<Settings>('/api/settings');

export const saveSettings = (body: Partial<Settings>) => api<Settings>('/api/settings', { method: 'PATCH', body });

/** "The client's info could be tidier" (owner, 2026-12-03): suggested fixes, "was → becomes" — the address via the US
 *  Census Bureau's free checker (full, with the ZIP), name / phone / email by plain rules. Nothing changes until he
 *  says yes. address_checked = false: the address wasn't found, the app says "check it". */
export type TidyFix = { field: 'name' | 'phone' | 'email' | 'address'; before: string; after: string };
export const tidyClient = (c: { name: string; phone: string; email: string; address: string }) =>
  api<{ fixes: TidyFix[]; address_checked: boolean }>('/api/clients/tidy', {
    method: 'POST',
    body: { name: c.name, phone: c.phone, email: c.email, address: c.address },
  });
