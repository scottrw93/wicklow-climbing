import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allTypes, searchGuide } from '../src/guide/guideSearch.ts';

const route = { name: 'Professor Oak', type: 'Boulder', grade: '6A', rockId: 'tower' };
const sector = { name: 'Rocks', rocks: [{ id: 'tower', name: 'Tower Ridge' }], climbs: [route] };
const scalp = { name: 'Scalp', sectors: [sector, { name: 'Empty', climbs: [] }] };
const crags = [
  scalp,
  { name: 'Luggala', sectors: [{ name: 'Gully', climbs: [{ name: 'Oak', type: 'Sport' }] }] },
];

test('the list respects selection while the map retains other crags and empty sectors', () => {
  const view = searchGuide(crags, scalp, sector, ' ', allTypes);
  assert.equal(view.hasFilters, false);
  assert.equal(view.climbCount, 2);
  assert.deepEqual(view.types, [allTypes, 'Boulder', 'Sport']);
  assert.deepEqual(view.results, [{ area: scalp, group: sector, item: route }]);
  assert.equal(view.mapGroups.length, 2);
  assert.equal(view.mapGroups[0].sectors.length, 2);
});

test('filtering matches terms across boulder, route and grade and hides empty map groups', () => {
  const view = searchGuide(crags, null, null, '  tower   OAK 6a ', 'Boulder');
  assert.equal(view.results[0].item, route);
  assert.deepEqual(view.mapGroups, [{ crag: scalp, sectors: [{ sector, climbs: [route] }] }]);
  assert.equal(searchGuide(crags, null, null, 'tower', 'Sport').results.length, 0);
});
