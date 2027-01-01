import { readFile, writeFile } from 'node:fs/promises';
import QRCode from 'qrcode';
import { escape as e, overlay, stats } from './content.mjs';
import { leaf, title, coord, contentsPage, indexes, covers, mapPanel, pad } from './sections.mjs';
const t = String.raw;
const qr = (url, path) => QRCode.toFile(path, url, { scale: 12, margin: 4, errorCorrectionLevel: 'M' });
const linesOf = (r) => r.photos?.filter((p) => p.topo?.points?.length) ?? [];
const printable = (x) =>
  x.details?.filter((d) => d.text?.trim() && !/contact|phone|email/i.test(d.label)) ?? [];
const chunks = (values, n) =>
  Array.from({ length: Math.ceil(values.length / n) }, (_, i) => values.slice(i * n, i * n + n));
const gallery = (items) =>
  items.flatMap((x) => x.photos ?? []).filter((p) => !p.isTopo && !p.topo && p.src.startsWith('/photos/'));
const textBlocks = (text) =>
  text
    ?.trim()
    .match(/[\s\S]{1,540}(?:\s|$)|[\s\S]{1,540}/g)
    ?.filter((x) => x.trim()) ?? [];
function notes(x) {
  const rows = [];
  if (x.description?.trim()) rows.push(['', x.description]);
  if (x.approachMinutes != null) rows.push(['Walk in', x.approachMinutes + ' min']);
  if (x.parking) rows.push(['Parking', [coord(x.parking), x.parking.note].filter(Boolean).join(' · ')]);
  if (x.locationNote) rows.push(['Location', x.locationNote]);
  for (const d of printable(x)) rows.push([d.label, d.text]);
  return rows.flatMap(([label, text]) =>
    textBlocks(text).map((part, i) =>
      label ? t`\note{${e(label)}${i ? ' (continued)' : ''}}{${e(part)}}` : t`${e(part)}\par\vspace{2.6mm}`,
    ),
  );
}
function starts(s) {
  const groups = new Map();
  for (const r of s.climbs) {
    if (r.type !== 'Sport' || !r.start?.trim()) continue;
    if (!groups.has(r.start)) groups.set(r.start, []);
    groups.get(r.start).push(r.topoNumber);
  }
  return [...groups].flatMap(([text, ids]) =>
    textBlocks(text).map((part) => t`\note{Start · ${ids.join(', ')}}{${e(part)}}`),
  );
}
function entries(r, sharedFA) {
  const details = printable(r).filter((d) => !sharedFA || d.label !== 'First ascent'),
    rating = details.find((d) => d.label === 'Route rating')?.text;
  const stars = /^★{1,5}$/.test(rating) ? rating.length : 0;
  const name = e(r.name) + (stars ? ' ' + t`\starbadge{}`.repeat(stars) : '');
  const body = [r.type !== 'Sport' && r.start, r.line, r.description, r.locationNote]
    .filter(Boolean)
    .join(' ');
  const extra = details
    .filter((d) => !stars || d.label !== 'Route rating')
    .map((d) => (d.label === 'First ascent' ? 'FA' : d.label) + '  ' + d.text)
    .join('   ·   ');
  const parts = textBlocks(body);
  if (!parts.length) parts.push('');
  const metas = textBlocks(extra);
  if (metas.length && parts.at(-1).length + metas[0].length > 520) parts.push('');
  const last = parts.length - 1;
  return Array.from({ length: last + Math.max(1, metas.length) }, (_, i) => {
    const detail = metas[i - last];
    return t`\route{${r.topoNumber}}{${name}${i ? ' (cont.)' : ''}}{${r.lengthMetres ? r.lengthMetres + t` m\quad ` : ''}${e(r.grade)}}{${parts[i] ? e(parts[i]) : ''}${detail ? t`\par{\color{pine}\sizeat{8.25}{9.8}${e(detail)}\par}` : ''}}`;
  });
}

// Group by photograph rather than the face's name. Include climbs lacking a line.
export function faces(s) {
  const groups = new Map();
  for (const r of s.climbs) {
    const photos = linesOf(r);
    for (const photo of photos.length ? photos : [null]) {
      const key = photo?.src ?? null;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ route: r, photo });
    }
  }
  return [...groups];
}
async function measure(blocks, { layout, compile, out }) {
  const unique = [...new Set(blocks)];
  const rows = unique.map(
    (block, i) => t`\sbox{\blockbox}{\parbox{89mm}{\sizeat{9.5}{11.4}\raggedright ${block}}}
\typeout{block-${i}=\the\dimexpr\ht\blockbox+\dp\blockbox\relax}`,
  );
  await writeFile(out('measure.tex'), layout + rows.join('\n') + t`\end{document}`);
  compile('measure', 1);
  const log = await readFile(out('measure.log'), 'utf8');
  const heights = new Map();
  for (const [, i, pt] of log.matchAll(/block-(\d+)=([0-9.]+)pt/g))
    heights.set(unique[i], (Number(pt) * 25.4) / 72.27 + (unique[i].startsWith('\\note') ? 0.35 : 0.9));
  if (heights.size !== unique.length) throw Error('Missing measurements in measure.log');
  return (block) => heights.get(block);
}
function recordPhoto(photo, width, page, height) {
  const dpi = Math.floor(25.4 * Math.min(photo.width / width, height ? photo.height / height : Infinity));
  Object.assign(photo, { dpi, below300: dpi < 300, page });
}

export async function buildBook(ctx) {
  const { guide, out, image, name, subset } = ctx;
  const { crags, book: settings = {} } = guide;
  const sectors = crags.flatMap((c) => c.sectors);
  const routes = sectors.flatMap((s) => s.climbs);
  for (const s of sectors) s.climbs.forEach((r, i) => (r.topoNumber ??= i + 1));
  const topos = new Set(routes.flatMap(linesOf).map((p) => p.src));
  const pictures = [
    ...new Set(
      gallery([...crags, ...sectors, ...routes])
        .map((p) => p.src)
        .filter((src) => !topos.has(src)),
    ),
  ];
  const options = [...pictures, ...topos];
  async function cover(src, w, h) {
    if (!src) return;
    const photo = await image(src, w, h);
    recordPhoto(photo, w, null, h);
    return photo.file;
  }
  const site = settings.website?.replace(/\/?$/, '/');
  const link = site && (subset ? site + '#' + crags[0].id : site);
  const code = name + '-back.png';
  if (link) await qr(link, out(code));
  const pick = (key, defaultSrc) => (options.includes(settings[key]) ? settings[key] : defaultSrc);
  const photos = {
    front: await cover(pick('coverPhoto', options[0]), 95, 71.25),
    back: await cover(pick('backPhoto', pictures.at(-1) ?? options.at(-1)), 95, 80),
  };
  const { front, back } = covers(guide, subset, photos, code);
  const region = guide.name;
  const info = new Map();
  const description = new Map();
  const routeCopy = new Map();
  const introduction = notes({ description: settings.introduction });
  for (const c of crags) {
    info.set(c, notes(c));
    for (const s of c.sectors) {
      const items = notes(s);
      const ascents = new Set(
        s.climbs.map((r) => printable(r).find((d) => d.label === 'First ascent')?.text),
      );
      const common = s.climbs.length > 1 && ascents.size === 1 && [...ascents][0];
      if (common) items.push(t`\note{First ascents}{${e(common)}}`);
      for (const r of s.climbs) routeCopy.set(r, entries(r, common));
      for (const rock of s.rocks ?? []) {
        const paragraphs = notes(rock);
        if (paragraphs.length) items.push(t`\note{${e(rock.name)}}{${paragraphs.join(' ')}}`);
      }
      info.set(s, items);
      description.set(s, starts(s));
    }
  }
  const height = await measure(
    [...introduction, ...[...info.values(), ...description.values(), ...routeCopy.values()].flat()],
    ctx,
  );
  const book = [front],
    index = new Map(),
    chapters = [],
    sectorPages = [],
    contents = [];
  const next = () => book.length + 1;
  const add = (left, right, body) => book.push(leaf(next(), left, right, body));

  // Lay out notes before the corresponding topo. Use leftover space for gallery photos.
  async function prose(left, right, heading, blocks, images = []) {
    let pending = [...blocks];
    while (pending.length) {
      let used = 0;
      const copy = [];
      while (pending.length && used + height(pending[0]) < 106) {
        used += height(pending[0]);
        copy.push(pending.shift());
      }
      if (!copy.length) throw Error('Note too long in ' + heading);
      let body = title(heading) + t`\block{27}{108}{${copy.join('\n')}}`;
      if (images.length && used < 78) {
        const h = Math.min(105 - used, 54);
        const photo = await image(images.shift(), 89, h);
        recordPhoto(photo, 89, next(), h);
        body += t`\photo{8}{${30 + used}}{89}{${photo.file}}`;
      }
      add(left, right, body);
    }
  }
  if (!subset) {
    const pins = crags.map((c, i) => ({
      ...([c, ...c.sectors].find((x) => x.latitude != null) ?? {}),
      number: i + 1,
    }));
    const map = await mapPanel(ctx, 'region', pins, [], 74, 27);
    const caption = t`\block{${map ? 108 : 28}}{${map ? 27 : 100}}{\note{Reading the topos}{The number marks the start. Follow the dashed white line towards the arrow. ${routes.some((r) => linesOf(r).some((p) => p.topo.draft)) ? 'The guide includes draft lines. ' : ''}Verify access, route positions and fixed gear before use.}}`;
    add(region, guide.country, title(settings.title || region + ' Climbing') + map + caption);
    await prose(region, guide.country, 'Introduction', introduction);
  }
  const firstContents = next();
  const contentsCount = subset
    ? 0
    : Math.ceil((crags.length + sectors.length + (routes.length ? 2 : 0)) / 25);
  book.push(...Array(contentsCount).fill(null));
  for (const [ci, c] of crags.entries()) {
    const chapter = { chapter: true, name: c.name, page: next() };
    chapters.push(chapter);
    contents.push({ ...chapter, name: ci + 1 + '   ' + c.name });
    const points = c.sectors.map((s, i) => ({ ...s, number: i + 1 }));
    if (c.parking) points.push({ ...c.parking, number: 'P' });
    if (!points.some((p) => p.latitude != null) && c.latitude != null) points.push({ ...c, number: 'C' });
    const paths = [c, ...c.sectors].flatMap((x) => (x.approachPath ? [x.approachPath.coordinates] : []));
    const map = await mapPanel(ctx, 'chapter-' + ci, points, paths, 87, 27);
    const images = [
      ...new Set(
        gallery([c, ...c.sectors])
          .map((p) => p.src)
          .filter((src) => !topos.has(src) && src !== settings.coverPhoto && src !== settings.backPhoto),
      ),
    ];
    const chapterTitle = t`\txt{8}{15}{43}{\fit{43}{\display\sizeat{20}{22}${e(c.name)}}}${stats(c)}`;
    const guideText = [c.parking ? 'P   Parking' : '', paths.length ? 'Blue line   Approach' : '', coord(c)]
      .filter(Boolean)
      .join('    /    ');
    const key = t`\txt{8}{122}{89}{\sizeat{8.6}{10}${e(guideText)}}`;
    // In a short directory, use the lower part of the page for access notes.
    const intro = info.get(c);
    const introHeight = intro.reduce((sum, b) => sum + height(b), 0);
    const inlineIntro = c.sectors.length > 1 && c.sectors.length * 5.4 + introHeight < 103;
    const dirs = chunks(c.sectors, 18);
    const directory = [];
    const reserve = next();
    book.push(null);
    if (c.sectors.length > 1) book.push(...Array(dirs.length).fill(null));
    if (!inlineIntro) await prose(c.name, 'Crag notes', 'Access and conditions', info.get(c), images);
    for (const [si, s] of c.sectors.entries()) {
      const start = next();
      contents.push({ name: s.name, page: start });
      directory.push(
        t`\txt{8}{${28 + (si % 18) * 5.4}}{89}{\sizeat{9.4}{10}\makebox[6mm][l]{\bfseries\color{pine}${si + 1}}\fit{58}{${e(s.name)}}\hfill\sizeat{8}{9}${s.latitude == null ? 'No pin' : s.climbs.length + ' climbs'}\quad\bfseries ${start}}`,
      );
      const blocks = [...info.get(s), ...description.get(s)];
      const size = blocks.reduce((sum, b) => sum + height(b), 0);
      const inline = !!s.climbs.length && size > 0 && size <= 23;
      if (!inline)
        await prose(
          c.name,
          s.name,
          description.get(s).length ? 'Notes and starts' : 'Crag notes',
          blocks,
          images,
        );
      const views = faces(s);
      if (!views.length && start === next())
        add(c.name, 'Sector', title(s.name) + t`\txt{8}{30}{89}{No climbs recorded.}`);
      const url = site ? site + '#' + c.id + '/' + s.id : null;
      const qfile = name + '-sector-' + sectorPages.length + '.png';
      if (url) await qr(url, out(qfile));
      const record = { name: s.name, url, page: start, topoPage: views.length ? next() : null };
      sectorPages.push(record);
      for (const [vi, [src, lines]] of views.entries()) {
        const photo = src ? await image(src) : null;
        const rock = s.rocks?.find((x) => x.id === lines[0].route.rockId);
        const label = rock?.name ?? s.name;
        const facePage = next();
        const copy = lines.flatMap(({ route }) => routeCopy.get(route).map((text) => ({ route, text })));
        const total = copy.reduce((sum, row) => sum + height(row.text), 0);
        const extra = inline && vi === 0 ? size + 2 : 0;
        const maxHeight = photo ? Math.min(100 - extra, (89 * photo.height) / photo.width) : 0;
        const h =
          97 - extra - total >= Math.min(maxHeight, photo?.height > photo?.width ? 63 : 44)
            ? Math.min(maxHeight, 97 - extra - total)
            : maxHeight;
        function picture(rows, H, offset = 0) {
          const w = (H * photo.width) / photo.height;
          const selected = new Set(rows.map((r) => r.route));
          const draw = lines
            .filter((x) => selected.has(x.route))
            .map((x) => ({ topoNumber: x.route.topoNumber, photos: [x.photo] }));
          return t`\begin{scope}[shift={(${(105 - w) / 2},${31 + offset})}]
\photo{0}{0}{${w}}{${photo.file}}
${overlay(draw, w, H)}
\end{scope}`;
        }
        if (photo) recordPhoto(photo, (h * photo.width) / photo.height, facePage);
        const pending = [...copy];
        do {
          const first = next() === facePage;
          const meta = first || !photo ? coord(rock?.latitude ? rock : s) : 'Topo on page ' + facePage;
          const heading = t`\txt{8}{14}{69}{\fit{69}{\display\sizeat{15}{16}${e(label)}}}
\txt{8}{22}{69}{\fit{69}{\sizeat{8.35}{9}\color{pine}${meta}\quad / \quad ${e([...new Set(lines.map((l) => l.route.gradeSystem))].join(' · '))}}}
${url ? t`\photo{79}{12}{18}{${qfile}}` : ''}`;
          const preface = first && extra ? t`\block{31}{${extra}}{${blocks.join('\n')}}` : '';
          let body = first && photo ? picture(copy, h, extra) : '';
          let y = (body ? 34 + h : 31) + (first ? extra : 0);
          let used = 0;
          const batch = [];
          while (pending.length && used + height(pending[0].text) < 133 - y) {
            const row = pending.shift();
            batch.push(row);
            used += height(row.text);
            const r = row.route;
            if (!index.has(r))
              index.set(r, {
                id: [c.id, s.id, r.id].join('/'),
                name: r.name,
                grade: r.grade,
                type: r.type,
                page: next(),
              });
          }
          if (!batch.length && !body) throw Error('Route too long: ' + pending[0].route.name);
          const inset = Math.min(h, 98 - used);
          if (!body && photo && inset >= 38 && (inset * photo.width) / photo.height >= 25) {
            body = picture(batch, inset);
            y = 34 + inset;
          }
          if (batch.length) body += t`\block{${y}}{${135 - y}}{${batch.map((row) => row.text).join('\n')}}`;
          if (pending.length)
            body += t`\txt{8}{133}{89}{\sizeat{7.6}{8}\bfseries\color{pine}\hfill Routes continue on page ${next() + 1}}`;
          add(
            c.name,
            s.name + (views.length > 1 ? ' / ' + (vi + 1) + ' of ' + views.length : ''),
            heading + preface + body,
          );
        } while (pending.length);
      }
    }
    const single =
      c.sectors.length === 1
        ? t`\txt{8}{130}{89}{\sizeat{9}{10}\bfseries 1  \quad\fit{59}{${e(c.sectors[0].name)}}\hfill ${coord(c.sectors[0])}}`
        : '';
    book[reserve - 1] = leaf(
      reserve,
      c.name,
      map ? 'Sector map' : 'Crag overview',
      chapterTitle + map + key + single,
    );
    if (c.sectors.length > 1)
      chunks(directory, 18).forEach((rows, i) => {
        book[reserve + i] = leaf(
          reserve + 1 + i,
          c.name,
          'Directory',
          title('Sectors') +
            rows.join('\n') +
            (inlineIntro
              ? t`\block{${30 + rows.length * 5.4}}{${105 - rows.length * 5.4}}{${intro.join('\n')}}`
              : ''),
        );
      });
  }
  if (index.size !== routes.length) throw Error('Missing route in printed index');
  if (!subset || routes.length > 8) contents.push(...indexes(book, [...index.values()], region));
  for (let i = 0; i < contentsCount; i++)
    book[firstContents - 1 + i] = contentsPage(
      region,
      firstContents + i,
      contents.slice(i * 25, i * 25 + 25),
    );
  pad(book, region);
  book.push(back);
  return { book, index: [...index.values()], sectors: sectorPages, chapters };
}
