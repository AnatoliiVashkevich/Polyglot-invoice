// Money screen filters. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { filterMoney, toggleFilter } from './money-filter.ts';

const pay = { type: 'payment', id: 'p' };
const exp = { type: 'expense', id: 'e', client_id: null };
const forAnn = { type: 'expense', id: 'a', client_id: 'ann' };
const owe = { type: 'waiting', id: 'w' };

test('Received = payments, General / Client expenses apart, Waiting = who owes, All = payments and expenses', () => {
  assert.deepEqual(filterMoney([pay, exp, forAnn], [owe], 'all'), [pay, exp, forAnn]);
  assert.deepEqual(filterMoney([pay, exp, forAnn], [owe], 'received'), [pay]);
  assert.deepEqual(filterMoney([pay, exp, forAnn], [owe], 'general'), [exp]);
  assert.deepEqual(filterMoney([pay, exp, forAnn], [owe], 'clients'), [forAnn]);
  assert.deepEqual(filterMoney([pay, exp, forAnn], [owe], 'waiting'), [owe]);
});

test('tapping the same number again shows everything', () => {
  assert.equal(toggleFilter('all', 'received'), 'received');
  assert.equal(toggleFilter('received', 'received'), 'all');
  assert.equal(toggleFilter('received', 'waiting'), 'waiting');
});
