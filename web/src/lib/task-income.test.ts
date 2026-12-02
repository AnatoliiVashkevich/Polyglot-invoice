// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amountOf, incomeLines, pricedTotal, unlinkedInvoices } from './task-income.ts';

const done = [
  { text: 'Tile the floor', qty: 1, price: 800 },
  { text: 'Install the vanity', qty: 1, price: 300 },
];

test('task income: How much? starts with the priced work; nothing priced = empty', () => {
  assert.equal(pricedTotal(done), 1100);
  assert.equal(pricedTotal([{ text: 'Fix the door', qty: 1, price: 0 }]), 0);
  assert.equal(pricedTotal([{ text: 'Hours', qty: 2.5, price: 40 }]), 100);
});

test('task income: the quiet invoice keeps the work lines when the amount matches, else one line', () => {
  assert.deepEqual(incomeLines(done, 1100, 'Bathroom').map((l) => l.text), ['Tile the floor', 'Install the vanity']);
  assert.deepEqual(incomeLines(done, 1000, 'Bathroom'), [{ text: 'Tile the floor, Install the vanity', qty: 1, price: 1000, kind: 'work' }]);
  assert.deepEqual(incomeLines([], 150, 'Fix the door'), [{ text: 'Fix the door', qty: 1, price: 150, kind: 'work' }]);
});

test('task income: a typed amount', () => {
  assert.equal(amountOf('$1,100.50'), 1100.5);
  assert.equal(amountOf(' 300 '), 300);
  assert.equal(amountOf(''), null);
  assert.equal(amountOf('0'), null);
  assert.equal(amountOf('abc'), null);
});

test('task income: the client’s recent invoices not linked to a job yet, newest first', () => {
  const items = [
    { id: 'i1', kind: 'invoice', from_item_id: null, total: 1100, date: '2026-11-28' },
    { id: 'i2', kind: 'invoice', from_item_id: 't9', total: 1100, date: '2026-12-01' }, // already part of a job
    { id: 'i3', kind: 'invoice', from_item_id: null, total: 300, date: '2026-12-02' },
    { id: 'i4', kind: 'invoice', from_item_id: null, total: 50, date: '2026-09-01' }, // too old
    { id: 'e1', kind: 'estimate', from_item_id: null, total: 50, date: '2026-12-02' },
  ];
  assert.deepEqual(unlinkedInvoices(items, '2026-12-03', 't1').map((i) => i.id), ['i3', 'i1']);
  assert.deepEqual(unlinkedInvoices(items, '2026-12-03', 't1', ['i3']).map((i) => i.id), ['i1']); // already this task's
});
