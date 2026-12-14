// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FIRST_PDF_LANG, pdfLangChoices, pdfQuery } from './pdf-lang.ts';

const NAMES = { en: 'English', es: 'Español', pt: 'Português', ru: 'Русский', uk: 'Українська' };

test('the PDF starts in English and goes in the language picked on the sheet', () => {
  assert.equal(FIRST_PDF_LANG, 'en');
  assert.equal(pdfQuery('invoice', 'en'), 'doc=invoice&lang=en');
  assert.equal(pdfQuery('estimate', 'es', 'ru'), 'doc=estimate&lang=es&check=ru'); // "In my language"
});

test('the «PDF language» list: every language, the picked one ticked, the client’s own marked', () => {
  const list = pdfLangChoices(NAMES, 'en', 'ru', 'Client’s language');
  assert.deepEqual(list.map((c) => c.title), ['English', 'Español', 'Português', 'Русский', 'Українська']);
  assert.deepEqual(list.filter((c) => c.on).map((c) => c.key), ['en']);
  assert.deepEqual(list.filter((c) => c.sub).map((c) => [c.key, c.sub]), [['ru', 'Client’s language']]);
  assert.equal(pdfLangChoices(NAMES, 'ru', '', 'x').some((c) => c.sub), false); // no language on the card
});
