// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { barHeight, pushLevel } from './voice-level.ts';

test('voice wave: silence is a low bar, speech grows, loud is full', () => {
  assert.equal(barHeight(-160), 0.08);
  assert.equal(barHeight(undefined), 0.08);
  assert.equal(barHeight(Number.NEGATIVE_INFINITY), 0.08);
  assert.ok(barHeight(-30) > barHeight(-45));
  assert.equal(barHeight(0), 1);
  assert.equal(barHeight(5), 1);
});

test('voice wave: the newest level on the right, a fixed number of bars', () => {
  assert.deepEqual(pushLevel([0.1, 0.2], 0.3, 3), [0.1, 0.2, 0.3]);
  assert.deepEqual(pushLevel([0.1, 0.2, 0.3], 0.4, 3), [0.2, 0.3, 0.4]);
});
