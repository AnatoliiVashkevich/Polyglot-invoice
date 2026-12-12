// The tabs' data kept while the site is open (lib/remembered.ts). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { askedAt, changesData, forgetAll, onForget, recall, remember } from './remembered.ts';

test('an answer is kept by its address, until something changes', () => {
  remember('/api/clients', [{ id: 'a' }], askedAt());
  assert.deepEqual(recall('/api/clients'), [{ id: 'a' }]);
  assert.equal(recall('/api/clients?x=1'), undefined); // another address, another answer
  forgetAll();
  assert.equal(recall('/api/clients'), undefined);
});

test('an answer asked before a change is not kept: it may show the old data', () => {
  const asked = askedAt();
  forgetAll(); // e.g. "Paid" was saved while the Money list was on its way
  remember('/api/money?start=2026-12-01&end=2026-12-31', { owed: ['old'] }, asked);
  assert.equal(recall('/api/money?start=2026-12-01&end=2026-12-31'), undefined);
  remember('/api/money?start=2026-12-01&end=2026-12-31', { owed: [] }, askedAt());
  assert.deepEqual(recall('/api/money?start=2026-12-01&end=2026-12-31'), { owed: [] });
});

test('the quiet loading hears every forgetting, until it stops listening', () => {
  let heard = 0;
  const stop = onForget(() => (heard += 1));
  forgetAll();
  forgetAll();
  stop();
  forgetAll();
  assert.equal(heard, 2);
});

test('only a saved change forgets: not a question, the AI, a sign-in or an error report', () => {
  assert.equal(changesData('PATCH', '/api/entries/1'), true);
  assert.equal(changesData('POST', '/api/clients'), true);
  assert.equal(changesData('DELETE', '/api/expenses/5'), true);
  assert.equal(changesData('POST', '/api/expenses/5/photo'), true);
  assert.equal(changesData('GET', '/api/entries?start=2026-12-01&end=2026-12-31'), false);
  assert.equal(changesData('POST', '/api/ai/lines'), false);
  assert.equal(changesData('POST', '/api/auth/refresh'), false);
  assert.equal(changesData('POST', '/api/errors'), false);
  assert.equal(changesData('POST', '/api/aisles'), true); // only the AI's own addresses
});
