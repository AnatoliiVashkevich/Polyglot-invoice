// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { alreadyClient, parseVCards, toVCards } from './vcard.ts';

test('contact file out: clients → a .vcf the phone adds, and it reads back the same (commas, ; and new lines too)', () => {
  const people = [
    { name: 'Smith, John', phone: '+1 561 555 0101', email: 'john@example.com', address: '12 Palm Ave; Apt 3, Boca Raton, FL 33431' },
    { name: 'Анна', phone: '', email: '', address: '' },
  ];
  const text = toVCards(people);
  assert.match(text, /^BEGIN:VCARD\r\nVERSION:3\.0\r\nFN:Smith\\, John\r\n/);
  assert.deepEqual(parseVCards(text), people);
});

// what an iPhone saves with Contacts → Share Contact → Save to Files
const IPHONE = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'PRODID:-//Apple Inc.//iPhone OS 18.0//EN',
  'N:Smith;John;;;',
  'FN:John Smith',
  'item1.TEL;type=pref:+1 (561) 555-0101',
  'TEL;type=HOME;type=VOICE:561 555 0199',
  'EMAIL;type=INTERNET;type=HOME;type=pref:john@example.com',
  'item2.ADR;type=HOME;type=pref:;;12 Palm Ave\\nApt 3;Boca Raton;FL;33431;United States',
  'PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQAAAQABAAD',
  ' /2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U==',
  'END:VCARD',
].join('\r\n');

test('contact file: an iPhone contact → name, the preferred phone, email, address in one line', () => {
  assert.deepEqual(parseVCards(IPHONE), [
    { name: 'John Smith', phone: '+1 (561) 555-0101', email: 'john@example.com', address: '12 Palm Ave Apt 3, Boca Raton, FL 33431' },
  ]);
});

test('contact file: a list of several contacts; the mobile number wins; a name from N or the company', () => {
  const text = [
    'BEGIN:VCARD', 'N:Петрова;Анна;;;', 'TEL;TYPE=HOME:111 222 3333', 'TEL;TYPE=CELL:444 555 6666', 'END:VCARD',
    'BEGIN:VCARD', 'ORG:Sunny Pools LLC;', 'EMAIL:office@sunny.com', 'END:VCARD',
    'BEGIN:VCARD', 'TEL:555 000 1111', 'END:VCARD', // no name at all: left out
  ].join('\n');
  assert.deepEqual(parseVCards(text), [
    { name: 'Анна Петрова', phone: '444 555 6666', email: '', address: '' },
    { name: 'Sunny Pools LLC', phone: '', email: 'office@sunny.com', address: '' },
  ]);
});

test('contact file: escaped commas, folded long lines, old phones (quoted-printable)', () => {
  const text = [
    'BEGIN:VCARD',
    'FN:Smith\\, Jr. Bob',
    'NOTE:a very long',
    '  note',
    'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=D0=98=D0=B2=D0=B0=D0=BD',
    'END:VCARD',
  ].join('\n');
  assert.equal(parseVCards(text)[0].name, 'Иван');
  assert.equal(parseVCards('BEGIN:VCARD\nFN:Smith\\, Jr. Bob\nEND:VCARD')[0].name, 'Smith, Jr. Bob');
  assert.deepEqual(parseVCards('not a contact file'), []);
});

test('contact file: a contact with the same phone or email as a client is already there', () => {
  const clients = [{ phone: '561-555-0101', email: '' }, { phone: '', email: 'Office@Sunny.com' }];
  assert.equal(alreadyClient({ name: 'J', phone: '+1 (561) 555-0101', email: '', address: '' }, clients), true);
  assert.equal(alreadyClient({ name: 'S', phone: '', email: 'office@sunny.com ', address: '' }, clients), true);
  assert.equal(alreadyClient({ name: 'N', phone: '305 111 2222', email: '', address: '' }, clients), false);
  assert.equal(alreadyClient({ name: 'E', phone: '', email: '', address: '' }, clients), false);
});
