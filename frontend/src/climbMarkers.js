const metresPerDegree = 111_320;
const rockMatchDistance = 12;

export function hasCoordinates(item) {
  return Number.isFinite(item?.longitude) && Math.abs(item.longitude) <= 180
    && Number.isFinite(item?.latitude) && Math.abs(item.latitude) <= 90;
}

export function coordinatesLink(entry) {
  if (!hasCoordinates(entry)) return null;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([entry.latitude, entry.longitude].join(','));
}

export function guideNotes(entry, crag) {
  const details = entry?.details ?? [];
  const parking = crag?.parking;
  if (!hasCoordinates(parking) || (entry !== crag && !crag.sectors.includes(entry))) return details;
  const link = { label: 'Parking', url: coordinatesLink(parking), linkText: 'Open parking in Google Maps ↗' };
  return entry === crag ? [{ ...link, text: parking.note }, ...details] : [...details, link];
}

export const climbNumber = (climb, sector) => climb.topoNumber ?? (sector.climbs.findIndex(item => item.id === climb.id) + 1);

export function rockMapPosition(rock) {
  if (hasCoordinates(rock)) return [rock.longitude, rock.latitude];
  const corners = rock?.outline?.coordinates?.[0]?.slice(0, -1);
  if (!corners?.length) return null;
  return corners.reduce(([x, y], [longitude, latitude]) => [x + longitude / corners.length, y + latitude / corners.length], [0, 0]);
}

export function rockForClimb(climb, sector) {
  return sector.rocks?.find(rock => rock.id === climb.rockId) ?? climbMapPosition(climb, sector)?.rock;
}

function nearestEdge(ring, longitude, latitude) {
  const longitudeScale = metresPerDegree * Math.cos(latitude * Math.PI / 180);
  let inside = false;
  let distance = Infinity;
  let position;

  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1];
    const [endX, endY] = ring[i];
    const dx = endX - x;
    const dy = endY - y;
    if ((y > latitude) !== (endY > latitude)
        && longitude < x + dx * (latitude - y) / dy) inside = !inside;

    const edgeX = dx * longitudeScale;
    const edgeY = dy * metresPerDegree;
    const lengthSquared = edgeX ** 2 + edgeY ** 2;
    if (!lengthSquared) continue;

    const projection = ((longitude - x) * longitudeScale * edgeX + (latitude - y) * metresPerDegree * edgeY) / lengthSquared;
    const fraction = Math.min(1, Math.max(0, projection));
    const point = [x + fraction * dx, y + fraction * dy];
    const metres = Math.hypot((point[0] - longitude) * longitudeScale, (point[1] - latitude) * metresPerDegree);
    if (metres < distance) {
      distance = metres;
      position = point;
    }
  }
  return { inside, distance, position };
}

export function climbMapPosition(climb, sector) {
  if (!hasCoordinates(climb)) return null;
  const { longitude, latitude } = climb;
  if (climb.locationPrecision === 'sector') return { position: [longitude, latitude] };
  let match;

  for (const rock of sector.rocks ?? []) {
    if (climb.rockId && rock.id !== climb.rockId) continue;
    const ring = rock.outline?.coordinates?.[0];
    if (rock.outline?.type !== 'Polygon' || !ring || ring.length < 4) continue;
    const candidate = nearestEdge(ring, longitude, latitude);
    if (candidate.distance > rockMatchDistance && !candidate.inside) continue;
    if (!match || (candidate.inside && !match.inside)
        || (candidate.inside === match.inside && candidate.distance < match.distance)) {
      match = { ...candidate, rock };
    }
  }

  return { position: match?.position ?? [longitude, latitude], rock: match?.rock };
}
