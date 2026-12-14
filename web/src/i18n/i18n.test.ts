// The screen languages are complete: every text the app shows has a translation in es, pt, ru and uk, with the
// same {slots}. Run: cd web && npm test
//   • every t('…') written in the code is found by reading the source files;
//   • texts kept in lists and translated later (t(label)) and the server's messages are listed in EXTRA below:
//     add a new one there when you add such a text.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { dictionaries, langFromLocale, setLanguage, t } from './index.ts';

export const EXTRA = [
  // the four tabs, the entry card's tabs, the periods (lib/periods.ts), the day buttons
  'Calendar', 'Clients', 'Money', 'Expenses',
  'Task', 'Estimate', 'Invoice', 'Today', 'Yesterday', 'Another day',
  // what can go in a report (lib/report-rules.ts)
  'Income', 'Job schedule',
  // the sheet's blocks and their examples (components/sheet-editor.tsx)
  'Services', 'Purchases for the client', 'Goods',
  'e.g. Replace the kitchen faucet', 'e.g. Faucet, supply lines', 'e.g. Ceiling fan',
  'This month', 'Last month', 'This quarter', 'This year',
  // expense types (lib/expense-form.ts)
  'Materials', 'Tools', 'Gas and vehicle', 'Phone and internet', 'Advertising', 'Insurance', 'Office and supplies',
  'Meals', 'Other',
  // the app's own messages
  'No connection to the server. Check the internet and try again.', 'Please check the fields and try again.',
  'The database is not updated yet. Run server/schema.sql in Supabase.', 'Something went wrong on the server. Try again in a minute.',
  'The AI could not hear it right now.', 'The photo could not be saved.',
  // the server's messages (shown as they come)
  'An account with this email already exists. Please sign in.', 'Could not create the account. Please try again.',
  'Please enter a valid email address.', "Please enter the client's name.", 'The photo is empty.', 'Please sign in.',
  'Wrong email or password.', 'Your session has expired. Please sign in again.', 'Client not found.', 'Expense not found.',
  'No photo.', 'Not found.', 'The photo is too big.', 'The recording is too long. Please keep it under a few minutes.',
  'Please send a photo or a PDF of the receipt.',
  "This photo format (HEIC) can't be read. Please update the app and try again.",
  'Bad date.', 'Bad period.', 'Please choose the day.', 'Unknown money mark.', "An entry can't be added to itself.",
  "I couldn't read this receipt. Please take a clearer photo, or type it in.", 'No AI key on the server.',
  'The AI could not read it.', 'The AI could not read the receipt right now.', 'The AI is not available right now.',
  'The recording is empty.', 'The signature must be a picture.',
  // 📎 the task's photos and PDFs (server/main.py, lib/task-files-api.ts)
  'The file is empty.', 'This task has too many files.', 'No such file.', 'The file could not be saved.',
];

const LITERAL = /\bt\(\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`[^`$\\]*`)/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'i18n' ? [] : sourceFiles(p);
    return /\.tsx?$/.test(name) && !name.endsWith('.test.ts') ? [p] : [];
  });
}

/** Every text the app can show: the t('…') in the code and the EXTRA list. */
export function allKeys(): string[] {
  const keys = new Set<string>(EXTRA);
  for (const file of sourceFiles(join(import.meta.dirname, '..'))) {
    for (const m of readFileSync(file, 'utf-8').matchAll(LITERAL)) {
      const raw = m[1];
      const body = raw.slice(1, -1);
      keys.add(raw[0] === '`' ? body : body.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n'));
    }
  }
  return [...keys].sort();
}

const slots = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('every screen text is translated in every language, with the same {slots}', () => {
  const keys = allKeys();
  assert.ok(keys.length > 200, `only ${keys.length} texts found: is the source reading broken?`);
  for (const [lang, dict] of Object.entries(dictionaries)) {
    const missing = keys.filter((k) => !dict[k]?.trim());
    assert.deepEqual(missing, [], `${lang}: ${missing.length} texts are not translated`);
    const broken = keys.filter((k) => slots(dict[k]) !== slots(k));
    assert.deepEqual(broken, [], `${lang}: these lost or changed a {slot}`);
  }
});

test('the iPhone language picks the screen language when we have it, else English', () => {
  assert.equal(langFromLocale('ru-RU'), 'ru');
  assert.equal(langFromLocale('pt_BR'), 'pt');
  assert.equal(langFromLocale('fr-FR'), 'en');
  assert.equal(langFromLocale(undefined), 'en');
});

test('t() shows the chosen language, fills the slots, and falls back to English', () => {
  setLanguage('ru');
  assert.equal(t('Settings'), dictionaries.ru.Settings);
  assert.equal(t('Late since {date}', { date: '3' }), dictionaries.ru['Late since {date}'].replace('{date}', '3'));
  assert.equal(t('a text nobody translated'), 'a text nobody translated');
  setLanguage('en');
  assert.equal(t('Late since {date}', { date: 'Dec 3' }), 'Late since Dec 3');
});
