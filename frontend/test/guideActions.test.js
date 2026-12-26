import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideActions } from '../src/editing/guideActions.ts';

const rock = { id: 'tower', name: 'Tower', locationPrecision: 'approximate' };
const sector = {
  id: 'rocks',
  latitude: 53,
  longitude: -6,
  rocks: [rock],
  climbs: [
    { id: 'a', topoNumber: 1 },
    { id: 'b', topoNumber: 2 },
  ],
};
const crag = { id: 'scalp', sectors: [sector] };
const guide = { crags: [crag, { id: 'other' }] };

test('a boulder pin is a single draft update that leaves the sector pin unchanged', () => {
  const changes = [];
  const actions = guideActions(guide, (next) => changes.push(next), crag, sector);
  actions.saveLocation({ latitude: 53.1, longitude: -6.2 }, rock);
  assert.equal(changes.length, 1);
  const next = changes[0].crags[0].sectors[0];
  assert.deepEqual(next.rocks, [{ id: 'tower', name: 'Tower', latitude: 53.1, longitude: -6.2 }]);
  assert.equal(next.latitude, 53);
  assert.equal(next.longitude, -6);
  assert.equal(next.climbs, sector.climbs);
  assert.equal(changes[0].crags[1], guide.crags[1]);
  assert.equal(rock.latitude, undefined);
});

test('moving a climb renumbers both routes without mutating the published order', () => {
  let draft;
  guideActions(
    guide,
    (next) => {
      draft = next;
    },
    crag,
    sector,
    sector.climbs[1],
  ).saveEntry({ topoNumber: 1 });
  assert.deepEqual(draft.crags[0].sectors[0].climbs, [
    { id: 'b', topoNumber: 1 },
    { id: 'a', topoNumber: 2 },
  ]);
  assert.equal(sector.climbs[0].id, 'a');
});
