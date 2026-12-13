// The room above a phone's keyboard: when the keyboard is open, and how far to scroll so the field is seen.
// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AROUND, KEYBOARD_MIN, keyboardHeight, partToSee, scrollToSee } from './keyboard.ts';

test('⌨️ the keyboard is the part of the page no longer seen; a browser bar or a zoom is not a keyboard', () => {
  assert.equal(keyboardHeight(844, 508, 1), 336); // an iPhone's keyboard
  assert.equal(keyboardHeight(844, 844, 1), 0); // no keyboard
  assert.equal(keyboardHeight(844, 790, 1), 0); // a browser's bar came, not a keyboard
  assert.equal(keyboardHeight(844, 422, 2), 0); // zoomed in with two fingers: nothing covers the page
  assert.equal(keyboardHeight(844, 844 - KEYBOARD_MIN, 1), KEYBOARD_MIN);
});

test('⌨️ the field you type in is scrolled into the room above the keyboard, as little as needed', () => {
  const area = { top: 100, bottom: 460 }; // between the tabs at the top and "Done" over the keyboard
  // under the keyboard: up until its bottom is 12 px above the room's end
  assert.equal(scrollToSee({ top: 677, bottom: 767 }, area, 12), 767 - 448);
  // seen already: the screen doesn't move
  assert.equal(scrollToSee({ top: 200, bottom: 290 }, area, 12), 0);
  // above the room: back down until its top is 12 px below the room's top
  assert.equal(scrollToSee({ top: 40, bottom: 130 }, area, 12), 40 - 112);
  // taller than the room: its top comes first
  assert.equal(scrollToSee({ top: 300, bottom: 900 }, area, 12), 300 - 112);
});

test('⌨️ a long text: the line that was tapped is kept in view, not the whole field', () => {
  const tall = { top: 300, bottom: 900 };
  assert.deepEqual(partToSee({ top: 677, bottom: 767 }, 336, 20), { top: 677, bottom: 767 }); // it fits: all of it
  assert.deepEqual(partToSee(tall, 336, 400), { top: 700 - AROUND, bottom: 700 + AROUND }); // the tapped line
  assert.deepEqual(partToSee(tall, 336), { top: 300, bottom: 300 + 2 * AROUND }); // not tapped: its first lines
  assert.deepEqual(partToSee(tall, 336, 598), { top: 858, bottom: 900 }); // the last line
});
