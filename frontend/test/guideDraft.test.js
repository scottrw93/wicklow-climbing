import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editDetails, editOutline, newEntry, reviewDraft } from '../src/guideDraft.js';

const base = { crags: [{ id: 'a', name: 'A', sectors: [{ id: 'west', name: 'West', description: 'Old' }] }, { id: 'b', name: 'B' }] };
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
  const photo = { src: '/photos/west.jpg', alt: 'Wall', topo: { points: [[0, 1], [1, 0]] } };
  const entry = { photos: [photo], lengthMetres: 15 };
  const updated = editDetails(entry, { lengthMetres: null, photos: [{ src: photo.src, alt: 'West', caption: '' }] });
  assert.deepEqual(updated, { photos: [{ ...photo, alt: 'West' }] });
  assert.throws(() => editDetails(entry, { details: [{ label: 'Link', text: '', url: 'javascript:void(0)' }] }));
  assert.throws(() => editDetails(entry, { topoNumber: 1.5 }));
});

test('outlines close and reject degenerate shapes', () => {
  const points = [[0, 0], [1, 0], [0, 1]];
  assert.deepEqual(editOutline({}, { kind: 'area', points }).outline.coordinates, [[...points, points[0]]]);
  assert.throws(() => editOutline({}, { kind: 'area', points: [[1,1],[2,2],[3,3]] }));
});

test('create nested entries and avoid duplicate links', () => {
  const crag = newEntry('crag', { name: 'Á B' }, [{ id: 'a-b', name: 'A-B' }]);
  assert.equal(crag.id, 'a-b-2');
  const sector = newEntry('sector', { name: 'Lower' }, []);
  const climb = newEntry('climb', { name: 'One', start: 'Left', grade: '5+', type: 'Sport', feature: 'Lower',
    photo: { src: '/photo', alt: 'Wall', topo: { points: [] } } }, []);
  assert.equal(climb.gradeSystem, 'French sport');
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
