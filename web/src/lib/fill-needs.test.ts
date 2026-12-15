// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyFill, docNeeds, fillOk, fillProblems, needsKind, needsNothing, NO_ANSWERS, payNeeds } from './fill-needs.ts';
import type { EditLine } from './sheet.ts';

const line = (key: string, text: string, price: string, qty = '1', kind: EditLine['kind'] = 'work'): EditLine => ({ key, text, qty, price, kind });
const task = (description: string, amount: string, lines: EditLine[] | null = null) => ({ description, amount, lines });

test('a task with no sheet: 📤 and ✍️ need its words and its amount, 💵 only the amount', () => {
  assert.deepEqual(docNeeds(task('', ''), false), { text: true, amount: true, prices: [] });
  assert.equal(needsKind(docNeeds(task('', ''), false)), 'text-sum'); // «Не заполнено: описание и сумма»
  assert.deepEqual(docNeeds(task('Покраска забора', ''), false), { text: false, amount: true, prices: [] });
  assert.equal(needsKind(docNeeds(task('Покраска забора', ''), false)), 'amount');
  assert.deepEqual(docNeeds(task('', '350'), false), { text: true, amount: false, prices: [] });
  assert.equal(needsKind(docNeeds(task('  ', '350'), false)), 'text');
  assert.equal(needsNothing(docNeeds(task('Покраска забора', '$350'), false)), true);
  assert.equal(docNeeds(task('Покраска забора', '0'), false).amount, true);
  assert.equal(docNeeds(task('Покраска забора', 'abc'), false).amount, true); // can't be read: asked again
  assert.equal(needsNothing(docNeeds(task('Покраска забора', ''), true)), true); // «Без оплаты»: no sum
  assert.deepEqual(payNeeds(task('', '')), { text: false, amount: true, prices: [] }); // the day names the job
  assert.equal(needsNothing(payNeeds(task('', '350'))), true);
});

test('a sheet: the sum is its lines; with nothing priced, each line with no price is asked', () => {
  const fence = line('l0', 'Покраска забора', '');
  const lock = line('l1', 'Замена замка', '', '2');
  const none = docNeeds(task('Работы', '', [fence, lock]), false);
  assert.deepEqual(none, { text: false, amount: false, prices: [{ key: 'l0', text: 'Покраска забора', qty: '1' }, { key: 'l1', text: 'Замена замка', qty: '2' }] });
  assert.equal(needsKind(none), 'prices'); // «Не заполнены цены»
  assert.equal(needsKind(docNeeds(task('', '', [fence]), false)), 'price'); // «Не заполнена цена»
  // one line priced is enough: a line may be included for free
  assert.equal(needsNothing(docNeeds(task('', '', [fence, { ...lock, price: '80' }]), false)), true);
  assert.equal(needsNothing(payNeeds(task('', '', [fence, { ...lock, price: '80' }]))), true);
  // the task's own amount doesn't count once the sheet has work (the amount is the sheet's total)
  assert.equal(payNeeds(task('', '500', [fence])).prices.length, 1);
  // a sheet with prices and no words: the words are asked (they go into its first line)
  assert.deepEqual(docNeeds(task('Покраска', '', [line('l0', '', '250')]), false), { text: true, amount: false, prices: [] });
});

test('a sheet emptied by hand, or with only empty lines, is the task again', () => {
  assert.deepEqual(docNeeds(task('', '', []), false), { text: true, amount: true, prices: [] });
  assert.equal(needsNothing(docNeeds(task('Покраска забора', '350', [line('n1', ' ', '')]), false)), true);
});

test('the main button: the words and the amount must be there; of the prices one is enough, none typed wrong', () => {
  const both = docNeeds(task('', ''), false);
  assert.deepEqual(fillProblems(both, NO_ANSWERS), { text: true, amount: true, prices: [] });
  assert.equal(fillOk(fillProblems(both, { text: 'Покраска забора', amount: '$1,250.50', prices: {} })), true);
  assert.equal(fillProblems(both, { text: 'Покраска', amount: '0', prices: {} }).amount, true);
  assert.equal(fillProblems(both, { text: 'Покраска', amount: '12o', prices: {} }).amount, true);
  assert.equal(fillProblems(both, { text: 'Покраска', amount: '20000000', prices: {} }).amount, true); // over the server's limit
  const prices = docNeeds(task('', '', [line('l0', 'Покраска', ''), line('l1', 'Замок', '')]), false);
  assert.deepEqual(fillProblems(prices, NO_ANSWERS).prices, ['l0', 'l1']); // none typed: all red
  assert.equal(fillOk(fillProblems(prices, { ...NO_ANSWERS, prices: { l0: '250' } })), true);
  assert.deepEqual(fillProblems(prices, { ...NO_ANSWERS, prices: { l0: '250', l1: 'x' } }).prices, ['l1']);
  assert.deepEqual(fillProblems(prices, { ...NO_ANSWERS, prices: { l0: '2000000' } }).prices, ['l0']); // over the line's limit
});

test('the answers go into the entry: the task’s words and amount, or the sheet’s lines', () => {
  const job = task('', '');
  const got = applyFill(job, docNeeds(job, false), { text: ' Покраска забора ', amount: '350', prices: {} });
  assert.deepEqual(got, { description: 'Покраска забора', amount: '350', lines: null, autoDesc: false });
  // only the amount asked: the words stay as they were (and still follow the sheet)
  const words = task('Покраска забора', '');
  assert.deepEqual(applyFill(words, payNeeds(words), { ...NO_ANSWERS, amount: '350' }), { description: 'Покраска забора', amount: '350', lines: null });
  // a sheet: each price into its line; a line not typed keeps its own
  const sheet = task('Работы', '', [line('l0', 'Покраска', ''), line('l1', 'Замок', '', '2')]);
  const priced = applyFill(sheet, docNeeds(sheet, false), { ...NO_ANSWERS, prices: { l1: ' 40 ' } });
  assert.deepEqual(priced.lines?.map((l) => [l.key, l.price]), [['l0', ''], ['l1', '40']]);
  assert.equal(priced.description, 'Работы');
  // the words go into the sheet's first line with none
  const bare = task('', '', [line('l0', '', '250')]);
  assert.equal(applyFill(bare, docNeeds(bare, false), { ...NO_ANSWERS, text: 'Покраска' }).lines?.[0].text, 'Покраска');
  // a sheet emptied by hand shows the task as its first line again
  assert.equal(applyFill(task('Покраска', '350', []), docNeeds(task('Покраска', '350', []), false), NO_ANSWERS).lines, null);
});
