// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reachable, sheetActions, taskActions } from './task-actions.ts';

const ivan = { name: 'Иван Петров', phone: '561-555-0102' };
const maria = { name: 'Maria Lopez', phone: '561-555-0103' };

test('the round buttons over a saved task: only those that can work', () => {
  const people = reachable(ivan, null);
  const base = { people, address: '7 Oak Ave', choice: 'waiting' as const, late: false, desktop: false };
  assert.deepEqual(taskActions(base), ['call', 'text', 'route', 'request']);
  assert.deepEqual(taskActions({ ...base, late: true }), ['call', 'text', 'route', 'remind']); // late: «Напомнить»
  assert.deepEqual(taskActions({ ...base, choice: 'scheduled' }), ['call', 'text', 'route', 'request']);
  assert.deepEqual(taskActions({ ...base, choice: 'paid' }), ['call', 'text', 'route']); // the money came
  assert.deepEqual(taskActions({ ...base, choice: 'free' }), ['call', 'text', 'route']);
  assert.deepEqual(taskActions({ ...base, address: '  ' }), ['call', 'text', 'request']); // no address, no Route
  assert.deepEqual(taskActions({ ...base, people: [] }), ['route', 'request']); // no phone
  assert.deepEqual(taskActions({ ...base, desktop: true }), ['route', 'request']); // nobody calls from a computer
});

test('the round buttons over a saved estimate or invoice: Send with lines, Signature until signed, the money on the invoice', () => {
  const people = reachable(ivan, null);
  const est = { doc: 'estimate' as const, people, hasLines: true, signed: false, choice: 'scheduled' as const, late: false, desktop: false };
  assert.deepEqual(sheetActions(est), ['call', 'text', 'send', 'sign']);
  assert.deepEqual(sheetActions({ ...est, signed: true }), ['call', 'text', 'send']); // signed: no Signature
  assert.deepEqual(sheetActions({ ...est, hasLines: false }), ['call', 'text']); // nothing to send or to sign yet
  assert.deepEqual(sheetActions({ ...est, desktop: true }), ['send', 'sign']);
  const inv = { ...est, doc: 'invoice' as const };
  assert.deepEqual(sheetActions(inv), ['call', 'text', 'send', 'request']);
  assert.deepEqual(sheetActions({ ...inv, choice: 'waiting', late: true }), ['call', 'text', 'send', 'remind']);
  assert.deepEqual(sheetActions({ ...inv, choice: 'paid' }), ['call', 'text', 'send']);
  assert.deepEqual(sheetActions({ ...inv, people: [] }), ['send', 'request']);
});

test('Call and Text reach the one who pays and the one we go to, each with a phone, each number once', () => {
  assert.deepEqual(reachable(ivan, maria), [
    { ...ivan, role: 'pays' },
    { ...maria, role: 'site' },
  ]);
  assert.deepEqual(reachable(ivan, null), [{ ...ivan, role: 'pays' }]);
  assert.deepEqual(reachable({ name: 'Ann', phone: ' ' }, maria), [{ ...maria, role: 'site' }]); // no phone: not there
  assert.deepEqual(reachable(ivan, { name: 'Иван (дача)', phone: ivan.phone }), [{ ...ivan, role: 'pays' }]); // one number
  assert.deepEqual(reachable(null, null), []);
});
