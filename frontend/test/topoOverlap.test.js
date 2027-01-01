import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topoPieces, topoHitTest, topoLabels } from '../src/topos/topoGeometry.js';

const left = {
  climbId: 'left',
  routeNumber: 1,
  points: [
    [0.4, 0.9],
    [0.4, 0.1],
  ],
};
const right = {
  climbId: 'right',
  routeNumber: 2,
  points: [
    [0.404, 0.9],
    [0.404, 0.6],
    [0.8, 0.2],
  ],
};

test('a shared start is drawn once at any zoom and both branches remain clickable', () => {
  for (const width of [390, 900, 3600]) {
    const lines = [left, right];
    const pieces = topoPieces(lines, width, width);
    assert.equal(pieces.length, 2);
    assert.deepEqual(pieces[1].points[0], [0.4, 0.6]);
    const hit = topoHitTest(lines, width, width);
    assert.equal(hit(0.4 * width, 0.75 * width, 4), left);
    assert.equal(hit(0.6 * width, 0.4 * width, 4), right);
    for (const label of topoLabels(lines, width, width)) assert.equal(hit(label.x, label.y, 4), label.line);
  }
});

test('selection retains the entire draft, and the shared section cannot open a neighbour', () => {
  const draft = { routeNumber: 2, points: right.points, selected: true };
  const lines = [left, draft];
  const original = structuredClone(lines);
  const pieces = topoPieces(lines, 900, 900, true);
  assert.equal(pieces[0].line, draft);
  assert.deepEqual(pieces[0].points, draft.points);
  const hit = topoHitTest(lines, 900, 900);
  assert.equal(hit(360, 675, 9), undefined);
  assert.equal(hit(360, 270, 9), left);
  assert.deepEqual(lines, original);
});

test('a shared finish only gets one yellow dot', () => {
  const other = {
    ...right,
    points: [
      [0.8, 0.9],
      [0.4, 0.6],
      [0.4, 0.1],
    ],
  };
  const pieces = topoPieces([left, other], 900, 900);
  assert.deepEqual(
    pieces.map((p) => p.finish),
    [true, false],
  );
  assert.deepEqual(pieces[1].points.at(-1), [0.4, 0.6]);
});

test('opposing traverses snap to one line without shifting on selection', () => {
  const across = {
    climbId: 'across',
    routeNumber: 1,
    points: [
      [0.9, 0.55],
      [0.2, 0.55],
      [0.2, 0.3],
    ],
  };
  const back = {
    climbId: 'back',
    routeNumber: 2,
    points: [
      [0.2, 0.52],
      [0.8, 0.52],
      [0.8, 0.1],
    ],
  };
  const pieces = topoPieces([across, back], 900, 506);
  assert.equal(pieces.length, 2);
  assert.equal(pieces[1].points[0][1], 0.55);
  const active = topoPieces([{ ...back, selected: true }, across], 900, 506);
  assert.equal(active[0].points[0][1], 0.55);
  assert.equal(active[0].points[1][1], 0.55);
  assert.equal(topoHitTest([across, back], 900, 506)(720, 150, 9), back);
});
test('independent parallel climbs retain separate lines and finish markers', () => {
  const other = {
    ...right,
    points: [
      [0.43, 0.9],
      [0.43, 0.1],
    ],
  };
  const pieces = topoPieces([left, other], 900, 506);
  assert.equal(pieces.filter((p) => p.finish).length, 2);
});
