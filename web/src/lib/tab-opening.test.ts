// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { onTabOpening, openTab, tookTabOpening } from './tab-opening.ts';

test('a tab opened from the tab bar: its filters reset at once, and it goes to the top once it shows', () => {
  let resets = 0;
  const stop = onTabOpening('money', () => resets++);
  openTab('money');
  assert.equal(resets, 1);
  assert.equal(tookTabOpening('money'), true);
  assert.equal(tookTabOpening('money'), false); // only once: coming back from a task later keeps the page
  assert.equal(tookTabOpening('clients'), false); // not opened from the tab bar
  stop();
  openTab('money'); // its screen is gone: it starts fresh anyway
  assert.equal(resets, 1);
  assert.equal(tookTabOpening('money'), true);
});
