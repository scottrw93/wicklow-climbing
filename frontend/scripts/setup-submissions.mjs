import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { installationToken } from '../server/github.js';

function local(name) {
  return readFileSync(join(homedir(), name), 'utf8').trim();
}
async function cloudflare(token, path, method = 'GET', body) {
  const auth = token.startsWith('cfk_')
    ? {
        'X-Auth-Key': token,
        'X-Auth-Email':
          process.env.CLOUDFLARE_EMAIL ||
          execFileSync('git', ['config', 'user.email'], { encoding: 'utf8' }).trim(),
      }
    : { Authorization: 'Bearer ' + token };
  const response = await fetch('https://api.cloudflare.com/client/v4/' + path, {
    method,
    redirect: 'error',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.success)
    throw new Error(
      'Cloudflare ' + method + ' ' + path.split('/').at(-1) + ' failed, HTTP ' + response.status,
    );
  return result.result;
}

const pagesToken = process.env.PAGES_TOKEN || local('.cloudeflare');
const widgetToken = process.env.TURNSTILE_TOKEN || local('.cloudflare-dns');
const account =
  process.env.CLOUDFLARE_ACCOUNT_ID ||
  (await cloudflare(pagesToken, 'zones?name=dreap.rocks'))[0]?.account.id;
if (!account) throw new Error('Set CLOUDFLARE_ACCOUNT_ID.');
const project = 'accounts/' + account + '/pages/projects/wicklow-climbing';
const settings = await cloudflare(pagesToken, project);
if (settings.production_branch !== 'main') throw new Error('Unexpected production branch.');
const widgets = 'accounts/' + account + '/challenges/widgets';
const name = 'Wicklow guide submissions';
const list = await cloudflare(widgetToken, widgets);
console.log('Verified Pages and Turnstile access.');
const widgetOnly = process.argv.includes('--widget-only');
const app = widgetOnly ? null : JSON.parse(local('.wicklow-guide-app.json'));
if (app) {
  await installationToken(app);
  console.log('Verified GitHub App installation.');
}
if (!process.argv.includes('--apply')) process.exit(0);
const existing = list.find((w) => w.name === name);
const domains = ['wicklow.dreap.rocks', 'wicklow-climbing.pages.dev'];
const widget = existing
  ? await cloudflare(widgetToken, widgets + '/' + existing.sitekey)
  : await cloudflare(widgetToken, widgets, 'POST', { name, domains, mode: 'managed' });
if (!widget.secret || !widget.sitekey || !domains.every((d) => widget.domains.includes(d)))
  throw new Error('Verify the Turnstile widget domains and secret.');
console.log('Managed widget ready for both production domains.');
if (widgetOnly) process.exit(0);
const env_vars = {
  APP_ID: { type: 'plain_text', value: app.APP_ID },
  APP_KEY: { type: 'secret_text', value: app.APP_KEY },
  TURNSTILE_SITE_KEY: { type: 'plain_text', value: widget.sitekey },
  TURNSTILE_SECRET: { type: 'secret_text', value: widget.secret },
};
const updated = await cloudflare(pagesToken, project, 'PATCH', {
  deployment_configs: { production: { env_vars } },
});
for (const [key, config] of Object.entries(env_vars)) {
  if (updated.deployment_configs.production.env_vars[key]?.type !== config.type)
    throw new Error('Check production binding ' + key);
}
console.log('Production bindings configured. Deploy main to activate them.');
