import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';
import { repo, guide, copyPhotos, photoPaths } from '../../scripts/guide-assets.mjs';

// Keep this output separate from the Java editor's frontend/dist.
const outDir = resolve(repo, 'build/pages');
await build({ mode: 'pages', publicDir: false, build: { outDir, emptyOutDir: true } });
const photos = await copyPhotos(outDir);
await mkdir(resolve(outDir, 'api'));
for (const [path, data] of Object.entries({ guide, topos: { writable: false }, health: { status: 'ok' } })) {
  await writeFile(resolve(outDir, 'api', path), JSON.stringify(data) + '\n');
}
await writeFile(resolve(outDir, '_headers'), `/sw.js
  Cache-Control: no-cache
/api/*
  Content-Type: application/json; charset=utf-8
  Cache-Control: no-cache
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);
// Routes use URL hashes. Missing resources should return 404, never the app shell.
await writeFile(resolve(outDir, '404.html'), '<!doctype html><title>Page not found</title><a href="/">Wicklow Climbing</a>');
console.log(`Built read-only guide with ${guide.crags.length} crags and ${photos.length} photos.`);

// Generate an installable, read-only site only for Pages. The Java editor
// must never be controlled by a service worker or serve a cached catalogue.
const output = path => resolve(outDir, path);
const icon = resolve(repo, 'mobile/assets/icon.png');
for (const size of [180, 192, 512]) {
  await sharp(icon).resize(size).png().toFile(output(`icon-${size}.png`));
}
await copyFile('pwa/manifest.webmanifest', output('manifest.webmanifest'));
const html = await readFile(output('index.html'), 'utf8');
await writeFile(output('index.html'), html.replace('</head>', `
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="apple-touch-icon" href="/icon-180.png">
    <link rel="icon" href="/icon-192.png">
  </head>`));

const packs = [];
for (const crag of guide.crags) {
  const photos = photoPaths([crag]);
  const hash = createHash('sha256');
  let bytes = 0;
  for (const path of photos) {
    const data = await readFile(output(path.slice(1)));
    bytes += data.length;
    hash.update(path).update(data);
  }
  const prefix = 'wicklow-photos:' + crag.id + ':';
  packs.push({ name: crag.name, prefix, key: prefix + hash.digest('hex'), photos, bytes });
}
await writeFile(output('api/downloads'), JSON.stringify(packs));
const files = ['/', '/manifest.webmanifest', '/icon-180.png', '/icon-192.png', '/icon-512.png',
  '/api/guide', '/api/topos', '/api/downloads', ...(await readdir(output('assets'))).map(name => '/assets/' + name)];
const worker = await readFile('pwa/sw.js', 'utf8');
const revision = createHash('sha256').update(worker);
for (const path of files) {
  revision.update(path).update(await readFile(output(path === '/' ? 'index.html' : path.slice(1))));
}
const shell = 'wicklow-shell:' + revision.digest('hex');
await writeFile(output('sw.js'), `const SHELL = ${JSON.stringify(shell)};
const FILES = ${JSON.stringify(files)};
const PACKS = ${JSON.stringify(packs)};
${worker}`);
