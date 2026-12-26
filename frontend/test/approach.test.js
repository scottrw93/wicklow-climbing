import test from 'node:test';
import assert from 'node:assert/strict';
import { walkingTime, pathDistance } from '../src/guide/approach.js';
import { editDetails } from '../src/editing/guideDraft.js';

test('walking estimates are independent of horizontal path length', () => {
  assert.equal(walkingTime(40), '40 min');
  assert.equal(walkingTime(60), '1 hr');
  assert.equal(walkingTime(75), '1 hr 15 min');
  const coordinates = [
    [0, 0],
    [0, 0.005],
    [0.005, 0.005],
  ];
  assert.equal(pathDistance(coordinates.slice(0, 2)), '556 m');
  assert.equal(pathDistance(coordinates), '1.1 km');
  const approachPath = { type: 'LineString', coordinates };
  const entry = editDetails({}, { approachPath, approachMinutes: 45 });
  assert.deepEqual(editDetails(entry, { approachPath: null }), { approachMinutes: 45 });
  assert.deepEqual(editDetails(entry, { approachMinutes: null }), { approachPath });
  assert.throws(() => editDetails(entry, { approachMinutes: -3 }));
});
