// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amount, answerAbout, chatLines, firstMessage, nextPrices, replyContent, talkLines, totals, type TalkItem } from './price-talk.ts';

const door: TalkItem = { title: 'Установка двери', low: 150, high: 450, question: 'Какая дверь?', quick_answers: ['Межкомнатная'] };
const tv: TalkItem = { title: 'Повесить ТВ', low: 120, high: 300, question: '', quick_answers: [] };

test('price talk: the first message, an answer about one item, the reply kept in the talk', () => {
  assert.equal(firstMessage([' Установка двери ', '', 'ТВ']), 'Установка двери\nТВ');
  assert.equal(answerAbout('Повесить ТВ', ' 55 дюймов ', 'О пункте'), 'О пункте «Повесить ТВ»: 55 дюймов');
  assert.equal(answerAbout('TV', '55"'), 'About «TV»: 55"');
  assert.equal(replyContent([door, tv]), '- Установка двери: $150-450 (asked: Какая дверь?)\n- Повесить ТВ: $120-300');
});

test('price talk: price boxes start low; his own number is kept when the list updates; new items start low', () => {
  let prices = nextPrices([door, tv], {});
  assert.deepEqual(prices, { 'Установка двери': '150', 'Повесить ТВ': '120' });
  prices = { ...prices, 'Повесить ТВ': '200' };
  const mount: TalkItem = { title: 'Сборка кронштейна', low: 20, high: 60, question: '', quick_answers: [] };
  assert.deepEqual(nextPrices([door, { ...tv, low: 150 }, mount], prices), { 'Установка двери': '150', 'Повесить ТВ': '200', 'Сборка кронштейна': '20' });
});

test('price talk: lines and totals come from the app, not the AI', () => {
  const prices = { 'Установка двери': '$200', 'Повесить ТВ': '' };
  assert.deepEqual(talkLines([door, tv], prices), [
    { text: 'Установка двери', qty: 1, price: 200, kind: 'work' },
    { text: 'Повесить ТВ', qty: 1, price: 0, kind: 'work' },
  ]);
  assert.deepEqual(totals([door, tv], prices), { low: 270, high: 750, mine: 200 });
  assert.equal(amount('1,250.5'), 1250.5);
});

test('the chat: "yes" turns the list into lines; AI prices start at the recommended one (or low), marked until he confirms', () => {
  const free: TalkItem = { title: ' Вынести мусор ', low: 0, high: 0, question: '', quick_answers: [] };
  assert.deepEqual(chatLines([door, free, { ...tv, title: '  ' }, { ...door, title: 'Покраска стен', price: 300 }]), [
    { text: 'Установка двери', qty: 1, price: 150, kind: 'work', suggested: { low: 150, high: 450 } },
    { text: 'Вынести мусор', qty: 1, price: 0, kind: 'work', suggested: undefined },
    { text: 'Покраска стен', qty: 1, price: 300, kind: 'work', suggested: { low: 150, high: 450 } },
  ]);
  // his own price ("just my words": low = high = price) is not an AI suggestion
  assert.deepEqual(chatLines([{ ...door, title: 'Покраска', low: 500, high: 500, price: 500 }]), [
    { text: 'Покраска', qty: 1, price: 500, kind: 'work', suggested: undefined },
  ]);
});
