// Match in printed millimetres. A crossing or a brief touch isn't a shared line.
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const at = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const minus = (a, b) => a.map((v, i) => v - b[i]);
function overlap(a, b, c, d) {
  const u = minus(b, a),
    v = minus(d, c),
    len = distance(a, b),
    base = distance(c, d);
  if (Math.min(len, base) < 4 || dot(u, v) < 0.96 * len * base) return;
  const from = Math.max(0, dot(minus(c, a), u) / len);
  const to = Math.min(len, dot(minus(d, a), u) / len);
  if (to - from < 4) return;
  function match(s) {
    const p = at(a, b, s / len);
    const t = Math.max(0, Math.min(base, dot(minus(p, c), v) / base));
    const q = t < 1.6 ? c : base - t < 1.6 ? d : at(c, d, t / base);
    return { point: q, gap: distance(p, q) };
  }
  const start = match(from),
    end = match(to);
  if (Math.max(start.gap, end.gap) > 2.1 || Math.min(start.gap, end.gap) > 1.1) return;
  // Without a shared endpoint, require near-coincidence along the entire
  // overlap. This also handles two tracings sampled at different intervals.
  if (Math.min(distance(a, c), distance(b, d)) > 2.2 && Math.max(start.gap, end.gap) > 0.6) return;
  // A shallow crossing can have close endpoints on opposite sides.
  const side = (p) => v[0] * (p[1] - c[1]) - v[1] * (p[0] - c[0]);
  if (side(a) * side(b) < 0 && Math.min(start.gap, end.gap) > 0.6) return;
  return { from, to, start: start.point, end: end.point };
}

// Earlier lines own the shared ink. Print only the remaining branches, so
// differing path lengths cannot give the same rock two out-of-phase dash patterns.
export function sharedLines(paths) {
  const strokes = [];
  for (const path of paths) {
    const segments = strokes.flatMap(({ points }) => points.slice(1).map((p, i) => [points[i], p]));
    let run = [path[0]];
    function flush(arrow) {
      if (run.length > 1) strokes.push({ points: run, arrow });
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        len = distance(a, b);
      const matches = segments
        .map(([c, d]) => overlap(a, b, c, d))
        .filter(Boolean)
        .sort((x, y) => x.from - y.from);
      let cursor = 0;
      for (const m of matches) {
        if (m.to <= cursor) continue;
        if (m.from - cursor > 2.2) run.push(m.start);
        else run[run.length - 1] = m.start;
        flush(false);
        run = [m.end];
        cursor = m.to;
      }
      if (!matches.length || len - cursor > 2.2) run.push(b);
    }
    flush(true);
  }
  return strokes;
}
