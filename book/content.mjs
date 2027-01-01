import { topoCurve } from '../frontend/src/topos/topoCurve.js';
import { sharedLines } from '../frontend/src/topos/sharedLines.js';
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
export function overlay(routes, width, height, badges = false) {
  const lines = routes.map((c) => ({ routeNumber: c.topoNumber, points: c.photos[0].topo.points }));
  const paths = lines.map(({ points }) => points.map(([x, y]) => [x * width, y * height]));
  const xy = ([x, y]) => `(${x.toFixed(3)},${y.toFixed(3)})`;
  const strokes = sharedLines(paths).map(({ points, arrow }) => {
    const path = topoCurve(points, width)
      .map((cmd, i) => {
        if (!i) return xy(cmd);
        if (cmd.length === 2) return '--' + xy(cmd);
        return ` .. controls ${xy(cmd)} and ${xy(cmd.slice(2))} .. ${xy(cmd.slice(4))}`;
      })
      .join('');
    if (!path) return '';
    const tip = arrow ? ',-{Stealth[length=1.7mm,width=1.4mm]}' : '';
    return tex`\draw[line cap=round,dash pattern=on 1.15mm off .95mm,black,draw opacity=.36,line width=.68mm,postaction={draw=white,draw opacity=1,line width=.36mm${tip}}] ${path};`;
  });
  // Keep numbers legible even when two photos share a page.
  const labels = topoLabels(lines, width, height, Math.max(80, width) / 300).map(
    ({ x, y, routeNumber, startX, startY }) => {
      const cx = Math.max(2, Math.min(x, width - 2)),
        cy = Math.min(y, height - 1.6);
      const leader =
        Math.hypot(cx - startX, cy - startY) > 3.4
          ? tex`\draw[white,line width=.24mm] (${startX},${startY})--(${cx},${cy});`
          : '';
      if (badges)
        return tex`${leader}\node[anchor=center,circle,minimum size=4.4mm,fill=ink,draw=white,line width=.42pt,text=white] at (${cx},${cy}) {\bfseries\sizeat{9}{10}${routeNumber}};`;
      return tex`${leader}\node[anchor=center,text=white,rounded corners=.5mm,inner sep=.35mm,fill=black,fill opacity=.38,text opacity=1] at (${cx},${cy}) {\bfseries\sizeat{8.4}{9}\printnumber{${routeNumber}}};`;
    },
  );
  return [...strokes, ...labels].join('\n');
}

export function stats(crag) {
  const count = crag.sectors.length;
  const routes = crag.sectors.reduce((total, sector) => total + sector.climbs.length, 0);
  return tex`\txt{52}{18}{45}{\hfill\color{pine}\bfseries\sizeat{9}{10}${count} ${count === 1 ? 'sector' : 'sectors'}  ·  ${routes} ${routes === 1 ? 'climb' : 'climbs'}}`;
}
