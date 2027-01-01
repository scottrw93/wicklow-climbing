import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { escape } from './content.mjs';
import { fileURLToPath } from 'node:url';
const file = (name) => fileURLToPath(new URL('../build/book/' + name, import.meta.url));
test('guide text stays literal in LaTeX', () => {
  assert.equal(escape('Á & 10% #1 \\input{foo}'), String.raw`Á \& 10\% \#1 \textbackslash{}input\{foo\}`);
});
for (const [name, count, w, h, qrPage] of [
  ['luggala.pdf', 8, 105, 148, 8],
  ['luggala-a4.pdf', 2, 210, 297, 1],
]) {
  test(name + ' has the correct trim, page count and scannable QR', async () => {
    const doc = await PDFDocument.load(await readFile(file(name)));
    assert.equal(doc.getPageCount(), count);
    for (const p of doc.getPages()) {
      assert.ok(Math.abs((p.getWidth() * 25.4) / 72 - w) < 0.01);
      assert.ok(Math.abs((p.getHeight() * 25.4) / 72 - h) < 0.01);
    }
    const png = execFileSync(
      'pdftoppm',
      ['-f', String(qrPage), '-singlefile', '-r', '180', '-png', file(name)],
      { maxBuffer: 10e6 },
    );
    const { data, info } = await sharp(png)
      .extract({ left: 430, top: 650, width: 265, height: 265 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const code = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    assert.equal(code?.data, 'https://wicklow.dreap.rocks/#luggala/north-gully');
  });
}
test('all five route names are opposite the topo', async () => {
  const text = execFileSync('pdftotext', ['-f', '7', '-l', '7', file('luggala.pdf'), '-'], {
    encoding: 'utf8',
  });
  const guide = JSON.parse(await readFile(new URL('../frontend/public/wicklow.json', import.meta.url)));
  for (const route of guide.crags.find((c) => c.id === 'luggala').sectors[0].climbs)
    assert.ok(text.includes(route.name), route.name);
});

test('Wicklow covers every sector, topo and route with working page references', async () => {
  const guide = JSON.parse(await readFile(new URL('../frontend/public/wicklow.json', import.meta.url)));
  const proof = JSON.parse(await readFile(file('wicklow-proof.json')));
  const text = execFileSync('pdftotext', ['-layout', file('wicklow.pdf'), '-'], { encoding: 'utf8' }).split(
    '\f',
  );
  const normalize = (s) => s.normalize('NFKC').replace(/[\s’'\-]/gu, '');
  assert.equal(text.length - 1, proof.pages);
  assert.ok(proof.sectors[0].page < proof.sectors[0].topoPage);
  assert.match(text[proof.sectors[0].page - 1], /Notes and starts/);
  for (const [i, chapter] of proof.chapters.entries()) {
    assert.equal(chapter.page % 2, 0, chapter.name + ' opens on the left');
    const sectors = guide.crags[i].sectors;
    assert.ok(text[chapter.page - 1].includes(sectors.flatMap((s) => s.climbs).length + ' climbs'));
  }
  assert.ok(proof.sectors.every((s) => s.qrPage > Math.max(...proof.index.map((r) => r.page))));
  assert.match(text[2], /Sector links/);
  assert.equal(proof.pages % 8, 0);
  const routes = guide.crags.flatMap((c) => c.sectors.flatMap((s) => s.climbs));
  assert.equal(proof.index.length, routes.length);
  assert.equal(proof.sectors.length, guide.crags.flatMap((c) => c.sectors).length);
  const images = new Set(proof.photos.map((p) => p.src));
  for (const r of routes) for (const p of r.photos ?? []) if (p.topo) assert.ok(images.has(p.src), p.src);
  for (const row of proof.index)
    assert.ok(normalize(text[row.page - 1]).includes(normalize(row.name)), row.name + ' on page ' + row.page);
  const pdf = await PDFDocument.load(await readFile(file('wicklow-a4.pdf')));
  assert.equal(pdf.getPageCount(), proof.pages / 4);
  assert.equal(normalize(text[0]), 'WICKLOWCLIMBING');
  assert.doesNotMatch(text[0], /Luggala|North Gully|MIN WALK/);
  // Compare only the shared photograph inside the two distinct cover layouts.
  const cover = (name) =>
    execFileSync('pdftoppm', [
      '-singlefile',
      '-scale-to',
      '440',
      '-x',
      '16',
      '-y',
      '110',
      '-W',
      '280',
      '-H',
      '209',
      '-png',
      file(name),
    ]);
  assert.deepEqual(cover('wicklow.pdf'), cover('luggala.pdf'));
});

test('every printed sector QR opens the intended sector', async () => {
  const proof = JSON.parse(await readFile(file('wicklow-proof.json')));
  for (const s of proof.sectors) {
    const page = s.qrPage;
    const crop = [s.qrX, s.qrY].map((v) => String(Math.floor((v * 180) / 25.4) - 7));
    const png = execFileSync('pdftoppm', [
      '-f',
      String(page),
      '-singlefile',
      '-r',
      '180',
      '-png',
      '-x',
      crop[0],
      '-y',
      crop[1],
      '-W',
      '142',
      '-H',
      '142',
      file('wicklow.pdf'),
    ]);
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, s.url, s.name);
  }
});

test('a different area builds without Wicklow assets or IDs', async (t) => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const dir = await mkdtemp(tmpdir() + '/guide-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  const area = {
    id: 'coast',
    name: 'Coast',
    country: 'Ireland',
    book: {
      title: 'Sea & Stone',
      edition: 'Sample',
      introduction: 'A local guide to the shore.',
      website: 'https://example.org/guide/',
    },
    crags: [
      {
        id: 'headland',
        name: 'Headland',
        sectors: [
          {
            id: 'beach',
            name: 'Beach',
            latitude: 51,
            longitude: -9,
            climbs: [
              {
                id: 'tide',
                name: 'Tide',
                type: 'Boulder',
                grade: '5',
                gradeSystem: 'Font',
                line: 'Follow the crack.',
              },
            ],
          },
        ],
      },
      { id: 'tor', name: 'Tor', sectors: [] },
    ],
  };
  await writeFile(dir + '/data.json', JSON.stringify(area));
  execFileSync(process.execPath, ['generate.mjs', '--guide', dir + '/data.json', '--out', dir]);
  const text = execFileSync('pdftotext', [dir + '/coast.pdf', '-'], { encoding: 'utf8' });
  assert.match(text, /Sea & Stone/);
  assert.match(text, /Follow the crack/);
  assert.doesNotMatch(text, /Wicklow|Luggala|North Gully/i);
  const report = JSON.parse(await readFile(dir + '/coast-proof.json'));
  assert.deepEqual(report.withoutTopo, ['Tide']);
  assert.equal(report.sectors[0].url, 'https://example.org/guide/#headland/beach');
});

test('route edition pairs topos and descriptions and links both indexes to the spreads', async () => {
  const report = JSON.parse(await readFile(file('wicklow-routes-proof.json')));
  const guide = JSON.parse(await readFile(new URL('../frontend/public/wicklow.json', import.meta.url)));
  const routes = guide.crags
    .filter((c) => c.id !== 'the-scalp')
    .flatMap((c) =>
      c.sectors.flatMap((s) =>
        s.climbs
          .filter((r) => ['Trad', 'Sport'].includes(r.type))
          .map((r) => [c.id + '/' + s.id + '/' + r.id, r]),
      ),
    );
  const source = new Map(routes);
  const text = execFileSync('pdftotext', ['-layout', file('wicklow-routes.pdf'), '-'], {
    encoding: 'utf8',
  }).split('\f');
  const normalize = (s) => s.normalize('NFKC').replace(/[\s’'\-]/gu, '');
  assert.equal(report.index.length, source.size);
  assert.doesNotMatch(text.join(''), /The Scalp|Bouldering|Route starts/i);
  for (const { id, page } of report.index) {
    const route = source.get(id);
    assert.equal(page % 2, 1);
    assert.ok(normalize(text[page - 1]).includes(normalize(route.name)), id);
    if (route.line) assert.ok(normalize(text[page - 1]).includes(normalize(route.line)), id);
    assert.ok(!text[page - 2].includes('Route starts'));
  }
  const doc = await PDFDocument.load(await readFile(file('wicklow-routes-reader.pdf')));
  assert.equal(doc.getPageCount(), report.pages / 2 + 1);
  const { PDFName } = await import('pdf-lib');
  const pages = doc.getPages();
  const destinations = pages
    .slice(Math.floor(Math.max(...report.index.map((r) => r.page)) / 2) + 1)
    .flatMap((p) =>
      p.node
        .Annots()
        .asArray()
        .map((ref) => doc.context.lookup(ref).get(PDFName.of('Dest')).get(0).toString()),
    );
  const expected = report.index.map((r) => pages[Math.floor(r.page / 2)].ref.toString());
  assert.deepEqual(
    destinations.slice(0, expected.length),
    report.index
      .toSorted((a, b) => a.name.localeCompare(b.name, 'en'))
      .map((r) => pages[Math.floor(r.page / 2)].ref.toString()),
  );
  assert.deepEqual(destinations.slice(expected.length).sort(), expected.sort());
});
