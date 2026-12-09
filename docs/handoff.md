# Where we stopped (handoff between chats)

Last updated: 2026-12-08. Update this file at the end of every session.

## Status
- **2026-12-08 (latest): planning the "Job in the center" rework; nothing built.**
  - Docs for outside review: `docs/brainstorm-2026-12-08.md`, `docs/app-context.md`.
  - Another AI writes the spec with the owner: REFACTOR_SPEC v1, then v2 and 6 phone sketches (HTML). The owner has
    the files; they are not in the repo.
  - Claude's reviews, all in `docs/refactor-spec-review.md`:
    - А–Д: on v1;
    - Е: on v2 up to §3.2 (the other AI accepted Е1–Е9);
    - Ж: on the full v2 (tax formula, translation missing, "Оценка" empties, stages…), not yet sent to the other AI.
  - The owner's decisions (decisions §21):
    - the iPhone app is unused, so it may break at the switch;
    - export ALL data to a spreadsheet before changing the database;
    - repeats are made as months are opened;
    - rules are flexible (CLAUDE.md).
  - In the other AI's draft (as the owner's choices):
    - the AI price range only in the chat (lines show "~$150");
    - "Важное" without timers;
    - Day · Week · Month stay;
    - the payment document: Квитанция / Payment receipt / Recibo de pago / Recibo de pagamento.
  - The owner's main scenario (their words, 2026-12-08; not yet recorded as a rule): "not an accounting program, an
    app for a tired person":
    - at the end of the day, record "they owe me" in 2 taps;
    - "I got paid" in 1 tap;
    - an invoice only sometimes;
    - a receipt photo fills the expense;
    - Navigate to the client;
    - a reminder when someone hasn't paid; gather the debtors and remind them in 1 click.
  - "Documents are paper" was a thought, not a decision (owner: "needs thinking").
  - Claude proposed (waiting for the owner's answer):
    - the debt = the amount minus what was paid; no separate "Waiting" to add;
    - an invoice = a printout of the record: re-print it any time, the debt stays one;
    - "they owe me" in 2 taps is the center; visits, estimates, lines and the AI are optional inside the same record.
  - Claude's advice on "a new app or rework the old one": a new core (new tables, server, main screens) with the proven
    parts kept (sign-in, settings, clients, catalog, expenses, reports, PDF, reminders, 5 languages). No answer yet.
  - NEXT:
    1. The other AI writes the full v3 (with Е + Ж) and fixes the sketches.
    2. Claude checks them; the owner approves.
    3. Build stage by stage, starting with the data export.
  - Unpushed: the chat-fix / 5-languages commits and the docs. Ask before pushing.
- **2026-12-04 (latest, on the site — the owner tests it):** the chat has two tabs. **Help with the price** = the
  owner's 5 rules (identify first; labor + geometry + risk; "standard + exceptions" in 1–2 rounds; nothing extra; the
  final estimate with low–high + a RECOMMENDED price, the line starts at it). **AI** = a free talk he leads (answers
  his questions, keeps his conditions and everything agreed, never replaces his own price, groups the list, nudges
  back to the description). A **Create the invoice →** button moves on at once; both tabs say everything can be
  changed on the next step. The lines screen: one amber note on top, "💲 AI: $range" under each line; the "Describe
  it in words" / "Fill in prices" cards are gone. Also live since 2026-12-03: the chat's answer streams, faster
  calendar. NEXT: the owner's feedback; still to think through: his total / hours for the whole job (build-plan);
  then port to the iPhone (web-to-ios-plan).
  2026-12-04: 🎤 live words now expect all 5 languages (they misheard his Russian with an English screen); the chat
  falls back to a one-piece answer if the streamed one fails and shows the reason. Commits 7bdbee9 + the language
  fix: ask the owner before pushing if not pushed yet.
- **2026-12-03 (latest): making ANY document = a CHAT, on the web** (build-plan "one scheme", decisions "The chat
  talks like a person"). Invoice / estimate: Client · Check info (new client only) · Assistant chat · Materials and
  products (= the editable work list with the AI prices in amber, confirmed on Next) · Date · Review. Task: the chat
  on step 1. The chat answers in plain text (work + price ranges + a few questions), asks "Create the …?", and the
  owner's "yes" moves on by itself (no Done button). Also built today: the AI gate (`main.ai_user` + `askAiConsent`,
  to switch AI off when credits end), tidier client info on Review (US Census address checker, `tidy.py`), the
  last step points out what the client's card lacks. Later the same day, after the owner's test ("slow, misheard
  words, forgot the wardrobe"): the chat's 🎤 shows the words WHILE speaking (OpenAI live transcription through our
  server, `live_voice.py`), the assistant works by GOALS like a chat with Claude (whole list every time, questions
  about what was said, back to the work when off-topic), no ready answers to tap. NEXT: the owner tests the chat on the site; then port to the
  iPhone app (web-to-ios-plan). The 💲 price notes below are history: the chat replaced them as the main way.
- **2026-12-03 later: 💲 VERSION 3 is on the site for the owner to test** — scope + "didn't forget?" (decisions §20).
  Notes from the real-model runs: with ONE job the small extras are priced right (lifting off a door $10-25); with
  TWO jobs in one request they come out higher ($50-120) — consider one request per job; the TV once listed "the
  customer's mount" as an extra while mounting is included. Owner's later idea: per-worker switch "in my price /
  separately" for disputed items (trim).
- **⚠️ REMIND THE OWNER FIRST (2026-12-03): we are reworking 💲 Fill in prices.** The question-tree version on the
  site works badly (owner); the owner asked to roll the site back to the first chips version for now and to find a
  different approach. What we learned testing on the REAL model (gpt-5.4-mini) in VS Code, scripts in the scratchpad
  (`price_talk.py`, `talk.py`; not in the repo):
  - The owner's preferred flow: show the standard job's price + a DETAILED "what is included" + one question
    "describe it in your own words" → the AI reads his words → ticked / offered works → "anything else not in the
    standard?" Each answer processed on its own, the whole history sent every time.
  - The model understands his words well ("вынести на помойку" = carry out on site, not haul away; "butterfly hinges"
    = no hinge recesses; "no painting" ruled out) but does NOT keep constant things: the standard's contents change
    from run to run (trim in / out), prices jump between steps, it offers what is already included, gives $0,
    declares "done" too early, merges works of different price ("removal and haul away").
  - What helped: a saved TEMPLATE per job (made once, then reused: standard + included + every extra as its own
    item with its own price); the AI only marks items (needed / not needed / not said) and only from the NEW answer;
    the app decides "done"; extras priced as ADDED time on site, not a separate visit (lifting a door off its hinges
    ≈ $10-25, not $40-80); exact labels ("lift off the old slab" vs "tear out the old frame").
  - Still wrong at the end: "included … if they come with the door" + a separate trim item (no "if" in included);
    an unmentioned item disappeared instead of staying unticked; the base price $250-450 not confirmed by the owner.
  - Owner's direction for next time: a different solution — a real price DATABASE (or a good data source) instead of
    the model inventing prices; maybe templates the owner checks for the common jobs; test a stronger model too.
- 2026-12-02 20:48: the owner RAN the SQL in Supabase (signature, client_signature / client_signed_name /
  client_signed_at, my_prices). Full list of web → iPhone work: `docs/web-to-ios-plan.md`.
- **Newest (2026-12-02, later, phone session, web + server):** 💲 Fill in prices (product-decisions §20), now a
  question tree with one-step-ahead requests (`/api/ai/price-step`). Pure tests
  pass (web 172, server tests/test_prices.py 6); **NOT run here: full server pytest (incl. the new API test in
  test_ai.py), tsc, expo lint** (no packages in the phone session): run them first. The AI prompt (ai.PRICE_RULES)
  was never run against the real model: check the answers on the owner's real jobs.
- **Newest (2026-12-02, from the phone session, web only):** task status button + 🏠, finish "freeze" fix, "When?"
  step with matching large fields and today's default time from now (product-decisions §19). Unit tests pass
  (160); **tsc and expo lint were NOT run** (no packages in the phone session): run `npm run check` in `web/` first.
  **Owner to test** on the iPhone: the status button choices, Done, no invoice on a slow server, the When? step.
- **Newest (2026-12-01, evening): the web version is ONLINE and the owner uses it on the iPhone away from home.**
  Site https://polyglot-invoice.onrender.com, server https://polyglot-invoice-server.onrender.com (Render free,
  `render.yaml`; a push to main redeploys both in ~2 min). Pushed today, all on the site:
  - Calendar (web): only 3 months kept, rebuilt after each swipe (`lib/month-pages.ts`); it opened on 2022, blinked,
    and once showed February 2022 under "November". **Owner to confirm** it no longer jumps.
  - Call / Text (web) open Phone / Messages in the same tab (`openUrl` in `lib/web-links.ts`): Text did nothing.
    **Owner to confirm** Text opens Messages.
  - Clients from a contact file (.vcf), decisions §18: Clients → 📇 From a contact file (one or a whole list,
    already-clients greyed) and in the client step; page **How do I make a contact file?** (`/help-contacts`,
    open without signing in) with the owner's screenshots, personal data blurred (`web/public/help/contacts/`).
    **Owner to test** loading the 4-contact file "Client contacts" saved on the iPhone.
  - Voice (web): a live sound wave + "Your words appear when you stop…" while recording. **Owner to test.**
  - Plans added to build-plan.md: step 10c (long testing, wording and hints, security, sign-in work, integrations,
    cost per user, AI prompts, mixed-language word lists, cards suggested from what the AI hears, live words later)
    and "Ideas for a second stage" (the app adapted to the user's line of work).
  - Earlier today: task lines with optional price, cards from every price (§16), web reminders (§17), new-client card
    in the task flow, task page line editing.
  - **Still on the owner (web reminders):** run the push tables SQL in Supabase (schema.sql: push_subscriptions,
    reminders_sent) and add VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY on Render (values in server/.env). Test user:
    add demo@polyglot.test to INVITED_EMAILS on Render and run server/demo_account.sql — not confirmed yet.
  - **To bring to the iPhone app** (web-plan "To bring"): lines + Describe window, task lines with price, new-client
    card in the task flow, task page editing.
  - Remote Control from the phone works (Claude app → Code → the session with the green dot); the laptop stays awake
    on power, lid closed = do nothing. To auto-connect: VS Code → `/` menu → Settings → Enable Remote Control for
    all sessions (owner did not ask to set it yet).
- **Latest (2026-11-24 → 12-01): the separate WEB VERSION in `web/` + sign-in.** Read `docs/web-plan.md` first
  (the parts, and the table of what differs between the iPhone app and the web). Built and tested by the owner in
  the PC's browser (http://localhost:8082, `cd web` → `npm run web`; the iPhone app's Expo uses 8081): computer look
  (menu left, month beside the day's list, Money in two columns, centered pages, windows as cards), the work as
  lines + a 🎤 "Describe it in words" window, voice / receipts / reports / PDF preview + "Open large" in the browser,
  the Send window like YouTube's share (Gmail · Email · WhatsApp · Download, then "Did you send it?").
  **Sign-in (decisions §15), tested 2026-12-01:** Forgot password, email check on sign-up (EMAIL_CHECK=on in
  server/.env; letters go from the owner's Gmail via Supabase SMTP), Continue with Google (Google Cloud project
  "Polyglot Invoice", testing mode, 4 test users), by invitation (INVITED_EMAILS, still empty = open).
  Also on the iPhone app: 🎤 on tasks / notes; prices in a task's text become invoice lines.
  **Next:** web-plan part 4 — the server online on Render (free), then the site online; set WEB_URL, WEB_ORIGINS,
  INVITED_EMAILS there, and add the real site address to Supabase's Redirect URLs. Then bring the web's
  "lines + Describe window" to the iPhone app (owner: "probably for all versions").
  The PC's Wi-Fi address changes between two networks (10.0.0.79 / 192.168.1.159): `mobile/.env.local` must match.
  Supabase free projects pause after ~a week unused (the owner's other project "crm-engine" did).
- **GitHub:** https://github.com/AnatoliiVashkevich/Polyglot-invoice (private, branch main). Push after each commit
  when the owner asks (`git push`). Secrets stay out: `server/.env` is git-ignored.
- **⚠️ FIRST THING NEXT SESSION: remind the owner to test (they asked, 2026-11-21):**
  1. The **Money report** again: PDF in French and in Russian (the layout broke with long French words: fixed;
     own words were not translated because "Zelle" stayed Latin: fixed), Excel, CSV, filters + period + language.
  2. Receipt photo (＋ → Expense) after the HEIC → JPEG fix; PDF receipt (📄 Choose a file); zoom + Save / Share.
  3. Step 8 part 3: 📷 Photo of the receipt in the materials window + "This looks already saved".
  6. **Sales tax, line kinds and cards (2026-11-22, §10b).** FIRST the owner runs `server/schema.sql` again in
     Supabase (SQL Editor → paste all → Run; safe to run again): it adds the `catalog` table (without it, Create
     and the cards list fail). Then: each line has 🔧 Work · 🛒 Bought for the client · 📦 Product with a grey hint;
     a Product line shows "Sales tax on products" with the % on Review (Settings → Sales tax = the default);
     after Create: "Saved to your products and services: … · Undo"; the same work on a second job also becomes a
     card; typing 2 letters suggests cards; Settings → My products and services (change / delete / ＋ Add).
     The tax % is also right under the price of each Product line; change it → "Use 8% for new invoices too?".
     **Owner must run in Supabase SQL** (cards with a description):
     `alter table catalog add column if not exists description text not null default '';`
     `alter table catalog add column if not exists cost numeric(12,2) not null default 0;` (purchase price)
     Then: a 📦 product card with a purchase price shows "Profit for 1"; sell it on an invoice, mark Paid →
     Money shows the 📦 PRODUCTS block (sold · purchase cost · profit), also in the report files.
     Also check what the AI picks: "Home Depot 46" → Bought for the client, "my custom cabinet 400" → Product.
  7. **Loader (2026-11-22):** only on a page's first open; swiping the calendar must not blink.
  5. **Screen language (2026-11-22):** Settings → Your language → Русский: every screen switches at once and stays on
     Settings; close and reopen the app: still Russian. Check the words on every screen; tell what sounds wrong.
- **Still to build from §10b:** the new Money page layout (sales / cost / profit, the SALES TAX block with
  "I paid sales tax") and the new expense types. Open: purchase price on a card. Also asked:
  add a "Ready for release" step (server in the cloud, Supabase Pro, fix full-history reads, AI limits per user,
  load test + alerts)? No answer yet.
- `server/demo_data.sql` (not committed): wipes all data and adds demo data for the last signed-in login.
  4. Client's page (2026-11-22): one 📍 Navigate (no buttons next to addresses), "Which address?" in the app's own
     window, new 📤 Share (name, phone, email, addresses).
- **New rule (2026-11-22): the app standard** — product-decisions §2b, also in CLAUDE.md. Every new window in the
  app's look (`ChoiceSheet` for choose-one, never `ActionSheetIOS`).
- **Latest (2026-11-21):** step 8 parts 1–4 built (Money tab, expenses with receipt photos, materials-window receipt +
  counted-once check, reports in any language: `server/money_export.py`, `report_i18n.py`, `languages.py`).
  Also: filters everywhere (Calendar: several at once + All + Needs action + General / Client expenses; Clients:
  Needs action / Owes you / Late / Not sent / Upcoming + All; Money: combinable, under Profit with the periods),
  Navigate asks which address, one loader for every wait (`whileBusy`, 0.25 s), Send / Delete by swipe.
  Tests: server 141, app 83. Still to discuss with step 8: deposits. Ideas saved in phone-notes.md (any language
  when sending, price + paid on a task, several tasks in one invoice).
- **Latest (2026-11-20):** Step 7 built and tested except two small things put off by the owner (Terms translation;
  the client's copy, hidden until release). **Step 8 started:** part 1 Money tab built and tested
  (`server/money.py` `report()`, `GET /api/money`, `mobile/src/app/(tabs)/money.tsx`, `src/lib/periods.ts`,
  `src/lib/money-filter.ts`; Received / Waiting / Expenses are filters). Calendar (§5c, on trial, flag
  `CALENDAR_RANGE` in `src/lib/features.ts`): Day · Week · Month with a summary, filter chips under the grid,
  ⚠️ Needs action (combines with the kind chips) + a "why" line on rows, important first, the grid scrolls away,
  swipe Send / Delete on not-sent invoices and estimates, a "Preparing the PDF…" card (`showToast({busy})`).
  Voice removed from the first invoice screen (§6v). Sent only when really sent + 📤 Share a task (§6x).
  Tests: server 117, app 73. **Next:** step 8 part 2 (＋ → Expense with a receipt photo, the AI reads it), then part 3
  (receipt photo in the materials window + counted-once warning), part 4 (CSV export).
  **Ideas saved for a later talk (in phone-notes.md, NOT decided):** price + paid status on a task without an invoice;
  several tasks in one invoice (pool cleaner, monthly); a Cancel status for tasks was offered, no answer yet.
- **Latest (2026-11-19, end of the long session):** after step 6 the owner asked for, and got: clients improved
  (§6h), repeating tasks and notes (§6g), Edit top right / Delete bottom, linked stages + the two stories pay-before /
  pay-after (§6i), status teaching lines and "Is the job finished?" (§6j), client page Upcoming / History.
  Tests: server 86 (95% coverage, main.py 99%), app 47 (src/lib 100% lines). ✓ Done on notes stays (agreed earlier;
  the owner asked why, got the reason, did not ask to remove it).
- **Step 7 in progress.** Part 1 built (§6k): `server/ai.py` (OpenAI, `OPENAI_API_KEY` in `server/.env`, model
  `AI_TEXT_MODEL` default gpt-5.4-mini), `POST /api/ai/lines`; app `src/lib/ai.ts` (consent + call),
  `src/lib/quick-lines.ts` (offline reader), "✨ Describe it in one go" in `new-invoice.tsx`. Part 2 built (§6l):
  `ai.translate_texts` + `_translated()` in main.py (cached per line in `lines[].tr`), language switch on the job card,
  languages in Settings. Tests never call the real AI (conftest `no_real_ai`). Trade context §6m: `ai.context(trade)`,
  `businesses.trade` — **owner must run:** `alter table businesses add column if not exists trade text not null default '';`
  Next parts: 🎤 voice
  (transcribe → fill the questionnaire), translated PDF in the client's language, "Check in my language", fixing
  translations. Windows: print Cyrillic from Python with `PYTHONIOENCODING=utf-8`.
- **Step 5 is done and tested on the iPhone (2026-11-19).** Feedback fixed (product-decisions.md §6f): button and
  field frames, Work / Materials on every line (no Expenses screen; Create asks "Add these materials to your expenses?"),
  prices kept from estimate → task → invoice, "Pick from all contacts", "Choose the customer". The job card is
  `src/app/job/[id].tsx`; notifications in `src/lib/notifications.ts` (the late-invoice notice was not seen live yet).
- **Step 6 (Clients) is done and tested on the iPhone (2026-11-19): "perfect".** Clients tab
  `src/app/(tabs)/clients.tsx` (search, "owes $" per client, "＋ New client"), the client's page `src/app/client/[id].tsx`
  (Call / Text / Navigate, Paid total / Owes now, contacts, language, notes, their jobs newest first; ＋ pre-fills the
  client), `src/app/edit-client.tsx` (edit / new / delete). Pure helpers in `src/lib/client-tools.ts` (tested).
  Server `GET /api/clients` now returns `paid` and `owes`.
  **Open ideas to discuss with the owner** are in product-decisions.md "Still to decide" (easier price entry, repeating
  tasks, history, notes). Remind the owner about them.
- If Metro says a package "could not be resolved" after a new install: stop Expo and run `npx expo start --clear`.
- The owner saw the app "crash like a reload" sometimes. Most likely Fast Refresh reloading while code was being
  edited; the owner will report if it happens when nothing is being changed (ask for the screen and a screenshot).
- **Clients improved (2026-11-19, §6h):** "client" wording, client page filters / months / Show more, client info
  and Call / Text / Navigate on every job (`components/contact-bar.tsx`), several addresses per client
  (`components/address-picker.tsx`). **The owner must run in Supabase SQL:**
  `alter table clients add column if not exists addresses jsonb not null default '[]'::jsonb;`
  (saving a client fails until then). Then the owner tests; then repeating tasks and notes (§6g).
- **Repeating tasks and notes built (2026-11-19, §6g), waiting for the owner's test.** Server: `repeat.py` (dates),
  kind "note", `series_id` + `repeat` on items, one row per visit, `?scope=one|following` on PATCH / DELETE, no end
  date extends in `GET /api/items`; a task needs a client. App: `new-note.tsx`, `components/repeat-picker.tsx`,
  `components/ask-scope.ts`, Repeat step in `new-task.tsx` (no Skip), notes in the calendar (amber, 📝, 🔁 for
  repeating), ✓ Done on the job card. **The owner must run in Supabase SQL:**
  ```
  alter table items drop constraint if exists items_kind_check;
  alter table items add constraint items_kind_check check (kind in ('task','estimate','invoice','note'));
  alter table items add column if not exists series_id uuid;
  alter table items add column if not exists repeat jsonb;
  create index if not exists items_series_idx on items (series_id);
  ```
- **Next (older note):** first the open ideas in product-decisions.md "Still to decide" (repeating tasks, easier price entry,
  history, notes, deposits), then Step 7 (voice and languages). Ask the owner which first.
- **Steps 0–4 are done and tested on the owner's iPhone (2026-11-19).** The owner loves the app so far.
- Step 4 built: server `invoice_pdf.py` + `doc_i18n.py` (PDF labels in 5 languages; Cyrillic via Arial on Windows —
  hosting will need DejaVu or PDF_FONT), `GET /api/items/{id}/pdf?lang=`; app `src/app/invoice/[id].tsx` (PDF preview
  in a WebView, Send / Mark Paid / Undo payment / Edit / Later), `components/mark-paid-sheet.tsx`,
  `components/business-sheet.tsx` (FROM details, opened from Review), edit mode in `new-invoice.tsx` (`?id=`),
  swipe actions in the day list, "!" on overdue bars, calendar shows only the weeks a month needs.
- Owner decisions from testing are in `product-decisions.md` §6d–6e (Send stays automatic, wording, review = everything
  on the PDF, client details together on the PDF).
- Tests: server 42 (`test_invoice_flow.py` walks a whole invoice and reads the PDF text), app 14 (`npm run check`).
- **Next: Step 5, the job card and the stages** (estimates, tasks, reminders). Ask the owner before starting it.

## How the server runs (testing)
- `cd C:\polyglot-invoice\server` then `venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 8000` (no --reload: on Windows it gets stuck; restart the server after changing server code).
  Keys are in `server/.env` (copied from crm-solo, git-ignored). Tests: `venv\Scripts\python -m pytest`.
- The app finds the server automatically: the PC that runs Expo, port 8000 (`mobile/src/lib/api.ts`).
  `EXPO_PUBLIC_API_URL` in `mobile/.env.local` overrides it (Expo must be restarted to read it).
- Over Wi-Fi (LAN) works. A tunnel for the server (e.g. cloudflared) is not set up; installing it was blocked, ask the owner.

## How the owner runs the app on the iPhone (what worked)
- The owner has a free Expo account (**qanatolii**), signed in both in Expo Go and on the PC (`npx expo login`).
  The tunnel needs both sign-ins in this SDK.
- Same Wi-Fi: `cd C:\polyglot-invoice\mobile` then `npx expo start` (this is what works with the server).
- Tunnel: `npx expo start --tunnel` (`@expo/ngrok` is a dev dependency) — but then the phone can't reach the server on port 8000.
- If no QR code shows (Claude starting Expo in the background has no QR), the owner types the address
  `exp://<tunnel>.exp.direct` into Safari on the iPhone. Find it with `curl http://127.0.0.1:4040/api/tunnels`.
- The blue gear button on screen is Expo Go's own tools button, not part of the app.

## Files to read in a new chat
1. `CLAUDE.md`: how to work with the owner and the project layout
2. `docs/product-decisions.md`: every agreed product rule
3. `docs/build-plan.md`: the steps, in order
4. `docs/screen-map.html`: the approved screen sketches (open it in a browser)

## Background
- The old web app is in `C:\crm-solo` (FastAPI + plain JS + Supabase). It is a **reference only**. Reuse from it in
  step 2: `auth.py`, `database.py`, `voice_ai.py`, `doc_i18n.py`, `invoice_pdf.py` (Cyrillic fonts, 5 languages),
  `receipt_ai.py`, `money.py`, and the tests' fake-database approach (`tests/test_api.py`).
- The Supabase project from crm-solo holds only test data; the new schema may replace it (ask the owner first).
- The owner pays the Apple Developer account ($99/year) only when steps 0–9 are perfect. Until then: Expo Go only, no paid services.
