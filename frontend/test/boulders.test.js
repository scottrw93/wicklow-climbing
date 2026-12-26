import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  orderedTopoPhotos,
  boulderLabels,
  boulderPhotos,
  editBoulder,
  canGroup,
  groupSector,
  moveToBoulder,
} from '../src/climbing/boulders.ts';
import { editDetails, reviewDraft } from '../src/editing/guideDraft.js';
import { validateGuide } from '../server/validate.js';
import { sharedTopoLines } from '../src/topos/topoGeometry.js';

const base = JSON.parse(readFileSync(new URL('../public/wicklow.json', import.meta.url)));
const area = base.crags.find((c) => c.id === 'the-scalp');
const target = area.sectors.find((s) => s.id === 'rotherys-rocks');

test('each boulder shares its topo with the associated problems', () => {
  validateGuide(base);
  const lines = sharedTopoLines(area);
  for (const rock of target.rocks) {
    const photos = boulderPhotos(target, rock);
    assert.ok(photos.length);
    const mapped = photos.flatMap((p) => lines.get(p.src).map((line) => line.climbId));
    assert.deepEqual(
      new Set(mapped),
      new Set(target.climbs.filter((c) => c.rockId === rock.id).map((c) => c.id)),
    );
  }
});

test('ungrouping preserves all problems and lines', () => {
  const change = editBoulder(target, target.rocks[0], null);
  const next = editDetails(target, change);
  assert.equal(next.rocks.length, target.rocks.length - 1);
  assert.equal(next.climbs.length, target.climbs.length);
  assert.deepEqual(
    next.climbs.map((c) => c.photos),
    target.climbs.map((c) => c.photos),
  );
  assert.ok(!next.climbs.some((c) => c.rockId === target.rocks[0].id));
});

test('moving an existing sector preserves its routes and photos through draft review', () => {
  const source = area.sectors.find((s) => canGroup(s, target) && s.photos?.length);
  const sectors = groupSector(area, target, source, source.name);
  const group = sectors.find((s) => s.id === target.id);
  assert.equal(sectors.length, area.sectors.length - 1);
  assert.equal(group.climbs.length, target.climbs.length + source.climbs.length);
  assert.deepEqual(boulderPhotos(group, group.rocks.at(-1)), source.photos);
  const guide = { ...base, crags: base.crags.map((c) => (c === area ? { ...area, sectors } : c)) };
  const result = reviewDraft({ base, guide });
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.merged, guide);
  validateGuide(guide);
});

test('moving a problem appends it to the boulder and preserves the original topo', () => {
  const item = target.climbs[0];
  const destination = target.climbs[1].rockId;
  const moved = moveToBoulder(target, item, destination);
  assert.equal(moved.length, target.climbs.length);
  assert.equal(moved.filter((route) => route.id === item.id).length, 1);
  assert.deepEqual(moved.filter((route) => route.rockId === destination).at(-1), {
    ...item,
    rockId: destination,
  });
  assert.equal(moveToBoulder(target, item, item.rockId), target.climbs);
  assert.equal(moveToBoulder(target, item, 'unknown'), target.climbs);
  assert.equal(moveToBoulder(target, { ...item, type: 'Sport' }, destination), target.climbs);
});

test('topo labels follow boulder names and number only views of the same rock', () => {
  const sector = {
    photos: ['a', 'b', 'c', 'd'].map((src) => ({ src, alt: 'Old sector title' })),
    rocks: [
      { id: 'one', name: 'Dark Angle' },
      { id: 'two', name: 'Right Slap' },
    ],
    climbs: [
      { rockId: 'one', photos: [{ src: 'c' }, { src: 'a' }] },
      { rockId: 'two', photos: [{ src: 'b' }] },
    ],
  };
  const labels = boulderLabels(sector);
  assert.deepEqual(
    sector.photos.map((p) => labels.get(p.src)),
    ['Dark Angle · View 1', 'Right Slap', 'Dark Angle · View 2', undefined],
  );
  assert.deepEqual(
    orderedTopoPhotos(sector.photos, labels).map((p) => p.src),
    ['a', 'c', 'b', 'd'],
  );
  assert.deepEqual(orderedTopoPhotos([sector.photos[2]], labels), [sector.photos[2]]);
  assert.deepEqual(
    sector.photos.map((p) => p.src),
    ['a', 'b', 'c', 'd'],
  );
  sector.rocks[1].name = 'Renamed';
  assert.equal(boulderLabels(sector).get('b'), 'Renamed');
});
