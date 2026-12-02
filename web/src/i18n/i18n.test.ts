// The screen languages are complete (owner, 2026-11-22): every text the app shows has a translation in es, pt, ru
// and uk, with the same {slots}. Run: cd mobile && npm test
//   • every t('…') written in the code is found by reading the source files;
//   • texts kept in lists and translated later (t(label)) and the server's messages are listed in EXTRA below:
//     add a new one there when you add such a text.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { dictionaries, langFromLocale, setLanguage, t } from './index.ts';

export const EXTRA = [
  // calendar, filters, statuses
  'Day', 'Week', 'Month', 'Task', 'Estimate', 'Invoice', 'Note', 'Expense', 'Client',
  'Created', 'Done', 'Sent', 'Requested', 'Paid',
  'Tasks', 'Estimates', 'Invoices', 'Notes', 'Unpaid', 'General expenses', 'Client expenses', 'Owes',
  'Not sent yet', 'Payment is late', 'Waiting for money', 'Not marked done', 'To do today',
  '⚠️ Needs action', 'Owes you', 'Late payment', 'Not sent', 'Upcoming job',
  // money
  'All', 'Received', 'Waiting', 'This month', 'Last month', 'This quarter', 'This year',
  'No payments in this period.', 'Nobody owes you. 👍', 'No general expenses in this period.',
  'No client expenses in this period.',
  'No payments or expenses in this period. When you mark an invoice Paid, it shows here.',
  'to read or print', 'for a spreadsheet', 'for an accountant’s program',
  // next steps on a job
  'Send estimate', 'Schedule the job', 'Make invoice', 'Job done → Create invoice', 'Show invoice', 'Send invoice', 'Mark Paid',
  // the task's status button (lib/task-status.ts)
  'Done → Create invoice', 'Done, no invoice', 'Did the client pay?', '✓ Done', '✓ Job finished', 'Not done',
  // invoice questionnaire
  'Check info', 'Work + prices', 'Date', 'Review', 'Now', '7 days', '15 days', '30 days',
  'English', 'Spanish', 'Portuguese', 'Russian', 'Ukrainian',
  // repeat and reminders
  'Never', 'Every day', 'Every week', 'Every 2 weeks', 'Every month', 'Every year',
  'Every {n} days', 'Every {n} weeks', 'Every {n} months', 'Every {n} years', '{rule} until {date}', 'Does not repeat',
  'days', 'weeks', 'months',
  'No reminder', '30 min before', '1 hour before', '1 day before',
  'Finished. No more reminders for it.', 'You get a reminder {when}.', 'No reminder is set.',
  'The client has it. When they say yes: Schedule the job or Make invoice.',
  'Only you can see it. Tap Send estimate to send it.', 'Only you can see it. Tap Send invoice to send it.',
  'Sent. When the money comes, tap Mark Paid.', 'Paid. It is locked; Undo payment to change it.',
  // sharing a task, where it was sent
  'Job: {title}', 'When: {when}', 'Client: {client}', 'Address: {address}', 'Map: {url}',
  'another app', 'Mail', 'Messages',
  // expense types, payment methods, kinds of work
  'Materials', 'Tools', 'Gas and vehicle', 'Phone and internet', 'Advertising', 'Insurance', 'Office and supplies',
  'Meals', 'Other', 'Cash', 'Check', 'Card',
  'Handyman / repair', 'Construction / remodeling', 'Cleaning', 'Landscaping / lawn care', 'Painting', 'Plumbing',
  'Electrical', 'HVAC', 'Flooring / tile', 'Moving', 'Auto repair', 'Hair / beauty', 'Pet care', 'Tutoring / lessons',
  'IT / computer help', 'Photography',
  // the three kinds of lines (lib/cards.ts LINE_KINDS, §10b)
  'Bought for the client', 'Your labor: installing, repairing, painting. No sales tax.',
  'You bought it at a store for this job and the client pays you back. No sales tax: the store already charged it.',
  'Your own item that you sell at your price. Sales tax is added.',
  // the app's own messages
  'No connection to the server. Check the internet and try again.', 'Please check the fields and try again.',
  'The AI could not hear it right now.', 'The photo could not be saved.',
  // the server's messages (shown as they come)
  'A task has no PDF.', 'An account with this email already exists. Please sign in.',
  'Could not create the account. Please try again.', 'Only tasks and notes can repeat.', 'Please add the work and prices.',
  'Please choose a client.', 'Please enter a valid email address.', "Please enter the client's name.",
  "That line doesn't exist.", 'The photo is empty.', 'Please sign in.', 'Wrong email or password.',
  'Your session has expired. Please sign in again.', 'Client not found.', 'Expense not found.', 'No photo.', 'Not found.',
  'A paid invoice is locked. Undo the payment to delete it.', 'A paid invoice is locked. Undo the payment to edit it.',
  'The photo is too big.', 'The recording is too long. Please keep it under a few minutes.',
  'Please send a photo or a PDF of the receipt.',
  "This photo format (HEIC) can't be read. Please update the app and try again.",
  'This name is already in your list.', 'Bad date.', 'Bad period.', 'Unknown language.', 'Unknown report filter.', 'Unknown report format.',
  "I couldn't read this receipt. Please take a clearer photo, or type it in.", 'No AI key on the server.',
  'The AI answered in the wrong language.', 'The AI check got the lines mixed up.', 'The AI could not read it.',
  'The AI could not read the receipt right now.', 'The AI is not available right now.',
  'The AI translation came back incomplete.', 'The AI translation got the lines mixed up.', 'The recording is empty.',
  "PDF in this language isn't ready yet. Please choose Excel or CSV.",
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
  assert.ok(keys.length > 400, `only ${keys.length} texts found: is the source reading broken?`);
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
  assert.equal(t('Every {n} weeks', { n: 3 }), dictionaries.ru['Every {n} weeks'].replace('{n}', '3'));
  assert.equal(t('a text nobody translated'), 'a text nobody translated');
  setLanguage('en');
  assert.equal(t('Every {n} weeks', { n: 3 }), 'Every 3 weeks');
});
