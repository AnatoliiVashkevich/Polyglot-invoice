-- =====================================================================================================
-- schema.sql - the master's notebook database (Supabase / PostgreSQL), docs/SPEC.md.
-- Paste it all into Supabase > SQL Editor > Run. Safe to run again: it only creates what is missing.
--
--   businesses   one per login: the business info printed on PDFs + the settings (id = the login's user id)
--   clients      the user's clients
--   entries      ONE record per job: the day, the client, what was done, the amount, and the money mark
--                (none -> waiting with a due date -> paid). The estimate / invoice sheet lives in the same record.
--   expenses     receipts the user added (by hand or from a photo)
--
-- businesses, clients and expenses are the same tables as in the old app (branch old-app), so the clients, the
-- business info, the signature and the expenses carry over. The old app's own tables (items, catalog,
-- push_subscriptions, reminders_sent) are not used and not touched.
--
-- Every row belongs to one login (owner_id). The server uses the SECRET key and always filters by owner_id;
-- Row Level Security is ON with no policies, so the public (anon) key can read nothing.
-- =====================================================================================================

create extension if not exists pgcrypto;   -- gen_random_uuid()

-- ---------- The business + settings (one per login) ----------
create table if not exists businesses (
  id               uuid primary key references auth.users(id) on delete cascade,
  name             text not null default '',
  logo_url         text not null default '',
  phone            text not null default '',
  email            text not null default '',
  address          text not null default '',
  payment_info     text not null default '',             -- "How clients pay you": Zelle, Venmo...
  app_language     text not null default 'en' check (app_language in ('en','es','pt','ru','uk')),
  doc_language     text not null default 'en' check (doc_language in ('en','es','pt','ru','uk')),
  tax_rate         numeric(5,3) not null default 0,       -- sales tax %, 0 = off (the default)
  due_days         int not null default 0 check (due_days in (0,7,15,30)),   -- 0 = "Due: Now"
  invoice_terms    text not null default '',
  created_at       timestamptz not null default now()
);
alter table businesses add column if not exists trade text not null default '';       -- the AI's context
alter table businesses add column if not exists signature text not null default '';   -- a PNG picture (data URL)

-- ---------- Clients ----------
create table if not exists clients (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references auth.users(id) on delete cascade,
  name               text not null default '',
  phone              text not null default '',
  email              text not null default '',
  address            text not null default '',
  notes              text not null default '',
  preferred_language text not null default '' check (preferred_language in ('','en','es','pt','ru','uk')),
  addresses          jsonb not null default '[]'::jsonb,   -- other job addresses: [{"label": "Rental", "address": "…"}]
  created_at         timestamptz not null default now()
);
create index if not exists clients_owner_idx on clients (owner_id);

-- ---------- Entries: one record per job (added 2026-12-08, the new app) ----------
create table if not exists entries (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references auth.users(id) on delete cascade,
  client_id          uuid references clients(id) on delete set null,
  entry_date         date not null,                          -- the day it shows on the calendar
  entry_time         text not null default '',               -- HH:MM, '' = no time
  address            text not null default '',
  description        text not null default '',
  amount             numeric(12,2) not null default 0,       -- with sheet lines: the sheet's total (the server keeps it)
  money_status       text not null default 'none' check (money_status in ('none','waiting','paid')),
  due_date           date,                                   -- waiting: by when
  paid_at            date,                                   -- paid: the day the money came
  lines              jsonb not null default '[]'::jsonb,     -- the estimate / invoice sheet: [{text, qty, price, kind}]
  bundled_entry_ids  jsonb not null default '[]'::jsonb,     -- other unpaid entries on the same invoice
  tax_rate           numeric(5,3) not null default 0,         -- copied from the settings when the entry is made
  est_number         text not null default '',
  inv_number         text not null default '',
  client_signature   text not null default '',               -- the client signs the estimate (a PNG data URL)
  client_signed_name text not null default '',
  client_signed_at   timestamptz,
  pdf_snapshot       jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists entries_owner_date_idx on entries (owner_id, entry_date);
create index if not exists entries_owner_money_idx on entries (owner_id, money_status);
create index if not exists entries_client_idx on entries (client_id);
-- 2026-12-14, «Куда ехать»: the client the job is at, when another client pays (the task's client still pays, gets
-- the invoice and the reminders). An ordinary client from the list; deleting them leaves the task as it is.
alter table entries add column if not exists site_client_id uuid references clients(id) on delete set null;
create index if not exists entries_site_client_idx on entries (site_client_id);

-- ---------- Expenses ----------
create table if not exists expenses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  client_id   uuid references clients(id) on delete set null,   -- empty = general business
  date        date not null,
  store       text not null default '',
  category    text not null default '',
  description text not null default '',
  amount      numeric(12,2) not null default 0,
  photo_url   text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists expenses_owner_date_idx on expenses (owner_id, date);

-- ---------- the app's own errors (errors.py): what broke for the user, to fix it ----------
create table if not exists client_errors (
  id       uuid primary key default gen_random_uuid(),
  at       timestamptz not null default now(),
  user_id  uuid references auth.users(id) on delete set null,
  kind     text not null default 'error',
  message  text not null default '',
  stack    text not null default '',
  page     text not null default '',
  agent    text not null default ''
);
create index if not exists client_errors_at_idx on client_errors (at desc);

alter table businesses    enable row level security;
alter table clients       enable row level security;
alter table entries       enable row level security;
alter table expenses      enable row level security;
alter table client_errors enable row level security;
