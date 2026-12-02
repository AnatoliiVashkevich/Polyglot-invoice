// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keepScreenOn, letScreenSleep } from './wake-lock.ts';

test('screen on while recording: asked once, let go after; no wake lock in the browser = nothing breaks', async () => {
  const seen: string[] = [];
  const fake = {
    wakeLock: {
      request: async (type: string) => {
        seen.push(`take ${type}`);
        return { released: false, release: async () => void seen.push('release') };
      },
    },
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: fake, configurable: true });
  try {
    keepScreenOn();
    keepScreenOn(); // the tap and the recording both ask at once: still one lock
    await new Promise((r) => setTimeout(r, 0));
    letScreenSleep();
    assert.deepEqual(seen, ['take screen', 'release']);

    seen.length = 0;
    keepScreenOn();
    letScreenSleep(); // stopped before the browser answered: the late lock is let go too
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(seen, ['take screen', 'release']);

    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
    keepScreenOn();
    letScreenSleep();
  } finally {
    if (old) Object.defineProperty(globalThis, 'navigator', old);
  }
});
