import type { Coordinates, Climb, Crag, Detail, Entry, Sector } from './types.ts';
export function hasCoordinates(item?: Partial<Coordinates> | null): item is Coordinates {
  return (
    typeof item?.longitude === 'number' &&
    Math.abs(item.longitude) <= 180 &&
    typeof item.latitude === 'number' &&
    Math.abs(item.latitude) <= 90
  );
}

export function coordinatesLink(entry?: Partial<Coordinates>) {
  if (!hasCoordinates(entry)) return null;
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent([entry.latitude, entry.longitude].join(','))
  );
}

export function guideNotes(entry?: Entry, crag?: Crag): Detail[] {
  const details = entry?.details ?? [];
  const parking = crag?.parking;
  if (!crag || !hasCoordinates(parking) || (entry !== crag && !crag.sectors.some((s) => s === entry)))
    return details;
  const link = {
    label: 'Parking',
    url: coordinatesLink(parking) ?? undefined,
    linkText: 'Open parking in Google Maps ↗',
  };
  return entry === crag ? [{ ...link, text: parking.note }, ...details] : [...details, link];
}

export const climbNumber = (climb: Climb, sector: Sector) =>
  climb.topoNumber ?? sector.climbs.findIndex((item) => item.id === climb.id) + 1;
