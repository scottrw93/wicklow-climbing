import { escape as e, overlay } from './content.mjs';
import { coord, leaf } from './sections.mjs';
const t = String.raw;

function figure(face, x, y, w, h, rows = face.copy, badges = false) {
  const selected = new Set(rows.map((r) => r.route));
  const draw = face.lines
    .filter((x) => selected.has(x.route))
    .map((x) => ({ topoNumber: x.route.topoNumber, photos: [x.photo] }));
  return t`\begin{scope}[shift={(${x},${y})}]
\photo{0}{0}{${w}}{${face.photo.file}}
${overlay(draw, w, h, badges)}
\end{scope}`;
}
function caption(face, x, y, w, short = false) {
  const size = short ? 11 : 14;
  return t`\txt{${x}}{${y}}{${w}}{\fit{${w}}{\bfseries\color{ink}\sizeat{${size}}{${size + 1}}${e(face.label)}}}
\txt{${x}}{${y + (short ? 4.7 : 5.7)}}{${w}}{\fit{${w}}{\color{black!65}\sizeat{8.3}{9}${face.location}${short ? '' : t`\quad / \quad ${e(face.system)}`}}}`;
}

// Place neighbouring portrait topos side by side when every description still fits.
function pair(a, b) {
  if (!b || a.aspect > 1 || b.aspect > 1 || !a.photo || !b.photo) return null;
  const h = Math.min(46 / Math.max(a.aspect, b.aspect), 112 - a.total - b.total);
  return h >= 49 && Math.min(a.aspect, b.aspect) * h >= 28 ? h : null;
}

// Minimise page turns, then balance the amount of copy on each spread.
function batches(rows, height) {
  const plans = [{ cost: 0, groups: [] }];
  for (let end = 1; end <= rows.length; end++) {
    let used = 0;
    for (let start = end - 1; start >= 0; start--) {
      used += height(rows[start].text);
      if (used > 116) break;
      const cost = plans[start].cost + 20000 + (116 - used) ** 2;
      if (!plans[end] || cost < plans[end].cost)
        plans[end] = { cost, groups: [...plans[start].groups, rows.slice(start, end)] };
    }
    if (!plans[end]) throw Error('Route too long: ' + rows[end - 1].route.name);
  }
  return plans.at(-1).groups;
}

export async function spreads({
  c,
  s,
  views,
  routesOnly,
  image,
  routeCopy,
  inline,
  blocks,
  size,
  book,
  height,
  index,
  recordPhoto,
}) {
  const faces = [];
  for (const [src, lines] of views) {
    const photo = src ? await image(src) : null;
    const rock = s.rocks?.find((x) => x.id === lines[0].route.rockId);
    const copy = lines.flatMap(({ route }) => routeCopy.get(route).map((text) => ({ route, text })));
    const total = copy.reduce((sum, row) => sum + height(row.text), 0);
    faces.push({
      lines,
      photo,
      aspect: photo ? photo.width / photo.height : 0,
      label: rock?.name ?? s.name,
      copy,
      total,
      location: coord(rock?.latitude ? rock : s),
      system: [...new Set(lines.map((l) => l.route.gradeSystem))].join(' · '),
    });
  }
  const next = () => book.length + 1;
  function record(rows) {
    for (const { route: r } of rows) {
      if (!index.has(r))
        index.set(r, {
          id: [c.id, s.id, r.id].join('/'),
          name: r.name,
          grade: r.grade,
          type: r.type,
          page: next(),
        });
    }
  }
  const add = (body) => book.push(leaf(next(), c.name, s.name, body));
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i];
    const { photo, copy, total, aspect } = face;
    const facePage = next();
    const extra = inline && i === 0 ? size + 2 : 0;
    if (routesOnly && photo) {
      for (const rows of batches(copy, height)) {
        const labels = [...new Set(rows.map((r) => r.route.topoNumber))];
        const range =
          labels.length > 1 && labels.every((n, i) => n === labels[0] + i)
            ? labels[0] + '–' + labels.at(-1)
            : labels.join(', ');
        const h = Math.min(95 / aspect, 122 - extra);
        const w = h * aspect;
        const note = extra ? t`\block{6}{${extra}}{${blocks.join('\n')}}` : '';
        const y = 6 + extra + (122 - extra - h) / 2;
        const footer = t`\txt{8}{131}{89}{\sizeat{9}{10}\color{pine}\bfseries ${e(face.system)}\hfill\normalfont ${face.location}}`;
        recordPhoto(photo, w, next());
        add(note + figure(face, (105 - w) / 2, y, w, h, rows, true) + footer);
        const heading = t`\txt{8}{7}{89}{\color{ink}\fit{68}{\display\sizeat{16}{18}${e(s.name)}}\hfill\color{pine}\fit{18}{\bfseries\sizeat{12}{13}${range}}}`;
        const space = Math.min(
          5,
          (116 - rows.reduce((n, r) => n + height(r.text), 0)) / Math.max(1, rows.length - 1),
        );
        record(rows);
        add(heading + t`\block{19}{118}{${rows.map((r) => r.text).join(t`\vspace{${space}mm}`)}}`);
      }
      continue;
    }
    const pairHeight = !extra && pair(face, faces[i + 1]);
    if (pairHeight) {
      const rows = [];
      let body = '';
      for (const [j, item] of [face, faces[++i]].entries()) {
        const width = pairHeight * item.aspect;
        const x = 5 + j * 48.5;
        body += figure(item, x + (46.5 - width) / 2, 6, width, pairHeight);
        const range = item.lines.map((l) => l.route.topoNumber).join(', ');
        body += caption({ ...item, label: range + '   ' + item.label }, x, 9 + pairHeight, 46.5, true);
        recordPhoto(item.photo, width, facePage);
        rows.push(...item.copy);
      }
      record(rows);
      add(body + t`\block{${21 + pairHeight}}{${115 - pairHeight}}{${rows.map((r) => r.text).join('\n')}}`);
      continue;
    }
    const maxHeight = photo ? Math.min(116 - extra, 95 / aspect) : 0;
    const together = 114 - extra - total >= Math.min(maxHeight, aspect < 1 ? 63 : 43);
    const h = together ? Math.min(maxHeight, 114 - extra - total) : maxHeight;
    const pending = [...copy];
    if (photo) recordPhoto(photo, h * aspect, facePage);
    while (pending.length) {
      const first = next() === facePage;
      let y = 6;
      let body = '';
      if (first && extra) {
        body += t`\block{6}{${extra}}{${blocks.join('\n')}}`;
        y += extra;
      }
      if (first && photo) {
        body += figure(face, (105 - h * aspect) / 2, y, h * aspect, h);
        y += h + 2.5;
      }
      if (first) {
        body += caption(face, 8, y, 89);
        y += 12;
      } else {
        body += t`\txt{8}{8}{89}{\fit{61}{\display\sizeat{16}{18}${e(face.label)}}\hfill\color{pine}\sizeat{8.5}{10}${photo ? 'Topo · ' + facePage : 'Continued'}}`;
        y = 19;
      }
      let used = 0;
      const batch = [];
      while (pending.length && used + height(pending[0].text) < 135 - y) {
        const row = pending.shift();
        batch.push(row);
        used += height(row.text);
      }
      if (!batch.length && (!first || !photo)) throw Error('Route too long: ' + pending[0].route.name);
      // A page turn separates the photo from its routes. Repeat just the lines on this page.
      const inset = Math.min(h, 113 - used);
      if (
        !first &&
        photo &&
        inset >= 38 &&
        inset * aspect >= 25 &&
        !(facePage % 2 === 0 && next() === facePage + 1)
      ) {
        body += figure(face, (105 - inset * aspect) / 2, y, inset * aspect, inset, batch);
        y += inset + 3;
      }
      if (batch.length) body += t`\block{${y}}{${137 - y}}{${batch.map((row) => row.text).join('\n')}}`;
      record(batch);
      add(body);
    }
  }
}
