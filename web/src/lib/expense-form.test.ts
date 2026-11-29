// 🧾 The expense form. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EXPENSE_CATEGORIES, expenseProblem, moneyText, parseMoney } from './expense-form.ts';

test('an amount typed in any usual way', () => {
  assert.equal(parseMoney('86.43'), 86.43);
  assert.equal(parseMoney('$86.43'), 86.43);
  assert.equal(parseMoney(' 86,43 '), 86.43);
  assert.equal(parseMoney('1,234.50'), 1234.5);
  assert.equal(parseMoney('20'), 20);
});

test('not an amount: empty, zero, words, too many cents, too big', () => {
  for (const bad of ['', '0', 'abc', '12.345', '-5', '20000000']) assert.equal(parseMoney(bad), null, bad);
});

test('the field text and what a save still needs', () => {
  assert.equal(moneyText(86.43), '86.43');
  assert.equal(moneyText(86), '86');
  assert.equal(moneyText(0), '');
  assert.equal(expenseProblem(''), 'amount');
  assert.equal(expenseProblem('12'), null);
});

test('the same categories as the server, Other last', () => {
  assert.equal(EXPENSE_CATEGORIES[0], 'Materials');
  assert.equal(EXPENSE_CATEGORIES.at(-1), 'Other');
});
