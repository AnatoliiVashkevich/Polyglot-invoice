// 💲 Fill in prices: picking an order and making the lines (owner, 2026-12-02). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobRange, jobTotal, linesFromPicks, middle, pickedExtras, pickKey, rangeText, replaceRows, startPicks, toggle, type PriceJob } from './price-pick.ts';

const tv: PriceJob = {
  title: 'Повесить телевизор',
  groups: [
    { name: 'Размер', pick: 'one', options: [{ label: 'до 32"', low: 80, high: 130 }, { label: '40–55"', low: 100, high: 180 }, { label: '85"+', low: 250, high: 400 }] },
    { name: 'Кронштейн', pick: 'one', options: [{ label: 'неподвижный', low: 0, high: 0 }, { label: 'поворотный', low: 30, high: 80 }] },
    { name: 'Ещё', pick: 'many', options: [{ label: 'Провода в стену', low: 100, high: 200 }, { label: 'Саундбар', low: 40, high: 90 }] },
  ],
};
const unknown: PriceJob = { title: 'Починить антикварные часы', groups: [] };

test('the middle of a range, to $5', () => {
  assert.equal(middle(100, 180), 140);
  assert.equal(middle(80, 130), 105);
  assert.equal(middle(0, 0), 0);
  assert.equal(rangeText(100, 180), '$100–180');
  assert.equal(rangeText(0, 0), '$0');
});

test('the closed line: the main work from the smallest to the biggest', () => {
  assert.deepEqual(jobRange(tv), { low: 80, high: 400 });
  assert.equal(jobRange(unknown), null);
});

test('to start: the most common option of each one-choice group, at its LOW price', () => {
  const p = startPicks([tv, unknown]);
  assert.deepEqual(p, { [pickKey(0, 0, 0)]: '80', [pickKey(0, 1, 0)]: '0' });
});

test('a one-choice group keeps one option; related works add up', () => {
  let p = startPicks([tv]);
  p = toggle(p, [tv], 0, 0, 1); // 40–55"
  p = toggle(p, [tv], 0, 1, 1); // swivel
  p = toggle(p, [tv], 0, 2, 0); // wires
  assert.equal(pickKey(0, 0, 0) in p, false);
  assert.equal(p[pickKey(0, 0, 1)], '100'); // the low end; he raises it if he wants
  assert.equal(jobTotal(p, 0), 100 + 30 + 100);
  assert.deepEqual(pickedExtras(tv, p, 0), ['Провода в стену']);
  p = toggle(p, [tv], 0, 2, 0); // wires again: off
  assert.deepEqual(pickedExtras(tv, p, 0), []);
});

test('his own price wins; empty or wrong text counts as 0', () => {
  const p = { [pickKey(0, 0, 1)]: '$150', [pickKey(0, 2, 1)]: 'abc' };
  assert.equal(jobTotal(p, 0), 150);
});

test('apply: the job line names the picks, related works are their own lines', () => {
  let p = startPicks([tv, unknown]);
  p = toggle(p, [tv], 0, 0, 1);
  p = { ...p, [pickKey(0, 0, 1)]: '150' }; // he typed his price
  p = toggle(p, [tv], 0, 2, 0);
  assert.deepEqual(linesFromPicks([tv, unknown], p), [
    { text: 'Повесить телевизор, 40–55"', qty: 1, price: 150, kind: 'work' }, // the fixed mount adds nothing: not named
    { text: 'Провода в стену', qty: 1, price: 100, kind: 'work' },
  ]);
  p = toggle(p, [tv], 0, 1, 1); // swivel
  assert.equal(linesFromPicks([tv], p)[0].text, 'Повесить телевизор, 40–55", поворотный');
  assert.equal(linesFromPicks([tv], p)[0].price, 150 + 30);
});

test('a job with nothing picked gives no line', () => {
  assert.deepEqual(linesFromPicks([tv], {}), []);
});

test('apply on the lines screen: the priced lines replace the sent ones, in their place', () => {
  const row = (key: string, text: string, price = '') => ({ key, text, price });
  const rows = [row('a', 'Кронштейн', '49'), row('b', 'повесить ТВ'), row('c', ''), row('d', 'собрать диван'), row('e', 'Шурупы', '5')];
  const made = [row('x', 'Повесить телевизор, 40–55"', '140'), row('y', 'Сборка дивана', '120')];
  assert.deepEqual(replaceRows(rows, ['b', 'd'], made).map((r) => r.key), ['a', 'x', 'y', 'e']);
  assert.deepEqual(replaceRows([row('a', 'x', '1')], [], made).map((r) => r.key), ['a', 'x', 'y']);
});
