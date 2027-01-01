// Coordinates are in the renderer's units (canvas pixels or print millimetres).
// Keep long runs straight and round each bend locally. Limiting the tangent
// lengths to half either leg prevents consecutive curves from doubling back.
export function topoCurve(points, width) {
  const vertices = points.filter(([x, y], i) => !i || x !== points[i - 1][0] || y !== points[i - 1][1]);
  if (vertices.length < 2) return [];
  const commands = [vertices[0]];
  for (let i = 1; i < vertices.length - 1; i++) {
    const [x, y] = vertices[i];
    const [ax, ay] = vertices[i - 1];
    const [bx, by] = vertices[i + 1];
    const before = Math.hypot(ax - x, ay - y);
    const after = Math.hypot(bx - x, by - y);
    const u = [(ax - x) / before, (ay - y) / before];
    const v = [(bx - x) / after, (by - y) / after];
    const cosTurn = Math.max(-1, Math.min(1, -u[0] * v[0] - u[1] * v[1]));
    if (cosTurn > 0.99999) continue;
    // Cubic approximation of a circular arc. Tighten hairpins more than
    // gentle bends so the line stays close to the rock feature.
    const halfCos = Math.sqrt((1 + cosTurn) / 2);
    const trim = Math.min(width * 0.06 * (0.45 + 0.55 * halfCos), before / 2, after / 2);
    const handle = (trim * 4 * halfCos) / (3 * (1 + halfCos));
    const offset = (dir, d) => [x + dir[0] * d, y + dir[1] * d];
    commands.push(offset(u, trim), [
      ...offset(u, trim - handle),
      ...offset(v, trim - handle),
      ...offset(v, trim),
    ]);
  }
  commands.push(vertices.at(-1));
  return commands;
}
