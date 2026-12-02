// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { changesSigned } from './signed-content.ts';

const signed = { lines: [{ text: 'Install door', qty: 1, price: 300, kind: 'work' }], tax_rate: 7, client_id: 'c1' };

test('client signature: a new price, line, tax or client changes what was signed', () => {
  assert.equal(changesSigned(signed, { lines: [{ text: 'Install door', qty: 1, price: 350, kind: 'work' }] }), true);
  assert.equal(changesSigned(signed, { lines: [...signed.lines, { text: 'Hinges', qty: 3, price: 12, kind: 'material' }] }), true);
  assert.equal(changesSigned(signed, { tax_rate: 8 }), true);
  assert.equal(changesSigned(signed, { client_id: 'c2' }), true);
});

test('client signature: saving the same work again (numbers as text too) keeps it', () => {
  assert.equal(changesSigned(signed, { lines: [{ text: 'Install door', qty: '1', price: '300.00', kind: 'work' }], tax_rate: '7' }), false);
  assert.equal(changesSigned(signed, {}), false);
});
