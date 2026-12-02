// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { doneLines, markDone, needsChecklist, restLines, restToPlan } from './finish-work.ts';

const lines = [
  { text: 'Tile the floor', qty: 1, price: 800 },
  { text: 'Install the vanity', qty: 1, price: 300 },
  { text: 'Paint the ceiling', qty: 1, price: 200 },
];

test('finish checklist: only for more than one line of work', () => {
  assert.equal(needsChecklist(lines), true);
  assert.equal(needsChecklist([lines[0]]), false);
  assert.equal(needsChecklist([lines[0], { text: ' ' }]), false);
});

test('finish checklist: not done lines are kept with done: false; the invoice gets the done ones', () => {
  const saved = markDone(lines, [0, 2]);
  assert.deepEqual(saved[1], { text: 'Install the vanity', qty: 1, price: 300, done: false });
  assert.deepEqual(saved[0], lines[0]);
  assert.deepEqual(doneLines(saved).map((l) => l.text), ['Tile the floor', 'Paint the ceiling']);
  assert.deepEqual(markDone(saved, [0, 1, 2]), lines); // ticked again later: the flag goes away
});

test('finish checklist: the rest becomes the next visit, shown until a visit is made', () => {
  const saved = markDone(lines, [0]);
  assert.deepEqual(restLines(saved), [lines[1], lines[2]]);
  assert.equal(restToPlan({ status: 'done', lines: saved }, false), 2);
  assert.equal(restToPlan({ status: 'done', lines: saved }, true), 0); // the next visit exists
  assert.equal(restToPlan({ status: 'created', lines: saved }, false), 0);
  assert.equal(restToPlan({ status: 'done', lines }, false), 0); // everything was done
});
