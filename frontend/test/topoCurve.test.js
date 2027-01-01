import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topoCurve } from '../src/topos/topoCurve.js';
import { topoHitTest, topoPath } from '../src/topos/topoGeometry.js';

test('cubic bends are tangent to both legs and keep the endpoints', () => {
  const points = [
    [0, 80],
    [50, 80],
    [50, 0],
  ];
  const [start, entry, curve, end] = topoCurve(points, 100);
  assert.deepEqual(start, points[0]);
  assert.deepEqual(end, points[2]);
  assert.equal(curve.length, 6);
  assert.equal(entry[1], 80);
  assert.equal(curve[1], 80);
  assert.equal(curve[2], 50);
  assert.equal(curve[4], 50);
  assert.ok(entry[0] < curve[0] && curve[0] < 50);
  assert.ok(curve[5] < curve[3] && curve[3] < 80);
});

test('duplicate vertices and very short legs stay finite and bounded', () => {
  const points = [
    [10, 20],
    [10, 20],
    [10, 21],
    [100, 21],
  ];
  const commands = topoCurve(points, 900);
  assert.ok(commands.flat().every(Number.isFinite));
  assert.equal(commands[1][1], 20.5);
  assert.deepEqual(topoCurve(points.slice(0, 2), 900), []);
});

test('hit testing follows the visible cubic at the bend', () => {
  const line = {
    climbId: 'corner',
    points: [
      [0, 0.8],
      [0.5, 0.8],
      [0.5, 0.1],
    ],
  };
  assert.match(topoPath(line.points, 1000, 1000), /C/);
  const hit = topoHitTest([line], 1000, 1000);
  assert.equal(hit(485, 785, 1), line);
  assert.equal(hit(500, 800, 1), undefined);
});
