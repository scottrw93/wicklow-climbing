import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Index exact duplicate files at build time so opening the dashboard never downloads the photo library.
export function duplicatePhotos(root) {
  const files = new Map();
  for (const path of readdirSync(root, { recursive: true }).sort()) {
    if (!/\.(jpe?g|png|webp|avif)$/i.test(path)) continue;
    const hash = createHash('sha256')
      .update(readFileSync(join(root, path)))
      .digest('hex');
    if (!files.has(hash)) files.set(hash, []);
    files.get(hash).push('/photos/' + path.replaceAll('\\', '/'));
  }
  return [...files.values()].filter((paths) => paths.length > 1);
}
