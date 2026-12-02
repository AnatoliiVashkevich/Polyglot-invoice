// The task's status button: what the choose-one window offers (owner, 2026-12-02). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TASK_STATUS_CHOICE, taskStatusChoices } from './task-status.ts';

test('scheduled, no invoice: done with or without an invoice, in one place', () => {
  assert.deepEqual(taskStatusChoices({ status: 'created' }, false), ['done-invoice', 'done-no-invoice']);
});

test('scheduled, repeating: done, or done with an invoice', () => {
  assert.deepEqual(taskStatusChoices({ status: 'created', series_id: 's1' }, false), ['done', 'done-invoice']);
});

test('scheduled, already invoiced (paid before the job): just finish it', () => {
  assert.deepEqual(taskStatusChoices({ status: 'created' }, true), ['finish']);
  assert.deepEqual(taskStatusChoices({ status: 'created', series_id: 's1' }, true), ['finish']);
});

test('done: make the invoice if there is none, or go back to not done', () => {
  assert.deepEqual(taskStatusChoices({ status: 'done' }, false), ['make-invoice', 'not-done']);
  assert.deepEqual(taskStatusChoices({ status: 'done' }, true), ['not-done']);
});

test('every choice has a title', () => {
  for (const c of Object.values(TASK_STATUS_CHOICE)) assert.ok(c.title);
});
