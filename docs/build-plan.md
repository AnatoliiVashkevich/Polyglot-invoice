# Polyglot Invoice — build plan (instructions for Claude)

Read this file and `product-decisions.md` at the start of every session. Work on ONE step at a time, in order.
A step is done only when its **"Test on iPhone"** works for the owner. Then mark it `[x]`, note anything changed in
`product-decisions.md`, and ask before starting the next step.

**Rules for every step**
- Messages to the owner: short, one question at a time (they're not a developer).
- Follow `product-decisions.md`. If something isn't decided there, ask; don't invent product rules.
- App Store rules from day one: permissions asked only when needed, with a reason; no copied Apple design; no placeholder screens shipped.
- Every screen string goes through translations (5 languages) from the start; English first, the others before release.
- Server changes come with tests. App logic that handles money (totals, tax, numbering) gets unit tests.
- Commit to git at the end of each step (the owner has asked to keep things safe).

**Project**
- New folder `C:\polyglot-invoice` (a separate git repository; the old `C:\crm-solo` stays untouched as a reference).
  - `mobile/`: Expo SDK 58 (React Native, TypeScript, expo-router). Tested with **Expo Go** on the owner's iPhone.
  - `server/`: Python FastAPI. Reused from crm-solo: auth, Supabase access, `voice_ai.py`, `doc_i18n.py`, `invoice_pdf.py`,
    `receipt_ai.py`, the money math, adjusted to the new tables.
  - `docs/`: these two files.
- Database: a new, simpler schema (clients, items, expenses, settings).

---

## Steps

### [x] 0. Setup: "Hello" on the iPhone  — tested on the iPhone 2026-11-19
- Check Node (Expo needs a recent Node 20 LTS or newer; upgrade if needed), create the folder and git repo, create the Expo app.
- Run it with `npx expo start --tunnel`; the owner scans the QR code with Expo Go.
- **Test on iPhone:** the app opens and shows "Polyglot Invoice" and the 4 bottom tabs.

### [x] 1. The calendar (fake data)  — tested on the iPhone 2026-11-19
- Month grid like the iPhone calendar, in our own look: swipe between months, the year follows, Today button, accent circle
  on today, filter chips, colored bars with the customer's first name, the day list under the month, the floating ＋ with its menu.
- **Test on iPhone:** swiping, tapping days, the list, the ＋ menu all feel natural.
- Note: on a phone the bars are too small to tap one by one, so tapping a day opens its list and a row opens the job
  (the job card comes in step 5). Tell the owner if this differs from the decisions.

### [x] 2. Server and database  — tested on the iPhone 2026-11-19
- New schema; FastAPI endpoints for clients, items (task / estimate / invoice), expenses, settings; tests.
- Run the server on the PC, reachable from the phone through a tunnel (later: hosting).
- Sign in with email and password (Supabase). Sign in with Apple comes in step 10 (it needs a development build).
- **Test on iPhone:** sign up, sign in; the calendar now shows real (empty) data.

### [x] 3. New invoice by typing (the core, Free plan)  — tested on the iPhone 2026-11-19
- The questionnaire: 1 customer (search clients → phone contacts → new) · 2 check info · 3 work + prices
  (plain fields; each line Work or Materials) · 4 date and due date · 5 review → Create (asks to save materials as expenses; changed 2026-11-19).
- Numbering (INV-0001, editable, continues the user's format), optional tax, totals.
- **Test on iPhone:** create a real invoice in under a minute; it appears on the calendar.

### [x] 4. PDF, send, paid  — tested on the iPhone 2026-11-19
- The PDF (official language; labels translated), the share sheet → Requested automatically, Edit / Later, Mark Paid
  (method + date), Undo payment, paid = locked, swipe actions in the day list.
- **Test on iPhone:** send yourself an invoice via Messages or Mail, mark it paid, see it turn light with ✓.

### [x] 5. The job card and the stages  — tested on the iPhone 2026-11-19
- The next-step button; estimates (Created → Sent → Schedule the job / Make invoice); tasks (customer, what, date + time,
  reminder); task → invoice prefilled; local notifications for task reminders and late invoices (with the ready reminder message).
- **Test on iPhone:** walk one job from estimate → scheduled → done → invoice → paid.

### [x] 6. Clients  — tested on the iPhone 2026-11-19
- Clients tab: list, search, the client page (contacts, preferred language, paid / owes, their jobs); ＋ pre-fills the client;
  Call / Text / Navigate.
- **Test on iPhone:** find a client, call, navigate, start an invoice from their page.

### [ ] 7. Voice and languages (the main selling point)
- Status 2026-11-20: built and tested on the iPhone, except two small things the owner put off ("big things first"):
  translating the invoice Terms text, and the client's copy in their language (hidden until the release step).
- 🎤 recording → AI fills the questionnaire (skips filled steps) · the trade glossary · two PDFs (official + client's
  language) · "Check in my language" · fixing translations (edit your text, or ✏️ on a translated line) · AI consent notice.
- **Test on iPhone:** dictate in Russian, the client gets English + Spanish PDFs that say exactly what was meant.

### [ ] 8. Money and expenses
- Expense with receipt photo (AI reads it), linked to a client or General business; the "Add these materials to
  your expenses?" window at invoice Create also offers **Take a photo of the receipt** (owner, 2026-11-19), and a receipt
  that looks already saved for that invoice gets a warning (counted once); Money screen (periods, received,
  waiting, expenses, profit, tax set-aside, sales tax shown separately); CSV export.
- **Test on iPhone:** add a receipt, see this month's profit.
- Parts: **1. Money screen** (built and tested 2026-11-20) · **2. ＋ → Expense with a receipt photo** (built 2026-11-20, to test) · **3. the receipt photo in
  the materials window + the counted-once warning** (built 2026-11-21, to test) · **4. Report: PDF / Excel / CSV** (built 2026-11-20, to test). Deposits: discuss with this step.
- **5. Sales tax, line kinds and cards** (built 2026-11-22, to test; decisions §10b): lines Work · Bought for the
  client · Product; one tax % per invoice (from Settings, can be changed) on Product lines only; the AI guesses the
  kind; cards for new products and repeating work, saved quietly at Create with Undo, suggested while typing, listed
  in Settings. Needs the `catalog` table (schema.sql). Still to build: the Money page layout, the sales tax block,
  the new expense types.

### [ ] 9. First launch, settings, translations
- Onboarding (6 screens with "why" lines and the live preview); Settings (Business, Invoices, App, Account, About with
  feedback); export all data; delete account; all 5 languages complete.
- **Export and import of everything** (owner, 2026-12-01): all data in the app can be saved as a file and read back
  into another copy or version of the app (e.g. a future business version). Separate exports for client cards,
  product cards and service cards (spreadsheet-friendly, CSV / Excel), plus one full file with everything
  (clients, jobs, invoices with lines and statuses, payments, expenses with receipts, cards, settings) in a format the
  app can import without losing anything. The Money reports stay for reading / the accountant; they are not the
  import format.
  - **Size** (owner): after years of use with many photos it must still work. The data file (small, megabytes) is
    separate from the photos (receipts); photos go in their own archive, in parts if big (e.g. by year), so the
    important data never gets stuck behind heavy photos.
  - **By section and all at once:** clients, products, services, invoices, expenses each on their own, or
    everything with one button.
  - **Clients back to the phone's contacts:** export clients as a contact file (.vcf, the same format we read in
    "From a contact file"); the iPhone opens it and offers "Add all contacts".
- **Done early (2026-11-22, owner asked):** the screen language: es / pt / ru / uk translations, switching in
  Settings, the iPhone's language for a new account (product-decisions §9).
- **Test on iPhone:** a fresh account set up in 2 minutes; switch the app to Russian; delete a test account.

### [ ] 10. Plans and Apple-only features (needs the Apple Developer account, $99/year)
- **The owner pays the $99 only when steps 0–9 are perfect.** Until then: no paid accounts, Expo Go only.
- Development build with EAS (replaces Expo Go for testing); Sign in with Apple; RevenueCat: 14-day Pro trial without card,
  then subscription; Free plan = 300 invoices total; Pro features locked but visible; limits stored on the server.
- **Test on iPhone:** trial countdown, subscribe in Apple's test mode (sandbox), Free plan limits.

### [ ] 10b. Online payments with Stripe (owner, 2026-11-22: "we plan Stripe, it's a cool thing")
- First: the server online (HTTPS), needed for Stripe's "paid" messages (webhooks); also needed for the release.
- The contractor connects their own Stripe account in the app (Stripe asks their details); each invoice gets
  **"Pay online"** (card, Apple Pay, bank / ACH); Stripe tells the server → the invoice becomes **Paid** by itself +
  a notification. Zelle / cash / check stay manual (no API). Details, costs, security: product-decisions §10c.
- **Test:** pay a test invoice in Stripe's test mode; it turns Paid without touching the app.

### [ ] 10c. Before release: long testing, wording and hints, security (owner, 2026-12-01)
- **Testing:** once everything works, the owner tests hard for at least 2 weeks to find weak spots, then fixes.
- **Wording:** rename many section names, field labels and descriptions; add instructions and hints everywhere
  they help (like the "How do I make a contact file?" page).
- **Security** (the owner: "very important — lots of data, including money"): make sure clients' data can't leak.
  To go through together: each login sees only its own data (the server checks every request; add database rules in
  Supabase as a second lock), secret keys only on the server, HTTPS everywhere, sign-in (passwords, Google, invites,
  limits on tries), what goes to the AI (OpenAI) and what is kept, invoice links sent to clients, backups, deleting
  an account and its data, logs without private data. Then a security review of the code and fixes.
- **Error reports** (2026-12-02, BUILT for the web the same day, owner: "why wait"): the app sends its errors to
  our server by itself (`web/src/lib/error-report.ts` → `server/errors.py`, table `client_errors`, kept 30 days,
  emails / phone numbers blanked out); a crashed screen shows "Something went wrong" + Try again. Claude reads them:
  `cd server` → `venv\Scripts\python errors.py recent`. The iPhone app needs the same later.

- **Deleting anything** (decisions §18): Undo, a 30-day Trash with Delete forever, Void for sent / paid invoices,
  email export + confirm + grace period for big deletes; follow the privacy laws; deleting for real stays easy.
- **Deleting clients:** think through the scenarios (decisions §18: ask more, mark clients with records, export
  first, keep or delete their documents, email confirmation).
- **Sign-in and sign-up:** more work expected (owner, 2026-12-01); details when we get there.
- **Integrations:** Stripe (step 10b), maybe other services that make the app easier to use (to choose later).
- **Cost per user** (owner, 2026-12-01; see also the phone note "AI costs, limits and subscription price"): estimate
  for an average user per month — AI tokens (voice, text → lines, translations, receipts), database space (rows,
  receipt photos, PDFs), server and email; then the limits and the subscription price that keep the app profitable.
- **Paying for AI with credits** (owner idea, 2026-12-03, to decide with the cost numbers): free starter credits;
  when they run out, a message and "buy more" for an amount the person picks (about 10× our AI cost); the app's
  basics (clients, calendar, invoices by hand) always work without credits. Show the balance as a PERCENT bar
  (like a phone battery) + "about 40 requests left" (owner: requests, not "invoices" — translations and control
  count too), never "tokens" / "credits"; warn early. What makes it grow: number of AI requests, text sent, text
  answered (≈5× the price of text sent), conversation steps (history resent), voice minutes, receipt photos, the
  model; the size of the user's data barely matters (only what a request needs is sent). **A request already started is always finished, even with no
  credits left** (owner: so nobody gets angry): the small minus comes off the next purchase; at most one such
  request in debt. Notes: on the iPhone, Apple's in-app purchase rules likely apply to credits used in the app (fixed
  packs like $5 / $10 / $20, Apple's commission) — check before release; on the web Stripe can take any amount.
  Maybe mixed with a subscription for heavy users. Also discussed: switch the AI from GPT-mini to Claude via the
  Claude API (the user's own Claude subscription can't pay for a third-party app); first compare them on the price
  tests once an Anthropic API key is in server/.env.
- **AI prompts** (owner, 2026-12-01): at the end, tune the prompts — what the AI writes in invoices (lines, wording)
  and how it translates.
- **Mixed languages** (owner, 2026-12-01): people in the US often speak half Russian, half English trade words
  ("поставил drywall, сделал trim, купил в Home Depot"); the AI often gets confused. Work out word lists
  (dictionaries) per trade and per language pair, so both the voice recognition and the AI read such words right;
  maybe also learn the user's own words from their cards and past invoices.
- **Live words while recording** (later goal, owner 2026-12-01): only from our own model (streaming), never the
  phone's recognizer (one language, garbles mixed speech). For now: a live sound wave + a note (built on the web).
- **Cards suggested from what the AI hears** (owner wants it, 2026-12-01; details to discuss): when the spoken or
  typed words sound like an existing product or service card, the app offers the matching cards with their prices,
  and the person picks the one that fits. (Today cards are suggested only while typing a line: decisions §10b.)

### [ ] 11. Release
- **First remind the owner:** the client's extra copy in their language is hidden (§6n); decide how to send two files.
- Host the server online; privacy policy and terms (website); App Store listing that leads with languages;
  screenshots; icon; TestFlight with 2–3 real contractors; fixes; submit for review.
- **Test:** testers use it for real work for a week.

## Strong sides vs. competitors — to make even stronger (owner, 2026-12-02: "weak ones pull up, strong ones push to the max")
To discuss how to improve each:
1. **Any language in, the document in the client's language** — the main difference: more languages (any, with the
   right PDF fonts), mixed speech (trade word lists), choosing the client's language when sending, translations the
   user can check in their own language.
2. **Voice → invoice lines (AI)** — better prompts, cards suggested from what the AI hears, live words later,
   the voice everywhere it saves typing.
3. **Simplicity for one person** — fewer screens and buttons, clear names, hints and how-to pages (like the contact
   file page), nothing to learn.
4. **The audience: immigrant contractors** — speak to them in the App Store, ads and help pages in their languages.
5. **A lower price** than Jobber / Housecall Pro — set it after the cost per user is known (step 10c).

## Decided direction, to design next (owner, 2026-12-03): making ANY document = a CHAT with the assistant
**For every kind (owner): invoice, estimate, task, note… — the same chat first, then the kind's own short step.**
The lines screen is overloaded ("I get anxiety looking at it"). New flow:
1. **Step 1 — the assistant chat** (the main way): the history on top, at the bottom the same input as Claude's
   chat — text field + 🎤 (voice → text → Send). The AI asks, answers with the list of work and prices (like 💲
   version 4: items, usual price, one short question each); the worker edits the sums in the boxes, deletes what
   shouldn't be billed, confirms "this goes in the invoice". Line kinds, tax, qty etc. are filled by the app in the
   background.
2. **Step 2 — "Materials and products"** (Claude's name pick): "Bought materials for this client or sold your own
   product? Write them here. No — tap Next." The lines live here; adding work by hand is still possible.
3. **No AI balance:** a tap on 🎤 or on the text field → a popup "Your AI balance has run out" → [Top up] /
   [Fill in by hand] (goes to step 2, the manual lines: always free). A conversation already started is finished
   even at zero (owner's rule); the popup comes only before a NEW request.
**Steps after the change** (owner, 2026-12-03: the client step STAYS first and is picked BY HAND — names said with
an accent are often misheard, so the client is never taken from the voice):
- Invoice / estimate: 1 Client · 2 Check info (new client only) · 3 Assistant chat (work + prices, replaces the
  lines screen) · 4 Materials and products (invoice only; also where "Fill in by hand" leads) · 5 Date · 6 Review →
  Create.
- Task: 1 Client · 2 Assistant chat (what to do, prices optional) · 3 When? · 4 Repeat? · 5 Remind you? (as now).
- Note: one screen as now (text or voice), no chat — to confirm with the owner.
- **ONE scheme for task / estimate / invoice** (owner, 2026-12-03, "build it, let's see"): 1 Client (by hand) ·
  2 Check info (new client) · 3 Assistant chat (work + prices: OPTIONAL in a task, REQUIRED in an estimate / invoice)
  · 4 Materials and products (task: what to buy; estimate: materials; invoice: bought and sold) · 5 When (task: date,
  time, repeat, remind; estimate: date; invoice: date + due) · 6 Review → Create. Prices must be seen: an estimate /
  invoice can't be created with a line without a price (red), and AI-suggested prices left untouched get "The AI
  suggested these prices. Checked?" [Yes] [Fix]. First build (web): the chat as the work step; the current lines
  screen becomes "Materials and products" (the chat's lines are there too, editable by hand).
  **First build DONE on the web (2026-12-03):** `components/assistant-chat.tsx` — invoice / estimate: step 3 of 6
  "What did you do?" (chat), step 4 "Materials and products" (the old lines screen); task: the "What needs to be
  done?" step shows the chat first (prices optional), then its lines. Open: the task's "Check info + address" step
  (owner asked why the task lacks it — today the address picker sits under the task's lines).
  **Decided + built (owner, 2026-12-03):** the client's info screen ONLY for a new client (task, estimate, invoice);
  an existing client goes straight on. The last step points out what the client's card lacks (address, email,
  phone): invoice / estimate — "Not filled in: … Tap to add" on the BILL TO card (fixing it comes back to Review);
  task — a card with the missing fields on the "Remind you?" step, saved into the client with Create. A client with
  several addresses picks the job address on Review (invoice / estimate).
- **ONE AI gate** (owner, 2026-12-03: "mark everything AI so it can be switched off when the balance runs out"):
  server `main.ai_user` — every /api/ai/* endpoint depends on it (tests/test_ai_gate.py fails if a new one doesn't);
  app `askAiConsent()` in lib/ai.ts is called before every AI use. The balance check goes into these two places.
  PDF translations also use the AI: they must check the balance too (or fall back to the original text).
- **TO THINK THROUGH (owner, 2026-12-03, "leave it in the plan, I'll think later"): HIS price comes first.** The owner
  said the work and "$400 for the whole job, I worked by the hour"; the chat split the work, put $400 on one item
  and invented prices for the rest. Owner's direction: the assistant must do what he says (his total / his hours),
  and MAY offer its own variant as a choice ("the usual prices for these works would be …"); no point checking him
  when he worked by the hour. Open: how such an invoice looks — one line "Работы: …" for $400, or every work on
  its own line without a price + "Labor (hourly)" $400 / "8 h × $50", or his $400 split by usual prices.
  Owner's later idea (same day): a SWITCH on the chat screen — first tab: the AI only puts his words in order (some
  people just want voice input to write what they say); second tab: the AI suggests prices. DONE on the web
  2026-12-03 (tabs "Help with the price" / "Just my words" + a Create button, decisions "Two tabs in the chat").
  Still open: his total / hours for the whole job.
Next: draw the screens and agree on them before building.

## Decided direction, to build (owner, 2026-12-03): one job = linked documents, no new screen entity
- **Step 1 BUILT on the web (2026-12-03):** the finish checklist (task with 2+ lines), "done: false" kept on the
  lines, the invoice from the task gets only the done work, "📅 Plan a visit for the rest (N)" on the task until its
  next visit exists (a new task filled with the undone lines, linked to this one), "· not done" on those lines.
  Next steps: second invoice / task per job, the hidden job id, the job tree.
- **Finishing a task = a short checklist** of its work lines: big "All done ✓" (one tap, the usual case) or "Not
  everything" (untick, change qty, add extra work). Not done → "Plan a visit for the rest?" — a new task filled in
  with the client, address and the undone lines. More work than planned and an invoice already made (prepaid) →
  "Bill the extra work?" — an invoice with only the added lines (ideally an add-on to the estimate the client signs:
  a "change order"). No invoice yet → the invoice gets only the work actually done.
- **Any document can start a job, any later one can be linked to it** (a new invoice to a past invoice of the same
  client, a task to an estimate…). Linking is offered, never required: one line "Continue the job "Bathroom" (Ann)?
  Yes / No" when the client has recent documents. Wrong link → Unlink / Link to another job.
- **A hidden job id on every document** (the first document's id): one invoice for several visits = same id; the job
  survives deleting its first document; money, profit and status per job are computed from it (all paid and no open
  task = finished). Linking documents of two jobs merges them (all get one id) — the one place needing care.
- **The job tree** on a document's page when the job has more than one document: progress, invoiced / paid / spent /
  profit, the branches (tasks, estimates, invoices). Expenses can carry the job id too (profit per job).
- **Matches the industry** (Jobber / Housecall Pro: several visits per job, follow-up visits, progress invoicing;
  construction apps: change orders) but without making the user create a "Job" first. Future: teams / accounting can
  get a visible Job or Request built on the same hidden id (a worker makes any document, the system makes the linked
  drafts behind it, a manager finishes them).
- Server today: any number of children per document and the whole tree from its root already work; what blocks is
  the app (one invoice per task, only the first linked invoice shown, a list instead of a tree).

## Planned, discuss before building: the client signs the estimate on their side (owner, 2026-12-02)
- The estimate goes with a link to a page on our site (no sign-in): the client sees it, types the name and signs →
  the estimate becomes Approved for the owner (+ a notification), the PDF gets the client's signature and the date.
  Built in-house, no paid service: a long random link, one signature, the time and the device saved (US e-signature
  law accepts this for ordinary estimates; not legal advice). The same page later gets "Pay online" for invoices
  (Stripe) — it is the "page for the client" from the weak spots.

## Weak spots vs. competitors — to strengthen (owner: "must plan this", 2026-12-02)
Compared with Joist, Jobber, Housecall Pro, Invoice2go / Square / QuickBooks. Our strengths: any language in →
the document in the client's language, voice → invoice lines, simplicity for one person, immigrant contractors as
the audience, a lower price. To think through and schedule each:
1. **No online payments** — Stripe (step 10b): "Pay online" on every invoice, Paid by itself.
2. **No team** — teams (second stage: owner + workers, roles, shared calendar).
3. **No links to other services** — accounting (QuickBooks), online booking by clients (planned above), a page for
   the client (their invoices / estimates, pay, approve).
4. **Not proven on the market** — no reviews, not in the App Store yet: TestFlight with real contractors, reviews,
   the App Store listing leading with languages (step 11).
5. **AI costs grow with use** — cost per user, limits, the subscription price (step 10c).

## To discuss (owner thinking, 2026-12-02): one "Job" instead of task / estimate / invoice
- Owner: the three are really one thing (work + prices); maybe everything should come from inside one job — send it
  as an estimate, an invoice / bill, or a receipt after payment — with the same statuses. Nothing to build yet.
- Claude's notes: in real life they are stages of one job (estimate = offer before the work, task = when / where,
  invoice = asking for money with a number for taxes, receipt = proof of payment). Housecall Pro works this way (the
  job in the center, estimate / invoice made inside it); Jobber keeps them apart with one-tap converting. Keep in
  mind: a sent invoice is a snapshot (changing the job later must not change it); one job may need several invoices
  (deposit + rest) and one invoice may cover several jobs; it is a big change to both apps with live data — much of
  it can be done in the screens first (start from the job, its documents inside), since the chain
  task → estimate → invoice already exists.
- **Owner likes "a request / order" as the container** (2026-12-02): one client's job = one folder holding its tasks
  (visits), estimates (even several options), invoices (deposit + rest), receipts, expenses, photos, notes.
  (In Jobber a Request is the first step — the client asks — and the Job holds visits and invoices.) Claude: strong
  idea — it answers "several invoices / tasks per job", gives profit per job (received − spent on it), keeps the
  history in one place. Keep it simple: a small one-off job needs no "create an order" step — making an invoice
  makes its order quietly; the folder shows only when it holds more than one thing.
  Owner's correction: the calendar keeps showing every task / invoice on its own day, as now (that spread is needed);
  the order is a link between them, not a replacement — for analysis later (conversion: how many requests became
  estimates, jobs, paid invoices; profit per order).
  Where it landed (owner + Claude, 2026-12-02): for one person no visible "order" — each chain
  task → estimate → invoice (they already know what they were made from) counts as one request, so the app can count
  how many times a client came, the conversion and the profit per request with nothing to create. For a company
  (business version) a visible Request: a call taken, a worker assigned, nothing lost. A request is the first step
  of an estimate — an unfinished estimate (owner); the other links already exist. Online booking (planned) brings
  requests in by itself ("confirm or decline"), even for one person.
  Counting chains (owner, to think through): a paid invoice counts as if the estimate and the task were there (it is
  their result), even when they were not made; a task with no estimate / invoice — what is it then (not billed yet?
  free / warranty work?) — to decide.
- **Mark Paid without sending** (owner, 2026-12-02): today an invoice must be sent before it can be marked paid, so the
  owner sends it to themselves when the client doesn't need it. Keep the focus on sending, but allow it. Claude's
  proposal: the big button stays "Send invoice"; under it a small quiet link "Client doesn't need it? Mark as paid" →
  the same payment window (method, date). BUILT on the web 2026-12-03 (owner: "go").

## Planned feature, stage not chosen yet: clients book a time (owner, 2026-12-02)
- Send a client a link; they see only the free windows (no other clients' details), pick a time, write name, phone,
  address and what's needed → a request appears in the app + a notification; the owner confirms with one tap
  (Claude's advice: confirm, not instant booking — jobs run late).
- **Off by default, switched on in Settings** (owner): only then the task form makes the time required — from / to
  (or start + how long; a service card can carry "usually takes 2 hours") — and maybe the description.
- Also needed: working days and hours, a gap between jobs for the road, how many days ahead, spam protection.

## Ideas for a second stage (decide at the end of development whether to do them now)
- **The app adapted to the user's line of work** (owner, 2026-12-01): through the AI, the hints and section names
  follow what the person does — construction / contractor services see one set; a real estate agent using it for
  meetings and closing deals sees another. Starting point: Settings already asks "What kind of work do you do?"
  (`trade`), which the AI uses today only to read words in that sense.
- **Teams: a business owner + a few workers** (owner, 2026-12-01; e.g. a tire shop with 3 workers): one shared
  business — clients, calendar, tasks, invoices; the owner sees everything live, gives tasks to workers, books a
  caller into a free time and the workers see it at once. Two people editing one record: while one edits, others see
  it read-only ("Ivan is editing") and get notified. Needs: data owned by a business instead of one login (the big
  change — cheaper to prepare early, while there is little data), roles (a worker doesn't see profit / expenses),
  "Who does it" on a task + notification, live updates, price per worker. Claude's advice: build in the second stage
  (keep the one-person app simple first), but decide early whether to prepare the database for it.
- **A separate business version** (owner, 2026-12-01): if the app finds its users, the teams features could be a
  separate business app; people move over with the full export → import (step 9).
