// 📎 The task's photos and PDFs on the screen, and what "Save entry" sends. Run: cd web && npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { filesChanged, jpegName, kindOf, shownFiles, type PickedFile, type SavedFile } from './task-files.ts';

const order: SavedFile = { name: '20261210120000000-ab12-V29yaw.pdf', kind: 'pdf', title: 'Work order 4417.pdf' };
const photo: SavedFile = { name: '20261210120001000-cd34-SU1H.jpg', kind: 'photo', title: 'IMG.jpg' };
const fresh: PickedFile = { key: 'k1', uri: 'blob:new-photo', kind: 'photo', title: 'image.jpg' };

test('the task shows the saved files, minus the ones marked to remove, then the ones picked now', () => {
  assert.deepEqual(
    shownFiles([order, photo], [photo.name], [fresh]).map((f) => [f.title, f.saved ?? f.uri]),
    [
      ['Work order 4417.pdf', order.name],
      ['image.jpg', 'blob:new-photo'],
    ],
  );
  assert.deepEqual(shownFiles([], [], []), []);
});

test('"Save entry" has work only when a file was picked or marked to remove', () => {
  assert.equal(filesChanged([], []), false);
  assert.equal(filesChanged([photo.name], []), true);
  assert.equal(filesChanged([], [fresh]), true);
});

test('only photos and PDFs are taken, even without a type; a photo goes up as a JPEG', () => {
  assert.equal(kindOf({ type: 'application/pdf', name: 'order' }), 'pdf');
  assert.equal(kindOf({ type: '', name: 'Заказ.PDF' }), 'pdf');
  assert.equal(kindOf({ type: 'image/jpeg', name: 'image.jpg' }), 'photo');
  assert.equal(kindOf({ type: '', name: 'IMG_1234.HEIC' }), 'photo');
  assert.equal(kindOf({ type: 'image/gif', name: 'funny.gif' }), null);
  assert.equal(kindOf({ type: 'text/plain', name: 'notes.txt' }), null);
  assert.equal(jpegName('IMG_1234.HEIC'), 'IMG_1234.jpg');
  assert.equal(jpegName('kitchen'), 'kitchen.jpg');
  assert.equal(jpegName('.png'), 'photo.jpg');
});
