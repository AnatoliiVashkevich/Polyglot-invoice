// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { badPrice, emptyRow, linesFromRows, rowsFromTask, TASK_KINDS, titleFromRows } from './task-lines.ts';

test('web task: lines with or without a price are saved; empty rows are not', () => {
  const rows = [
    { ...emptyRow(), text: ' Mount TV ', price: '120' },
    { ...emptyRow(), text: 'Hide the cables', qty: '', price: '' }, // no price: fine on a task
    { ...emptyRow(), text: '   ' },
    { ...emptyRow(), text: 'TV wall mount', kind: 'product' as const, price: '49.99', cost: 28 },
  ];
  assert.deepEqual(linesFromRows(rows), [
    { text: 'Mount TV', qty: 1, price: 120, kind: 'work' },
    { text: 'Hide the cables', qty: 1, price: 0, kind: 'work' },
    { text: 'TV wall mount', qty: 1, price: 49.99, kind: 'product', cost: 28 },
  ]);
  assert.equal(titleFromRows(rows), 'Mount TV, Hide the cables, TV wall mount');
});

test('web task: a saved task opens with its lines; an older one with its title as a line', () => {
  const rows = rowsFromTask([{ text: 'Mount TV', qty: 1, price: 120, kind: 'work' }, { text: 'Look', qty: 1, price: 0, kind: 'work' }], 'x');
  assert.deepEqual(rows.map((r) => [r.text, r.price]), [['Mount TV', '120'], ['Look', '']]);
  assert.deepEqual(rowsFromTask([], 'Fix the fence').map((r) => r.text), ['Fix the fence']);
  assert.deepEqual(rowsFromTask(undefined, '').map((r) => r.text), ['']);
});

test('web task: only a typed price that is not a number blocks Next', () => {
  assert.equal(badPrice([{ ...emptyRow(), text: 'A', price: '' }]), false);
  assert.equal(badPrice([{ ...emptyRow(), text: 'A', price: 'abc' }]), true);
  assert.equal(badPrice([{ ...emptyRow(), text: '', price: 'abc' }]), false);
});

test('web task: the kinds are worded for a job to do: "to buy", and no sales tax words', () => {
  assert.deepEqual(TASK_KINDS.map((k) => k.kind), ['work', 'material', 'product']); // the same kinds as the invoice
  assert.equal(TASK_KINDS[1].label, 'To buy for the job');
  assert.ok(TASK_KINDS.every((k) => !/tax/i.test(k.hint)));
});

test('task lines: a line not done when the job was finished stays not done after editing other lines', () => {
  const rows = rowsFromTask([{ text: 'Tile', qty: 1, price: 800, kind: 'work' }, { text: 'Vanity', qty: 1, price: 300, kind: 'work', done: false }], '');
  assert.equal(rows[1].notDone, true);
  assert.equal(rows[0].notDone, undefined);
  const back = linesFromRows(rows);
  assert.equal(back[1].done, false);
  assert.equal('done' in back[0], false);
});
