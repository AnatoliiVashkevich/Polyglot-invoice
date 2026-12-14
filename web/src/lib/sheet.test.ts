// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aiRange, blockSum, describeSheet, docBlocks, draftOf, fromEdit, lineAmount, parsePrice, parseQty, parseRate, sheetLines, sheetProblem, sheetTotals, toEdit, jobSite, withPrice, type EditLine } from './sheet.ts';

const line = (text: string, qty: string, price: string, kind: EditLine['kind'] = 'work', key = text): EditLine => ({ key, text, qty, price, kind });

test('the sheet: quantities, prices and the tax rate as typed', () => {
  assert.equal(parseQty(''), 1);
  assert.equal(parseQty('2'), 2);
  assert.equal(parseQty('1,5'), 1.5);
  assert.ok(Number.isNaN(parseQty('two')));
  assert.equal(parsePrice(''), 0);
  assert.equal(parsePrice('$1,250.50'), 1250.5);
  assert.equal(parsePrice('86,43'), 86.43);
  assert.ok(Number.isNaN(parsePrice('12$a')));
  assert.equal(parseRate(''), null);
  assert.equal(parseRate('7,5 %'), 7.5);
  assert.ok(Number.isNaN(parseRate('45')));
});

test('the sheet: empty lines are not saved, a line keeps its translations, a bad number is found', () => {
  const tr = { es: { src: 'Покраска', text: 'Pintura', v: 4 } };
  const lines = [{ ...line('Покраска', '2', '100'), tr }, line('', '1', ''), line('', '1', '40', 'material', 'm')];
  assert.deepEqual(sheetLines(lines), [
    { text: 'Покраска', qty: 2, price: 100, kind: 'work', tr },
    { text: '', qty: 1, price: 40, kind: 'material' },
  ]);
  assert.deepEqual(sheetLines(null), []);
  assert.equal(sheetProblem(lines), null);
  assert.deepEqual(sheetProblem([line('Door', 'x', '5')]), { key: 'Door', field: 'qty' });
  assert.deepEqual(sheetProblem([line('Door', '1', '2000000')]), { key: 'Door', field: 'price' });
  assert.deepEqual(fromEdit(toEdit({ text: 'Door', qty: 1.5, price: 33.33, kind: 'product' }, 'k')), { text: 'Door', qty: 1.5, price: 33.33, kind: 'product' });
});

test('the sheet: the totals count the tax on Goods only, and each block has its sum', () => {
  const lines = [line('Door installation', '1', '650'), line('Hinges', '1', '150', 'material'), line('Smart lock', '1', '200', 'product')];
  assert.deepEqual(sheetTotals(lines, '7'), { subtotal: 1000, discount: 0, tax: 14, total: 1014 });
  assert.equal(sheetTotals(lines, '').tax, 0);
  assert.equal(sheetTotals([line('Tile', '3', '0.10')], '').total, 0.3);
  assert.equal(lineAmount(line('Tile', '2.5', '40')), 100);
  assert.equal(lineAmount(line('Tile', 'two', '40')), 0);
  assert.equal(blockSum(lines, 'material'), 150);
});

test('the sheet: with no lines yet, the task is its first line', () => {
  assert.deepEqual(draftOf('Fix the faucet ', '150'), [{ key: 'task', text: 'Fix the faucet', qty: '1', price: '150', kind: 'work' }]);
  assert.deepEqual(draftOf('', '80.5'), [{ key: 'task', text: '', qty: '1', price: '80.5', kind: 'work' }]);
  assert.deepEqual(draftOf('Call first', ''), [{ key: 'task', text: 'Call first', qty: '1', price: '', kind: 'work' }]);
  assert.deepEqual(draftOf('  ', ''), []);
});

test('the sheet: a price from the AI stays marked (grey) until the user types the price', () => {
  const ai = toEdit({ text: 'Sink installation', qty: 1, price: 225, kind: 'work', ai_price: true }, 'k');
  assert.equal(ai.ai_price, true);
  assert.deepEqual(fromEdit(ai), { text: 'Sink installation', qty: 1, price: 225, kind: 'work', ai_price: true });
  const typed = withPrice(ai, '200');
  assert.equal('ai_price' in typed, false);
  assert.deepEqual(fromEdit(typed), { text: 'Sink installation', qty: 1, price: 200, kind: 'work' });
});

test('the sheet: the AI’s price range stays under the price, also after the user types a price of his own', () => {
  const ai = toEdit({ text: 'Sink installation', qty: 1, price: 175, kind: 'work', ai_price: true, ai_low: 150, ai_high: 300 }, 'k');
  assert.deepEqual(aiRange(ai), { low: 150, high: 300 });
  const typed = withPrice(ai, '200');
  assert.deepEqual(aiRange(typed), { low: 150, high: 300 });
  assert.deepEqual(fromEdit(typed), { text: 'Sink installation', qty: 1, price: 200, kind: 'work', ai_low: 150, ai_high: 300 });
  assert.equal(aiRange(line('Hinges', '2', '15', 'material')), null); // typed by hand: no range
  assert.equal(aiRange({ ai_low: 0, ai_high: 0 }), null);
});

test('the sheet: a task with no description gets the lines’ texts, block by block', () => {
  const lines = [line('Hinges', '2', '15', 'material'), line('Door installation', '1', '650'), line('', '1', ''), line('Smart lock', '1', '200', 'product')];
  assert.equal(describeSheet(lines), 'Door installation, Hinges, Smart lock');
  assert.equal(describeSheet(null), '');
  assert.equal(describeSheet([line('  ', '1', '40')]), '');
});

test('the sheet as a document: its blocks in order, only those with lines, each line with its sum', () => {
  const lines = sheetLines([line('Fan', '1', '120', 'product'), line('Install the fan', '2', '75.5'), line('Wire', '3', '4.10', 'material'), line('', '1', '', 'material')]);
  assert.deepEqual(
    docBlocks(lines).map((b) => [b.kind, b.lines.map((l) => [l.text, l.sum])]),
    [
      ['work', [['Install the fan', 151]]],
      ['material', [['Wire', 12.3]]],
      ['product', [['Fan', 120]]],
    ],
  );
  assert.deepEqual(docBlocks([]), []);
});

test('the document shows the job site only when it is not the client’s own address (as the PDF)', () => {
  assert.equal(jobSite('7 Oak Ave', '7 oak ave '), '');
  assert.equal(jobSite('5 Pine Ct', '7 Oak Ave'), '5 Pine Ct');
  assert.equal(jobSite(' 5 Pine Ct ', ''), '5 Pine Ct');
  assert.equal(jobSite('  ', '7 Oak Ave'), '');
});
