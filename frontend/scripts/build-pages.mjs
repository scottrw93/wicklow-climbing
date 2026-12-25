import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';
import { repo, guide, copyPhotos } from '../../scripts/guide-assets.mjs';

// Keep this output separate from the Java editor's frontend/dist.
const outDir = resolve(repo, 'build/pages');
await build({ publicDir: false, build: { outDir, emptyOutDir: true } });
const photos = await copyPhotos(outDir);
await mkdir(resolve(outDir, 'api'));
for (const [path, data] of Object.entries({ guide, topos: { writable: false }, health: { status: 'ok' } })) {
  await writeFile(resolve(outDir, 'api', path), JSON.stringify(data) + '\n');
}
await writeFile(resolve(outDir, '_headers'), `/api/*
  Content-Type: application/json; charset=utf-8
  Cache-Control: no-cache
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);
// Routes use URL hashes. Missing resources should return 404, never the app shell.
await writeFile(resolve(outDir, '404.html'), '<!doctype html><title>Page not found</title><a href="/">Wicklow Climbing</a>');
console.log(`Built read-only guide with ${guide.crags.length} crags and ${photos.length} photos.`);
