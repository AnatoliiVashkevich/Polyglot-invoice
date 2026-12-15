// ✏️ A button tapped with something missing (owner, 2026-12-14): no button is hidden or greyed out for it; a window
// says what is missing, takes it right there and goes on, or opens the place to change it ("вместо того, чтобы прятать
// кнопки… надо решение предлагать… окошко… не заполнено описание и сумма, вы можете это заполнить здесь кратко, либо
// отредактировать документ… Не надо прятать никаких кнопок"; then "2 кнопки… ввести данные и отправить… А вторая
// отредактировать документы. Сразу перенаправление на экран на нужный"). The rules of components/fill-window.tsx.
// No "@/" imports: tested with plain Node (fill-needs.test.ts).
import { parseAmount } from './entry-rules.ts';
import { MAX_PRICE } from './invoice-math.ts';
import { draftOf, hasContent, lineAmount, parsePrice, type EditLine } from './sheet.ts';

/** A line of the sheet with no price: the window asks for its price (for one), by the line's words. */
export type PriceAsk = { key: string; text: string; qty: string };

/** What the button still needs. text: the job's words; amount: the task's amount (no sheet yet); prices: the
 *  sheet's lines with no price, when nothing on the sheet costs anything yet. */
export type Needs = { text: boolean; amount: boolean; prices: PriceAsk[] };

/** The entry as it is on the screen. lines: the sheet; null = none yet (the task is its first line). */
export type Job = { description: string; amount: string; lines: EditLine[] | null };

/** The window's answers: the job's words, the amount, and a price for each line asked (by the line's key). */
export type Filled = { text: string; amount: string; prices: Record<string, string> };

/** The sheet's work (a discount line, none made by the app now, is not work). */
const workOf = (lines: EditLine[] | null) => (lines ?? []).filter((l) => hasContent(l) && l.kind !== 'discount');

/** The words: the sheet's lines once it has work, else the task's «Что сделать» (its first line on the sheet). */
function wordsMissing(job: Job): boolean {
  const work = workOf(job.lines);
  return work.length ? !work.some((l) => l.text.trim()) : !job.description.trim();
}

/** The sum: the sheet's total once it has work (each line with no price is asked), else the task's amount. */
function sumMissing(job: Job): Pick<Needs, 'amount' | 'prices'> {
  const work = workOf(job.lines);
  if (!work.length) return { amount: !((parseAmount(job.amount) ?? 0) > 0), prices: [] };
  if (work.some((l) => lineAmount(l) > 0)) return { amount: false, prices: [] };
  const unpriced = work.filter((l) => !(parsePrice(l.price) > 0));
  return { amount: false, prices: unpriced.map((l) => ({ key: l.key, text: l.text.trim(), qty: l.qty.trim() || '1' })) };
}

/** 📤 Отправить (the PDF) and ✍️ Подпись: what the job is and what it costs. free: «Без оплаты», so no sum. */
export function docNeeds(job: Job, free: boolean): Needs {
  return { text: wordsMissing(job), ...(free ? { amount: false, prices: [] } : sumMissing(job)) };
}

/** 💵 Запросить оплату: what it costs (with no words, the message names the job by its day). */
export function payNeeds(job: Job): Needs {
  return { text: false, ...sumMissing(job) };
}

export const needsNothing = (n: Needs) => !n.text && !n.amount && !n.prices.length;

/** The window's title, by what is missing: «Не заполнено: описание и сумма», «Не заполнена сумма»… */
export function needsKind(n: Needs): 'text-sum' | 'text' | 'amount' | 'price' | 'prices' {
  const sum = n.amount || n.prices.length > 0;
  if (n.text) return sum ? 'text-sum' : 'text';
  return n.prices.length > 1 ? 'prices' : n.prices.length ? 'price' : 'amount';
}

const MAX_AMOUNT = 10_000_000; // the task's amount, as the server takes it (server/main.py)

const goodPrice = (text: string) => {
  const p = parsePrice(text);
  return p > 0 && p <= MAX_PRICE;
};
const goodAmount = (text: string) => {
  const a = parseAmount(text) ?? 0;
  return a > 0 && a <= MAX_AMOUNT;
};

/** The fields still wrong when the main button is tapped (they turn red; the window stays). The words and the
 *  amount must be there; of the prices asked one is enough (a line may be included for free), and none typed wrong. */
export function fillProblems(n: Needs, f: Filled): { text: boolean; amount: boolean; prices: string[] } {
  const typed = n.prices.filter((p) => (f.prices[p.key] ?? '').trim());
  const wrong = typed.filter((p) => !goodPrice(f.prices[p.key])).map((p) => p.key);
  const none = n.prices.length > 0 && !typed.length;
  return {
    text: n.text && !f.text.trim(),
    amount: n.amount && !goodAmount(f.amount),
    prices: none ? n.prices.map((p) => p.key) : wrong,
  };
}

export const fillOk = (p: ReturnType<typeof fillProblems>) => !p.text && !p.amount && !p.prices.length;

/** No answers: nothing was missing (applyFill still puts back the task's line on a sheet emptied by hand). */
export const NO_ANSWERS: Filled = { text: '', amount: '', prices: {} };

/** The answers put into the entry. No sheet yet: they are the task's words and amount, and the sheet shows them as
 *  its first line again. A sheet: each price goes into its line, and the words into the first line with none. A
 *  description the user typed is kept (autoDesc off). */
export function applyFill(job: Job, n: Needs, f: Filled): Job & { autoDesc?: boolean } {
  const work = workOf(job.lines);
  if (!work.length) {
    const description = n.text ? f.text.trim() : job.description;
    const amount = n.amount ? f.amount.trim() : job.amount;
    const kept = (job.lines ?? []).filter(hasContent); // a discount line stays, after the task's line
    return {
      description,
      amount,
      lines: kept.length ? [...draftOf(description, amount), ...kept] : null,
      ...(n.text ? { autoDesc: false } : {}),
    };
  }
  const first = n.text ? work.find((l) => !l.text.trim())?.key : undefined;
  const lines = (job.lines ?? []).map((l) => {
    const price = (f.prices[l.key] ?? '').trim();
    return { ...l, ...(price ? { price } : {}), ...(l.key === first ? { text: f.text.trim() } : {}) };
  });
  return { ...job, lines };
}
