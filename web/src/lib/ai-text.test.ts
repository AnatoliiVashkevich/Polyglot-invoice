// 🎤 writes the words into the field, ✨ Tidy up changes it only when the AI brings something new.
// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addSaid, tidied } from './ai-text.ts';

test('🎤 the words said go after the text already there, with one space', () => {
  assert.equal(addSaid('', 'поменять смеситель'), 'поменять смеситель');
  assert.equal(addSaid('   ', 'paint the door'), 'paint the door');
  assert.equal(addSaid('fix the faucet  ', 'paint the door'), 'fix the faucet paint the door');
  assert.equal(addSaid('- Поменять смеситель\n', 'и дверь'), '- Поменять смеситель и дверь');
});

test('✨ the tidy text takes the place of the words only when it is new', () => {
  assert.equal(tidied('ну короче дверь покрасить', '  Покрасить дверь.  '), 'Покрасить дверь.');
  assert.equal(tidied('Покрасить дверь.', ' Покрасить дверь. '), null); // already tidy: nothing changes
  assert.equal(tidied('дверь покрасить', ''), null); // nothing came back: the words stay
});
