// Money screen filters. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { filterMoney, filterParam, toggleFilter } from './money-filter.ts';

const pay = { type: 'payment', id: 'p', date: '2026-11-05' };
const exp = { type: 'expense', id: 'e', client_id: null, date: '2026-11-07' };
const forAnn = { type: 'expense', id: 'a', client_id: 'ann', date: '2026-11-06' };
const owe = { type: 'waiting', id: 'w', date: '2026-11-01' };

test('Received = payments, General / Client expenses apart, Waiting = who owes, All = payments and expenses', () => {
  const all = [exp, forAnn, pay];
  assert.deepEqual(filterMoney(all, [owe], []), all);
  assert.deepEqual(filterMoney(all, [owe], ['received']), [pay]);
  assert.deepEqual(filterMoney(all, [owe], ['general']), [exp]);
  assert.deepEqual(filterMoney(all, [owe], ['clients']), [forAnn]);
  assert.deepEqual(filterMoney(all, [owe], ['waiting']), [owe]);
});

test('several filters at once = their rows together, newest first (owner, 2026-11-20)', () => {
  const all = [exp, forAnn, pay];
  assert.deepEqual(filterMoney(all, [owe], ['general', 'clients']), [exp, forAnn]);
  assert.deepEqual(filterMoney(all, [owe], ['received', 'waiting']), [pay, owe]);
  assert.deepEqual(filterMoney(all, [owe], ['received', 'general', 'waiting']), [exp, pay, owe]);
});

test('tapping a chip turns only that one on or off; the report gets the same choice', () => {
  assert.deepEqual(toggleFilter([], 'received'), ['received']);
  assert.deepEqual(toggleFilter(['received'], 'waiting'), ['received', 'waiting']);
  assert.deepEqual(toggleFilter(['received', 'waiting'], 'received'), ['waiting']);
  assert.equal(filterParam([]), 'all');
  assert.equal(filterParam(['received', 'waiting']), 'received,waiting');
});
