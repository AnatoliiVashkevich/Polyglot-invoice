# Web version plan (owner, 2026-11-29)

**Owner's decision:** two separate versions. `mobile/` stays the iPhone app, untouched by this plan.
`web/` is a separate copy of the app (made 2026-11-29 from the iPhone app as it was then), made to work in a browser,
so the owner can use the app from a link, anywhere, without the PC and the same Wi-Fi. Free hosting only.
Built in parts, one part per session; at the end of a part, mark it `[x]` and update `docs/handoff.md`.

**Rules**
- Never change `mobile/` for the web. Changes for the web go only in `web/`.
- Both versions use the same server (`server/`) and the same database. A server change must keep the iPhone app working
  (run all server tests).
- A new feature added to `mobile/` later must be copied to `web/` by hand (the owner knows this; list such features
  under "To copy from mobile" below).
- Checks in `web/`: `npm run check` (the same tests as mobile, plus tsc and lint). Try it: `cd web` then `npm run web` (port 8082; the iPhone app's Expo uses 8081)
  (opens in the PC's browser), or build the site with `npx expo export --platform web` (folder `web/dist`).

**Hosting (free)**
- Site: Netlify or Cloudflare Pages (both free and work with a private GitHub project; GitHub Pages needs a public one).
- Server: Render free plan (no card; sleeps after 15 min without use, the first open then takes ~1 minute).
- Safety: only the owner can sign in (new sign-ups closed), so strangers can't spend the OpenAI money.

## Web vs iPhone: what is different (keep this list up to date, so the two never get mixed up)

Every file changed for the web starts with a comment that says so ("WEB VERSION" / "The web version"). Web-only files:
`lib/storage.ts`, `lib/alert-queue.ts` + `components/alert-host.tsx`, `lib/date-input.ts` + `components/date-field.tsx`,
`lib/layout.ts` + `components/use-desktop.ts`, `lib/web-links.ts`, `lib/web-share.ts`, `lib/web-download.ts`,
`components/web-modal.tsx`, `lib/pdf.ts`, `lib/contacts.ts` + `lib/contact-picker.ts` (the browser's contact picker), `lib/web-send.ts`, `components/choice-host.tsx`, `components/send-window.tsx`, `lib/auth-links.ts`,
`app/auth-callback.tsx`, `app/new-password.tsx`, `lib/web-push*.ts`, `components/reminders-card.tsx`, `public/` (index.html,
manifest.json, sw.js, icons); `lib/notifications.ts` does nothing (the server sends reminders: server/push.py).

| Thing | iPhone app (`mobile/`) | Web on a phone | Web on a computer (window ≥ 900 px) |
|---|---|---|---|
| Tabs | iPhone tab bar (NativeTabs) | bar at the bottom | menu on the left |
| Calendar | grid above the list, swipe months (a list of 121 months) | swipe months: only 3 months kept, rebuilt after each swipe (the long list lost its place in the browser) | month on the left, the day's list on the right, ‹ › arrows |
| Pages (job, forms) | full screen | full screen | a centered column (760 px) |
| Money | one scrolling page | the same | filters on top, totals on the left, the list on the right |
| Questions with buttons | iPhone Alert | the app's own window | the app's own window |
| Day / time | iPhone wheel / calendar | browser field | browser field |
| Saved login | secure storage | browser storage | browser storage |
| 📞 Call | yes | yes (tel:) | hidden (the number is on the page) |
| 💬 Text | Messages | Messages (sms:) | ✉️ Email instead: Gmail or the computer's mail app |
| 📍 Navigate | Apple Maps | Google Maps | Google Maps |
| 📤 Share (task, client) | iPhone share sheet | the browser's share window | the browser's share window, or copied |
| Invoice PDF preview | WebView of a cached file | the browser's PDF viewer (iframe) | the same |
| Send invoice / estimate | share sheet with the PDF | the phone's share window with the PDF | the app's own window laid out like YouTube's share (round Gmail · Email · WhatsApp, a row with the PDF + Download; later the link + Copy); the PDF downloads, the letter opens filled in, the user attaches it; then "Did you send it?" (not Windows' share window: confusing) |
| Sign in | email + password | email + password, Google, Forgot password | the same |
| Text fields | iPhone look | bright white, clear grey border; line cards a light grey panel (theme field / fieldLine / panel) | the same |
| Task: what to do | one text box + 🎤 | lines like the invoice, price optional (§16) | the same |
| Task page: WHAT | the text + a PRICE card | one card: each line (work × qty, price when set) + total; tap a line to fix it there, ＋ Add a line (`components/task-what.tsx`) | the same |
| Phone contacts | search / pick | Android Chrome: "📇 Pick from phone contacts" (the browser's picker); iPhone Safari: none (Apple). Everywhere: "📇 From a contact file" (.vcf), one or a whole list (decisions §18) | "📇 From a contact file" |
| New client in a task | saved at once (to fix) | a client card first (name, phone, email, address), like the invoice's Check info | the same |
| Invoice / estimate: the work | one screen: ✨ text box + the lines under it | the lines screen; a 🎤 "Describe it in words" button opens a window (text box, voice, Make lines, ‹ Back to lines) | the same as on a phone |
| Reminders | iPhone notifications (on the phone) | from the server (web push), in the Home Screen app; Settings → Reminders on this phone (§17) | from the server, in Chrome / Edge |
| Windows (report, choose-one, forms) | sheets / full-page windows | the same | a card in the middle; bottom sheets in a centered column (`components/web-modal.tsx`) |
| Money report file | share sheet | the browser downloads it | the browser downloads it (`lib/web-download.ts`) |
| 🎤 recording, receipt photo upload | iPhone file | the browser's recording / picked file sent as is | the same |

## Parts

### [ ] 1. It runs in the PC's browser with the local server
- Copy made (`web/`, `app.json` web output = single page). The site builds.
- Server allows the browser (CORS), for the addresses in `WEB_ORIGINS`.
- Saved login and settings: browser storage instead of the iPhone's secure storage.
- Questions with buttons (Alert with several buttons does nothing in a browser) → the app's own window.
- Day and time pickers → the browser's own date / time fields.
- **Test:** sign in on the PC's browser, see the calendar, make an invoice by typing.

### [ ] 2. Files and the microphone in the browser
- PDF of an invoice / estimate / report: open or download in the browser (no iPhone share sheet).
- Receipt photo: choose a file (or the phone's camera from the browser).
- 🎤 Say it in the browser.
- Not on the web: phone contacts, iPhone reminders, vibration (hidden or skipped).

### [ ] 3. Looks right on a big screen (owner, 2026-11-30) — built, to test
- One site, two looks by the window's width (`lib/layout.ts`, 900 px): a phone works like the iPhone app; a computer
  gets the menu on the left, the calendar's month beside the day's list (‹ › arrows), pages in a centered column.
- Call / Text on a computer (owner): no Call button (the number is shown; people copy it or call from the phone);
  instead of a text message, ✉️ Email (Gmail or the computer's mail app). Navigate → Google Maps. Share → the browser's
  share window or copy.
- Still to do: hover and keyboard (Esc closes a window, Enter saves).

### [ ] 2b. Sending an invoice / estimate from the web (owner, 2026-11-30: "must have, 100%") — window built, to test
- Built: the window (Gmail · My mail app · WhatsApp · Download the PDF) + "Did you send it?". Still to do: the link.
- A window: 📧 Gmail (the letter filled in, with a link to the invoice) · 💬 WhatsApp (the text with the link) ·
  🔗 Copy the link · ⬇️ Download the PDF. Then "Did you send it?" → Yes marks it Sent (§6x stays).
- The link: the server makes a long secret link to the invoice's PDF that the client opens without signing in
  (also useful later for the iPhone app and Stripe's "Pay").
- On a phone's browser: the phone's own share window with the PDF, like the app.

### [x] 3b. Sign in and sign up (owner, 2026-11-30; decisions §15) — tested by the owner 2026-12-01
- Web: Continue with Google · Forgot password? (letter → /new-password → signed in) · sign-up "confirm your email"
  (letter → /auth-callback → signed in) · by invitation (the server refuses others).
- Owner's setup done: Supabase Site URL + Redirect URLs (localhost:8082), SMTP with the owner's Gmail (app password),
  Google Cloud project "Polyglot Invoice" (OAuth client, testing mode, test users) + the keys in Supabase.
  Going online: add the real site address to Supabase's Redirect URLs and set WEB_URL / WEB_ORIGINS on the server.

### [ ] 4. The server online (Render, free)
- The owner makes a free account on render.com (sign in with GitHub). Secrets go into Render's settings, never into git.
- Close new sign-ups. The site points to the online server.

### [ ] 5. The site online (Netlify or Cloudflare Pages, free)
- A link that opens the app on any phone or computer. Optional: "Add to Home Screen" on the iPhone.

## To bring to the iPhone app after testing on the web
(The complete, ordered list with commits and tests is `docs/web-to-ios-plan.md`; keep both up to date.)
- The work (owner, 2026-11-30, "probably for all versions, but test on the web first"): the screen shows only the
  lines. A big 🎤 "Describe it in words" button on top opens a window with the text box and the voice (the voice fills
  the box; nothing is made until "Make lines"); "‹ Back to lines" always closes it, filled or not. A task with prices
  still makes its lines by itself.
- In each line, top to bottom: the kind (Work · Bought for the client · Product) + its hint, the work text, then one
  row: qty × price (short) and, on a Product line, Tax %. The work box in the same look as qty / price.

- A task's "What needs to be done?" as lines with optional prices (decisions §16): `web/src/components/task-lines.tsx`,
  `web/src/lib/task-lines.ts`; an invoice from such a task opens on the lines when a price is missing.

- A new client in a task gets its card first (name, phone, email, address) — the iPhone app's task saves a new
  name at once, without the card (owner, 2026-12-01: "like the invoice").

- Clients from a contact file (.vcf) + the "How do I make a contact file?" page with the screenshots (decisions §18;
  owner, 2026-12-01: "a great feature, especially with the instruction"): `web/src/lib/vcard.ts`,
  `components/import-contacts.tsx`, `app/help-contacts.tsx`, `public/help/contacts/`. On the iPhone app the file
  comes through the Files picker (expo-document-picker). Owner: the iPhone app gets BOTH — "Add from contacts"
  (all phone contacts with ticks, no file) as the easy way, and the file as the backup for any unusual case.

- Clients list: press and hold to select, Send (contact file) / Delete (decisions §18).

- Mark Paid: "When did they pay?" Today · Yesterday · Another day, required; fix it later on a paid invoice; the same
  buttons on the invoice's Date step (`components/day-buttons.tsx`, `lib/day-choice.ts`; decisions §5c).

- Calendar filters: Unpaid narrows Invoices (`lib/calendar-range.ts` passesFilters; decisions §5c).

- Choosing the client: before typing, Recent (5) and then All clients A–Z (owner, 2026-12-02: only the recent ones
  showed until a name was typed); while typing, every matching client. `components/invoice/customer-step.tsx`.

- The "Describe it in words" text box grows with its text and the page scrolls (owner, 2026-12-02):
  `web/src/components/growing-input.tsx`.

- The screen stays on while recording the voice (owner, 2026-12-02: it went dark and locked): `web/src/lib/wake-lock.ts`
  (the browser's Screen Wake Lock). The iPhone app needs the same (expo-keep-awake).

- While recording: a live sound wave + "Your words appear when you stop…" (owner, 2026-12-01): no live words — the
  phone's recognizer hears one language and garbles mixed speech; the text still comes from the whole recording.
  `web/src/components/voice-button.tsx`, `web/src/lib/voice-level.ts`. Later goal: live words from our own model.

- A task's ONE status button + 🏠 (owner, 2026-12-02; decisions §19): "Status: Scheduled ▾ Change" opens the
  choose-one window (Done → Create invoice · Done, no invoice · Not done · Make invoice); `web/src/lib/task-status.ts`,
  `web/src/app/job/[id].tsx`. The finish "freeze" fix there too (spinner at once, no 2nd tap, 6 s limit, nothing
  opens after leaving the page). Test: each status, slow server, Back while waiting.

- New task "When?": day and time in the same big fields; a task for today starts at the next half-hour
  (`web/src/lib/default-time.ts`; decisions §19). The iPhone app: the native pickers, same default time.

- 💲 Fill in prices (owner, 2026-12-02: "one of my favorite functions"; decisions §20): the question tree with the
  next step asked in advance, chips, price boxes (low end), Apply → lines; his own prices remembered and shown in
  green (device + server `/api/my-prices`, needs the `my_prices` column, schema.sql). Server is shared, so only the
  app part moves: `web/src/lib/price-pick.ts`, `lib/my-prices.ts`, `components/price-sheet.tsx`, `lib/ai.ts`
  (fillPrices, priceStep). Test: TV, doors (all types), sofa; change an earlier answer; own price next time.

- Suggested prices on lines said without a price + the confirm on Next (decisions §20): `app/new-invoice.tsx`
  (rowsFromAi, the amber note, the Next check), `lib/cards.ts` ownPrice. Server shared (market_low / market_high).

(Ideas not built yet — write to a client by voice with translation, messengers on the client card, app lock /
Face ID, the language first screens — are in `docs/phone-notes.md`.)

## To copy from mobile
- (nothing yet)
