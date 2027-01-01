import { escape as e } from './content.mjs';
import { drawMap, mapBounds } from './paper.mjs';
import { grades } from '../frontend/src/guide/grades.js';
const t = String.raw;
export const leaf = (n, left, right, content) => t`\begin{leaf}
\running{${e(left)}}{${e(right)}}{${n}}
${content}
\end{leaf}`;
export const title = (name) => t`\titleline{9}{${e(name)}}`;
export const coord = (x) =>
  x?.latitude == null ? 'Location unverified' : [x.latitude, x.longitude].map((v) => v.toFixed(5)).join(', ');
function listPage(region, n, heading, rows, subtitle, targets) {
  return leaf(
    n,
    region,
    subtitle,
    title(heading) +
      rows
        .map(({ name, grade, page }, i) => {
          const y = 25 + i * 6;
          targets.push({ from: n, top: y, height: 6, to: page });
          return t`\txt{8}{${y}}{89}{\sizeat{9.25}{10}\fit{61}{${e(name)}}\hfill{\color{pine}\bfseries ${e(grade)}}\quad\makebox[5mm][r]{\bfseries ${page}}}
${i % 3 === 2 ? t`\draw[rulegray,line width=0.3pt] (8,${y + 4.5})--(97,${y + 4.5});` : ''}`;
        })
        .join('\n'),
  );
}

export async function mapPanel({ out, features, name }, key, items, paths, height, y) {
  items = items.filter((p) => p.latitude != null);
  const coords = [...items, ...paths.flat().map(([longitude, latitude]) => ({ longitude, latitude }))];
  if (!coords.length) return '';
  const { lon, lat, width, bar } = mapBounds(coords, height);
  const file = name + '-' + key + '-map.pdf';
  const pins = await drawMap(items, out(file), lon, lat, width, height, features, paths);
  const labels = [];
  const points = pins.map(([x, v], i) => {
    // Stagger close markers and keep the original position at the end of the leader.
    let a = x,
      b = v;
    for (let j = 0; j < 400; j++) {
      if (
        (a > 14 + (89 * bar) / width || b < height - 9) &&
        a >= 3 &&
        a <= 86 &&
        b >= 3 &&
        b <= height - 3 &&
        labels.every(([u, w]) => Math.hypot(u - a, w - b) > 5.4)
      )
        break;
      a = x + Math.sqrt(j) * Math.cos(j * 2.4);
      b = v + Math.sqrt(j) * Math.sin(j * 2.4);
    }
    labels.push([a, b]);
    return t`\draw[ink,line width=.4pt] (${x},${v})--(${a},${b});\pin{${a}}{${b}}{ink}{${items[i].number ?? i + 1}}`;
  });
  return t`\begin{scope}[shift={(8,${y})}]
\photo{0}{0}{89}{${file}}
\fill[white] (1,${height - 7}) rectangle (${14 + (89 * bar) / width},${height - 1});
\draw[ink, line width=0.6pt] (3,${height - 4})--(${3 + (89 * bar) / width},${height - 4});
\txt{${4 + (89 * bar) / width}}{${height - 5.6}}{11}{\sizeat{7}{8}${bar >= 1000 ? bar / 1000 + ' km' : bar + ' m'}}
${points.join('\n')}
\end{scope}
\txt{8}{${y + height + 1.5}}{89}{\sizeat{7.3}{8}${features.length ? '© OpenStreetMap contributors · ODbL' : 'Schematic locator'}\hfill North up · Approximate pins}`;
}

const types = { Boulder: 'Bouldering', Sport: 'Sport', Trad: 'Trad' };
export function covers(guide, subset, photos, qr) {
  const { crags, book = {}, country } = guide;
  const title = subset ? crags[0].name : book.title || guide.name + ' Climbing';
  const web = book.website;
  const words = title.trim().toUpperCase().split(/\s+/);
  const lines = words.length === 1 ? words : [words.slice(0, -1).join(' '), words.at(-1)];
  const front = t`\begin{leaf}
${photos.front ? t`\node at (0,0) {\includegraphics[width=105mm,height=148mm]{${photos.front}}};` : t`\fill[stock] (0,0) rectangle (105,148);`}
\node[anchor=north east,align=left,text=black] at (97,8) {\bfseries\sizeat{24}{22}\fit{45}{\shortstack[l]{${lines.map(e).join(t`\\`)}}}};
\end{leaf}`;
  const back = t`\begin{leaf}
\fill[stock] (0,0) rectangle (105,148);
${photos.back ? t`\photo{0}{0}{105}{${photos.back}}` : ''}

\txt{7}{96}{91}{\color{charcoal}\fit{91}{\tagline{${e(country.toUpperCase())}  /  ${e((book.edition || 'Field proof').toUpperCase())}}}}
\txt{7}{104}{58}{\color{charcoal}\fit{58}{\display\sizeat{16}{18}${e(title)}}${web ? t`\par\vspace{2mm}\normalfont\sizeat{9.5}{11}Scan for interactive topos, maps and current route notes.\par\vspace{1.5mm}\bfseries\fit{58}{${e(new URL(web).host)}}` : ''}}
${web ? t`\photo{71}{102}{27}{${qr}}` : ''}
\txt{7}{137}{91}{\color{charcoal}\sizeat{8}{9}Check access and conditions before climbing.}
\end{leaf}`;
  return { front, back };
}

export function indexes(book, index, region, targets) {
  const alpha = index.toSorted((a, b) => a.name.localeCompare(b.name, 'en'));
  const links = [];
  if (alpha.length) links.push({ chapter: true, name: 'Climbs A–Z', page: book.length + 1 });
  for (let i = 0; i < alpha.length; i += 18)
    book.push(
      listPage(region, book.length + 1, 'Climbs A–Z', alpha.slice(i, i + 18), 'Name / Grade / Page', targets),
    );
  if (alpha.length) links.push({ chapter: true, name: 'Grade index', page: book.length + 1 });
  for (const [type, heading] of Object.entries(types)) {
    const rank = (x) => grades[type].indexOf(x.grade.split(' ')[0]);
    const rows = alpha
      .filter((r) => r.type === type)
      .sort((a, b) => rank(a) - rank(b) || a.grade.localeCompare(b.grade, 'en', { numeric: true }));
    for (let i = 0; i < rows.length; i += 18)
      book.push(listPage(region, book.length + 1, heading, rows.slice(i, i + 18), 'Grade index', targets));
  }
  return links;
}

export function pad(book, region) {
  while ((book.length + 1) % 8) addLog(book, region);
}

export function addLog(book, region) {
  book.push(
    leaf(
      book.length + 1,
      region,
      'Climbing log',
      title('Field notes') +
        t`\txt{8}{26}{89}{\bfseries\color{pine}Date \qquad\qquad Crag and climb \hfill Conditions / notes}` +
        Array.from(
          { length: 15 },
          (_, i) => t`\draw[rulegray,line width=.35pt] (8,${34 + i * 7})--(97,${34 + i * 7});`,
        ).join('\n'),
    ),
  );
}
export function contentsPage(region, page, rows, targets) {
  const from = page;
  let y = 21;
  const gap = Math.min(5.5, (112 - rows.filter((r) => r.chapter).length * 2) / rows.length);
  return leaf(
    page,
    region,
    'Guide',
    title('Contents') +
      rows
        .map(({ name, chapter, page }) => {
          if (chapter) y += 2;
          const top = y;
          targets.push({ from, top, height: gap, to: page });
          y += gap;
          return t`\txt{8}{${top}}{89}{${chapter ? '\\bfseries\\color{pine}\\sizeat{10.4}{11}' : '\\hspace{5mm}\\sizeat{9.2}{10}'}\fit{74}{${e(name)}}\hfill ${page}}`;
        })
        .join('\n'),
  );
}

export function linkPages(book, region, records) {
  for (let i = 0; i < records.length; i += 12) {
    const rows = records.slice(i, i + 12);
    const blocks = rows.map((r, j) => {
      const x = 8 + (j % 3) * 30,
        y = 24 + Math.floor(j / 3) * 28;
      r.qrPage = book.length + 1;
      r.qrX = x + 5;
      r.qrY = y;
      return t`\photo{${r.qrX}}{${y}}{18}{${r.qr}}
\node[anchor=north] at (${x + 14},${y + 18.5}) {\fit{28}{\bfseries\sizeat{8.8}{9}${e(r.name)}}};
\node[anchor=north,text=pine] at (${x + 14},${y + 22.2}) {\fit{28}{\sizeat{7.5}{8}${e(r.crag)} · ${r.page}}};`;
    });
    book.push(leaf(book.length + 1, region, 'Online guide', title('Open a sector') + blocks.join('\n')));
  }
}
