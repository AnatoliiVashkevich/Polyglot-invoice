import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FIRST_PARTS, reportFileName, reportProblem, reportQuery, toggled } from './report-rules.ts';

test('the report starts with the money; a tick turns a part on and off', () => {
  assert.deepEqual(FIRST_PARTS, ['income', 'expenses']);
  assert.deepEqual(toggled(['income', 'expenses'], 'clients'), ['income', 'expenses', 'clients']);
  assert.deepEqual(toggled(['income', 'expenses'], 'income'), ['expenses']);
});

test('the report needs a part and a period that goes forward', () => {
  assert.equal(reportProblem(['income'], '2026-12-01', '2026-12-31'), '');
  assert.equal(reportProblem(['clients'], '2026-12-14', '2026-12-14'), ''); // one day is a period too
  assert.equal(reportProblem([], '2026-12-01', '2026-12-31'), 'Choose what goes in the report.');
  assert.equal(reportProblem(['income'], '2026-12-31', '2026-12-01'), 'The first day must be before the last one.');
});

test("the server's question keeps the report's order, whatever the order of the ticks", () => {
  const q = reportQuery({ on: ['clients', 'income', 'jobs'], start: '2026-12-01', end: '2026-12-31', format: 'xlsx', lang: 'ru' });
  assert.equal(q, 'start=2026-12-01&end=2026-12-31&parts=income,jobs,clients&format=xlsx&lang=ru');
  assert.equal(reportFileName('2026-12-01', '2026-12-31', 'csv'), 'report-2026-12-01-to-2026-12-31.csv');
});
