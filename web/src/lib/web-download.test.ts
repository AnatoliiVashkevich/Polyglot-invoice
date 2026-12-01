// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { audioFileName } from './web-download.ts';

test('web: a browser recording gets the right file name for the AI', () => {
  assert.equal(audioFileName('audio/webm;codecs=opus'), 'voice.webm'); // Chrome
  assert.equal(audioFileName('audio/mp4'), 'voice.mp4'); // Safari, iPhone
  assert.equal(audioFileName(''), 'voice.webm');
});
