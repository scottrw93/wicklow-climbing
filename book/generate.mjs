import { copyFile, mkdir, readFile, writeFile, realpath } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, join, dirname, delimiter, sep } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { impose } from './paper.mjs';
import { buildBook } from './book.mjs';
import { escape } from './content.mjs';
import { validateCatalogue } from '../frontend/server/validate.js';

const strings = ['guide', 'crag', 'out', 'map', 'public'];
const { values } = parseArgs({ options: Object.fromEntries(strings.map((k) => [k, { type: 'string' }])) });
const root = fileURLToPath(new URL('../', import.meta.url));
const input = resolve(values.guide ?? join(root, 'frontend/public/wicklow.json'));
const guide = JSON.parse(await readFile(input, 'utf8'));
validateCatalogue(guide);
if (values.crag) guide.crags = guide.crags.filter((c) => c.id === values.crag);
if (!guide.crags.length) throw Error('Choose a guide or crag containing at least one crag.');
const name = values.crag ?? guide.id;
const dir = resolve(values.out ?? join(root, 'build/book'));
const publicRoot = await realpath(resolve(values.public ?? dirname(input)));
const out = (file) => join(dir, file);
await mkdir(dir, { recursive: true });
const mapFile =
  values.map ??
  (values.guide
    ? join(dirname(input), guide.id + '.geojson')
    : join(root, 'frontend/src/maps', guide.id + '.geojson'));
const features = await readFile(mapFile, 'utf8')
  .then((json) => JSON.parse(json).features)
  .catch((error) => {
    if (error.code === 'ENOENT' && !values.map) return [];
    throw error;
  });

for (const [file, font] of Object.entries({
  Sans: 'source-sans-3/400Regular/SourceSans3_400Regular',
  SansBold: 'source-sans-3/700Bold/SourceSans3_700Bold',
  Lora: 'lora/700Bold/Lora_700Bold',
})) {
  await copyFile(join(root, 'book/node_modules/@expo-google-fonts', font + '.ttf'), out(file + '.ttf'));
}
const photos = [];
async function image(src, width, height) {
  if (!src.startsWith('/photos/')) throw Error('Print photos must be local: ' + src);
  const path = await realpath(join(publicRoot, src));
  if (!path.startsWith(join(publicRoot, 'photos') + sep)) throw Error('Invalid photo path');
  const photo = sharp(path);
  const meta = await photo.metadata();
  if (height) {
    const pixels = Math.min(meta.width / width, meta.height / height);
    photo.resize(Math.round(width * pixels), Math.round(height * pixels));
  }
  const file = name + '-image-' + photos.length + '.jpg';
  const result = { file, src, width: meta.width, height: meta.height };
  photos.push(result);
  await photo.jpeg({ quality: 96, chromaSubsampling: '4:4:4' }).toFile(out(file));
  return result;
}
const local = join(root, 'build/tex/TinyTeX/bin/universal-darwin');
function compile(stem, passes = 3) {
  for (let i = 0; i < passes; i++) {
    try {
      execFileSync(
        'lualatex',
        ['-no-shell-escape', '-halt-on-error', '-interaction=batchmode', stem + '.tex'],
        { cwd: dir, env: { ...process.env, PATH: process.env.PATH + delimiter + local } },
      );
    } catch (error) {
      throw new Error(
        error.code === 'ENOENT' ? 'Install LuaLaTeX to build the book' : 'Check ' + out(stem + '.log'),
        { cause: error },
      );
    }
  }
}
const edition = guide.book?.edition ?? 'Field proof';
const layout =
  (await readFile(join(root, 'book/layout.tex'), 'utf8')) +
  '\n\\newcommand{\\bookfooter}{' +
  escape(guide.name.toUpperCase()) +
  '  /  ' +
  escape(edition.toUpperCase()) +
  '}\n';
const { book, index, sectors, chapters } = await buildBook({
  guide,
  layout,
  out,
  compile,
  image,
  features,
  name,
  subset: !!values.crag,
});
await writeFile(out(name + '.tex'), layout + book.join('\n') + '\n\\end{document}\n');
compile(name);
const log = await readFile(out(name + '.log'), 'utf8');
if (/Overfull|Missing character/.test(log))
  throw Error('Inspect ' + name + '.log for text overflow or missing glyphs.');
await writeFile(out(name + '-a4.pdf'), await impose(await readFile(out(name + '.pdf'))));
const climbs = guide.crags.flatMap((c) => c.sectors.flatMap((s) => s.climbs));
const report = {
  pages: book.length,
  index,
  sectors,
  chapters,
  photos,
  draftLines: climbs.filter((r) => r.photos?.some((p) => p.topo?.draft)).map((r) => r.name),
  withoutTopo: climbs.filter((r) => !r.photos?.some((p) => p.topo?.points)).map((r) => r.name),
};
await writeFile(out(name + '-proof.json'), JSON.stringify(report, null, 2));
console.log(
  book.length +
    ' pages, ' +
    index.length +
    ' climbs. Wrote ' +
    name +
    '.pdf and ' +
    name +
    '-a4.pdf to ' +
    dir,
);
