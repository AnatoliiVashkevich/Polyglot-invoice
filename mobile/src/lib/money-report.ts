// The Money screen's numbers from the server (GET /api/money, product-decisions.md §10).
import { api } from '@/lib/api';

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
  profit: number;
  setaside_pct: number;
  set_aside: number;
  waiting: number;
  waiting_count: number;
  overdue_count: number;
  entries: MoneyEntry[];
  waiting_entries: MoneyEntry[]; // who still owes, late first
};

export function fetchMoney(start: string, end: string): Promise<MoneyReport> {
  return api<MoneyReport>(`/api/money?start=${start}&end=${end}`);
}
