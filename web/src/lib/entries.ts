// Entries on the server (server/main.py): one record per job, with its money mark. The server adds the client's
// name, phone, email and language, the sums, and two marks worked out on the fly: late and past.
import { api } from '@/lib/api';
import type { Lang } from '@/i18n';
import type { MoneyStatus } from '@/lib/entry-rules';
import { recall } from '@/lib/remembered';
import type { SheetLine } from '@/lib/sheet';

export type Entry = {
  id: string;
  client_id: string | null;
  entry_date: string;
  entry_time: string; // HH:MM, '' = no time
  address: string;
  description: string;
  amount: number; // with sheet lines: the sheet's total
  money_status: MoneyStatus;
  due_date: string | null;
  paid_at: string | null;
  lines: SheetLine[];
  bundled_entry_ids: string[];
  tax_rate: number;
  est_number: string;
  inv_number: string;
  client_signed: boolean; // the client signed the estimate (the picture stays on the server, for the PDF)
  client_signed_name: string;
  client_signed_at: string | null;
  created_at: string;
  // added by the server
  client_name: string;
  client_phone: string;
  client_email: string;
  client_language: '' | Lang;
  subtotal: number;
  tax: number;
  total: number;
  late: boolean;
  past: boolean;
};

export type EntryFields = Partial<
  Pick<
    Entry,
    'client_id' | 'entry_date' | 'entry_time' | 'address' | 'description' | 'amount' | 'money_status' | 'due_date' | 'paid_at' | 'lines' | 'bundled_entry_ids' | 'tax_rate' | 'client_signed_name'
  > & { client_signature: string } // a PNG picture; '' = remove
>;

export const fetchEntries = (start: string, end: string) => api<Entry[]>(`/api/entries?start=${start}&end=${end}`);
/** The same answers as last asked while the site is open (lib/remembered.ts), or undefined. */
export const knownEntries = (start: string, end: string) => recall<Entry[]>(`/api/entries?start=${start}&end=${end}`);
export const fetchClientEntries = (clientId: string) => api<Entry[]>(`/api/entries?client_id=${encodeURIComponent(clientId)}`);
export const getEntry = (id: string) => api<Entry>(`/api/entries/${id}`);
export const createEntry = (body: EntryFields) => api<Entry>('/api/entries', { method: 'POST', body });
export const patchEntry = (id: string, body: EntryFields) => api<Entry>(`/api/entries/${id}`, { method: 'PATCH', body });
export const deleteEntry = (id: string) => api<void>(`/api/entries/${id}`, { method: 'DELETE' });

/** The calendar's loose ends: the day passed with no money marked, and money late. */
export const fetchAttention = () => api<{ past: Entry[]; late: Entry[] }>('/api/attention');
export const knownAttention = () => recall<{ past: Entry[]; late: Entry[] }>('/api/attention');

export type MoneyScreen = {
  owed: Entry[]; // waiting for money, late first
  owed_total: number;
  late_total: number;
  paid: Entry[]; // paid in the period, newest first
  earned: number;
  spent: number;
  expenses_count: number;
};

export const fetchMoney = (start: string, end: string) => api<MoneyScreen>(`/api/money?start=${start}&end=${end}`);
export const knownMoney = (start: string, end: string) => recall<MoneyScreen>(`/api/money?start=${start}&end=${end}`);
