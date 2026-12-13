// The tabs' data kept while the site is open (lib/remembered.ts). Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { askedAt, askFresh, changesData, changesDone, forgetAll, onForget, recall, remember, sending } from './remembered.ts';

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
  assert.equal(changesData('POST', '/api/clients/tidy'), false); // suggestions: nothing changes until the user says yes
  assert.equal(changesData('PATCH', '/api/clients/7'), true);
});

// owner, 2026-12-13: «Оплачено» on the Money tab, then the Calendar at once: it kept the old marks
test('a question waits for a change sent before it: the Calendar gets the new marks', async () => {
  let saved = false;
  let arrive!: () => void;
  const change = sending(
    new Promise<void>((r) => (arrive = r)).then(() => {
      saved = true;
      forgetAll();
    }),
  );
  const asked: string[] = [];
  const answer = askFresh('/api/entries?start=2026-12-01&end=2026-12-31', async () => {
    asked.push(saved ? 'after the change' : 'before the change');
    return saved ? 'paid' : 'waiting';
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(asked, []); // not asked while the change is on its way
  arrive();
  assert.equal(await answer, 'paid');
  assert.deepEqual(asked, ['after the change']);
  assert.equal(recall('/api/entries?start=2026-12-01&end=2026-12-31'), 'paid'); // kept: it has the change
  await change;
});

test('an answer that left the server before a change was saved is asked again, once', async () => {
  let n = 0;
  const answer = await askFresh('/api/attention', async () => {
    n += 1;
    if (n === 1) forgetAll(); // a change was saved while this question travelled
    return `answer ${n}`;
  });
  assert.equal(answer, 'answer 2');
  assert.equal(n, 2);
  let m = 0;
  const busy = await askFresh('/api/money?start=2026-12-01&end=2026-12-31', async () => {
    m += 1;
    forgetAll(); // changes all the time: the second answer is shown, but not kept
    return `answer ${m}`;
  });
  assert.equal(busy, 'answer 2');
  assert.equal(recall('/api/money?start=2026-12-01&end=2026-12-31'), undefined);
});

test('a failed change does not hold the questions, and its sender still hears the error', async () => {
  const change = sending(Promise.reject(new Error('No connection')));
  await assert.rejects(change, /No connection/);
  await changesDone(50);
  assert.equal(await askFresh('/api/clients', async () => 'clients'), 'clients');
});

test('the same question on its way is sent once; after a change it is sent again', async () => {
  let sent = 0;
  let reply!: (v: string) => void;
  const ask = () => {
    sent += 1;
    return new Promise<string>((r) => (reply = r));
  };
  const first = askFresh('/api/clients', ask); // the tab reloads after a change…
  const second = askFresh('/api/clients', ask); // …and is shown meanwhile: no second question
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(sent, 1);
  reply('clients');
  assert.equal(await first, 'clients');
  assert.equal(await second, 'clients');
  const third = askFresh('/api/clients', async () => {
    sent += 1;
    return 'again';
  }); // answered already: a new question
  assert.equal(await third, 'again');
  assert.equal(sent, 2);
  let tries = 0;
  let early!: (v: string) => void;
  const before = askFresh('/api/money', () => (++tries === 1 ? new Promise<string>((r) => (early = r)) : Promise.resolve('new')));
  await new Promise((r) => setTimeout(r, 0));
  forgetAll(); // a change saved while it travels
  const after = askFresh('/api/money', async () => 'new'); // asked after the change: its own question
  assert.equal(await after, 'new');
  early('old');
  assert.equal(await before, 'new'); // the earlier one is asked again too (see above), so it also has the change
});

// last: the stuck change stays on its way
test('a change stuck on a bad connection holds the questions only for a while', async () => {
  sending(new Promise(() => {})); // never answers
  const start = Date.now();
  await changesDone(60);
  assert.ok(Date.now() - start < 1000);
});
