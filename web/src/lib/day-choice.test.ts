// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dateFor, dayChoice } from './day-choice.ts';

const TODAY = '2026-12-02';

test('day buttons: a date shows as Today, Yesterday or Another day; nothing chosen yet', () => {
  assert.equal(dayChoice('', TODAY), '');
  assert.equal(dayChoice(TODAY, TODAY), 'today');
  assert.equal(dayChoice('2026-12-01', TODAY), 'yesterday');
  assert.equal(dayChoice('2026-11-28', TODAY), 'other');
  assert.equal(dayChoice('2026-12-31', '2027-01-01'), 'yesterday'); // across the year
});

test('day buttons: each button gives its date; Another day keeps an older date', () => {
  assert.equal(dateFor('today', TODAY, ''), TODAY);
  assert.equal(dateFor('yesterday', TODAY, ''), '2026-12-01');
  assert.equal(dateFor('other', TODAY, '2026-11-28'), '2026-11-28');
  assert.equal(dateFor('other', TODAY, TODAY), '2026-12-01'); // starts from yesterday, then the calendar
});
