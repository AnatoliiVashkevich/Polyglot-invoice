// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aiPrice, needsLook, offersPrices, sheetFrom, type AiLine } from './voice-lines.ts';

test('🎤 on the sheet: prices said go straight in, in the words said', () => {
  const said: AiLine[] = [
    { text: 'Замена смесителя', qty: 1, price: 150, kind: 'work' },
    { text: 'Смеситель', qty: 1, price: 80, kind: 'material' },
    { text: 'Двустворчатая дверь, установка', qty: 2, price: 350, kind: 'work' },
  ];
  assert.equal(needsLook(said), false);
  assert.deepEqual(sheetFrom(said, {}, false), [
    { text: 'Замена смесителя', qty: 1, price: 150, kind: 'work' },
    { text: 'Смеситель', qty: 1, price: 80, kind: 'material' },
    { text: 'Двустворчатая дверь, установка', qty: 2, price: 350, kind: 'work' },
  ]);
});

test('🎤: work said without a price waits for the choice: with AI prices (marked) or without', () => {
  const lines: AiLine[] = [
    { text: 'Sink installation', qty: 1, price: 0, kind: 'work', market: { low: 150, high: 300 } },
    { text: 'P-trap', qty: 1, price: 0, kind: 'material' },
    { text: 'Door painting', qty: 2, price: 120, kind: 'work' },
  ];
  assert.equal(offersPrices(lines), true);
  assert.equal(needsLook(lines), true);
  assert.deepEqual(sheetFrom(lines, {}, true), [
    { text: 'Sink installation', qty: 1, price: 180, kind: 'work', ai_price: true },
    { text: 'P-trap', qty: 1, price: 0, kind: 'material' }, // no store prices from the AI
    { text: 'Door painting', qty: 2, price: 120, kind: 'work' }, // a price said stays
  ]);
  assert.deepEqual(sheetFrom(lines, {}, false)[0], { text: 'Sink installation', qty: 1, price: 0, kind: 'work' });
  // a range of 0 – 0 is no suggestion
  assert.equal(offersPrices([{ text: 'Odd job', qty: 1, price: 0, kind: 'work', market: { low: 0, high: 0 } }]), false);
});

test('🎤: the AI price is its low price + 20% of the range, rounded (the owner: the middle looked too high)', () => {
  assert.equal(aiPrice({ low: 150, high: 300 }), 180);
  assert.equal(aiPrice({ low: 100, high: 250 }), 130);
  assert.equal(aiPrice({ low: 80, high: 400 }), 145); // 144 → to $5
  assert.equal(aiPrice({ low: 120, high: 120 }), 120); // one price: that price
  assert.equal(aiPrice({ low: 3, high: 8 }), 4); // under $10: to a dollar
  assert.equal(aiPrice({ low: 0, high: 50 }), 10);
});

test('🎤: the AI’s questions are answered in the list; nothing changes until the user picks', () => {
  const lines: AiLine[] = [
    { text: 'Замена замка и доработка стола', qty: 1, price: 500, kind: 'work' },
    { text: 'Шурупы', qty: 1, price: 20, kind: 'material', question: 'Входят ли $20 за шурупы в $500?', suggestion: '', ask_included: true },
    { text: 'Шпак лёвка стен', qty: 1, price: 300, kind: 'work', question: 'Что вы имели в виду под «шпак лёвка»?', suggestion: 'Шпаклёвка стен' },
  ];
  assert.equal(needsLook(lines), true);
  assert.equal(offersPrices(lines), false); // one button: Insert
  assert.deepEqual(
    sheetFrom(lines, {}, false).map((l) => l.text),
    ['Замена замка и доработка стола', 'Шурупы', 'Шпак лёвка стен'],
  );
  assert.deepEqual(
    sheetFrom(lines, { 1: 'included', 2: 'suggestion' }, false).map((l) => l.text),
    ['Замена замка и доработка стола', 'Шпаклёвка стен'],
  );
});
