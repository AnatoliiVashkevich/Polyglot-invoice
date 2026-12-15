# Where we stopped (handoff between sessions)

Last updated: 2026-12-14 (committed, not on the site yet: no button hidden or greyed out for the job's words or sum
missing, the tap says what and takes it; the web only. On the site, 3abcbd6: the PDF's total on one line, the server
only. Before, on the site, 1078eed: one message window for every message, the server too. Before, ba51b6d: the
calendar's list in date order, the chosen week framed and pinned on top. Before, 7c9b8ef: the saved estimate and
invoice read like their PDF.
Before, 980694a: a saved task reads like a document, «✏️ Изменить» opens the blocks. Before, c7ab83f: every tab opens
fresh, and the calendar's list is the chosen day's week, then the rest of the month, the newest first, with no «День
| Неделя | Месяц». Before, bfa7c57: the PDF's language is picked in the PDF window, and «👁 На моём языке» is gone.
Before, 1f35285: «🌐 Язык PDF», English unless changed, the server too; 83d7bd4: Settings folded to its headings;
a82f7e0: «📄 Создать отчёт» on the Money screen and ⚙️ on every tab, the server too. On the site, 9240f4f: «Оплатить
до» with every status and as one tappable day. Before, d316c4c: the Clients chips, the status buttons in «To check»,
«Loading…», the search field, the calendar's gap; 79cb878: the address goes with the person, «Добавить новый адрес
клиенту?», «💵 Запросить оплату»).
Update this file at the end of every session.

## Status
**2026-12-09: step 1 of the new app "Блокнот мастера" is built** (`docs/PLAN.md` step 1), pushed to `main`, and
the site runs it (checked: the site's script has the new texts, and the server answers the new addresses).
- The old app (Polyglot Invoice) is in the branch `old-app`, on GitHub too, with all its docs.
- What was checked:
  - the server tests (106) and the web checks (91 tests, types, lint);
  - every screen in a local demo (a fake server with sample data), at phone and computer sizes, in Russian and
    English.
- Not checked yet: the real database and the real AI (receipt photo, voice). The owner checks them on the site.

**2026-12-09, later: the owner's first test on the site** ("Все ок, продолжай"). Fixed after it:
- the entry card: "Save entry" at the bottom (nothing saves before it), and the Status menu, "Scheduled" by default
  (decisions.md);
- 🎤: a round button next to the text field; while recording, the time and the sound show under it (it used to
  squeeze into the label row and go off the screen);
- a server crash now answers with a clear message (it looked like "No connection to the server"), and it is logged
  in `client_errors` (kind "server"; read with `errors.py recent`);
- the database update (schema.sql) is done: the `entries` table exists.
- The owner also saw "buttons that go off the screen". A check of every screen at iPhone width in Chromium found
  none, so it was most likely the 🎤 panel. Ask the owner to look again after this push; if anything still sticks
  out, ask for a screenshot (iPhone Chrome is WebKit, so it can differ from the test browser).

**2026-12-09, later: step 2 is built** (the Estimate / Invoice sheet + PDF, `docs/PLAN.md` step 2; Claude's choices
in `docs/decisions.md`), pushed to `main` (17fa53b), and the site runs it.
- How the deploy was checked: the server's PDF address asks for a login (401, not 404), and the site's
  `/_expo/static/js/web/__common-*.js` has the new texts. The app's texts are in that `__common` file, not in the first
  script of `index.html`. Each screen's code is in its own file (the entry card: `[id]-<hash>.js`), named inside
  `entry-*.js`: a change to one screen only changes that file, so check it there. Fetch it with `curl -g`: without
  it, curl reads `[id]` as a pattern and gets nothing.
  - In these files the Russian letters are written as `\u…` codes: search for the English text (e.g. `Fill in from`),
    never the Russian. Render's own status for a commit (it says "success" when done; `?sha=` takes the full SHA) is
    in the GitHub API:
    `https://api.github.com/repos/AnatoliiVashkevich/Polyglot-invoice/deployments` → the deployment's `statuses`.
- What was checked:
  - the server tests (118) and the web checks (98 tests, types, lint);
  - in the local demo, at phone and computer sizes, in English and Russian: the draft line, adding lines, the
    totals with the tax, the PDF preview, "In my language", the client's signature in Spanish, a change removing the
    signature, saving and reloading, a new entry saved by "Send PDF", and the computer's send window.
- Fixed on the way: the shared windows (the choice list, the send window) and the bottom note were drawn UNDER a
  window a screen opened (react-native-web places each window in the page when it is first made). They are now made
  only while shown, and the note has its own place above all.
- Not checked yet: the real AI translation and a real phone's share window. The owner checks them on the site.

**2026-12-09, later: step 3 is built** (🎤 on the sheet, `docs/PLAN.md` step 3; Claude's choices in
`docs/decisions.md`), pushed to `main` (1db6df5), and the site runs it. The owner said "Продолжай" without the step 2
test results, so step 3 was built on top.
- What was checked:
  - the server tests (119) and the web checks (103 tests, types, lint);
  - in the local demo (a fake microphone and a fake AI), at phone and computer sizes, in English and Russian:
    prices said go straight in (Undo); work without prices shows the list and both buttons; the grey AI price stays
    after saving and turns normal when typed; the AI's two kinds of questions; the AI failing ("Add as one line");
    no work found; the Task tab's 🎤 still works, also after switching tabs while recording.
- Fixed on the way: switching tabs while 🎤 recorded left "Save entry" disabled (the 🎤 now says it stopped when it
  closes).
- Not checked yet: the real AI on real speech (how well it splits the words and its price ranges). The owner checks
  it on the site.
- The owner did not answer yet: should invoice numbers continue their own numbering (asked 2026-12-09)?

**2026-12-09, later: the owner tested on the site** ("Мне очень нравится, как это сейчас работает. Это просто
чудесно"), and is afraid of breaking it: change only what is asked, and check the old flows again. Fixed after it:
- the client block is on the Estimate and Invoice tabs too (the same as on the Task tab);
- an invoice made without the task fills the task's empty description from the sheet's lines (a written description
  is never changed);
- switching between the Task tab and the sheet opens the tab at its top.
- Pushed to `main` (42b76d2); the site runs it (its entry-card file has the new code).
- Checked in the local demo: a new entry made from the Invoice tab (the client picked there, the address and the PDF
  language follow it, the description and the amount fill in, saved); a written description stays; 🎤 fills an
  empty description; an edited description stays; Send PDF still saves and opens the PDF; the tests (server 119, web
  104, types, lint).

**2026-12-09, later: "Fill in from…" on the client screen** (the owner's request; Claude's choices in
`docs/decisions.md`). A button at the top of the new / edit client screen: 📇 the phone's contacts (Android: the
phone's list; iPhone: a contact file .vcf), 🖼 a photo or a picture, 📄 a PDF. A photo or a PDF shows frames around
its text: tap the name, the phone, the email, the address, then "Применить". Only empty fields are filled.
- The text is read on the phone (Tesseract.js, package `tesseract.js`); its files download from the jsDelivr CDN the
  first time. No server or database change.
- What was checked:
  - the server tests (119) and the web checks (tests, types, lint), with 15 new tests (the frames' rules, the contact
    file, the contact picker);
  - in the local demo, at phone and computer sizes, in Russian and English, with made-up test files: a business card
    photo (English and Russian), a phone screenshot, a 2-page PDF invoice; the taps, Apply, Undo, Save client; the
    fields already typed stay; a contact file with one and with two contacts; a locked PDF, a broken PDF, a photo
    without text, a file that is not a picture, "Choose another file"; slow internet (the progress), Cancel while
    reading, no internet + "Try again";
  - the old flows again: saving an entry, the sheet with tax, Send PDF, "In my language", the client's signature, an
    invoice from a new entry, 🎤 on the Task tab.
- Not checked yet: a real iPhone (Safari) and a real Android phone (its contact list), real photos. The owner checks
  them on the site.
- Pushed to `main` on the owner's word ("Выкати ее на сайт, пожалуйста"), and the site runs it: Render finished at
  15:55 UTC, the client screen's file has the new code, and the text reader's file (`index-*.js`, 18 KB) downloads.

**2026-12-10: the task screen, step by step** (the owner's design, made in pictures together; `docs/PLAN.md` "Next",
`docs/decisions.md`).
- On the site (pushed on the owner's word "Окей, давай, выкладывай"):
  - step a: the blocks Куда ехать · Когда (the day big) · Что сделать · Деньги;
  - "Как сделать файл контакта?" is back in "Заполнить из…" (the owner missed it; the pictures are from `old-app`);
  - Расходы open on "Этот год";
  - a receipt photo taken on the Expenses screen no longer gets lost.
- **Step b (📎 Добавить → Фото / PDF-файл) is on the site** (bc8288e, pushed on the owner's "Да"). Checked: the
  server's `/api/entries/x/files` asks for a login (401), and the entry card's file (`[id]-*.js`) has the new code.
  - Server: `/api/entries/{id}/files` (list, add, open, remove). The files are in the storage bucket `job-files`,
    made on the first file: no SQL to run.
  - Checked: the tests (server 127, web 125, types, lint). In the local demo, in Russian:
    - a photo and a PDF added, saved, and shown again on reopening (the photo comes from the server);
    - the photo big, the PDF in a new tab;
    - ✕ with Undo, and Save removes it;
    - a new task with only a photo;
    - no internet while saving: a clear message and no second task; Save again sends only the file;
    - Back asks "Сохранить изменения?".
  - Not checked: the real Supabase storage (its bucket is made on the first file) and a real iPhone (the camera, the
    gallery). The owner checks them on the site.
- Next: step c (📎 → Куда ехать). It needs a new column, so the owner will run `server/schema.sql` once.

**2026-12-10 / 11: small changes after the owner's tests** (each in `docs/decisions.md`).
- On the site:
  - a low "Готово" instead of "Сохранить" while the phone's keyboard is open (b92149e);
  - "Вставить с ценами ИИ" puts the AI's low price + 16.36% of its range, to the dollar (2b1801f).
- **Also on the site since 2026-12-11** (pushed on the owner's "Да"; Render says "success" for f097674, and the
  entry card's file has `marginLeft:82` and `.1636`):
  - the AI's range under the line's price on the sheet, "ИИ: $150–300" (f67d356; the owner asked for it);
  - the AI's prices come every time (server `ai.py`, f097674).
    - The owner, twice on the site: work said without prices went onto the sheet at $0, without the list.
    - The cause: the AI often gave no range (on the real AI, about half the time), and "A и B" often came back as one
      line.
    - The fix: a CHECK line in `LINES_RULES`, and `_fill_missing_ranges`, which asks for a missing range on its own.
    - Checked on the real AI with made-up phrases: 20 out of 20 got their ranges.
- Known, not changed: with a whole-job price, the AI asks "уже входит в цену?" about a purchase only about half the
  time (it was the same before).
- The owner also had an idea, not now: a job over several days, with a start date and an end date (PLAN "Later").

**2026-12-12: the tabs open at once** (the owner: each tab's first open waited; `docs/decisions.md`). On the site
(499eeba): one code file of 2.76 MB, no files per tab.
- Web:
  - `lib/remembered.ts` keeps each GET answer while the site is open; a saved change forgets them all;
  - `lib/preload.ts` loads the tabs not opened yet after the first screen, and again 1.5 s after a change;
  - the tabs start from what was kept;
  - `app.json` `asyncRoutes: false`: all the code in one file at the start. The total is the same as before: the old
    root `_layout` file alone was 1 MB.
  - `api()` renews a token about to expire first, and parallel requests share one renewal.
- Server: `_together` in `main.py` runs a screen's database reads at the same time; `_shown` takes the clients
  already read.
- Checked:
  - the tests (server 134, web 133, types, lint);
  - a demo with a slow fake server (`DB_DELAY` 0.12 s a read, `REQ_DELAY` 0.2 s a request, `SEQUENTIAL=1` = the old
    server): the old build 1.0–1.3 s a tab, the new one at once;
  - after "Paid" was saved, Money and Clients never showed the old numbers;
  - the other screens open (new client, settings, help, a client, an expense, a new task).

**2026-12-12: the owner asked for a review of the screens** ("Ничего сразу не меняй, просто посмотри и попробуй
предложить"). Claude's suggestions, NOT built, waiting for the owner's pick:
1. Settings asks before leaving with unsaved changes. Today ‹ Back drops them without a word (`settings.tsx` has no
   guard; the task, a client and an expense already ask).
2. Estimate / Invoice: the empty Purchases and Goods blocks fold into one row of small buttons ("＋ Purchase",
   "＋ Goods"); a block shows once it has a line. Less scrolling down to Total and Send PDF.
3. Expenses: "＋ Without a receipt" opens a screen that starts with the big "Take a photo of the receipt", and a
   receipt from the photos or a PDF from email is only behind that button. The idea: the tab's second button becomes
   "＋ Add expense", and the screen's three big buttons become one row of small ones above the form.
   Done another way on 2026-12-13 (the owner's own requests): one "＋ Добавить расход" with the four ways in the
   app's list, and one "📎 Добавить чек" in the form.
4. The task's job address shows in full (2 lines); now the end is cut off.
5. The note on top of Expenses ("Only receipts you add here…") shows only while the list is empty.

Not suggested, because they are the owner's own decisions: the status menu, the big date in "When", where Delete
and Save are.

**2026-12-12: "✨ Tidy up" in the task, and typing on the sheet** (the owner's idea from two marked screenshots,
approved from a picture; `docs/decisions.md`). On the site (8be63d4, pushed on the owner's "Отправь").
- Web:
  - the task: `tidyUp` in `app/entry/[id].tsx` (the button next to "📎 Add" once there is text; Save waits for it);
  - the sheet: `components/sheet-voice.tsx` is a field with 🎤 + "✨ Put into lines"; the words live in the entry
    screen (`aiDraft`), so the tabs can be switched;
  - `lib/ai-text.ts` (`addSaid`, `tidied`), and `shortText` drops a list's "- " in one-line rows.
- Server: `NOTE_RULES` also for typed text and jobs; `_plain_if_one`: one job comes back without "- " (the real AI
  added one now and then).
- Checked:
  - the tests (server 135, web 135, types, lint);
  - the demo: tidy, Undo, "already tidy", the empty field, Save and the calendar row; on the sheet typed words →
    lines, the list → Cancel keeps the words, the tab switch keeps them, the AI's error keeps them, 🎤 writes into the
    field; the task's 🎤 still adds the words as before;
  - the real AI on 6 made-up phrases (RU, EN, ES): the language and the facts stay, a list for several jobs.

**2026-12-12: the keyboard no longer covers the field** (the owner: "клавиатура открывается и перекрывает это поле";
`docs/decisions.md`). On the site (a195eeb, pushed on the owner's "Да"; the live script has the new code).
- Web:
  - `components/use-keyboard-room.ts` (started in `app/_layout.tsx`): while the keyboard is open, `#root` is pinned
    to `window.visualViewport` (the part seen above the keyboard), and the focused field is scrolled into it. The
    pop-ups (drawn outside `#root`) are not touched;
  - `lib/keyboard.ts` (`keyboardHeight`, `partToSee`, `scrollToSee`) + tests;
  - `growing-input.tsx`: a new line typed at the end stays in view; `(tabs)/_layout.tsx`: the bottom bar hides
    while the keyboard is open.
- Checked:
  - the tests (server 135, web 138, types, lint);
  - the demo with a pretend keyboard (scratchpad `fake-kb.js` replaces `visualViewport`; cdp steps `preloadFile`,
    `tapSel`): the Task's "What to do" (it was under the keyboard; now above it, with "Done" under it), a long text
    typed at the end, the Estimate's AI field, a line's text and price (letters ↔ digits), the Invoice's price, the
    keyboard gone while the field keeps the focus, the browser shifting the page (the app follows), the client
    picker window (unchanged), the Clients search (the tab bar hides, then comes back), a computer (unchanged).
- Not checked: a real iPhone, whose keyboard can behave differently. If a field is still covered, ask the owner for
  a screenshot with the keyboard open.

**2026-12-12: a receipt's date is read as printed** (the owner: "дата у нас определяет криво", with their Lowe's
receipt of 12/11/26; `docs/decisions.md`). On the site (78de08a, pushed on the owner's "Да отправь"; both
Render deploys say "success").
- Server: `AiReceipt.date_printed` (the date copied as printed) + `printed_date()` (month/day/year, the year last;
  a first number above 12 = the day; "Dec 11, 2026", "11-DEC-26"); `clean_receipt` takes it first, the AI's own
  `date` only when no full date is printed. The rules lost "never a future date" (the AI then moved the year back);
  the server still empties a date after today.
- Checked: the tests (server 136, web 138, types, lint); the real AI on the owner's receipt photo (the owner allowed
  it: "Можешь мой чек использовать для тестов"), made ready as the site does (upright, 1800 px, JPEG 0.7), sent from
  the scratchpad's `try_receipt.py` and kept in memory only: before 4 reads → Nov 26, 2026 ×1 and Dec 11, 2025 ×3;
  now 10 of 10 → Dec 11, 2026 (with the picture's detail "high" too: no need for it). A made-up clean receipt was
  read right even before: the small print of a long receipt photo is what confused it.
- The receipt already saved with the wrong date (Lowe's $302.57, shown as Nov 26) stays as it is: the owner fixes
  its date by hand (his data is never changed by Claude).

**2026-12-12: the receipt photo card has two clear buttons** (the owner: "Save / Share" looked like part of "Take a
new photo" and was drawn crooked; one button should give a choice: photo, gallery or PDF; `docs/decisions.md`).
Approved from pictures ("Да"). On the site with the date fix (78de08a; the live script has the new texts).
- Web (`app/expense.tsx`): under the thumbnail, full-width `BigButton`s "🔄 Replace the receipt" (`kind="second"`,
  opens `askChoice`: camera / library / file → the existing `takePhoto`) and "📤 Save / Share" (`kind="quiet"`).
  Next to the thumbnail: the AI's note, or the hint "Tap the receipt to open it.". The big view's ⬇︎ is now
  "📤 Save / Share". The text "Take a new photo" is gone; the new texts are in all 4 dictionaries.
- Checked: the tests (server 136, web 138, types, lint); the demo in English and Russian: a new receipt read by the
  AI, a saved expense, the choice sheet, the big view. The first try put the buttons in the narrow column next to
  the thumbnail: "📤 Сохранить / Поделиться" broke into two crooked lines, so they went full width.

**2026-12-13: a receipt's "What was bought" names the real things** (the owner: "напортачил с описанием", on the
same Lowe's receipt, after the date fix was on the site; `docs/decisions.md`). On the site (7832f02, pushed with
the three buttons on the owner's "Ок"; both Render deploys say "success"). The owner asked whether removing the
description saves tokens (about 1%: no), so it stays.
- Server (`ai.py`): `RECEIPT_MODEL` (env `AI_RECEIPT_MODEL`, default `gpt-5.4`) reads receipts; everything else
  stays on `TEXT_MODEL`. If the bigger model fails (down, or not open to Render's key), `TEXT_MODEL` reads it. `AiReceipt.items_printed`: the item lines as printed, written before the description and not
  kept. The description rule: the main things, the biggest spend first, alike things as one, 8 at most, only what is
  on the receipt.
- Checked: the tests (server 137, web 138, types, lint); the real AI on the owner's receipt photo (allowed), as the
  site sends it, kept in memory only (scratchpad `try_desc.py <photo> <times> [variant] [lang]`, 4 reads each):
  - before (the mini model, the old rule): vague and partly wrong ("caulk", "trim", "brackets", "hardware");
  - the new rule on the mini model: still wrong things ("grout", "oak flooring", "underlayment");
  - the bigger model with the old rule: wrong too ("hex concrete anchors", "countertop");
  - the new rule on the bigger model: 4 of 4 right (also 3 of 3 in Russian), about 6.5 s a read (was 4 s);
  - the picture's detail "high" / "original" did not help; a made-up PDF receipt still reads (`try_pdf.py`).
  - the owner's ideas: the app's own reader (`try_tess.cjs`, Tesseract as in `lib/ocr.ts`) and its text sent to the
    AI (`try_text.py`): wrong things again. Tokens (`try_tokens.py`): about 3,300 in for the photo; out 49 without a
    description, about 60 with the old one, 280 with the careful one.

**2026-12-13: the Expenses screen shows the three ways at once** (the owner: "Без чека" led to the same buttons and
one more; `docs/decisions.md`). Approved from pictures ("Да"); on the site (7832f02; the live script has "Type it in
by hand" and "Add the receipt", and no "Without a receipt").
- Web:
  - `(tabs)/expenses.tsx`: 📷 / 🖼 / 📄 buttons (each picks at once and hands the file to the form, as the photo did),
    and the link "✏️ Type it in by hand" (the empty form);
  - `expense.tsx`: without a receipt, one quiet "📎 Add the receipt" → `askChoice` (camera / photos / file), the same
    as "Replace the receipt"; `takePhoto` uses `pickReceipt`;
  - `lib/expenses.ts`: `pickReceipt('camera' | 'library' | 'file')` (was `pickReceiptPhoto`, plus the file picker);
  - `lib/receipt-file.ts` (+ test): `isPdf` also knows the PDFs the picker handed out: on the site a picked file is a
    blob: address, and a new PDF showed as an empty picture.
- Checked: the tests (server 137, web 139, types, lint); the demo in Russian and English: the Expenses screen, each
  of the three buttons (the photo is read; the PDF shows 📄), "✏️ Ввести вручную" → "📎 Добавить чек" → a photo.

**2026-12-13: ✨ knows where the words are and marks the words it didn't catch; the task's buttons say what they do**
(the owner: "вставляет вообще что-то не связанное с темой… должен уточнять эти слова"; "я вообще не понимаю, что это
обозначает"; `docs/decisions.md`). Built in the local demo; pushed with the next change (a42e989).
- Server (`ai.py`):
  - `PLACES` + `job_words(place, job)`: where the words are (task / estimate / invoice) and the job's other words, at
    the end of the instructions;
  - `HEARD_WRONG`: fix a word heard wrong only when the right one sounds alike and fits this job, else keep it and
    ask. It is in `NOTE_RULES` and `LINES_RULES`;
  - `tidy_note` returns `{text, unclear: [{heard, options}]}`; `clean_unclear` keeps only words that are in the note,
    with real guesses: at most 3 words and 3 guesses;
  - `WORDS_MODEL` (gpt-5.4, env `AI_WORDS_MODEL`) for `tidy_note` and `text_to_lines`, through `_careful` (the usual
    model when the bigger one fails). The price ranges asked on their own stay on the mini one;
  - `main.py`: `AiText` takes `place` and `job`.
- Web:
  - `lib/ai-text.ts`: `jobWords`, `toAsk`, `withAnswer`, `findMarks`, `markParts` (+ tests);
  - `components/marked-input.tsx`: the field with the marks drawn behind it (the same text, invisible, in the same
    font and box) and the chips for the word the cursor is in;
  - `use-keyboard-room.ts`: `keepWithField`: the chips stay above the keyboard with the field;
  - `app/entry/[id].tsx`: `tidyUp` (no pop-up), `answerWord`, the buttons "📎 Фото / файл" and "✨ Исправить текст"
    one a row; the sheet's `SheetVoice` gets `place` and `job`.
- Checked:
  - the tests (server 141, web 142, types, lint);
  - the demo in Russian: two marked words; a tap on one shows its chips (the cursor is in it); a chip replaces it;
    the word erased and typed by hand takes its mark away; Undo;
  - the real AI on made-up dictations (RU, EN, ES; never the owner's data): "плен тус", "петри", "до водчик",
    "fossil", "scones", "GF see eye" fixed by themselves; "пердел" and "смесь и тель" asked; the clear notes are
    unchanged. The sheet: "смесь и тель" asked, not "тюль".
- Not checked: a real phone's keyboard with the chips (the owner checks on the site).

**2026-12-13, later: the status at the top, "Вложения" at the bottom, "✨ Структурировать текст"** (the owner: "статус…
его не найдешь"; "отдельный раздел Attachments… где-то внизу"; not "Исправить ошибки"; "надо оставить эту
кнопку"; `docs/decisions.md`). The owner saw the pictures: "Да, все, замечательно. Давай на сайт." Pushed to
`main` (a42e989), and the site runs it: Render said success for both; the site's `entry-*.js` has "Organize the
text", "Attachments" and no "Fix the text"; the server's `/openapi.json` shows `AiText` with `place` and `job`.
- `app/entry/[id].tsx`:
  - the status is a colored button at the top right, next to "‹ Назад" (`statusFill`, `styles.statusPill`); a tap
    opens `pickStatus` as before. The Money block lost its status row and keeps "Оплатить до" / "Когда
    заплатили?";
  - the photos, the PDFs and "📎 Добавить фото или файл" moved from "Что сделать" to a new block "Вложения",
    after Money;
  - ✨ is "Структурировать текст" (the key `Organize the text`; "Проверить текст" was turned down: "мы его не
    проверяем… структурируем"), the only button under the text, as before only with text.
- Checked: the web checks (142 tests, types, lint); the demo in Russian: the four colors (Waiting, Late, Paid,
  Scheduled), the status menu from the top button, a photo added in "Вложения".

**2026-12-13, later: a change shows on every screen at once** (the owner: «Оплачено» on the Money tab, and the
Calendar kept the old mark; "в других местах его тоже менять сразу, не дожидаясь, пока человек перейдет на ту
страницу"; `docs/decisions.md`). Pushed with the calendar's period and filter (below).
- Why: on Render a save takes a moment. The Calendar opened during it asked the server first, got the old marks and
  kept them until its next visit. Shown in the demo with a server that writes 1.5 s late (`WRITE_DELAY=1.5` in the
  scratchpad's `demo_server.py`).
- `lib/remembered.ts` + `lib/api.ts`: a question (GET) waits for the changes on their way (at most 10 s), is asked
  again once if a change was saved while it travelled, and the same question on its way is not sent twice.
  `/api/clients/tidy` is not a change (only suggestions).
- `lib/entries.ts`: `createEntry` / `patchEntry` / `deleteEntry` tell the screens (`onEntryNews`); the rules that put
  the entry in each list are in `lib/entry-rules.ts` (`withNews`, `looseWithNews`, `moneyWithNews`, the sums as the
  server adds them).
- `components/use-fresh.ts`: `useEntryNews` (Calendar, Money, the client's page) and `useReloadOnChange` (those and
  Clients, Expenses): after any change, every open screen asks again, quietly. `saveSession` sets the session before
  forgetting, so nothing asks again after signing out. The task screen never changes behind the user's back.
- Checked: the web checks (149 tests, types, lint); in the demo with the slow server: «Оплачено» on the Money tab →
  the Calendar shows ✓ as soon as it is saved, also right after switching; a task paid from the Calendar →
  "Сохранить запись" → the Calendar shows ✓ at once; Clients' "Клиенты должны вам" and the client's page ("Должен
  сейчас") at once. One change = one question per open screen (no doubles).

**2026-12-13, later: the calendar's Day / Week / Month and its filter** (the owner asked twice; no picture first:
"делать и на сайт пулей все вместе"; `docs/decisions.md`).
- `lib/calendar-period.ts` (tested): the days of the period (the week = the calendar's row with the chosen day, Sunday
  to Saturday), the filter ("Требует внимания" = not paid; "Закрытые" = paid or no charge), the list by day.
- `app/(tabs)/index.tsx`: the switch, the two chips, the list by day with a heading per day, the empty texts, "＋
  Новая запись на 13 дек." in Week and Month. The filter hides the bars too. `lib/dates.ts formatRange`: "13–19
  декабря" (the browser's own range format, two dates when it has none).
- Checked: the web checks (153 tests, types, lint); the demo in Russian at 390 and 320 px and in English: the five
  views (Day, Week, Month, each filter), a tap on the 8th in Week ("Неделя: 6–12 декабря").
- Pushed to `main` together with "a change shows everywhere at once" (08f1619, 64d96ce). Only the site redeployed
  (no server change): Render said success; the site's `entry-*.js` has "Needs attention", "Week: {range}" and the
  calendar's `t("Needs attention")` with the filter, and the `clients\/tidy` rule of the status fix. The calendar's
  code is in `entry-*.js` now, not in a file of its own.

**2026-12-13, later: one button "＋ Добавить расход" on Expenses** (the owner: "Давай сделаем одну кнопку «Добавить
расход». И по нажатию на нее будет выпадать как раз вот эти 4 варианта"; `docs/decisions.md`). Pushed to `main`
(43b05c0) on the owner's "Да, давай": Render said success (only the site redeployed), and the site's `entry-*.js` has
"Add an expense" and no `byHandText` (the old small link's style).
- `app/(tabs)/expenses.tsx`: the three big buttons and the small "✏️ Ввести вручную" became one "＋ Добавить расход".
  A tap opens the app's list (`askChoice`): 📷 Сфоткать чек, 🖼 Выбрать из фото, 📄 Выбрать файл (PDF), ✏️ Ввести
  вручную. The camera or the file window opens from the tap in the list, as "Заменить чек" and the task's "📎
  Добавить фото или файл" do (a browser opens them only from a tap).
- Checked: the web checks (153 tests, types, lint); the demo in Russian at 390 px: the list, and each of the four
  ways (✏️ → the empty form; 📷, 🖼 and 📄 → the form with the photo read). Not checked: a real iPhone's camera from
  the list (the owner checks on the site).

**2026-12-13, later: every screen's main button at the bottom** (the owner: "чтобы они располагались плюс-минус в
одном и том же месте на каждом экране… но… еще и удобно"; saw the pictures: "Супер"; `docs/decisions.md`).
- `components/main-bar.tsx` (new): the bar above the tabs, gone while typing (`useTyping`), on Календарь, Клиенты,
  Расходы. A client's page has «＋ Новая запись» in a `FormBar`. The task's status moved from the top right into its
  `FormBar`, next to «Сохранить» (`styles.mainRow`, `statusBtn`, `saveBtn`).
- Checked: the web checks (157 tests, types, lint); the demo at 390 and 320 px (at 320 «📅 Запланировано ▾» is cut
  off next to «Сохранить»); a tap on Clients' search hides the bar, and it comes back.
- Pushed to `main` (792830e) on the owner's "Супер": Render said success (only the site), and the site's `entry-*.js`
  has the task's new bar (`minWidth:104`, the «Сохранить» next to the status).

**2026-12-13, later: the Money tab: Получено, Потрачено, Заработано; «Мне должны» folds; no «Напомнить всем»** (the
owner: "Это не заработано отображается, а получено сколько… а заработано — это разница между полученным и
потраченным"; then "не надо remind all кнопку отображать… дублируем функционал" and "этот блок… должен быть
разворачиваемым"; `docs/decisions.md`). Pushed to `main` (2ec3782, 65ee407, 224ca89; HEAD 1554895) on the owner's
"изменения надо сейчас принять все": Render said success (only the site redeployed), and the site's `entry-*.js` has
"RECEIVED", "Clients: {n}", "Late: {n} · {amount}" and "Telegram and others: you pick the client there".
- `app/(tabs)/money.tsx`: the first tile says "ПОЛУЧЕНО" (the server's `earned`: what came in, by the day paid; the
  API's name stays, `lib/entries.ts` says what it is). A new tile under the two: "ЗАРАБОТАНО" = `lib/money.ts
  earnedFrom` (in cents, tested), red with a minus when below 0. No server change.
- «Мне должны»: folded at first (the sum, "Клиентов: 2", "Просрочили: 1 · $350"); "Показать ▾" / a tap on the block
  opens the debts inside it. `lib/entry-rules.ts debtorCounts` (tested) counts the clients. «Напомнить всем» and its
  window are gone (`RemindAll` in `money.tsx`); the row buttons' words are 15 (they fit at 320 px inside the block).
- Checked: the web checks (155 tests, types, lint); the demo in Russian: $240 − $86.43 = $153.57, and with a $500
  test expense −$346.43 in red; «Мне должны» folded, open, folded again, at 390 and 320 px.
- «Напомнить» (the owner chose "второй вариант"): on a phone, the app's list SMS · WhatsApp · Email (with the number
  or the address and the text ready) · "Другое…" (the share window); `lib/reminder-text.ts phoneWays` (tested),
  `lib/remind.ts`. On the Money tab a client's debts with the same status go in one message
  (`lib/entry-rules.ts remindTogether`, tested). The computer's choice is as before.
  - Checked (157 tests, types, lint; the demo with a second late debt for Ivan): the list shows SMS and WhatsApp with
    his number and no Email (he has none); WhatsApp got one message "$470: • работу 1 дек. — $350 • работу 4 дек. —
    $120" from either row; Maria's "Другое…" gave the share window her Spanish text. Not checked: a real iPhone
    (Messages, WhatsApp, the share window).

**2026-12-14: the task's status fills the bottom row, and «Сохранить» keeps one width** (the owner: with «Paid» the
status shrank to the left edge, "ее труднее доставать"; `docs/decisions.md`). e944d55, pushed with 472b3a9.
- `app/entry/[id].tsx`: `statusBtn` has `flex: 1` (text centered); «Сохранить» is 124 px for a long word (RU, UK, ES)
  and 100 px for «Save» / «Salvar».
- Checked in the demo: Жду оплату / Оплачено at 390 px (the same sizes), 320 px (only «📅 Запланировано» is cut off,
  as before), and «⏳ Waiting for payment ▾» in English at 375 px (it fits). The owner got the pictures.

**2026-12-14: «Куда ехать»: the client we go to** (step c of `docs/PLAN.md`; the owner asked where the second
client is, and said "Да" to "Делаем сейчас?"; `docs/decisions.md`). a11bf77, pushed with 472b3a9 after the owner
ran the two SQL lines (the column and its index from `server/schema.sql`) in Supabase: "Ready".
- Server: a new column `entries.site_client_id` (`server/schema.sql`, with its index); `EntryFields.site_client_id`;
  `_check_links` checks the client and refuses the payer as the person we go to (400 "This client already pays for
  the task."); `_shown` adds `site_client_name`; `GET /api/entries?site_client_id=…` lists the jobs at their place.
  Tests: `test_the_job_can_be_at_another_clients_place`, `test_the_person_at_the_job_is_checked` (143 pass).
- Web: `app/entry/[id].tsx` (the form's `site_client_id`, `pickSite` / `removeSite`, the address buttons: the
  person's first, then the payer's; the person's card; a second `ClientPicker` with the title «К кому едем?» and
  `without` = the payer); `components/entry-row.tsx` (`forClient` instead of `hideClient`); `app/client/[id].tsx`
  (asks for both lists; a failed second list doesn't hide the page); `lib/entry-rules.ts clientSums(entries,
  clientId)` and `otherClient` (tested; 159 tests, types, lint).
- Checked in the demo (390 px and a computer): Maria's task → «＋ Добавить, к кому едем» → the list without Maria →
  Иван Петров: his main address is chosen, the buttons «Иван Петров», «Иван Петров · Rental», «Основной», his card
  with Позвонить / Сообщение / ✕ Убрать; saved; Ivan's page shows it with "через Maria Lopez" and still owes $350;
  Maria's shows "👤 Иван Петров" and owes $200; ✕ Убрать leaves the address; choosing Ivan as the payer removes him
  from «Куда ехать». Not checked: the real database (the column is new).

**2026-12-14: «💵 Запросить оплату» and a gentler reminder** (the owner asked for a button like «Отправить PDF» that
sends a ready message, polite, and disliked «ещё не оплачено»; `docs/decisions.md`). a06d1f6 + 472b3a9, pushed.
- `lib/reminder-text.ts`: the reminder's new words in all 5 languages (and "already paid? ignore this"), `requestText`
  / `requestSubject`, `workLines` (the work from «Что сделать»), `alreadyIn` (Cyrillic words already in ru / uk),
  `dot` (a date like «3 дек.» gets no second period). Tested (`reminder-text.test.ts`).
- The owner reworded the request the same day (decisions.md): no «Работа выполнена» (it may come before the work),
  «Стоимость работ: $250.», «Пожалуйста, оплатите до 21 дек.» (the owner's own words, from the choices given).
- `lib/remind.ts`: one `sendMessage` for both; `sendPaymentRequest` puts the job's first line into the client's
  language first (`lib/ai.ts translateTexts`, the AI consent once), so its list always shows (the share window
  needs a fresh tap). Server: `POST /api/ai/translate` (`ai.translate_texts`; test in `tests/test_ai.py`, 144 pass).
- `app/entry/[id].tsx`: the button at the end of «Деньги» while «Жду оплату» and not late, with a client and an
  amount.
- Checked in the demo (the AI faked): Ivan (ru) «Работа (14 дек.): Покраска забора. / Стоимость работ: $250. /
  Пожалуйста, оплатите до 21 дек.» with no AI, and with two lines «Работы (14 дек.): • … • …»; Maria (es) «Trabajo
  (8 dic): Pintar la puerta principal. / Costo del trabajo: $200. / Por favor, pague hasta el 15 dic.»; Ivan's late
  debt «Небольшое напоминание об оплате: $350 за работу 1 дек.» (164 web tests, types, lint; 144 server). Not
  checked: a real iPhone, the real AI's translation.

**2026-12-14: pushed to `main` (472b3a9, with e944d55, a11bf77, a06d1f6)** on the owner's "Да" to "Выкладываем всё
на сайт?", after the owner ran the two SQL lines ("Ready"). Render said success for both (the site and the server).
The site's `entry-*.js` has "Request payment", "Add the client we go to", "Who do we go to?" and the Save width
(`>6?124:100`); the server's `openapi.json` has `/api/ai/translate`, `site_client_id` in `/api/entries` and in
`EntryFields`. Not checked: the real database's new column (only the owner's own data shows it).

**2026-12-14, after the owner's test on the site: the address goes with the person** (`docs/decisions.md`; no
database update needed). Pushed (79cb878) on the owner's "Da": Render said success, and the site's `entry-*.js` has
the new texts («Добавить новый адрес клиенту?», «Сначала выберите клиента.», «Сначала впишите сумму.»). During the
push the owner wrote "Стоп… Если в карточке человека адрес не вписанный", then "Ладно, делаю как сделаю, посмотрю,
разберемся": ask how the card with no address felt after their test.
The owner: "не вижу запросить оплату кнопки"; the address stayed the old
client's after «Изменить», and the added person's after ✕ Убрать; "Если даже я вручную забил этот адрес и потом
выбрал клиента, один хрен"; a new address typed by hand → «Добавить новый адрес клиенту?» first.
- `lib/client-tools.ts`: `addressAfterPick` (the address on the card of the person we go to), `isNewAddress`,
  `withAddress` (a card with no address gets it as its own, else one more). Tested (`client-tools.test.ts`).
- `lib/clients.ts`: `addClientAddress(client, address)` (it was unused: the old app's).
- `app/entry/[id].tsx`: `pickClient`, `pickSite`, `removeSite` use `addressAfterPick`; Save asks
  «Добавить новый адрес клиенту?» once the task is saved (`offerAddress`). «💵 Запросить оплату» shows with every
  status but «Оплачено» / «Без оплаты»; no client or no amount → a note.
- Checked in the demo: a new task («Запланировано») shows the button, a tap says «Сначала выберите клиента.»; typed
  «1 Typed Rd», then Ivan → Ivan's address; «Rental» chosen, then «Изменить» → Maria → Maria's; Ivan added → his,
  ✕ Убрать → Maria's again; «1 Typed Rd» typed → Сохранить → the question → «Добавить» → «Адрес добавлен клиенту.»,
  and Maria's card has it; an old task saved again doesn't ask; a late task has the button and «📨 Напомнить» (166
  web tests, types, lint; 144 server). Not checked: a real iPhone.

**2026-12-14, the owner's next screenshots** (pushed, d316c4c, on the owner's "давай"; no database update; Render
said success for the site and the server, and the site's `entry-*.js` has «Awaiting payment», «Payment overdue»,
«Saved: {status}»):
- "Отступы" (the calendar): the open «To check» list sat on the weekday row. Now 12 px under it, open or not
  (`app/(tabs)/index.tsx`, 0ea226b).
- The Clients tab: «Clients owe you $400» → chips «Ожидаю оплаты $…», «Оплата просрочена $…», «Запланировано»
  (`docs/decisions.md`). Server: `/api/clients` also sends `owes_late` and `scheduled` (test
  `test_clients_show_the_late_part_and_the_planned_jobs`, 145 pass). Web: `owedIn`, `inChip`, `chipSum` in
  `lib/client-tools.ts` (tested), the chips in `app/(tabs)/clients.tsx`. Checked in the demo: Awaiting payment →
  Maria ($200), Payment overdue → Ivan ($350), Scheduled → Ann and Maria, tapped again → everyone (167 web tests).
- The status button in «To check» (`docs/decisions.md`): «📅 Запланировано ▾» instead of «Ты там был?», the same
  list as the task (`components/status-choice.ts`, now shared by the task's button), saved at once with «Отменить».
  Checked in the demo: «Жду оплату» saved and the row left the list, «Отменить» brought it back, «Оплачено» with no
  amount opened the task with «Сначала впишите сумму.», the task's own status button as before. Then the late rows
  too, on the owner's word: a red «Просрочено с 3 дек. ▾» (checked: it fits in Russian; «Оплачено» saved, the row
  left, «Отменить» brought it back). The owner's thought, not to build yet: «Отменена» as a status, or delete.
- The search field on Clients was thinner on the owner's iPhone than in Claude's picture: a long list squeezed it
  to one line (flexShrink 1). Fixed with flexShrink 0, also in the client list and the expense screen (checked with
  33 clients: 46 px).
- «Loading…» (the owner: the calendar stood empty while the server woke up): the Calendar, Money, Expenses and
  Settings show the card on their first load, as Clients did. Checked with the demo server 3 s slower per request.

**2026-12-14, «Оплатить до» with every status** (on the site, 9240f4f; the server changed, no database update;
`docs/decisions.md`). The owner: "не надо его скрывать при смене статусов"; to the grey version: "Нет. Поля эти
нажимаются в любой момент времени… Не надо ограничивать его". Web: the block always shows (`app/entry/[id].tsx`),
`moneyPick('scheduled')` keeps the day (`entry-rules.test.ts`). Server: `_money_rules` no longer clears it for
«none» (`test_a_planned_job_can_have_a_pay_by_day`, 146 pass). Checked in the demo: a planned job, «Через неделю»,
saved, the server kept 2026-12-21 and «Запланировано»; with «Оплачено» both «Оплатить до» and «Когда заплатили?».
Then the owner: "уберем вот эти плашки сегодня, через неделю, другой день. Пусть там будет просто дата, которую
нажимаешь и выбираешь". Now one field: the day written out (red when late) or «Выбрать дату», with an invisible date
field on top, so a tap opens the phone's calendar (`DayField`, `components/date-field.tsx`). `dueFor` /
`dueChoiceOf` and «Через неделю» are gone. Checked in the demo: the field shows the day, a picked day is shown and
saved (2026-12-25), a new task says «Выбрать дату», a late debt is red, a tap lands on the date field. Not checked on
a real iPhone: the owner's test (item 18). Pushed on the owner's "Великолепно"; both Render deploys succeeded, the
site's script has «Выбрать дату» and no «Через неделю», the server answers (401 without sign-in).

**2026-12-14, «📄 Создать отчёт» and ⚙️ on every tab** (step 5 of `docs/PLAN.md`; on the site, a82f7e0; the server
changed, no database update; `docs/decisions.md`). Money has the main button at the bottom like the other tabs; it
opens `components/report-window.tsx`: ticks (`lib/report-rules.ts`), «С» / «По» as `DayField` with the year, PDF /
Excel / CSV. The file comes from `GET /api/report` (`server/app_report.py`, `tests/test_report.py`: the parts, the
period, the statuses, only my own rows, Excel's sheets in Russian, PDF). The gear is `components/settings-gear.tsx`
on the four tabs. Checked in the demo: the window, the ticks, nothing ticked → «Выберите, что войдёт в отчёт.» and
dim buttons, PDF → «✓ Отчёт готов» → «📤 Отправить или сохранить»; on a computer Excel goes to Downloads; the PDF, the
Excel and the CSV look right (Russian). The share window itself only a real iPhone shows: the owner's test (item 19).
Pushed on the owner's "Да": both Render deploys succeeded, the site's script has «Создать отчёт», `/api/report`
answers 401 without sign-in.

**2026-12-14, Settings folded to its headings** (on the site, 83d7bd4; web only; `docs/decisions.md`). The owner: "Пока
не нажато, пусть это будет все компактно. Только заголовки отображаются". `components/fold.tsx` (a card: the heading
with ▾ / ▴, the block under it after a tap) holds Язык приложения, Ваш бизнес and ✍️ Моя подпись
(`components/signature-card.tsx`). Checked in the demo: only the headings at first; Ваш бизнес opens with its fields
and «Сохранить», a second tap folds it; the language and the signature open too. Pushed on the owner's "Да": the
site's deploy succeeded and its script is new.

**2026-12-14, «🌐 Язык PDF»** (on the site, 1f35285; the server changed, no database update; `docs/decisions.md`).
The owner's open question (the PDF went out in the client's language, while documents may need the country's
language, and the setting was hard to find), then: "Да, пусть будет строчка язык PDF. По умолчанию английский
выбран". On «Смета» / «Счёт», right above «📄 Отправить PDF»: «🌐 Язык PDF  English ▾»; a tap opens `askChoice` with
the five languages (the picked one ✓, the client's own marked «Язык клиента»). `lib/pdf-lang.ts` (+ test); the
server's PDF takes `lang=` (`tests/test_entry_pdf.py`); the top of the sheet now shows only «№ EST-…». The new-client
form says just «Язык клиента» (no more «для напоминаний и документов»). Checked in the demo with Иван (Russian card):
English by default (ESTIMATE), Русский → СМЕТА, «На моём языке» says the client gets English; the invoice tab and a
computer screen look right. Pushed on the owner's "Да": both Render deploys succeeded, the live server's PDF address
takes `lang`, the site's script has «PDF language».

**2026-12-14, the PDF's language in the PDF window, no «На моём языке»** (on the site, bfa7c57; web only;
`docs/decisions.md`). The owner first asked to rename «На моём языке» to «Просмотр» (done in 2f944ce, never pushed),
then: "в предпросмотре сделать выбор языка… меняешь язык перед отправкой… и отправляешь… кнопка тогда In My Language
не нужна". The sheet now has «📄 Отправить PDF» (and «✍️ Подпись»); the PDF window (`components/pdf-window.tsx`) has
«🌐 Язык PDF  English ▾» above «📤 Отправить», and another language makes the PDF again. The task screen keeps the
language while the task is open. Checked in the demo: English by default, Русский → СМЕТА at once and again after ‹
Назад; the invoice tab; on a computer the window and «Отправить смету» (EST-0001-EN.pdf).
Pushed on the owner's "Да": the site's deploy succeeded; its new script has «PDF language» and no «In my language».

**2026-12-14, every tab opens fresh; the calendar's list: the week on top, then the month** (on the site, c7ab83f;
web only; `docs/decisions.md`). The owner: "При переходе по вкладкам состояние страницы давай не сохранять… всегда
в верхней части… по умолчанию выбранные фильтры". For the calendar the owner went through «Месяц» by default (built
first, 946977c), then the list is "всегда месяц" with the near days on top, and at last: "Убрать нахрен эти фильтры
и просто по дню определять неделю. И, соответственно, отображать день, неделю и дальше списком весь месяц". Built:
- The switch «День | Неделя | Месяц» is gone. Under the chips: «Неделя: 13–19 декабря», the chosen day first, then
  the week's other days; then «Остальные дни месяца»; the newest day first (`calendarList` in
  `lib/calendar-period.ts`). A month swiped to that doesn't hold the week: «Весь январь» alone.
- The tab bar (`app/(tabs)/_layout.tsx`) calls `openTab` when a tab is opened from another one. Each tab's screen
  gives its reset to `useTabOpening` (`components/use-tab-opening.ts`, `lib/tab-opening.ts`): the filters go back
  while the tab is still hidden, and the page goes to its top once it shows (a hidden page can't scroll). Coming
  back from a task or Settings is not a tab change.
- Fixed: `MonthPager` takes the screen's `month`. A hidden screen has no width, so the pager is drawn again when it
  shows; it used to start on today's month under the old month's title.
- Checked in the demo (phone): on opening, «Неделя: 13–19 декабря» (nothing) and then 10 → 8 → 5 → 2 → 1 дек.; a
  tap on 8 дек.: 8, 10, then 5, 2, 1; on 1 дек.: its week «29 ноября – 5 декабря» (1, 5, 2), then 10, 8; November
  with 1 дек. chosen: the week alone; January: «Весь январь»; «Требует внимания» → Клиенты → Календарь: no filter,
  today's week, the top. Before the switch went (946977c, phone and computer): back from Settings, the grid is the
  title's month; back from a task, the day stays (the page shows from its top: not this change); Клиенты, Деньги
  and Расходы start from their first look.
Pushed on the owner's "Да": the site's deploy succeeded; its new script has «The rest of the month» and no «Nothing
on this day.».

**2026-12-14, a saved task reads like a document** (on the site, 980694a; web only; `docs/decisions.md`). The owner
did not like the client block, and asked for the task "в упрощенном виде… после сохранения" with one obvious tap back
to the blocks; then, as a document. Agreed in pictures, built:
- `components/task-sheet.tsx` (the sheet), `components/action-row.tsx` (the round buttons), `lib/task-actions.ts`
  (which buttons show; tested), used in `app/entry/[id].tsx`: `editing` (a new task starts with it), `reading` =
  saved and not editing. «Сохранить» → `save()` → the sheet; «Сохранить» in Back's question → `save()` → back.
- On the sheet: the status → `saveStatus` (saved at once, Undo); 📎 → `sendNow` (up at once, a spinner on it); ✕ and 🗑
  → `askTakeAway` (the question) → `takeAway` (on the sheet the server deletes it at once).
- Checked in the demo (phone and computer): Иван's late task as a sheet; Изменить → the blocks (a round letter,
  «Сменить», no Позвонить) → Сохранить → the sheet; «Оплачено» saved with «Отменить», and undone; a photo added on
  the sheet goes up (a spinner on a slow line); ✕ and 🗑 ask first (the question shows over the open photo); a task
  with two people: Позвонить asks whom; «Оплачено» with no amount → the blocks at «Деньги»; a new task → Сохранить →
  its sheet; on the Смета tab Позвонить / Сообщение stay under the client. Tests: web 174, server 152.
Pushed on the owner's "Da": the site's deploy succeeded; its new script has «Delete this photo?».

**2026-12-14, the saved estimate and invoice read like their PDF** (on the site, 7c9b8ef; web only;
`docs/decisions.md`), as agreed with the owner with the task. Built:
- `components/sheet-doc.tsx` (the document), `sheetActions` in `lib/task-actions.ts` (📞 💬 📤 ✍️ or the money's button;
  tested), `docBlocks` and `jobSite` in `lib/sheet.ts` (tested). In `app/entry/[id].tsx` the Estimate and Invoice
  tabs show the document while `reading`; ✏️ Изменить is at the bottom on every tab.
- Checked in the demo (phone 390 and 320, computer): Иван's estimate and invoice (late: 📨 Напомнить); ✏️ Изменить →
  the sheet editor → Сохранить → the document; ✍️ Подпись → the pad → «✓ Подписал(а): Иван Петров · 14 дек.» and no
  ✍️; 📤 Отправить → the PDF window; Maria's estimate with three blocks, the tax and «Адрес работ»; on 320 the four
  round buttons fit (the status was cut on 320 before too). Tests: web 177, server 152.
Pushed on the owner's "Da": the site's deploy succeeded; its new script has «Client’s signature» and «Job site».

**2026-12-14, the calendar's list in date order, the chosen week framed** (on the site, ba51b6d; web only;
`docs/decisions.md`). The owner: "Путаешься из-за того, что даты идут не по порядку", and the idea: the list in
order, the chosen week framed, the day highlighted, a tap on a day scrolls the list to it; the worry: "календарь же
уходит за границу экрана во время скроллинга". Agreed in pictures (the week's row stays on top while the list is
scrolled). Built:
- `calendarList` (`lib/calendar-period.ts`): the month's days in order, before the week, the week (the chosen day
  even when empty), after it; `weekRow`: the grid's framed row. `formatRange` writes a week over the new year without
  the years. All tested.
- `components/calendar/month-pager.tsx`: `WeekRow` (one week; `framed` draws the orange frame over it), used by the
  grid and by the pinned copy.
- `app/(tabs)/index.tsx`: the frame and the chosen day (`colors.chosen`, a light orange). A tap on a day (`choose`) →
  `bringUp` measures the day (`measureLayout` against the list's inner view) and scrolls it under the pinned row; the
  row is pinned once the list is scrolled past the grid's row (`pinFor`).
  - On the web `onLayout` fires only when a size changes, so the places are measured when needed.
  - A hidden screen (a task opened over it) measures 0: those sizes are ignored, and the pager keeps its room while
    it has no width. Back from a task or Settings, the list goes back where it was (`leftAt`); it used to jump.
- Checked in the demo (phone 390 and 320, computer, the dark look): it opens at the top on today, the week framed; a
  tap on 8 дек. → the list comes up, the week 6–12 pinned, 8 highlighted; 10 and 12 tapped in the pinned row (12: «В
  этот день ничего нет.»); 31 дек. → «Неделя: 27 декабря – 2 января», then 1 янв. in the pinned row; «Сегодня»;
  January (the arrow and a swipe): no frame, «В этом месяце ничего нет.»; «Требует внимания» with 2 дек.; «Проверить»
  open, then a tap; a task opened and back, Settings and back: the same place; Клиенты → Календарь: the top, today.
  Tests: web 178, server 152.
Pushed on the owner's "Да выкладывай": the site's deploy succeeded; its new script has «Nothing on this day.» and no
«The rest of the month».

**2026-12-14, one message window for every message** (on the site, 1078eed; web and server; the owner's decision and
Claude's choices in `docs/decisions.md`). The owner, with a screenshot of the payment request's list: "Использовать
этот экран для отправки любого сообщения… Добавить сверху окно ввода такое же по сути как в таске. С кнопкой
структурировать и кнопку выбора языка". Agreed in pictures ("Da"). Built:
- `components/message-window.tsx`: `askMessage()` and `MessageWindowHost` (in `app/_layout.tsx`, with the other
  hosts). The text on top (🎤 as in the task); «✨ Структурировать» and «🌐 Перевести ▾» once there is text; then
  «Как отправить?» with the ways, each sending right from its tap. Closing with the user's own words asks first.
- `lib/message-ways.ts` (tested): the ways on a phone and a computer, their links, the language list (the client's
  marked), `isReady` (the ready text untouched: «Перевести» makes it again, no AI) and `wouldLose`.
- `lib/remind.ts`: `sendReminder`, `sendPaymentRequest` (`shown` stops the button's spinner) and the new `sendText`
  open the window; `remake` makes the ready text in another language. «Сообщение» in the task (whom first, when two
  people) and on a client's page (`ContactBar`'s `onText`) opens it.
- The server: `POST /api/ai/message` (`ai.tidy_message`) and `POST /api/ai/message/translate`
  (`ai.translate_message`: the whole message; already in that language → as it is; the wrong alphabet → once more,
  then 503), both through the AI gate, tested with the fake AI.
- `components/toast.tsx`: `top: true` puts a note at the top of the screen (the window's notes).
- Checked in the demo (phone 390, 375 and 320, computer, the dark look; the demo server got fake answers for the two
  new AI routes): «Запросить оплату» (Spanish) → Русский → «Отменить» → WhatsApp with the Spanish text; «Сообщение»:
  typed in Russian → «Структурировать» → English → «Отмена» asks → «Вернуться к тексту» → «Другое…» with the English
  text; «Напомнить» in the task and on «Деньги»; a client's page; two people in a task (the right one's number, email
  and language). The old flows: the task's «Структурировать текст» (its note at the bottom as before), «Счёт» →
  «Отправить» (the PDF window). Tests: web 184, server 154.
Pushed on the owner's "Da": both deploys succeeded; the site's new script has «Translate into which language?»,
and the server answers `/api/ai/message` and `/api/ai/message/translate` (401 without a sign-in, not 404).

**2026-12-14, the PDF's total on one line** (on the site, 3abcbd6; the server only). The owner, with an
estimate's PDF from the site, the sum split as "$4,900.0" over "0", so «ESTIMATED TOTAL» stood next to "0": "Как
минимум меня подводит то что Тотал 0" ("как минимум": ask what else bothers them in that PDF). In 14 pt bold the
site's font (DejaVu, wider than the PC's Arial) didn't fit the 1.2 in column. Now the sums' column is 2.2 in, and the
total's size goes down if it still doesn't fit (`one_line_size` in `invoice_pdf.py`). Tested with DejaVu up to
$987,654,321.98 (`tests/test_pdf.py`; it failed on the old code), and seen in the demo's PDF window. Tests: server
155.
Pushed on the owner's "Да": the server's deploy succeeded.

**2026-12-14, no button hidden for something missing** (committed, not on the site yet; the web only). The owner:
"вместо того, чтобы прятать кнопки… надо решение предлагать… окошко… не заполнено описание и сумма, вы можете это
заполнить здесь кратко, либо отредактировать документ… Не надо прятать никаких кнопок", then "2 кнопки… ввести данные
и отправить… А вторая отредактировать документы". Approved in pictures ("Давай"); `docs/decisions.md` has the rules.
- «📤 Отправить» and «✍️ Подпись» over the saved estimate and invoice show with no lines too; in the sheet editor
  «📄 Отправить PDF» and «✍️ Подпись» are never grey for it.
- A tap with the words or the sum missing (📤, ✍️, 💵) opens the window (`components/fill-window.tsx`, its rules in
  `lib/fill-needs.ts`): what is missing, the fields («Что сделать» with 🎤, «Сумма ($)», or a price for each line with
  none), the button tapped (it goes on with what was typed) and «✏️ Изменить счёт / смету / задачу».
- 💵 with no client works now («Здравствуйте!», no name). A sheet emptied by hand gets the task's line back for
  the PDF.
- Seen in the demo (Russian, 390 / 320 / a computer / dark): the invoice with nothing → the window → red fields →
  typed → saved and the PDF window; the estimate's lines with no prices → «Не заполнены цены» → one price → $80 and
  the PDF; «✏️ Изменить смету» → the sheet editor; 💵 with no client and no amount → saved → «Hello!» and «Другое…»;
  «✏️ Изменить задачу» → the blocks at «Деньги»; 💵 in the blocks → the amount waits for «Сохранить». The old flows
  open at once (💵 with an amount, 📤 and ✍️ with lines). Tests: web 189.

## What the owner must do
1. ~~**Update the database once**~~ (done 2026-12-09): Supabase → SQL Editor → paste ALL of `server/schema.sql` → Run.
   - It adds the new `entries` table.
   - It deletes nothing, and the old tables stay as they are. It is safe to run again.
   - Until it is run, the site's calendar shows an error.
2. **Test step 2 on the phone** (no database update needed):
   - Open an entry → Estimate: the task is the first line. Add a line in Goods: the tax rate field shows.
   - 📄 Send PDF: the preview is in the client's language; Send opens the phone's share window.
   - 👁 In my language: what the client reads, in Russian.
   - ✍️ Signature: the client signs (the window is in the client's language).
3. **Test step 3 on the phone** (no database update needed):
   - Open an entry → Смета → tap 🎤 at the top and say the work with prices ("поменял смеситель 150, смеситель
     купил за 80"): the lines go into the blocks.
   - Say work without prices: the list "ИИ понял так", then "Вставить с ценами ИИ" (grey prices) or "Вставить без
     цен".
4. **Test "Заполнить из…" on the phone** (no database update needed):
   - Клиенты → ＋ (a new client) → "Заполнить из… ▾" at the top.
   - 🖼 Фото или картинка → take a photo of a business card (or pick a screenshot). The first time the reader
     downloads (a few seconds). Tap the name, then the address lines; the phone and the email find their rows by
     themselves → "Применить" → check the fields → Сохранить.
   - 📄 PDF-файл → any invoice or estimate PDF.
   - 📇 Контакты телефона → on the iPhone: first save a contact as a file (Контакты → the person → Поделиться →
     Сохранить в «Файлы»), then pick that file.
5. **Test on the site, on the phone** (https://polyglot-invoice.onrender.com):
   - ＋ New entry: pick or add a client, write what was done, the amount, then ⏳ Waiting for payment (or ✓ Paid).
     Go back: it is on the calendar.
   - Money: the entry is in "Clients owe me". Try 📨 Remind (Messages opens with the text) and ✓ Paid (and Undo).
   - Expenses: ＋ Add an expense → 📷 Take a photo of a receipt (the AI fills the amount, store and date).
   - A client's page: what they owe, Call / Text / Route, the history.
   - ⚙️ (top right on the calendar): the app's language, the business info, and "How clients pay you" (it goes into
     reminders).

6. **Test the task screen on the phone** (no database update needed):
   - Open a task: the blocks Куда ехать · Когда · Что сделать · Деньги · Вложения. The status is the colored button
     at the top right: tap it, pick ✓ Оплачено, it turns green (then Сохранить запись).
   - Вложения (at the bottom) → 📎 Добавить фото или файл → Фото (take one or pick one), then 📄 PDF-файл. Tap
     Сохранить запись and open the task again: they are there. A tap on the photo opens it big; ✕ removes it
     (Отменить in the note).
7. **Test the AI's prices on the phone** (on the site now):
   - Смета or Счёт → 🎤 → say work without prices ("замена унитаза и покраска стен").
   - The list "ИИ понял так" shows each job with the AI's range; then tap "Вставить с ценами ИИ".
   - Each line gets a price that isn't round ($80–400 → $132), with "ИИ: $80–400" under it.
8. **Test "✨ Структурировать текст" on the phone** (on the site now):
   - A task → Что сделать → 🎤 → say a messy note with a trade word said unclearly → ✨ Структурировать текст.
   - One job a line; the words the AI isn't sure of are yellow. Tap one: its variants show under the text as chips
     (the keyboard must not cover them). Tap a chip, or erase the word and type: the yellow goes.
   - Смета → 🎤 → ✨ Разложить по строкам: a word it isn't sure of is asked about under its line.
9. **Test that a change shows everywhere at once** (after it is pushed):
   - Деньги → ✓ Оплачено on a debt → Календарь: the bar shows ✓ at once; Клиенты: what they owe is less.
   - Календарь → a task → the status at the top → ✓ Оплачено → Сохранить запись: back in the Calendar it is ✓ at
     once.
10. **Test the calendar's Day / Week / Month and the filter** (on the site after the push):
   - Under the calendar: Неделя → the week of the chosen day, by day; tap another day → its week. Месяц → the whole
     month. День → as before.
   - «Требует внимания» → only what is not closed (also in the calendar's bars); «Закрытые» → paid and no charge;
     tap the same chip again → everything.
11. **Test "＋ Добавить расход" on the phone** (on the site now):
   - Расходы → ＋ Добавить расход → the list. 📷 Сфоткать чек: the camera opens, and the photo is read into the form.
     Then 🖼 Выбрать из фото, 📄 Выбрать файл (PDF), and ✏️ Ввести вручную (the empty form). Отмена closes the list.
12. **Test the Money tab** (on the site now):
   - Деньги → ЗА ПЕРИОД: ПОЛУЧЕНО (what clients paid), ПОТРАЧЕНО (the receipts), ЗАРАБОТАНО (the difference).
   - «Мне должны» is folded: the sum, how many clients, how many late. Tap it: the debts with 📨 Напомнить and
     ✓ Оплачено; tap "Скрыть" to fold. No «Напомнить всем».
   - 📨 Напомнить → the list: SMS, WhatsApp (and Email if the client has one) open with the number and the text;
     "Другое…" → the share window (Telegram…) with the text. A client with two late debts: one message for both.
27. **Test the buttons with something missing** (after the push):
   - A task with no description and no amount → «Счёт» → «📤 Отправить»: the window «Не заполнено: описание и сумма».
     Tap «📤 Отправить» empty: the fields turn red. Fill them, tap again: the PDF window, and the invoice has them.
   - A task with no amount → 💵 «Запросить оплату»: «Не заполнена сумма»; or «✏️ Изменить задачу» → «Деньги».
   - An estimate with lines and no prices → «✍️ Подпись»: a price for each line; or «✏️ Изменить смету».
26. **Test the message window** (on the site now):
   - A task with a client and an amount → 💵 «Запросить оплату»: the window with the ready text. Change a word, or
     say something with 🎤.
   - «🌐 Перевести» → another language: the text is made again in it; «Отменить» in the note at the top brings it
     back. Then SMS or WhatsApp: the text there is the one in the window.
   - 💬 «Сообщение» → say a message in Russian → «✨ Структурировать» → «🌐 Перевести» → English → send.
   - «Напомнить» on «Деньги», and «Сообщение» on a client's page: the same window.
   - Close the window with your own words in it: it asks «Закрыть, не отправив?».
25. **Test the calendar's list in date order** (on the site now):
   - Календарь: the list goes from the 1st, in order. Today's week has an orange frame in the calendar and in the
     list («Неделя: 13–19 декабря»); today inside it is orange with «●».
   - Tap a day (say 8): the list comes up to it, and its week's row stays on top, framed. Tap another day in that
     row: the list comes to it.
   - Scroll up: the whole month again; tap a day in another week.
   - Open a task from the list, then «‹ Назад»: the list is where it was.
24. **Test the estimate and the invoice as a document** (on the site now):
   - A saved task → «Смета»: like the paper (№, the business, «Кому», the lines, «Итого», «Подпись клиента»); the
     round buttons over it.
   - ✍️ Подпись → the client signs → the document says «✓ Подписал(а)…». 📤 Отправить → the PDF window.
   - «Счёт»: «Оплатить до» (red when late) and 💵 Запросить оплату / 📨 Напомнить over it.
   - «✏️ Изменить» → the lines to change → «Сохранить»: the document again.
23. **Test the task as a document** (on the site now):
   - Open a saved task: the sheet, the round buttons over it, «Вложения» under it; «✏️ Изменить» at the bottom.
   - «✏️ Изменить» → the blocks → change something → «Сохранить»: the sheet again, with the change.
   - On the sheet: the status → «Оплачено»: saved at once; «Отменить» in the note brings it back.
   - 📎 on the sheet: the photo goes up at once. ✕ on it, and 🗑 on the open photo, ask «Удалить эту фотографию?».
   - A task with a second client (Куда ехать): 📞 asks whom to call.
22. **Test the tabs and the calendar's list** (on the site now):
   - Календарь: no «День | Неделя | Месяц» (the list itself changed again: item 25).
   - Choose «Требует внимания» and another month, scroll down, open Клиенты and come back: this month, today, no
     filter, the top of the page.
   - The same on Клиенты (the search, the chips), Деньги (the period, «Мне должны» folded) and Расходы (the period).
   - A task opened from the calendar, then «‹ Назад»: the day and the filter stay.
21. **Test «🌐 Язык PDF» in the PDF window** (on the site now):
   - A task with a client → «Смета» → «📄 Отправить PDF»: the PDF in English; under it «🌐 Язык PDF  English ▾» and
     «📤 Отправить».
   - Tap the row → choose the client's language (marked «Язык клиента»): the PDF is made again in it. «📤 Отправить».
   - The sheet has no «На моём языке» any more.
20. **Test Settings** (on the site now): ⚙️ → only the headings; a tap opens a block, another tap folds it.
19. **Test «📄 Создать отчёт» and ⚙️** (on the site now):
   - Деньги → «📄 Создать отчёт» at the bottom → tick what goes in, set «С» / «По» → PDF: «✓ Отчёт готов» →
     «📤 Отправить или сохранить» → e.g. Mail or «Сохранить в Файлы». Try Excel and CSV too.
   - ⚙️ at the top right of every tab opens the settings.
18. **Test «Оплатить до»** (on the site now):
   - A task → «Деньги» → «Оплатить до» shows with every status; with no day it says «Выбрать дату».
   - Tap it: the iPhone's calendar opens. Choose a day: it is written out («Пятница, 25 декабря»). Сохранить.
   - Change the status (even to «Запланировано»): the day stays. A late debt shows it in red.
17. **Test the latest changes** (on the site now):
   - Clients: the chips «Ожидаю оплаты $…», «Оплата просрочена $…», «Запланировано» filter the list; the search
     field is as tall as in Claude's picture.
   - Calendar → «To check» → a passed job: «📅 Запланировано ▾» → choose → saved, «Отменить» brings it back. A late
     debt: «Просрочено с … ▾» → «Оплачено».
   - Open the site after 15 minutes unused (the server sleeps): «Loading…» shows until the calendar fills.
16. **Test the address and the new address question** (on the site now):
   - A new task → «Выбрать клиента» → someone → «Изменить» → another: the address is the new client's, even if you
     typed one first.
   - «＋ Добавить, к кому едем» → someone → ✕ Убрать: the address is the payer's again.
   - Type a new address → Сохранить → «Добавить новый адрес клиенту?» → «Добавить»: it is on the client's page.
15. **Test «💵 Запросить оплату» and the reminder** (on the site now; in a new task too):
   - A task with a client and an amount → status «Жду оплату» → «Деньги» → «💵 Запросить оплату» → SMS / WhatsApp
     open with the message (the work, «Стоимость работ», «Пожалуйста, оплатите до…», how to pay). For a client with
     another language the whole message is in that language.
   - Деньги → «Мне должны» → «📨 Напомнить»: the gentler text.
14. **Test «Куда ехать»** (on the site now; the database update is done: the owner ran the two lines 2026-12-14):
   - A task with a client → «Куда ехать» → «＋ Добавить, к кому едем» → pick someone: their address is chosen, their
     phone shows with Позвонить / Сообщение, ✕ Убрать takes them off. Сохранить.
   - The person's page: the task with "через <who pays>"; their «Должен сейчас» doesn't count it. The payer's page:
     the task with "👤 <the person>".
13. **Test the main buttons at the bottom** (on the site now):
   - Календарь, Клиенты, Расходы, a client's page: the orange button at the bottom, above the tabs, always in view.
   - A task: the status at the bottom left, «Сохранить» next to it; a tap on the status opens its list as before.
     Fixed 2026-12-14 after the owner's look (on the site now): the status fills the row and
     «Сохранить» keeps one width, so «Paid» no longer shrinks to the left edge.
   - Tap a field (the search in Клиенты, «Что сделать» in a task): the bar goes away (in a task, a small «Готово»).

## What carries over from the old app
- Clients, the business info, the signature and expenses carry over (the same tables).
- The old jobs, tasks, estimates and invoices (table `items`) do NOT show in the new app. They stay in the database,
  untouched. If the owner wants some of them, Claude can export them to a spreadsheet and carry the chosen ones over
  (ask first; it reads the owner's real data).
- The old iPhone app (`mobile/`) does not work with the new server.

## Next
0. Ask the owner to push the buttons with something missing (item 27; committed, not on the site yet). The owner's
   look at an estimate's PDF (the total in one line; on the site, 3abcbd6), their test of item 26 (the
   message window; on the site, 1078eed), then of items 25 (the calendar's list in date order, the week framed and
   pinned; on the site, ba51b6d), 24 (the estimate and the invoice as a document; on the site, 7c9b8ef), 23 (the task
   as a document; on the site, 980694a), then of items 22 (every tab opens fresh; the calendar's list: the week, then
   the month; on the site, c7ab83f), 21 («🌐 Язык PDF» in the PDF window; on the site, bfa7c57), 20 (Settings folded;
   on the site, 83d7bd4), 19 («📄 Создать отчёт», ⚙️; a82f7e0), 18 («Оплатить до»), 17 and 16; ask how a card with no
   address felt (the owner: "посмотрю, разберемся").
   The owner's test on the iPhone of items 15 («💵 Запросить оплату», the gentler reminder), 14 («Куда ехать»), 13
   (the main buttons at the bottom, the status filling the row) and 12 (the Money tab: Получено / Заработано, «Мне
   должны» folds, «Напомнить» with the list: does Messages / WhatsApp / the share window open with the text?).
   - 2026-12-14, all on the site (472b3a9): the second client in a task (step c of `docs/PLAN.md`; the owner ran the
     SQL first), the status filling the bottom row, and «💵 Запросить оплату» with the gentler reminder. The owner:
     "Все супер", then reworded the request (no «Работа выполнена»; «Стоимость работ»; «Пожалуйста, оплатите
     до…»); done, shown, and pushed on the owner's "Да".
   - Done 2026-12-13 (item 13): the main button of every screen in one place. The owner: "«Новая запись»…
     в самом низу… их хрен найдешь… чтобы они располагались плюс-минус в одном и том же месте на каждом экране…
     но… еще и удобно" (their example: where the task's status is, top right). Claude offered: a wide orange button
     pinned at the bottom above the tabs, always in view (Календарь «＋ Новая запись», Клиенты «＋ Новый клиент»,
     Расходы «＋ Добавить расход»; the forms already have «Сохранить…» there), or the top right. The owner: the status
     is "очень важная кнопка", so with the others; worried about the space with the keyboard: "убираем ее на этот
     период… Можно, может быть, попробовать".
   - The owner saw the try's pictures: "Супер" (see the status section).
   The owner's test on the site: items 11 ("＋ Добавить расход", the camera from the list on the iPhone), 10 (the
   calendar's Day / Week / Month and filter) and 9 (a change shows everywhere at once), then 8 (✨ Структурировать
   текст, the chips on a real phone's keyboard) and 6 (the status at the top, Вложения). If the owner still wants
   "с даты по дату", the quarter or the year in the calendar (their first message), ask how before building.
   The owner's test on the site: from "＋ Добавить расход", try 🖼, 📄 and "✏️ Ввести вручную" (→ "📎 Добавить
   чек").
   - Done 2026-12-13: the owner's new scan of the Lowe's receipt on the site read $302.57, Lowe's, Dec 11, 2026, and
     "Red oak square trim, hardware cloth, screws, construction adhesive, return grille, paint and countersink set"
     (right). Most likely the bigger model read it (in the tests the mini one never named the hardware cloth); the
     server's log would say "AI receipt failed (gpt-5.4)" if it had fallen back.
   - The receipt date fix and the photo card's buttons are on the site: the owner's new scan of the Lowe's receipt
     read Dec 11, 2026 (right). Still to try: "Заменить чек" (photo, gallery, PDF) and "Сохранить / Поделиться".
   - The Lowe's receipt saved as Nov 26 stays as it is: the owner changes its date by hand. If the new scan is saved
     too, $302.57 counts twice (the "already saved" check looks 3 days around): the owner keeps only one.
   - The owner's test of the keyboard fix on the iPhone (on the site): tap "What to do" in a task, a field on
     Estimate and on Invoice: each stays above the keyboard, with "Done" just over it.
   - The owner doesn't like the Money screen as a whole (2026-12-12, a screenshot with "SPENT $0" circled): "Не
     нравится мне этот раздел в целом. Но пока не придумал что делать. Какую информацию и где отображать как
     называть". 2026-12-13: the first point is done (Получено / Потрачено / Заработано, item 12); the owner spoke of
     "пару моментов", so ask for the other. "Spent" = the receipts from Expenses dated in the period (their December
     receipt was $0 there because it was saved as Nov 26: the date bug, fixed the same day). Also seen: "This month"
     lists a Nov 30 job, because Received counts by the day paid. Change nothing else on this screen before the owner
     says what.
   - The owner's screenshot shows the app in English, in Chrome on the iPhone (not the home-screen app).
   - The owner's test of "✨ Tidy up" (on the site): a task → say or type "What to do" → ✨ Tidy up (and Undo);
     Estimate → type the work → ✨ Put into lines; 🎤 there now writes the words into the field first.
   - The owner's test of "the tabs open at once" (on the site): open the site, wait for the calendar, then tap
     Клиенты, Деньги, Расходы (each should show at once). Also the owner's test of the AI's prices (item 7 above).
   - The owner's pick from the screen review (the 5 suggestions above). Build only what they choose, one at a time.
1. Promised next (2026-12-14): «📤 Отправить» of an estimate or invoice through the same message window: the
   letter's text on top, the PDF going with it (on a phone through the share window: SMS and WhatsApp links can't
   carry a file). Show the owner a picture first.
   The owner's test of the task blocks and of 📎 photos and PDFs, then step c (📎 → Куда ехать).
   - Still open: the owner's test results for steps 2 and 3 and for "Fill in from…".
2. Step 4 (one invoice for several jobs) when the owner says go.
   - The owner's Stage 2 (messages, templates, Active / Inactive clients; SPEC.md §6) comes after the base: PLAN
     steps 7–10. Not started.
3. To ask the owner later (one at a time):
   - the site's name (the browser tab and the phone's home screen) is still "Polyglot Invoice" (`web/app.json`,
     `web/public/manifest.json`). Should it become "Блокнот мастера" / "Handyman's Notebook"?
   - should invoice numbers continue the owner's own numbering (typed once), instead of starting at INV-0001?
4. **Decided 2026-12-14: the language of the estimate / invoice PDF.** The owner's open question, then "Да, пусть
   будет строчка язык PDF. По умолчанию английский выбран": built (the status, «🌐 Язык PDF»; item 21). If the owner
   later wants the PDF in two languages, or the choice remembered for a client, ask first.

## How to run it on the PC
- **Server:** `cd C:\polyglot-invoice\server`, then
  `venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 8000`.
  - Don't use `--reload`: on Windows it gets stuck. Restart the server after changing server code.
  - The keys are in `server/.env`.
- **Web:** `cd C:\polyglot-invoice\web`, then `npm run web`, and open http://localhost:8082. The server's address is
  `EXPO_PUBLIC_API_URL` in `web/.env.local`.
- **A demo without the real database** (how Claude checked the screens on 2026-12-09):
  - Run uvicorn with `main.db` and `auth.db` replaced by the tests' `FakeDB` (`server/tests/test_api.py`), plus a few
    sample rows, and `auth.current_user` overridden.
  - Export the site with `EXPO_PUBLIC_API_URL` pointing to it (`npx expo export --platform web --output-dir …`).
  - Serve the folder so that unknown paths get `index.html`.
  - Open it in headless Edge (Chrome DevTools Protocol) for screenshots.
  - The scripts were in the session's scratchpad, not in the repo.
