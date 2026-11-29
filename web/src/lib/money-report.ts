// The Money screen's numbers from the server (GET /api/money, product-decisions.md §10).
import { Directory, File, Paths } from 'expo-file-system';

import { api, API_URL, freshToken } from '@/lib/api';
import type { LanguageInfo } from '@/lib/language-list';

export type MoneyEntry = {
  type: 'payment' | 'expense' | 'waiting';
  id: string;
  date: string;
  title: string; // the client (payment) or the store / description (expense)
  number: string; // INV-0012 (payments)
  method: string; // Zelle, cash… (payments)
  client_name?: string; // expenses linked to a client
  item_id?: string | null; // the invoice an expense was added to
  client_id?: string | null; // an expense for a client (none = general business)
  amount: number; // + payment, − expense, waiting = what is owed
  due_date?: string; // waiting
  late?: boolean; // waiting: past the due date
};

export type MoneyReport = {
  received: number;
  sales_tax: number;
  expenses: number;
  expenses_general: number;
  expenses_clients: number;
  products_sold?: number; // the PRODUCTS block (§10b): sold · purchase cost · profit
  products_cost?: number;
  products_profit?: number;
  profit: number;
  setaside_pct: number;
  set_aside: number;
  waiting: number;
  waiting_count: number;
  overdue_count: number;
  entries: MoneyEntry[];
  waiting_entries: MoneyEntry[]; // who still owes, late first
};

export type ReportFormat = 'pdf' | 'csv' | 'xlsx';

/** Every language a report can be made in (GET /api/languages): English names A-Z, own names, PDF or not. */
export const fetchLanguages = () => api<LanguageInfo[]>('/api/languages');

/** 📄 The Money report file (GET /api/money/export) → a local copy to share or save. */
export async function downloadMoneyReport(start: string, end: string, filter: string, format: ReportFormat, lang: string): Promise<string> {
  const token = await freshToken();
  const dir = new Directory(Paths.cache, 'reports', String(Date.now()));
  dir.create({ intermediates: true });
  const file = new File(dir, `money-report-${start}-to-${end}.${format}`);
  const url = `${API_URL}/api/money/export?start=${start}&end=${end}&filter=${filter}&format=${format}&lang=${lang}`;
  const saved = await File.downloadFileAsync(url, file, { headers: { Authorization: `Bearer ${token}` } });
  return saved.uri;
}

export function fetchMoney(start: string, end: string): Promise<MoneyReport> {
  return api<MoneyReport>(`/api/money?start=${start}&end=${end}`);
}
