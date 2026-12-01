// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gmailUrl, googleMapsUrl, mailtoUrl, whatsappUrl } from './web-links.ts';

test('web: an email opens filled in, in Gmail or in the mail app', () => {
  assert.equal(gmailUrl(' ann@x.com ', 'Invoice INV-1', 'Hi Ann'), 'https://mail.google.com/mail/?view=cm&fs=1&to=ann%40x.com&su=Invoice%20INV-1&body=Hi%20Ann');
  assert.equal(mailtoUrl('ann@x.com'), 'mailto:ann@x.com');
  assert.equal(mailtoUrl('ann@x.com', 'Invoice', 'Hi & bye'), 'mailto:ann@x.com?subject=Invoice&body=Hi%20%26%20bye');
});

test('web: WhatsApp to the client, a US number gets the country code', () => {
  assert.equal(whatsappUrl('(561) 555-0101', 'Hi'), 'https://wa.me/15615550101?text=Hi');
  assert.equal(whatsappUrl('+380 67 123 4567'), 'https://wa.me/380671234567');
  assert.equal(whatsappUrl(''), '');
});

test('web: Navigate opens Google Maps', () => {
  assert.equal(googleMapsUrl(' 12 Palm St, Miami '), 'https://www.google.com/maps/dir/?api=1&destination=12%20Palm%20St%2C%20Miami');
  assert.equal(googleMapsUrl(''), '');
});
