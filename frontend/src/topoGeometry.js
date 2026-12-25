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

function topoNumberPlacement([x, y], width, height, number) {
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

// Keep labels stable when the selected route is drawn last. Shared starts
// need room for several numbers, without moving the underlying linework.
export function topoLabels(lines, width, height) {
  const labels = [];
  const numbered = lines.filter(line => line.routeNumber != null && line.points.length);
  numbered.sort((a, b) => String(a.routeNumber).localeCompare(String(b.routeNumber), 'en', { numeric: true }));
  for (const { points, routeNumber, muted } of numbered) {
    const [x, y] = points[0];
    const label = topoNumberPlacement([x * width, y * height], width, height, routeNumber);
    const radius = label.fontSize * (0.36 * String(routeNumber).length + 0.18);
    const neighbors = labels.filter(other => Math.abs(other.y - label.y) < label.fontSize);
    const candidates = [label.x];
    for (const other of neighbors) {
      const gap = radius + other.radius;
      candidates.push(other.x + gap, other.x - gap);
    }
    // Keep numbers at a shared start in reading order when space permits.
    const shared = neighbors.filter(other => Math.abs(other.start - label.x) < radius);
    if (shared.length) {
      label.y = shared[0].y;
      candidates.unshift(Math.max(...shared.map(other => other.x + other.radius + radius)));
    }
    const start = label.x;
    label.x = candidates.find(cx => cx >= radius && cx <= width - radius &&
      neighbors.every(other => Math.abs(cx - other.x) + 0.01 >= radius + other.radius)) ?? label.x;
    labels.push({ ...label, start, radius, routeNumber, muted });
  }
  return labels;
}

// A crag can preview its sectors' photos without duplicating them in the catalogue.
export function galleryPhotos(entry, lines) {
  const sectorPhotos = (entry?.sectors ?? []).flatMap(sector => sector.photos ?? []);
  const photos = new Map();
  for (const photo of [...(entry?.photos ?? []), ...sectorPhotos]) {
    if (!photo.isTopo && !photo.topo?.points?.length && !lines.has(photo.src)) photos.set(photo.src, photo);
  }
  return [...photos.values()];
}
