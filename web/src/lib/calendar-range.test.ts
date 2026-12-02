// Day · Week · Month under the calendar. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { actionReason, byImportance, toggleKind, groupByDay, importance, needsAction, passesFilters, rangeDays, rangeSummary } from './calendar-range.ts';

const TODAY = '2026-11-20';

test('needs action: tasks today or late not done, invoices not sent or not paid, estimates not sent', () => {
  const yes = [
    { date: TODAY, kind: 'task', status: 'created' },
    { date: '2026-11-18', kind: 'task', status: 'created' },
    { date: '2026-12-01', kind: 'invoice', status: 'created' },
    { date: '2026-11-01', kind: 'invoice', status: 'requested' },
    { date: '2026-11-01', kind: 'estimate', status: 'created' },
  ];
  const no = [
    { date: '2026-11-21', kind: 'task', status: 'created' }, // tomorrow: nothing to do yet
    { date: TODAY, kind: 'task', status: 'done' },
    { date: TODAY, kind: 'invoice', status: 'paid' },
    { date: TODAY, kind: 'estimate', status: 'sent' },
    { date: TODAY, kind: 'note', status: 'created' },
  ];
  for (const it of yes) assert.equal(needsAction(it, TODAY), true, JSON.stringify(it));
  for (const it of no) assert.equal(needsAction(it, TODAY), false, JSON.stringify(it));
});

test('each row that needs action says why', () => {
  assert.equal(actionReason({ date: TODAY, kind: 'invoice', status: 'created' }, TODAY), 'Not sent yet');
  assert.equal(actionReason({ date: TODAY, kind: 'estimate', status: 'created' }, TODAY), 'Not sent yet');
  assert.equal(actionReason({ date: TODAY, kind: 'invoice', status: 'requested', dueDate: '2026-11-30' }, TODAY), 'Waiting for money');
  assert.equal(actionReason({ date: TODAY, kind: 'invoice', status: 'requested', dueDate: '2026-11-19' }, TODAY), 'Payment is late');
  assert.equal(actionReason({ date: TODAY, kind: 'task', status: 'created' }, TODAY), 'To do today');
  assert.equal(actionReason({ date: '2026-11-18', kind: 'task', status: 'created' }, TODAY), 'Not marked done');
  assert.equal(actionReason({ date: TODAY, kind: 'invoice', status: 'paid' }, TODAY), '');
  assert.equal(actionReason({ date: '2026-11-25', kind: 'task', status: 'created' }, TODAY), '');
});

test('Needs action works together with Tasks / Estimates / Invoices / Unpaid', () => {
  const taskToDo = { date: TODAY, kind: 'task', status: 'created' };
  const taskDone = { date: TODAY, kind: 'task', status: 'done' };
  const invNotSent = { date: TODAY, kind: 'invoice', status: 'created' };
  const invPaid = { date: TODAY, kind: 'invoice', status: 'paid' };
  const all = [taskToDo, taskDone, invNotSent, invPaid];
  const shown = (kinds: string[], action: boolean) => all.filter((it) => passesFilters(it, kinds, action, TODAY));
  assert.deepEqual(shown([], false), all);
  assert.deepEqual(shown([], true), [taskToDo, invNotSent]);
  assert.deepEqual(shown(['task'], false), [taskToDo, taskDone]);
  assert.deepEqual(shown(['task'], true), [taskToDo]);
  assert.deepEqual(shown(['invoice'], true), [invNotSent]);
  assert.deepEqual(shown(['unpaid'], false), []);
  assert.deepEqual(shown(['estimate'], true), []);
  // several chips at once = any of them (owner, 2026-11-20)
  assert.deepEqual(shown(['task', 'invoice'], false), all);
  assert.deepEqual(shown(['task', 'invoice'], true), [taskToDo, invNotSent]);
  // Unpaid narrows Invoices (owner, 2026-12-02: "Invoices + Unpaid" showed a paid invoice)
  const invWaiting = { date: TODAY, kind: 'invoice', status: 'requested' };
  const more = [...all, invWaiting];
  const shownMore = (kinds: string[]) => more.filter((it) => passesFilters(it, kinds, false, TODAY));
  assert.deepEqual(shownMore(['invoice', 'unpaid']), [invWaiting]);
  assert.deepEqual(shownMore(['unpaid']), [invWaiting]);
  assert.deepEqual(shownMore(['task', 'unpaid']), [taskToDo, taskDone, invWaiting]);
  assert.deepEqual(shownMore(['invoice']), [invNotSent, invPaid, invWaiting]);
  const spent = { date: TODAY, kind: 'expense', status: 'created', amount: 20 };
  const forAnn = { date: TODAY, kind: 'expense', status: 'created', amount: 20, clientName: 'Ann Lee' };
  assert.equal(passesFilters(spent, ['expense_general'], false, TODAY), true);
  assert.equal(passesFilters(spent, ['expense_client'], false, TODAY), false);
  assert.equal(passesFilters(forAnn, ['expense_client'], false, TODAY), true);
  assert.equal(passesFilters(forAnn, ['expense_general'], false, TODAY), false);
  assert.equal(passesFilters(spent, ['task'], false, TODAY), false);
  assert.equal(passesFilters(spent, [], true, TODAY), false); // an expense never needs action
});

test('tapping a chip turns only that one on or off', () => {
  assert.deepEqual(toggleKind([], 'task'), ['task']);
  assert.deepEqual(toggleKind(['task'], 'invoice'), ['task', 'invoice']);
  assert.deepEqual(toggleKind(['task', 'invoice'], 'task'), ['invoice']);
});

test('important first: overdue, waiting for money, not sent, task to do, later, finished; then by time', () => {
  const done = { id: 'done', date: TODAY, kind: 'task', status: 'done', time: '07:00' };
  const paid = { id: 'paid', date: TODAY, kind: 'invoice', status: 'paid' };
  const task9 = { id: 'task9', date: TODAY, kind: 'task', status: 'created', time: '09:00' };
  const task8 = { id: 'task8', date: TODAY, kind: 'task', status: 'created', time: '08:00' };
  const notSent = { id: 'notSent', date: TODAY, kind: 'estimate', status: 'created' };
  const waiting = { id: 'waiting', date: TODAY, kind: 'invoice', status: 'requested', dueDate: '2026-11-30' };
  const overdue = { id: 'overdue', date: TODAY, kind: 'invoice', status: 'requested', dueDate: '2026-11-19' };
  const note = { id: 'note', date: TODAY, kind: 'note', status: 'created' };
  const sorted = [done, paid, task9, note, task8, notSent, waiting, overdue].sort(byImportance(TODAY));
  assert.deepEqual(sorted.map((x) => x.id), ['overdue', 'waiting', 'notSent', 'task8', 'task9', 'note', 'done', 'paid']);
  assert.equal(importance({ date: '2026-11-25', kind: 'task', status: 'created' }, TODAY), 4); // a future task
});

test('Day shows the picked day only', () => {
  assert.deepEqual(rangeDays('day', '2026-11-20', '2026-11'), ['2026-11-20']);
});

test('Week is Sunday to Saturday around the picked day, also across months', () => {
  const w = rangeDays('week', '2026-11-20', '2026-11'); // a Friday
  assert.equal(w.length, 7);
  assert.equal(w[0], '2026-11-15');
  assert.equal(w[6], '2026-11-21');
  const across = rangeDays('week', '2026-12-01', '2026-12');
  assert.equal(across[0], '2026-11-29');
  assert.equal(across[6], '2026-12-05');
});

test('Month is every day of the month on screen', () => {
  assert.equal(rangeDays('month', '2026-11-20', '2026-02').length, 28);
  const nov = rangeDays('month', '2026-11-20', '2026-11');
  assert.equal(nov.length, 30);
  assert.equal(nov[0], '2026-11-01');
  assert.equal(nov[29], '2026-11-30');
});

test('the list keeps only days with something, in date order', () => {
  const a = { date: '2026-11-16', kind: 'task', status: 'created' };
  const b = { date: '2026-11-18', kind: 'invoice', status: 'paid', amount: 100 };
  const byDay = new Map([['2026-11-18', [b]], ['2026-11-16', [a]], ['2026-11-17', []]]);
  assert.deepEqual(groupByDay(rangeDays('week', '2026-11-17', '2026-11'), byDay), [
    { day: '2026-11-16', data: [a] },
    { day: '2026-11-18', data: [b] },
  ]);
});

test('the summary counts invoices, money, not sent, waiting, estimates and tasks (notes are not counted)', () => {
  const s = rangeSummary([
    { date: 'x', kind: 'invoice', status: 'created', amount: 700 },
    { date: 'x', kind: 'invoice', status: 'requested', amount: 1000.1 },
    { date: 'x', kind: 'invoice', status: 'paid', amount: 200.2 },
    { date: 'x', kind: 'estimate', status: 'created', amount: 50 },
    { date: 'x', kind: 'estimate', status: 'sent', amount: 50 },
    { date: 'x', kind: 'task', status: 'done' },
    { date: 'x', kind: 'note', status: 'created' },
    { date: 'x', kind: 'expense', status: 'created', amount: 10.1 },
    { date: 'x', kind: 'expense', status: 'created', amount: 20.2 },
  ]);
  assert.deepEqual(s, { invoices: 3, total: 1900.3, notSent: 2, waiting: 1, estimates: 2, tasks: 1, spent: 30.3 });
});
