-- =====================================================================================================
-- demo_account.sql - examples for the TEST account demo@polyglot.test ONLY. Paste it all into
-- Supabase > SQL Editor > Run. Safe: it deletes and adds rows of that one account; every other account stays.
-- Run it again any day: every date is counted from TODAY. (Make the account first: Authentication > Users >
-- Add user, "Auto Confirm User".)
-- Clients with 0 / 1 / several addresses; tasks done / late / today / upcoming, repeating; notes; estimates not
-- sent / sent / made into an invoice; invoices not sent / waiting / late / paid (Zelle, Cash, Check, Venmo, Card),
-- a discount, a Product line with sales tax; general and client expenses; product and work cards.
-- =====================================================================================================
do $$
declare
  o   uuid;                 -- the login the data belongs to
  d   date := current_date; -- today
  tx  numeric := 7;         -- sales tax % on materials in the demo invoices
  c_ann uuid; c_bob uuid; c_olga uuid; c_mike uuid; c_sarah uuid; c_hoa uuid;
  e1 uuid; e4 uuid; i1 uuid; i6 uuid;
  s_pool uuid := gen_random_uuid();
  s_ins  uuid := gen_random_uuid();
begin
  -- the login that signed in most recently (the one on your iPhone)
  select id into o from auth.users where email = 'demo@polyglot.test';
  if o is null then
    raise exception 'No demo@polyglot.test yet: Authentication > Users > Add user (Auto Confirm User), then run this again.';
  end if;
  insert into businesses (id, name, email, phone, address, payment_info, tax_rate)
  values (o, 'Demo Handyman', 'demo@polyglot.test', '(561) 555-0199', '100 Main St, Boca Raton, FL 33432',
          'Zelle: (561) 555-0199', 7)
  on conflict (id) do nothing;

  -- ---------- clean ----------
  delete from expenses where owner_id = o;
  delete from items where owner_id = o;
  delete from clients where owner_id = o;
  delete from catalog where owner_id = o;

  -- ---------- clients ----------
  insert into clients (owner_id, name, phone, email, address, notes, addresses, created_at)
  values (o, 'Ann Lee', '(561) 555-0101', 'ann.lee@example.com', '12 Palm St, Boca Raton, FL 33432',
          'Gate code 1234. Has a dog.', '[{"label": "Rental", "address": "5 Oak Ave, Delray Beach, FL 33444"}]', d - 120)
  returning id into c_ann;
  insert into clients (owner_id, name, phone, email, address, notes, created_at)
  values (o, 'Bob Martinez', '(561) 555-0102', 'bob.m@example.com', '88 Ocean Blvd, Boynton Beach, FL 33435',
          'Prefers Spanish. Call after 5 pm.', d - 90)
  returning id into c_bob;
  insert into clients (owner_id, name, phone, email, address, created_at)
  values (o, 'Olga Petrova', '(954) 555-0103', 'olga.p@example.com', '301 Coral Way, Fort Lauderdale, FL 33301', d - 70)
  returning id into c_olga;
  insert into clients (owner_id, name, phone, address, created_at)   -- no email
  values (o, 'Mike Chen', '(561) 555-0104', '42 Pine Rd, Jupiter, FL 33458', d - 60)
  returning id into c_mike;
  insert into clients (owner_id, name, phone, email, created_at)     -- no address
  values (o, 'Sarah Johnson', '(561) 555-0105', 'sarah.j@example.com', d - 75)
  returning id into c_sarah;
  insert into clients (owner_id, name, phone, email, address, notes, addresses, created_at)
  values (o, 'Green Valley HOA', '(561) 555-0106', 'office@greenvalley.example.com', '1 Green Valley Dr, Wellington, FL 33414',
          'Office open Mon-Fri 9-5.',
          '[{"label": "Clubhouse", "address": "10 Green Valley Dr, Wellington, FL 33414"},
            {"label": "Pool", "address": "20 Green Valley Dr, Wellington, FL 33414"}]', d - 150)
  returning id into c_hoa;

  -- ---------- tasks ----------
  insert into items (owner_id, client_id, kind, status, date, time, title, address, created_at) values
    (o, c_ann,  'task', 'done',    d - 20, '10:00', 'Fix leaking kitchen faucet', '12 Palm St, Boca Raton, FL 33432', d - 22),
    (o, c_bob,  'task', 'created', d - 2,  '15:30', 'Replace bathroom fan (not done yet)', '88 Ocean Blvd, Boynton Beach, FL 33435', d - 6),
    (o, c_mike, 'task', 'created', d + 3,  '14:00', 'Install ceiling fan in bedroom', '42 Pine Rd, Jupiter, FL 33458', d - 1),
    (o, null,   'task', 'created', d + 10, '08:00', 'Pick up tile order at the store', '', d - 1);
  insert into items (owner_id, client_id, kind, status, date, time, reminder_minutes, title, address, created_at)
  values (o, c_olga, 'task', 'created', d, '09:00', 60, 'Patch drywall in the hallway', '301 Coral Way, Fort Lauderdale, FL 33301', d - 3);

  -- a repeating task: pool cleaning every week (2 past visits done, then today and the next weeks)
  insert into items (owner_id, client_id, kind, status, date, time, title, address, series_id, repeat, created_at)
  select o, c_hoa, 'task', case when g::date < d then 'done' else 'created' end, g::date, '07:30',
         'Pool area cleaning', '20 Green Valley Dr, Wellington, FL 33414', s_pool,
         jsonb_build_object('every', 1, 'unit', 'week', 'start', (d - 14)::text, 'until', (d + 56)::text, 'made_until', (d + 56)::text),
         d - 15
  from generate_series(d - 14, d + 56, interval '7 days') g;

  -- ---------- notes ----------
  insert into items (owner_id, kind, status, date, title, created_at) values
    (o, 'note', 'created', d,     'Buy new drill bits and sandpaper', d - 1),
    (o, 'note', 'done',    d - 4, 'Renew the business license', d - 10),
    (o, 'note', 'created', d + 6, 'Call the supplier about the countertop', d - 1);
  -- a repeating note: truck insurance every month
  insert into items (owner_id, kind, status, date, title, series_id, repeat, created_at)
  select o, 'note', case when g::date < d then 'done' else 'created' end, g::date, 'Pay the truck insurance', s_ins,
         jsonb_build_object('every', 1, 'unit', 'month', 'start', (d - 30)::text, 'until', (d + 150)::text, 'made_until', (d + 150)::text),
         d - 31
  from generate_series(d - 30, d + 150, interval '1 month') g;

  -- ---------- estimates ----------
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, created_at)
  values (o, c_ann, 'estimate', 'sent', d - 25, 'Kitchen backsplash', '12 Palm St, Boca Raton, FL 33432', 'EST-0001',
          '[{"text": "Install tile backsplash", "qty": 1, "price": 650, "kind": "work"},
            {"text": "Tile, grout and adhesive", "qty": 1, "price": 280, "kind": "material"}]', tx, d - 25)
  returning id into e1;
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, created_at)
  values (o, c_mike, 'estimate', 'sent', d - 40, 'Deck repair', '42 Pine Rd, Jupiter, FL 33458', 'EST-0002',
          '[{"text": "Replace damaged deck boards", "qty": 12, "price": 35, "kind": "work"},
            {"text": "Pressure-treated boards", "qty": 12, "price": 18.5, "kind": "material"}]', tx, d - 40);
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, created_at)
  values (o, c_hoa, 'estimate', 'sent', d - 6, 'Clubhouse painting', '10 Green Valley Dr, Wellington, FL 33414', 'EST-0003',
          '[{"text": "Paint clubhouse walls (2 coats)", "qty": 1, "price": 2400, "kind": "work"},
            {"text": "Paint and supplies", "qty": 1, "price": 560, "kind": "material"}]', tx, d - 6)
  returning id into e4;
  insert into items (owner_id, client_id, kind, status, date, title, number, lines, tax_rate, created_at)
  values (o, c_sarah, 'estimate', 'created', d - 1, 'New front door (not sent yet)', 'EST-0004',
          '[{"text": "Remove old door and install new one", "qty": 1, "price": 450, "kind": "work"},
            {"text": "Exterior door with frame", "qty": 1, "price": 620, "kind": "material"}]', tx, d - 1);

  -- ---------- invoices ----------
  -- paid, made from estimate EST-0001 (Zelle)
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, paid_date, payment_method, from_item_id, created_at)
  values (o, c_ann, 'invoice', 'paid', d - 18, 'Kitchen backsplash', '12 Palm St, Boca Raton, FL 33432', 'INV-0001',
          '[{"text": "Install tile backsplash", "qty": 1, "price": 650, "kind": "work"},
            {"text": "Tile, grout and adhesive", "qty": 1, "price": 280, "kind": "material"}]', tx, d - 18, d - 15, 'Zelle', e1, d - 18)
  returning id into i1;
  -- paid last month (Cash), no materials
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, paid_date, payment_method, created_at)
  values (o, c_bob, 'invoice', 'paid', d - 45, 'Door lock replacement', '88 Ocean Blvd, Boynton Beach, FL 33435', 'INV-0002',
          '[{"text": "Replace front and back door locks", "qty": 2, "price": 85, "kind": "work"}]', tx, d - 45, d - 40, 'Cash', d - 45);
  -- waiting and LATE (due 15 days ago)
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, created_at)
  values (o, c_olga, 'invoice', 'requested', d - 30, 'Bathroom tile repair', '301 Coral Way, Fort Lauderdale, FL 33301', 'INV-0003',
          '[{"text": "Replace cracked tiles", "qty": 6, "price": 40, "kind": "work"},
            {"text": "Tiles and grout", "qty": 1, "price": 95.5, "kind": "material"}]', tx, d - 15, d - 30);
  -- waiting, not late yet (due in 10 days)
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, from_item_id, created_at)
  values (o, c_mike, 'invoice', 'requested', d - 5, 'Deck repair', '42 Pine Rd, Jupiter, FL 33458', 'INV-0004',
          '[{"text": "Replace damaged deck boards", "qty": 12, "price": 35, "kind": "work"},
            {"text": "Pressure-treated boards", "qty": 12, "price": 18.5, "kind": "material"}]', tx, d + 10,
          (select id from items where number = 'EST-0002' and owner_id = o), d - 5);
  -- NOT SENT yet
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, created_at)
  values (o, c_hoa, 'invoice', 'created', d - 1, 'Sprinkler repair', '1 Green Valley Dr, Wellington, FL 33414', 'INV-0005',
          '[{"text": "Fix broken sprinkler heads", "qty": 5, "price": 30, "kind": "work"},
            {"text": "Sprinkler heads", "qty": 5, "price": 12, "kind": "material"}]', tx, d + 14, d - 1);
  -- paid with a DISCOUNT (Check), at the rental address
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, paid_date, payment_method, created_at)
  values (o, c_ann, 'invoice', 'paid', d - 3, 'Rental: faucet and garbage disposal', '5 Oak Ave, Delray Beach, FL 33444', 'INV-0006',
          '[{"text": "Install garbage disposal", "qty": 1, "price": 180, "kind": "work"},
            {"text": "Garbage disposal unit", "qty": 1, "price": 140, "kind": "material"},
            {"text": "Discount for a repeat customer", "qty": 1, "price": -30, "kind": "discount"}]', tx, d - 3, d - 1, 'Check', d - 3)
  returning id into i6;
  -- waiting and VERY LATE (2 months old), no address
  insert into items (owner_id, client_id, kind, status, date, title, number, lines, tax_rate, due_date, created_at)
  values (o, c_sarah, 'invoice', 'requested', d - 60, 'Window screen repair', 'INV-0007',
          '[{"text": "Repair window screens", "qty": 4, "price": 25, "kind": "work"},
            {"text": "Screen mesh", "qty": 1, "price": 22, "kind": "material"}]', tx, d - 45, d - 60);
  -- paid long ago (Card): shows in "This year"
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, paid_date, payment_method, created_at)
  values (o, c_hoa, 'invoice', 'paid', d - 100, 'Pressure washing sidewalks', '1 Green Valley Dr, Wellington, FL 33414', 'INV-0008',
          '[{"text": "Pressure wash sidewalks and entry", "qty": 1, "price": 900, "kind": "work"}]', tx, d - 90, d - 95, 'Card', d - 100);
  -- paid the same day (Venmo)
  insert into items (owner_id, client_id, kind, status, date, title, address, number, lines, tax_rate, due_date, paid_date, payment_method, created_at)
  values (o, c_olga, 'invoice', 'paid', d - 8, 'Hang shelves and TV', '301 Coral Way, Fort Lauderdale, FL 33301', 'INV-0009',
          '[{"text": "Mount TV on the wall", "qty": 1, "price": 120, "kind": "work"},
            {"text": "Hang shelves", "qty": 3, "price": 35, "kind": "work"},
            {"text": "TV wall mount, 32-70 inch", "qty": 1, "price": 49.99, "kind": "product", "cost": 28}]', tx, d - 8, d - 8, 'Venmo', d - 8);

  -- ---------- totals (the same math as the server: tax on Product lines only, after the discount) ----------
  with t as (
    select i.id, i.tax_rate,
           coalesce(sum((l->>'qty')::numeric * (l->>'price')::numeric) filter (where l->>'kind' <> 'discount'), 0) as sub,
           coalesce(sum((l->>'qty')::numeric * (l->>'price')::numeric) filter (where l->>'kind' = 'product'), 0) as mat,
           coalesce(sum(abs((l->>'qty')::numeric * (l->>'price')::numeric)) filter (where l->>'kind' = 'discount'), 0) as disc
    from items i cross join lateral jsonb_array_elements(i.lines) l
    where i.owner_id = o
    group by i.id
  ), u as (
    select id, tax_rate, round(sub, 2) as sub, least(disc, sub) as disc,
           case when sub > 0 then mat * (sub - least(disc, sub)) / sub else mat end as taxable
    from t
  )
  update items set subtotal = u.sub,
                   tax      = round(u.taxable * u.tax_rate / 100, 2),
                   total    = round(u.sub - u.disc + round(u.taxable * u.tax_rate / 100, 2), 2)
  from u where items.id = u.id;

  -- ---------- expenses ----------
  insert into expenses (owner_id, client_id, item_id, date, store, category, description, amount, created_at) values
    (o, c_ann,  i1,   d - 19, 'Home Depot',     'Materials',          'Tile, grout and adhesive', 280.00, d - 19),
    (o, c_ann,  i6,   d - 3,  'Lowe''s',        'Materials',          'Garbage disposal unit',    140.00, d - 3),
    (o, c_olga, null, d - 31, 'Lowe''s',        'Materials',          'Tiles and grout',          95.50,  d - 31),
    (o, c_hoa,  null, d - 2,  'Home Depot',     'Materials',          'Sprinkler heads',          60.00,  d - 2),
    (o, null,   null, d - 4,  'Shell',          'Gas and vehicle',    'Fuel',                     62.15,  d - 4),
    (o, null,   null, d - 12, 'Verizon',        'Phone and internet', 'Monthly phone bill',       85.00,  d - 12),
    (o, null,   null, d - 20, 'Facebook',       'Advertising',        'Local ads',                50.00,  d - 20),
    (o, null,   null, d - 35, 'Harbor Freight', 'Tools',              'Cordless drill',           129.99, d - 35),
    (o, null,   null, d - 1,  'Subway',         'Meals',              'Lunch on the job',         18.50,  d - 1),
    (o, null,   null, d - 50, 'State Farm',     'Insurance',          'Liability insurance',      210.00, d - 50);

  -- ---------- my products and services (cards) ----------
  insert into catalog (owner_id, kind, name, description, price, cost) values
    (o, 'product', 'TV wall mount', '32-70 inch', 49.99, 28),
    (o, 'product', 'Smart thermostat', 'Wi-Fi, white', 180, 120),
    (o, 'work', 'Mount TV on the wall', '', 120, 0),
    (o, 'work', 'Faucet installation', 'old one removed', 150, 0);

  raise notice 'Demo data added for demo@polyglot.test.';
end $$;
