// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { liveUrl, soundLevel, speechHints, toPcm16, withSaid } from './pcm.ts';

test('live voice: 48 kHz floats become 24 kHz 16-bit numbers (pairs averaged, edges clipped)', () => {
  const out = toPcm16(new Float32Array([1, 1, -1, -1, 0.5, 0, 2, 2]), 48000);
  assert.deepEqual(Array.from(out), [32767, -32768, Math.round(0.25 * 32767), 32767]);
  assert.equal(toPcm16(new Float32Array(4410), 44100).length, 2400); // 0.1 s at any rate → 0.1 s at 24 kHz
  assert.equal(toPcm16(new Float32Array(3), 24000).length, 3);
});

test('live voice: the sound level, the server address, the words added to what was typed', () => {
  assert.equal(soundLevel(new Float32Array()), 0);
  assert.equal(soundLevel(new Float32Array([0, 0])), 0);
  assert.equal(soundLevel(new Float32Array([0.5, -0.5])), 1);
  assert.equal(liveUrl('https://polyglot-invoice-server.onrender.com/'), 'wss://polyglot-invoice-server.onrender.com/api/ai/voice-live');
  assert.equal(liveUrl('http://192.168.1.5:8000'), 'ws://192.168.1.5:8000/api/ai/voice-live');
  assert.equal(withSaid(' дверь, ', ' ещё диван '), 'дверь, ещё диван');
  assert.equal(withSaid('', 'диван'), 'диван');
});

test('live voice: every app language is expected, the screen language first (an English screen, Russian speech)', () => {
  assert.deepEqual(speechHints('en'), ['en', 'ru', 'uk', 'es', 'pt']);
  assert.deepEqual(speechHints('ru'), ['ru', 'en', 'uk', 'es', 'pt']);
  assert.deepEqual(speechHints('xx'), ['en', 'ru', 'uk', 'es', 'pt']);
});
