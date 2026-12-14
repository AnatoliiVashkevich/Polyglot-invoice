import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  byDay,
  clientSums,
  otherClient,
  daysLate,
  debtorCounts,
  dueChoiceOf,
  dueFor,
  entryProblem,
  looseWithNews,
  moneyChoiceOf,
  remindTogether,
  moneyPick,
  moneyWithNews,
  statusOf,
  moneyLook,
  newestFirst,
  parseAmount,
  shortText,
  threeMonthRange,
  withNews,
} from './entry-rules.ts';
import type { MoneyStatus } from './entry-rules.ts';

const TODAY = '2026-12-08';
const e = (over: object) => ({ money_status: 'none' as const, amount: 0, entry_date: TODAY, due_date: null, ...over });

test('the money look: the day passed, waiting, late, paid, no charge', () => {
  assert.equal(moneyLook(e({}), TODAY), 'none');
  assert.equal(moneyLook(e({ entry_date: '2026-12-07' }), TODAY), 'past');
  assert.equal(moneyLook(e({ money_status: 'waiting', due_date: TODAY }), TODAY), 'waiting');
  assert.equal(moneyLook(e({ money_status: 'waiting', due_date: '2026-12-07' }), TODAY), 'late');
  assert.equal(moneyLook(e({ money_status: 'waiting', due_date: null }), TODAY), 'waiting');
  assert.equal(moneyLook(e({ money_status: 'paid', amount: 200 }), TODAY), 'paid');
  assert.equal(moneyLook(e({ money_status: 'paid', amount: 0, entry_date: '2026-11-01' }), TODAY), 'free');
});

test('days late', () => {
  assert.equal(daysLate('2026-12-03', TODAY), 5);
  assert.equal(daysLate('2026-11-30', TODAY), 8);
  assert.equal(daysLate(TODAY, TODAY), 0);
  assert.equal(daysLate(null, TODAY), 0);
  assert.equal(daysLate('2026-03-07', '2026-03-09'), 2); // across the clock change
});

test('due date buttons: today, in a week, another day', () => {
  assert.equal(dueFor('today', TODAY), TODAY);
  assert.equal(dueFor('week', TODAY), '2026-12-15');
  assert.equal(dueFor('other', TODAY, '2026-12-20'), '2026-12-20');
  assert.equal(dueFor('other', TODAY, TODAY), '2026-12-22');
  assert.equal(dueChoiceOf(TODAY, TODAY), 'today');
  assert.equal(dueChoiceOf('2026-12-15', TODAY), 'week');
  assert.equal(dueChoiceOf('2026-12-20', TODAY), 'other');
  assert.equal(dueChoiceOf(null, TODAY), '');
});

test('the status menu: Scheduled by default, the days a pick sets, when the entry can be saved', () => {
  // the status menu (owner, 2026-12-09): Scheduled is the default, nothing has to be picked
  assert.equal(moneyChoiceOf({ money_status: 'none', amount: 0 }), 'scheduled');
  assert.equal(moneyChoiceOf({ money_status: 'waiting', amount: 0 }), 'waiting');
  assert.equal(moneyChoiceOf({ money_status: 'paid', amount: '150.00' }), 'paid');
  assert.equal(moneyChoiceOf({ money_status: 'paid', amount: 0 }), 'free');
  assert.deepEqual(['scheduled', 'waiting', 'paid', 'free'].map((c) => statusOf(c as 'paid')), ['none', 'waiting', 'paid', 'paid']);
  const none = { due_date: null, paid_at: null };
  assert.deepEqual(moneyPick('waiting', none, TODAY), { due_date: TODAY, paid_at: null });
  assert.deepEqual(moneyPick('waiting', { due_date: '2026-12-15', paid_at: null }, TODAY), { due_date: '2026-12-15', paid_at: null });
  assert.deepEqual(moneyPick('paid', { due_date: '2026-12-15', paid_at: null }, TODAY), { due_date: '2026-12-15', paid_at: TODAY });
  assert.deepEqual(moneyPick('free', none, TODAY), { due_date: null, paid_at: TODAY });
  // «Оплатить до» works with every status, so going back to Scheduled keeps it (owner, 2026-12-14)
  assert.deepEqual(moneyPick('scheduled', { due_date: TODAY, paid_at: TODAY }, TODAY), { due_date: TODAY, paid_at: null });
  // saving: a wrong amount never; Paid needs an amount (or a sheet); Waiting with $0 is fine (Money asks "Amount?")
  assert.equal(entryProblem('scheduled', '', false), '');
  assert.equal(entryProblem('scheduled', 'abc', false), 'amount');
  assert.equal(entryProblem('paid', '', false), 'paid-amount');
  assert.equal(entryProblem('paid', '', true), '');
  assert.equal(entryProblem('paid', '120', false), '');
  assert.equal(entryProblem('waiting', '', false), '');
});

test('lists: by day with the time first, newest first, the client sums', () => {
  const rows = [
    { id: 'a', entry_date: TODAY, entry_time: '', created_at: '1' },
    { id: 'b', entry_date: TODAY, entry_time: '09:00', created_at: '2' },
    { id: 'c', entry_date: '2026-12-01', entry_time: '', created_at: '3' },
  ];
  assert.deepEqual(byDay(rows).get(TODAY)?.map((r) => r.id), ['b', 'a']);
  assert.deepEqual([...byDay(rows).keys()], ['2026-12-01', TODAY]);
  assert.deepEqual(newestFirst(rows).map((r) => r.id), ['a', 'b', 'c']);
  const sums = clientSums([
    { money_status: 'waiting', amount: 0.1 },
    { money_status: 'waiting', amount: 0.2 },
    { money_status: 'paid', amount: 100 },
    { money_status: 'none', amount: 50 },
  ]);
  assert.deepEqual(sums, { owes: 0.3, paid: 100 });
});

test('«Куда ехать»: a client owes only for what they pay for; the job at their place is the payer’s money', () => {
  const jobs = [
    { client_id: 'ivan', money_status: 'waiting' as const, amount: 100 },
    { client_id: 'port', site_client_id: 'ivan', money_status: 'waiting' as const, amount: 350 }, // at Ivan's, the Port pays
    { client_id: 'port', site_client_id: 'ivan', money_status: 'paid' as const, amount: 80 },
  ];
  assert.deepEqual(clientSums(jobs, 'ivan'), { owes: 100, paid: 0 });
  assert.deepEqual(clientSums(jobs, 'port'), { owes: 350, paid: 80 });
});

test('«Куда ехать»: the row on a client’s page names the other client of the job', () => {
  const job = { client_id: 'port', client_name: 'United Port', site_client_id: 'ivan', site_client_name: 'Ivan Petrov' };
  assert.deepEqual(otherClient(job, 'ivan'), { via: 'United Port' }); // at Ivan's place: who pays
  assert.deepEqual(otherClient(job, 'port'), { at: 'Ivan Petrov' }); // the Port's job: whose place
  assert.equal(otherClient({ client_id: 'ann', client_name: 'Ann', site_client_id: null, site_client_name: '' }, 'ann'), null);
  assert.equal(otherClient({ ...job, client_id: null, client_name: '' }, 'ivan'), null); // the payer was deleted
});

test('short text and the three months the calendar loads', () => {
  assert.equal(shortText('  Fix the sink\nand the door '), 'Fix the sink');
  assert.equal(shortText('x'.repeat(70), 10), 'xxxxxxxxx…');
  assert.equal(shortText(null), '');
  assert.equal(shortText('- Поменять смеситель на кухне\n- Покрасить входную дверь'), 'Поменять смеситель на кухне'); // ✨ a list
  assert.equal(shortText('-5 degrees outside'), '-5 degrees outside'); // a dash without a space is not a list
  assert.deepEqual(threeMonthRange('2026-12'), { start: '2026-11-01', end: '2027-01-31' });
  assert.deepEqual(threeMonthRange('2026-01'), { start: '2025-12-01', end: '2026-02-28' });
});

test('the amount field', () => {
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount(' 0.00 '), 0);
  assert.equal(parseAmount('$1,234.50'), 1234.5);
  assert.equal(parseAmount('86,43'), 86.43);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-5'), null);
});

// 🔄 owner, 2026-12-13: «Оплачено» on the Money tab, and the Calendar showed the old mark for a while
type Row = {
  id: string;
  client_id: string | null;
  entry_date: string;
  due_date: string | null;
  paid_at: string | null;
  money_status: MoneyStatus;
  amount: number;
  late: boolean;
  past: boolean;
};
const row = (id: string, over: Partial<Row> = {}): Row => ({
  id,
  client_id: 'ivan',
  entry_date: '2026-12-08',
  due_date: null,
  paid_at: null,
  money_status: 'none',
  amount: 0,
  late: false,
  past: false,
  ...over,
});

test('news: an entry saved or deleted shows in the Calendar and its loose ends at once', () => {
  const ivan = row('ivan1', { entry_date: '2026-12-01', money_status: 'waiting', amount: 350, due_date: '2026-12-03', late: true });
  const maria = row('maria1', { client_id: 'maria', money_status: 'waiting', amount: 200, due_date: '2026-12-15' });
  const ann = row('ann1', { client_id: 'ann', entry_date: '2026-12-05', past: true });
  const list = [ivan, maria, ann];
  const months = (x: Row) => x.entry_date >= '2026-11-01' && x.entry_date <= '2027-01-31';
  const paid = { ...ivan, money_status: 'paid' as const, paid_at: '2026-12-13', late: false };

  assert.deepEqual(withNews(list, { saved: paid }, months), [paid, maria, ann]); // in its old copy's place
  const fresh = row('new1', { entry_date: '2026-12-20' });
  assert.deepEqual(withNews(list, { saved: fresh }, months), [...list, fresh]); // a new one joins
  assert.deepEqual(withNews(list, { saved: { ...maria, entry_date: '2027-03-02' } }, months), [ivan, ann]); // moved away
  assert.deepEqual(withNews(list, { deleted: 'ann1' }, months), [ivan, maria]);
  assert.equal(withNews(list, { deleted: 'other' }, months), list); // not about it: the same list, nothing redrawn
  assert.equal(withNews(list, { saved: row('far', { entry_date: '2025-01-01' }) }, months), list);

  // the loose ends: a late one paid leaves; a day passed with nothing marked joins, by the day
  const loose = { past: [ann], late: [ivan] };
  assert.deepEqual(looseWithNews(loose, { saved: paid }), { past: [ann], late: [] });
  const forgot = row('old1', { entry_date: '2026-12-02', past: true });
  assert.deepEqual(looseWithNews(loose, { saved: forgot }), { past: [forgot, ann], late: [ivan] });
  assert.equal(looseWithNews(loose, { saved: maria }), loose);
});

test('news: the Money tab moves the entry and adds up again, as the server does', () => {
  const ivan = row('ivan1', { entry_date: '2026-12-01', money_status: 'waiting', amount: 350, due_date: '2026-12-03', late: true });
  const maria = row('maria1', { client_id: 'maria', money_status: 'waiting', amount: 200.1, due_date: '2026-12-15' });
  const ann = row('ann1', { client_id: 'ann', money_status: 'paid', amount: 150, paid_at: '2026-12-02' });
  const data = { owed: [ivan, maria], owed_total: 550.1, late_total: 350, paid: [ann], earned: 150, spent: 86.43, expenses_count: 1 };
  const paidNow = { ...ivan, money_status: 'paid' as const, paid_at: '2026-12-13', late: false };

  const after = moneyWithNews(data, { saved: paidNow }, '2026-12-01', '2026-12-31');
  assert.deepEqual(after.owed, [maria]);
  assert.deepEqual(after.paid, [paidNow, ann]); // newest first
  assert.equal(after.owed_total, 200.1);
  assert.equal(after.late_total, 0);
  assert.equal(after.earned, 500);
  assert.equal(after.spent, 86.43); // the expenses stay as they were

  // paid on a day outside the period: leaves the debts, not in this period's payments
  const before = moneyWithNews(data, { saved: { ...paidNow, paid_at: '2026-11-20' } }, '2026-12-01', '2026-12-31');
  assert.deepEqual(before.paid, [ann]);
  assert.equal(before.earned, 150);

  // «Undo»: waiting again, late first
  const undo = moneyWithNews(after, { saved: ivan }, '2026-12-01', '2026-12-31');
  assert.deepEqual(undo.owed, [ivan, maria]);
  assert.deepEqual(undo.paid, [ann]);
  assert.equal(undo.owed_total, 550.1);
  assert.equal(undo.late_total, 350);

  assert.equal(moneyWithNews(data, { saved: row('x') }, '2026-12-01', '2026-12-31'), data); // not about money
  assert.deepEqual(moneyWithNews(data, { deleted: 'maria1' }, '2026-12-01', '2026-12-31').owed, [ivan]);
});

test('«Мне должны» counts the clients, not the debts, and the late ones among them', () => {
  const d = (id: string, client_id: string | null, late = false) => ({ id, client_id, late });
  assert.deepEqual(debtorCounts([]), { clients: 0, late: 0 });
  // Ivan owes twice (one late), Maria once, and one debt has no client
  const owed = [d('1', 'ivan', true), d('2', 'maria'), d('3', 'ivan'), d('4', null)];
  assert.deepEqual(debtorCounts(owed), { clients: 3, late: 1 });
  assert.deepEqual(debtorCounts([d('5', null, true), d('6', null, true)]), { clients: 2, late: 2 }); // no client: each on its own
});

test('«Напомнить»: the client\'s debts with the same status go in one message, this one first', () => {
  const today = '2026-12-13';
  const d = (id: string, client_id: string | null, due_date: string, amount = 100) =>
    ({ id, client_id, due_date, amount, money_status: 'waiting' as const, entry_date: '2026-12-01', paid_at: null });
  const late1 = d('1', 'ivan', '2026-12-03');
  const soon = d('2', 'ivan', '2026-12-20');
  const late2 = d('3', 'ivan', '2026-12-05');
  const noSum = d('4', 'ivan', '2026-12-04', 0);
  const maria = d('5', 'maria', '2026-12-02');
  const nobody = d('6', null, '2026-12-01');
  const owed = [late1, late2, noSum, maria, nobody, soon];
  assert.deepEqual(remindTogether(owed, late2, today), [late2, late1]); // both late; not the one due later, not $0
  assert.deepEqual(remindTogether(owed, soon, today), [soon]); // not late yet: alone
  assert.deepEqual(remindTogether(owed, maria, today), [maria]);
  assert.deepEqual(remindTogether(owed, nobody, today), [nobody]); // no client: never with others
});
