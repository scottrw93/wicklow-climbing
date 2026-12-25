import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { applyPatch, makePatch, file, repository } from '../src/patch.js';
import { validateGuide } from '../server/validate.js';
import { onRequest } from '../functions/api/submit.js';

const base = JSON.parse(readFileSync(new URL('../public/wicklow.json', import.meta.url)));
const draft = structuredClone(base);
draft.crags[0].name += ' – test';
const patch = await makePatch(base, draft);
const url = 'https://wicklow.dreap.rocks/api/submit';
const env = { TURNSTILE_SECRET: 'example', TURNSTILE_SITE_KEY: 'public', APP_ID: '123',
  APP_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64') };
const data = { name: 'Test', email: '', summary: 'Test edit', challenge: 'token', patch };
function post(payload, origin = new URL(url).origin) {
  return onRequest({ env, request: new Request(url, { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }) });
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
  for (const path of [['__proto__','pollute'], ['constructor','prototype'], ['crags',900000], ['crags','length']])
    assert.throws(() => applyPatch(base, { version: 1, edits: [{ path, value: true }] }));
  for (const bad of [{ latitude: -100 }, { script: 'bad' }, { photos: [{ src: '/photos/../../file.jpg', alt: 'x' }] },
    { details: [{ label: 'x', text: 'y', url: 'javascript:alert(1)' }] }]) {
    const next = structuredClone(base);
    Object.assign(next.crags[0], bad);
    assert.throws(() => validateGuide(next));
  }
});

test('submission fails closed without configuration and rejects other origins', async () => {
  assert.equal((await onRequest({ env: {}, request: new Request(url) })).status, 503);
  assert.equal((await post(data, 'https://example.net')).status, 403);
  assert.equal((await post({ ...data, summary: 'x'.repeat(270000) })).status, 400);
});

test('verification, conflict checks and GitHub App submissions only write one file on a review branch', async t => {
  let verified = false;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const path = new URL(input).pathname.replace('/repos/' + repository, '');
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    const results = {
      '/turnstile/v0/siteverify': { success: verified, hostname: 'wicklow.dreap.rocks', action: 'guide_submit' },
      '/installation': { id: 1 }, '/app/installations/1/access_tokens': { token: 'test' },
      '/commits/main': { sha: 'parent', commit: { tree: { sha: 'original' } } },
      ['/contents/' + file]: base, '/git/trees': { sha: 'tree' },
      '/git/commits': { sha: 'commit' }, '/git/refs': {}, '/pulls': { number: 42 },
    };
    return Response.json(results[path]);
  });
  assert.equal((await post(data)).status, 403);
  assert.equal(calls.length, 1);
  verified = true;
  assert.equal((await post({ ...data, patch: { ...patch, base: 'stale' } })).status, 409);
  assert.equal((await post({ ...data, patch: { ...patch, edits: [{ path: ['id'], value: 'elsewhere' }] } })).status, 422);
  assert.ok(!calls.some(call => call.path.startsWith('/git/')));
  const result = await post(data);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).url, 'https://github.com/' + repository + '/pull/42');
  const tree = calls.find(call => call.path === '/git/trees').body;
  assert.equal(tree.tree.length, 1);
  assert.equal(tree.tree[0].path, file);
  assert.deepEqual(JSON.parse(tree.tree[0].content), draft);
  const branch = calls.find(call => call.path === '/git/refs').body.ref;
  assert.match(branch, /^refs\/heads\/guide-submissions\/[a-f0-9]{32}$/);
  assert.equal(calls.at(-1).body.base, 'main');
  assert.equal('refs/heads/' + calls.at(-1).body.head, branch);
});
