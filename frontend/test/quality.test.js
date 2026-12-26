import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkGuide } from '../src/quality/checkGuide.ts';
import { checkPaths, changedLinks } from '../scripts/guide-preview.mjs';
import { file } from '../src/editing/patch.js';

const pin = { latitude: 53, longitude: -6 };
const photo = {
  src: '/photos/one.jpg',
  topo: {
    points: [
      [0, 1],
      [1, 0],
    ],
  },
};
const climb = {
  id: 'route',
  name: 'Route',
  type: 'Boulder',
  topoNumber: 1,
  start: 'Sit.',
  line: 'Up the edge.',
  rockId: 'rock',
  photos: [photo],
};
const area = { ...pin, description: 'A test area.' };
const sector = {
  ...area,
  id: 'sector',
  name: 'Sector',
  rocks: [{ ...pin, id: 'rock', name: 'Rock' }],
  climbs: [climb, { ...climb, id: 'second', topoNumber: 2 }],
};
const guide = { crags: [{ ...area, id: 'area', name: 'Area', sectors: [sector] }] };
test('sharing a topo is valid and climbs do not require individual pins', () => {
  assert.deepEqual(checkGuide(guide), []);
});
test('checks detect missing pins, lines, descriptions, assignments, duplicate files and numbers', () => {
  const copy = structuredClone(guide);
  const s = copy.crags[0].sectors[0];
  delete s.rocks[0].latitude;
  Object.assign(s.climbs[1], {
    photos: [{ src: '/photos/two.jpg' }],
    topoNumber: 1,
    rockId: 'missing',
    start: '',
  });
  const findings = checkGuide(copy, [['/photos/one.jpg', '/photos/two.jpg']]);
  assert.deepEqual(findings.map((f) => f.check).sort(), [
    'boulder',
    'coordinates',
    'description',
    'number',
    'photo',
    'topo',
  ]);
  assert.equal(findings.find((f) => f.check === 'coordinates').path, 'area/sector/rock/rock');
});
test('preview change links use IDs of edited climbs and parents only', () => {
  const copy = structuredClone(guide);
  copy.crags[0].sectors[0].climbs[1].name = 'Changed';
  assert.deepEqual(changedLinks(guide, copy), ['area/sector/second', 'area/sector', 'area']);
});
test('previews reject code, unrelated files and invalid upload paths', () => {
  checkPaths([file, 'frontend/public/photos/uploads/' + 'a'.repeat(64) + '.webp']);
  for (const extra of [
    'frontend/src/App.tsx',
    'frontend/public/_worker.js',
    'frontend/public/photos/uploads/../photo.webp',
  ]) {
    assert.throws(() => checkPaths([file, extra]));
  }
  assert.throws(() => checkPaths([]));
});
