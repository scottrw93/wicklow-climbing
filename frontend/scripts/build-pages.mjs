import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { checkWebP, uploadPath, uploadRoot, maxEdge } from '../src/editing/uploads.js';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const preview = process.env.VITE_GUIDE_PREVIEW;
if (preview && !/^\d+$/.test(preview)) throw new Error('Invalid preview number.');
const publicRoot = resolve(repo, preview ? 'build/preview-input' : 'frontend/public');
const source = resolve(publicRoot, 'wicklow.json');
const guide = JSON.parse(await readFile(source, 'utf8'));

function photoPaths(crags) {
  const sectors = crags.flatMap((crag) => crag.sectors);
  const entries = [
    guide,
    ...crags,
    ...sectors,
    ...sectors.flatMap((sector) => [...(sector.rocks ?? []), ...sector.climbs]),
  ];

  return [
    ...new Set(
      entries
        .flatMap((entry) => [
          ...(entry.photos ?? []).map((photo) => photo.src),
          ...(entry.details ?? [])
            .map((detail) => detail.url)
            .filter((url) => /\.(jpeg|jpg|png|webp|avif)$/i.test(url ?? '')),
        ])
        .filter((src) => src.startsWith('/photos/')),
    ),
  ].sort();
}

async function copyPhotos(target) {
  const files = photoPaths(guide.crags);
  for (const src of files) {
    const file = resolve(publicRoot, src.slice(1));
    const copied = resolve(target, src.slice(1));
    if (
      !file.startsWith(resolve(publicRoot, 'photos') + sep) ||
      !copied.startsWith(resolve(target, 'photos') + sep)
    ) {
      throw new Error(`Invalid photo path: ${src}`);
    }
    if (src.startsWith(uploadRoot)) {
      const data = await readFile(file);
      const encoded = data.toString('base64');
      checkWebP(encoded);
      if (src !== (await uploadPath(encoded))) throw new Error('Photo hash mismatch: ' + src);
      // Decode the entire frame before publishing, beyond the Worker’s header checks.
      await sharp(data, { limitInputPixels: maxEdge * maxEdge, failOn: 'warning' }).stats();
    }
    await mkdir(dirname(copied), { recursive: true });
    await copyFile(file, copied);
  }
  return files;
}

const outDir = resolve(repo, preview ? 'build/guide-preview' : 'build/pages');
await build({ mode: 'pages', publicDir: false, build: { outDir, emptyOutDir: true } });
const photos = await copyPhotos(outDir);
await copyFile(source, resolve(outDir, 'wicklow.json'));
await writeFile(
  resolve(outDir, '_headers'),
  `${preview ? '/*\n  X-Robots-Tag: noindex, nofollow\n' : ''}/sw.js
  Cache-Control: no-cache
/wicklow.json
  Content-Type: application/json; charset=utf-8
  Cache-Control: no-cache
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`,
);
// Routes use URL hashes. Missing resources should return 404, never the app shell.
await writeFile(
  resolve(outDir, '404.html'),
  '<!doctype html><title>Page not found</title><a href="/">Wicklow Climbing</a>',
);
console.log(`Built guide with ${guide.crags.length} crags and ${photos.length} photos.`);

// Review deployments are static, with no submission endpoint or offline cache.
if (!preview) await buildOfflineGuide();

async function buildOfflineGuide() {
  await writeFile(
    resolve(outDir, '_routes.json'),
    JSON.stringify({ version: 1, include: ['/api/submit'], exclude: [] }),
  );
  const output = (path) => resolve(outDir, path);
  const icon = resolve(repo, 'frontend/pwa/icon.png');
  for (const size of [180, 192, 512]) {
    await sharp(icon)
      .resize(size)
      .png()
      .toFile(output(`icon-${size}.png`));
  }
  await copyFile('pwa/manifest.webmanifest', output('manifest.webmanifest'));
  const html = await readFile(output('index.html'), 'utf8');
  await writeFile(
    output('index.html'),
    html.replace(
      '</head>',
      `
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="apple-touch-icon" href="/icon-180.png">
    <link rel="icon" href="/icon-192.png">
  </head>`,
    ),
  );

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
  await writeFile(output('downloads.json'), JSON.stringify(packs));
  const files = [
    '/',
    '/manifest.webmanifest',
    '/icon-180.png',
    '/icon-192.png',
    '/icon-512.png',
    '/wicklow.json',
    '/downloads.json',
    ...(await readdir(output('assets'))).map((name) => '/assets/' + name),
  ];
  const worker = await readFile('pwa/sw.js', 'utf8');
  const revision = createHash('sha256').update(worker);
  for (const path of files) {
    revision.update(path).update(await readFile(output(path === '/' ? 'index.html' : path.slice(1))));
  }
  const shell = 'wicklow-shell:' + revision.digest('hex');
  await writeFile(
    output('sw.js'),
    `const SHELL = ${JSON.stringify(shell)};
const FILES = ${JSON.stringify(files)};
const PACKS = ${JSON.stringify(packs)};
${worker}`,
  );
}
