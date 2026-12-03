// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amount, mainText, range, scopeLines, startScope, toggleAllSteps, toggleExtra, toggleStep, type ScopeJob } from './scope-pick.ts';

const door: ScopeJob = {
  title: 'Установка двери',
  low: 250,
  high: 450,
  steps: ['Выставить коробку', 'Навесить полотно', 'Наличники с двух сторон'],
  extras: [
    { label: 'Снять старую дверь', low: 10, high: 25 },
    { label: 'Розетка рядом', low: 120, high: 250, license: true },
  ],
};

test('scope: starts with his price at the low end, nothing ticked; untouched = one line with the job', () => {
  const st = startScope([door]);
  assert.deepEqual(st.price, ['250']);
  assert.deepEqual(scopeLines([door], st), [{ text: 'Установка двери', qty: 1, price: 250, kind: 'work' }]);
});

test('scope: ticked steps go under the job as the work done; the price stays one', () => {
  let st = toggleStep(startScope([door]), 0, 0);
  st = toggleStep(st, 0, 2);
  assert.equal(scopeLines([door], st)[0].text, 'Установка двери: Выставить коробку; Наличники с двух сторон');
  st = toggleAllSteps(st, 0, 3);
  assert.equal(scopeLines([door], st)[0].text, 'Установка двери: Выставить коробку; Навесить полотно; Наличники с двух сторон');
  st = toggleAllSteps(st, 0, 3); // all ticked → all off
  assert.equal(scopeLines([door], st)[0].text, 'Установка двери');
});

test('scope: a ticked extra is its own line, its price starts at the low end and can be typed over', () => {
  let st = toggleExtra(startScope([door]), 0, 0, 10);
  st = { ...st, extras: { ...st.extras, '0:0': '$20' }, price: ['300'] };
  assert.deepEqual(scopeLines([door], st), [
    { text: 'Установка двери', qty: 1, price: 300, kind: 'work' },
    { text: 'Снять старую дверь', qty: 1, price: 20, kind: 'work' },
  ]);
  st = toggleExtra(st, 0, 0, 10); // untick
  assert.equal(scopeLines([door], st).length, 1);
});

test('scope: amounts, long descriptions, ranges', () => {
  assert.equal(amount('$1,250.50'), 1250.5);
  assert.equal(amount(''), 0);
  assert.equal(amount('abc'), 0);
  assert.equal(mainText('X', ['a'.repeat(600)]).length, 500);
  assert.equal(range(250, 450), '$250–450');
  assert.equal(range(20, 20), '$20');
});
