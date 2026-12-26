// One-time local GitHub App registration. No credentials enter the browser or repository.
import { createServer } from 'node:http';
import { createPrivateKey, randomUUID } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const state = randomUUID();
const origin = 'http://127.0.0.1:8791';
const output = join(homedir(), '.wicklow-guide-app.json');
if (existsSync(output)) throw new Error('Already registered. See ~/.wicklow-guide-app.json');
const manifest = {
  name: 'Wicklow Guide Edits ' + state.slice(0, 5),
  url: 'https://wicklow.dreap.rocks/',
  redirect_url: origin + '/registered',
  // GitHub requires a URL whenever hook_attributes is supplied, even for inactive hooks.
  hook_attributes: { url: 'https://wicklow.dreap.rocks/api/github-webhook', active: false },
  public: false,
  default_permissions: { contents: 'write', pull_requests: 'write' },
};
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; form-action https://github.com",
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:8791') return res.writeHead(403).end();
  const url = new URL(req.url, origin);
  if (url.pathname === '/')
    return res.end(`<title>Wicklow Climbing</title><h1>Enable guide submissions</h1>
    <p>Register a private GitHub App for the scottrw93 account. It needs write access to contents and pull requests.</p>
    <p>After registration, install it only on <strong>scottrw93/wicklow-climbing</strong>.</p>
    <form method="post" action="https://github.com/settings/apps/new?state=${state}">
    <input type="hidden" name="manifest" value='${JSON.stringify(manifest)}'>
    <button>Continue to GitHub</button></form>`);
  if (
    url.pathname !== '/registered' ||
    url.searchParams.get('state') !== state ||
    !url.searchParams.get('code')
  )
    return res.writeHead(404).end();
  try {
    const response = await fetch(
      'https://api.github.com/app-manifests/' +
        encodeURIComponent(url.searchParams.get('code')) +
        '/conversions',
      {
        method: 'POST',
        headers: { 'User-Agent': 'wicklow-climbing-setup' },
      },
    );
    if (!response.ok) throw new Error();
    const app = await response.json();
    if (app.owner.login !== 'scottrw93' || !/^[a-z0-9-]+$/.test(app.slug)) throw new Error();
    const APP_KEY = createPrivateKey(app.pem).export({ type: 'pkcs8', format: 'der' }).toString('base64');
    writeFileSync(output, JSON.stringify({ APP_ID: String(app.id), APP_KEY, slug: app.slug }), {
      flag: 'wx',
      mode: 0o600,
    });
    res.end(`<h1>App registered</h1><p>Choose Only select repositories and select wicklow-climbing.</p>
      <a href="https://github.com/apps/${app.slug}/installations/new">Install the GitHub App</a>`);
    server.close();
  } catch {
    res.writeHead(400).end('Registration failed. Check the GitHub account and app settings.');
  }
});
server.listen(8791, '127.0.0.1', () => console.log('Open ' + origin + ' on this computer.'));
