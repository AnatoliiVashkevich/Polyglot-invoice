// 💲 His own prices remembered per option (owner, 2026-12-02). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lookupMyPrice, MY_PRICES_MAX, myPriceKeys, readMyPrices, rememberMyPrices } from './my-prices.ts';

const path = [{ answer: 'Межкомнатная' }, { answer: 'Распашная' }];

test('the same work after the same answers finds his price, whatever the case and spaces', () => {
  const map = rememberMyPrices({}, [{ keys: myPriceKeys('Установка двери', path, '96"'), price: 60 }]);
  assert.equal(lookupMyPrice(map, myPriceKeys('установка  двери', [{ answer: 'межкомнатная' }, { answer: 'Распашная ' }], '96"')), 60);
});

test('other answers before: the short key still finds it', () => {
  const map = rememberMyPrices({}, [{ keys: myPriceKeys('Установка двери', path, 'Снять старую дверь'), price: 50 }]);
  assert.equal(lookupMyPrice(map, myPriceKeys('Установка двери', [{ answer: 'Наружная' }], 'Снять старую дверь')), 50);
  assert.equal(lookupMyPrice(map, myPriceKeys('Повесить ТВ', [], 'Снять старую дверь')), undefined);
});

test('the full key wins over the short one; 0 and empty are not remembered', () => {
  let map = rememberMyPrices({}, [{ keys: myPriceKeys('Дверь', [{ answer: 'A' }], 'X'), price: 100 }]);
  map = rememberMyPrices(map, [{ keys: myPriceKeys('Дверь', [{ answer: 'B' }], 'X'), price: 150 }]);
  assert.equal(lookupMyPrice(map, myPriceKeys('Дверь', [{ answer: 'A' }], 'X')), 100);
  assert.equal(lookupMyPrice(map, myPriceKeys('Дверь', [{ answer: 'C' }], 'X')), 150); // the newest short one
  assert.deepEqual(rememberMyPrices({}, [{ keys: myPriceKeys('Дверь', [], 'Y'), price: 0 }]), {});
});

test('only the newest are kept; a broken store reads as empty', () => {
  let map = {};
  for (let i = 0; i < MY_PRICES_MAX + 10; i++) map = rememberMyPrices(map, [{ keys: myPriceKeys(`Job ${i}`, [], 'x'), price: i + 1 }]);
  assert.equal(Object.keys(map).length, MY_PRICES_MAX);
  assert.equal(lookupMyPrice(map, myPriceKeys(`Job ${MY_PRICES_MAX + 9}`, [], 'x')), MY_PRICES_MAX + 10);
  assert.equal(lookupMyPrice(map, myPriceKeys('Job 0', [], 'x')), undefined);
  assert.deepEqual(readMyPrices('not json'), {});
  assert.deepEqual(readMyPrices('[1]'), {});
  assert.deepEqual(readMyPrices(null), {});
  assert.deepEqual(readMyPrices('{"a":5}'), { a: 5 });
});
