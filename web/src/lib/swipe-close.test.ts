// Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isPullDown, shouldClose } from './swipe-close.ts';

test('a window closes when pulled down far enough or flicked down', () => {
  assert.equal(shouldClose(120, 0.1), true); // pulled far
  assert.equal(shouldClose(40, 1.5), true); // a quick flick
  assert.equal(shouldClose(40, 0.2), false); // a little pull springs back
  assert.equal(shouldClose(10, 2), false); // too short to be a flick
});

test('only a downward drag moves the window', () => {
  assert.equal(isPullDown(2, 12), true);
  assert.equal(isPullDown(20, 12), false); // sideways
  assert.equal(isPullDown(0, -30), false); // up
  assert.equal(isPullDown(0, 3), false); // a tap
});
