import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { repo, guide, copyPhotos } from '../../scripts/guide-assets.mjs';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(app, 'generated');
const files = await copyPhotos(target);
const imports = [];
for (const src of files) {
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
console.log(`Bundled ${guide.crags.length} crags and ${files.length} photos.`);
