// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { audioFileName, fileNameOf } from './web-download.ts';

test('web: a browser recording gets the right file name for the AI', () => {
  assert.equal(audioFileName('audio/webm;codecs=opus'), 'voice.webm'); // Chrome
  assert.equal(audioFileName('audio/mp4'), 'voice.mp4'); // Safari, iPhone
  assert.equal(audioFileName(''), 'voice.webm');
});

test('web: the PDF keeps the file name the server gave it', () => {
  assert.equal(fileNameOf('inline; filename="EST-0001-EN.pdf"', 'x.pdf'), 'EST-0001-EN.pdf');
  assert.equal(fileNameOf(null, 'x.pdf'), 'x.pdf');
});
