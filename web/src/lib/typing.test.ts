// While the phone's keyboard is open, the bar at the bottom shows only "Done". Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isTypingField, stopTyping } from './typing.ts';

test('the keyboard is open while a field you type in (or a date, a time) has the focus', () => {
  assert.equal(isTypingField({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTypingField({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(isTypingField({ tagName: 'input', type: 'tel' }), true);
  assert.equal(isTypingField({ tagName: 'INPUT' }), true); // no type = text
  assert.equal(isTypingField({ tagName: 'INPUT', type: 'date' }), true); // a picker over the screen on a phone
  assert.equal(isTypingField({ tagName: 'INPUT', type: 'time' }), true);
  assert.equal(isTypingField({ tagName: 'DIV', isContentEditable: true }), true);
});

test('a button, a file window or nothing in focus: no keyboard', () => {
  assert.equal(isTypingField({ tagName: 'INPUT', type: 'file' }), false);
  assert.equal(isTypingField({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(isTypingField({ tagName: 'DIV' }), false);
  assert.equal(isTypingField({ tagName: 'BODY' }), false);
  assert.equal(isTypingField(null), false);
});

test('"Done" takes the focus away from the field; with nothing in focus it does nothing', () => {
  let blurred = 0;
  stopTyping({ activeElement: { blur: () => blurred++ } });
  assert.equal(blurred, 1);
  stopTyping({ activeElement: null });
  stopTyping(undefined);
  assert.equal(blurred, 1);
});
