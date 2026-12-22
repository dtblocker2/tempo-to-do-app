import assert from 'node:assert/strict';
import { hasMediaRefs, mediaRefsIn, stripMediaData } from '../src/lib/mediaStore';
import { createSeedData } from '../src/lib/seed';
import type { AppData } from '../src/types';

const seed = createSeedData();
const img = `data:image/png;base64,${'A'.repeat(200)}`;
const font = `data:font/ttf;base64,${'B'.repeat(120)}`;
const data: AppData = {
  ...seed,
  diaries: [
    {
      id: 'd1', date: '2026-12-22', kind: 'drawing', title: 'Sketch', content: '![](tempo-img:i1)', font: 'serif',
      color: '#1b2033', style: 'plain', images: [{ id: 'i1', name: 'photo.png', dataUrl: img }],
      attachments: [{ id: 'a1', name: 'note.pdf', type: 'application/pdf', dataUrl: img, thumb: img }],
      background: img, drawing: img,
      canvas: {
        version: 1, width: 100, height: 100, baselineHeight: 100, paper: 'white', activeLayerId: 'l1',
        layers: [{ id: 'l1', name: 'Layer 1', visible: true, objects: [{ id: 'o1', kind: 'image', x: 0, y: 0, w: 10, h: 10, dataUrl: img }] }],
      },
      createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z',
    },
  ],
  diaryFonts: [{ id: 'f1', name: 'Mine', family: 'tempo-font-1', dataUrl: font, format: 'ttf' }],
  diaryFiles: [{ id: 'df1', name: 'voice.m4a', type: 'audio/mp4', dataUrl: img, thumb: img }],
  trash: [
    {
      id: 'tr1', kind: 'diary', deletedAt: '2026-12-22T00:00:00.000Z', title: 'Old',
      data: {
        id: 'd2', date: '2026-12-01', title: 'Old', content: '', font: 'serif', color: '#1b2033', style: 'card',
        images: [{ id: 'i2', name: 'old.png', dataUrl: img }], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
      },
    },
  ],
};

const { clean, records } = stripMediaData(data);
assert.equal(hasMediaRefs(data), false, 'running data keeps real data URLs');
assert.equal(hasMediaRefs(clean), true, 'saved data holds only links');
assert.ok(!JSON.stringify(clean).includes('data:image'), 'no image data left in the save');
assert.ok(!JSON.stringify(clean).includes('data:font'), 'no font data left in the save');
assert.equal(clean.diaries[0].images[0].dataUrl.startsWith('tempo-media:'), true);
assert.equal(clean.diaries[0].drawing?.startsWith('tempo-media:'), true);
assert.equal(clean.diaries[0].background?.startsWith('tempo-media:'), true);
assert.equal(clean.diaries[0].attachments?.[0].dataUrl.startsWith('tempo-media:'), true);
assert.equal(clean.diaries[0].canvas?.layers[0].objects[0] && (clean.diaries[0].canvas.layers[0].objects[0] as { dataUrl: string }).dataUrl.startsWith('tempo-media:'), true);
assert.equal(clean.diaryFonts?.[0].dataUrl.startsWith('tempo-media:'), true);
assert.equal(clean.diaryFiles?.[0].dataUrl.startsWith('tempo-media:'), true);
const trashDiary = clean.trash?.[0].data as { images: { dataUrl: string }[] };
assert.equal(trashDiary.images[0].dataUrl.startsWith('tempo-media:'), true);
// Same image in several fields is stored once.
assert.equal(records.filter((r) => r.dataUrl === img).length, 1, 'one record for the image');
assert.equal(records.filter((r) => r.dataUrl === font).length, 1, 'one record for the font');
assert.equal(records.filter((r) => r.kind === 'font').length, 1);
// The original running data is not changed.
assert.equal(data.diaries[0].images[0].dataUrl, img);
// Links can be found again for cleanup.
const ids = new Set(records.map((r) => r.id));
assert.ok(mediaRefsIn(clean).size >= 2);
for (const id of ids) assert.ok(mediaRefsIn(clean).has(id), 'every saved file has a link');
// A second pass is a no-op.
const again = stripMediaData(clean);
assert.equal(again.records.length, 0);
assert.equal(again.clean, clean);
console.log('ok - media store: diary images, drawings, attachments and fonts move to links, one record per file');
console.log('media checks passed.');
