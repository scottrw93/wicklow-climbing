import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const publicRoot = resolve(repo, 'frontend/public');
const source = resolve(repo, 'backend/data/wicklow.json');
const guide = JSON.parse(await readFile(source, 'utf8'));

function photoPaths(crags) {
  const sectors = crags.flatMap(crag => crag.sectors);
  const entries = [guide, ...crags, ...sectors, ...sectors.flatMap(sector => [...(sector.rocks ?? []), ...sector.climbs])];

  return [...new Set(entries.flatMap(entry => [
    ...(entry.photos ?? []).map(photo => photo.src),
    ...(entry.details ?? []).map(detail => detail.url).filter(url => /\.(jpeg|jpg|png|webp|avif)$/i.test(url ?? '')),
  ])
    .filter(src => src.startsWith('/photos/')))].sort();
}

async function copyPhotos(target) {
  const files = photoPaths(guide.crags);
  for (const src of files) {
    const file = resolve(publicRoot, src.slice(1));
    const copied = resolve(target, src.slice(1));
    if (!file.startsWith(resolve(publicRoot, 'photos') + sep) || !copied.startsWith(resolve(target, 'photos') + sep)) {
      throw new Error(`Invalid photo path: ${src}`);
    }
    await mkdir(dirname(copied), { recursive: true });
    await copyFile(file, copied);
  }
  return files;
}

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
const icon = resolve(repo, 'frontend/pwa/icon.png');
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
