// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gmailUrl, googleMapsUrl, mailtoUrl, opensAnApp, openUrl, whatsappUrl } from './web-links.ts';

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

test('web links: Call / Text / letter open the phone app in the same tab; web pages in a new tab', () => {
  const seen: string[] = [];
  const w = { location: { href: '' }, open: (u: string, target: string) => seen.push(`${target} ${u}`) };
  openUrl('sms:5615550101', w);
  assert.equal(w.location.href, 'sms:5615550101');
  openUrl('TEL:5615550101', w);
  assert.equal(w.location.href, 'TEL:5615550101');
  openUrl('https://wa.me/15615550101', w);
  assert.deepEqual(seen, ['_blank https://wa.me/15615550101']);
  assert.equal(opensAnApp('mailto:a@b.co'), true);
  assert.equal(opensAnApp('https://maps.google.com'), false);
});
