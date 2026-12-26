// Refresh manually, never as part of a deployment. See README for the optional tools.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';

const require = createRequire(new URL('../../build/osm/package.json', import.meta.url));
const convert = require('osmtogeojson'),
  { simplify } = require('@turf/simplify'),
  { bboxClip } = require('@turf/bbox-clip');

const query = `[out:json][timeout:60][bbox:53.047,-6.36,53.242,-6.14];
(
way[highway][highway!~"^(driveway|construction|proposed|platform)$"];
way[waterway~"^(stream|river|canal)$"];
nwr[natural~"^(wood|water|cliff|peak|bare_rock|scree|heath|wetland)$"];
wr[landuse~"^(forest|reservoir)$"];
nwr[amenity=parking];
node[place~"^(village|town|hamlet)$"];
);
out geom;
`;
const url = new URL('https://overpass-api.de/api/interpreter');
url.searchParams.set('data', query);
const response = await fetch(url, {
  headers: { 'User-Agent': 'Wicklow-Climbing/1.0 (https://github.com/scottrw93/wicklow-climbing)' },
});
if (!response.ok) throw new Error('Overpass HTTP ' + response.status);
const data = await response.json();
if (data.remark || !data.elements?.length) throw new Error(data.remark || 'Empty OSM extract');
const features = [];
for (let feature of convert(data).features) {
  const p = feature.properties,
    point = feature.geometry.type === 'Point';
  let kind;
  if (point) {
    if (p.place) kind = 'place';
    else if (p.natural === 'peak') kind = 'peak';
    else if (p.amenity === 'parking' && !['private', 'no'].includes(p.access)) kind = 'parking';
  } else if (p.highway && !['construction', 'proposed', 'platform'].includes(p.highway)) {
    kind = /^(footway|path|steps|cycleway|bridleway|track|pedestrian)$/.test(p.highway)
      ? 'path'
      : /^(trunk|primary|secondary|tertiary)/.test(p.highway)
        ? 'main'
        : 'road';
    if ((kind === 'path' || p.highway === 'service') && ['private', 'no'].includes(p.access)) continue;
  } else if (p.waterway) kind = 'stream';
  else if (p.amenity === 'parking' && !['private', 'no'].includes(p.access)) kind = 'parking';
  else if (p.natural === 'cliff') kind = 'cliff';
  else if (feature.geometry.type.endsWith('Polygon'))
    kind = {
      wood: 'wood',
      forest: 'wood',
      water: 'water',
      reservoir: 'water',
      heath: 'heath',
      wetland: 'wetland',
      bare_rock: 'rock',
      scree: 'rock',
    }[p.natural || p.landuse];
  if (!kind) continue;
  if (!point) {
    feature = bboxClip(feature, [-6.36, 53.047, -6.14, 53.242]);
    if (!feature.geometry.coordinates.length) continue;
    simplify(feature, { tolerance: 0.000009, mutate: true });
  }
  const name = kind === 'parking' ? 'P' : p.name || p.ref;
  features.push({
    type: 'Feature',
    properties: { kind, ...(name ? { name } : {}) },
    geometry: feature.geometry,
  });
}
console.log('Map features:', features.length);
await writeFile(
  new URL('../src/maps/wicklow.geojson', import.meta.url),
  JSON.stringify(
    {
      type: 'FeatureCollection',
      copyright: '© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright',
      timestamp: data.osm3s.timestamp_osm_base,
      features,
    },
    (_, v) => (typeof v === 'number' ? +v.toFixed(6) : v),
  ) + '\n',
);
