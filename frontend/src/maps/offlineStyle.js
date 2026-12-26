import data from './wicklow.geojson?url';

const kind = (value) => ['==', ['get', 'kind'], value];
const width = (near, far) => ['interpolate', ['linear'], ['zoom'], 11, near, 17, far];
function line(id, type, color, size, minzoom, dash) {
  return {
    id,
    source: 'wicklow',
    type: 'line',
    minzoom,
    filter: kind(type),
    paint: { 'line-color': color, 'line-width': size, ...(dash && { 'line-dasharray': dash }) },
    layout: { 'line-join': 'round' },
  };
}

function label(id, types, minzoom, color, size, placement = 'point') {
  return {
    id,
    source: 'wicklow',
    type: 'symbol',
    minzoom,
    filter: ['all', ['has', 'name'], ['in', ['get', 'kind'], ['literal', types]]],
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['sans-serif'],
      'text-size': size,
      'symbol-placement': placement,
      'text-padding': 4,
    },
    paint: { 'text-color': color, 'text-halo-color': '#fffef5', 'text-halo-width': 1.5 },
  };
}

// No sprite or glyph URLs. MapLibre renders labels using the device's fonts.
export const offlineStyle = {
  version: 8,
  sources: {
    wicklow: {
      type: 'geojson',
      data,
      maxzoom: 16,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · <a href="' +
        data +
        '">Local data</a> (ODbL)',
    },
  },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#f5f2e7' } },
    ...Object.entries({
      heath: '#e7e8ce',
      wood: '#c5ddbd',
      wetland: '#c0dcd2',
      rock: '#d8d5ca',
      water: '#a5d5eb',
      parking: '#d3d5d7',
    }).map(([id, color]) => ({
      id,
      source: 'wicklow',
      type: 'fill',
      filter: kind(id),
      paint: { 'fill-color': color },
    })),
    line('streams', 'stream', '#73b6dc', width(0.6, 2), 11),
    line('cliffs', 'cliff', '#82796f', width(1, 3), 13),
    line('paths', 'path', '#91613b', width(0.7, 2.1), 12, [3, 2]),
    line('road-edge', 'road', '#b6ad9e', width(1.3, 9), 12),
    line('roads', 'road', '#fff', width(0.6, 7), 12),
    line('main-edge', 'main', '#c49852', width(2.4, 11), 0),
    line('main-roads', 'main', '#ffdf9a', width(1.4, 9), 0),
    label('trail-names', ['path'], 15, '#744e32', 11, 'line'),
    label('road-names', ['road', 'main'], 13, '#504c44', 12, 'line'),
    label('parking-labels', ['parking'], 14, '#22578a', 14),
    label('peaks', ['peak'], 12, '#645844', 12),
    label('lakes', ['water'], 11, '#1d6e97', 13),
    label('places', ['place'], 10, '#343c38', 14),
  ],
};
