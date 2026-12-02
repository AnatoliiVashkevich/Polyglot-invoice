// Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { askTaxDefault, cardKey, cardLine, LINE_KINDS, ownPrice, savedNote, suggestCards, unitProfit, type Card } from './cards.ts';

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

test('a card with a description fills "Name, description"; then it is not suggested again', () => {
  const faucet: Card = { id: '9', kind: 'work', name: 'Faucet install', description: ' old one removed ', price: 120 };
  assert.equal(cardLine(faucet), 'Faucet install, old one removed');
  assert.equal(cardLine({ name: ' Door ' }), 'Door');
  assert.deepEqual(suggestCards([faucet], 'faucet install, old one removed'), []);
  assert.deepEqual(suggestCards([faucet], 'fauc').map((c) => c.id), ['9']);
});

test('a line that already is the card gets no suggestion', () => {
  assert.deepEqual(suggestCards(CARDS, 'door  Installation'), []);
  assert.equal(cardKey('  Door  installation '), 'door installation');
});

test('a changed sales tax % asks "make it the default?" once, only when it really differs', () => {
  assert.equal(askTaxDefault(8, 7, null), true);
  assert.equal(askTaxDefault(7, 7, null), false); // the same as Settings
  assert.equal(askTaxDefault(8, 7, 8), false); // already asked for 8
  assert.equal(askTaxDefault(0, 7, null), true); // no tax from now on is a choice too
  assert.equal(askTaxDefault(5, 0, null), true); // Settings had none
  assert.equal(askTaxDefault(45, 7, null), false); // not a valid %
  assert.equal(askTaxDefault(Number.NaN, 7, null), false);
});

test('a product card shows its profit for 1: sale price − purchase price', () => {
  assert.deepEqual(unitProfit(400, 250), { amount: 150, pct: 38 });
  assert.deepEqual(unitProfit(100, 120), { amount: -20, pct: -20 }); // sold below the purchase price
  assert.equal(unitProfit(400, 0), null);
  assert.equal(unitProfit(0, 250), null);
});

test('the note after Create names the new cards', () => {
  assert.equal(savedNote([]), '');
  assert.equal(savedNote([{ name: 'Door' }]), 'Saved to your products and services: Door');
  assert.equal(savedNote(['A', 'B', 'C', 'D', 'E'].map((name) => ({ name }))), 'Saved to your products and services: A, B, C +2');
});

test('💲 his own price for a line said without one: a Work card with that name and a price', () => {
  const cards: Card[] = [
    { id: '1', kind: 'work', name: 'TV mounting', description: '65"', price: 150 },
    { id: '2', kind: 'work', name: 'Lock change', price: 0 },
    { id: '3', kind: 'product', name: 'Shelf', price: 40 },
  ];
  assert.equal(ownPrice(cards, '  tv  Mounting '), 150);
  assert.equal(ownPrice(cards, 'TV mounting, 65"'), 150);
  assert.equal(ownPrice(cards, 'Lock change'), 0); // no price on the card
  assert.equal(ownPrice(cards, 'Shelf'), 0); // not work
  assert.equal(ownPrice(cards, 'Door repair'), 0);
});
