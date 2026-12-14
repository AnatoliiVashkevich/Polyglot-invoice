// Clients: search, Call / Text / Navigate links, Paid total / Owes now. Run: cd mobile && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addressAfterPick, addressOptions, callUrl, chipSum, clientCard, inChip, owedIn, splitByToday, clientMoney, filterJobs, mapsUrl, matches, monthGroups, newestFirst, filterClients, hasFilter, isNewAddress, missingInfo, phoneKey, textUrl, withAddress } from './client-tools.ts';

test('search finds by any part of the name, email, or 3+ digits of the phone', () => {
  assert.equal(matches('ann', 'Ann Lee', '561-555-0101', ''), true);
  assert.equal(matches('lee ann', 'Ann Lee', '', ''), true);
  assert.equal(matches('5550101', 'Ann Lee', '(561) 555-0101', ''), true);
  assert.equal(matches('bob', 'Ann Lee', '561-555-0101', 'ann@x.com'), false);
});

test('the same phone written differently is the same number', () => {
  assert.equal(phoneKey('+1 (561) 555-0101'), phoneKey('561-555-0101'));
  assert.equal(phoneKey('12'), '');
});

test('Call / Text / Navigate links, and none without a number or address', () => {
  assert.equal(callUrl('+1 (561) 555-0101'), 'tel:+15615550101');
  assert.equal(textUrl('561 555 0101'), 'sms:5615550101');
  assert.equal(callUrl(''), '');
  assert.equal(mapsUrl('12 Palm St, Boca Raton FL'), 'https://maps.apple.com/?daddr=12%20Palm%20St%2C%20Boca%20Raton%20FL');
  assert.equal(mapsUrl('  '), '');
});

test('paid total counts paid invoices; owes counts sent invoices waiting for money', () => {
  const items = [
    { kind: 'invoice', status: 'paid', amount: 100.1 },
    { kind: 'invoice', status: 'paid', amount: 200.2 },
    { kind: 'invoice', status: 'requested', amount: 50 },
    { kind: 'invoice', status: 'created', amount: 999 }, // not sent yet: not owed
    { kind: 'estimate', status: 'sent', amount: 777 },
    { kind: 'task', status: 'done' },
  ];
  assert.deepEqual(clientMoney(items), { paid: 300.3, owes: 50 });
});

test('jobs newest first', () => {
  const rows = [
    { date: '2026-10-01' },
    { date: '2026-11-19', time: '09:00' },
    { date: '2026-11-19', time: '14:00' },
  ];
  assert.deepEqual(newestFirst(rows).map((r) => `${r.date} ${r.time ?? ''}`.trim()), ['2026-11-19 14:00', '2026-11-19 09:00', '2026-10-01']);
});

test('client page filters: invoices, estimates, tasks, and what is owed', () => {
  const items = [
    { kind: 'invoice', status: 'paid', amount: 100 },
    { kind: 'invoice', status: 'requested', amount: 50 },
    { kind: 'estimate', status: 'sent', amount: 70 },
    { kind: 'task', status: 'done' },
  ];
  assert.equal(filterJobs(items, 'all').length, 4);
  assert.equal(filterJobs(items, 'invoice').length, 2);
  assert.deepEqual(filterJobs(items, 'owes'), [items[1]]);
  assert.deepEqual(filterJobs(items, 'task'), [items[3]]);
});

test('jobs grouped by month with the invoiced amount', () => {
  const groups = monthGroups([
    { date: '2026-11-19', kind: 'invoice', status: 'paid', amount: 100.1 },
    { date: '2026-11-02', kind: 'task', status: 'done' },
    { date: '2026-11-01', kind: 'invoice', status: 'requested', amount: 200.2 },
    { date: '2026-10-30', kind: 'estimate', status: 'sent', amount: 900 },
  ]);
  assert.deepEqual(groups.map((g) => [g.month, g.items.length, g.invoiced]), [['2026-11', 3, 300.3], ['2026-10', 1, 0]]);
});

test('a client\'s addresses: the billing one first, then the others, without empty or repeated ones', () => {
  const opts = addressOptions('12 Palm St', [
    { label: 'Rental', address: '5 Oak Ave' },
    { label: 'Dup', address: '12 palm st ' },
    { label: 'Empty', address: '  ' },
  ]);
  assert.deepEqual(opts, [
    { label: '', address: '12 Palm St', main: true },
    { label: 'Rental', address: '5 Oak Ave', main: false },
  ]);
  assert.deepEqual(addressOptions('', [{ label: 'Office', address: '1 Main' }]), [{ label: 'Office', address: '1 Main', main: false }]);
});

test('upcoming: soonest first, a repeating series once; history: today and before, newest first', () => {
  const items = [
    { id: 'a', date: '2026-11-10' },
    { id: 'b', date: '2026-11-19' },
    { id: 'w1', date: '2026-11-27', seriesId: 's' },
    { id: 'w2', date: '2026-12-04', seriesId: 's' },
    { id: 'c', date: '2026-11-25' },
  ];
  const { upcoming, history } = splitByToday(items, '2026-11-19');
  assert.deepEqual(upcoming.map((i) => i.id), ['c', 'w1']);
  assert.deepEqual(history.map((i) => i.id), ['b', 'a']);
});

test('"Owes you" shows only clients who owe, the biggest debt first', () => {
  const list = [
    { name: 'Ann', owes: 100 },
    { name: 'Bob', owes: 0 },
    { name: 'Cid', owes: 450 },
    { name: 'Dan' },
    { name: 'Abe', owes: 100 },
  ];
  assert.deepEqual(filterClients(list, []), list);
  assert.deepEqual(filterClients(list, ['owes']).map((c) => c.name), ['Cid', 'Abe', 'Ann']);
});

test('the other client filters, several at once = any of them', () => {
  const list = [
    { name: 'Ann', flags: ['action', 'late'], owes: 50 },
    { name: 'Bob', flags: ['upcoming'] },
    { name: 'Cid', flags: ['action', 'not_sent'] },
    { name: 'Dan', flags: [] },
    { name: 'Eve' },
  ];
  const names = (on: Parameters<typeof filterClients>[1]) => filterClients(list, on).map((c) => c.name);
  assert.deepEqual(names(['action']), ['Ann', 'Cid']);
  assert.deepEqual(names(['late']), ['Ann']);
  assert.deepEqual(names(['not_sent']), ['Cid']);
  assert.deepEqual(names(['upcoming']), ['Bob']);
  assert.deepEqual(names(['upcoming', 'late']), ['Ann', 'Bob']);
  assert.equal(hasFilter({ name: 'X' }, 'action'), false);
});

test('share a client: name, phone, email, every address; empty ones skipped; no notes', () => {
  const c = { name: 'Ann Lee', phone: '561-555-0101', email: '', address: '12 Palm St', notes: 'gate code 1234',
    addresses: [{ label: 'Rental', address: '5 Oak Ave' }, { label: '', address: '9 Elm Rd' }] };
  assert.equal(clientCard(c), ['Ann Lee', '📞 561-555-0101', '📍 12 Palm St', '📍 Rental: 5 Oak Ave', '📍 Other: 9 Elm Rd'].join('\n'));
  assert.equal(clientCard({ name: 'Bob', phone: '', email: 'b@x.com', address: '' }), ['Bob', '✉️ b@x.com'].join('\n'));
});

test('missing client info: Review points out an empty address, email, phone', () => {
  assert.deepEqual(missingInfo({ address: ' ', email: 'a@b.co', phone: '' }), ['address', 'phone']);
  assert.deepEqual(missingInfo({ address: '5 Oak St', email: 'a@b.co', phone: '555' }), []);
});

test('the address follows the person we go to (owner, 2026-12-14), over one typed by hand too', () => {
  const ann = { address: '12 Palm St' };
  const ivan = { address: '7 Oak Ave', addresses: [{ label: 'Rental', address: '99 Sea Rd' }] };
  const maria = { address: '' };
  assert.equal(addressAfterPick('', ann, []), '12 Palm St'); // the client is chosen
  assert.equal(addressAfterPick('12 Palm St', ivan, [ann]), '7 Oak Ave'); // another client instead
  assert.equal(addressAfterPick('1 Typed Rd', ivan, [ann]), '7 Oak Ave'); // "один хрен": over one typed by hand
  assert.equal(addressAfterPick('7 Oak Ave', ann, [ivan]), '12 Palm St'); // the person we went to is removed
  assert.equal(addressAfterPick(' 99 sea rd ', ivan, [ann]), ' 99 sea rd '); // one of theirs (a button chose it) stays
  // their card has no address: another card's address goes, one typed by hand stays
  assert.equal(addressAfterPick('12 Palm St', maria, [ann, null]), '');
  assert.equal(addressAfterPick('1 Typed Rd', maria, [ann]), '1 Typed Rd');
  assert.equal(addressAfterPick('7 Oak Ave', null, [ivan]), '');
});

test('a new address for the card: «Добавить новый адрес клиенту?»', () => {
  const ivan = { address: '7 Oak Ave', addresses: [{ label: 'Rental', address: '99 Sea Rd' }] };
  assert.ok(isNewAddress('1 Typed Rd', ivan));
  assert.ok(!isNewAddress(' 99 SEA RD', ivan));
  assert.ok(!isNewAddress('  ', ivan));
  // a card with no address gets it as its own; otherwise one more
  assert.deepEqual(withAddress({ address: ' ' }, ' 1 Typed Rd '), { address: '1 Typed Rd' });
  assert.deepEqual(withAddress(ivan, '1 Typed Rd'), {
    addresses: [
      { label: 'Rental', address: '99 Sea Rd' },
      { label: '', address: '1 Typed Rd' },
    ],
  });
});

test('the Clients chips: waiting (not late yet), late, «Запланировано»; the two sums never overlap', () => {
  const ann = { owes: 150.75, owes_late: 50.5, scheduled: 1 };
  const bob = { owes: 0, owes_late: 0, scheduled: 2 };
  const cy = { owes: 0.3, owes_late: 0.1 };
  assert.equal(owedIn(ann, 'waiting'), 100.25);
  assert.equal(owedIn(ann, 'late'), 50.5);
  assert.equal(owedIn(ann, ''), 150.75);
  assert.equal(owedIn(cy, 'waiting'), 0.2);
  assert.ok(inChip(ann, 'waiting') && inChip(ann, 'late') && inChip(ann, 'scheduled') && inChip(ann, ''));
  assert.ok(!inChip(bob, 'waiting') && !inChip(bob, 'late') && inChip(bob, 'scheduled'));
  assert.ok(!inChip(cy, 'scheduled') && inChip({}, ''));
  assert.equal(chipSum([ann, bob, cy], 'waiting'), 100.45);
  assert.equal(chipSum([ann, bob, cy], 'late'), 50.6);
  assert.equal(chipSum([], 'late'), 0);
});
