export const topoRed = '#d51e2e';
export const topoHighlight = '#87fa41';
export const mutedTopoOpacity = 0.65;

// Canvas and native SVG draw the same three strokes, from outside in.
export function topoStrokes(unit, selected) {
  return [
    { color: selected ? topoHighlight : '#34171899', width: (selected ? 4.5 : 2.6) * unit },
    { color: '#ffffff', width: 1.85 * unit },
    { color: topoRed, width: 1.85 * unit, dash: [3.7 * unit, 2.5 * unit] },
  ];
}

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

// Lay out shared starts as a row in route order, independent of selection.
export function topoLabels(lines, width, height) {
  const unit = width / 300;
  const radius = 6.4 * unit;
  const margin = radius + 2.5 * unit;
  const spacing = 2 * margin;
  const groups = [];
  const labels = [];
  const numbered = lines.filter(line => line.routeNumber != null && line.points.length);
  numbered.sort((a, b) => String(a.routeNumber).localeCompare(String(b.routeNumber), 'en', { numeric: true }));
  for (const line of numbered) {
    const [u, v] = line.points[0];
    const x = u * width, y = v * height;
    const group = groups.find(g => Math.hypot(g.x - x, g.y - y) < spacing);
    if (group) group.lines.push(line);
    else groups.push({ x, y, lines: [line] });
  }
  for (const group of groups) {
    const span = (group.lines.length - 1) * spacing;
    const left = Math.max(margin, Math.min(group.x - span / 2, width - margin - span));
    const y = Math.min(group.y + margin, height - margin);
    group.lines.forEach(({ points, routeNumber, muted, selected }, index) => {
      const x = left + index * spacing;
      const fontSize = (String(routeNumber).length > 1 ? 7.7 : 9.2) * unit;
      labels.push({ x, y, radius, fontSize, routeNumber, muted, selected,
        startX: points[0][0] * width, startY: points[0][1] * height });
    });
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
