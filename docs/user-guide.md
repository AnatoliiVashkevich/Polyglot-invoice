# Polyglot Invoice: user guide

How to do everything in the app, step by step. Written for the people who use it (solo contractors) and for testers.
**Kept up to date with every change** (CLAUDE.md rule): when a feature is added or changed, this guide changes in the
same commit. Last updated: 2026-11-22.

Contents
1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [The screens](#2-the-screens)
3. [Get paid for a job: the invoice](#3-get-paid-for-a-job-the-invoice)
4. [Send, get paid, undo](#4-send-get-paid-undo)
5. [Estimates](#5-estimates)
6. [Tasks (scheduled jobs) and notes](#6-tasks-scheduled-jobs-and-notes)
7. [The two job stories: pay after or pay before](#7-the-two-job-stories-pay-after-or-pay-before)
8. [Clients](#8-clients)
9. [Products and services, sales tax](#9-products-and-services-sales-tax)
10. [Expenses and receipts](#10-expenses-and-receipts)
11. [Money and reports](#11-money-and-reports)
12. [Languages](#12-languages)
13. [The calendar](#13-the-calendar)
14. [Settings](#14-settings)
15. [Good to know](#15-good-to-know)
16. [Coming later](#16-coming-later)

---

## 1. The idea in one minute

- You describe the work **in your own language**, typing or speaking. The AI turns it into clean invoice lines.
- The client gets a professional **PDF in the invoice language** (for example English), even when you wrote in Russian.
- A job moves through stages: **Task → Estimate → Invoice**. Each page has one big button that shows the next step.
- **Money** shows what you received, who still owes you, your expenses and your profit.

## 2. The screens

- Bottom tabs: **Calendar · Clients · Money · Settings**.
- The orange **＋** above the tabs creates things:
  - **💵 New invoice**: big, first.
  - **📋 Estimate · ☑️ Task · 📝 Note · 🧾 Expense**.
  - **📦 Product or service**: opens My products and services.
  - On the Clients tab the big first choice is **👤 New client**.
- **✏️ Edit** is always at the top right of a page. **Delete** is always at the bottom, so nothing gets deleted by
  accident.
- Windows slide up from the bottom in the app's own look. To close one: **pull its handle down**, tap outside it, or
  tap **Cancel**.

## 3. Get paid for a job: the invoice

**＋ → New invoice.** It's a short set of steps, one question per screen.

1. **Choose the client.**
   - Type in the search box. Results come in this order: your clients, then **＋ New client "the name"**, then your
     phone contacts.
   - A phone contact becomes a client. If that person is already a client (same phone or email), no copy is made.
2. **Check the client's info.**
   - Name, phone, email and address.
   - If the client has several addresses, pick **Where is the job?** or add **＋ Another address**.
3. **What did you do?** Put in the work and prices. Use any of these ways:
   - **✨ Describe it in one go:** type or **🎤 say it** (up to 3 minutes, talk naturally), then tap **Make lines**.
     - Example: "door installation 300, 2 doors installation and adjustment 700, hinges 3 at 12 each".
     - A price for the whole job ("the whole job is 500") becomes one line that names all the work.
   - **Type lines yourself:** the text, **Qty / hours** and **Price**. Use **＋ Add line** for more.
   - **Pick a saved card:** type 2 letters of a line and your matching products and services show up (name ·
     description · price). Tap one and the line is filled in: "Name, description", the price and the kind.
   - **Every line has a kind**, with a grey hint under it:
     - **🔧 Work:** your labor (installing, repairing, painting). No sales tax.
     - **🛒 Bought for the client:** you bought it at a store for this job and the client pays you back (screws,
       paint, a door, a toilet). No sales tax: the store already charged it.
     - **📦 Product:** your own item that you sell at your price. Sales tax is added.
     - The AI picks the kind, and you can change it. "Home Depot 46" → Bought for the client. "My custom cabinet 400"
       → Product.
   - **📦 Product lines** show the **sales tax %** right under the price. Change it there and the app asks: **Use 8% for
     new invoices too?** → **Yes, make it the default** / **Only this invoice**.
   - **When the AI isn't sure**, it asks under the line in your language: **Use «its guess»** · **Keep as I wrote** ·
     or fix the text.
   - **A line without a price** asks: **Keep at $0** (included in the job), or type a price.
4. **Date.** Today by default. Choose when it's **Due**: Now · 7 · 15 · 30 days.
5. **Review.** Everything that will be on the PDF. Tap any block to change it.
   - **FROM:** your business details. Tap to add or change them.
   - **＋ Add a discount:** % or $, with an optional reason. One per invoice.
   - **Sales tax on products:** shown only when there is a 📦 Product line. One % for the whole invoice. Empty = no
     tax.
   - **Invoice number:** INV-0001, INV-0002… You can change it. A number that's already used is replaced with the
     next free one.
6. **Create invoice.**
   - With 🛒 Bought-for-the-client lines, the app asks **Add these materials to your expenses?** Type what you paid,
     or take a **📷 Photo of the receipt**. Each cost is counted only once.
   - New 📦 products, and work with a price, are saved as cards without asking. A note
     shows: **Saved to your products and services: … · Undo**.
   - The invoice page opens with the PDF and a big **Send invoice** button.

**Change an invoice:** open it → **✏️ Edit**. You can edit until it's Paid. If it was already sent, the app offers to
send the updated one.

## 4. Send, get paid, undo

| The invoice is… | What it means | The big button |
|---|---|---|
| **Not sent yet** (Created) | Only you can see it | **Send invoice** |
| **Sent · waiting for money** (Requested) | The client has it | **Mark Paid** |
| **Paid ✓** | Locked | none (Undo payment to change it) |

- **Send:** choose Messages, Mail, WhatsApp… The invoice becomes "Sent" only when it was really sent. A note says
  **Marked as sent via Messages · Undo**. Closing the window, saving to Files or printing leaves it "Not sent yet".
- **Leaving an unsent invoice** asks: **This invoice is not sent yet. Send it now?** → Later / Send now.
- **Mark Paid:** choose how they paid (Zelle, Cash, Check, Venmo, Card, Other) and when: **Today**, **Yesterday** or
  **Another day** (web version: you must pick one). Wrong date? On a paid invoice tap **✓ Paid … · Change**.
  The client doesn't need the invoice (paid cash on the spot)? Under **Send** tap **Client doesn't need it? Mark as
  paid** — no sending needed (web version).
- **Undo payment** makes the invoice editable again.
- **Late invoices:** a red mark on the calendar, and one phone notification. Tapping it opens a ready, polite reminder
  message for the client.
- **Send a reminder / Send again:** small buttons under the big one.

## 5. Estimates

**＋ → Estimate.** The same steps as an invoice (no due date), numbered EST-0001…

| The estimate is… | The big button |
|---|---|
| Not sent yet | **Send estimate** |
| Sent | **Schedule the job** · **Make invoice** |

There is no "Accepted" status: when you schedule the job, the client said yes.

## 6. Tasks (scheduled jobs) and notes

**＋ → Task**
1. The client (a task always has one, so you get their phone, address and Navigate).
2. What to do: lines like an invoice (the kind, the work, qty × price), or **🎤 Describe it in words** (web version).
   **The price is optional.** A line with a price is saved to My products and services. On the iPhone app: one text
   box, type it or tap **🎤 Say it**; prices in the text become invoice lines later.
   **Create invoice** from the task starts with its lines (when a price is missing, it opens the lines to add it).
3. When: a day and a time. The time wheel is always open under the calendar.
4. **Repeat?** Never · every week · every 2 weeks · every month · every year · custom, until a date or with no end.
5. **Reminder:** 1 hour before by default (or none / 30 min / 1 day).

- **On the task page:**
  - **Call · Text · Navigate** (to the job's address).
  - **📤 Share** the task with a helper: the work, when, the client, the address and a map link. No prices.
  - **✓ Job finished.** It asks first, because it turns the reminder off.
- **Changing or deleting one visit** of a repeating task asks: **Only this one** / **This and all next ones**.

**＋ → Note**
- A text and a day, with an optional time, reminder and repeat. No client, no prices.
- Type the text, or tap **🎤 Say it**: the words go into the box, and saying more adds to it.
  **Web version:** the words appear while you speak; tap the button again to stop. Then the app offers a **tidier
  version** of the note (fixed words, punctuation, a list if there are several things): **Use this version** or
  **Keep my words**.
- Example: "Pick up tile", "Pay the truck insurance". **✓ Done** fades it; a note never nags.

## 7. The two job stories: pay after or pay before

You don't choose a mode. The big button always shows the next step.

- **Pay after the job:** Estimate → **Schedule the job** → task → **Job done → Create invoice** (web: status → **Done → Create invoice**) (filled in) → Send →
  Paid.
- **Pay before the job:** Estimate (or straight to an invoice) → **Make invoice** → Send → **Schedule the job** (the
  task keeps the prices) → **✓ Job finished**.
- **The task shows its invoice as a card:** number, amount, and Paid / Sent / Not sent. A not-sent invoice has a **Send
  now** button right there.
- **🔗 Linked** on every job page shows the same job's other stages. Tap one to open it.

## 8. Clients

- **The Clients tab:**
  - Search by name, phone, email or address.
  - Filters: **All · ⚠️ Needs action · Owes you · Late payment · Not sent · Upcoming job**. You can turn on several at
    once.
- **A client's page:**
  - **Call · Text · Navigate · 📤 Share.** Navigate asks **Which address?** when there are several. Share sends the
    name, phone, email and addresses (never notes or money).
  - **Paid total · Owes now.**
  - Their jobs: **Upcoming**, then the history by month, 20 at a time with **Show more**. Filters: All · Invoices ·
    Estimates · Tasks · Owes.
  - The **＋** on this page fills in this client.
- **New client:** **＋ → New client** on the Clients tab, or right inside a new invoice.
- **Several addresses:** one **Billing address** plus named ones (Rental, Office…). The PDF shows JOB SITE when the job
  is elsewhere.

## 9. Products and services, sales tax

Open it with **＋ → 📦 Product or service**, or **Settings → My products and services**.

- **Sales tax** (at the top): the default % for 📦 Product lines. Each invoice starts with it and can change it. Empty =
  no tax.
- **A card:** **Work** or **Product**, plus:
  - **Item name**;
  - **Description** (model, size, color, details);
  - **Price** (for products: **Sale price**);
  - for products only, **Purchase price (only for your profit)**. The window then shows "Profit for 1: $150 (38%)".
- **＋ Add** makes a new card. Tap a card to change it. **Cancel** closes without saving. **Delete this card** (red, at
  the bottom) removes it; invoices already made keep their lines.
- **Cards made for you:** at Create (invoice, estimate or task), every new 📦 Product line and every work line with
  a price. A note
  says **Saved… · Undo**. 🛒 Bought-for-the-client lines never make cards.
- **The purchase price** goes with the line when you sell the product, so changing the card later never changes old
  reports.

## 10. Expenses and receipts

**＋ → Expense**
1. **📷 Take a photo** of the store receipt, or **📄 Choose a file** (a PDF receipt). The AI reads the store, date,
   total (tax included), category and what was bought. Or type it yourself: only the amount is needed.
2. **For:** General business, or a client (for that client's job).
3. Save. The photo is kept with the expense (proof for taxes).

- **Categories:** Materials · Tools · Gas and vehicle · Phone and internet · Advertising · Insurance · Office and
  supplies · Meals · Other.
- **Counted once:** if an expense with the same amount was saved within 3 days, the app asks: **Save anyway / Don't save
  it again**.
- **Open an expense** (Money tab or calendar): see the photo big (pinch to zoom), **Save / Share** it, change it, or
  Delete it at the bottom.
- **Products are never an expense.** Product profit is counted from the card's purchase price (section 11).

## 11. Money and reports

- **Three numbers:**
  - **Received**: invoices marked Paid in the period.
  - **Waiting**: every sent, unpaid invoice, with "N late".
  - **Expenses**: General and Clients.
- **Profit** = received − sales tax − expenses − the purchase cost of products sold.
- **Set aside for taxes**: a % of the profit.
- **Sales tax collected** is shown on its own: it belongs to the state, so it is not your income.
- **📦 PRODUCTS** (only when products were sold): **Sold · Purchase cost · Profit from products**, apart from work and
  expenses.
- **Periods:** This month · Last month · This quarter · This year.
- **Filters:** All · Received · Waiting (who owes, the late ones first) · General expenses · Client expenses. You can
  turn on several at once.
- Tap a payment to open its invoice. Tap an expense to open it.
- **📄 Report:**
  - The window starts with the screen's filters and period, and you can change both.
  - **Language:** your invoice language and your own language are chips. Recently used ones appear too. **🔍 Other
    language…** opens about 50 languages with search.
  - **File:** PDF (to read or print), Excel, or CSV (for an accountant's program). It opens in the share window.
  - **Contents:** the totals (sales tax apart, expenses split, the PRODUCTS block when there is one), then every row,
    grouped.

## 12. Languages

- **Your language** (Settings): the app's screens, and the language you write and check invoices in. Five languages:
  English, Español, Português, Русский, Українська. A new account starts in the iPhone's language.
- **Invoice language** (Settings): what the client receives. Each line is translated once and remembered. Only a
  changed line is translated again.
- **Check in my language:** on an invoice, the switch **English · sent | Русский · check** shows a preview in your
  language. That preview is never sent.
- **✏️ English wording:** fix the translation of any line by hand. Your wording is kept, and **Use the AI's** gives it
  back.

## 13. The calendar

- Swipe between months. **Today** jumps back.
- **Colored bars** show the client's first name: Task blue · Estimate purple · Invoice green · unpaid red · Note
  amber · Expense slate.
- Tap a day and its list shows under the month. **Day · Week · Month** switches the list. Week and Month have a
  summary line on top.
- **Filters** above the list: **All · ⚠️ Needs action · Tasks · Estimates · Invoices · Unpaid · Notes · General
  expenses · Client expenses**. You can turn on several at once.
- **Rows that need action** say why: ⚠️ Not sent yet / Waiting for money / Payment is late / To do today / Not marked
  done. The important rows come first.
- **Swipe a row left** for quick actions: Send, Mark Paid, or Delete a not-sent invoice or estimate.

## 14. Settings

- **What kind of work do you do?** Pick one or more, or write your own. The AI then reads your words in that sense.
- **Your language** and **Invoice language** (section 12).
- **My products and services**, with the sales tax (section 9).
- Your business details (name, address, phone, email, how clients pay you) are edited from the **FROM** block on an
  invoice's Review screen.
- **Sign out.**

## 15. Good to know

- **Your account.** Sign in with your email and password. A new account gets a letter "confirm your email": tap
  its link, then sign in. **Forgot password?** (web version) sends a letter with a link to set a new one.
  **Continue with Google** (web version) signs in without a password. For now the app is by invitation: only
  invited emails can get in.
- **Reminders on the web version:** Settings → 🔔 Reminders on this phone → Turn on. On an iPhone, first add the site
  to the Home Screen (Safari → Share → Add to Home Screen) and open it from its icon. **Send a test notification**
  checks it at once.
- **The web version** (a website made from the same app): on a phone it works like the app; on a computer it has a
  menu on the left, the month beside the day's list, and Send opens Gmail / your mail app / WhatsApp with the PDF
  downloaded to attach.
- **Clients from a contact file (web version):** a website on the iPhone can't open your contacts, so save them to
  a file first: Contacts → the person → Share Contact → Save to Files (several at once: put them in a Contacts list,
  then hold the list → Export). Then **Clients → 📇 From a contact file**: tick who to add (people you already have
  are greyed) → **Add**. When choosing the client for an invoice or a task, **📇 From a contact file** picks one.
  **How do I make a contact file?** next to the button shows every step with pictures.
- **Select several clients (web version):** press and hold a client in the list → it gets a tick; tap others to add
  them (or Select all). Then **📤 Send** saves them as a contact file (on a phone: Contacts → Add all) or
  **🗑 Delete** removes them (their invoices and tasks stay).
- **Your business and signature (web version):** Settings → 👤 Your business: name, phone, email, address, how
  clients pay you. **✍️ Draw my signature** — sign with your finger, Save: it is printed at the bottom of every
  invoice and estimate.
- **The client signs the estimate (web version):** on the estimate's page tap **✍️ Client signs**, give the phone to
  the client: name + signature. The estimate shows **Signed by …** and its PDF carries the signature. Changing the
  work or prices later removes the signature (the app asks first).
- **Finishing a task with several jobs (web version):** **Job done** shows the work with ticks. All done → one tap.
  Not everything? Untick what wasn't done → the invoice gets only the done work, and **📅 Plan a visit for the rest**
  makes the next task filled in with what is left.
- **Suggested prices (web version):** say the work without prices ("mounted a TV, assembled a sofa"): each task
  becomes its own line with a suggested price (your own from My products and services, else the low end of the
  usual market price), marked in amber. Before going on, the app asks you to confirm them.
- **Making an invoice, an estimate or a task with the assistant (web version):** after choosing the client, tell the
  assistant what you did, like in a normal chat: type and ➤, or tap 🎤 and speak — your words appear as you say
  them, in any language, even mixed — then tap ■ to send. Choose a tab on top:
  - **Help with the price:** first it writes the usual (standard) way of doing each work and, in brackets, what would
    make it harder — answer in a few words what matched and what was different (one more short question only for an
    unusual part). Then it shows each work with its price range and the price it recommends.
  - **Just my words:** it only puts what you say in order, as work lines. Your own price stays; where you said none,
    it puts a usual price (~$X). Say what to change and it changes the list.

  When the list is there, tap **Create the invoice →** (or just say "yes"). On the next screen change any text or
  price, ✕ removes a line. Prices from the AI are in amber (under each: "💲 AI: $150–450"); before going on the app
  asks you to confirm them. **Fill in by hand** skips the assistant. Materials you bought for the client or products you
  sold are added on the same screen (**＋ Add a material or product**).
- **Tidier client info (web version):** on the last step of an invoice or estimate the app may suggest a fuller
  address (with the ZIP, from the official US address list), a capital letter in the name, a neat phone number.
  Untick what you don't want, tap **Fix it** — it goes into the invoice and the client's card. **Keep as is** skips it.
- **💲 Fill in prices (web version):** write the work (e.g. "hang a TV, assemble a sofa"), tap **💲 Fill in prices**.
  You get a list: each job with its usual price (only a hint) and a short question under it. Answer the ones you
  want — tap a ready answer, or **🎤 Clarify** under the job, say or type it, **Send** — and the prices get exact;
  extra work you mention (e.g. a wire inside the wall) appears as its own line. Each job has a box with your price.
  **Go — to the lines** puts them in your invoice. The decision is yours.
- **A task's status button (web version):** at the bottom of a task you see its status (**Scheduled ▾** / **✓ Done ▾**).
  Tap it to change it: **Done → Create invoice**, **Done, no invoice**, **Not done**, **Make invoice**. The 🏠 button
  next to it goes back to the calendar.
- **Paid without an invoice (web version):** on a task tap the status → **Done, no invoice** → **Did the client pay?** →
  Yes / Later / No payment → the amount → Done. The money goes to your income (or to Unpaid) once. If the client has
  an invoice made on its own, the app asks whether the payment is already in it.
- **Nothing is sent to the AI without your yes.** The first time, the app asks. Without the AI, the app's own reader
  makes lines from the numbers you typed.
- **Required fields** turn red when something is missing. The screen scrolls to them.
- The keyboard never covers the field you are typing in.
- Long waits (PDF, AI) show a loading card. Pages update quietly after the first time they load.

## 16. Coming later

Planned, not in the app yet:
- **Online payments with Stripe:** a "Pay online" button on invoices (card, Apple Pay, bank). The invoice turns Paid
  by itself when the money comes.
- **📦 Products to sell** chip on receipts (kept for your records, never counted as an expense). Units (piece / hour
  / sq ft) on cards.
- A new Money page layout with a **Sales tax** block and **I paid sales tax**. Expense types **Helpers (contract
  labor)** and **Licenses and fees**.
- First-launch setup, grouped Settings, Sign in with Apple, the 14-day trial and subscription, deposits.
