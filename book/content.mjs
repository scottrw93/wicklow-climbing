import { topoLabels } from '../frontend/src/topos/topoGeometry.js';

const tex = String.raw;
export function escape(text) {
  if (typeof text !== 'string' || !text.trim()) throw Error('Missing book copy');
  return text
    .replace(
      /[\\{}%$&#_^~]/g,
      (c) =>
        ({ '\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}' })[c] ?? '\\' + c,
    )
    .replace(/\s+/g, ' ');
}
export function overlay(routes, width, height) {
  const lines = routes.map((c) => ({ routeNumber: c.topoNumber, points: c.photos[0].topo.points }));
  const xy = ([x, y]) => `(${(x * width).toFixed(3)},${(y * height).toFixed(3)})`;
  // White dashes and a light shadow keep the rock visible in print.
  const strokes = lines.map(({ points }) => {
    const path = points.map(xy).join('--');
    return tex`\draw[rounded corners=1.5mm,line cap=round,dash pattern=on 1.15mm off .95mm,black,draw opacity=.36,line width=.68mm,postaction={draw=white,draw opacity=1,line width=.36mm,-{Stealth[length=1.7mm,width=1.4mm]}}] ${path};`;
  });
  const labels = topoLabels(lines, width, height).map(({ x, y, routeNumber, startX, startY }) => {
    const cx = Math.max(2, Math.min(x, width - 2)),
      cy = Math.min(y, height - 1.6);
    const leader =
      Math.hypot(cx - startX, cy - startY) > 3.4
        ? tex`\draw[white,line width=.24mm] (${startX},${startY})--(${cx},${cy});`
        : '';
    return tex`${leader}\node[anchor=center,text=white] at (${cx},${cy}) {\bfseries\sizeat{8.4}{9}\printnumber{${routeNumber}}};`;
  });
  return [...strokes, ...labels].join('\n');
}

export function stats(crag) {
  const count = crag.sectors.length;
  const routes = crag.sectors.reduce((total, sector) => total + sector.climbs.length, 0);
  return tex`\txt{52}{18}{45}{\hfill\color{pine}\bfseries\sizeat{9}{10}${count} ${count === 1 ? 'sector' : 'sectors'}  ·  ${routes} ${routes === 1 ? 'climb' : 'climbs'}}`;
}
