// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { deleteItemAsync, getItemAsync, setItemAsync } from './storage.ts';

test('web: without browser storage nothing is remembered, and nothing breaks', async () => {
  assert.equal(await getItemAsync('k'), null);
  await setItemAsync('k', 'v');
  await deleteItemAsync('k');
});

test('web: the login and settings are kept in the browser storage', async () => {
  const data = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  await setItemAsync('session', '{"token":"x"}');
  assert.equal(await getItemAsync('session'), '{"token":"x"}');
  await deleteItemAsync('session');
  assert.equal(await getItemAsync('session'), null);
  delete (globalThis as Record<string, unknown>).localStorage;
});
