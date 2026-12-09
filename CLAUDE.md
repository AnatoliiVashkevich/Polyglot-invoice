# Polyglot Invoice

An invoice-first iPhone app for solo contractors: voice → AI → invoice PDF in the customer's language, plus payments,
clients, expenses and a simple schedule.

**Before any work, read:**
- `docs/phone-notes.md`: notes the owner sent from the phone (via Claude on the iPhone). They are IDEAS to discuss,
  not tasks: never build them or put them in the plan without the owner's explicit approval. Read them first,
  discuss with the owner, and move each handled note to the "Done" section with the date.
0. `docs/handoff.md`: where the last session stopped and what the owner was asked to do
1. `docs/product-decisions.md`: what the owner decided (the source of truth for every product rule)
2. `docs/build-plan.md`: the step-by-step plan. Work on the current step only, then ask the owner to test it: on the
   web version for now (owner, 2026-12-08: the iPhone app gets the changes later, in bulk, from a plan).
3. `docs/web-plan.md`: the separate web version in `web/` (owner, 2026-11-29), built in parts. Never change `mobile/`
   for the web.
4. `docs/web-to-ios-plan.md`: the FULL list of web changes to bring to (or check in) the iPhone app, in order,
   with the commits and what to test (owner, 2026-12-02). Tick items as they are ported and tested.

**User guide (owner, 2026-11-22):** `docs/user-guide.md` describes every way to use the app, step by step, for the
users. When a feature is added or changed, update the guide in the same commit (and its "Coming later" list).

**App standard (the owner's rule for everything new):** follow `docs/product-decisions.md` §2b: every window in
the app's own look (choose-one → `ChoiceSheet`, never `ActionSheetIOS`), the loader card for waits, chips for filters.

**Working with the owner:** they are not a developer and English is not their first language. Keep messages short and
plain, ask one question at a time, and record every new decision in `docs/product-decisions.md`.
At the end of each session, update `docs/handoff.md` and commit.

**Rules are flexible (owner, 2026-12-08: "agile, no rigid rules that block development"):** a past decision or a rule
in these docs is not a wall. When one blocks or complicates a new change, name the rule in one line and ask the owner:
change it or keep it. Then record the answer.

**Folders**
- `mobile/`: Expo (React Native, TypeScript, expo-router). Read `mobile/AGENTS.md`: Expo changes every SDK; check the
  versioned docs, don't trust memory. Install packages with `npx expo install`. Check with `npx tsc --noEmit` and `npx expo lint`.
- `server/`: Python FastAPI (from build step 2).
- `web/`: the web version, a separate copy of `mobile/` made to run in a browser (`docs/web-plan.md`). Same checks.
- `docs/`: the handoff note, the decisions, the plan, the user guide, and `screen-map.html` (the approved screen sketches).

**Tests: run them all before every commit** (they guard what the owner already tested on the iPhone):
- server: `cd server` then `venv\Scripts\python -m pytest` (offline, fake database; `test_invoice_flow.py` walks a whole
  invoice and reads the PDF text)
- app: `cd mobile` then `npm run check` (plain-Node unit tests in `src/**/*.test.ts` + type check + lint)
New rules get a test in the same commit. Pure app logic goes in `src/lib/` files without `@/` imports so Node can test it.
Coverage (check after big changes; keep it where it is): server `venv\Scripts\python -m pytest --cov=. --cov-report=term-missing`
(2026-11-19: 95% overall, main.py 99%); app `npm run coverage` (src/lib: 100% of lines). The screens themselves are
not automated: their logic lives in `src/lib/`, and the owner tests the screens on the iPhone.

**Run on the iPhone:** the phone and the PC on the same Wi-Fi. Start the server (see `docs/handoff.md`), then in
`mobile/` run `npx expo start` and scan the QR code with Expo Go. (A tunnel can't reach the server on port 8000 yet.)
