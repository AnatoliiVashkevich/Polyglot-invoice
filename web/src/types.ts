// One job, three stages: Task → Estimate → Invoice (see docs/product-decisions.md).

export type Kind = 'task' | 'estimate' | 'invoice' | 'note';

/**
 * Task: created → done.
 * Estimate: created → sent.
 * Invoice: created → requested (waiting for money) → paid.
 */
export type Status = 'created' | 'done' | 'sent' | 'requested' | 'paid';

/** On the calendar an expense shows too (owner 2026-11-20); it is not a job. */
export type ItemKind = Kind | 'expense';

export interface Item {
  id: string;
  kind: ItemKind;
  status: Status;
  date: string; // YYYY-MM-DD, the day it shows on the calendar
  time?: string; // HH:MM (24h), tasks mostly
  clientName?: string; // empty = no customer yet (tasks only)
  address?: string;
  title: string; // short description of the work
  number?: string; // INV-0012 / EST-0004
  amount?: number; // total in dollars (estimates, invoices)
  dueDate?: string; // invoices: YYYY-MM-DD (past it and still Requested = overdue)
  repeating?: boolean; // a visit of a repeating task / note (🔁)
  seriesId?: string; // which series (the client's page shows a series once under Upcoming)
}

/** The calendar's kind chips; several can be on at once (none on = everything). */
export type Filter = 'task' | 'estimate' | 'invoice' | 'note' | 'unpaid' | 'expense_general' | 'expense_client';
