import { file, repository } from '../src/editing/patch.js';

const encoder = new TextEncoder();
const encode = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const jwtPart = (data) => encode(encoder.encode(JSON.stringify(data)));
const root = 'https://api.github.com';
const repo = '/repos/' + repository;

async function github(token, path, body, raw = false) {
  const response = await fetch(root + path, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + token,
      'User-Agent': 'wicklow-guide-submissions',
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw Object.assign(new Error('GitHub request failed'), { status: response.status });
  return response.json();
}

// A GitHub App installed only on the guide repository acts as the PR author.
export async function installationToken({ APP_ID, APP_KEY }) {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(APP_KEY), (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const now = Math.floor(Date.now() / 1000);
  const claims =
    jwtPart({ alg: 'RS256', typ: 'JWT' }) + '.' + jwtPart({ iat: now - 60, exp: now + 480, iss: APP_ID });
  const jwt =
    claims + '.' + encode(await crypto.subtle.sign(key.algorithm.name, key, encoder.encode(claims)));
  const installation = await github(jwt, repo + '/installation');
  const result = await github(jwt, '/app/installations/' + installation.id + '/access_tokens', {
    repositories: [repository.split('/')[1]],
    permissions: { contents: 'write', pull_requests: 'write' },
  });
  return result.token;
}

export async function readMain(token) {
  const { sha, commit } = await github(token, repo + '/commits/main');
  const guide = await github(token, repo + '/contents/' + file + '?ref=' + sha, undefined, true);
  return { sha, tree: commit.tree.sha, guide };
}

export async function propose(token, main, content, hash, author, summary, images = []) {
  const branch = 'guide-submissions/' + hash.slice(0, 32);
  const title = 'Guide update ' + hash.slice(0, 8);
  const photos = await Promise.all(
    images.map(async ({ src, data }) => {
      const blob = await github(token, repo + '/git/blobs', { content: data, encoding: 'base64' });
      return { path: 'frontend/public' + src, mode: '100644', type: 'blob', sha: blob.sha };
    }),
  );
  const tree = await github(token, repo + '/git/trees', {
    base_tree: main.tree,
    tree: [{ path: file, mode: '100644', type: 'blob', content }, ...photos],
  });
  const commit = await github(token, repo + '/git/commits', {
    message: title,
    tree: tree.sha,
    parents: [main.sha],
  });
  try {
    await github(token, repo + '/git/refs', { ref: 'refs/heads/' + branch, sha: commit.sha });
  } catch (error) {
    if (error.status !== 422) throw error;
    const existing = await github(token, repo + '/commits/' + branch);
    if (existing.commit.tree.sha !== tree.sha) throw error;
    const prs = await github(
      token,
      repo + '/pulls?state=all&head=' + encodeURIComponent(repository.split('/')[0] + ':' + branch),
    );
    if (prs.length) return prs[0].number;
  }
  const pr = await github(token, repo + '/pulls', {
    title,
    head: branch,
    base: 'main',
    body:
      'Submitted through the desktop guide. Contributor details are unverified.\n\n' +
      '    ' +
      author +
      '\n\n    ' +
      summary.replaceAll('\n', '\n    '),
  });
  return pr.number;
}
