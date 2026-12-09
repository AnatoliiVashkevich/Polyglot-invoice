# Polyglot Invoice — product decisions (iPhone app)

The agreed user flow and rules, collected question by question with the owner. Updated after every answer.
Last updated: 2026-11-19.
**These rules can change** (owner, 2026-12-08): when one blocks or complicates a new change, ask the owner whether to
change it or keep it (CLAUDE.md, "Rules are flexible").

## 1. Product and platform

- **Main goal:** create invoices fast. Bonuses: payment tracking, reports, client base, income and expenses, a simple schedule.
- **Platform:** iPhone app built with Expo (React Native), developed on Windows and tested on the iPhone with **Expo Go**.
  The Python server (AI, PDFs, data) runs online; Supabase stays.
- **Selling it:** the app will be sold through the App Store.

## 2. App Store rules we follow from day one

1. Account deletion inside the app.
2. A privacy policy, and a clear notice plus consent before voice or text is sent to OpenAI.
3. Microphone and contacts permissions are asked only when first needed, with a reason.
4. Subscriptions use Apple in-app purchases (Apple keeps 15–30%). Customers paying the user for jobs is not affected.
5. Sign in with Apple is offered.
6. The calendar works like Apple's, but its look is our own (no copied design or icons).
7. No unfinished screens; a demo account for Apple's reviewer.

## 2b. One app standard for every screen (owner, 2026-11-22: "use these rules every time you build something new")

- **Instructions and help pages** (owner, 2026-12-02: "I love instructions"): very detailed — every step — but simple:
  a picture for each step (a real screenshot, personal data blurred, red arrows / circles) with ONE short line under
  it. Little text; no paragraphs. The model: the "How do I make a contact file?" page.
  Don't overload the screens with them (owner): a hint / help link only where something is NOT obvious. Idea, not
  decided: show or highlight the help link only after the person failed at that action, e.g. more than twice.
- **Every window looks like our app**, never the iPhone's plain grey menus:
  - "Choose one" (which address, which option…) → `ChoiceSheet` (`src/components/choice-sheet.tsx`): a sheet from
    the bottom, big title, big rows with an icon and a grey line under the name, Cancel at the bottom.
  - Bigger windows (forms, report, share) → the same bottom sheet / page sheet look with our colors, `BigButton`, `Chip`.
  - The only iPhone windows we keep: the share window, the photo/file pickers, and short Yes/No warnings (Delete?).
- **Every wait** → the same loader card (§5d), shown only after 0.25 s, and only when the screen has nothing to show
  yet or you started an action (PDF, AI, sending). Swiping and coming back update quietly (§5d).
- **Filters** → chips that wrap (no side scrolling), "All" first, several can be on together.
- **One button for one action** on a page (no repeated buttons on every row).
- **The keyboard never covers the field** (§6u).
- **Every bottom window with a handle closes by pulling it down** (owner, 2026-11-22: "I see the handle, I expect to
  pull it down"), besides Cancel and tapping outside. Code: `useSheetDrag` + `<SheetHandle>` in
  `src/components/sheet-drag.tsx`; new bottom windows use them. **Form windows** (fields to fill, like a product card) use the iPhone's own card
  window instead (`presentationStyle="pageSheet"` + `allowSwipeDismissal`): it follows the finger from its top and
  closes when pulled down, natively (owner, 2026-11-22: the handle must react to the finger).
- **Long words never break the layout** (owner, 2026-11-22: Russian words are longer): buttons and labels in a row
  shrink a little (`adjustsFontSizeToFit`) or go to a second line; no fixed widths that only fit English.

## 3. Free trial and subscription

- **14-day free trial of Pro**, everything included, **no card needed**. The trial is tied to the account, so reinstalling doesn't
  restart it. Then a subscription through Apple (Face ID; no card typed into the app). Managed with RevenueCat.
- **Free plan (after the trial):** up to **300 invoices in total**, created by typing · send the PDF · Mark Paid ·
  calendar with invoices · client list (created from invoices). After 300 invoices, a subscription is needed to create
  more (everything stays visible and exportable).
- **Pro:** 🎤 voice with AI · AI translation of PDFs · estimates · tasks / schedule · Money and reports ·
  expenses, receipt photos, photos · Navigate / Call / Text buttons.
- **Users never lose information:** after the trial, Pro items stay **visible, read-only**, and **export of all data**
  (CSV and PDFs) is always free.
- The Free/Pro split is stored on the server, so it can change without a new App Store release.
  Avoid taking features away from people who already pay.

## 4. One object: Task → Estimate → Invoice

- Task, estimate and invoice are **stages of the same job**, created and edited with the same flow.
- Money counts as **income only when the invoice is Paid**.
- **Invoice statuses:** Created (normal look) → Requested (clearly marked, waiting for money) → Paid (lighter, ✓).
  Sending through the share sheet switches it to Requested automatically; the user can change the status by hand at any time.
- **Task statuses:** Created → Done; it can be turned into an estimate or an invoice.
- **Estimate statuses:** Created → Sent (automatically when sent). There is **no "Accepted"**: scheduling the job means
  the customer said yes.
- **One big "next step" button** on every job card, so nobody has to figure out what to do:

  | The job is… | The big button says |
  |---|---|
  | Estimate, Created | **Send estimate** (it becomes Sent) |
  | Estimate, Sent | **Schedule the job** · **Make invoice** |
  | Scheduled job | **Job done → Create invoice** (prefilled) |
  | Invoice, Created | **Send invoice** (it becomes Requested) |
  | Invoice, Requested | **Mark Paid** |
  | Paid | ✓ Done, no button |

  Other actions (Edit, PDF, Delete…) are smaller, underneath. Steps can be skipped (a quick job can go straight to an invoice).

## 5. Calendar (first screen)

- A month calendar that works like the iPhone calendar: swipe between months (the year follows), Today, an accent circle
  on today's date, one big **＋** for creating.
- **Tapping a day shows that day's list under the month**, on the same screen.
- **Entries in the month grid:** small rounded colored bars showing the **customer's first name**.
  Colors: Task blue · Estimate purple · Invoice green · unpaid invoice red.
- **An invoice shows on its own date:** today by default, changeable by the user.
- **Paid invoices stay** on the calendar, lighter with a ✓.
- **Overdue** (Requested and past its due date): a red mark.
- **A row in the day list:**
  `● Ann Lee · Invoice INV-0012` / `Installed 3 doors · $700 · Requested`.
  Tasks also show the address. Tap to open the full card; swipe left for quick actions (Mark Paid, Send; a not-sent invoice or estimate: Send or **Delete**, with a question first; owner 2026-11-20).

## 5c. Day · Week · Month under the calendar (2026-11-20, on trial)

- Owner: "how will the user keep track of notes / tasks / invoices / estimates?" → a **Day · Week · Month** switch at
  the top of the list under the calendar (the common calendar-app switch). The month grid stays the same.
- **Day** = as before (the tapped day). **Week** = Sunday to Saturday around the tapped day. **Month** = every day of
  the month on screen. Week and Month show only the days that have something, grouped by day.
- Week and Month get a short line on top: "Invoices: 3 · $1,900 · Not sent: 1 · Waiting for money: 1 · Estimates: 2 ·
  Tasks: 4" (zeros left out; notes not counted). The filter chips (Tasks, Estimates, Invoices, Unpaid…) work in all three.
- The filter chips moved from above the calendar to the top of the list, right above Day · Week · Month (owner).
- **Money for a task without an invoice** (owner, 2026-12-03; built on the web): short steps, one tap per answer, no
  extra screens. "Finished, no invoice" → (checklist if 2+ lines) → "Did the client pay?" Yes · They'll pay later ·
  No payment → if the client has invoices of the last 60 days not linked to any job: "Is this payment already in
  one of these?" (short work, amount, date, status; ▾ shows the work) — tap one = link it to the task, no second
  income; "No, it's new" → "How much?" (the done work's sum filled in) · how they paid · Done (paid today, "another
  day?" link). Behind it a quiet invoice linked to the task: paid (in Money at once) or waiting (in Unpaid). With a
  prepaid invoice: "Is it all paid?" Yes, all paid · They owe more → "Did they pay it now?" → same steps.
- **Your business page + signature** (owner, 2026-12-02; built on the web): Settings → 👤 Your business opens a page
  with the business name, phone, email, address, how clients pay you, and ✍️ My signature (draw with a finger or
  the mouse, Clear, Save; Draw it again; Remove). The signature is printed at the bottom of every invoice and
  estimate PDF above "SIGNATURE · business name" (in the document's language). Needs the `signature` column
  (schema.sql). The client signing an estimate on their side (a page by link) is PLANNED — discuss first.
- **The client signs the estimate on the owner's phone** (owner, 2026-12-02: "as simple as ours — do it now"; built on
  the web): an estimate's page → ✍️ Client signs → the client's name (filled with the client's) + the signature, "By
  signing, the client agrees to this estimate: $X". The estimate shows "✍️ Signed by Ann · date" (tap → remove) and
  becomes Sent; its PDF gets "APPROVED BY THE CLIENT · name · date" with the signature. **A signature covers the
  work, prices, tax, terms and client: changing any of them removes it** (the app asks first: "The client signed
  this estimate…"); the date or the address don't. Needs 3 columns on items (schema.sql).
- **When it was paid must be chosen** (owner, 2026-12-02; built on the web): Mark Paid asks "When did they pay?" —
  Today · Yesterday · Another day (calendar), nothing chosen by default — because payments are often marked later
  (e.g. at the end of the week from the texts) and invoices paid yesterday were saved as paid today. A paid invoice's
  "✓ Paid … · Change" opens the same window to fix the method or the date. The invoice's Date step has the same
  buttons and the day written out in full (the small date field went unnoticed).
- **Unpaid narrows Invoices** (owner, 2026-12-02; built on the web): "Invoices + Unpaid" = only the unpaid invoices
  (it showed paid ones too, because chips added up); "Tasks + Unpaid" = tasks and the unpaid invoices; other chips
  still add up.
- New first chip **⚠️ Needs action**: a task for today or earlier that isn't done; an invoice not sent or not paid; an
  estimate not sent. (Future tasks, notes, done tasks, paid invoices and sent estimates are not shown.)
  It is its own switch and **combines** with the other chips (owner): Needs action + Invoices = invoices still to
  send or to get paid; Needs action + Tasks = tasks still to do.
- **Each row that needs action says why** (owner), one line in normal text with a ⚠️ (orange was too much color): ⚠️ Not sent yet / Waiting for money /
  Payment is late / To do today / Not marked done, plus "swipe left ←" when the row has swipe actions. Also on the
  client's page.
- **Important first** in each day's list (owner): overdue invoice → waiting for money → not sent (invoice / estimate)
  → task to do (today or late) → future tasks and notes → finished (done, paid, sent). Same rank → by time.
- **Filters, changed** (owner, 2026-11-20): several kind chips can be on at once (= any of them; none = everything),
  all chips fit on screen (they wrap onto 2 lines, no sideways scrolling); an **All** chip comes first (on when no
  filter is on, tap = clear), the same as on the Clients tab. New chip
  **General expenses** / **Client expenses** (split 2026-11-20): expenses now show on the calendar on their day (slate color, 🧾, −$ amount, tap → the expense), and
  Week / Month summaries add "Expenses: $…".
- **The month grid scrolls away with the list** (owner): scrolling the list up moves the calendar up too, so the list
  gets the whole screen. The month name and Today stay fixed on top.
- **On trial:** the owner may not like it. To go back: `CALENDAR_RANGE = false` in `mobile/src/lib/features.ts`.

## 5d. Waiting (2026-11-20)

- **Every wait shows the same loader** (owner): the centered card with the orange spinner first made for "Preparing
  the PDF…" ("Loading…" when loading a page: Calendar month, Clients, Money). It shows only if the wait is longer
  than 0.25 s (owner), so quick loads don't flash. Code: `whileBusy()` in `src/components/toast.tsx`.
- **Changed 2026-11-22 (owner: "when I swipe the calendar it looks like a blink"):** a page shows the loader card
  only the first time it opens (nothing on the screen yet). After that (swiping the calendar, coming back to a tab,
  choosing another period on Money) it keeps showing what it has and updates quietly, like most apps. Actions you
  start yourself (PDF, AI, sending) still show the card.

## 5b. The ＋ button

A small menu, with the accent on invoices:

```
[ 💵  New invoice        ]   ← big, highlighted, first
  📋 Estimate   ☑️ Task   🧾 Expense   ← smaller
```

## 6. Creating an invoice: a questionnaire, one question per screen

AI is an optional shortcut inside the same flow: whatever the user says fills in the next answers, and the
filled-in steps are skipped. Free users get the same screens with plain fields.

1. **Customer:** **one search box**. Recent clients show before typing. As the user types, results come in this order:
   **Your clients** → **＋ New client "typed name"** (prefilled) → **From your phone contacts** (changed 2026-11-19:
   "New client" must be easy to see). **＋ New client** on the Clients tab starts with this same search.
   Choosing a phone contact saves it as a client; if it is already a client (same phone or email), that client is used,
   no duplicate. The contacts permission is asked the first time ("to find your customers faster"); if refused, only
   clients and "New client" show. "Skip" only for tasks.
2. **Check the customer's info:** pre-filled, edit if needed.
3. **Work and prices in one sentence:** "installed 2 single swing doors, 200 each, 1 double swing 300".
   The AI turns it into clean lines (2 × $200 = $400; 1 × $300). Free users: "Work" + "Price" fields, ＋ for another line.
4. **Date:** today by default, changeable.
5. **Review:** every field editable → **Create invoice**.

(Changed 2026-11-19, §6f: there is no separate Expenses screen any more. Materials are lines on the invoice, and
Create asks whether to save what the user paid as expenses.)

**After Create:** the PDF opens with a big **Send** button (share sheet: Mail, Messages, WhatsApp…), **✏️ Edit** and **Later**.
- Editable until **Paid**. Editing after sending asks "Send the updated invoice to the customer?"
- A paid invoice is locked until the payment is undone.

## 6b. Creating a task (scheduled job)

One question per screen, like invoices:
1. Customer (or skip)
2. What to do (🎤 or type)
3. Date and **time**
4. Reminder: **1 hour before** by default (none / 30 min / 1 hour / 1 day). A phone notification.

No prices and no duration. Prices are added later, when the job becomes an invoice.

## 6c. Adding an expense outside an invoice (Pro)

1. The **＋** button offers **Expense** alongside Invoice / Estimate / Task.
2. Take a photo of the store receipt. The AI reads the store, amount, date and category.
3. Check it. Link it to a **client** (with its date that's enough to find it later), or leave the default
   **General business**. Not linked to a specific job: jobs are harder to pick from a list.
4. Save.

Built 2026-11-20 (step 8 part 2): the photo is **kept** with the expense (owner: proof for taxes), in a private
Supabase Storage bucket `receipts` (one folder per user). The AI reads: **store, date, total paid (tax included),
category, what was bought** (in the user's language). Categories: Materials · Tools · Gas and vehicle · Phone and
internet · Advertising · Insurance · Office and supplies · Meals · Other. No receipt? Type it by hand (only the amount
is required). Tap an expense on the Money tab → open it (see the photo big with **pinch to zoom**, **Save / Share** it to Photos or Files, change it, Delete at the bottom). PDF receipts too (📄 Choose a file).

## 7. Invoice details

- **Sales tax:** **off by default**. In Settings: one **tax %** and **"Tax applies to: Materials only / Everything"**,
  with the note "Check your state's rules or ask your accountant." (Background: in many states, Florida included,
  a contractor who installs materials pays the tax at the store and does not charge it again.)
  - Review screen: one line "Sales tax 7% (materials) $4.52" with a switch to turn it off for one invoice (tax-exempt customer).
  - PDF: Subtotal · Sales tax · Total.
  - Money screen: "Sales tax collected (owed to state)" is shown separately and **not counted as income or profit**.
  - CSV: its own tax column.
- **Invoice terms:** an optional text in Settings → Invoices, printed at the bottom of every invoice
  (e.g. "1-year warranty on labor", "Late fee 1.5% per month").
- **Due date:** a default in Settings (**Now** / 7 / 15 / 30 days), changeable on each invoice. Shown as "Due: Now".
  ("Receipt" in the app always means a **store receipt**.)
- **Late invoices:** a red mark on the calendar, plus one phone notification ("Ann Lee's invoice $450 is 3 days late")
  with a button that opens a ready, polite reminder message to the client.
- **Numbers:** INV-0001, INV-0002… by default. Editable on any invoice; the next number continues from the user's own
  format ("2026-045" → "2026-046", "A-17" → "A-18"). A used number gives a warning and the next free one.
  Estimates: EST-0001… the same way.

## 8. First launch (business info for the PDFs)

One question per screen. Each screen has a short "why" line and a live invoice preview at the bottom.
Only the business name is required; everything else can be added later in Settings.

| Screen | Why (shown to the user) |
|---|---|
| Business name | "Shown at the top of every invoice." |
| Logo | "Makes your invoices look professional. You can add it later." |
| Phone and email | "So customers can contact you about an invoice." |
| Address | "Required on invoices in many states, and it builds trust." |
| How customers pay you | "Printed on invoices so customers know how to pay you, like Zelle or Venmo." |
| Languages | "App language: your screens. Document language: what your customers read." |

**Sign in:** Sign in with Apple (Face ID), plus email and password as a backup.

## 9. Languages: the main selling point

| Whose | Example | Used for |
|---|---|---|
| **The user's** | Russian | Screens, dictation, the review step. Everything the user reads in the app. |
| **Official** (Settings → Document language) | English | The main invoice, always sent; for taxes and records. |
| **The client's** (on the client's info) | Spanish | An extra copy, only when it differs from the official one. |

- Two separate files are sent together: `INV-0012-EN.pdf` + `INV-0012-ES.pdf`.
- **"Check in my language":** a preview of the invoice in the user's language, never sent.
- **Hidden until needed:** the client's language is a single line on the client's info ("Preferred language"), empty by default.
  The Send screen says plainly: "Sends 2 files: English + Spanish".
- **Fixing translations:** (A) the main way is editing the user's own text, after which the translation is redone automatically;
  (B) a small ✏️ on each translated line, kept as written once fixed by hand.
  If the original of a hand-fixed line changes later, the app asks before replacing the user's translation.
- **Made carefully:** a trade glossary for the AI, quality tests in all 5 languages before release, and the App Store
  pitch leads with it ("Speak your language, bill in your customer's").
- Languages: English, Spanish, Portuguese, Russian, Ukrainian.
- **Usability:** 2–3 real contractors try it through Expo Go as soon as the first screens work.

## 9b. The client's page

1. Name, phone, email, address, notes, and **Preferred language ▾** (empty = the official document language).
2. Buttons: **Call · Text · Navigate · Share** (Pro). One Navigate button only (owner, 2026-11-22: no Navigate next to
   each address); several addresses → "Which address?" in the app's choice window (§2b). **📤 Share** sends the
   client's info as text: name, phone, email, every address with its name. Notes and money are not shared.
3. Two numbers: **Paid total** · **Owes now**.
4. Their jobs (invoices, estimates, tasks), newest first, in the same rows as the day list.
5. No separate "new invoice" button: the normal **＋** on this page **pre-fills this client**
   (the questionnaire starts at "check the customer's info").

## 10. Money screen (Pro)

1. Period: This month ▾ (quarter, year, custom)
2. Three big numbers: **Received** (paid) · **Waiting** (requested) · **Expenses**
3. **Profit** = received − expenses, and **Set aside for taxes** (% from Settings)
4. The list of payments and expenses, newest first
5. **Export CSV** for the accountant → built 2026-11-20 as **📄 Report** (owner): a button next to the "Money"
   title opens a window: the report follows the screen's filter (All / Received / Waiting / General / Client
   expenses) and period to start with; **both can be changed in the window** (owner), the period (This month, Last month, This quarter, This year, or Choose dates);
   file: **PDF** (to read or print), **Excel**, or **CSV**. It opens in the share window (Save to Files, Mail…).
   Contents: the summary numbers (with sales tax apart and expenses split), then the rows (date, type, client /
   store, number, category / method, what, sales tax, amount). **Language** (owner, 2026-11-21): chosen in the
   window (starts with the invoice language from Settings); the fixed words come from a ready table in the 5 app
   languages (`server/report_i18n.py`), the user's own words (what was bought, payment method) are translated by
   the AI; store and client names stay as written; without the AI the report is still made (own words as written).
   **Any language** (owner, 2026-11-21): the window shows "your languages" as chips (invoice language, your own,
   recently used) and "🔍 Other language…" = a list A-Z with search (English name, own name or code; ~50 languages,
   `server/languages.py`). For a language without a ready table, the AI translates the fixed words once and the
   server saves them (`server/.cache/report_words/`). PDF only where the font has the letters (Latin, Cyrillic,
   Greek); Chinese, Arabic, Hindi… → Excel / CSV (the PDF button says so). Choosing the language when SENDING any
   document stays an idea to discuss (phone-notes.md).
   **Grouped by default** (owner, 2026-11-20): by type (Received → Waiting for money → Expenses), then by a second
   level (expenses by category in the usual order, payments by payment method, waiting by Late / Not late yet),
   oldest first inside a group, each group with a subtotal and each type with a total.

Built 2026-11-20 (step 8 part 1):
- Periods: This month · Last month · This quarter · This year (custom later if needed). Their chips sit **under the
  Profit block**, above the list filters (owner, 2026-11-20); the chosen period is named small at the top.
- **Received** = invoices marked Paid with the paid date in the period. **Waiting** = every invoice sent and not paid
  yet, any date (with "N late"). **Expenses** = expenses dated in the period.
- **Profit** = received − sales tax collected − expenses. **Set aside for taxes** = profit × % (Settings, default 25%),
  only when there is a profit. Sales tax collected is shown on its own: owed to the state, not income.
- The list: payments (+, green) and expenses (−), newest first. Tap a payment (or an expense saved from an invoice)
  → that invoice.
- **Filters** (owner; moved 2026-11-20 from the three numbers to chips **under the Profit block**, same look as the
  Calendar and Clients): All · Received (only payments) · Waiting (who still owes: every unpaid invoice, late ones
  first, tap → the invoice) · General expenses · Client expenses (split 2026-11-20, owner). The three numbers are
  just numbers now; under Expenses: "General $… · Clients $…". **Several filters at once** (owner, 2026-11-20): their rows together, newest
  first; "All" = none on. The report follows the same choice ("Received + Waiting for money").

## 11. Settings

1. **Business:** name, logo, phone, email, address, how customers pay you
2. **Invoices:** document language, sales tax (% + Materials only / Everything), default due date,
   next invoice number, invoice terms
3. **App:** app language, notifications (task reminders, late invoices)
4. **Account:** subscription, export all data, sign out, **delete account**
5. **About:** Terms of Use, Privacy Policy (required by Apple), app version, **Send feedback**, contact support

## 11b. Navigation

A bottom bar with 4 tabs: **Calendar · Clients · Money · Settings**. The orange **＋** floats above it on every main screen.

## 12. Name

**Polyglot Invoice**. A quick web search found no app with this name. Before publishing, check the App Store,
the website address (polyglotinvoice.com) and a USPTO trademark search.

## 6d. Details agreed while testing step 3 (2026-11-19)

- **Customer step order:** search box → the contacts row → Recent clients (before typing) / results (while typing).
- **The contacts row is always visible** when it can help: "Search your phone contacts" (not asked yet),
  "Choose more contacts" (only some contacts shared: opens the iPhone's contact chooser again),
  "Allow contacts in Settings" (refused). With full access there is no row: matching contacts appear while typing,
  or "No phone contacts match…".
- **Work lines** have Work · Qty (default 1) · Price, so "2 × $200" can be typed without voice.
- **The client's language is asked as a friendly question, not "Preferred language":**
  "Also send a copy in your client's language?" with the line "The invoice is always in English. If your client reads
  another language better, they also get a copy in that language." Choices: "No, English only" · Español · Português ·
  Русский · Українська ("English" = the document language from Settings). The same wording goes on the client's page (§9b).

## 6e. Details agreed while testing step 4 (2026-11-19)

- **Work step wording:** "Write what you did and the price. Use as many lines as you need: one fixed price for the whole
  job, or a line for each part. Charging by the hour? Put the hours in Qty." The quantity field is "Qty / hours".
- **Expenses step:** under the question, "No expenses? Tap Skip at the bottom."
- **Review shows everything printed on the PDF** before Create: FROM (the user's business: name, address, phone, email,
  how customers pay; tap to fill in / change), BILL TO (the client with address, phone, email), lines, tax, total,
  number, date and due, terms.
- **PDF:** the client's name, address, phone and email are together under BILL TO. JOB SITE shows only when the job
  address differs from the client's address.
- **Calendar:** shows only the weeks the month needs (4–6), no extra row of next month.
- ~~Send stays automatic~~ → replaced 2026-11-20 by §6x: only a real send counts.
- **Day list rows:** a long, multi-line description is shortened to one line; the amount and the status always show.

## 6f. Details agreed while testing step 5 (2026-11-19)

- **Every button has a frame** (border), so it clearly looks like a button. "＋ Another line" is an outlined button.
- **Text fields have a visible frame** (the work description too), so they clearly look like fields.
- **Estimate wording:** "What work will you do?" and "Write the work and materials you offer, with prices…".
- **Work / Materials on every line** (estimates and invoices; the tax on materials works). **The Expenses screen is
  gone.** When an invoice with Materials lines is created, a window asks **"Add these materials to your expenses?"**:
  each material shows **"I paid $"** (filled in with the line amount, changeable, because the customer may pay more),
  then **Add to my expenses** or **Later**. It explains: expenses show how much you really earn; **each cost is
  counted once**: here, or later from the receipt with ＋ → Expense, not both. Saved expenses are linked to the invoice.
  (Step 8 should warn when a receipt looks like one already saved for that invoice.)
  **Built 2026-11-21 (step 8 part 3):** the window has **📷 Photo of the receipt**: the AI reads it, and the
  receipt's total becomes ONE expense for this invoice (store, receipt date, the photo kept; the total can be
  changed; "Remove the photo" goes back to the amounts per line). **Counted once:** before saving a receipt expense
  (here or with ＋ → Expense), an expense with the same amount within 3 days → "This looks already saved … Save
  anyway / Don't save it again".
- **Prices travel along the job:** a task scheduled from an estimate keeps the estimate's lines and total (shown on the
  task card as "Price (from the estimate)"). "Job done → Create invoice" then fills everything in and opens Review
  right away; the user can still change anything.
- **"Choose more contacts"** became **"Pick from all contacts"**: it opens the iPhone's own contact list, and tapping a
  person picks them. If iOS hides that person (only some contacts shared), a message explains it and opens Settings →
  Contacts → Full Access; the user can also just type the name.
- **The first question is "Choose the customer"** (not "Who is it for?", which could mean "for me").
- **No flash of the first question** when a task / invoice is made from another job: nothing shows until it's loaded.

## 6g. Repeating tasks and notes (decided 2026-11-19)

- **Repeat** works for **tasks and notes** (not invoices). In New task / New note, after "When?", a screen
  **"Repeat?"**: Never (default) · Every week · Every 2 weeks · Every month · Every year · Custom (every N days / weeks /
  months), and **Until** a date or **No end date**.
- Each visit shows on its own day in the calendar with its own reminder, and is marked done on its own.
- On a repeating task the big button is **✓ Done**; **Make invoice** stays as a smaller button.
- Editing or deleting one visit asks, like the iPhone Calendar: **Only this one** / **This and all next ones**.
- **A task always has a customer** (owner: it should have contact info: Call / Text / Navigate, the address, invoice
  later, the client's page). The **Skip** on the customer step goes away.
- **Notes** (＋ → Note): text and a day; optional time, reminder and repeat; no customer, no prices; their own color in
  the calendar. Anything without a customer is a note ("Pick up tile", "Pay the truck insurance").
- A note has an **optional ✓ Done**: it fades like a paid invoice; never turns red, never nags. On a repeating note ✓
  marks only that day.

## 6h. Clients, improved (decided 2026-11-19)

- **Filter chips on the Clients tab** (owner, 2026-11-20): ⚠️ Needs action · Owes you · Late payment · Not sent ·
  Upcoming job, each with how many clients ("Owes you · 3"). Several at once = clients with any of them; all visible
  (they wrap). An **All · N** chip comes first and is on when no filter is on; tap it to clear the filters (owner).
  With "Owes you" on, the biggest debt comes first. Same rules as the calendar's Needs action (server `job_flags`).
- **Navigate on the client's page** (owner, 2026-11-20): several addresses → "Which address?" (Main / each label);
  one → straight to Maps; none → "No address yet. Add it on the client's page (✏️ Edit)." On a job it goes to the
  job's address.

- **"Client", not "customer"**, everywhere in the app (owner: "customer sounds wrong").
- **The client's page with many jobs:** filter buttons **All · Invoices · Estimates · Tasks · Owes** (with counts),
  jobs **grouped by month** ("November 2026 · 4 · $2,300 invoiced"), **20 at a time** with **Show more**.
- **From every job to the client:** on a task, estimate or invoice the client's name opens their page, and
  **Call · Text · Navigate** are right there (Navigate goes to the job's address).
- **Several addresses per client:** the main one is the **Billing address**; **Other addresses** have a short name
  (Rental, Office…). Making a job for a saved client asks **"Where is the job?"** (chips; **＋ Another address** adds
  one to the client right there). The PDF shows JOB SITE when it isn't the billing address. On the client's page every
  address has its own **Navigate**.
- The list of a client's jobs is called **History**. It has two parts: **Upcoming** (after today, soonest first; a
  repeating series shows once, as its next visit) and the history itself (today and before, newest first, by month).
- **Leaving an invoice or estimate that isn't sent yet asks** "This invoice is not sent yet. Send it to the client
  now?" → **Later** / **Send now** (owner, 2026-11-19).
- **An invoice can still be made from a done task** ("Make invoice"), until one exists.
- **An unsent invoice is never forgotten** (owner, 2026-11-20): finishing a task whose invoice isn't sent yet asks
  "The invoice INV-0003 isn't sent yet. Send it to the client now?" → Later / Send now; on the task page the invoice
  card says "Not sent yet" in orange with a **Send now** button.
- **§6i Two stories, no "mode" to pick** (owner, 2026-11-19): the job's linked stages decide the big button.
  - Pay after the job: Estimate → Schedule the job → task → **Job done → Create invoice** → Send → Paid.
  - Pay before the job: Estimate → Make invoice → Send → **Schedule the job** (on any invoice without a task yet;
    the task keeps the invoice's prices) → task → **✓ Job finished**.
  - **A task always shows its invoice as a card** (number, amount, paid / sent / not sent), tap to open it, whatever
    its status. No separate "Show invoice" button, and no small "Job finished" next to the big one.
  - A deposit (part before, the rest after) is planned with step 8.
- **🔗 Linked** on every job card, hidden until tapped: the same job's other stages (estimate → task → invoice);
  tap one to open it.
- **§6j Teach every status, prevent mistakes** (owner, 2026-11-19): under the status on every job card, one plain line
  says what it means and what happens next ("You get a reminder 1 hour before", "Only you can see it. Tap Send
  invoice…"). The task button says **✓ Job finished** (not just "Done", which looked like "saved"), and marking a task
  or note done always asks first: "Is the job finished? It is planned for Nov 27 at 9:00. After this, its reminder is
  turned off." → **Not yet** / **Yes, it's finished**. New status buttons follow the same rule.
- **One place for Edit and Delete on every page:** **✏️ Edit** at the **top right** (a bit bigger, the same
  everywhere); **Delete** at the **bottom**, away from other buttons, so nothing is deleted by accident.
- **On the Clients tab the ＋ menu offers "New client" first** (big), then Invoice · Estimate · Task · Expense; no
  separate "New client" button.
- History: finished jobs stay in the calendar (faded, ✓) and on the client's page; that is enough (owner, 2026-11-19).

## 6k. Step 7, part 1: describe the work in one go (2026-11-19)

- On the work step, at the top: **"✨ Describe it in one go"** — one field ("door installation 300, 2 double swing
  doors installation and adjustment 700, hinges 3 at 12 each") and **Make lines**. The lines appear below, every one
  editable; rows the user already filled stay. Typing lines by hand still works.
- The AI (OpenAI, model gpt-5.4-mini) keeps the user's language and words, puts counts into Qty (not twice in the
  text), splits a total by the count, marks bought things as Materials, never invents prices.
- **Consent first** (App Store rule §2): the first time, "Use AI to make the lines? Your text is sent to OpenAI…
  OpenAI does not use it to train its AI." → Not now / Yes, use AI. Without consent or without internet, the app's own
  quick reader makes lines from the numbers typed, and says so.

## 6l. Step 7, part 2: the invoice in the document language (2026-11-19)

- The user writes and checks the lines in their own language (e.g. Russian); **the PDF comes out in the invoice
  language** (Settings → Invoice language, e.g. English). The app keeps the user's words; each line is translated
  once and remembered, and only a changed line is translated again. Without the AI the PDF keeps the user's words.
- **The AI knows the trade** (owner): a home-repair contractor, so "пол" = floor (never gender), "затирка" = grout,
  "плинтус" = baseboard… And it tidies the user's words into invoice wording in the same language ("съездил в
  магазин" → "Поездка в магазин за материалами") without changing the meaning.
- **"Check in my language":** above the invoice preview, a switch **English · sent | Русский · check**.
  Lines already written in the checked language stay exactly as the user wrote them (owner, 2026-11-20: the Russian
  check showed English lines). Every translation is checked for the right alphabet (Cyrillic for ru / uk, Latin for
  en / es / pt); a wrong one is redone once, then refused (the PDF then keeps the user's words).
- **Screen language (built 2026-11-22, owner: "do it how others usually do"):** the translations live inside the
  app, one file per language (`mobile/src/i18n/es.ts, pt.ts, ru.ts, uk.ts`), so screens open at once and work
  offline; the chosen language is saved in the database (Settings → **Your language** = `app_language`) so it follows
  the user to a new iPhone, and on the iPhone too so the app opens in it at once. A new account starts in the
  iPhone's language when it is one of the 5, else English. Choosing a language in Settings switches every screen at
  once (you stay on Settings). Dates and month names follow the language; money stays $1,234.56 and times stay
  12-hour (US). Messages to clients (the payment reminder text) stay in English for now. 5 languages, made and
  checked by hand; more can be added later. A missing translation shows the English text; `i18n.test.ts` fails if
  any screen text lacks a translation or loses a {slot}.
- **Settings (for now):** **Your language** (the screens, and you write and check in it) and **Invoice
  language**.
- Still to do in step 7: translating the terms (the client's extra copy is hidden until the end, §6n).

## 6m. The AI knows the user's work (2026-11-19)

- **Settings → "What kind of work do you do?"**: pick one or more (Handyman / repair, Construction / remodeling,
  Cleaning, Landscaping / lawn care, Painting, Plumbing, Electrical, HVAC, Flooring / tile, Moving, Auto repair,
  Hair / beauty, Pet care, Tutoring / lessons, IT / computer help, Photography) and **Other** (free text). For anyone:
  a hairdresser, a tutor… (owner). Also asked in the first-launch setup (step 9).
- For now it sits on the main Settings page for testing; in step 9 Settings becomes groups (Business › Invoices ›
  App › Account › About, §11): "What kind of work do you do?" goes under **Business**, the invoice language under
  **Invoices**, your language under **App** (owner, 2026-11-19).
- The AI reads every word in that work's sense ("укладка": a blowout for a hair salon, sod for lawn care). Before a
  choice: a neutral small service business, no construction guesses. The repair glossary ("пол" = floor) stays as help.

## 6n. When the AI isn't sure, it asks (2026-11-19)

- Owner: "пердел 100" stayed in Russian and became "curtain" in English. Now, when the AI isn't sure what a part means
  (a typo, an unknown or odd word, two meanings), it keeps the user's words and asks **under that line, in the user's
  language**: "❓ Что вы имели в виду под «пердел»?" → **Use «Переделка»** (its best guess) · **Keep as I wrote** ·
  or correct the text. It never guesses silently; translations never swap in an unrelated word.
- **Lines typed by hand are checked too, when the user taps Next** on the work step: unclear, rude, or not paid work
  ("спал") → the same question under the line; Next waits until it is answered (Use / Keep as I wrote / correct).
  Without the AI or consent, Next simply goes on.
- **Translations are faithful above all** (owner's invoice: "Срал" came out as "Installed door"): each translation
  echoes its own line and is refused if the lines got mixed up; odd lines are translated literally, never "cleaned up"
  into invented work. Old translations are made again with these rules.
- **The client's extra copy in their language is hidden for now** (owner: "hide it and all about it, remind me at the
  last point"): no language question on the client screens. The data stays; switch: `mobile/src/lib/features.ts`.

## 6o. Empty prices and discounts (2026-11-19)

- **A line without a price:** on Next, under that line: "💲 No price on this line. Keep it at $0 (included in the
  job)?" → **Keep at $0**, or type the price. **Next scrolls to the first line with a question** (price or AI) and
  asks again on every tap until all are answered.
- **Discount:** on Review, **＋ Add a discount** → **%** or **$**, the amount, an optional reason ("Returning client").
  One per invoice / estimate. A % discount follows the lines when they change. Sales tax is counted after the discount
  (for materials-only tax the discount is shared proportionally). On the PDF it's under the subtotal, not a line:
  Subtotal → **Discount 10% · Returning client −$50.00** → Sales tax → Total ("Discount" in all 5 languages).
  Stored as a line with kind "discount" (no database change).

## 6p. One writing standard for lines (2026-11-19)

- Every line, on estimates and invoices alike, **names the service or item**: "Door installation", "Seam caulking",
  "Kitchen floor replacement", "Haircut" (Russian: "Установка двери", "Заделка швов"). No past or future verbs
  ("Caulked the seams"), no "I/we", no period; capital letter only at the start; short, details after a comma.
  The AI uses it for ✨ lines, its suggestions and all translations (older translations are redone). Lines typed by
  hand stay as written in the user's language; their translation follows the standard.
- Estimates have the same ✨ box and the same check on Next (one shared screen).

## 6q. Required fields (2026-11-19)

- When Next / Save / Sign in / Mark Paid is tapped and a required field is empty, **that field gets a red frame**
  (and its label turns red), the screen scrolls to it when needed, and the message says what's missing. The red goes
  away as soon as it is filled in. Required: client name, each line's description, task "what", note text, business
  name, a new address, the payment method, email + password; an invalid discount stays red while it's wrong.
  New screens follow the same rule (`INVALID` / `Field invalid` in components/form.tsx).

## 6r. Step 7, part 3: 🎤 voice for the work (2026-11-20)

- In the ✨ box: **🎤 Say it** (tap to start, tap to stop; stops by itself after 1 minute, §6s). The words (any of the 5 languages) go into the box and **the lines are made right away**, with the same
  questions when something is unclear. The box keeps the words, so the user can fix them and tap Make lines again.
- Consent first (the same one, now "your words, typed or spoken"), then the iPhone asks for the microphone once
  ("To say the work and prices instead of typing them."). Speech → text: OpenAI gpt-4o-transcribe, with the user's
  trade as a hint.
- Next: voice for the whole job from the first screen (client, date, work).
- **🎤 on tasks and notes too (owner, 2026-11-24):** the same 🎤 Say it button under the text of a task ("What
  needs to be done?") and of a note. No lines are made: the words go into the text box as said (not translated);
  saying more adds them after the text, as a new sentence. The user can fix the text by hand.
- **Prices in a task's text (owner, 2026-11-24):** a task's "What needs to be done?" may have prices ("Mount TV 200,
  hide cables 50"). Job done → Create invoice: when the text has a number, the AI makes the lines with prices right away
  (like Make lines; the same questions when unsure; the user checks them). No number: one line with the task's text,
  no price, as before. A task still has no price fields (§6b).

## 6s. Talking to the AI like to a person, and limits (2026-11-20)

- People talk ("you know, I fixed a door, then went for screws for 20, finished the table, make a professional
  description, the whole job is 500"). The AI ignores filler, treats requests as instructions, writes everything in
  the language spoken, and:
  - a price for the **whole job** → **one scope line naming every task** with that price ("Door repair, table
    completion and supply run" $500); it never invents a split and never adds $0 lines;
  - a purchase with its own price → its own material line; when it can't tell whether it's inside the whole-job
    price it asks under the line: "Is the $20 for screws already included in the $500?" → **Extra, keep it** /
    **Included, remove this line**.
- **Voice: up to 3 minutes** (owner; first 1 minute, changed to 3 on 2026-11-20). The button turns orange at 2:30
  ("30 s left") and stops by itself at 3:00, still using everything said. **Typing: up to 4,000 letters**; a counter shows only near the end. Under the box:
  "Type it, or say it (up to 3 minutes). Talk naturally, like to a person."

## 6t. The task's time can't be missed (2026-11-20)

- On "When?" the time is its own block under the calendar: **"🕘 What time? 9:00 AM"** with the iPhone time wheel
  always open (not a small button), and **picking a day scrolls the screen to the time** (owner missed it a few times).

## 6u. The keyboard never covers the field being typed in (2026-11-20)

- Every form screen keeps the tapped field above the keyboard (iOS `automaticallyAdjustKeyboardInsets`), and on the
  work step tapping a line's description, Qty or Price scrolls that whole line to the top (owner: the keyboard
  covered the line being changed).

## 6v. 🎤 Say the whole job (2026-11-20) — REMOVED from the app the same day

- **Removed (owner, 2026-11-20):** the first screen (choose or create the client) has no voice button any more. The
  client is chosen by hand; voice stays on the work step (🎤 next to the ✨ box). The server's `/api/ai/job` and its
  tests are kept for a possible later voice/chat flow (see `phone-notes.md`). What it did:

- On the first screen of a new invoice / estimate: **🎤 Say the whole job** ("Invoice for Ann Lee, yesterday, door
  installation 300, hinges three at 12", up to 3 minutes). The AI returns the client's name (basic form, plus the same
  name in the other alphabet so "Анна Ли" finds "Ann Lee"), the date ("yesterday", "last Friday" → the real date) and
  the lines (all the line rules: scope line, included / extra, questions, one language).
- One client matches → it's chosen, and the app jumps to **Review** (or to the lines when one has a question or no
  price). No match or several → the client search opens with the name already typed: "Choose the client: I heard
  «Ann Lee». The work and the date are ready." No AI → the words wait in the ✨ box.
- Language safety: if the lines come back in another alphabet than the user's words, the AI is asked again.

## 6w. ✏️ Fixing a translation by hand (2026-11-20)

- On an invoice / estimate (not paid, when the user's language differs from the invoice language): small button
  **✏️ English wording** → a list: each line in the user's words, and its English, which can be changed. A changed
  line is marked **✏️ yours** and is kept as written: the AI never replaces it. **Use the AI's** gives it back.
- The main way still works: change your own text, and only that line is translated again.
- When a line with a hand-fixed wording is changed in the user's language, Save asks: "You fixed the English wording of
  this line by hand. The line changed. Translate it again, or keep your wording?" → Translate again / Keep my wording.

## 6x. "Sent" only when really sent; sharing a task (2026-11-20)

- Owner: closing the share sheet marked the invoice as sent, which is wrong. Now the iPhone's share result decides:
  sent through Messages, Mail, WhatsApp, Telegram… → the invoice becomes Requested / the estimate Sent, and a note
  says **"Marked as sent via Messages."** with **Undo** (a few seconds). Closed, saved to Files, printed or copied →
  it stays **Not sent yet** ("Not sent: the invoice stays “Not sent yet”."). Sending again says "Sent again via …".
- **📤 Share a task** (for a helper): a ready message — the work, when, the client with phone, the address and a map
  link, **no prices** — that the user edits before sending; the task itself doesn't change.

## 10b. Sales tax and the catalog of products and services (2026-11-22; line kinds, tax and cards BUILT, to test)

Decided so far:
- **Sales tax is set on the invoice itself** (owner): a Sales tax switch on the review screen, the % typed there
  (remembered for next time), and a **"Tax" check mark on each line** (materials checked to start). The planned
  Settings choice "Tax applies to: Materials only / Everything" is dropped.
- **Sales tax is the state's money**, not income and not an expense; materials sold are **a different kind of income**
  than work (owner).
- **Catalog "Products and services"** (owner): cards for **materials and for work** (owner: yes to both). A card: name,
  work / material, price for the client, taxed or not, (maybe) purchase price. On an invoice: typing a line suggests
  cards (pick one → price and tax mark filled in); a new line can be saved as a card. Cards can also be added on their
  own list. No stock counting (suggested; to confirm).

- **Update 2026-11-22 (owner): a third kind of line, "Product"**, so people see where the tax % belongs:
  - Line kinds on an invoice and an estimate: **Work · Supplies · Product** (+ the discount line). "Materials" is
    renamed **"Supplies"** (consumables: screws, paint, a $46 Home Depot run).
  - The **tax % appears only on Product lines**. It starts with the default % from Settings, and the user can change it.
  - The AI guesses the kind from the words: "$46 Home Depot" → Supplies; "a door, $150" (the door itself, not
    installing it) → Product; "install the door" → Work. The user can change any line's kind.
  - This replaces the "Tax" check mark on each line (above).
  - **One tax % for the whole invoice** (owner: yes): shown once, in the totals; Product lines get a "taxed" mark.
  - **The names must explain themselves** (owner): "Supplies" doesn't fit a door or a toilet the client asked to buy
    at the store; that is not resold, so not a Product either. Decided (owner, "let's go this way for now"): **Work** (my labor) ·
    **Bought for the client** (I paid at the store for this job, the client pays me back; the store already charged
    the tax; screws, paint, a door, a toilet) · **Product** (my own item at my price; sales tax is added). Each kind
    gets a short grey hint under it in the app.
  - **Product cards without annoying windows** (owner: a window every time the AI guesses wrong would drive people
    mad). Decided (owner: "I like this idea, build it now"): no question window. When the invoice is **created**, each Product line that is not
    in the list yet quietly becomes a card, with one short note at the bottom: "Saved to your products: Door · Undo".
    Until Create nothing is saved, so a wrong AI guess fixed on the review screen leaves no card. A line typed with a
    name already in the list fills in its price.
  - **Work cards too, the same way** (owner): work that **repeats** becomes a card: a Work line whose name was already
    on an invoice or estimate of **another** job (the estimate → task → invoice of one job is not a repeat).
    "Bought for the client" lines never make cards.
  - **Built (2026-11-22):** the list is **Settings → My products and services** (add, change name / price / kind,
    delete). Typing 2+ letters of a line shows matching cards; tap one → name, price and kind filled in. Settings →
    **Sales tax** % = the default; the review screen shows "Sales tax on products" with the % (only when there is a
    Product line). The **Sales tax %** lives at the top of My products and services (moved from Settings, owner);
    the ＋ menu has a wide **📦 Product or service** line that opens that page (owner, 2026-11-22).
    A card has **name, description (optional), price** (owner); picked on an invoice, the line gets both:
    "Name, description" (one line text, so the PDF and the translations work as before).
    **Each Product line shows the tax % right under its price** (editable; one % for the whole
    invoice, so it is the same on every Product line). **Changing it asks** (the app's own window): "Use 8% for new
    invoices too?" → Yes, make it the default (every invoice from now on; invoices already made stay as they are) /
    Only this invoice (owner, 2026-11-22: "don't overload the screen": one short row on the line). The owner may rename titles later
    ("we'll work on the titles separately").
- **Products are income, not an expense** (owner, 2026-11-22; replaces the "Cost of materials" idea for products):
  - The Money page shows products under INCOME with their own profit: "Products: sold $1,200 · profit $500
    (bought for $700)". Business expenses list only real expenses (gas, phone, ads, tools…).
  - **Buying products to sell is not an expense**: when adding a receipt, two chips at the top: **🧾 Expense** ·
    **📦 Products to sell** (owner: "a couple of tabs"). "Products to sell" never shows in Expenses and does not lower
    profit at once; the cost counts when the product is sold.
  - **The card**: name, description (model, size, color), sale price, **purchase price** (products only), unit
    (piece / hour / sq ft, suggested). The purchase price is **only for counting the profit** (owner): product
    profit = sale price − purchase price from the card; it is copied into the invoice line when sold, so later card
    changes never rewrite old reports. Expenses come only from the expenses; products are never an expense.
  - **A separate PRODUCTS block** in the Money page and the reports (owner: "if we don't mix them, it's easier"):
    sold · purchase cost · profit from products. Work and business expenses stay apart.
  - **Picking the right card must be clear** (owner): suggestions show the name, the description and the price.
  - A receipt marked "Products to sell" is kept for the records only, never counted (no double count).
  - **Built (2026-11-22):** purchase price on product cards (+ "Profit for 1"), copied into the invoice line; the
    📦 PRODUCTS block on Money and in the report files; profit = received − sales tax − expenses − purchase cost of
    products sold; suggestions show name, description, price. Not built yet: the "Products to sell" receipt chip,
    the unit (piece / hour / sq ft).

- **Money page layout** (owner: yes): SALES without sales tax: Work + Materials sold = Total sales → − Cost of materials
  (materials bought for clients' jobs) = Gross profit → − Business expenses (gas, phone, ads, tools…) = Profit → Set
  aside for taxes. A separate **SALES TAX block** (the state's money): Collected · Paid to the state · Still owe, with an
  **"I paid sales tax"** button; paying the state never changes profit.

- **New expense types** (owner: yes): **Helpers (contract labor)** (for the 1099 forms) and **Licenses and fees**.

Still to decide: where the catalog list
lives; the purchase price on a card. Ideas for later: miles driven, meals 50%.

## 10c. Online payments with Stripe (PLANNED, owner 2026-11-22; build plan step 10b)

People asked the owner for it ("it would be the ideal app"): ask for payment from the app and see it paid
automatically. Planned with Stripe (Connect). Suggested setup (to confirm when we build it): the contractor's own
Stripe account, Stripe handles its pricing and losses (no monthly cost for us; the money goes straight to the
contractor); the client pays on Stripe's own page, so card numbers never touch our app or server; the server checks
the signature of every Stripe message (no fake "paid"). Costs for the contractor (Stripe's prices as known in 2026-11;
check before building): card ~2.9% + 30¢, bank / ACH 0.8% (max $5), a dispute $15. To decide later: our own small
fee per payment; who pays the card fee (the contractor or the client); the owner's business details for the
platform account.

## 14. A separate web version (owner, 2026-11-29)

- Two versions: `mobile/` made for the iPhone (unchanged), `web/` made for the browser, a separate copy, so the owner
  can use the app from a link anywhere, without the PC and the same Wi-Fi. Free hosting only. Built in parts:
  `docs/web-plan.md`. Both use the same server and database; new mobile features are copied to web by hand.
- On the web, questions with buttons use the app's own window, and days / times use the browser's own fields.

## 15. Sign in and sign up before going online (owner, 2026-11-30)

- All four chosen: **Forgot password** (a letter with a link to a page that sets a new password), **email check**
  on sign-up (a "confirm your email" letter; the login works after the link), **Continue with Google**, and
  **by invitation** for now (only invited emails can sign up, sign in or use the app, Google logins too).
- Server switches (server/.env or the host's settings): `INVITED_EMAILS` (comma-separated; empty = open),
  `EMAIL_CHECK=on` (only after the email sender is set up in Supabase), `WEB_URL` (where the letters' links go).
- Built on the web first (sign-in screen, /new-password, /auth-callback). The iPhone app: Google needs Sign in with
  Apple too (App Store rule, build step 10); Forgot password / email check to be added there later.

## 16. Tasks have lines; cards from every price (owner, 2026-12-01)

- A task's "What needs to be done?" is lines like the invoice (kind, work, qty × price, 🎤 Describe it in words),
  but **the price is optional**: no price check on a task. "Create invoice" from the task starts with its lines
  (straight to Review when every line has a price; otherwise the lines screen to add them).
- **Cards:** every Product line and every Work line **with a price** becomes a card at Create, on invoices,
  estimates and tasks (quietly, with Undo; no duplicates by name). Work without a price: no card. Replaces the
  earlier "work only when it repeats on another job" rule (§10b). Changes §6b ("a task has no prices").
- Built on the web first (web/); the iPhone app's task screen still has one text box (to bring over).

## 17. Reminders on the web version (owner, 2026-12-01)

- The web version gets the task reminders from the server ("web push", `server/push.py`): Settings → 🔔 Reminders
  on this phone → Turn on (+ Send a test notification, Turn off). The same reminder choices as the app (30 min,
  1 hour, 1 day; no time = 9:00). The server checks every 30 s and sends each reminder once; a reminder missed by more
  than 15 minutes (server asleep) is skipped.
- iPhone: only in the app added to the Home Screen (Apple's rule); the card explains it. Phone contacts: not possible
  on the iPhone web (Apple). Share / Call / Text / voice / photos already work on the phone's web.
- Owner: "do it properly, no stopgaps"; a paid always-on server is fine later (the free one sleeps when unused, so
  reminders while nobody uses the app may be skipped until then). Needs VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY on the
  server and the push_subscriptions / reminders_sent tables (schema.sql).

## 18. Clients from a contact file on the web version (owner, 2026-12-01)

- A website on the iPhone can't open the phone's contacts (Apple's rule), but the iPhone saves contacts as a file
  (.vcf, vCard). The web version reads it: **📇 From a contact file**.
  - Clients tab → the button at the top: a file with one contact or a whole list → "Found N contacts" with a tick on
    each; people already in the clients (same phone or email) are greyed "Already a client" and not added again
    (the server also checks); **Add N clients**.
  - Choosing the client (invoice, estimate, task) → the row under the search box: one contact → its card to check;
    a file with several → "Which contact?" first.
- The owner tried exporting a list on the iPhone (a Contacts list → Export): it took 11 minutes to find. Decided to
  build it anyway; the owner writes the how-to for users themselves, maybe with a video.
- Works the same on Android and on a computer (icloud.com / Google Contacts → Export vCard).
- **How do I make a contact file?** (link on the Clients tab and under the client step's row) opens a page with the
  steps and the owner's own screenshots, personal data blurred (`web/public/help/contacts/`, page `help-contacts`,
  open without signing in so the link can be sent). The last step: press and hold the list's name → Export.
  Step 2 has a tip (owner): to move ALL the contacts no list is needed — press and hold "All Contacts" → Export.
- **Select clients** (owner, 2026-12-02; built on the web): press and hold a client → a tick, select mode; tap more
  clients (or Select all); the bottom bar has 📤 Send (the chosen clients as a contact file: the phone's share
  window, e.g. Contacts → Add all, or Downloads on a computer) and 🗑 Delete (asks first; their jobs stay without the
  name). Cancel or the last tick off ends it. For tidying the list after a big import.
- **Deleting clients — TO THINK THROUGH** (owner, 2026-12-02; many scenarios): the delete is meant for empty, unused
  clients (made by mistake or as a test), so asking more when a client has records is fine. Ideas: never forbid,
  but ask more than once; mark which of the chosen clients have tasks / invoices / other documents; offer to export
  their data first; ask whether to delete their documents too or keep them (kept → the client's name stays in the
  documents); maybe an email confirmation for a big delete, so a worker can't wipe the owner's important data
  (ties in with teams, second stage). Until decided, the web deletes after one "Delete N clients?" and the jobs stay.
  Owner's idea (2026-12-02): before deleting clients WITH records, always make an export of their data and send it to
  the user (email or the phone), saying it is there to restore the data after a mistake — so nothing is lost by
  accident and the app is covered. Needs the import back (step 9) to restore from that file.
- **Deleting anything — principles to think through** (owner, 2026-12-03): protect the user from mistakes as close to
  100% as possible, follow the privacy laws, AND never make it hard to delete for real ("apps that won't let you
  delete the data they collect make me angry"). Claude's proposal from what others do: Undo for a few seconds after a
  single delete; a Trash for 30 days (Restore / Delete forever now); sent or paid invoices are Voided, not deleted
  (accounting: numbers without gaps); a bulk delete or deleting the account → the data export by email + a confirm
  link in that email + a grace period to change one's mind; a deletion log for teams; server backups for our own
  failures. Real deletion within the time the law sets, stated in the privacy policy.
  **Always say where it went** (owner): right when something is deleted, the message tells it plainly — e.g.
  "Moved to the Trash. It is deleted for good in 30 days, or now: Settings → Trash → Delete forever" with a button
  to go there. The owner didn't know iPhone photos must be deleted again in "Recently Deleted", and that is annoying.
- iPhone app (later, owner 2026-12-01): both ways — "Add from contacts" (the phone's contacts with ticks, the
  easy way) and "From a contact file" kept as the backup "for a crazy case nobody thinks of".

## 19. Task status button, New task "When?" (owner, 2026-12-02, web first)

- **One status button on a task** instead of "Job done → Create invoice" + "Finished, no invoice" (owner: "otherwise
  you can't see what state the task is in and what to do next"). It shows the current status ("Scheduled ▾ Change")
  and opens the choose-one window (§2b) with what can come next (`web/src/lib/task-status.ts`):
  Scheduled → Done → Create invoice · Done, no invoice (→ Did the client pay?); repeating → ✓ Done · Done → Create
  invoice; already invoiced → ✓ Job finished; Done → Make invoice · Not done. "Not done" left the small buttons.
- A 🏠 button next to it goes back to the calendar.
- Finishing never "freezes": the button shows it is working at once, a second tap is ignored, the client's invoice
  list waits 6 s at most, and the finish steps never open after the page was left.
- **"When?" step:** the day and the time are the same large standard fields (the iPhone's own picker opens on tap),
  one under the other, the weekday written under the day.
- **Default time for a new task:** today → the next half-hour from now (3:20 PM → 3:30 PM; never past 11:55 PM);
  another day → 9:00 AM. Once the person picks a time, changing the day keeps it (`web/src/lib/default-time.ts`).
  Half-hour was Claude's pick (the owner said "go ahead"); ask if he prefers the next full hour.

## 20. 💲 Fill in prices (owner, 2026-12-02, web first; the owner: "one of my favorite functions")

- **Tidier client info before an invoice** (owner, 2026-12-03; built on the web): on Review (invoice / estimate) a card
  "The client's info could be tidier" shows "was → becomes" with a tick per fix; [Fix it] puts the ticked fixes in
  the invoice AND the client's card, [Keep as is] closes it. No AI: the address goes to the US Census Bureau's free
  address checker (no key, no cost) → the official full address with the ZIP, written readably ("100 NE 3rd Ave,
  Fort Lauderdale, FL 33301"); not found → "check the address", never guessed. Name (all lower / all caps → Anna
  Smith), phone ((561) 555-0101), email (trimmed, lower case) by plain rules. Server `tidy.py`, `/api/clients/tidy`.
- **The chat's controls** (owner, 2026-12-03): no separate Send — the round 🎤 becomes ■ while recording and stopping
  SENDS what was said (➤ shows only for typed text; Enter sends too); "Done — next" is hidden while recording. After
  the chat the "Materials and products" step shows the agreed work as ONE block (✎ Change opens all lines) and
  "＋ Add a material or product".
- **The chat talks like a person; "yes" moves on** (owner, 2026-12-03, replaces the item cards and "Done — next" in
  the chat): ONE short general instruction. Each AI answer is plain text: what it understood so far (each work on
  its own line with its usual price range, low first, one visit, no total) and a few questions to draw out more
  (is it right, other work, complications, details to add); once there is a list, "Create the {invoice / estimate /
  task} now?" with quick replies to tap. His "yes" (said, typed or tapped) goes to the next screen by itself; a
  clarification continues the talk. The next screen shows the work as an editable list (text + price box + ✕); the
  AI prices start at the low end, in amber, and are confirmed on Next ("seen"). The app adds up, never the AI.
  Server: `price_talk(mode="chat", doc=...)` (`CHAT_RULES`, returns `proceed`).
- **The chat works like a chat with Claude / ChatGPT** (owner, 2026-12-03, after testing; updates the point above):
  the GOALS are fixed — describe all the work and its usual prices, then create the document — the WAY is free
  (talk, questions, back and forth). Every answer shows the result so far: the WHOLE list (every work named anywhere
  in the talk; nothing is dropped when he talks about one item), with price ranges. The assistant draws out the
  details that matter (what exactly, size, material, complications, other work) with questions about what he SAID,
  not generic ones. Off-topic → a few words at most, then back to the work. His messages are dictated, so they are
  read by sense ("резет ручка" = "врезал ручку"). The document is named in his language (счёт, not "invoice").
  NO ready answers to tap (owner: "they often make no sense"). Tested on the real model: 3 jobs, then talk about the
  door only → the wardrobe and the sofa stay; a weather question → back to the work; "да, сформируй" → on.
- **🎤 The words appear WHILE he speaks** (owner, 2026-12-03: "like the mic in the Claude app"; replaces "the words
  come after Stop" in the chat): the round 🎤 streams the sound to our server, which passes it to OpenAI's live
  transcription (`gpt-live-transcribe`, ≈ $0.017 a minute) and sends the words back at once into the chat's text
  box; ■ sends the final text (≈ 1 s). The language is found by itself, also mixed ("повесил TV на wall mount");
  his app language + English are hints. The phone's own recognizer was NOT used: it needs the language set in
  advance and breaks on mixed speech. The API key stays on the server; the AI gate is checked first. Old browsers /
  no connection → the old recording. Server `live_voice.py`, WebSocket `/api/ai/voice-live`; web
  `components/live-voice.ts`, `lib/pcm.ts`. For now only the chat's 🎤; the other 🎤 buttons still record.
- **🎤 A note said by voice → a tidier version to choose** (owner, 2026-12-03): the note's 🎤 shows the words while
  he speaks (like the chat); after stop the AI offers the same note tidied up — misheard words fixed by sense,
  punctuation, filler words out, several things → a "- " list, every fact kept (trade slang too: "мама" = a female
  fitting), nothing added. A card under the box: "Use this version" / "Keep my words". No AI → his words stay.
  Server `ai.tidy_note` (`NOTE_RULES`), `/api/ai/note`.
- **Speed** (owner, 2026-12-03: "the whole site is slow, it thinks long"). Measured: the site itself loads in < 1 s,
  the database answers in 0.2–0.4 s, the AI answer takes ~2 s (first words after ~0.7 s; the first request after a
  pause ~2.5 s). Done: the chat's answer appears WHILE it is written (`/api/ai/chat`, one JSON line per piece); the
  calendar no longer reads every row on each look (only the series that need more visits), the items and the
  clients' names load at the same time; the sign-in check is remembered 5 min instead of 1. NOT done (the owner's
  choice): Render's free server sleeps after 15 min idle → the first tap after a pause waits 30–60 s; the Starter
  plan (~$7/month) keeps it awake and faster.
- **The chat prices by the owner's 5 rules** (owner, 2026-12-03, replaces "draw out the details with a few questions"):
  1) identify first (construction type, mounting geometry, real amount of work), price after; 2) price the labor,
  geometry and risk (access, blind work, weight / leverage / liability), not the number of parts; 3) "standard +
  exceptions", 1–2 rounds at most: for all works at once, the standard case as a statement with 2–3 harder factors
  in brackets, then one short "what matched, what was different?"; a 2nd question only for an unusual part; 4) no
  extra work, no padding; 5) the final estimate: name, what was done, market low–high, and a RECOMMENDED price. The
  line's price box now starts at the recommended price (still amber until he confirms). `server/ai.py` CHAT_RULES.
- **Two tabs in the chat + a Create button** (owner, 2026-12-03): on top of the chat, chips **Help with the price**
  (the 5 rules above, the default) and **AI** (renamed from "Just my words", owner same day: a FREE talk HE leads, like
  talking to Claude: he asks anything and gets real answers, sets his own conditions (hourly rate, "price high"…), and
  the AI keeps them; the goal is still the document, so after an answer it nudges him back to the description; it
  keeps the list GROUPED: work, then bought for the client, then products; same place / kind together; the same work
  twice = one line "…, 2 шт"; his whole-job price = one line; his own price if he said one, otherwise a usual middle
  price "~$X"; no interview on its own). Then (owner): the line style and a list FORMAT (work in the line style +
  details after a comma + price) but never a limit on help — he may ask to price a work exactly (2–3 questions, a
  range, a recommended price); it REMEMBERS everything agreed and never re-guesses it; HIS price is never replaced. Both
  tabs say "You can change every text and price on the next step." Once there is a list, a big **Create the
  invoice / estimate / task →** button takes the latest list to the next screen at once (owner: waiting after "yes"
  is annoying; "yes" still works). His own price is not marked amber. `server/ai.py` `chat_rules(doc, help)`,
  `/api/ai/chat` `help`, `components/assistant-chat.tsx`.
- **No "Describe it in words" / "Fill in prices" cards on the invoice's lines screen** (owner, 2026-12-03, after
  "Fill in by hand": "they make no sense, the step before already does it by voice"). Removed with their window.
- **🎤 Live words expect ALL 5 app languages** (owner, 2026-12-04): the hint was only the screen language; his site
  is in English, he speaks Russian → "две" came out as "Vue". Now en / ru / uk / es / pt, the screen's first
  (`lib/pcm.ts` `speechHints`).
- **The AI price note is said ONCE** (owner, 2026-12-03: the long phrase under every line "ripples in the eyes"): one
  amber line above the work list ("Amber prices are suggested by the AI…"), under each line only "💲 AI: $150–450".
- **Work is named as on an invoice everywhere, also in the chat** (owner, 2026-12-03): "Установка dishwasher",
  "Установка двери" — a noun phrase, never "Установил …" (the §6p line style now also in the chat's rules).
- **Repeating tasks / notes: "this and all next" is one request, and the earlier visits END** (bug the owner hit,
  2026-12-03): deleting took long (one request per visit, no loader) and the deleted visits came back, because the
  calendar kept making new ones from the earlier visits' "no end" rule. Now: one delete, the earlier visits get an
  end date the day before (also when a new rule starts from the middle), the loader card while deleting.
- **2026-12-03 (late): VERSION 4 built on the web — a LIST that talks** (owner's design). The work from the lines
  goes to the AI; it answers at once with a list: each item with its usual price range and, under it, ONE short
  question with 2-4 quick answers ("" when nothing is left to ask). The worker answers any item — a tap on a quick
  answer, or "🎤 Clarify" under the item (voice or typing → Send); the app sends the WHOLE talk again (the AI has no
  memory between requests) and the list is refined: answered items get exact prices, extra work named in an answer
  becomes its own item (tested: "assemble the mount", "wire inside the wall"), unanswered items keep their question.
  Rules for the AI: his language only; all items in ONE visit (no trip charge per item); low first; never add up a
  total (the app sums). Each item has his price box (low end to start, kept when the list updates); "Go — to the
  lines" puts the items in the lines. Server `ai.price_talk`, `/api/ai/price-talk`; web `components/price-sheet.tsx`,
  `lib/price-talk.ts`. Versions 1-3 stay in the code / git history.
- **2026-12-03 (evening): DIRECTION — prices come from a CONVERSATION, not a form** (owner: "like we talk here: we
  discuss, then I say 'go'"). Tests on the real model showed it answers well when asked like a person (a plain
  question gave sensible ranges, put the trim in the install by itself, asked "touch-up or full paint?", priced a
  barn door as one project) and gets erratic when squeezed into strict yes/no fields. So: "💲 Fill in prices" opens a
  chat with the work from the lines; a SHORT general instruction (friendly helper; first ask what exactly + possible
  complications with a hint of the usual ones for this job; then describe the work with rough ranges; end with
  "is everything right, anything missing?"; never invent work, ask instead); the worker answers by text or voice; a
  "Go — to the lines" button turns the AGREED talk into invoice lines in one separate request; he can still edit them.
  Test script: scratchpad `chat.py`. Not built yet.
- **2026-12-03 (later): VERSION 3 on the site — scope + "didn't forget?"** (owner: change the meaning of the
  feature). For each job: a rough range ("only a hint: your price is your decision") + a box with his price (low end
  to start); **What is included** — the standard's steps, tick them to print under the line as the work done (one
  price, no haggling over each step — the owner's "scope of work, one total" idea); **Didn't forget?** — works NOT
  included, ticked ones become their own lines with a price box, ⚠️ = usually needs a licensed trade.
  The key rule for the AI: **the standard job = everything until the result is finished** (the customer sees a
  complete, working, normally finished result; nothing left for another trade) and it starts from a ready place
  with the materials there; an extra only changes the start or goes beyond the normal finish. With this rule the
  model put the door trim inside the install by itself (web check: US sources differ — casing is often billed
  separately; a per-worker switch "in my price / separately" is an idea for later). Server `ai.price_scope`,
  `/api/ai/scope`; web `components/price-sheet.tsx`, `lib/scope-pick.ts`.
- **2026-12-03: back to the FIRST version on the site** (every group of options at once, the low end in the box) —
  the owner: the question tree "works badly". The tree stays in the code (`ai.price_jobs` / `price_step`,
  `/api/ai/price-step`) for the next attempt; the "your price in green" memory was part of the tree, so the window
  doesn't show it now (the saved prices stay on the server, `/api/my-prices`). Backup of the tree:
  branch `backup/price-tree-2026-12-03`. Next: a different approach (a price database / a good data source,
  templates) — see handoff.md. The rest of this section describes the tree version.

- A **💲 Fill in prices** button under "Describe it in words" on the lines of an invoice, an estimate and a task.
  It sends the WORK lines and the job's address (else the user's address from Settings) to the AI.
- The AI splits the work into jobs: title + the range of the main work (smallest to biggest variant).
- **A tree, one question at a time (owner, 17:08):** each job's questions go from general to specific, each one
  depending on the answers before (door: interior / exterior → swing / slab / double / bifold / sliding / pocket →
  height… → related works for exactly that choice). Roles: "narrow" (no price yet), ONE "base" (the price of the
  main work), "addon" (what an option adds, the standard one 0), "extras" (the last question, any number). At most
  6 questions. Changing an earlier answer drops the questions after it.
- **No waiting (owner, 17:10):** while a question is on screen, the app already asks the NEXT question for each of
  its options (one step ahead), so a tap usually opens the next question at once.
- All common types must be listed (up to 8 per question), never only two broad kinds. ⚠️ marks work that usually
  needs a license. Prices: usual LABOR ranges for the area from the model's own knowledge (no web search yet).
- The window: each job is ONE line: name · "Market $90–500" · the sum of the picks · ▾; closed, it shows the answers
  so far and the picked related works. Each picked priced option has a box with the price: the LOW end of its range
  is written in (owner: "the middle looked a bit high"), the person types his own over it.
- The top says for where and when, and that the prices can be wrong and the decision is his.
- **Apply:** the sent work lines are replaced (in their place) by "<job>, <answers>" with the sum of base + addons,
  and one line per picked related work. Products / materials stay as they were.
- **His own prices remembered (owner, 17:15-17:17):** on Apply each picked priced option's price is saved (job +
  answers before + option; a shorter job + option key as a fallback). Next time, any client, his price is in the box
  instead of the market's low end, in GREEN with "✓ your price from before", and the chip shows "✓ yours $180"; a
  green note at the top explains it. Same work = same price from client to client. Kept on the device for now
  (browser storage, `web/src/lib/my-prices.ts`, newest 500); later on the server so every device has it.
- **Suggested prices on lines said without a price (owner, 17:20):** "Describe it in words" (typed or 🎤) splits
  the work into one line per task; a WORK line without a price gets his own price when it matches a Work card,
  else the low end of the market range, marked in amber "💲 Suggested by the AI: usual price $100–180" (chip "My
  price is right"; typing a price clears it). On Next: "N price(s) were suggested by the AI … Are they right for
  you?" → Check them (scrolls to the first) / Yes, all correct. A whole-job price is never split (§6s rules stay).
  Invoice and estimate only for now (not task lines).
- Later (owner, to decide): a shared base of the trees by region, so the next user gets them at once (size is no
  problem for the database; the hard part is matching different wordings of the same work).
- Built in `server/ai.py` (price_jobs, price_step, clean_step), `/api/ai/prices`, `/api/ai/price-step`,
  `web/src/lib/price-pick.ts`, `web/src/components/price-sheet.tsx`. Not in the iPhone app yet.

## 21. The "Job in the center" rework (owner, 2026-12-08; the plan: REFACTOR_SPEC v2, being written)

- The core is to be rebuilt around one **Job** (visits, payments, documents and expenses inside it). The first spec
  came from another AI; its review: `docs/refactor-spec-review.md`. Nothing is built yet.
- **Repeats are made as the months are opened** (owner): opening the next month adds that month's repeating visits;
  nothing is made months or years ahead (replaces the ~13 months ahead of `server/repeat.py`). Claude's addition (the
  owner can change it): the server also keeps them about one month ahead of today, so reminders are not missed.
- **The iPhone app is not used now** (owner): it may stop working when the server switches to the new model. The web
  version comes first; the iPhone app gets the changes later, in stages, from a plan.
- **Data:** losing the current (test) data is acceptable (owner). Before the database is changed, ALL the data is
  exported into a spreadsheet for the owner; the owner will say which records to carry over.

## 13. Database (decided 2026-11-19)

- The new app **reuses the crm-solo Supabase project and its keys**. Its old tables hold only test data and are
  replaced by the new, simpler schema (old test logins may be deleted too).

## Still to decide (raised by the owner while testing step 5, 2026-11-19; remind the owner)

1. ~~Easier work + price entry~~ → part 1 built, §6k (voice comes next).
   Old note: **Easier work + price entry.** Ideas: one big field where the user writes the work and prices in their own words and
   we split it into lines ("door installation 300", Next line, "2 double swing doors installation and adjustment 700"),
   or a "type a line, tap Next line" flow. Discuss now and again when the AI is connected (step 8, voice): these
   screens will be reworked then anyway.
2. ~~Repeating tasks~~ → decided, §6g.
3. ~~History~~ → decided, §6h (the calendar and the client's page are enough).
4. ~~Notes~~ → decided, §6g.
7. **Voice for the whole app (future, owner 2026-11-20):** navigate and create anything by voice; while the user
   speaks, a guide on the screen shows what to say (the client's full name; phone and address for a new client; the
   work with prices) and that anything missed can be added later. To think through before building.
6. **The client's copy in their language — REMIND THE OWNER AT THE LAST POINT (before release).** Hidden now (§6n).
   To decide: how to send two files (one PDF with both languages · Mail + Messages with two attachments · two shares).
5. **Charging before the visit (prepayment / deposit)** — asked again 2026-11-19; planned with step 8 (Money): today an invoice can already be made from an estimate before
   the job ("Make invoice"). Still to discuss: a deposit (part now, the rest after the job) and how it shows.
