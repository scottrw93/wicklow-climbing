export function topoArrowhead(points, unit) {
  if (points.length < 2) return [];
  const [x, y] = points.at(-1);
  const previous = points.findLast(([px, py]) => px !== x || py !== y);
  if (!previous) return [];

  const dx = x - previous[0];
  const dy = y - previous[1];
  const length = Math.hypot(dx, dy);
  const baseX = x - (dx / length) * 7 * unit;
  const baseY = y - (dy / length) * 7 * unit;
  const wingX = (dy / length) * 3.5 * unit;
  const wingY = (dx / length) * 3.5 * unit;

  return [[baseX + wingX, baseY - wingY], [x, y], [baseX - wingX, baseY + wingY]];
}

export function topoNumberPlacement([x, y], width, height, number) {
  const unit = width / 300;
  const fontSize = 11 * unit;
  const halfWidth = String(number).length * fontSize * 0.35;
  const margin = 2 * unit;
  const below = y + fontSize + margin;

  if (below <= height - margin) {
    return { x: Math.max(halfWidth + margin, Math.min(x, width - halfWidth - margin)), y: below, fontSize };
  }

  const offset = halfWidth + 4 * unit;
  const side = x + offset + halfWidth <= width - margin ? offset : -offset;
  return { x: x + side, y: Math.min(y + fontSize / 3, height - margin), fontSize };
}
