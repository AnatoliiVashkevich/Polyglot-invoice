// 🎤 writes the words into the field, ✨ Tidy up changes it only when the AI brings something new.
// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addSaid, findMarks, jobWords, markParts, tidied, toAsk, withAnswer } from './ai-text.ts';

test('🎤 the words said go after the text already there, with one space', () => {
  assert.equal(addSaid('', 'поменять смеситель'), 'поменять смеситель');
  assert.equal(addSaid('   ', 'paint the door'), 'paint the door');
  assert.equal(addSaid('fix the faucet  ', 'paint the door'), 'fix the faucet paint the door');
  assert.equal(addSaid('- Поменять смеситель\n', 'и дверь'), '- Поменять смеситель и дверь');
});

test('✨ the tidy text takes the place of the words only when it is new', () => {
  assert.equal(tidied('ну короче дверь покрасить', '  Покрасить дверь.  '), 'Покрасить дверь.');
  assert.equal(tidied('Покрасить дверь.', ' Покрасить дверь. '), null); // already tidy: nothing changes
  assert.equal(tidied('дверь покрасить', ''), null); // nothing came back: the words stay
});

test('✨ the AI sees the job: what to do and the sheet’s lines, never empty parts', () => {
  assert.equal(jobWords('', []), '');
  assert.equal(jobWords('  Поменять смеситель  ', []), 'What to do: Поменять смеситель');
  assert.equal(jobWords('', ['Замена смесителя', ' ', 'Шланги']), "The sheet's lines: Замена смесителя; Шланги");
  assert.equal(jobWords('Fix the faucet', ['Faucet']), "What to do: Fix the faucet\nThe sheet's lines: Faucet");
  assert.equal(jobWords('x'.repeat(3000), []).length, 2000);
});

test('✨ a word heard wrong: asked only when it is still there, and the pick takes its place', () => {
  const text = 'Повесить телевизор и проверить пердел у входной двери.';
  const unclear = [
    { heard: 'пердел', options: ['порог', 'ригель'] },
    { heard: 'тюль', options: ['шланг'] }, // not in the text
    { heard: 'двери', options: [] }, // no guess
  ];
  assert.deepEqual(toAsk(text, unclear), [unclear[0]]);
  assert.equal(withAnswer(text, 'пердел', 'порог'), 'Повесить телевизор и проверить порог у входной двери.');
  assert.equal(withAnswer('Пердел у двери.', 'Пердел', 'порог'), 'Порог у двери.'); // the capital stays
  assert.equal(withAnswer('Проверить «пердел» у двери.', 'пердел', 'порог'), 'Проверить порог у двери.'); // no quotes
  assert.equal(withAnswer('переходник «мама» и мама', 'мама', ' '), 'переходник «мама» и мама'); // an empty pick: as it was
  assert.equal(withAnswer(text, 'тюль', 'шланг'), text);
});

test('✨ the words to check are found in the text and drawn apart, the rest as it is', () => {
  const text = '- Поменять смесь и тель на кухне\n- Проверить пердел у двери';
  assert.deepEqual(findMarks(text, ['пердел', 'смесь и тель', 'тюль', '']), [
    { word: 'смесь и тель', start: 11, end: 23 },
    { word: 'пердел', start: 45, end: 51 },
  ]);
  assert.deepEqual(markParts(text, ['пердел', 'смесь и тель']), [
    { text: '- Поменять ' },
    { text: 'смесь и тель', word: 'смесь и тель' },
    { text: ' на кухне\n- Проверить ' },
    { text: 'пердел', word: 'пердел' },
    { text: ' у двери' },
  ]);
  assert.deepEqual(findMarks('смесь и тель', ['смесь и тель', 'тель']), [{ word: 'смесь и тель', start: 0, end: 12 }]); // never overlapping
  assert.deepEqual(markParts('пердел', ['пердел']), [{ text: 'пердел', word: 'пердел' }]);
  assert.deepEqual(markParts('дверь', []), [{ text: 'дверь' }]);
});
