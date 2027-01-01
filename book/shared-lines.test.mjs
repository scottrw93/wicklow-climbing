import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedLines } from '../frontend/src/topos/sharedLines.js';
import { overlay } from './content.mjs';

test('a shared start has one stroke up to the fork, even with different point spacing', () => {
  const trunk = [
    [0, 30],
    [0, 0],
  ];
  const branch = [
    [0.2, 30],
    [0.2, 23],
    [0.2, 15],
    [9, 0],
  ];
  const before = structuredClone(branch);
  assert.deepEqual(sharedLines([trunk, branch]), [
    { points: trunk, arrow: true },
    {
      points: [
        [0, 15],
        [9, 0],
      ],
      arrow: true,
    },
  ]);
  assert.deepEqual(branch, before);
});

test('a shared finish has one arrow and the incoming branch ends at the junction', () => {
  const first = [
    [0, 30],
    [10, 15],
    [10, 0],
  ];
  const second = [
    [20, 30],
    [10.4, 15],
    [10.2, 0],
  ];
  assert.deepEqual(sharedLines([first, second]), [
    { points: first, arrow: true },
    {
      points: [
        [20, 30],
        [10, 15],
      ],
      arrow: false,
    },
  ]);
});

test('crossings, short contacts, reversed and separate parallel lines stay distinct', () => {
  const base = [
    [0, 30],
    [0, 0],
  ];
  for (const other of [
    [
      [1, 30],
      [-1, 0],
    ],
    [
      [12, 30],
      [-12, 0],
    ],
    [
      [0, 30],
      [0, 28],
      [10, 12],
    ],
    [
      [0, 0],
      [0, 30],
    ],
    [
      [3, 30],
      [3, 0],
    ],
  ]) {
    assert.deepEqual(
      sharedLines([base, other]),
      [base, other].map((points) => ({ points, arrow: true })),
    );
  }
});

test('identical paths retain both route numbers but only one dash pattern', () => {
  const routes = [1, 2].map((topoNumber) => ({
    topoNumber,
    photos: [
      {
        topo: {
          points: [
            [0.4, 0.8],
            [0.4, 0.2],
          ],
        },
      },
    ],
  }));
  const tex = overlay(routes, 90, 120, true);
  assert.equal(tex.match(/dash pattern/g).length, 1);
  assert.equal(tex.match(/circle,minimum size/g).length, 2);
});

test('the PDF emits cubic controls and preserves the topo endpoints', () => {
  const tex = overlay(
    [
      {
        topoNumber: 1,
        photos: [
          {
            topo: {
              points: [
                [0, 0.8],
                [0.5, 0.8],
                [0.5, 0.1],
              ],
            },
          },
        ],
      },
    ],
    100,
    100,
  );
  assert.match(tex, /\(0\.000,80\.000\).*\.\. controls .* and .*\.\..*\(50\.000,10\.000\);/);
});
