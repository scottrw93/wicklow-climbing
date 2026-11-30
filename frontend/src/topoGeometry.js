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
