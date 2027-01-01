// Match in printed millimetres. A crossing or a brief touch isn't a shared line.
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const at = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const minus = (a, b) => a.map((v, i) => v - b[i]);
function overlap(a, b, c, d, screen) {
  // A traverse can be climbed in either direction. Only share its ink
  // on screen, where a route can be selected to reveal its direction.
  if (screen && Math.abs(a[0] - b[0]) > 3 * Math.abs(a[1] - b[1]) && dot(minus(b, a), minus(d, c)) < 0)
    [c, d] = [d, c];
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
  const far = Math.max(start.gap, end.gap),
    near = Math.min(start.gap, end.gap);
  const anchor = Math.min(distance(a, c), distance(b, d));
  const close = far <= 2.1 && near <= 1.1 && (anchor <= 2.2 || far <= 0.6);
  // Allow separately sampled bends and long, offset traverses. Preserve
  // independent parallel climbs with distinct starts and finishes.
  const aligned =
    screen &&
    ((far <= 2.6 && (near <= 1.9 || anchor <= 2.4)) ||
      (far <= 3.6 && near <= 1.7 && to - from >= 10 && Math.abs(u[0]) > Math.abs(u[1]) * 3));
  if (!close && !aligned) return;
  // A shallow crossing can have close endpoints on opposite sides.
  const side = (p) => v[0] * (p[1] - c[1]) - v[1] * (p[0] - c[0]);
  if (side(a) * side(b) < 0 && Math.min(start.gap, end.gap) > 0.6) return;
  return { from, to, start: start.point, end: end.point };
}

// Earlier lines own the shared ink. Print only the remaining branches, so
// differing path lengths cannot give the same rock two out-of-phase dash patterns.
export function sharedLines(paths) {
  return sharedLineGroups(paths).flatMap((group) => group.pieces);
}

// Keep the pieces grouped by source so the app can style and hit-test each route.
export function sharedLineGroups(paths, { screen = false } = {}) {
  const strokes = [];
  return paths.map((path) => {
    const first = strokes.length;
    const segments = strokes.flatMap(({ points }) => points.slice(1).map((p, i) => [points[i], p]));
    // Retain a continuous version of the route for the selected highlight.
    const snapped = [path[0]];
    let run = [path[0]];
    function flush(arrow) {
      if (run.length > 1) strokes.push({ points: run, arrow });
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        len = distance(a, b);
      const matches = segments
        .map(([c, d]) => overlap(a, b, c, d, screen))
        .filter(Boolean)
        .sort((x, y) => x.from - y.from);
      let cursor = 0;
      for (const m of matches) {
        if (m.to <= cursor) continue;
        if (m.from - cursor > 2.2) run.push(m.start);
        else run[run.length - 1] = m.start;
        if (m.from - cursor > 2.2) snapped.push(m.start);
        else snapped[snapped.length - 1] = m.start;
        snapped.push(m.end);
        flush(false);
        run = [m.end];
        cursor = m.to;
      }
      if (!matches.length || len - cursor > 2.2) {
        run.push(b);
        snapped.push(b);
      }
    }
    // A final control point just beyond a shared finish otherwise leaves a spur.
    if (
      screen &&
      run.length === 2 &&
      run[0] !== path[0] &&
      distance(...run) < 2.6 &&
      strokes.some((stroke) => stroke.arrow && stroke.points.at(-1) === run[0])
    ) {
      run.pop();
      snapped.pop();
    }
    flush(true);
    return { pieces: strokes.slice(first), snapped };
  });
}
