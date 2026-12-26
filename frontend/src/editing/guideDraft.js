import { validMinutes, validPath } from '../guide/approach.js';
import { gradeSystems, validGrade } from '../guide/grades.js';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const draftKey = 'wicklow.draft.v1';

function link(value) {
  const path = (value ?? '').trim();
  if (!path || /^\/(?![/\\])/.test(path)) return path;
  if (/^https?:\/\//i.test(path) && URL.canParse(path)) return path;
  throw new Error('Use an HTTP(S) URL or a path starting with /.');
}

export function editDetails(entry, changes) {
  const next = { ...entry };
  for (const [field, value] of Object.entries(changes)) {
    if (value === null) delete next[field];
    else next[field] = typeof value === 'string' ? value.trim() : value;
  }
  if ('type' in changes || 'grade' in changes || 'gradeSystem' in changes) {
    if (!validGrade(next.type, next.grade)) throw new Error('Choose a grade for this climb type.');
    next.gradeSystem = gradeSystems[next.type];
    if (next.type !== 'Boulder') delete next.rockId;
  }
  if ('name' in changes && !next.name) throw new Error('Enter a name.');
  if (next.approachMinutes != null && !validMinutes(next.approachMinutes))
    throw new Error('Enter a walking time of 1 to 1440 whole minutes.');
  if (next.approachPath && !validPath(next.approachPath))
    throw new Error('Draw a path with 2 to 512 points.');
  if (next.lengthMetres != null && !(next.lengthMetres > 0)) throw new Error('Length must be positive.');
  if (next.topoNumber != null && (!Number.isInteger(next.topoNumber) || next.topoNumber < 1))
    throw new Error('Use a positive whole number for the topo.');
  if (changes.details)
    next.details = changes.details.map((row) => {
      const label = row.label.trim(),
        text = (row.text ?? '').trim(),
        url = link(row.url);
      if (!label || !(text || url)) throw new Error('Each detail needs a label and text or a link.');
      return url ? { label, text, url } : { label, text };
    });
  const seen = new Set();
  if (changes.photos)
    next.photos = changes.photos.map((row) => {
      const src = link(row.src),
        alt = row.alt.trim();
      if (!src || !alt || seen.has(src)) throw new Error('Each photo needs a unique path and alt text.');
      seen.add(src);
      const photo = { ...entry.photos?.find((item) => item.src === src), src, alt };
      if (row.caption.trim()) photo.caption = row.caption.trim();
      else delete photo.caption;
      if (row.isTopo) photo.isTopo = true;
      else delete photo.isTopo;
      return photo;
    });
  return next;
}

export function editOutline(points) {
  if (points.length < 3 || points.length > 512 || new Set(points.map(String)).size !== points.length)
    throw new Error('Draw between 3 and 512 distinct corners.');
  const ring = [...points, points[0]];
  const [x0, y0] = points[0];
  const area = points.reduce(
    (sum, [x, y], i) => sum + (x - x0) * (ring[i + 1][1] - y0) - (y - y0) * (ring[i + 1][0] - x0),
    0,
  );
  if (!Number.isFinite(area) || Math.abs(area) < 1e-14) throw new Error('The outline must enclose an area.');
  return { type: 'Polygon', coordinates: [area < 0 ? ring.reverse() : ring] };
}

// Walk by stable IDs so a reordered catalogue cannot apply an edit to another climb.
// Treat photo lists, details and polygons as whole fields when checking conflicts.
export function reviewDraft({ base, guide }, latest = base) {
  const merged = structuredClone(latest);
  const changes = [],
    conflicts = [];
  function visit(before, after, target, path) {
    if (equal(before, after)) return;
    if (!target) {
      conflicts.push(path);
      return;
    }
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (equal(before[key], after[key])) continue;
      if (['crags', 'sectors', 'climbs', 'rocks'].includes(key)) {
        const previous = before[key] ?? [];
        const proposed = after[key] ?? [];
        for (const removed of previous.filter((item) => !proposed.some((child) => child.id === item.id))) {
          const index = target[key]?.findIndex((item) => item.id === removed.id) ?? -1;
          if (index < 0) continue;
          const label = 'Remove ' + [path, removed.name].filter(Boolean).join(' / ');
          if (!equal(target[key][index], removed)) conflicts.push(label);
          else {
            target[key].splice(index, 1);
            changes.push(label);
          }
        }
        for (const child of proposed) {
          const old = before[key]?.find((item) => item.id === child.id);
          const current = target[key]?.find((item) => item.id === child.id);
          const label = [path, child.name].filter(Boolean).join(' / ');
          if (old) visit(old, child, current, label);
          else if (!current) {
            (target[key] ??= []).push(structuredClone(child));
            changes.push('Add ' + label);
          } else if (!equal(current, child)) conflicts.push(label);
        }
        const ids = (list) => list.map((item) => item.id);
        const wanted = ids(proposed);
        const original = ids(previous).filter((id) => wanted.includes(id));
        const appended = [...original, ...wanted.filter((id) => !original.includes(id))];
        const current = ids(target[key] ?? []);
        if (!equal(wanted, appended) && !equal(current, wanted)) {
          const label = [path, key + ' order'].filter(Boolean).join(' · ');
          if (!equal(current, appended)) conflicts.push(label);
          else {
            target[key].sort((a, b) => wanted.indexOf(a.id) - wanted.indexOf(b.id));
            changes.push(label);
          }
        }
      } else if (!equal(target[key], after[key])) {
        const label = (path || 'Region') + ' · ' + key;
        if (!equal(target[key], before[key])) conflicts.push(label);
        else {
          changes.push(label);
          if (key in after) target[key] = after[key];
          else delete target[key];
        }
      }
    }
  }
  visit(base, guide, merged, '');
  for (const crag of merged.crags) {
    for (const sector of crag.sectors ?? []) {
      for (const climb of sector.climbs ?? []) {
        if (climb.rockId && !sector.rocks?.some((item) => item.id === climb.rockId))
          conflicts.push(sector.name + ' / ' + climb.name + ' · missing boulder');
      }
    }
  }
  return { merged, changes, conflicts };
}

export function newEntry(kind, fields, siblings) {
  const name = fields.name.trim();
  if (!name) throw new Error('Enter a name.');
  if (siblings.some((item) => item.name.toLowerCase() === name.toLowerCase()))
    throw new Error('That name is already in this list.');
  const slug =
    name
      .normalize('NFKD')
      .replace(/\p{Mark}/gu, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || kind;
  let id = slug;
  for (let n = 2; siblings.some((item) => item.id === id); n++) id = slug + '-' + n;
  const entry = { id, name };
  if (kind === 'crag') entry.sectors = [];
  if (kind === 'sector') entry.climbs = [];
  if (kind === 'climb') {
    const { type, grade, start, topoNumber, lengthMetres } = fields;
    const gradeSystem = gradeSystems[type];
    if (!validGrade(type, grade) || !start.trim()) throw new Error('Enter the grade, type and start.');
    Object.assign(entry, { type, grade: grade.trim(), gradeSystem, start: start.trim() });
    if (type === 'Boulder' && fields.rockId) entry.rockId = fields.rockId;
    if (topoNumber) entry.topoNumber = Number(topoNumber);
    if (lengthMetres) entry.lengthMetres = Number(lengthMetres);
    if (fields.photo) {
      const { src, alt, caption } = fields.photo;
      entry.photos = [{ src, alt, ...(caption ? { caption } : {}) }];
    }
  }
  if (fields.description?.trim()) entry.description = fields.description.trim();
  return entry;
}

// A shared face has one photo per entry. Only the selected route owns its line.
export function attachTopo(entry, photo, points) {
  const photos = entry.photos ?? [];
  const existing = photos.find((item) => item.src === photo.src);
  if (!points && !existing) return entry;
  if (points && (points.length < 2 || points.length > 512)) throw new Error('Use 2 to 512 points.');
  const { src, alt, isTopo } = photo;
  const item = existing ? { ...existing } : { src, alt, ...(isTopo ? { isTopo } : {}) };
  if (points) item.topo = { draft: true, points };
  else delete item.topo;
  return { ...entry, photos: existing ? photos.map((p) => (p === existing ? item : p)) : [...photos, item] };
}

export function attachRouteTopo(sector, climbId, photo, points) {
  const route = sector.climbs.find((item) => item.id === climbId);
  if (!route) throw new Error('Choose a climb in this sector.');
  const updated = attachTopo(route, photo, points);
  const next = { ...sector, climbs: sector.climbs.map((item) => (item === route ? updated : item)) };
  if (points && !sector.photos?.some((item) => item.src === photo.src)) {
    next.photos = [...(sector.photos ?? []), { src: photo.src, alt: photo.alt }];
  }
  return next;
}

export function moveItem(items, from, to) {
  const ordered = [...items];
  const [item] = ordered.splice(from, 1);
  ordered.splice(to, 0, item);
  return ordered;
}

// A topo number is the climb's position in the full sector, across all views.
export function numberClimbs(climbs) {
  return climbs.map((item, index) =>
    item.topoNumber === index + 1 ? item : { ...item, topoNumber: index + 1 },
  );
}

export function positionClimb(climbs, climb, number) {
  const others = climbs.filter((item) => item.id !== climb.id);
  if (!Number.isInteger(number) || number < 1 || number > others.length + 1)
    throw new Error('Choose a topo number between 1 and ' + (others.length + 1) + '.');
  others.splice(number - 1, 0, climb);
  return numberClimbs(others);
}
