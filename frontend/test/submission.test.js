import test from 'node:test';
import sharp from 'sharp';
import { uploadPath, validateUploads } from '../src/editing/uploads.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { applyPatch, makePatch, file, repository } from '../src/editing/patch.js';
import { validateGuide } from '../server/validate.js';
import { onRequest } from '../functions/api/submit.js';

const base = JSON.parse(readFileSync(new URL('../public/wicklow.json', import.meta.url)));
const draft = structuredClone(base);
draft.crags[0].name += ' – test';
const patch = await makePatch(base, draft);
const webp = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#748282' } })
  .webp()
  .toBuffer();
const encoded = webp.toString('base64');
const photo = { src: await uploadPath(encoded), data: encoded };
const withPhoto = structuredClone(draft);
for (const crag of withPhoto.crags) (crag.photos ??= []).push({ src: photo.src, alt: 'Test photo' });
const imagePatch = await makePatch(base, withPhoto);
const url = 'https://wicklow.dreap.rocks/api/submit';
const env = {
  TURNSTILE_SECRET: 'example',
  TURNSTILE_SITE_KEY: 'public',
  APP_ID: '123',
  APP_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 })
    .privateKey.export({ type: 'pkcs8', format: 'der' })
    .toString('base64'),
};
const data = { name: 'Test', email: '', summary: 'Test edit', challenge: 'token', patch };
function post(payload, origin = new URL(url).origin) {
  return onRequest({
    env,
    request: new Request(url, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  });
}

test('patch round-trips the guide, including removals and array changes', async () => {
  validateGuide(base);
  const next = structuredClone(base);
  next.crags.reverse();
  next.crags[0].sectors.pop();
  next.crags.push({ id: 'new', name: 'New', sectors: [] });
  assert.deepEqual(applyPatch(base, await makePatch(base, next)), next);
  assert.equal(patch.edits.length, 1);
  assert.deepEqual(applyPatch(base, patch), draft);
});

test('invalid file keys, links, coordinates and paths are rejected', () => {
  for (const path of [
    ['__proto__', 'pollute'],
    ['constructor', 'prototype'],
    ['crags', 900000],
    ['crags', 'length'],
  ])
    assert.throws(() => applyPatch(base, { version: 1, edits: [{ path, value: true }] }));
  for (const bad of [
    { latitude: -100 },
    { script: 'bad' },
    { photos: [{ src: '/photos/../../file.jpg', alt: 'x' }] },
    { details: [{ label: 'x', text: 'y', url: 'javascript:alert(1)' }] },
  ]) {
    const next = structuredClone(base);
    Object.assign(next.crags[0], bad);
    assert.throws(() => validateGuide(next));
  }
});

test('images must be metadata-free, referenced once per unique path and match their hash', async () => {
  await validateUploads(base, withPhoto, [photo]);
  await assert.rejects(validateUploads(base, withPhoto, []));
  await assert.rejects(validateUploads(base, base, [photo]));
  await assert.rejects(validateUploads(base, withPhoto, [photo, photo]));
  await assert.rejects(validateUploads(base, withPhoto, [{ ...photo, src: '/other-file' }]));
  const tagged = await sharp(webp).withMetadata().webp().toBuffer();
  for (const data of [tagged.toString('base64'), Buffer.alloc(60).toString('base64'), 'A'.repeat(1048577)]) {
    const src = await uploadPath(data);
    await assert.rejects(validateUploads(base, { photos: [{ src }] }, [{ src, data }]));
  }
});

test('submission fails closed without configuration and rejects other origins', async () => {
  assert.equal((await onRequest({ env: {}, request: new Request(url) })).status, 503);
  assert.equal((await post(data, 'https://example.net')).status, 403);
  assert.equal((await post({ ...data, summary: 'x'.repeat(270000) })).status, 400);
});

test('verification, conflict checks and GitHub App submissions limit writes to guide data and attached photos', async (t) => {
  let verified = false;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const path = new URL(input).pathname.replace('/repos/' + repository, '');
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    const results = {
      '/turnstile/v0/siteverify': {
        success: verified,
        hostname: 'wicklow.dreap.rocks',
        action: 'guide_submit',
      },
      '/installation': { id: 1 },
      '/app/installations/1/access_tokens': { token: 'test' },
      '/commits/main': { sha: 'parent', commit: { tree: { sha: 'original' } } },
      ['/contents/' + file]: base,
      '/git/trees': { sha: 'tree' },
      '/git/blobs': { sha: 'uploaded' },
      '/git/commits': { sha: 'commit' },
      '/git/refs': {},
      '/pulls': { number: 42 },
    };
    return Response.json(results[path]);
  });
  assert.equal((await post(data)).status, 403);
  assert.equal(calls.length, 1);
  verified = true;
  assert.equal((await post({ ...data, patch: { ...patch, base: 'stale' } })).status, 409);
  assert.equal(
    (await post({ ...data, patch: { ...patch, edits: [{ path: ['id'], value: 'elsewhere' }] } })).status,
    422,
  );
  assert.equal((await post({ ...data, patch: imagePatch })).status, 422);
  assert.equal(
    (await post({ ...data, patch: imagePatch, images: [{ ...photo, src: '../bad' }] })).status,
    422,
  );
  assert.ok(!calls.some((call) => call.path.startsWith('/git/')));
  const result = await post(data);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).url, 'https://github.com/' + repository + '/pull/42');
  const tree = calls.find((call) => call.path === '/git/trees').body;
  assert.equal(tree.tree.length, 1);
  assert.equal(tree.tree[0].path, file);
  assert.deepEqual(JSON.parse(tree.tree[0].content), draft);
  const branch = calls.find((call) => call.path === '/git/refs').body.ref;
  assert.match(branch, /^refs\/heads\/guide-submissions\/[a-f0-9]{32}$/);
  assert.equal(calls.at(-1).body.base, 'main');
  assert.equal('refs/heads/' + calls.at(-1).body.head, branch);
  calls.length = 0;
  const uploaded = await post({ ...data, patch: imagePatch, images: [photo] });
  assert.equal(uploaded.status, 200);
  assert.deepEqual(calls.find((c) => c.path === '/git/blobs').body, { content: encoded, encoding: 'base64' });
  const entries = calls.find((c) => c.path === '/git/trees').body.tree;
  assert.equal(entries.length, 2);
  assert.equal(entries[0].path, file);
  assert.deepEqual(JSON.parse(entries[0].content), withPhoto);
  assert.deepEqual(entries[1], {
    path: 'frontend/public' + photo.src,
    type: 'blob',
    mode: '100644',
    sha: 'uploaded',
  });
});

test('submissions require a single grade matching the climb type and system', () => {
  const guide = structuredClone(base);
  const climb = guide.crags[0].sectors[0].climbs[0];
  Object.assign(climb, { type: 'Trad', grade: 'E1 5c', gradeSystem: 'UK trad' });
  validateGuide(guide);
  climb.grade = 'E1 5b/c';
  assert.throws(() => validateGuide(guide));
  climb.grade = 'E1 5c';
  climb.gradeSystem = 'Font';
  assert.throws(() => validateGuide(guide));
});

test('approach paths and walking times round-trip on crags and sectors', async () => {
  const guide = structuredClone(base);
  const area = guide.crags[0];
  const path = {
    type: 'LineString',
    coordinates: [
      [-6.3, 53.1],
      [-6.29, 53.12],
    ],
  };
  for (const entry of [area, area.sectors[0]]) {
    entry.approachPath = path;
    entry.approachMinutes = 35;
  }
  const restored = applyPatch(base, await makePatch(base, guide));
  assert.deepEqual(restored, guide);
  validateGuide(restored);
  for (const time of [0, -1, 2.5, '40', 1441]) {
    area.approachMinutes = time;
    assert.throws(() => validateGuide(guide));
  }
  delete area.approachMinutes;
  for (const coordinates of [
    [],
    [[0, 0]],
    [
      [0, 0],
      [0, 0],
    ],
    [
      [1, 1],
      [2, 91],
    ],
    [
      [1, 1],
      ['2', 3],
    ],
  ]) {
    area.approachPath = { type: 'LineString', coordinates };
    assert.throws(() => validateGuide(guide));
  }
  delete area.approachPath;
  area.sectors[0].climbs[0].approachPath = path;
  assert.throws(() => validateGuide(guide));
});
