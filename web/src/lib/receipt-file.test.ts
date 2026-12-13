// 🧾 Which receipt is a PDF. Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isPdf, rememberPdf } from './receipt-file.ts';

test('a saved PDF by its name, a picked one because the picker remembered it', () => {
  assert.equal(isPdf('me/receipt.pdf'), true);
  assert.equal(isPdf('me/receipt.PDF'), true);
  assert.equal(isPdf('me/receipt.jpg'), false);
  assert.equal(isPdf('blob:https://site/1'), false); // a picked file's address says nothing
  rememberPdf('blob:https://site/1');
  assert.equal(isPdf('blob:https://site/1'), true);
  assert.equal(isPdf('blob:https://site/2'), false);
});
