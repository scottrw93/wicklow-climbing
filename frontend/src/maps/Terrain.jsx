import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  GeolocateControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import MapShapeEditor, { outlineFeatures, outlineLayers, useOutlineLayers } from './MapOutlines.jsx';
import MapLocationEditor from './MapLocationEditor.jsx';
import { climbNumber, coordinatesLink, hasCoordinates } from '../guide/climbMarkers.ts';
import { offlineStyle } from './offlineStyle.js';
import { climbZoom, sectorZoom } from './mapZoom.js';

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
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM · © <a href="https://opentopomap.org/about">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA</a>)',
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#e7e9dc' } },
    { id: 'topo', type: 'raster', source: 'topo' },
  ],
};

const coordinates = (item) => [item.longitude, item.latitude];

function addMarker(map, item, category, selected, onSelect, number, offset = 0) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `map-pin map-pin-${category} ${category === 'climb' ? 'numbered-map-pin' : ''} ${selected ? 'selected' : ''}`;
  if (category !== 'crag' && category !== 'parking') button.setAttribute('aria-pressed', String(selected));

  const dot = document.createElement('span');
  dot.className = 'pin-dot';
  dot.setAttribute('aria-hidden', 'true');
  dot.textContent =
    category === 'parking'
      ? 'P'
      : category === 'crag'
        ? item.sectors.length
        : category === 'climb'
          ? number
          : '•';

  const label = document.createElement('span');
  label.className = 'pin-name';
  label.textContent = item.name;

  if (category === 'parking') {
    button.setAttribute('aria-label', `Open ${item.name} parking in Google Maps`);
    button.title = button.getAttribute('aria-label');
    label.textContent = 'Parking';
  }
  button.append(dot);
  if (category === 'climb') {
    const name = `${number}. ${item.name}`;
    button.setAttribute('aria-label', name);
    button.title = item.locationNote ? `${name} — ${item.locationNote}` : name;
  } else {
    button.append(label);
    if (item.locationNote) button.title = item.locationNote;
  }
  button.addEventListener('click', () => onSelect(item));
  const placement =
    category === 'climb' ? { anchor: 'center', offset: [offset, 0] } : { anchor: 'left', offset: [-15, 0] };
  return new Marker({ element: button, ...placement }).setLngLat(coordinates(item)).addTo(map);
}

export default function Terrain({
  allCrags,
  groups,
  crag,
  sector,
  climb,
  onCrag,
  onSector,
  onClimb,
  onBoulder,
  onSaveOutline,
  onSaveApproach,
  pathFocus,
  onSaveLocation,
  onSaveParking,
  pinRock,
  openEditor,
  setEditor,
}) {
  const element = useRef(null);
  const map = useRef(null);
  const pendingFit = useRef(false);
  const fit = useRef(null);
  const fittedScope = useRef(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [basemap, setBasemap] = useState(online ? 'map' : 'offline');
  const [status, setStatus] = useState('loading');
  const [mapDetail, setMapDetail] = useState('crag');
  const entry = pinRock ?? climb ?? sector ?? crag;
  const sectorScope = crag ? `${crag.id}/${sector?.id ?? ''}` : `region:${allCrags.length}`;
  const fitScope =
    !sector && crag?.parking ? `${sectorScope}/parking/${coordinates(crag.parking)}` : sectorScope;
  const editorScope = climb ? `${fitScope}/${climb.id}` : fitScope;
  const editingArea = openEditor === 'outline' ? (sector ?? crag) : null;
  const path = (sector ?? crag)?.approachPath;
  const drawingPath = openEditor === 'approach';
  const outlines = useMemo(
    () => outlineFeatures(groups, editingArea, drawingPath ? null : path),
    [groups, editingArea, drawingPath, path],
  );
  const locationLabel = pinRock ? 'boulder' : climb ? 'climb' : sector ? 'sector' : 'crag';

  useEffect(() => {
    let instance;
    try {
      instance = new MapLibreMap({
        container: element.current,
        style: navigator.onLine ? streetStyle : offlineStyle,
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
      setMapDetail(zoom < sectorZoom ? 'crag' : zoom < climbZoom ? 'sector' : 'climb');
    });
    instance.touchZoomRotate.disableRotation();
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    instance.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right');
    instance.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    instance.addControl(new AttributionControl({ compact: false }), 'bottom-right');
    instance.on('style.load', () => setStatus('ready'));
    function connectivity() {
      setOnline(navigator.onLine);
      if (!navigator.onLine || instance.getSource('wicklow')) {
        setStatus('loading');
        setBasemap(navigator.onLine ? 'map' : 'offline');
        instance.setStyle(navigator.onLine ? streetStyle : offlineStyle, { diff: false });
      }
    }
    window.addEventListener('offline', connectivity);
    window.addEventListener('online', connectivity);
    instance.on('error', (event) => {
      if (event.sourceId === 'wicklow' || event.sourceId === 'topo') setStatus('error');
      else if (!instance.getStyle()?.layers?.length) {
        setBasemap('offline');
        instance.setStyle(offlineStyle, { diff: false });
      }
    });
    instance.on('sourcedata', (event) => {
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
      window.removeEventListener('offline', connectivity);
      window.removeEventListener('online', connectivity);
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
      const sectorPoints = sector
        ? [sector, ...(sector.rocks ?? []), ...sector.climbs].filter(hasCoordinates).map(coordinates)
        : [];
      const boundary = (sector ?? crag)?.outline?.coordinates?.[0];
      const mapped = boundary?.length
        ? [...boundary]
        : sectorPoints.length
          ? sectorPoints
          : points.filter(hasCoordinates).map(coordinates);
      if (path) mapped.push(...path.coordinates);
      if (boundary?.length && sector?.rocks?.length)
        mapped.push(...sector.rocks.filter(hasCoordinates).map(coordinates));
      if ((!sector || drawingPath) && hasCoordinates(crag?.parking)) mapped.push(coordinates(crag.parking));
      if (mapped.every(([longitude, latitude]) => longitude === mapped[0][0] && latitude === mapped[0][1])) {
        const hasClimbDetail = sector?.climbs.some(hasCoordinates) || sector?.rocks?.some(hasCoordinates);
        const zoom = !mapped.length ? 10 : hasClimbDetail ? climbZoom + 1 : crag ? 15 : 10;
        instance.jumpTo({ center: mapped[0] ?? wicklowCenter, zoom });
        return;
      }

      const longitudes = mapped.map(([longitude]) => longitude);
      const latitudes = mapped.map(([, latitude]) => latitude);
      instance.fitBounds(
        [
          [Math.min(...longitudes), Math.min(...latitudes)],
          [Math.max(...longitudes), Math.max(...latitudes)],
        ],
        {
          padding: { top: 88, bottom: 72, left: 64, right: 132 },
          maxZoom: sector?.rocks?.length ? 19 : sector ? 18 : crag ? 15 : 12,
          animate: false,
        },
      );
    };
    if (fittedScope.current !== fitScope) {
      fittedScope.current = fitScope;
      fit.current();
    }
  }, [allCrags, crag, sector, fitScope, drawingPath, path]);

  useEffect(() => {
    if (pathFocus) fit.current?.();
  }, [pathFocus]);

  useOutlineLayers(map.current, 'guide-outlines', outlines, outlineLayers);

  // Marker listeners need the latest navigation handlers without replacing the pins on every render.
  const openCrag = useEffectEvent(onCrag);
  const openSector = useEffectEvent(onSector);
  const openBoulder = useEffectEvent(onBoulder);
  const openClimb = useEffectEvent((item, group, area) => {
    fittedScope.current = `${area.id}/${group.id}`;
    onClimb(item, group, area);
  });

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    const markers = [];
    if (hasCoordinates(crag?.parking)) {
      markers.push(
        addMarker(instance, { ...crag.parking, name: crag.name }, 'parking', false, (item) =>
          window.open(coordinatesLink(item), '_blank', 'noopener,noreferrer'),
        ),
      );
    }
    const coincident = new Map();
    for (const { crag: area, sectors } of groups) {
      if (
        (mapDetail === 'crag' && !(area === crag && crag.parking)) ||
        !sectors.some((group) => hasCoordinates(group.sector) || group.climbs.some(hasCoordinates))
      ) {
        if (hasCoordinates(area))
          markers.push(addMarker(instance, area, 'crag', area === crag, (area) => openCrag(area)));
        continue;
      }
      for (const { sector: group, climbs } of sectors) {
        const rocks = (group.rocks ?? []).filter(
          (rock) =>
            hasCoordinates(rock) &&
            (climbs.length === group.climbs.length || climbs.some((item) => item.rockId === rock.id)),
        );
        const showRocks = rocks.length && (mapDetail === 'climb' || sector === group);
        if (hasCoordinates(group) && !showRocks && (mapDetail !== 'climb' || !climbs.some(hasCoordinates))) {
          markers.push(addMarker(instance, group, 'sector', group === sector, () => openSector(group, area)));
        }
        if (showRocks)
          for (const rock of rocks) {
            markers.push(
              addMarker(instance, rock, 'boulder', group === sector && rock.id === climb?.rockId, () =>
                openBoulder(rock, group, area),
              ),
            );
          }
        if (mapDetail !== 'climb') continue;
        for (const point of climbs) {
          if (!hasCoordinates(point)) continue;
          const position = coordinates(point);
          const key = position.map((value) => value.toFixed(6)).join(',');
          const stack = coincident.get(key) ?? [];
          stack.push({ point, group, area, position });
          coincident.set(key, stack);
        }
      }
    }
    for (const stack of coincident.values()) {
      stack.forEach(({ point, group, area, position: [longitude, latitude] }, index) => {
        markers.push(
          addMarker(
            instance,
            { ...point, longitude, latitude },
            'climb',
            point === climb,
            () => openClimb(point, group, area),
            climbNumber(point, group),
            (index - (stack.length - 1) / 2) * 28,
          ),
        );
      });
    }
    return () => markers.forEach((marker) => marker.remove());
  }, [groups, crag, sector, climb, mapDetail]);

  function changeBasemap(value) {
    if (!map.current || (basemap === value && status !== 'error')) return;
    setBasemap(value);
    setStatus('loading');
    map.current.setStyle(value === 'terrain' ? topoStyle : streetStyle, { diff: false });
  }

  const pin = openEditor === 'parking' ? crag?.parking : openEditor === 'location' ? entry : null;
  useEffect(() => {
    if (!map.current || !hasCoordinates(pin)) return;
    const zoom = pinRock || climb ? climbZoom + 1 : sector ? sectorZoom + 2 : 14;
    map.current.jumpTo({ center: coordinates(pin), zoom: Math.max(map.current.getZoom(), zoom) });
  }, [openEditor, pin, pinRock, climb, sector]);

  function toggleEditor(mode) {
    if (openEditor === mode) {
      setEditor(null);
      return;
    }
    setEditor(mode);
  }

  return (
    <section className="map" aria-label="Climbing overview map">
      <div className="map-viewport" ref={element} />
      {(status !== 'unsupported' || onSaveLocation) && (
        <div className="map-toolbar">
          {status !== 'unsupported' && (
            <>
              <div className="map-layers" role="group" aria-label="Basemap">
                <button
                  type="button"
                  disabled={!online || status === 'loading'}
                  aria-pressed={basemap !== 'terrain'}
                  onClick={() => changeBasemap('map')}
                >
                  {basemap === 'offline' ? 'Offline map' : 'Map'}
                </button>
                <button
                  type="button"
                  disabled={!online || status === 'loading'}
                  aria-pressed={basemap === 'terrain'}
                  onClick={() => changeBasemap('terrain')}
                >
                  Terrain
                </button>
              </div>
              <button type="button" className="map-fit" onClick={() => fit.current?.()}>
                {sector ? 'Fit sector' : crag ? 'Fit crag' : 'Fit Wicklow'}
              </button>
              {onSaveOutline && (
                <button
                  type="button"
                  className="map-fit"
                  aria-expanded={openEditor === 'outline'}
                  disabled={status !== 'ready' && openEditor !== 'outline'}
                  onClick={() => toggleEditor('outline')}
                >
                  {openEditor === 'outline' ? 'Close outlines' : 'Edit map outlines'}
                </button>
              )}
            </>
          )}
          {onSaveParking && (
            <button
              type="button"
              className="map-fit"
              aria-expanded={openEditor === 'parking'}
              onClick={() => toggleEditor('parking')}
            >
              {openEditor === 'parking' ? 'Close parking' : crag.parking ? 'Move parking' : 'Add parking'}
            </button>
          )}
          {openEditor === 'parking' && onSaveParking && (
            <MapLocationEditor
              key="parking"
              map={map.current}
              entry={{ ...crag.parking, name: crag.name + ' parking' }}
              onSave={onSaveParking}
            />
          )}
          {onSaveLocation && (
            <button
              type="button"
              className="map-fit"
              aria-expanded={openEditor === 'location'}
              onClick={() => toggleEditor('location')}
            >
              {openEditor === 'location'
                ? 'Close location editor'
                : `${hasCoordinates(entry) ? 'Edit' : 'Add'} ${locationLabel} location`}
            </button>
          )}
          {drawingPath && onSaveApproach && (
            <MapShapeEditor
              key={'approach-' + editorScope}
              map={map.current}
              approach
              crag={crag}
              sector={sector}
              onSave={onSaveApproach}
              close={() => setEditor(null)}
              ready={status === 'ready'}
            />
          )}
          {openEditor === 'outline' && onSaveOutline && (
            <MapShapeEditor
              key={editorScope}
              map={map.current}
              crag={crag}
              sector={sector}
              onSave={onSaveOutline}
              ready={status === 'ready'}
            />
          )}
          {openEditor === 'location' && onSaveLocation && (
            <MapLocationEditor
              key={pinRock ? editorScope + '/rock/' + pinRock.id : editorScope}
              map={map.current}
              entry={entry}
              onSave={onSaveLocation}
            />
          )}
        </div>
      )}
      {status !== 'ready' && !openEditor && (
        <p className="map-status" role="status">
          {status === 'unsupported'
            ? 'The map needs a browser with WebGL. Browse locations in the guide.'
            : status === 'error'
              ? 'The basemap couldn’t load. Choose a layer to retry.'
              : 'Loading basemap…'}
        </p>
      )}
      {status === 'ready' && (
        <span className="map-note">
          {
            { crag: 'Crags', sector: 'Sectors', climb: sector?.rocks?.length ? 'Boulders' : 'Climbs' }[
              mapDetail
            ]
          }{' '}
          · Approximate pins
        </span>
      )}
    </section>
  );
}
