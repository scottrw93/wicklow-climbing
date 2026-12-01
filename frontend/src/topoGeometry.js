export const mutedTopoOpacity = 0.48;

export function sharedTopoLines(crag, selectedClimb) {
  const lines = new Map();
  for (const sector of crag?.sectors ?? []) {
    for (const climb of sector.climbs) {
      if (climb === selectedClimb) continue;
      for (const photo of climb.photos ?? []) {
        if (!photo.topo?.points?.length || photo.topo.hiddenByDefault) continue;
        const shared = lines.get(photo.src) ?? [];
        shared.push({ points: photo.topo.points, routeNumber: climb.topoNumber, muted: Boolean(selectedClimb) });
        lines.set(photo.src, shared);
      }
    }
  }
  return lines;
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
