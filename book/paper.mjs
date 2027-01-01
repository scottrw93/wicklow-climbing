import { PDFDocument, rgb } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';

const mm = 72 / 25.4;
const color = (hex) => rgb(...hex.match(/../g).map((channel) => parseInt(channel, 16) / 255));

export function mapBounds(points, height) {
  const xs = points.map((p) => p.longitude),
    ys = points.map((p) => p.latitude);
  const mid = (list) => (Math.min(...list) + Math.max(...list)) / 2;
  const span = (list) => Math.max(...list) - Math.min(...list);
  const lat = mid(ys),
    lon = mid(xs);
  const width = Math.max(
    250,
    1.22 * 111320 * Math.max(span(xs) * Math.cos((lat * Math.PI) / 180), (span(ys) * 89) / height),
  );
  const unit = 10 ** Math.floor(Math.log10(width / 4));
  const bar = [5, 2, 1].find((n) => n * unit <= width / 4) * unit;
  return { lat, lon, width, bar };
}

export async function drawMap(pins, target, lon, lat, metres, height, features, paths) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([89 * mm, height * mm]);
  const scale = (89 * mm) / metres;
  const project = ([x, y]) => [
    44.5 * mm + (x - lon) * 111320 * Math.cos((lat * Math.PI) / 180) * scale,
    (height / 2) * mm - (y - lat) * 111320 * scale,
  ];
  page.drawRectangle({ width: page.getWidth(), height: page.getHeight(), color: color('F2F1E5') });
  const layers = {
    heath: ['E7E8D5'],
    wood: ['BACDB3'],
    water: ['94C6D9'],
    stream: ['80B2CE', 0.5],
    cliff: ['776F66', 1.1],
    path: ['876845', 0.75],
    road: ['969284', 1.2],
    main: ['B87832', 2],
  };
  for (const [kind, [hex, line]] of Object.entries(layers)) {
    if (metres > 5000 && !['wood', 'water', 'main', 'heath'].includes(kind)) continue;
    for (const f of features) {
      if (f.properties.kind !== kind) continue;
      const { type, coordinates } = f.geometry;
      const segments =
        type === 'MultiPolygon' ? coordinates.flat() : type === 'LineString' ? [coordinates] : coordinates;
      for (const segment of segments) {
        const points = segment.map(project);
        if (
          !points.length ||
          [0, 1].some(
            (i) => points.every((p) => p[i] < 0) || points.every((p) => p[i] > (i ? height : 89) * mm),
          )
        )
          continue;
        const path = 'M' + points.map((p) => p.map((x) => x.toFixed(2)).join(' ')).join(' L');
        page.drawSvgPath(path, {
          y: page.getHeight(),
          ...(line
            ? {
                borderColor: color(hex),
                borderWidth: metres > 5000 ? 0.35 : line,
                borderDashArray: kind === 'path' ? [3, 2] : undefined,
              }
            : { color: color(hex) }),
        });
      }
    }
  }
  for (const path of paths) {
    page.drawSvgPath(
      'M' +
        path
          .map(project)
          .map((pair) => pair.join(' '))
          .join(' L'),
      { y: page.getHeight(), borderColor: color('1769E0'), borderWidth: 1.3 },
    );
  }
  await writeFile(target, await doc.save());
  return pins.map((p) => project([p.longitude, p.latitude]).map((v) => +(v / mm).toFixed(2)));
}

// Duplex, long-edge flip. Cut across the sheet to separate the two folios.
export async function impose(bytes) {
  const doc = await PDFDocument.create();
  const original = await PDFDocument.load(bytes);
  if (
    original.getPageCount() % 8 !== 0 ||
    original
      .getPages()
      .some((p) => Math.abs(p.getWidth() / mm - 105) > 0.1 || Math.abs(p.getHeight() / mm - 148) > 0.1)
  )
    throw Error('Expected groups of eight A6 pages');
  const pages = await doc.embedPages(original.getPages());
  for (let offset = 0; offset < pages.length; offset += 8)
    for (const side of [
      [8, 1, 6, 3],
      [2, 7, 4, 5],
    ]) {
      const sheet = doc.addPage([210 * mm, 297 * mm]);
      side.forEach((n, i) =>
        sheet.drawPage(pages[offset + n - 1], {
          x: (i % 2) * 105 * mm,
          y: (i < 2 ? 149 : 0) * mm,
          width: 105 * mm,
          height: 148 * mm,
        }),
      );
      for (const y of [148, 149])
        sheet.drawLine({
          start: { x: 6 * mm, y: y * mm },
          end: { x: 204 * mm, y: y * mm },
          thickness: 0.25,
          color: color('989898'),
        });
    }
  return doc.save();
}

// A single screen always shows the two pages visible in an open book.
export async function reader(bytes, links) {
  const doc = await PDFDocument.create();
  const original = await PDFDocument.load(bytes);
  const pages = await doc.embedPages(original.getPages());
  const { width, height } = pages[0];
  for (let i = 0; i < pages.length;) {
    const pair = i > 0 && i < pages.length - 1;
    const sheet = doc.addPage([pair ? 2 * width : width, height]);
    sheet.drawPage(pages[i++]);
    if (pair) {
      sheet.drawPage(pages[i++], { x: width });
      sheet.drawLine({
        start: { x: width, y: 0 },
        end: { x: width, y: height },
        color: color('DAE2DE'),
        thickness: 0.6,
      });
    }
  }
  // The cover occupies its own screen. Printed pages 2 and 3 share screen index 1.
  for (const { from, top, height: rowHeight, to } of links) {
    const sheet = doc.getPage(Math.floor(from / 2));
    const x = from % 2 ? width : 0;
    const link = doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Border: [0, 0, 0],
      Rect: [x + 7 * mm, height - (top + rowHeight - 0.6) * mm, x + 98 * mm, height - (top - 0.6) * mm],
      Dest: [doc.getPage(Math.floor(to / 2)).ref, 'Fit'],
    });
    sheet.node.addAnnot(doc.context.register(link));
  }
  return doc.save();
}
