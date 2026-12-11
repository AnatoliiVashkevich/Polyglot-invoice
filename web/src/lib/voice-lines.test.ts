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
    { text: 'Sink installation', qty: 1, price: 175, kind: 'work', ai_price: true, ai_low: 150, ai_high: 300 },
    { text: 'P-trap', qty: 1, price: 0, kind: 'material' }, // no store prices from the AI
    { text: 'Door painting', qty: 2, price: 120, kind: 'work' }, // a price said stays
  ]);
  // without AI prices: no price, but the range stays as a hint under it
  assert.deepEqual(sheetFrom(lines, {}, false)[0], { text: 'Sink installation', qty: 1, price: 0, kind: 'work', ai_low: 150, ai_high: 300 });
  // a range of 0 – 0 is no suggestion
  assert.equal(offersPrices([{ text: 'Odd job', qty: 1, price: 0, kind: 'work', market: { low: 0, high: 0 } }]), false);
});

test('🎤: the AI price is its low price + 16.36% of the range, to the dollar (not round, like a real price)', () => {
  assert.equal(aiPrice({ low: 80, high: 400 }), 132); // 132.35
  assert.equal(aiPrice({ low: 200, high: 450 }), 241); // 240.90
  assert.equal(aiPrice({ low: 150, high: 300 }), 175); // 174.54
  assert.equal(aiPrice({ low: 120, high: 120 }), 120); // one price: that price
  assert.equal(aiPrice({ low: 3, high: 8 }), 4); // 3.82
  assert.equal(aiPrice({ low: 0, high: 50 }), 8); // 8.18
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
