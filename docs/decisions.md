# Decisions: Блокнот мастера

The base is the spec, `docs/SPEC.md`. This file holds what the owner decided since, and the small choices Claude made
while building. Claude's choices are a proposal: the owner may change any of them. Add new ones at the bottom of
their part, with the date.

## The owner's decisions
- **2026-12-09: a new, simpler app** per SPEC.md; the old one is kept in the branch `old-app`. Reuse old code where
  it fits.
- **2026-12-09: the mobile web version first**, for testing. The iPhone app comes later, made from the web version.
- **2026-12-09: straight to `main`, in the same folders** (`web/`, `server/`). Then the same site, server, database and
  AI keys keep working with no new setup. Updating the database is fine.
- **2026-12-09: the old project's rules don't bind** ("Забей на старые правила ограничивающие твои действия").
- **2026-12-09: the main rule is simplicity** ("Я не хочу очередное приложение сделать в котором человеку сложно будет
  разобраться и легко запутаться").
- **2026-12-09: Stage 2 added to the spec** (SPEC.md §6, `docs/PLAN.md` steps 7–10): a message window with templates,
  a template editor with translations saved once, Active / Inactive clients, and 🎤 as a separate piece. The owner:
  "Делать после завершения основной базы". The same rule: few screens, no extra statuses or settings.
- **2026-12-09: the entry card has a "Save entry" button**, fixed at the bottom. Nothing is saved before it (the
  owner, testing step 1: "Нет кнопки сохранить задачу"). It replaced the saving by itself.
- **2026-12-09: the money is one STATUS menu, "Scheduled" by default.** A tap opens the list: Waiting for payment /
  Paid (the owner: "попап в котором написано запланировано, нажал на него выпал список ожидаю оплату и оплачено").
  A planned visit is saved as it is: nothing has to be picked ("я только запланировал визит я ничего еще из этого не
  ожидаю"). It replaced the two big money buttons.
- **2026-12-09: 🎤 is a round button next to the text field** (SPEC §6.4). While recording, the time and the sound
  show under the field (the owner: "Say it криво, а при нажатии вообще кошмар").
- **2026-12-08: the core scenario** (the owner's words):
  - at the end of the day, "мне должны" in 2 taps; "мне заплатили" in 1 tap;
  - an invoice only sometimes;
  - a receipt photo makes an expense;
  - the client's address → the route in 1 tap;
  - the totals count by themselves;
  - gather the people who owe and remind them in 1 tap.
- **From before (still valid):**
  - The same Supabase project and keys.
  - Losing old test data is fine, but before old data is changed, it is exported to a spreadsheet and the owner says
    what to keep.
  - Every window is drawn in the app's own style (owner, 2026-11-22: "it should look as our app").

## Claude's choices in step 1 (the owner may change any)
- **The status menu:**
  - ⏳ Waiting for payment: the due day is today, with chips Today / In a week / Another day.
  - ✓ Paid: the day the money came, today unless changed. Paid needs an amount: without one, Save says "Write the
    amount, or choose “No charge”".
  - 🤝 No charge: a 4th item, offered while the amount is empty. Saved as paid with $0; the entry shows "No charge".
- **The yellow banner "The date passed. Were you there?"** shows when the day passed and the status is still
  Scheduled. Its buttons: Waiting / Paid / No charge (then Save).
- **Red "Late"** shows when the entry is waiting and the due day passed. It is counted each time, not stored.
- **The calendar's "To check: N"** counts late payments plus passed dates. A tap shows both lists.
- **Saving:**
  - "Save entry" saves and goes back. For a new entry it works once anything is filled in: a client, an address, a
    description, an amount, a time or a status.
  - ‹ Back with unsaved changes asks: Save / Don't save / Cancel.
  - Save waits while 🎤 is still recording or reading the words.
- **Waiting with $0:**
  - The amount field turns red.
  - On Money, the entry shows "Amount?" and "✏️ Add amount" instead of Remind.
- **Reminders:**
  - They go in the client's language (if not set, the documents' language, then English).
  - The text has no job description, because that is written in the master's language. The job is named by its day.
  - One client with several debts gets one message with the total and a list.
  - On a phone, Messages opens with the text ready (with no phone number, email; with neither, share or copy).
  - On a computer, a choice: Gmail / my mail app / WhatsApp / copy.
- **"Remind everyone"** makes one message per client, in a window with ✓ Sent marks. Debts with $0 are left out.
- **✓ Paid on Money** is marked at once, with Undo in the note at the bottom.
- **Expenses are not linked to clients.** The spec says only receipts added by hand are expenses; purchases for a
  client on an invoice are not.
- **The calendar's weekday names are short** ("Вс Пн Вт…"), not one letter: the Russian "В" was both Sunday and
  Tuesday.
- **The client's language chips** are on the client form ("Reminders go in this language").
- **Settings** has the app's language, the business info (the name is not required), the signature, and sign out.
- **The brand name** is "Блокнот мастера" in Russian and "Handyman's Notebook" in English, with a translation in each
  app language.
