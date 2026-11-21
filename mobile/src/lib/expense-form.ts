// 🧾 The expense form (step 8, §6c): the categories, reading a typed amount, and what is still missing.
// No "@/" imports: tested with plain Node (expense-form.test.ts).

/** Same list as the server (ai.EXPENSE_CATEGORIES): the AI picks one of these. */
export const EXPENSE_CATEGORIES = [
  'Materials',
  'Tools',
  'Gas and vehicle',
  'Phone and internet',
  'Advertising',
  'Insurance',
  'Office and supplies',
  'Meals',
  'Other',
] as const;

/** "$86.43", "86,43", "1,234.50" → 86.43 / 1234.5; null when it isn't a sum of money. */
export function parseMoney(text: string): number | null {
  let s = text.replace(/[$\s]/g, '');
  if (!s) return null;
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.'); // 86,43 = 86.43
  else s = s.replace(/,/g, ''); // 1,234.50
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= 10_000_000 ? Math.round(n * 100) / 100 : null;
}

/** "86.43" for the field (no trailing ".00" noise: 86 → "86"). */
export const moneyText = (n: number) => (n ? String(Math.round(n * 100) / 100) : '');

/** The one thing a save needs: an amount. */
export function expenseProblem(amountText: string): 'amount' | null {
  return parseMoney(amountText) === null ? 'amount' : null;
}
