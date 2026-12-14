// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reachable, taskActions } from './task-actions.ts';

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
