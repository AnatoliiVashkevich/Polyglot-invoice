-- =====================================================================================================
-- schema.sql - Polyglot Invoice database (Supabase / PostgreSQL).
-- Paste it all into Supabase > SQL Editor > Run. Safe to run again: it only creates what is missing.
--
--   businesses   one per login: the business info printed on PDFs + the settings (id = the login's user id)
--   clients      the user's customers
--   items        ONE job, three stages: kind task | estimate | invoice (product-decisions.md §4)
--   expenses     what the user spent; linked to a client (or none = "General business"),
--                and to an invoice when it was added to one
--   catalog      the user's products and services cards (§10b): a name and a price, filled in when typed again
--
-- Every row belongs to one login (owner_id). The server uses the SECRET key and always filters by owner_id;
-- Row Level Security is ON with no policies, so the public (anon) key can read nothing.
-- =====================================================================================================

-- ---------- ONE TIME: remove the old crm-solo tables (test data only; the owner agreed 2026-11-19) ----------
drop table if exists invoices, receipts, visits, projects, team_members, companies cascade;
-- the old "clients" table had other columns: drop it only if it is the old one
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'clients' and column_name = 'company_id') then
    drop table clients cascade;
  end if;
end $$;

create extension if not exists pgcrypto;   -- gen_random_uuid()

-- ---------- The business + settings (one per login) ----------
create table if not exists businesses (
  id               uuid primary key references auth.users(id) on delete cascade,
  name             text not null default '',
  logo_url         text not null default '',
  phone            text not null default '',
  email            text not null default '',
  address          text not null default '',
  payment_info     text not null default '',             -- "How customers pay you": Zelle, Venmo...
  app_language     text not null default 'en' check (app_language in ('en','es','pt','ru','uk')),
  doc_language     text not null default 'en' check (doc_language in ('en','es','pt','ru','uk')),
  tax_rate         numeric(5,3) not null default 0,       -- sales tax %, 0 = off (the default)
  tax_applies_to   text not null default 'materials' check (tax_applies_to in ('materials','everything')),
  due_days         int not null default 0 check (due_days in (0,7,15,30)),   -- 0 = "Due: Now"
  invoice_terms    text not null default '',
  tax_setaside_pct numeric(5,2) not null default 25,      -- Money screen: set aside for income taxes
  created_at       timestamptz not null default now()
);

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
alter table businesses add column if not exists trade text not null default '';   -- added 2026-11-19: the AI's context
alter table clients add column if not exists addresses jsonb not null default '[]'::jsonb;   -- added 2026-11-19
create index if not exists clients_owner_idx on clients (owner_id);

-- ---------- Items: task -> estimate -> invoice ----------
create table if not exists items (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users(id) on delete cascade,
  client_id        uuid references clients(id) on delete set null,   -- empty = no customer (tasks only)
  kind             text not null check (kind in ('task','estimate','invoice','note')),
  status           text not null default 'created'
                   check (status in ('created','done','sent','requested','paid')),
  date             date not null,                        -- the day it shows on the calendar
  time             text not null default '',             -- HH:MM (tasks)
  reminder_minutes int,                                   -- tasks: null = no reminder
  title            text not null default '',             -- short description of the work
  address          text not null default '',
  number           text not null default '',             -- INV-0012 / EST-0004
  lines            jsonb not null default '[]',          -- [{text, qty, price, kind: work|material}]
  tax_rate         numeric(5,3) not null default 0,       -- copied from settings when created; 0 = no tax
  tax_applies_to   text not null default 'materials' check (tax_applies_to in ('materials','everything')),
  subtotal         numeric(12,2) not null default 0,     -- the server computes these three
  tax              numeric(12,2) not null default 0,
  total            numeric(12,2) not null default 0,
  due_date         date,
  terms            text not null default '',
  paid_date        date,
  payment_method   text not null default '',
  from_item_id     uuid references items(id) on delete set null,   -- task/estimate it was made from
  series_id        uuid,                                  -- repeating tasks / notes: every visit of one series
  repeat           jsonb,                                 -- {every, unit: day|week|month|year, until, start, made_until}
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists items_owner_date_idx on items (owner_id, date);
create index if not exists items_client_idx on items (client_id);
-- added 2026-11-19: notes and repeating tasks / notes (product-decisions.md §6g)
alter table items drop constraint if exists items_kind_check;
alter table items add constraint items_kind_check check (kind in ('task','estimate','invoice','note'));
alter table items add column if not exists series_id uuid;
alter table items add column if not exists repeat jsonb;
create index if not exists items_series_idx on items (series_id);

-- ---------- Expenses ----------
create table if not exists expenses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  client_id   uuid references clients(id) on delete set null,   -- empty = General business
  item_id     uuid references items(id) on delete set null,     -- the invoice it was added to
  date        date not null,
  store       text not null default '',
  category    text not null default '',
  description text not null default '',
  amount      numeric(12,2) not null default 0,
  photo_url   text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists expenses_owner_date_idx on expenses (owner_id, date);

-- ---------- Products and services cards (added 2026-11-22, product-decisions.md §10b) ----------
-- made quietly at Create: every new Product line, and work that was already on an earlier invoice / estimate
create table if not exists catalog (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  kind        text not null default 'work' check (kind in ('work','product')),
  name        text not null default '',
  price       numeric(12,2) not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists catalog_owner_idx on catalog (owner_id);
alter table catalog add column if not exists description text not null default '';   -- added 2026-11-22
alter table catalog add column if not exists cost numeric(12,2) not null default 0;     -- products: purchase price

alter table businesses enable row level security;
alter table clients    enable row level security;
alter table items      enable row level security;
alter table expenses   enable row level security;
alter table catalog    enable row level security;

-- ---------- reminders to the web version (push.py, owner 2026-12-01) ----------
-- the phones that allowed notifications (one row per phone and login)
create table if not exists push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
-- each reminder is sent once
create table if not exists reminders_sent (
  item_id uuid not null references items(id) on delete cascade,
  fire_at timestamptz not null,
  primary key (item_id, fire_at)
);
alter table push_subscriptions enable row level security;
alter table reminders_sent enable row level security;

-- ---------- errors from the app (errors.py, 2026-12-02): no private data, kept 30 days ----------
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
alter table client_errors enable row level security;

-- ---------- the owner's signature on invoices / estimates (2026-12-02): a PNG picture as a data URL ----------
alter table businesses add column if not exists signature text not null default '';
-- the client's signature on an estimate (2026-12-02): cleared when the work, prices, tax, terms or client change
alter table items add column if not exists client_signature text not null default '';
alter table items add column if not exists client_signed_name text not null default '';
alter table items add column if not exists client_signed_at timestamptz;
-- 💲 the person's own prices from "Fill in prices" (2026-12-02, §20): {"job|answers|option": price}, newest 500
alter table businesses add column if not exists my_prices jsonb not null default '{}'::jsonb;
