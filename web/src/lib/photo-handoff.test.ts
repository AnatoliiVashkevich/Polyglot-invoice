// The receipt photo handed from the Expenses screen to the expense form. Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handedPhoto, handOffPhoto, letGoPhoto } from './photo-handoff.ts';

test('the handed photo survives the form being drawn twice, and is gone once the form shows it', () => {
  handOffPhoto('blob:receipt-1');
  assert.equal(handedPhoto(), 'blob:receipt-1'); // the first drawing (React may start it over)
  assert.equal(handedPhoto(), 'blob:receipt-1'); // the drawing that shows
  letGoPhoto();
  assert.equal(handedPhoto(), null); // the next form ("Type it in by hand") starts without it
});
