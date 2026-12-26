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
