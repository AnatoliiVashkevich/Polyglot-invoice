# Plan: Блокнот мастера (the spec: `docs/SPEC.md`)

Each step is built, then the owner tests it on the site. Only then does the next step start. The owner may change the
order.

## Step 1: the notebook (built 2026-12-09, the owner tests it)
- **The entry card:** client (pick one, or add a new one quickly), address + 📍 Route, day and time, what was done
  (🎤 voice), the amount.
  - ⏳ Waiting for payment, with the due day: today / in a week / another day.
  - ✓ Paid.
  - "No charge (close without money)".
  - It saves by itself.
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

## Step 2: the Estimate and Invoice sheet + PDF
- Three blocks: Services, Materials for the client, Goods. Each block has ＋ for a new line, and the total updates.
- Numbers (EST-0001 / INV-0001), the client signs the estimate, "In my language" (check the translation),
  📄 Send PDF.
- Reuse: `server/invoice_pdf.py`, `numbering.py`, `doc_i18n.py`, `web/src/components/pdf-pages.tsx`,
  `send-window.tsx`, `signature-card.tsx`. The old `web/src/lib/pdf.ts` is in git history.

## Step 3: 🎤 AI on the sheet
- Voice in the master's language → the AI translates it into the client's language and puts the lines into the blocks.
- Prices said → they go into the lines. No prices → two buttons: "Insert with AI prices" (grey, can be edited) or
  "Insert without prices".

## Step 4: one invoice for several jobs
- At the bottom of the sheet: "＋ Add other unpaid jobs of this client" (check boxes). When that invoice is paid, all
  its jobs become paid.

## Step 5: export
- Money → for a period: Excel / PDF / CSV. Reuse `server/money_export.py`, `report_i18n.py`.

## Step 6: a small free AI chat
- A small icon. The user asks anything (how much paint, the area, a price range) without a job attached. The server
  part is there: `/api/ai/chat` (the free-talk mode).

## Later (not planned yet, ask the owner)
- The iPhone app, made again from `web/`.
- Carrying chosen old records (old jobs and invoices) over into the new app, if the owner wants that.
- A short user guide.
