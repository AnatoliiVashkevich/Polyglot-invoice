// Entries on the server (server/main.py): one record per job, with its money mark. The server adds the client's
// name, phone, email and language, the sums, and two marks worked out on the fly: late and past.
import { api } from '@/lib/api';
import type { Lang } from '@/i18n';
import type { MoneyStatus, News } from '@/lib/entry-rules';
import { recall } from '@/lib/remembered';
import type { SheetLine } from '@/lib/sheet';

export type Entry = {
  id: string;
  client_id: string | null; // who pays: the invoice and the reminders go to them
  site_client_id: string | null; // «Куда ехать»: the client the job is at, when another one pays (owner, 2026-12-10)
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
  site_client_name: string;
  subtotal: number;
  tax: number;
  total: number;
  late: boolean;
  past: boolean;
};

export type EntryFields = Partial<
  Pick<
    Entry,
    'client_id' | 'site_client_id' | 'entry_date' | 'entry_time' | 'address' | 'description' | 'amount' | 'money_status' | 'due_date' | 'paid_at' | 'lines' | 'bundled_entry_ids' | 'tax_rate' | 'client_signed_name'
  > & { client_signature: string } // a PNG picture; '' = remove
>;

export const fetchEntries = (start: string, end: string) => api<Entry[]>(`/api/entries?start=${start}&end=${end}`);
/** The same answers as last asked while the site is open (lib/remembered.ts), or undefined. */
export const knownEntries = (start: string, end: string) => recall<Entry[]>(`/api/entries?start=${start}&end=${end}`);
export const fetchClientEntries = (clientId: string) => api<Entry[]>(`/api/entries?client_id=${encodeURIComponent(clientId)}`);
/** The jobs at this client's place that another client pays for («Куда ехать»): shown in their history too. */
export const fetchSiteEntries = (clientId: string) => api<Entry[]>(`/api/entries?site_client_id=${encodeURIComponent(clientId)}`);
export const getEntry = (id: string) => api<Entry>(`/api/entries/${id}`);
export const createEntry = (body: EntryFields) => api<Entry>('/api/entries', { method: 'POST', body }).then(told);
export const patchEntry = (id: string, body: EntryFields) => api<Entry>(`/api/entries/${id}`, { method: 'PATCH', body }).then(told);
export const deleteEntry = (id: string) => api<void>(`/api/entries/${id}`, { method: 'DELETE' }).then(() => tell({ deleted: id }));

/** 🔄 An entry saved or deleted: every screen puts it in its lists at once (components/use-fresh.ts), before its own
 *  question to the server comes back (owner, 2026-12-13: the Calendar showed the old mark after «Оплачено»). */
export type EntryNews = News<Entry>;
const newsListeners = new Set<(news: EntryNews) => void>();

export function onEntryNews(fn: (news: EntryNews) => void): () => void {
  newsListeners.add(fn);
  return () => {
    newsListeners.delete(fn);
  };
}

function tell(news: EntryNews) {
  for (const fn of newsListeners) {
    try {
      fn(news);
    } catch {} // a screen's trouble never makes a saved change look failed
  }
}

function told(e: Entry): Entry {
  tell({ saved: e });
  return e;
}

/** The calendar's loose ends: the day passed with no money marked, and money late. */
export const fetchAttention = () => api<{ past: Entry[]; late: Entry[] }>('/api/attention');
export const knownAttention = () => recall<{ past: Entry[]; late: Entry[] }>('/api/attention');

export type MoneyScreen = {
  owed: Entry[]; // waiting for money, late first
  owed_total: number;
  late_total: number;
  paid: Entry[]; // paid in the period, newest first
  earned: number; // what CAME IN in the period (the paid ones, by the day paid): shown as «Получено», not the profit
  spent: number; // the expenses dated in the period; «Заработано» = earned − spent (lib/money.ts earnedFrom)
  expenses_count: number;
};

export const fetchMoney = (start: string, end: string) => api<MoneyScreen>(`/api/money?start=${start}&end=${end}`);
export const knownMoney = (start: string, end: string) => recall<MoneyScreen>(`/api/money?start=${start}&end=${end}`);
