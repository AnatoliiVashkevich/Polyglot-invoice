// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DESKTOP_MIN, isDesktop } from './layout.ts';

test('web: a phone gets the iPhone look, a computer the desktop look', () => {
  assert.equal(isDesktop(390), false); // iPhone
  assert.equal(isDesktop(820), false); // iPad standing, or a narrow window
  assert.equal(isDesktop(DESKTOP_MIN), true);
  assert.equal(isDesktop(1920), true);
});
