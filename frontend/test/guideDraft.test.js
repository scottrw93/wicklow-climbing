import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  numberClimbs,
  positionClimb,
  moveItem,
  attachRouteTopo,
  attachTopo,
  editDetails,
  editOutline,
  newEntry,
  reviewDraft,
} from '../src/editing/guideDraft.js';

const base = {
  crags: [
    { id: 'a', name: 'A', sectors: [{ id: 'west', name: 'West', description: 'Old' }] },
    { id: 'b', name: 'B' },
  ],
};
const guide = structuredClone(base);
guide.crags[0].sectors[0].description = 'New';

test('merge follows IDs and preserves newer changes elsewhere', () => {
  const latest = structuredClone(base);
  latest.crags.reverse();
  latest.crags[1].sectors[0].name = 'West Face';
  const { merged, conflicts } = reviewDraft({ base, guide }, latest);
  assert.deepEqual(conflicts, []);
  assert.equal(merged.crags[1].sectors[0].description, 'New');
  assert.equal(merged.crags[1].sectors[0].name, 'West Face');
  assert.equal(latest.crags[1].sectors[0].description, 'Old');
  assert.deepEqual(reviewDraft({ base, guide }, guide).changes, []);
});

test('same-field edits and deleted entries conflict', () => {
  const latest = structuredClone(base);
  latest.crags[0].sectors[0].description = 'Different';
  assert.deepEqual(reviewDraft({ base, guide }, latest).conflicts, ['A / West · description']);
  latest.crags.shift();
  assert.deepEqual(reviewDraft({ base, guide }, latest).conflicts, ['A']);
});

test('photo edits preserve drawn lines and reject invalid links', () => {
  const photo = {
    src: '/photos/west.jpg',
    alt: 'Wall',
    topo: {
      points: [
        [0, 1],
        [1, 0],
      ],
    },
  };
  const entry = { photos: [photo], lengthMetres: 15 };
  const updated = editDetails(entry, {
    lengthMetres: null,
    photos: [{ src: photo.src, alt: 'West', caption: '' }],
  });
  assert.deepEqual(updated, { photos: [{ ...photo, alt: 'West' }] });
  assert.throws(() =>
    editDetails(entry, { details: [{ label: 'Link', text: '', url: 'javascript:void(0)' }] }),
  );
  assert.throws(() => editDetails(entry, { topoNumber: 1.5 }));
});

test('outlines close and reject degenerate shapes', () => {
  const points = [
    [0, 0],
    [1, 0],
    [0, 1],
  ];
  assert.deepEqual(editOutline(points).coordinates, [[...points, points[0]]]);
  assert.throws(() =>
    editOutline([
      [1, 1],
      [2, 2],
      [3, 3],
    ]),
  );
});

test('create nested entries and avoid duplicate links', () => {
  const crag = newEntry('crag', { name: 'Á B' }, [{ id: 'a-b', name: 'A-B' }]);
  assert.equal(crag.id, 'a-b-2');
  const sector = newEntry('sector', { name: 'Lower' }, []);
  const climb = newEntry(
    'climb',
    {
      name: 'One',
      start: 'Left',
      grade: '5+',
      type: 'Sport',
      photo: { src: '/photo', alt: 'Wall', topo: { points: [] } },
    },
    [],
  );
  assert.equal(climb.gradeSystem, 'French sport');
  assert.ok(!('feature' in climb));
  assert.equal(climb.photos[0].topo, undefined);
  sector.climbs.push(climb);
  crag.sectors.push(sector);
  const updated = { crags: [...base.crags, crag] };
  assert.deepEqual(reviewDraft({ base, guide: updated }).merged, updated);
  assert.throws(() => newEntry('crag', { name: 'Á B' }, [crag]));
});

test('removing an entry conflicts with remote changes inside it', () => {
  const removed = { crags: [base.crags[1]] };
  assert.deepEqual(reviewDraft({ base, guide: removed }).merged, removed);
  const result = reviewDraft({ base, guide: removed }, guide);
  assert.equal(result.conflicts.length, 1);
  assert.deepEqual(result.merged, guide);
});

test('changing order preserves edits and flags competing reorders', () => {
  const initial = { crags: [...base.crags, { id: 'c', name: 'C' }] };
  const draft = { base: initial, guide: { crags: [...initial.crags].reverse() } };
  assert.deepEqual(reviewDraft(draft).merged, draft.guide);
  const latest = structuredClone(initial);
  latest.crags.push(latest.crags.shift());
  assert.equal(reviewDraft(draft, latest).conflicts.length, 1);
});

test('a remote boulder removal conflicts with a newly linked climb', () => {
  const sector = { id: 's', name: 'S', climbs: [], rocks: [{ id: 'r', name: 'Rock' }] };
  const base = { crags: [{ id: 'c', name: 'Crag', sectors: [sector] }] };
  const guide = structuredClone(base);
  guide.crags[0].sectors[0].climbs.push({ id: 'new', name: 'New', rockId: 'r' });
  assert.deepEqual(reviewDraft({ base, guide }).merged, guide);
  const latest = structuredClone(base);
  latest.crags[0].sectors[0].rocks = [];
  assert.equal(reviewDraft({ base, guide }, latest).conflicts.length, 1);
});

test('a route line adds one shared face without copying the line to the sector', () => {
  const sector = { climbs: [{ id: 'one' }, { id: 'two' }] };
  const photo = { src: '/photos/face.webp', alt: 'Slab', blob: 'local only' };
  const points = [
    [0.35, 0.9],
    [0.2, 0.1],
  ];
  const first = attachRouteTopo(sector, 'one', photo, points);
  const both = attachRouteTopo(first, 'two', first.climbs[0].photos[0], points.toReversed());
  assert.deepEqual(both.photos, [{ src: photo.src, alt: photo.alt }]);
  assert.deepEqual(
    both.climbs.map((route) => route.photos[0].topo.points),
    [points, points.toReversed()],
  );
  assert.equal(first.climbs[0].photos[0].blob, undefined);
  assert.equal(sector.photos, undefined);
  assert.throws(() => attachRouteTopo(sector, 'unknown', photo, points));
});

test('topo edits keep existing photo metadata and remove only the chosen line', () => {
  const photo = { src: '/photos/face.webp', alt: 'Crack', caption: 'East' };
  const updated = attachTopo({ photos: [photo] }, photo, [
    [0, 1],
    [1, 0],
  ]);
  assert.equal(updated.photos.length, 1);
  assert.equal(updated.photos[0].caption, 'East');
  assert.deepEqual(attachTopo(updated, photo, null).photos, [photo]);
  assert.throws(() => attachTopo(updated, photo, [[0, 0]]));
});

test('moving routes preserves IDs and renumbers the sector, even across a remote rename', () => {
  const routes = [
    { id: 'a', name: 'A', topoNumber: 1 },
    { id: 'b', name: 'B', topoNumber: 2 },
    { id: 'c', name: 'C', topoNumber: 3 },
  ];
  const moved = numberClimbs(moveItem(routes, 0, 2));
  assert.deepEqual(
    moved.map((item) => item.topoNumber),
    [1, 2, 3],
  );
  assert.deepEqual(
    routes.map((item) => item.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(positionClimb(moved, moved[2], 1), routes);
  assert.deepEqual(
    numberClimbs(routes.slice(1)).map((x) => x.topoNumber),
    [1, 2],
  );
  assert.deepEqual(
    positionClimb(routes, { id: 'new' }, 2).map((x) => x.id),
    ['a', 'new', 'b', 'c'],
  );
  assert.throws(() => positionClimb(routes, routes[0], 4));
  const wrap = (climbs) => ({ crags: [{ id: 'x', sectors: [{ id: 'y', climbs }] }] });
  const result = reviewDraft(
    { base: wrap(routes), guide: wrap(moved) },
    wrap(routes.map((item) => (item.id === 'a' ? { ...item, name: 'Updated' } : item))),
  );
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.merged.crags[0].sectors[0].climbs[2].name, 'Updated');
});

test('editing one note preserves neighbours without optional URLs', () => {
  const details = [
    { label: 'Access', text: 'Gate' },
    { label: 'Parking', text: 'Trail' },
  ];
  const edited = editDetails({ details }, { details: [{ ...details[0], text: 'Stile' }, details[1]] });
  assert.deepEqual(edited.details[1], details[1]);
  assert.equal(edited.details[0].text, 'Stile');
});

test('climb types determine grade systems and reject incompatible grades', () => {
  const sport = newEntry('climb', { name: 'Test', start: 'Left', type: 'Sport', grade: '6a' }, []);
  assert.equal(sport.gradeSystem, 'French sport');
  const trad = editDetails(sport, { type: 'Trad', grade: 'E1 5c' });
  assert.equal(trad.gradeSystem, 'UK trad');
  assert.equal(editDetails(trad, { gradeSystem: 'Font' }).gradeSystem, 'UK trad');
  const boulder = editDetails(trad, { type: 'Boulder', grade: '6A+' });
  assert.equal(boulder.gradeSystem, 'Font');
  assert.throws(() => editDetails(trad, { grade: 'E1 5b/c' }));
  assert.throws(() => editDetails(boulder, { grade: '6a' }));
  assert.throws(() => editDetails(sport, { type: 'Trad' }));
});
