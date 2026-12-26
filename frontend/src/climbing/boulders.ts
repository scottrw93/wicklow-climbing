import type { Boulder, Climb, Crag, Photo, Sector } from '../guide/types.ts';
import { newEntry, numberClimbs } from '../editing/guideDraft.js';
import { hasCoordinates } from '../guide/climbMarkers.ts';

export function boulderFor(sector?: Sector, climb?: Climb) {
  return sector?.rocks?.find((rock) => rock.id === climb?.rockId);
}

export function boulderPhotos(sector: Sector, rock: Boulder) {
  const sources = new Set(
    sector.climbs
      .filter((item) => item.rockId === rock.id)
      .flatMap((item) => (item.photos ?? []).map((photo) => photo.src)),
  );
  return (sector.photos ?? []).filter((photo) => sources.has(photo.src));
}

// Use the full sector order so filtered pickers keep the same view numbers.
export function boulderLabels(sector?: Sector) {
  const labels = new Map<string, string>();
  if (!sector) return labels;
  for (const rock of sector?.rocks ?? []) {
    const photos = boulderPhotos(sector, rock);
    photos.forEach(({ src }, i) => {
      const label = photos.length > 1 ? rock.name + ' · View ' + (i + 1) : rock.name;
      labels.set(src, labels.has(src) ? labels.get(src) + ' / ' + label : label);
    });
  }
  return labels;
}

// Labels follow boulder order, then photo order within each boulder.
export function orderedTopoPhotos(photos: Photo[], labels: Map<string, string>) {
  if (!labels.size) return photos;
  const bySource = new Map(photos.map((photo) => [photo.src, photo]));
  const ordered = [];
  for (const src of labels.keys()) {
    const photo = bySource.get(src);
    if (photo) ordered.push(photo);
  }
  return ordered.concat(photos.filter((photo) => !labels.has(photo.src)));
}

export function editBoulder(
  sector: Sector,
  rock: Boulder | null | undefined,
  fields: { name: string; coordinates: string; ids: string[] } | null,
) {
  const rocks = sector.rocks ?? [];
  const name = fields?.name.trim();
  let next: Boulder | undefined;
  if (fields) {
    if (!name || rocks.some((other) => other !== rock && other.name.toLowerCase() === name.toLowerCase()))
      throw new Error('Choose a unique boulder name.');
    next = rock ? { ...rock, name } : newEntry('boulder', { name }, rocks);
    if (fields.coordinates.trim()) {
      const pair = fields.coordinates
        .trim()
        .split(/[,\s]+/)
        .map(Number);
      [next.latitude, next.longitude] = pair;
      if (pair.length !== 2 || !hasCoordinates(next)) throw new Error('Enter latitude, longitude.');
    } else {
      delete next.latitude;
      delete next.longitude;
      delete next.locationPrecision;
    }
  }
  const updated = next
    ? rock
      ? rocks.map((r) => (r === rock ? next : r))
      : [...rocks, next]
    : rocks.filter((r) => r !== rock);
  const climbs = sector.climbs.map((item) => {
    if (next && item.type === 'Boulder' && fields?.ids.includes(item.id)) return { ...item, rockId: next.id };
    if (!rock || item.rockId !== rock.id) return item;
    const { rockId, ...rest } = item;
    return rest;
  });
  return { rocks: updated.length ? updated : null, climbs };
}

export function canGroup(source: Sector, target: Sector) {
  return (
    source !== target &&
    !source.rocks?.length &&
    source.climbs.length > 0 &&
    source.climbs.every((item) => item.type === 'Boulder') &&
    !source.approachPath &&
    !source.approachMinutes
  );
}

export function groupSector(crag: Crag, target: Sector, source: Sector, name: string) {
  if (!canGroup(source, target)) throw new Error('Choose a single boulder sector.');
  const rocks = target.rocks ?? [];
  if (
    !name.trim() ||
    rocks.some((rock) => rock.id === source.id || rock.name.toLowerCase() === name.trim().toLowerCase())
  )
    throw new Error('Choose a unique boulder name.');
  if (source.climbs.some((route) => target.climbs.some((other) => other.id === route.id)))
    throw new Error('Two climbs would share a link. Move them separately first.');
  const { climbs, photos, rocks: unused, ...rock } = source;
  const combined = [...(target.photos ?? [])];
  for (const photo of photos ?? []) {
    if (!combined.some((item) => item.src === photo.src)) combined.push(photo);
  }
  const merged = {
    ...target,
    rocks: [...rocks, { ...rock, name: name.trim() }],
    photos: combined,
    climbs: numberClimbs([...target.climbs, ...climbs.map((item) => ({ ...item, rockId: rock.id }))]),
  };
  return crag.sectors.filter((item) => item !== source).map((item) => (item === target ? merged : item));
}

// Append to the destination's problems without changing the route's topo geometry.
export function moveToBoulder(sector: Sector, item: Climb, rockId: string) {
  const { climbs, rocks } = sector;
  if (item.type !== 'Boulder' || item.rockId === rockId || !rocks?.some((r) => r.id === rockId))
    return climbs;
  const from = climbs.findIndex((route) => route.id === item.id);
  if (from < 0) return climbs;
  const next = climbs.slice();
  const [route] = next.splice(from, 1);
  const last = next.findLastIndex((other) => other.rockId === rockId);
  next.splice(last < 0 ? next.length : last + 1, 0, { ...route, rockId });
  return next;
}
