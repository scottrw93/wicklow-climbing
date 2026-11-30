import bundledGuide from '../generated/guide.json';
import bundledPhotos from '../generated/photos.js';
import { hasCoordinates } from '../generated/climbMarkers.js';

export { bundledGuide, bundledPhotos };

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

const configuredGuide = httpsUrl(process.env.EXPO_PUBLIC_GUIDE_URL);
export const guideOrigin = configuredGuide?.origin;

export function guideLink(value) {
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//') && guideOrigin) return new URL(value, guideOrigin).href;
  return httpsUrl(value)?.href ?? null;
}

export async function downloadGuide(signal) {
  if (!guideOrigin) return null;
  const response = await fetch(new URL('/api/guide', guideOrigin).href, { signal });
  if (!response.ok) throw new Error('Guide unavailable');
  const guide = await response.json();
  if (!Array.isArray(guide?.crags) || !guide.crags.every(crag => typeof crag.id === 'string'
    && typeof crag.name === 'string' && Array.isArray(crag.sectors) && crag.sectors.every(sector => typeof sector.id === 'string'
      && typeof sector.name === 'string' && Array.isArray(sector.climbs)))) {
    throw new Error('Guide unavailable');
  }
  return guide;
}

export function coordinatesLink(entry) {
  if (!hasCoordinates(entry)) return null;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([entry.latitude, entry.longitude].join(','));
}

export function findEntry(guide, { cragId, sectorId, rockId, climbId }) {
  const crag = guide.crags.find(item => item.id === cragId);
  const sector = crag?.sectors.find(item => item.id === sectorId);
  const rock = sector?.rocks?.find(item => item.id === rockId);
  const climb = sector?.climbs.find(item => item.id === climbId);
  return { crag, sector, rock, climb };
}

export function entryScreen(ids) {
  if (ids.climbId) return 'Climb';
  if (ids.rockId) return 'Boulder';
  return ids.sectorId ? 'Sector' : 'Crag';
}
