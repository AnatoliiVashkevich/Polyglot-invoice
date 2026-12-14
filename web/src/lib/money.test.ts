import assert from 'node:assert/strict';
import { test } from 'node:test';

import { earnedFrom, money, sum } from './money.ts';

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

test('earned is what came in minus what was spent, in cents', () => {
  assert.equal(earnedFrom(1200, 300.5), 899.5);
  assert.equal(earnedFrom(150, 86.43), 63.57);
  assert.equal(earnedFrom(0.3, 0.1), 0.2); // not 0.19999999999999998
  assert.equal(earnedFrom('100', '250.25'), -150.25); // more spent than came in
  assert.equal(money(earnedFrom(100, 250.25)), '-$150.25');
  assert.equal(earnedFrom(undefined, null), 0);
});
