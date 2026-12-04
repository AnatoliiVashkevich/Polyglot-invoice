// Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addSaid, tidyDiffers } from './said-text.ts';

test('🎤 on a task or a note: the words said fill an empty box', () => {
  assert.equal(addSaid('', ' Mount the TV '), 'Mount the TV');
  assert.equal(addSaid('  ', 'Mount the TV'), 'Mount the TV');
});

test('🎤 again: the words go after the text already there, as a new sentence', () => {
  assert.equal(addSaid('Mount the TV', 'hide the cables'), 'Mount the TV. hide the cables');
  assert.equal(addSaid('Mount the TV.', 'Hide the cables'), 'Mount the TV. Hide the cables');
  assert.equal(addSaid('Call Mike, ', 'ask about the door'), 'Call Mike, ask about the door');
});

test('nothing heard: the text stays as it is', () => {
  assert.equal(addSaid('Mount the TV', '  '), 'Mount the TV');
});

test('a note: the tidy version is offered only when it differs', () => {
  assert.equal(tidyDiffers('ну купить клей', 'Купить клей.'), true);
  assert.equal(tidyDiffers('Купить клей. ', ' Купить клей.'), false);
  assert.equal(tidyDiffers('x', '  '), false);
});
