import { climbMapPosition, climbNumber, hasCoordinates, rockMapPosition } from '../generated/climbMarkers.js';
import { rockZoom, sectorZoom } from '../generated/mapZoom.js';

import { css, script } from '../generated/leaflet.js';

// Leaflet's world is 256 px at zoom 0, half the size of the web guide's.
const sectorLevel = sectorZoom + 1;
const rockLevel = rockZoom + 1;
const safeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const coordinates = entry => [entry.longitude, entry.latitude];

export function mapDocument(guide, focus) {
  const pins = { crag: [], sector: [], rock: [] };
  const outlines = [];
  function addPin(level, label, position, ids, number) {
    pins[level].push({ label, position, ids, number });
  }

  for (const crag of guide.crags) {
    const cragId = crag.id;
    if (focus?.cragId === cragId && hasCoordinates(crag.parking)) {
      for (const level of Object.keys(pins)) addPin(level, 'P', coordinates(crag.parking), { cragId, parking: true });
    }
    if (hasCoordinates(crag)) addPin('crag', crag.name, coordinates(crag), { cragId });
    if (crag.outline) outlines.push({ type: 'Feature', geometry: crag.outline, properties: { level: 'crag' } });
    for (const sector of crag.sectors) {
      const ids = { cragId, sectorId: sector.id };
      if (hasCoordinates(sector)) {
        addPin('sector', sector.name, coordinates(sector), ids);
        if (!sector.climbs.some(hasCoordinates)) addPin('rock', sector.name, coordinates(sector), ids);
      }
      if (sector.outline) outlines.push({ type: 'Feature', geometry: sector.outline, properties: { level: 'sector' } });
      for (const rock of sector.rocks ?? []) {
        const position = rockMapPosition(rock);
        if (position) addPin('rock', rock.name, position, { ...ids, rockId: rock.id });
        if (rock.outline) outlines.push({ type: 'Feature', geometry: rock.outline, properties: { level: 'rock' } });
      }
      for (const climb of sector.climbs) {
        const placement = climbMapPosition(climb, sector);
        if (placement) addPin('rock', climb.name, placement.position, { ...ids, climbId: climb.id }, climbNumber(climb, sector));
      }
    }
  }

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://tile.openstreetmap.org data:;">
<style>${css}</style>
<style>
  body, #map { position:absolute; inset:0; margin:0; background:#e7eddf; }
  button.pin { position:absolute; transform:translate(-50%,-50%); border:1px solid #fffdf5; border-radius:12px; font:700 13px system-ui; padding:6px 9px; color:white; background:#234839; white-space:nowrap; box-shadow:0 1px 5px #1c322940; }
  button.parking { background:#185ba4; border-radius:7px; font-size:17px; }
  button.numbered { min-width:29px; height:29px; border-radius:50%; padding:4px; background:#82472f; }
  button.rock { transform:translate(-50%,-100%); background:#fffdf5; border-color:#82472f; color:#1c3229; }
  #status { position:absolute; pointer-events:none; z-index:1000; top:12px; left:12px; max-width:calc(100% - 85px); margin:0; border-radius:9px; padding:8px 10px; background:#fffdf5; color:#1c3229; font:600 13px system-ui; }
</style></head><body>
<div id="map" aria-label="Wicklow climbing map"></div><p id="status" role="status">Loading map…</p>
<script>${script}</script>
<script>
const pins = ${safeJson(pins)};
const outlines = ${safeJson(outlines)};
const focus = ${safeJson(focus ?? null)};
const status = document.getElementById('status');
const latLng = ([longitude, latitude]) => [latitude, longitude];
try {
  const map = L.map('map', { maxZoom: 21, zoomControl: false });
  if (focus?.bounds) {
    map.fitBounds(focus.bounds.map(latLng), { padding: [64, 86], maxZoom: 16 });
  } else if (!focus && pins.crag.length > 1) {
    map.fitBounds(pins.crag.map(pin => latLng(pin.position)), { padding: [34, 52], maxZoom: ${sectorLevel - 1} });
  } else {
    map.setView(latLng(focus?.position ?? pins.crag[0]?.position ?? [-6.37, 53.045]), focus ? focus.zoom + 1 : 11);
  }

  L.control.zoom({ position: 'topright' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  map.attributionControl.setPrefix(false);

  let detail;
  let detailLayer;
  let tileUnavailable = false;
  const labels = { crag: 'Crags', sector: 'Sectors', rock: 'Boulders & climbs' };
  const colors = { crag: '#234839', sector: '#467a46', rock: '#a86a37' };
  function updateStatus() {
    status.textContent = labels[detail] + (tileUnavailable ? ' · Basemap unavailable' : '');
  }
  function renderPins() {
    const zoom = map.getZoom();
    const level = zoom < ${sectorLevel} ? 'crag' : zoom < ${rockLevel} ? 'sector' : 'rock';
    if (level === detail) return;
    detail = level;
    updateStatus();
    detailLayer?.remove();
    detailLayer = L.layerGroup().addTo(map);

    const area = outlines.filter(feature => feature.properties.level === level);
    L.geoJSON(area, { interactive: false, style: { color: colors[level], weight: 2, fillOpacity: 0.24 } }).addTo(detailLayer);

    const groups = new Map();
    const key = item => item.position.map(value => value.toFixed(6)).join(',');
    for (const item of pins[level]) {
      if (item.number == null) continue;
      const stack = groups.get(key(item)) ?? [];
      stack.push(item);
      groups.set(key(item), stack);
    }
    for (const item of pins[level]) {
      const button = document.createElement('button');
      const numbered = item.number != null;
      button.type = 'button';
      button.className = 'pin' + (item.ids.parking ? ' parking' : numbered ? ' numbered' : item.ids.rockId ? ' rock' : '');
      button.textContent = numbered ? item.number : item.label;
      button.setAttribute('aria-label', item.ids.parking ? 'Open parking in Google Maps' : numbered ? item.number + '. ' + item.label : item.label);
      button.addEventListener('click', event => {
        event.stopPropagation();
        window.ReactNativeWebView?.postMessage(JSON.stringify({ type: item.ids.parking ? 'parking' : 'entry', ids: item.ids }));
      });
      const stack = numbered ? groups.get(key(item)) : null;
      const horizontal = stack ? (stack.indexOf(item) - (stack.length - 1) / 2) * 30 : 0;
      const icon = L.divIcon({ html: button, className: '', iconSize: [0, 0], iconAnchor: [-horizontal, item.ids.rockId ? 16 : 0] });
      L.marker(latLng(item.position), { icon, keyboard: false, zIndexOffset: numbered ? 10 : 0 }).addTo(detailLayer);
    }
  }
  map.on('zoomend', renderPins);
  renderPins();

  let tilesLoaded = false;
  let timer;
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 19,
    maxZoom: 21,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  tiles.on('loading', () => {
    tilesLoaded = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!tilesLoaded) {
        tileUnavailable = true;
        updateStatus();
      }
    }, 8000);
  });
  tiles.on('tileload', () => {
    tilesLoaded = true;
    tileUnavailable = false;
    updateStatus();
  });
  tiles.on('load', () => {
    clearTimeout(timer);
    tileUnavailable = !tilesLoaded;
    updateStatus();
  });
  tiles.addTo(map);
} catch {
  status.textContent = 'Map unavailable. Browse locations in the guide.';
}
</script></body></html>`;
}
