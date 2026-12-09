import assert from 'node:assert/strict';
import { test } from 'node:test';

import { money, sum } from './money.ts';

test('dollars with cents only when there are any', () => {
  assert.equal(money(1250), '$1,250');
  assert.equal(money(764.5), '$764.50');
  assert.equal(money('86.43'), '$86.43');
  assert.equal(money(null), '$0');
  assert.equal(money(0.1 + 0.2), '$0.30');
});

test('sums add up in cents', () => {
  assert.equal(sum([0.1, 0.2]), 0.3);
  assert.equal(sum(['19.99', 0.01, undefined]), 20);
  assert.equal(sum([]), 0);
});
