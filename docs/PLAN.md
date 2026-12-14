# Plan: Блокнот мастера (the spec: `docs/SPEC.md`)

Each step is built, then the owner tests it on the site. Only then does the next step start. The owner may change the
order.

# Stage 1: the base (SPEC.md §1–5)

## Step 1: the notebook (built 2026-12-09; the owner's first test: the Save button, the Status menu, the 🎤)
- **The entry card:** client (pick one, or add a new one quickly), address + 📍 Route, day and time, what was done
  (a round 🎤 next to the field), the amount.
  - The Status menu, "Scheduled" by default: ⏳ Waiting for payment (pay by today / in a week / another day) ·
    ✓ Paid · No charge.
  - "Save entry" at the bottom; Back asks when something changed.
  - A yellow "The date passed. Were you there?" banner and a red "Late" banner with a Remind button.
  - The Estimate and Invoice tabs say "comes in the next step".
- **Calendar:** the month with colored marks, the day's list, ＋ New entry, and "To check: N" on top (late payments,
  passed dates).
- **Clients:** search, who owes. The client's page shows what they owe and what they paid, Call / Text / Route, the
  language, and the history.
- **Money:** "Clients owe me", late ones first, with 📨 Remind and ✓ Paid (Undo). "Remind everyone". Earned and Spent
  for a period, and the payments list.
- **Expenses:** 📷 Take a photo of a receipt (the AI reads it), ＋ Without a receipt, Spent for a period.
- **Settings (⚙️ on the calendar):** the app's language, the business info, the signature, sign out.
- Reminders go in the client's language (Messages on a phone; Gmail / mail / WhatsApp / copy on a computer).

## Step 2: the Estimate and Invoice sheet + PDF (built 2026-12-09; waiting for the owner's test)
- The Estimate and Invoice tabs show the same sheet with three blocks: Services · Purchases for the client · Goods.
  Each block has its lines and "＋ Add a line"; a line is what, how many × the price, its amount, and ✕ (Undo).
  The totals are under the blocks: the sales tax on Goods only.
- With no lines yet, the sheet shows the task (what to do, the amount) as its first line, so a simple job needs no
  typing again.
- Under the sheet: 📄 Send PDF (a preview, then Send) · 👁 In my language (what the client reads, translated back) ·
  ✍️ Signature (the client signs the estimate, in the client's language).
- Numbers EST-0001 / INV-0001, given by the first PDF of each kind. The PDF is in the client's language.
- Server: `GET /api/entries/{id}/pdf?doc=estimate|invoice[&check=<my language>]`.

## Step 3: 🎤 AI on the sheet (built 2026-12-09; waiting for the owner's test)
- A card on top of the sheet: "Say the work and prices" with a round 🎤. The AI puts the words into the blocks, in
  the words and language spoken; the PDF translates them for the client (step 2).
- Prices said → the lines go straight onto the sheet ("Lines added" with Undo).
- Work said without a price → "The AI understood it like this:" with the AI's usual price range, and two buttons:
  "Insert with AI prices" (grey on the sheet until the price is typed) or "Insert without prices".
- The AI's questions show in that list (an unclear word; "is this purchase already in the whole price?").
- Server: the existing `POST /api/ai/lines`; a line keeps `ai_price` (the grey mark).

## Next: the task screen in blocks and "📎 Добавить" (the owner, 2026-12-10; see `docs/decisions.md`)
Three small steps, each tested on the site:
- **a) The blocks** (built 2026-12-10; waiting for the owner's test). The new order, a white card with a bold heading
  for each: the client · Куда ехать · Когда (the day and the time big) · Что сделать · Деньги. The address buttons
  move into "Куда ехать". The same fields, in a clearer order.
- **b) 📎 Добавить → Фото and PDF-файл** (built 2026-12-10; waiting for the owner's test). The button is in "Что
  сделать". A photo shows as a small picture and a PDF as a row; a tap opens it, and ✕ removes it (Undo in the note).
  Like every field, the files wait for "Сохранить запись". Server: each task's files are in its own folder in the
  file storage (no new table, no SQL to run); deleting the task deletes them.
- **c) 📎 Добавить → Куда ехать** (built 2026-12-14, waiting for the database update and the owner's test; the button
  is in the «Куда ехать» block itself, since 📎 is only for photos and files now). Pick a client from the list (or
  add a new one). Their addresses come first in the row, with the main one chosen; their phone has Call / Text, plus
  Remove. The link shows in both clients' histories.

## Step 4: one invoice for several jobs
- At the bottom of the sheet: "＋ Add other unpaid jobs of this client" (check boxes). When that invoice is paid, all
  its jobs become paid.

## Step 5: export (built 2026-12-14; waiting for the owner's test)
- Money → «📄 Создать отчёт» (the main button at the bottom): ticks Доходы · Расходы · График работ · Клиенты, the
  period as two days, then PDF / Excel / CSV (`docs/decisions.md`). Server: `GET /api/report` (`app_report.py`; it
  takes the PDF fonts and the expense-type words of the old Money report; `money_export.py` is the old app's).

## Step 6: a small free AI chat
- A small icon. The user asks anything (how much paint, the area, a price range) without a job attached. The server
  part is there: `/api/ai/chat` (the free-talk mode).

# Stage 2: messages, templates, client filter (SPEC.md §6; the owner: after the base)

## Step 7: the message window
- "Написать" on the client's page and in the entry card.
- One screen:
  - template chips on top, with ⚙️ at the end;
  - the text field with a big 🎤;
  - "Поправить и перевести" (tidy up + translate into the client's language);
  - Send → SMS / WhatsApp / Telegram with the text filled in.
- Templates fill in [Имя] from the client's card, and [Сумма] / [Время] when the window was opened from an entry.

## Step 8: the template editor
- ⚙️ in the window, and Settings → Шаблоны. A list + "＋ Новый шаблон".
- The form: the chip's name, the text in the master's language, and [Имя] [Сумма] [Время] buttons that insert the tag.
- On save, the AI translates the template once into the client languages. The translations are stored (table
  `message_templates`, JSON `translations`), so a chip fills in at once, without the AI.

## Step 9: Active / Inactive clients
- One switch on top of the client list: Активные · Неактивные. No folders, no archiving by hand.
- Active = at least one entry in the last 6 months, or the client was added less than 6 months ago. It is counted each
  time, so a new entry brings a client back to Active by itself.

## Step 10: 🎤 as a separate piece
- 🎤 stays in the message window and in the entry / invoice card, as its own component next to the field. Typing (or
  the keyboard's own microphone) always works without it. The iPhone app will use the phone's own voice input later.

## To decide when Stage 2 is built (not now)
- Money → 📨 Remind writes its text by itself, in the client's language. Should it use the owner's "Напомнить об
  оплате" template instead?
- Telegram may not fill in the text for a chat picked by phone number: check how it works when building step 7.

# Later (not planned yet, ask the owner)
- The iPhone app, made again from `web/`.
- Carrying chosen old records (old jobs and invoices) over into the new app, if the owner wants that.
- A short user guide.
- A job over several days (the owner's idea, 2026-12-10): a start day and an end day in one task, so a long job
  needs no new task each day. Not now. The owner: a status like "В работе" next to paid / unpaid gets confusing.
