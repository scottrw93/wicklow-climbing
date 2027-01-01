import { topoCurve } from './topoCurve.js';
import { sharedLineGroups } from './sharedLines.js';

export const topoRed = '#d51e2e';
export const topoHighlight = '#87fa41';
export const mutedTopoOpacity = 0.65;

function topoSegments(points, width, height) {
  return topoCurve(
    points.map(([x, y]) => [x * width, y * height]),
    width,
  );
}

export function topoPath(points, width, height) {
  return topoSegments(points, width, height)
    .map((segment, i) => (i === 0 ? 'M' : segment.length === 2 ? 'L' : 'C') + segment.join(','))
    .join(' ');
}

export const finishColor = '#ffdf30';
export const finishOutline = '#382c15';

// Match in the same 95 × 122 mm frame as an A6 topo, regardless of screen or zoom.
export function topoPieces(lines, width, height, editing = false) {
  const scale = Math.min(95 / width, 122 / height);
  const w = width * scale,
    h = height * scale;
  // Prefer a long traverse. Break ties in route order so hovering won't
  // move the reference line when the selected route is painted last.
  const routes = lines
    .filter((line) => line.points.length >= 2)
    .map((line) => {
      const path = line.points.map(([x, y]) => [x * w, y * h]);
      let span = 0;
      for (let i = 1; i < path.length; i++) {
        const dx = Math.abs(path[i][0] - path[i - 1][0]);
        const dy = Math.abs(path[i][1] - path[i - 1][1]);
        if (dx > 3 * dy) span = Math.max(span, Math.floor(dx / 10));
      }
      return { line, path, span };
    })
    .sort((a, b) => b.span - a.span || a.line.routeNumber - b.line.routeNumber);
  const groups = sharedLineGroups(
    routes.map(({ path }) => path),
    { screen: true },
  );
  // Follow the same shared geometry when highlighting, but never snap
  // the editor's draft away from its draggable points.
  const result = [];
  groups.forEach(({ pieces, snapped }, i) => {
    const { line } = routes[i];
    if (line.selected) {
      result.unshift({
        line,
        finish: true,
        points: editing ? line.points : snapped.map(([x, y]) => [x / w, y / h]),
      });
    } else {
      for (const { points, arrow } of pieces)
        result.push({ line, finish: arrow, points: points.map(([x, y]) => [x / w, y / h]) });
    }
  });
  return result;
}

export function topoFinishes(lines, width, height) {
  const unit = width / 300;
  const radius = 3 * unit;
  const inset = radius + unit / 2;
  const finishes = [];
  // The selected route is painted last. Give it priority at shared finishes.
  for (const { points, muted } of [...lines].reverse()) {
    if (points.length < 2) continue;
    const [u, v] = points.at(-1);
    const x = Math.max(inset, Math.min(u * width, width - inset));
    const y = Math.max(inset, Math.min(v * height, height - inset));
    if (finishes.some((dot) => Math.hypot(dot.x - x, dot.y - y) < 2 * radius)) continue;
    finishes.push({ x, y, radius, muted });
  }
  return finishes;
}

// Draw the outline, base and dashes from outside in.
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
        shared.push({
          sectorId: sector.id,
          climbId: climb.id,
          name: climb.name,
          points: photo.topo.points,
          routeNumber: climb.topoNumber,
          muted: Boolean(selectedClimb),
        });
        lines.set(photo.src, shared);
      }
    }
  }
  return lines;
}

// Lay out shared starts as a row in route order, independent of selection.
export function topoLabels(lines, width, height, unit = width / 300) {
  const radius = 6.4 * unit;
  const margin = radius + 2.5 * unit;
  const spacing = 2 * margin;
  const groups = [];
  const labels = [];
  const numbered = lines.filter((line) => line.routeNumber != null && line.points.length);
  numbered.sort((a, b) =>
    String(a.routeNumber).localeCompare(String(b.routeNumber), 'en', { numeric: true }),
  );
  for (const line of numbered) {
    const [u, v] = line.points[0];
    const x = u * width,
      y = v * height;
    const group = groups.find((g) => Math.hypot(g.x - x, g.y - y) < spacing);
    if (group) group.lines.push(line);
    else groups.push({ x, y, lines: [line] });
  }
  for (const group of groups) {
    const span = (group.lines.length - 1) * spacing;
    const left = Math.max(margin, Math.min(group.x - span / 2, width - margin - span));
    const y = Math.min(group.y + margin, height - margin);
    group.lines.forEach((line, index) => {
      const { points, routeNumber, muted, selected } = line;
      const x = left + index * spacing;
      const fontSize = (String(routeNumber).length > 1 ? 7.7 : 9.2) * unit;
      labels.push({
        line,
        x,
        y,
        radius,
        fontSize,
        routeNumber,
        muted,
        selected,
        startX: points[0][0] * width,
        startY: points[0][1] * height,
      });
    });
  }
  return labels;
}

// Sample the same cubic curves used by the canvas, including at high zoom.
function hitSegments(points, width, height) {
  const vertices = [];
  for (const segment of topoSegments(points, width, height)) {
    if (segment.length === 2) {
      vertices.push(segment);
      continue;
    }
    const [ax, ay] = vertices.at(-1);
    const [cx, cy, dx, dy, bx, by] = segment;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12,
        u = 1 - t;
      const cubic = (a, c, d, b) => u ** 3 * a + 3 * u * u * t * c + 3 * u * t * t * d + t ** 3 * b;
      vertices.push([cubic(ax, cx, dx, bx), cubic(ay, cy, dy, by)]);
    }
  }
  return vertices;
}

export function topoHitTest(lines, width, height) {
  // Include the current route so shared start labels keep their drawn positions
  // and a tap on the highlighted line cannot accidentally open a nearby route.
  const routes = lines.filter((line) => line.climbId || line.selected);
  const labels = topoLabels(routes, width, height);
  const paths = topoPieces(routes, width, height).map(({ line, points }) => ({
    line,
    vertices: hitSegments(points, width, height),
  }));
  return (x, y, tolerance) => {
    let hit;
    let nearest = Infinity;
    // Numbered starts take priority where several climbs share the same line.
    for (const label of labels) {
      const distance = Math.hypot(x - label.x, y - label.y);
      if (distance < nearest && distance <= Math.max(label.radius * 1.25, tolerance)) {
        nearest = distance;
        hit = label.line;
      }
    }
    if (hit) return hit.climbId ? hit : undefined;
    nearest = Math.max(width / 85, tolerance);
    for (const { line, vertices } of paths) {
      for (let i = 1; i < vertices.length; i++) {
        const [ax, ay] = vertices[i - 1];
        const dx = vertices[i][0] - ax,
          dy = vertices[i][1] - ay;
        const lengthSquared = dx * dx + dy * dy;
        if (!lengthSquared) continue;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared));
        const distance = Math.hypot(x - ax - t * dx, y - ay - t * dy);
        if (distance < nearest) {
          nearest = distance;
          hit = line;
        }
      }
    }
    return hit?.climbId ? hit : undefined;
  };
}

export function isTopoPhoto(photo, relatedLines) {
  return Boolean(photo.isTopo || photo.topo?.points?.length || relatedLines?.length);
}

export function topoLines(relatedLines, points, routeNumber) {
  if (!points?.length) return relatedLines;
  return [...relatedLines, { points, routeNumber, selected: true }];
}

// Crags also show their sectors' gallery photos. Topos and edits stay local
// to the entry that owns the photo.
export function entryPhotos(entry, sharedLines) {
  const topos = [];
  const gallery = new Map();
  for (const photo of entry?.photos ?? []) {
    if (isTopoPhoto(photo, sharedLines.get(photo.src))) topos.push(photo);
    else gallery.set(photo.src, photo);
  }
  const editable = [...gallery.values()];
  for (const sector of entry?.sectors ?? []) {
    for (const photo of sector.photos ?? []) {
      if (!gallery.has(photo.src) && !isTopoPhoto(photo, sharedLines.get(photo.src)))
        gallery.set(photo.src, photo);
    }
  }
  return { topos, gallery: [...gallery.values()], editable };
}

export function faceLabel(photo, index, lines) {
  const numbers = (lines ?? [])
    .map((line) => line.routeNumber)
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
  const consecutive = numbers.length > 1 && numbers.at(-1) - numbers[0] === numbers.length - 1;
  const range = consecutive ? `${numbers[0]}–${numbers.at(-1)}` : numbers.join(', ');
  const label = photo.caption?.split(', ').at(-1) || photo.alt || `View ${index + 1}`;
  return { label: label[0].toUpperCase() + label.slice(1), range };
}
