// Choosing a language from a long list. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { languageSections, matchesLanguage } from './language-list.ts';

const ALL = [
  { code: 'en', name: 'English', native: 'English', pdf: true },
  { code: 'fr', name: 'French', native: 'Français', pdf: true },
  { code: 'ru', name: 'Russian', native: 'Русский', pdf: true },
  { code: 'zh', name: 'Chinese (Simplified)', native: '中文', pdf: false },
  { code: 'es', name: 'Spanish', native: 'Español', pdf: true },
];

test('search by English name, own name (without accents) or code', () => {
  assert.equal(matchesLanguage(ALL[1], 'fren'), true);
  assert.equal(matchesLanguage(ALL[1], 'Francais'), true);
  assert.equal(matchesLanguage(ALL[2], 'русс'), true);
  assert.equal(matchesLanguage(ALL[3], '中文'), true);
  assert.equal(matchesLanguage(ALL[4], 'es'), true);
  assert.equal(matchesLanguage(ALL[4], 'xyz'), false);
  assert.equal(matchesLanguage(ALL[0], '  '), true);
});

test('your languages first, then the rest A-Z, nothing twice', () => {
  const { top, rest } = languageSections(ALL, ['ru', 'en', 'ru', 'xx'], '');
  assert.deepEqual(top.map((l) => l.code), ['ru', 'en']);
  assert.deepEqual(rest.map((l) => l.code), ['zh', 'fr', 'es']);
  const found = languageSections(ALL, ['ru', 'en'], 'fr');
  assert.deepEqual([found.top.length, found.rest.map((l) => l.code)], [0, ['fr']]);
});
