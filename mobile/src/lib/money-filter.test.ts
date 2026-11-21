// Money screen filters. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { filterMoney, toggleFilter } from './money-filter.ts';

const pay = { type: 'payment', id: 'p' };
const exp = { type: 'expense', id: 'e' };
const owe = { type: 'waiting', id: 'w' };

test('Received shows payments, Expenses shows expenses, Waiting shows who owes, all shows payments and expenses', () => {
  assert.deepEqual(filterMoney([pay, exp], [owe], 'all'), [pay, exp]);
  assert.deepEqual(filterMoney([pay, exp], [owe], 'received'), [pay]);
  assert.deepEqual(filterMoney([pay, exp], [owe], 'expenses'), [exp]);
  assert.deepEqual(filterMoney([pay, exp], [owe], 'waiting'), [owe]);
});

test('tapping the same number again shows everything', () => {
  assert.equal(toggleFilter('all', 'received'), 'received');
  assert.equal(toggleFilter('received', 'received'), 'all');
  assert.equal(toggleFilter('received', 'waiting'), 'waiting');
});
