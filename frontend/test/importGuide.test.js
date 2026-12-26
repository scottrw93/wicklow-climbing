import test from 'node:test';
import assert from 'node:assert/strict';
import { previewGuide } from '../src/editing/importGuide.js';

const base = {
  id: 'wicklow',
  name: 'Wicklow',
  country: 'Ireland',
  isDemo: false,
  crags: [{ id: 'first', name: 'First', sectors: [] }],
};
const current = structuredClone(base);
current.crags[0].name = 'Local';
const draft = { base, guide: current };

test('JSON import previews additions and preserves local edits without modifying either guide', () => {
  const incoming = structuredClone(base);
  incoming.crags.push({ id: 'extra', name: 'Extra', sectors: [{ id: 'one', name: 'One', climbs: [] }] });
  const result = previewGuide(JSON.stringify(incoming), current, draft);
  assert.deepEqual(result.changes, ['Add Extra']);
  assert.equal(result.guide.crags[0].name, 'Local');
  assert.equal(result.sectors, 1);
  assert.equal(current.crags.length, 1);
  assert.equal(base.crags[0].name, 'First');
});

test('JSON import reports removals, invalid files, patches and conflicts', () => {
  const incoming = { ...base, crags: [] };
  assert.deepEqual(previewGuide(JSON.stringify(incoming), base).changes, ['Remove First']);
  assert.throws(() => previewGuide(JSON.stringify(incoming), current, draft), /conflicts/);
  assert.throws(() => previewGuide('not JSON', base), /Cannot read/);
  assert.throws(() => previewGuide('{}', base), /Invalid Wicklow/);
  assert.throws(() => previewGuide('{"edits":[]}', base), /patch/);
});
