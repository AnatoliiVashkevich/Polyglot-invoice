// "Fill in from…" a photo or a PDF: the words read on the picture → frames to tap → the client's fields.
// Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  clearRow,
  emailIn,
  fillEmpty,
  framesOf,
  kindOf,
  linesOfBlocks,
  phoneIn,
  startPicks,
  startZoom,
  tapFrame,
  valuesOf,
  withoutLabel,
  type FieldKey,
  type Frame,
  type OcrWord,
} from './ocr-fields.ts';

// a line of words, 20 px high, each word as wide as its letters, one letter's gap between them unless a gap is given
function line(y: number, ...parts: (string | number)[]): OcrWord[] {
  let x = 10;
  const words: OcrWord[] = [];
  for (const p of parts) {
    if (typeof p === 'number') x += p;
    else
      for (const text of p.split(' ')) {
        words.push({ text, conf: 90, box: { x, y, w: text.length * 10, h: 20 } });
        x += text.length * 10 + 10;
      }
  }
  return words;
}

const frame = (key: string, text: string, y = 0): Frame => ({ key, page: 1, text, box: { x: 0, y, w: 100, h: 20 } });
const everyField = () => true;

test('frames: a line is a frame; a phone number or an email in it gets its own, with its label', () => {
  const frames = framesOf([
    line(0, 'Ann Lee (561) 555-0101'),
    line(30, 'Email: ann@x.com Tel: +1 561.555.0102'),
    line(60, '12 Palm Ave, Boca Raton'),
  ]);
  assert.deepEqual(
    frames.map((f) => f.text),
    ['Ann Lee', '(561) 555-0101', 'Email: ann@x.com', 'Tel: +1 561.555.0102', '12 Palm Ave, Boca Raton'],
  );
  assert.deepEqual(frames[0].box, { x: 10, y: 0, w: 70, h: 20 });
  assert.equal(new Set(frames.map((f) => f.key)).size, frames.length);
});

test('frames: a wide gap splits a line (two columns); specks and words the reader is not sure of are left out', () => {
  const unsure = { text: 'Kq7', conf: 12, box: { x: 300, y: 90, w: 30, h: 20 } };
  const frames = framesOf([line(0, 'John Smith', 200, 'Invoice 1024'), line(30, '|'), line(60, '•', '—'), [unsure], line(90, 'a')]);
  assert.deepEqual(frames.map((f) => f.text), ['John Smith', 'Invoice 1024']);
  assert.deepEqual(framesOf([]), []);
});

test('phone numbers as people write them; zip codes, dates and amounts are not phone numbers', () => {
  assert.equal(phoneIn('Tel: (561) 555-0101'), '(561) 555-0101');
  assert.equal(phoneIn('+1 561.555.0101'), '+1 561.555.0101');
  assert.equal(phoneIn('5615550101'), '5615550101');
  assert.equal(phoneIn('Моб.: +7 912 345-67-89'), '+7 912 345-67-89');
  assert.equal(phoneIn('+380 50 123 4567'), '+380 50 123 4567');
  assert.equal(phoneIn('561 555 0101 33431'), '561 555 0101'); // a zip code right after it
  assert.equal(phoneIn('Boca Raton, FL 33431-1234'), '');
  assert.equal(phoneIn('2026-12-09 10:30'), '');
  assert.equal(phoneIn('12.09.2026'), '');
  assert.equal(phoneIn('Invoice #10234567'), '');
  assert.equal(phoneIn('4111 1111 1111 1111'), '');
  assert.equal(phoneIn('Call 561-555-0101: any time'), '561-555-0101');
});

test('emails: cleaned (spaces around @, capitals, Cyrillic look-alike letters); kinds of text', () => {
  assert.equal(emailIn('E-mail: Ann.Lee@Example.com.'), 'ann.lee@example.com');
  assert.equal(emailIn('ann @ x.com'), 'ann@x.com');
  assert.equal(emailIn('аnn@х.com'), 'ann@x.com'); // а and х are Cyrillic here
  assert.equal(emailIn('no email here'), '');
  assert.equal(kindOf('5615550101@txt.att.net'), 'email');
  assert.equal(kindOf('Cell: 561-555-0101'), 'phone');
  assert.equal(kindOf('12 Palm Ave'), 'text');
});

test('a label before ":" is not part of the value', () => {
  assert.equal(withoutLabel('Name: Ann Lee'), 'Ann Lee');
  assert.equal(withoutLabel('Service address: 12 Palm Ave,'), '12 Palm Ave');
  assert.equal(withoutLabel('Адрес: ул. Ленина 5'), 'ул. Ленина 5');
  assert.equal(withoutLabel('Mr. John Smith'), 'Mr. John Smith');
  assert.equal(withoutLabel('10:30'), '10:30');
});

test('taps: the name, then the address and its 2nd line; a phone and an email find their rows by themselves', () => {
  let s = startPicks(everyField);
  assert.equal(s.current, 'name');
  s = tapFrame(s, frame('a', 'Tel: 561-555-0101'), everyField); // tapped before the name: still goes to the phone
  assert.equal(s.current, 'name');
  s = tapFrame(s, frame('b', 'Ann Lee'), everyField);
  assert.equal(s.current, 'address');
  s = tapFrame(s, frame('d', 'Boca Raton, FL 33431', 60), everyField); // the 2nd line tapped first
  s = tapFrame(s, frame('c', '12 Palm Ave', 30), everyField);
  s = tapFrame(s, frame('e', 'ann@x.com'), everyField);
  assert.equal(s.current, 'address');
  assert.deepEqual(valuesOf(s.picks), { name: 'Ann Lee', phone: '561-555-0101', email: 'ann@x.com', address: '12 Palm Ave, Boca Raton, FL 33431' });
});

test('taps: a frame tapped again is taken back; a tapped row gets the next tap; ✕ clears a row', () => {
  let s = startPicks(everyField);
  s = tapFrame(s, frame('n', 'Ann Lee'), everyField);
  s = tapFrame(s, frame('n', 'Ann Lee'), everyField); // taken back: the name is highlighted again
  assert.deepEqual(s.picks.name, []);
  assert.equal(s.current, 'name');
  s = { ...s, current: 'phone' }; // the Phone row tapped: a number the reader misread goes there
  s = tapFrame(s, frame('p', '(561) 55S-0101'), everyField);
  assert.equal(valuesOf(s.picks).phone, '(561) 55S-0101');
  assert.equal(s.current, 'name');
  s = tapFrame(s, frame('n2', 'Bob Stone'), everyField);
  s = clearRow(s, 'name');
  assert.deepEqual(s.picks.name, []);
  assert.equal(s.current, 'name');
});

test('taps: what is already filled in the form is not offered; a phone tapped then changes nothing', () => {
  const open = (f: FieldKey) => f !== 'name' && f !== 'phone'; // the name and the phone are typed already
  let s = startPicks(open);
  assert.equal(s.current, 'address');
  const tapped = tapFrame(s, frame('p', '561-555-0101'), open);
  assert.equal(tapped.blocked, 'phone');
  assert.deepEqual(tapped.picks, s.picks);
  s = tapFrame(s, frame('a', '12 Palm Ave'), open);
  assert.equal(valuesOf(s.picks).address, '12 Palm Ave');
});

test('fill in: only the empty fields get a value; what is typed stays', () => {
  const form = { name: 'Ann', phone: '', email: ' ', address: '', notes: 'gate code 12' };
  const { form: out, filled } = fillEmpty(form, { name: 'Ann Lee', phone: '561-555-0101', email: 'ann@x.com', address: '' });
  assert.deepEqual(out, { name: 'Ann', phone: '561-555-0101', email: 'ann@x.com', address: '', notes: 'gate code 12' });
  assert.deepEqual(filled, ['phone', 'email']);
  assert.deepEqual(fillEmpty(out, { phone: '305-111-2222' }).filled, []);
});

test('the first zoom: lines close together are enlarged for a finger (at most 5 times); lines far apart are not', () => {
  const lines = (apart: number) => [0, 1, 2].map((i) => ({ ...frame(`l${i}`, 'text', i * apart), box: { x: 0, y: i * apart, w: 300, h: 30 } }));
  const dense = lines(40); // a card or a paper: lines 40 px apart on the picture
  assert.equal(startZoom(dense, 0.1), 0.5); // 4 px apart on the screen → 5 times
  assert.equal(startZoom(dense, 0.4), 0.4 * 2); // 16 px → 32 px
  assert.equal(startZoom(dense, 1), 1); // 40 px apart: as it is
  const chat = lines(120); // a phone's screenshot: bubbles far apart
  assert.equal(startZoom(chat, 0.5), 0.5); // 60 px apart, text 15 px: whole lines stay in sight
  assert.equal(startZoom([], 0.3), 0.3);
});

test('the reader’s blocks → the words of each line', () => {
  const bbox = { x0: 10, y0: 5, x1: 40, y1: 25 };
  const blocks = [{ paragraphs: [{ lines: [{ words: [{ text: 'Ann', confidence: 91, bbox }] }, { words: [] }] }] }];
  assert.deepEqual(linesOfBlocks(blocks), [[{ text: 'Ann', conf: 91, box: { x: 10, y: 5, w: 30, h: 20 } }], []]);
  assert.deepEqual(linesOfBlocks(null), []);
});
