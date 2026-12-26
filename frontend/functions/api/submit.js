import { maxPhotoBytes, maxPhotos, validateUploads } from '../../src/editing/uploads.js';
import { applyPatch, digest, maxBytes, repository } from '../../src/editing/patch.js';
import { validateGuide } from '../../server/validate.js';
import { installationToken, propose, readMain } from '../../server/github.js';

function reply(status, message, data = {}) {
  return Response.json({ message, ...data }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readBody(request) {
  const reader = request.body.getReader();
  const limit = maxBytes + maxPhotos * ((maxPhotoBytes * 4) / 3 + 256);
  const buffer = new Uint8Array(limit);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > limit) {
      await reader.cancel();
      throw new Error();
    }
    buffer.set(value, length);
    length += value.length;
  }
  const { images = [], ...fields } = JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
  if (new TextEncoder().encode(JSON.stringify(fields)).length > maxBytes) throw new Error();
  return { ...fields, images };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (
    !['wicklow.dreap.rocks', 'wicklow-climbing.pages.dev'].includes(url.hostname) ||
    !env.APP_ID ||
    !env.APP_KEY ||
    !env.TURNSTILE_SECRET ||
    !env.TURNSTILE_SITE_KEY
  )
    return reply(503, 'Direct submission is unavailable here. Download your patch or use the GitHub editor.');
  if (request.method === 'GET') return reply(200, '', { siteKey: env.TURNSTILE_SITE_KEY });
  if (request.method !== 'POST') return reply(405, 'Method not allowed.');
  if (
    request.headers.get('Origin') !== url.origin ||
    request.headers.get('Content-Type') !== 'application/json'
  )
    return reply(403, 'Submit from the guide website.');
  let data;
  try {
    data = await readBody(request);
  } catch {
    return reply(400, 'Submit up to four compressed photos and 256 KiB of guide edits at a time.');
  }
  const { name, email, summary, challenge, patch, images } = data ?? {};
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 80 ||
    /[\r\n]/.test(name) ||
    typeof email !== 'string' ||
    email.length > 150 ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    typeof summary !== 'string' ||
    !summary.trim() ||
    summary.length > 1000 ||
    typeof challenge !== 'string' ||
    !challenge ||
    challenge.length > 2048 ||
    typeof patch?.base !== 'string'
  )
    return reply(400, 'Check your name, summary and verification.');
  try {
    const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: challenge }),
    });
    const check = await verify.json();
    if (!verify.ok || !check.success || check.hostname !== url.hostname || check.action !== 'guide_submit')
      return reply(403, 'Verification expired or failed. Please try again.');
    const token = await installationToken(env);
    const main = await readMain(token);
    const base = await digest(main.guide);
    if (base !== patch.base)
      return reply(409, 'The guide changed. Reload the page, reopen your saved draft and try again.');
    let content;
    try {
      const guide = applyPatch(main.guide, patch);
      validateGuide(guide);
      await validateUploads(main.guide, guide, images);
      content = JSON.stringify(guide, null, 2) + '\n';
    } catch {
      return reply(422, 'Check guide fields, HTTPS links and attached WebP files.');
    }
    const hash = await digest([base, content]);
    if (content === JSON.stringify(main.guide, null, 2) + '\n')
      return reply(409, 'These changes are already published.');
    const number = await propose(
      token,
      main,
      content,
      hash,
      name + (email ? ' (' + email + ')' : ''),
      summary,
      images,
    );
    return reply(200, 'Submitted for review.', {
      url: 'https://github.com/' + repository + '/pull/' + number,
    });
  } catch {
    return reply(502, 'Submission service unavailable. Your draft is saved. Retry or download a patch.');
  }
}
