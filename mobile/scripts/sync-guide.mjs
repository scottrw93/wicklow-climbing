import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const repo = resolve(app, '..');
const target = resolve(app, 'generated');
const publicRoot = resolve(repo, 'frontend/public');
const source = resolve(repo, 'backend/data/wicklow.json');
const guide = JSON.parse(await readFile(source, 'utf8'));
const crags = guide.crags;
const sectors = crags.flatMap(crag => crag.sectors);
const entries = [guide, ...crags, ...sectors, ...sectors.flatMap(sector => [...(sector.rocks ?? []), ...sector.climbs])];

const files = [...new Set(entries.flatMap(entry => [
  ...(entry.photos ?? []).map(photo => photo.src),
  ...(entry.details ?? []).map(detail => detail.url).filter(url => /\.(jpeg|jpg|png|webp|avif)$/i.test(url ?? '')),
])
  .filter(src => src.startsWith('/photos/')))].sort();
const imports = [];
for (const src of files) {
  const file = resolve(publicRoot, src.slice(1));
  const copied = resolve(target, src.slice(1));
  if (!file.startsWith(resolve(publicRoot, 'photos') + sep) || !copied.startsWith(resolve(target, 'photos') + sep)) {
    throw new Error(`Invalid photo path: ${src}`);
  }
  await mkdir(dirname(copied), { recursive: true });
  await copyFile(file, copied);
  imports.push(`  ${JSON.stringify(src)}: require(${JSON.stringify('.' + src)}),`);
}
await mkdir(target, { recursive: true });
await writeFile(resolve(target, 'guide.json'), JSON.stringify(guide) + '\n');
await writeFile(resolve(target, 'photos.js'), 'export default {\n' + imports.join('\n') + '\n};\n');
for (const helper of ['climbMarkers.js', 'mapZoom.js', 'topoGeometry.js']) {
  await copyFile(resolve(repo, 'frontend/src', helper), resolve(target, helper));
}
const leaflet = resolve(app, 'node_modules/leaflet');
const [script, css, license] = await Promise.all([
  readFile(resolve(leaflet, 'dist/leaflet.js'), 'utf8'),
  readFile(resolve(leaflet, 'dist/leaflet.css'), 'utf8'),
  readFile(resolve(leaflet, 'LICENSE'), 'utf8'),
]);
const bundledScript = ('/*\n' + license + '\n*/\n' + script).replace(/<\/script/gi, '<\\/script');
await writeFile(resolve(target, 'leaflet.js'), 'export const script = ' + JSON.stringify(bundledScript)
  + ';\nexport const css = ' + JSON.stringify(css) + ';\n');
console.log(`Bundled ${crags.length} crags, ${sectors.length} sectors and ${files.length} photos.`);
