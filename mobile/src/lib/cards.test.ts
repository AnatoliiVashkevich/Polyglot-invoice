// Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cardKey, LINE_KINDS, savedNote, suggestCards, type Card } from './cards.ts';

const CARDS: Card[] = [
  { id: '1', kind: 'work', name: 'Door installation', price: 300 },
  { id: '2', kind: 'product', name: 'Custom oak door', price: 150 },
  { id: '3', kind: 'work', name: 'Faucet install', price: 120 },
];

test('three line kinds, each with a hint; only Product says the tax is added', () => {
  assert.deepEqual(LINE_KINDS.map((k) => k.kind), ['work', 'material', 'product']);
  assert.ok(LINE_KINDS.every((k) => k.hint.length > 10));
  assert.match(LINE_KINDS[2].hint, /tax is added/);
});

test('typing suggests cards: starts-with first, then contains, at least 2 letters', () => {
  assert.deepEqual(suggestCards(CARDS, 'd'), []);
  assert.deepEqual(suggestCards(CARDS, 'do').map((c) => c.id), ['1', '2']);
  assert.deepEqual(suggestCards(CARDS, '  INSTALL').map((c) => c.id), ['1', '3']);
  assert.deepEqual(suggestCards(CARDS, 'door', 1).map((c) => c.id), ['1']);
});

test('a line that already is the card gets no suggestion', () => {
  assert.deepEqual(suggestCards(CARDS, 'door  Installation'), []);
  assert.equal(cardKey('  Door  installation '), 'door installation');
});

test('the note after Create names the new cards', () => {
  assert.equal(savedNote([]), '');
  assert.equal(savedNote([{ name: 'Door' }]), 'Saved to your products and services: Door');
  assert.equal(savedNote(['A', 'B', 'C', 'D', 'E'].map((name) => ({ name }))), 'Saved to your products and services: A, B, C +2');
});
