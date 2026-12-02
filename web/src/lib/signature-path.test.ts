// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { enoughInk, inkBox, type Point } from './signature-path.ts';

test('signature: only the inked part is kept, with a margin, never outside the pad', () => {
  const strokes: Point[][] = [[[50, 40], [120, 60]], [[130, 30], [200, 90]]];
  assert.deepEqual(inkBox(strokes, 400, 200), { x: 42, y: 22, w: 166, h: 76 });
  assert.deepEqual(inkBox([[[2, 3], [398, 199]]], 400, 200), { x: 0, y: 0, w: 400, h: 200 });
  assert.equal(inkBox([], 400, 200), null);
});

test('signature: a tap or a tiny dash is not a signature', () => {
  assert.equal(enoughInk([]), false);
  assert.equal(enoughInk([[[10, 10]]]), false);
  assert.equal(enoughInk([[[10, 10], [20, 10]]]), false);
  assert.equal(enoughInk([[[10, 10], [60, 10]], [[60, 10], [60, 40]]]), true);
});
