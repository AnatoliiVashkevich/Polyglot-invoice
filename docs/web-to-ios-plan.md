# Bring the web version's changes to the iPhone app — the full plan (owner, 2026-12-02)

**Why:** since 2026-11-29 every new feature and fix went into `web/` only; `mobile/` got one commit since then
(28af4a4, "confirm your email"). The owner wants ONE complete list so nothing is forgotten: what to port, what to
check on the iPhone, and what stays web-only.

**How to work through it (one item at a time):**
1. Read the item, then the web change itself: `git show <commit> -- web/` (the commits are listed per item; fetch
   more history first if the clone is shallow: `git fetch --depth=600 origin main`).
2. Port it into `mobile/` the native way (never copy browser-only code: downloads, `<input>`, Wake Lock, web push…).
   The server is shared: server parts are already live for the iPhone app too.
3. `npm run check` in `mobile/`, then the owner tests it on the iPhone (the "Test" line). Tick the box `[x]` with the
   date. Record new decisions in `product-decisions.md`, update `user-guide.md`.
4. Before a big item: a backup branch first (owner's standing rule).

Order: top to bottom (later items build on earlier ones). Legend: **PORT** = a feature to build in the iPhone app ·
**CHECK** = a fix: see whether the iPhone app has the same problem, fix only if it does · **WEB ONLY** = not for the
iPhone app (it already has the native way), listed so nobody wonders.

---

## A. Sign in and account
- [ ] **PORT — Sign in by invitation, email check on sign-up, Forgot password, Continue with Google** (66de788;
  decisions §15). The iPhone app only understands "confirm your email" (28af4a4).
  Test: sign up with an invitation, the email link, Forgot password, Google.
- [ ] **PORT — Error reports** (8b51795): the app sends its errors to the server (no emails / phones, kept 30 days);
  a crash screen with "Try again". Test: force an error, see the report on the server, Try again works.

## B. Making an invoice / estimate — the lines screen
- [ ] **PORT — Any document = a chat** (5fe5f4b, 26fda4d, d669bf1, e18dd1b + the 2026-12-03 "talks like a person"
  commit; `components/assistant-chat.tsx`, `lib/price-talk.ts` `chatLines`): invoice / estimate / task start with the
  assistant chat after the client; plain-text answers with price ranges + questions + quick replies; "yes" moves on
  by itself; the next screen = the editable work list (AI prices amber, confirmed on Next) + "＋ Add a material or
  product"; Check info only for a new client. Test: "поставил дверь, повесил ТВ" → answer a question → "да" →
  the list with amber prices → Next asks to confirm. Later the same day: the owner's 5 pricing rules ("standard +
  exceptions", recommended price), two tabs "Help with the price" / "Just my words", a "Create the invoice →"
  button, the AI price note once above the lines ("💲 AI: $range" under each).
- [ ] **PORT — 🎤 Live words in the chat** (2026-12-03; server `live_voice.py` is shared, nothing to change there):
  the iPhone app needs its own microphone stream as PCM16 24 kHz to `/api/ai/voice-live` (the web uses AudioContext,
  `components/live-voice.ts`); check the versioned Expo docs for a streaming-audio option first. Test: speak Russian
  with English words → they appear while speaking → ■ sends.
- [ ] **PORT — 🎤 A note: live words + the tidier version to choose** (2026-12-03; `app/new-note.tsx`, server
  `/api/ai/note` shared). Test: say a shopping list with "ну, короче" → a "- " list offered → Use this / Keep mine.
- [ ] **PORT — Lines first, voice in a window** (42c94ae, 454125c, 26fb1a9): the screen shows only the lines, short
  heading "What goes in the invoice/estimate?"; a big 🎤 "Describe it in words" opens a window (text box + voice;
  nothing is made until "Make lines"); "‹ Back to lines" always closes it.
  Test: describe by text and by voice, Back with and without text.
- [ ] **PORT — Line layout** (8ed2a63, 8d27ff5, 2baf322): kind on top (Work · Bought for the client · Product) + hint,
  then the work text, then one row qty × price (short) and Tax % on a Product line; fields bright white with a clear
  border, line cards on a grey panel; the work field's example follows the kind.
- [ ] **PORT — The Describe box grows with its text, the page scrolls** (666deaa; `components/growing-input.tsx`).
- [ ] **PORT — Voice: live sound wave + "Your words appear when you stop…"** (37a9bda; `voice-button.tsx`,
  `lib/voice-level.ts`).
- [ ] **PORT — The screen stays on while recording** (195bde2): iPhone app → `expo-keep-awake` (web used Wake Lock).
  Test: record 2 minutes without touching: the screen must not lock.
- [ ] **PORT — Choosing the client: Recent (5), then All clients A–Z before typing; every match while typing**
  (aaa3cb6; `components/invoice/customer-step.tsx`).
- [ ] **PORT — Every line with a price becomes a card** (in 2ae214e; invoices, estimates, tasks).
- [ ] **PORT — 💲 Suggested prices on lines said without a price + confirm on Next** (ce2ab96; decisions §20):
  one line per task, his card price or the market's low end, amber note, "N prices were suggested… Are they right?".
  Test: "повесил ТВ, собрал диван" → 2 lines with amber prices → Next asks → Check / Yes.
- [ ] **PORT — 💲 Fill in prices: the question tree** (16e42de, ddfd4ab, b553377; decisions §20): button under
  "Describe it in words" (invoice, estimate, task); one line per job (market range, sum, ▾), questions one at a time,
  the next step asked in advance for every option, chips, price box (low end), Apply → lines.
  Test: TV, doors (all types appear), sofa; change an earlier answer (later ones reset); Apply.
- [ ] **PORT — 💲 His own prices remembered, in green** (199b814, e5cdc6c): device + server `/api/my-prices`
  (needs the `my_prices` column — schema.sql; run it in Supabase if not done). Test: Apply with your price → open
  again → green "your price from before"; then on another device.

## C. Invoice life: sending, paid, PDF
- [ ] **CHECK — The invoice preview fits the screen's width, scrolls down** (2026-12-03; web draws the pages with
  pdf.js, `components/pdf-pages.tsx`). CHECK: in the iPhone app the preview is not wider than the screen.
- [ ] **PORT — Mark Paid asks when: Today / Yesterday / Another day, required; fix it on a paid invoice; the same
  buttons on the invoice Date step** (ad9f69c; `components/day-buttons.tsx`, `lib/day-choice.ts`; decisions §5c).
- [ ] **PORT — An unsent invoice can be marked paid ("Client doesn't need it? Mark as paid")** (ac9734a).
- [ ] **PORT — Your business page (name, contacts, how clients pay) + the owner's signature drawn by finger, printed
  on invoice / estimate PDFs** (1e67a62). Test: draw, see it on the PDF, clear it.
- [ ] **PORT — The client signs the estimate on the owner's phone; shown on the estimate and its PDF; changing work /
  prices removes it** (11cd646). Needs the `client_signature…` columns (schema.sql). Test: sign, change a price → gone.
- [ ] **WEB ONLY — PDF preview in the browser's viewer, "Open large" button, downloads, own Send window (Gmail /
  mail app / WhatsApp / download), "Did you send it?"** (c7d5208, ad273b8, 5ce68dd, f3f334a, fa2272e, d9069e6,
  25a26d9). The iPhone app uses the share sheet. CHECK only: does the iPhone app also ask "Did you send it?" after
  sharing? If not, decide with the owner.

## D. Tasks
- [ ] **PORT — Task lines like invoices, price optional** (2ae214e, 23cd718, 57cbc4c; decisions §16;
  `components/task-lines.tsx`, `lib/task-lines.ts`): worded for a job to do ("To buy for the job", no tax words);
  the task page shows its lines once (work, price when set, total), tap a line to fix it there or add one; an invoice
  from such a task opens on the lines when a price is missing.
- [ ] **PORT — A new client in a task gets its card first (name, phone, email, address)** (a9a9886).
- [ ] **PORT — Finishing a task = a checklist; the invoice gets only the done work; "Plan a visit" for the rest
  (filled with the undone lines, linked)** (1f144b5).
- [ ] **PORT — Task money without an invoice: "Did the client pay?" / "How much?" one tap each; link an existing
  invoice instead of double income** (bd2ceba; `components/finish-sheet.tsx`).
- [ ] **PORT — ONE status button + 🏠 instead of "Job done → Create invoice" + "Finished, no invoice"** (e7a41bf;
  decisions §19; `lib/task-status.ts`). Test: every status choice; the 🏠 goes to the calendar.
- [ ] **CHECK — The finish "freeze"** (e7a41bf): on a slow server the tap did nothing, then Back froze the app.
  Web fix: spinner at once, a 2nd tap ignored, 6 s limit, nothing opens after leaving the page. Test on the iPhone
  with a sleeping Render server (first request after 15 min).
- [ ] **PORT — New task "When?": day and time matching and large; a task for today starts at the next half-hour**
  (e7a41bf; `lib/default-time.ts`). The iPhone app keeps its native pickers, gets the same default time.

## E. Calendar
- [ ] **PORT — Filters: Unpaid narrows Invoices** (5666322; `lib/calendar-range.ts` passesFilters). Test: Invoices +
  Unpaid shows only unpaid invoices.
- [ ] **CHECK — Calendar opening / swiping bugs** (183252f, 3c7a320, 9c59fd6, 96fb31e, 23cd718 month name): the web
  opened on January 2022, blinked, showed the wrong month name. Probably browser-only; check the iPhone app swipes
  months correctly and opens on today.
- [ ] **WEB ONLY — Computer look** (f112104, 48c18a5, c20fcbe, 9bc78ba): menu on the left, month beside the list,
  filters in one row, Money in two columns, centered windows.

## F. Clients
- [ ] **PORT — Clients from a contact file (.vcf) + the "How do I make a contact file?" page with screenshots**
  (c652d18, fa2fbee, 4f0643c; decisions §18). Owner: the iPhone app gets BOTH — "Add from contacts" (all phone
  contacts with ticks) as the easy way, and the file (Files picker, expo-document-picker) as the backup.
- [ ] **PORT — Clients list: press and hold to select several, then Send (contact file) or Delete** (c5d05dd).
- [ ] **CHECK — Call / Text open Phone / Messages** (7e77316): web needed the same tab for sms:. The iPhone app
  should already open them; just check.

## G. Money, receipts, reminders
- [ ] **WEB ONLY — Money reports download in the browser; receipt photos and voice upload from the browser; saved
  receipts download** (c20fcbe, c5e24ff). The iPhone app: share sheet / camera as before.
- [ ] **WEB ONLY — Reminders by web push + the Settings card + the Home Screen app** (20156f5, 838e1ec). The iPhone app
  has its own notifications. CHECK: the server now sends web push; make sure the iPhone app's own reminders still
  come once (not twice) for a user who also turned on the web ones.
- [ ] **WEB ONLY — Back / Discard always go somewhere after Safari reloads a background tab** (d281014). CHECK: in the
  iPhone app, Back / Discard after the app was in the background a long time.

## H. Server-side (already live for both; nothing to port, only to know)
- 💲 `/api/ai/prices`, `/api/ai/price-step`, `/api/my-prices`; `market_low / market_high` on AI lines; error reports;
  web push; invitations / Google sign-in. SQL in `server/schema.sql` must be run in Supabase for: signatures,
  client signature, `my_prices`.

## I. Ideas not built yet (in `docs/phone-notes.md`, decide with the owner first)
- Write to a client by voice with translation (SMS / WhatsApp / Telegram), the client's messengers on the card, a
  translator in the client card (both directions).
- Lock the app after a while (Face ID on the iPhone, sign out on the web), off by default.
- First screens: the app's language (the phone's language preselected, a list to change it), then the documents'
  language.
- "Check prices" offered on Next from the lines instead of / besides the button (owner, 2026-12-02: "let's see first").
