import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = resolve(repo, 'frontend/public');
const source = resolve(repo, 'backend/data/wicklow.json');
const guide = JSON.parse(await readFile(source, 'utf8'));
const crags = guide.crags;
export function photoPaths(crags) {
  const sectors = crags.flatMap(crag => crag.sectors);
  const entries = [guide, ...crags, ...sectors, ...sectors.flatMap(sector => [...(sector.rocks ?? []), ...sector.climbs])];

  return [...new Set(entries.flatMap(entry => [
    ...(entry.photos ?? []).map(photo => photo.src),
    ...(entry.details ?? []).map(detail => detail.url).filter(url => /\.(jpeg|jpg|png|webp|avif)$/i.test(url ?? '')),
  ])
    .filter(src => src.startsWith('/photos/')))].sort();
}

export { repo, guide };

export async function copyPhotos(target) {
  const files = photoPaths(crags);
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
