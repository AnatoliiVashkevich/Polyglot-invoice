# Notes from the phone

The owner adds notes here from the Claude app on the iPhone. Newest at the bottom.
Claude in VS Code: read these at the start of a session, ask the owner about them, and move handled ones to "Done".

**IMPORTANT (owner, 2026-11-20): everything here is an IDEA to think through, NOT a task and NOT a final decision.**
Do not start building any of it and do not add it to build-plan.md or product-decisions.md as decided.
Each idea has many details: first discuss it with the owner, assess the risks (don't break what works well now)
and the convenience for the user. Only what the owner explicitly approves becomes a decision.

**2026-12-09: the new app.** Every note below, up to 2026-12-03, was written for the OLD app (branch `old-app`).
Some ideas may still fit the new app (`docs/SPEC.md`): ask the owner before using any of them.

## New

### 2026-12-02: Idea: "Check prices against the market" (owner) — ✅ first version BUILT 2026-12-02 (owner said "start", §20)
- A button on the lines (invoice / estimate / task): AI reads the work the person wrote, looks up average prices for
  this kind of work in the user's area, and shows a table: work · market range · "your price" box (prefilled with what
  the person already typed, empty is fine). After the person fills / keeps his prices, the lines are rebuilt.
- Claude's notes from the phone chat (not decided): cost about $0.01–0.05 per check with web search (gpt-5.4-mini +
  $10 / 1k searches), ~$0.003 without search; cache by area + kind of work; show a RANGE + sources, never one "right"
  price; the user's own past prices (cards) as the first, free hint; needs the area (ZIP) in settings;
  one optional button, so it doesn't add steps for people who know their prices.
- Owner's addition (15:53): no search per check. ONE shared price base: kind of work × region (not exact: blocks like
  "South Florida", big city / small town), filled from the web the first time a combination is needed (the user's
  trades picked at sign-up), refreshed every 3–4 months, growing as the app is used.
  Claude's notes: much cheaper (search only when a region × work pair is new or stale); the hard part is matching the
  person's free text ("повесить ТВ 65 на бетон") to a work type in the base (a cheap AI call, no search) and
  sizes / materials changing the price (store a range + per-unit price); the base is small (thousands of rows);
  later the users' own prices (anonymous, only with consent, shown only when there are enough) can be the best data.
- Owner's addition (15:56): always say "data as of <date> for <region>, adjust for your location; may contain
  errors, the decision is yours". Useful for experienced workers too: prices unchanged for 5 years are out of date.
  Don't delete old data: keep each refresh as history, so the app can say "your price for X is from 2023; the market
  went up N% since then" = an adapted recommendation, not just a number.
  Claude's notes: history only starts when the base starts (no old data), until then the official inflation index
  (free US government data) can show the trend; offer it gently (e.g. once a quarter / on request), never nag.
- Owner's correction (16:00): NO price-raise reminders. Only the button "Check prices" when making the document:
  AI splits the text into separate items (even one long sentence), looks each up in the base and shows the price.
  No data for an item → "no data for this service in our base, check it yourself", listed at the end; or
  "looks like <work>, is it? If yes, the price is ..." (the answer also teaches the base new wording).
- Owner sees this as THE reason to download and pay: a worker unsure of prices charges too little; one visit priced
  right can pay for the subscription. Possibly the main selling point (compare with "languages" as the hook).
  Claude's notes: free cost guides already exist on the web (Angi, Thumbtack...), so the value is speed: per line,
  in the user's region, inside the invoice in one tap. At launch the base is empty: prefill the first region and
  trade, or the first check waits for a web search.
- Owner (16:02): maybe not "check" but "Fill in prices" for the listed work: the app proposes prices, the person
  edits them; clearly marked as a recommendation ("think before you decide"). Materials make it harder. Owner thinks
  this could become the app's main idea.
  Claude found (web search 2026-12-02) apps that already do exactly this for handymen: Clear Estimates (local prices
  by ZIP, 400+ US price areas, updated quarterly, from 1.5M real estimates), SimplyWise, Handoff, Estimr, QuoteIQ
  (confidence per line). So "AI fills in prices" alone is not unique. Possible own angle: the same in the worker's
  own language (Russian / Spanish / Portuguese speaking solo workers), plus the simplicity and "who owes me".
- Owner (16:06): compare with competitors LATER, when a first version works: say the same job in our app and in
  theirs, see where ours is wrong, adapt. Show a RANGE "from - to" what people charge: a window to stay in; people
  rarely go to the top, and those who charge more and work well often do better (owner's cousin, mounting business).
  Claude's suggestion (not decided): next to the range, show where the person's own price sits (low / middle / high),
  no advice to change it.
- 16:09 test from the phone (Claude itself, NO web search) on the Anna job: TV mount $100–200, sofa + 2 armchairs
  assembly $150–280; owner charged $150 / $200. Web cost guides (Fixr, Thumbtack, HomeAdvisor, Angi, Homeaglow) gave
  about the same national ranges. So a model may be enough for a first version on common jobs (national level,
  ~0.3 cent per check); weak spots: region, fresh prices, rare jobs. TO DO with the owner in VS Code: a small script
  that asks OUR model (gpt-5.4-mini, server/.env key) for 10–20 of his real jobs, compared with what he charged.
- Owner (16:13): ALWAYS break a job into small related works, not one line. "Hang a TV" → the TV by size + hide the
  wire in the wall, run it to the outlet, add an outlet behind the TV, etc., each with its own price range, so the
  person sees everything that may come with the job. Test from the phone (Claude, no search) gave a list of ~10
  items (sizes, wall surface, wire cover / in-wall, new outlet, soundbar, old mount removal + patch, device setup).
  Claude's notes: main work ticked, the related works unticked (only what he picks goes into the lines), keep the
  list short (top 5–8); mark work that may need a license (a new outlet = electrical work; in Florida usually a
  licensed electrician, check) so the app doesn't push a handyman into it.
- Owner (16:15): simplicity stays: ONE line like the person wrote it + a price range; tap the line → it opens the
  breakdown (sizes, related works with their ranges); tap again → it closes. No long list of numbers by default.
  Owner (16:17): the closed line shows the MAIN work's range only; under it, small text like "tap to see related
  works" (Claude: e.g. "+ 6 related works: wiring, outlet… tap to see").
  Owner (16:19): the main range runs from the smallest to the biggest variant (TV: smallest TV → 85"/100"+, e.g.
  $80–400). Inside the breakdown cover the variants that change the price, e.g. mount types: fixed, tilting,
  full-motion (assembly of a complex bracket), recessed / in-wall, ceiling, over the fireplace, motorized.
  Owner (16:21): the breakdown items are tap buttons (chips): the person taps together his own order, then "Apply"
  → the picked items become lines in his task / invoice / estimate. Claude: one choice per group where only one fits
  (size, mount type, wall), several for extras (wires, soundbar...); open question: which price goes into a line on
  Apply (his own past price if any, else the middle of the range? always editable).
  Owner (16:21): each item row = recommended range + a box for his own price right next to it. Box empty → on Apply
  the middle of the range goes into the line; box filled → his number. Claude: the box could show the middle as a
  grey hint (and his own past price, when there is one, already typed in).
  Owner (16:23): simpler: the middle price is written in the box right away in normal text; the box must clearly look
  editable (Claude: a field border like the app's other fields + ✎, tap selects the number to type over).

### 2026-12-02 (evening): Idea: write to a client from the app, by voice, translated (owner, to DISCUSS)
- From the client card (and the task's "Text" button): choose HOW to write: SMS / WhatsApp / Telegram (Messenger?).
  Owner asks: can we know which apps the CLIENT has? Then a window: say the message by voice (or type) in your own
  language, pick the language to send it in, the AI translates, then it opens the chosen app with the text ready.
- Owner's why: immigrants today jump between ChatGPT, WhatsApp, notes; here everything for work is in one place,
  separate from personal life (client card: addresses, door codes for Airbnb houses, history, messages).
- Claude's notes: we can't know what the CLIENT has installed (no app can); the iPhone app can only check what the
  WORKER has. So: offer the choice, remember it per client. Links: SMS `sms:` with text, WhatsApp `wa.me/<phone>?text=`
  (already used in send-window.tsx / web-links.ts), Telegram only opens a chat by username or phone and can't
  prefill text for a phone number (copy the text first). Show the translation AND a back-translation in his
  language before sending. Replies come in WhatsApp/SMS, not in our app: later maybe "translate the client's
  reply" (paste / share it into the app). Don't build a messenger. Cost ~0.1 cent per message.
- Owner (20:26): mark on the CLIENT CARD which messengers the client uses (chips: SMS / WhatsApp / Telegram),
  visible on the card, also on cards imported from contacts ("add the apps the client uses"). "Write" then offers
  only those; nothing marked → offer all (if the client doesn't have that app, the app itself says so).
- Owner (20:28): the translator for the client's replies also in the client card: one window, two directions:
  "Write to the client" (my language → his, then send) and "Translate his message" (paste → my language).
  Claude: use / remember the client's language on the card.

### 2026-12-02 (evening): Idea: lock the app after a while (owner, to DISCUSS)
- Owner: now the app stays logged in forever (he likes it, like ChatGPT). Add a Settings option for people who want
  it: after N time without use, the app signs out / locks.
- Claude's notes: no US law requires an auto-logout for this kind of app (rules exist for health data and card
  data, which we don't keep; not legal advice). The real risk is a lost phone: client addresses, phones, door codes.
  Proposal: Settings "Lock the app": never (default) / after 5 min / 1 hour / 1 day without use. iPhone app: unlock
  with Face ID (expo-local-authentication, check the SDK docs), no new login. Web: sign out after that time.
  "Sign out" already exists in Settings.

### 2026-12-02 (evening): Idea: language as the very first screen (owner, to DISCUSS)
- Owner: on the first open, before anything else, a scroll of languages like on a new iPhone / Windows: you scroll,
  recognize your own letters, pick it, and from then on everything is in your language. Typing a language may confuse.
- Claude's notes: today the screen language comes from the phone's language (i18n langFromLocale), 5 languages,
  no picker on the first open. Proposal: each language written in ITSELF (English, Español, Português, Русский,
  Українська), the phone's language already picked in the middle; with 5 languages big buttons on one screen are
  simpler than a wheel (a wheel once there are many). Optional: a changing "Hello / Привет / Hola" greeting on top.
  Only the SCREEN language here; the client's / documents' language stays per client.
- Owner (20:36), decided shape: the first screen shows ONE button with the phone's language already on it
  (e.g. "Русский ▾"); tap it → a scroll list of the other languages (each in itself) to pick another; then Next.
- Owner (20:38): under the button, in the chosen language: "This language is used for the app's screens."
  Next step: "In which language do you want to make documents for your clients?" (Settings already has
  doc_language). Claude: English picked by default (US clients), with "you can change it for each client".

### 2026-12-03: Four ideas (owner, to DISCUSS — not decided)
1. **Voice + corrector / translator in the client card — "the main find".** The worker says a thought by voice;
   the AI either translates it into the client's language OR just polishes it in a chosen style (to the point ·
   friendly · polite · word for word), then hands it to SMS / WhatsApp / Telegram. Makes the app useful for
   native English speakers too, not only immigrants; closes a daily pain without jumping to ChatGPT.
   (Builds on the 2026-12-02 idea "write to a client by voice, translated".)
2. **Reverse translation with context.** One tap "Paste and translate" for the client's reply; then the AI sees
   the client's question and words the worker's voice answer more exactly.
3. **Hints about extra work instead of an "exact market".** Instead of a complex, risky database of exact prices by
   state: a rough range + a checklist of possible complications / extra works, so the worker doesn't forget to put
   them in the invoice. (Fits what the real-model tests of 2026-12-03 showed: the model reads the words well but
   invents unstable prices — see handoff.md.)
4. **A detailed list of the work without haggling over small items.** The invoice can show a nice breakdown of the
   work done (Scope of Work) but print ONE total, so the client doesn't start bargaining over each line.

### 2026-12-03: The app's AI as an ASSISTANT like Claude in VS Code (owner, to DISCUSS — grows the 2026-11-20 chat idea)
- Owner: "ideally it works like this chat": speak → the text appears at once → one tap Send (or Stop) → a real
  conversation: it understands what we are talking about, remembers the context, asks back when unclear, suggests —
  "an assistant, not a blind executor". Covers invoices, translating messages both ways, maybe controlling the app.
- Claude's notes: possible with the Claude API (the user's own Claude subscription can't pay for a third-party app):
  the whole conversation sent each time (memory), the app's actions as tools, and EVERY action confirmed first
  (owner's rule from 2026-11-20: "Create an invoice for Anna, $300?" Yes / Change). Live words while speaking from
  our own model, not the phone's recognizer (it garbles mixed languages). Cost grows with conversation length
  (history resent) → part of the cost-per-user work. Owner's 2026-11-20 worry still stands: keep it simple.

### 2026-12-03: A one-page website "make an invoice" to promote the app (owner, to REMEMBER — for later, not decided)
- A single page where anyone can make an invoice, as a way to bring people to the app.
- First the person picks the language; the page tells a little about the app.
- Main path: download the app → the first invoice in about 2 taps.
- Without downloading: also possible, but first they watch a short intro video about the app.
- Owner: "something like this could be built" — details to think through later.

### 2026-12-03: More languages for the app and the invoice (owner — POSTPONED: "keep the 5 we have; add when needed")
- Idea: in Settings, next to the 2 language choices, "Other language…" like the Money report's (≈40 languages).
- Claude's notes: the invoice language is easy (the report's way: PDF labels translated by the AI once and saved;
  no PDF font yet for Chinese / Arabic / Hindi…). The interface language is bigger: ~1000 texts translated by the
  AI once per language, saved on the server, marked "translated automatically".

## ⚠️ Read first: the owner's main principle (2026-11-20)
- The owner now thinks most of today's ideas below (main-screen chat, operation picker, voice templates, etc.) are
  probably extra complexity and may NOT be needed. Treat them as raw ideas, not plans.
- Goal: the app must be as SIMPLE as possible. Too many buttons and possible actions make it harder to use and
  longer to learn. Win users through simplicity: obvious, simple paths, maximum help so nobody gets confused or lost,
  no learning needed.
- In short (owner): minimum functions, maximum efficiency, minimum complexity. Minimum screens, minimum tabs,
  minimum of everything. The project is ~80% done, so this is about trimming, not adding.
- The owner is not sure some complexity added in earlier steps was right; wants to look for ways to simplify.
- The main advantage: fill in using ANY language and get the document in any language.

### 2026-11-20: AI chat on the main screen + new voice input (idea, to discuss, not decided)
- Add a chat button at the bottom of the main screen, like in any AI app.
- The owner wants to be able to control the app through this chat (do things by talking to it).
- Redo the voice input (the owner doesn't like how the current one looks). Make it like the Claude app:
  one input line with a text field (type by hand) and a microphone button inside it.
- Recording: hold the mic button to record, release to stop (keeps messages short; no long recordings).
- The owner will add more details later. Discuss before building.

### 2026-11-20: Chat and voice, owner's decisions
- Every action from the chat needs a confirmation before it is done (nothing is created or sent silently).
  Then a review screen with the filled-in info, where everything can be edited.
- Choosing an existing client works by voice too. Match the spoken name against the client list in ANY language:
  the language the user spoke in, the languages/scripts the client's card is written in (e.g. Cyrillic and Latin),
  and names that sound close (only from the client list).
  Same problem likely with addresses.
- After recording, the message is NOT sent right away: the spoken text shows in the input line, the user reads it,
  can fix it by hand (names are often recognised badly, e.g. an American name said in Russian), can record more
  by voice (adds to the text), and then taps "Send".
- Voice hint: show it WHILE the mic button is held (not before). It works like a template to read from while
  speaking, line by line: "Client name: ...", "Phone: ...", "Address: ...", etc., so the user looks at the next
  line and says it. Start with a tip: "Existing client? Just say the name and skip the next lines."
  Address only if it needs to be added. Must be simple and help, not get in the way.
- Flow (decided): tap the mic -> a picker "What is it?": Invoice / Estimate / Task / Note / New client card / ...
  -> the user picks one -> recording starts -> the hint for THAT operation shows (its own template lines).
- Recording (decided): NO holding the button. Tap to start, tap to stop, with a time limit per message
  (now 3 minutes, product-decisions §6s). The user can record more to add to the same message, so the limit is fine.
- The hint should say: "Speak in any language you like." Open question (owner: "needs thinking, it can go wrong"):
  what to say about the result's language. Invoice / Estimate PDF = the Invoice language from Settings (§6l);
  tasks, notes and client cards are not documents for the client and stay in the user's words. Idea: show the
  language line only for Invoice / Estimate ("The invoice will be in English, as set in Settings").

### 2026-11-20: Idea: choose the document language when sending (to discuss, changes §6l / §9)
- Everything is made in the language the user spoke (no translation while making it).
- On Send, the app asks: "In which language should the client get it?" -> the user picks from the list ->
  the app translates automatically -> preview in the chosen language -> Send.
- This would remove the language question from the voice hint completely.
- The setting name came up too: now "Invoice language" (field doc_language); the owner thinks "Document language"
  fits better (invoices AND estimates). Not decided.
- To discuss: pre-select the language (remembered per client / Settings default) so it is one tap;
  what copy is kept for records (§9 says the official invoice is always in the Settings language, for taxes);
  the user may not read the chosen language -> "Check in my language" still needed.
- Owner's answer: on the FIRST send (invoice, estimate AND task) ask "In which language to send?" -> the user picks
  -> ask "Make it the default?" -> from then on it is pre-selected; it can be changed later in the app's Settings.
- Two separate defaults (owner): one for documents (invoice + estimate share it) and one for tasks.
  First invoice/estimate send asks "Make <language> the default for sending invoices and estimates?";
  first task send asks "Make <language> the default for sending tasks?". Both changeable in Settings.
  Still open: also remember a language per client?
- Addition (owner, 2026-11-21, while making the Money report in 5 languages): "honestly any language" (French
  too); think how to choose when the list is long; maybe the language choice belongs in every send (invoice,
  estimate, report, task). Claude's notes: any language is possible (AI translates the fixed words once per
  language, saved); Latin / Cyrillic scripts are easy, Chinese / Arabic / Hindi need extra PDF fonts and Arabic /
  Hebrew right-to-left; long list = "Your languages" on top (Settings + recently used) + all languages A-Z with
  search (like iPhone Settings > Language); §9 official invoice copy in the Settings language stays.

### 2026-11-20: AI costs, limits and subscription price (idea to DISCUSS with the owner, not a next step; must be worked out before release)
- Worry: heavy users could cost more in AI than they pay. Need: count usage, warn about limits (voice and text),
  know our real costs, and set a subscription price that keeps the app profitable.
- Rough prices (checked 2026-11-20, re-check before pricing): gpt-4o-transcribe ~$0.006 per audio minute
  (gpt-4o-mini-transcribe ~$0.003); gpt-5.4-mini $0.75 per 1M input tokens, $4.50 per 1M output tokens.
  Rough guess: one voice invoice ~1-3 cents. To be confirmed by real measurement.
- Proposed plan (to discuss):
  1. Measure first: the server logs every AI call (user, kind: transcribe / lines / translate / chat, tokens in/out
     from the API's `usage`, audio seconds, cost in $) into a Supabase table; a simple report per user per month.
  2. Protect: a monthly allowance per user checked on the server (does NOT exist yet, to build). The existing
     caps are per message only (3 min per recording, so a forgotten recording can't run for an hour; 4,000 letters
     per text) and do not limit monthly use;
     a spend limit + budget alert in the OpenAI dashboard.
  3. Show users simple units, not tokens (e.g. "voice minutes left" or a fair-use limit), warn at ~80%.
  4. Set the price after 2-4 weeks of real numbers; remember Apple's cut (15-30%).

### 2026-11-20 (later): Rethinking where voice goes (owner is unsure, to DISCUSS)
- New thought: keep the existing ＋ button and the "what to create" choice. No mic needed on the main screen.
  Picking a type could open a chat window where "the magic happens".
- Problem the owner found: if the client already exists, only the body of the document is left to fill, so an extra
  chat step adds little. Choosing or creating a client is often easier BY HAND (name, address are hard by voice).
- The description / work part is the easy part to do by voice.
- Owner's leaning (not decided): on the first step keep the option to fill everything by voice as a chat (partly
  built already, §6v "Say the whole job"); otherwise client by hand in the existing screens, then voice for the work.
- This may replace the earlier "chat on the main screen" + "pick operation after the mic" ideas above.

### 2026-11-20: Later, when the prototype fully suits the owner: test plan + requirements (owner)
- NOT now. When the prototype is ready and the owner is happy with it:
  1. Write a test plan: user scenarios grouped by area (e.g. invoice: create / edit / send; status tracking;
     payments; clients; tasks...), with navigation steps and the functions on each path. The owner (a former
     tester) will walk through each group, check it is complete and look for anything extra to remove.
  2. A map of what invoice and estimate share: every kind of change in one place, so a change is applied to both
     where it should be, or explicitly only to one (and it is written down that the other stays as is).
  3. Write the requirements from the finished app (after the fact). The owner knows this is unusual, but the app
     is being invented on the fly, so this is the sensible order here.

### 2026-11-20: Positioning and audience (business discussion, nothing to build)
- Owner works as a handyman himself; the app solves his own pain: knowing who still owes him for work done,
  especially when clients pay later. The invoice is the tool to track a payment for one job; SENDING it is
  optional (sometimes needed, sometimes not): it can just be marked sent / requested / paid.
- No new buttons wanted. Only some titles might change so "invoice" doesn't confuse people who don't send one.
- Audience: solo workers (handymen, cleaners, builders and other trades). Not companies with managers / CRM.
  Also fits a regular piece-rate worker who wants to check he got paid for each day/job (no bookkeeping).
- Simplicity first; languages are a big bonus for a large audience. Discussed: languages/voice as the App Store
  hook, simplicity as the reason to stay; show simplicity with numbers (seconds, taps), not the word "simple".

### 2026-11-20: Idea: paid / not paid + amount right on the task, no invoice needed (owner, to DISCUSS the logic)
- When a task is done, the user can mark it Paid / Not paid and enter the amount. Not paid = shown as a debt
  (like an unpaid invoice). Paid = fine. Making an invoice stays optional.
- A repeating task can carry a usual amount; it can be edited for each visit when the status is changed.
- If an invoice exists, the paid status on the task should come from the invoice (logic to be worked out).
- Income and expenses can be added to tasks the same way as to invoices/estimates.
- The paths must be thought through: task only; task + invoice; estimate -> task -> invoice; pay before/after (§6i).
- Changes existing rules: §4 "income only when the invoice is Paid", §6b "a task has no prices",
  §10 Money screen (Received / Waiting), calendar red = unpaid.
- Claude's proposal from the chat (not decided): one source of truth per job: no invoice -> amount + paid status
  live on the task; once an invoice exists, the invoice holds them and the task just shows them (Mark Paid on the
  task marks the invoice). Each job counted once in money. Put it in the existing "Is the job finished?" step:
  "Got paid?" -> Paid $__ / Not yet (owes $__) / Make invoice, amount prefilled (repeat / estimate). No new buttons.
- Addition (owner): everything hangs on the TASK. Creating an invoice or an estimate directly also creates a task
  for it; opening the task shows the invoice / estimate inside, and navigation happens there. The calendar then
  shows only tasks and notes (far fewer entries per day), and status tracking stays. Goal: remove a lot of extra
  information by tying everything to one existing entity. Needs working out.

### 2026-11-20 (VS Code): Idea: several tasks in one invoice (owner, to DISCUSS)
- Example: a pool cleaner charges once a month for several visits. One invoice should be able to cover several tasks
  (e.g. all visits of a repeating task in a month). Needs the scenarios worked out together with "paid / not paid +
  amount on the task" above (one source of truth per job, each job counted once in money).

## Done

### ✅ Built 2026-12-02 (phone session, owner said "go ahead"; see product-decisions §19). Web, task screen + New task "When?" step: 3 changes the owner ASKED FOR (from iPhone screenshots)
The owner asked for these directly in the phone chat (not just ideas). Still confirm the details with him before building.

1. **One status button instead of "Job done → Create invoice" + "Finished, no invoice"** (`web/src/app/job/[id].tsx`)
   - Problem (owner): on the task screen you can't see what state the task is in and what to do next. Two separate
     finish buttons are confusing.
   - Wanted: in place of the big orange button, show the task's CURRENT status (e.g. "Scheduled"), and make it
     obvious that tapping it opens a choice of the next statuses (e.g. a ▾ / "Change" mark). The choices go in one
     `ChoiceSheet` (§2b): e.g. "Done, make invoice", "Done, no invoice" (→ "Did the client pay?"), "Not done"...
     The exact list: ask the owner. Remove the separate "Finished, no invoice" button.
   - Next to the status button: a button to go back to the main screen (home / calendar).
2. **Bug: "Finished, no invoice" did nothing, then the app froze** after the owner tapped Back.
   - Likely cause (Claude on the phone read the code): `startFinish('no-invoice')` first waits for
     `GET /api/items?client_id=...` with no loader and no busy lock, so on a slow Render server the tap shows nothing.
     The person taps again / goes Back; when the request finally returns, `setFinishing` opens the FinishSheet
     `Modal` (rendered on top of the whole page on the web) after the screen was left, so an overlay covers
     everything = "frozen". Fix ideas: show the loader card at once (§2b), ignore taps while busy, don't open the
     sheet if the screen is no longer focused / was left, and a timeout on the request (open the sheet without
     the candidates list if it fails). Please reproduce first.
3. **"When?" step of New task: date and time look different, and the time block layout is broken** (`web/src/app/new-task.tsx`, case 2)
   - Now: the date is a plain field in a white card; the time is a different orange-bordered card with a title, a
     fixed `height: 150` for an iOS wheel that the web doesn't have, so the layout floats.
   - Wanted (owner): date and time picked in one standard, matching way (same card, same field style, same label
     style), and fix the time block layout.
   - Addition (owner, 15:25): the screen has nothing else on it, so use the space: the standard iPhone date picker
     (on the web: a native `<input type="date">` / `type="time"`, which Safari on iPhone opens as the iOS picker;
     check the docs), and the time below it in the same standard way, both LARGE so nobody misses the time.
   - Default time (owner): when the task is for TODAY, start from the current time, not a fixed 9:00 AM
     (e.g. now 3:20 PM → the next round half-hour or hour; Claude's suggestion, confirm with the owner). For other
     days the current default can stay. Pure logic → `src/lib/` + a test.
