// The browser's contact picker (Android) → the client's fields. Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contactFromPicker } from './contact-picker.ts';

test('web: a contact picked on the phone fills the new client (name, phone, email, address)', () => {
  assert.deepEqual(
    contactFromPicker({
      name: [' Ann Lee '],
      tel: ['(561) 555-0101', '555-0000'],
      email: ['ann@x.com'],
      address: [{ addressLine: ['12 Palm St'], city: 'Boca Raton', region: 'FL', postalCode: '33432' }],
    }),
    { name: 'Ann Lee', phone: '(561) 555-0101', email: 'ann@x.com', address: '12 Palm St, Boca Raton, FL 33432' },
  );
  assert.deepEqual(contactFromPicker({}), { name: '', phone: '', email: '', address: '' });
});
