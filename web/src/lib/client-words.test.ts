// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clientLangOf, docLetter, signWords } from './client-words.ts';

test('the PDF goes in the client’s language, else the documents’ language, else English', () => {
  assert.equal(clientLangOf('es', 'ru'), 'es');
  assert.equal(clientLangOf('', 'pt'), 'pt');
  assert.equal(clientLangOf(undefined, 'fr'), 'en');
});

test('the letter with the PDF names the document, the amount and the business, in the client’s language', () => {
  const en = docLetter('en', { kind: 'invoice', number: 'INV-0014', total: 350, clientName: 'Ann Lee' }, 'Vash Handyman');
  assert.equal(en.subject, 'Invoice INV-0014 from Vash Handyman');
  assert.equal(en.body, 'Hi Ann,\n\nPlease find invoice INV-0014 for $350 attached.\n\nThank you,\nVash Handyman');
  const es = docLetter('es', { kind: 'estimate', number: 'EST-0002', total: 1014.5 });
  assert.equal(es.subject, 'Presupuesto EST-0002');
  assert.equal(es.body, 'Hola:\n\nLe adjunto el presupuesto EST-0002 por $1,014.50.\n\n¡Gracias!');
  const ru = docLetter('ru', { kind: 'estimate', total: 10, clientName: 'Иван Петров' }, 'Мастер');
  assert.equal(ru.subject, 'Смета от Мастер');
  assert.equal(ru.body, 'Здравствуйте, Иван!\n\nОтправляю смету на $10, файл во вложении.\n\nСпасибо,\nМастер');
});

test('the client signs in their own language and sees what they approve', () => {
  const ru = signWords('ru', { number: 'EST-0001', total: 1014 });
  assert.equal(ru.title, 'Подтвердить смету');
  assert.equal(ru.what, 'Смета · EST-0001 · $1,014');
  assert.equal(signWords('es', { total: 80 }).what, 'Presupuesto · $80');
});
