// 🧾 Expenses on the server (step 8, §6c): read a receipt photo with the AI, save, keep the photo, show it.
import { Directory, File, Paths } from 'expo-file-system';
import { fetch } from 'expo/fetch';

import { api, API_URL, freshToken } from '@/lib/api';
import type { Item } from '@/types';

export type Expense = {
  id: string;
  client_id: string | null;
  item_id: string | null;
  date: string;
  store: string;
  category: string;
  description: string;
  amount: number;
  photo_url: string;
};

export type ReadReceipt = { store: string; date: string; amount: number; category: string; description: string };

async function upload<T>(path: string, uri: string, fallback: string): Promise<T> {
  const token = await freshToken();
  const form = new FormData();
  form.append('photo', new File(uri)); // SDK 58: an expo-file-system File is a Blob
  const res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : fallback);
  }
  return (await res.json()) as T;
}

/** The AI reads the photo: store, date, total, category, what was bought. The user checks it. */
export const readReceipt = (uri: string) => upload<ReadReceipt>('/api/ai/receipt', uri, 'The AI could not read the receipt right now.');

/** Keeps the receipt photo with the expense (replaces an older one). */
export const savePhoto = (id: string, uri: string) => upload<Expense>(`/api/expenses/${id}/photo`, uri, 'The photo could not be saved.');

export const getExpense = (id: string) => api<Expense>(`/api/expenses/${id}`);
export const createExpense = (body: Partial<Expense>) => api<Expense>('/api/expenses', { method: 'POST', body });
export const patchExpense = (id: string, body: Partial<Expense>) => api<Expense>(`/api/expenses/${id}`, { method: 'PATCH', body });
export const deleteExpense = (id: string) => api<void>(`/api/expenses/${id}`, { method: 'DELETE' });

/** Expenses for the calendar (owner, 2026-11-20): each shows on its day as 🧾, the amount spent. */
export async function fetchExpenseItems(start: string, end: string): Promise<Item[]> {
  const rows = await api<(Expense & { client_name?: string })[]>(`/api/expenses?start=${start}&end=${end}`);
  return rows.map((e) => ({
    id: e.id,
    kind: 'expense',
    status: 'created',
    date: e.date,
    clientName: e.client_name || undefined,
    title: [e.store, e.description].filter(Boolean).join(' · ') || e.category,
    amount: Number(e.amount),
  }));
}

/** A kept receipt (photo or PDF) → a local copy to open, save to Photos / Files, or share. */
export async function downloadReceipt(e: Expense): Promise<string> {
  const ext = e.photo_url.split('.').pop() || 'jpg';
  const token = await freshToken();
  const dir = new Directory(Paths.cache, 'receipts', String(Date.now()));
  dir.create({ intermediates: true });
  const file = await File.downloadFileAsync(`${API_URL}/api/expenses/${e.id}/photo`, new File(dir, `receipt-${e.date || 'photo'}.${ext}`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return file.uri;
}

export const isPdf = (pathOrUri: string) => /\.pdf$/i.test(pathOrUri);

/** The saved photo for expo-image (it needs the sign-in header). */
export async function photoSource(e: Expense) {
  const token = await freshToken();
  return { uri: `${API_URL}/api/expenses/${e.id}/photo?v=${encodeURIComponent(e.photo_url)}`, headers: { Authorization: `Bearer ${token}` } };
}
