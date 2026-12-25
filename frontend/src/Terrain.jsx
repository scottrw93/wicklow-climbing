import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AttributionControl, GeolocateControl, Map as MapLibreMap, Marker, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import MapOutlineEditor, { outlineFeatures, outlineLayers, useOutlineLayers } from './MapOutlines.jsx';
import MapLocationEditor from './MapLocationEditor.jsx';
import { climbMapPosition, climbNumber, coordinatesLink, hasCoordinates, rockMapPosition } from './climbMarkers.js';
import { rockZoom, sectorZoom } from './mapZoom.js';

setWorkerUrl(workerUrl);

const wicklowCenter = [-6.37, 53.02];
const streetStyle = import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';
const topoStyle = {
  version: 8,
  sources: {
    topo: {
      type: 'raster',
      tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'],
      maxzoom: 17,
      tileSize: 256,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM · © <a href="https://opentopomap.org/about">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA</a>)',
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#e7e9dc' } },
    { id: 'topo', type: 'raster', source: 'topo' },
  ],
};

const coordinates = item => [item.longitude, item.latitude];

function addMarker(map, item, category, selected, onSelect, number, offset = 0) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `map-pin map-pin-${category} ${category === 'climb' ? 'numbered-map-pin' : ''} ${selected ? 'selected' : ''}`;
  if (category !== 'crag' && category !== 'parking') button.setAttribute('aria-pressed', String(selected));

  const dot = document.createElement('span');
  dot.className = 'pin-dot';
  dot.setAttribute('aria-hidden', 'true');
  dot.textContent = category === 'parking' ? 'P' : category === 'crag' ? item.sectors.length : category === 'climb' ? number : '•';

  const label = document.createElement('span');
  label.className = 'pin-name';
  label.textContent = item.name;

  if (category === 'parking') {
    button.setAttribute('aria-label', `Open ${item.name} parking in Google Maps`);
    button.title = button.getAttribute('aria-label');
    label.textContent = 'Parking';
  }
  if (category !== 'rock') button.append(dot);
  if (category === 'climb') {
    const name = `${number}. ${item.name}`;
    button.setAttribute('aria-label', name);
    button.title = item.locationNote ? `${name} — ${item.locationNote}` : name;
  } else {
    button.append(label);
    if (item.locationNote) button.title = item.locationNote;
  }
  button.addEventListener('click', () => onSelect(item));
  const placement = category === 'rock' ? { anchor: 'bottom', offset: [0, -16] }
    : category === 'climb' ? { anchor: 'center', offset: [offset, 0] } : { anchor: 'left', offset: [-15, 0] };
  return new Marker({ element: button, ...placement })
    .setLngLat(coordinates(item))
    .addTo(map);
}

export default function Terrain({ allCrags, groups, crag, sector, climb, rock, onHideMap, onCrag, onSector, onClimb, onRock, onSaveOutline, onSaveLocation, onSaveParking, openEditor, setEditor }) {
  const element = useRef(null);
  const map = useRef(null);
  const pendingFit = useRef(false);
  const fit = useRef(null);
  const fittedScope = useRef(null);
  const [basemap, setBasemap] = useState('map');
  const [status, setStatus] = useState('loading');
  const [mapDetail, setMapDetail] = useState('crag');
  const entry = climb ?? rock ?? sector ?? crag;
  const sectorScope = crag ? `${crag.id}/${sector?.id ?? ''}` : `region:${allCrags.length}`;
  const fitScope = rock ? `${sectorScope}/rock/${rock.id}` : !sector && crag?.parking
    ? `${sectorScope}/parking/${coordinates(crag.parking)}` : sectorScope;
  const editorScope = climb ? `${fitScope}/${climb.id}` : fitScope;
  const editingArea = openEditor === 'outline' ? sector ?? crag : null;
  const outlines = useMemo(() => outlineFeatures(groups, editingArea), [groups, editingArea]);
  const locationLabel = climb ? 'climb' : rock ? 'boulder' : sector ? 'sector' : 'crag';

  useEffect(() => {
    let instance;
    try {
      instance = new MapLibreMap({
        container: element.current,
        style: streetStyle,
        center: wicklowCenter,
        zoom: 10,
        maxZoom: 20,
        maxPitch: 0,
        dragRotate: false,
        attributionControl: false,
      });
    } catch {
      setStatus('unsupported');
      return;
    }

    map.current = instance;
    instance.on('zoom', () => {
      const zoom = instance.getZoom();
      setMapDetail(zoom < sectorZoom ? 'crag' : zoom < rockZoom ? 'sector' : 'rock');
    });
    instance.touchZoomRotate.disableRotation();
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    instance.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right');
    instance.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    instance.addControl(new AttributionControl({ compact: false }), 'bottom-right');
    instance.on('style.load', () => setStatus('ready'));
    instance.on('error', event => {
      if (!instance.getStyle()?.layers?.length || event.sourceId === 'topo') setStatus('error');
    });
    instance.on('sourcedata', event => {
      if (event.sourceId === 'topo' && event.tile && event.sourceDataType === 'content') {
        setStatus('ready');
      }
    });

    const observer = new ResizeObserver(() => {
      if (!element.current.clientWidth) return;
      instance.resize();
      if (pendingFit.current) fit.current?.();
    });
    observer.observe(element.current);

    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    fit.current = () => {
      const instance = map.current;
      if (!instance || !element.current.clientWidth) {
        pendingFit.current = true;
        return;
      }

      pendingFit.current = false;
      const points = crag ? [crag, ...crag.sectors] : allCrags;
      const rockPoints = (sector?.rocks ?? []).map(rockMapPosition).filter(Boolean);
      const sectorPoints = sector ? [sector, ...sector.climbs].filter(hasCoordinates).map(coordinates).concat(rockPoints) : [];
      const boundary = (rock ?? sector ?? crag)?.outline?.coordinates?.[0];
      const rockPoint = rockMapPosition(rock);
      const mapped = boundary?.length ? [...boundary] : rockPoint ? [rockPoint]
        : sectorPoints.length ? sectorPoints : points.filter(hasCoordinates).map(coordinates);
      if (!sector && hasCoordinates(crag?.parking)) mapped.push(coordinates(crag.parking));
      if (mapped.every(([longitude, latitude]) => longitude === mapped[0][0] && latitude === mapped[0][1])) {
        const hasRockDetail = rockPoints.length || sector?.climbs.some(hasCoordinates);
        const zoom = !mapped.length ? 10 : hasRockDetail ? rockZoom + 1 : crag ? 15 : 10;
        instance.jumpTo({ center: mapped[0] ?? wicklowCenter, zoom });
        return;
      }

      const longitudes = mapped.map(([longitude]) => longitude);
      const latitudes = mapped.map(([, latitude]) => latitude);
      instance.fitBounds([
        [Math.min(...longitudes), Math.min(...latitudes)],
        [Math.max(...longitudes), Math.max(...latitudes)],
      ], { padding: { top: 88, bottom: 72, left: 64, right: 132 }, maxZoom: sector ? 18 : crag ? 15 : 12, animate: false });
    };
    if (fittedScope.current !== fitScope) {
      fittedScope.current = fitScope;
      fit.current();
    }
  }, [allCrags, crag, sector, rock, fitScope]);

  useOutlineLayers(map.current, 'guide-outlines', outlines, outlineLayers);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    function openClimb(item, group, area) {
      fittedScope.current = `${area.id}/${group.id}`;
      onClimb(item, group, area);
    }

    const markers = [];
    if (hasCoordinates(crag?.parking)) {
      markers.push(addMarker(instance, { ...crag.parking, name: crag.name }, 'parking', false,
        item => window.open(coordinatesLink(item), '_blank', 'noopener,noreferrer')));
    }
    const coincident = new Map();
    for (const { crag: area, sectors } of groups) {
      if ((mapDetail === 'crag' && !(area === crag && crag.parking)) || !sectors.some(group => hasCoordinates(group.sector) || group.climbs.some(hasCoordinates) || group.sector.rocks?.length)) {
        if (hasCoordinates(area)) markers.push(addMarker(instance, area, 'crag', area === crag, onCrag));
        continue;
      }
      for (const { sector: group, climbs } of sectors) {
        if (hasCoordinates(group) && (mapDetail !== 'rock' || !climbs.some(hasCoordinates))) {
          markers.push(addMarker(instance, group, 'sector', group === sector, () => onSector(group, area)));
        }
        if (mapDetail !== 'rock') continue;

        for (const point of climbs) {
          const placement = climbMapPosition(point, group);
          if (!placement) continue;
          const key = placement.position.map(value => value.toFixed(6)).join(',');
          const stack = coincident.get(key) ?? [];
          stack.push({ point, group, area, position: placement.position });
          coincident.set(key, stack);
        }
        for (const item of group.rocks ?? []) {
          const position = rockMapPosition(item);
          if (!position) continue;
          const [longitude, latitude] = position;
          markers.push(addMarker(instance, { ...item, longitude, latitude }, 'rock', item === rock, () => {
            fittedScope.current = `${area.id}/${group.id}/rock/${item.id}`;
            onRock(item, group, area);
          }));
        }
      }
    }
    for (const stack of coincident.values()) {
      stack.forEach(({ point, group, area, position: [longitude, latitude] }, index) => {
        markers.push(addMarker(instance, { ...point, longitude, latitude }, 'climb', point === climb,
          () => openClimb(point, group, area), climbNumber(point, group), (index - (stack.length - 1) / 2) * 28));
      });
    }
    return () => markers.forEach(marker => marker.remove());
  }, [groups, crag, sector, climb, rock, onCrag, onSector, onClimb, onRock, mapDetail]);

  function changeBasemap(value) {
    if (!map.current || (basemap === value && status !== 'error')) return;
    setBasemap(value);
    setStatus('loading');
    map.current.setStyle(value === 'terrain' ? topoStyle : streetStyle, { diff: false });
  }

  const pin = openEditor === 'parking' ? crag?.parking : openEditor === 'location' ? entry : null;
  useEffect(() => {
    if (!map.current || !hasCoordinates(pin)) return;
    const zoom = climb || rock ? rockZoom + 1 : sector ? sectorZoom + 2 : 14;
    map.current.jumpTo({ center: coordinates(pin), zoom: Math.max(map.current.getZoom(), zoom) });
  }, [openEditor, pin?.latitude, pin?.longitude, locationLabel]);

  function toggleEditor(mode) {
    if (openEditor === mode) {
      setEditor(null);
      return;
    }
    setEditor(mode);
  }

  return (
    <section className={onHideMap ? 'map map-can-hide' : 'map'} aria-label="Climbing overview map">
      <div className="map-viewport" ref={element} />
      {onHideMap && <button type="button" className="map-fit map-hide" onClick={onHideMap}>Hide map</button>}
      {(status !== 'unsupported' || onSaveLocation) && <div className="map-toolbar">
        {status !== 'unsupported' && <>
          <div className="map-layers" role="group" aria-label="Basemap">
            <button type="button" disabled={status === 'loading'} aria-pressed={basemap === 'map'} onClick={() => changeBasemap('map')}>Map</button>
            <button type="button" disabled={status === 'loading'} aria-pressed={basemap === 'terrain'} onClick={() => changeBasemap('terrain')}>Terrain</button>
          </div>
          <button type="button" className="map-fit" onClick={() => fit.current?.()}>
            {rock ? 'Fit boulder' : sector ? 'Fit sector' : crag ? 'Fit crag' : 'Fit Wicklow'}
          </button>
          {onSaveOutline && <button type="button" className="map-fit" aria-expanded={openEditor === 'outline'}
            disabled={status !== 'ready' && openEditor !== 'outline'} onClick={() => toggleEditor('outline')}>
            {openEditor === 'outline' ? 'Close outlines' : 'Edit map outlines'}
          </button>}
        </>}
        {onSaveParking && <button type="button" className="map-fit" aria-expanded={openEditor === 'parking'}
          onClick={() => toggleEditor('parking')}>{openEditor === 'parking' ? 'Close parking' : crag.parking ? 'Move parking' : 'Add parking'}</button>}
        {openEditor === 'parking' && onSaveParking && <MapLocationEditor key="parking"
          map={map.current} entry={{ ...crag.parking, name: crag.name + ' parking' }} onSave={onSaveParking} />}
        {onSaveLocation && <button type="button" className="map-fit" aria-expanded={openEditor === 'location'}
          onClick={() => toggleEditor('location')}>
          {openEditor === 'location' ? 'Close location editor' : `${hasCoordinates(entry) ? 'Edit' : 'Add'} ${locationLabel} location`}
        </button>}
        {openEditor === 'outline' && onSaveOutline && <MapOutlineEditor key={editorScope} map={map.current}
          crag={crag} sector={sector} rockId={rock?.id} onSave={onSaveOutline} ready={status === 'ready'} />}
        {openEditor === 'location' && onSaveLocation && <MapLocationEditor key={editorScope}
          map={map.current} entry={entry} onSave={onSaveLocation} />}
      </div>}
      {status !== 'ready' && !openEditor && <p className="map-status" role="status">{
        !navigator.onLine ? 'The basemap needs an internet connection.'
          : status === 'unsupported' ? 'The map needs a browser with WebGL. Browse locations in the guide.'
          : status === 'error' ? 'The basemap couldn’t load. Choose a layer to retry.' : 'Loading basemap…'
      }</p>}
      {status === 'ready' && <span className="map-note">
        {{ crag: 'Crags', sector: 'Sectors', rock: 'Boulders & climbs' }[mapDetail]} · Approximate pins
      </span>}
    </section>
  );
}
