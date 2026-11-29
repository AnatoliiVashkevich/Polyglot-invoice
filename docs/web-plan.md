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

### [ ] 3. Looks right on a big screen
- On a computer: the app in a centered column (or a side menu), not stretched across the screen.

### [ ] 4. The server online (Render, free)
- The owner makes a free account on render.com (sign in with GitHub). Secrets go into Render's settings, never into git.
- Close new sign-ups. The site points to the online server.

### [ ] 5. The site online (Netlify or Cloudflare Pages, free)
- A link that opens the app on any phone or computer. Optional: "Add to Home Screen" on the iPhone.

## To copy from mobile
- (nothing yet)
