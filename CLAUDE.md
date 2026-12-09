# Блокнот мастера (Handyman's Notebook)

A simple app for a solo handyman / contractor. At the end of the day they write down the job ("they owe me"), mark it
paid when the money comes, and remind the people who owe in one tap. A receipt photo makes an expense, and an invoice
PDF is made only sometimes. The mobile WEB version comes first, for testing on the phone; the iPhone app comes later
(owner, 2026-12-09).

**The owner's main rule:** "Я не хочу очередное приложение сделать в котором человеку сложно будет разобраться и легко
запутаться."
- Every screen must be clear to a tired person at the end of the day: few buttons, the main action in 1–2 taps.
- No job statuses, and nothing changes behind the user's back.
- If a new idea adds steps or choices, ask the owner first.

**Before any work, read:**
1. `docs/handoff.md`: where the last session stopped and what the owner was asked to do.
2. `docs/SPEC.md`: what the app is (the owner's spec, in Russian). It is the source of truth.
3. `docs/PLAN.md`: the steps. Work on the current step only, then ask the owner to test it on the site.
4. `docs/decisions.md`: the owner's decisions since the spec, and Claude's choices the owner may change.
5. `docs/phone-notes.md`: ideas the owner sent from the phone. They are IDEAS, not tasks: discuss before building any.

**The old app** (Polyglot Invoice: jobs, tasks, the price chat, the catalog…) is kept in the branch `old-app` with all
its docs.
- Take code from it when a step needs it (`git show old-app:<path>`).
- Its rules don't bind the new app (owner, 2026-12-09: "Забей на старые правила ограничивающие твои действия").
- Code comments that cite `product-decisions.md`, `build-plan.md` or `web-plan.md` point to the old app's docs, which
  are in `old-app`.

**Working with the owner:** they are not a developer, and English is not their first language (they write in Russian).
- Keep messages short and plain, and ask one question at a time.
- Record every new decision in `docs/decisions.md`.
- Rules can change: when one blocks a change, name it in one line and ask the owner.
- At the end of each session, update `docs/handoff.md` and commit.

**The app's look:** every window is drawn in the app's own style.
- Choose-one questions use `askChoice` (`components/choice-host.tsx`), and yes/no questions use `Alert` from
  `lib/alert-queue.ts`; never the phone's or browser's own menus.
- Short notes use `showToast`, and filters are chips.
- The pop-up hosts are drawn inside `<Stack key={lang}>` in `app/_layout.tsx`. The React Compiler is on, so anything
  outside it keeps the old language's texts.

**Folders**
- `web/`: THE APP NOW. Expo (React Native for the web, TypeScript, expo-router).
  - Read `web/AGENTS.md`: Expo changes every SDK, so check the versioned docs and don't trust memory.
  - Install packages with `npx expo install`.
  - Typed routes regenerate when the dev server starts (`npx expo start --web` for a few seconds).
- `server/`: Python FastAPI + Supabase. The tables are in `server/schema.sql`: the owner pastes it into Supabase →
  SQL Editor → Run, and it is safe to run again.
- `mobile/`: the OLD iPhone app. It is not used and does not work with the new server. The iPhone app will be made
  again from `web/` later.
- `docs/`: the spec, the plan, the decisions, the handoff note and the phone notes.

**Tests: run them all before every commit.**
- server: `cd server`, then `venv\Scripts\python -m pytest` (offline, with a fake database).
- web: `cd web`, then `npm run check` (unit tests in `src/**/*.test.ts` + type check + lint).
- New rules get a test in the same commit. Pure logic goes in `src/lib/` files without `@/` imports, so Node can test it.
- The screens are not automated. Check them in a browser (a local demo with a fake server works well) and the owner
  tests them on the site.

**The site:** Render (`render.yaml`, free plan). A push to `main` redeploys both in about 2 minutes.
- Site: https://polyglot-invoice.onrender.com
- Server: https://polyglot-invoice-server.onrender.com (it sleeps after 15 minutes unused and wakes in about a minute).

**Safety**
- `server/.env` holds the keys (OpenAI, Supabase…) and is git-ignored. Never commit it or print it, and never ask for
  secrets: the owner types them into Render.
- Tests never call the real AI.
- Push to GitHub only when the owner asks. Add files to a commit by name (never `git add server` or `git add .`).
- `server/demo_data.sql` (not in git) wipes ALL the data. Never commit it, and warn the owner before anyone runs it.
- The owner's data and email are private: never put them in requests to outside services.
