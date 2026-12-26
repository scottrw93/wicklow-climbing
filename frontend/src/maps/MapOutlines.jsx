import { hasCoordinates } from '../guide/climbMarkers.ts';
import { pathDistance } from '../guide/approach.js';
import { useEffect, useState } from 'react';
import { climbZoom, sectorZoom } from './mapZoom.js';

const collection = (features) => ({ type: 'FeatureCollection', features });
const feature = (geometry, properties = {}) => ({ type: 'Feature', geometry, properties });

export function outlineFeatures(groups, editingArea, approach) {
  const features = groups.flatMap(({ crag, sectors }) => {
    const features = crag !== editingArea && crag.outline ? [feature(crag.outline, { kind: 'crag' })] : [];
    for (const { sector } of sectors) {
      if (sector !== editingArea && sector.outline)
        features.push(feature(sector.outline, { kind: 'sector' }));
    }
    return features;
  });
  if (editingArea?.outline) features.push(feature(editingArea.outline, { kind: 'editing-area' }));
  if (approach) features.push(feature(approach, { kind: 'approach' }));
  return features;
}

export function useOutlineLayers(map, sourceId, features, layers) {
  useEffect(() => {
    if (!map) return;

    const data = collection(features);
    function install() {
      if (map.getSource(sourceId)) return;
      map.addSource(sourceId, { type: 'geojson', data });
      for (const layer of layers) map.addLayer({ ...layer, source: sourceId });
    }

    const source = map.getSource(sourceId);
    if (source) source.setData(data);
    else if (map.isStyleLoaded()) install();
    else map.once('idle', install);
    map.on('style.load', install);
    return () => {
      map.off('style.load', install);
      map.off('idle', install);
    };
  }, [map, sourceId, features, layers]);
}

const approachPaint = { 'line-color': '#1769e0', 'line-width': 2 };
const approachFilter = ['==', ['get', 'kind'], 'approach'];
const cragFilter = ['==', ['get', 'kind'], 'crag'];
const sectorFilter = ['==', ['get', 'kind'], 'sector'];
const editingAreaFilter = ['==', ['get', 'kind'], 'editing-area'];
export const outlineLayers = [
  {
    id: 'guide-crag-fill',
    type: 'fill',
    minzoom: 11,
    maxzoom: sectorZoom,
    filter: cragFilter,
    paint: { 'fill-color': '#225f4a', 'fill-opacity': 0.15 },
  },
  {
    id: 'guide-crag-border',
    type: 'line',
    minzoom: 11,
    maxzoom: sectorZoom,
    filter: cragFilter,
    paint: { 'line-color': '#225f4a', 'line-width': 2 },
  },
  {
    id: 'guide-sector-fill',
    type: 'fill',
    minzoom: sectorZoom,
    maxzoom: climbZoom,
    filter: sectorFilter,
    paint: { 'fill-color': '#467a46', 'fill-opacity': 0.15 },
  },
  {
    id: 'guide-sector-border',
    type: 'line',
    minzoom: sectorZoom,
    maxzoom: climbZoom,
    filter: sectorFilter,
    paint: { 'line-color': '#467a46', 'line-width': 2 },
  },
  {
    id: 'guide-editing-area-fill',
    type: 'fill',
    filter: editingAreaFilter,
    paint: { 'fill-color': '#467a46', 'fill-opacity': 0.15 },
  },
  {
    id: 'guide-editing-area-border',
    type: 'line',
    filter: editingAreaFilter,
    paint: { 'line-color': '#467a46', 'line-width': 2 },
  },
  { id: 'walk-path', type: 'line', filter: approachFilter, paint: approachPaint },
];

const draftSource = 'guide-outline-draft';
const draftLayers = [
  { id: 'outline-draft-fill', type: 'fill', paint: { 'fill-color': '#d88131', 'fill-opacity': 0.2 } },
  { id: 'walk-draft-line', type: 'line', filter: approachFilter, paint: approachPaint },
  {
    id: 'outline-draft-line',
    type: 'line',
    filter: ['!', approachFilter],
    paint: { 'line-color': '#a84d18', 'line-width': 2, 'line-dasharray': [2, 1] },
  },
  {
    id: 'outline-draft-corners',
    type: 'circle',
    paint: {
      'circle-radius': 5,
      'circle-color': '#a84d18',
      'circle-stroke-width': 2,
      'circle-stroke-color': '#fff',
    },
  },
];

export default function MapShapeEditor({ map, crag, sector, onSave, ready, approach = false, close }) {
  const area = sector ?? crag;
  const saved = approach ? area.approachPath : area.outline;
  const [points, setPoints] = useState(approach ? (saved?.coordinates ?? []) : null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const drawing = points !== null;
  const atDestination =
    hasCoordinates(area) && points?.at(-1)?.[0] === area.longitude && points.at(-1)[1] === area.latitude;
  const preview = points?.map((point) => feature({ type: 'Point', coordinates: point })) ?? [];
  if (points?.length === 2 || (approach && points?.length > 2))
    preview.push(
      feature({ type: 'LineString', coordinates: points }, { kind: approach ? 'approach' : 'outline' }),
    );
  if (!approach && points?.length >= 3)
    preview.push(feature({ type: 'Polygon', coordinates: [[...points, points[0]]] }));
  useOutlineLayers(map, draftSource, preview, draftLayers);

  useEffect(() => {
    if (!map || !drawing || saving) return;
    function addCorner(event) {
      const point = event.lngLat
        .wrap()
        .toArray()
        .map((value) => Number(value.toFixed(7)));
      setPoints((previous) =>
        previous &&
        previous.length < 512 &&
        !(approach ? previous.slice(-1) : previous).some(([x, y]) => x === point[0] && y === point[1])
          ? [...previous, point]
          : previous,
      );
    }

    const container = map.getCanvasContainer();
    const doubleClickZoom = map.doubleClickZoom.isEnabled();
    container.classList.add('map-outline-drawing');
    map.doubleClickZoom.disable();
    map.on('click', addCorner);
    return () => {
      map.off('click', addCorner);
      container.classList.remove('map-outline-drawing');
      if (doubleClickZoom) map.doubleClickZoom.enable();
    };
  }, [map, drawing, saving, approach]);

  useEffect(
    () => () => {
      map?.getSource(draftSource)?.setData(collection([]));
    },
    [map],
  );

  function begin() {
    setMessage('');
    setPoints(saved?.coordinates?.[0]?.slice(0, -1) ?? []);
  }

  function remove() {
    if (
      !confirm(approach ? 'Remove this approach path from the draft?' : 'Remove this outline from the draft?')
    )
      return;
    try {
      onSave({ remove: true });
      if (approach) close();
      else setMessage('Outline removed.');
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await onSave({ points });
      if (approach) return close();
      setPoints(null);
      setMessage('Outline saved.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="map-editor-panel" onSubmit={save}>
      <strong>{approach ? 'Approach to ' + area.name : sector ? 'Sector boundary' : 'Crag boundary'}</strong>
      {drawing ? (
        <>
          {approach ? (
            <>
              <p>
                Click along the walk from the start to the {sector ? 'sector' : 'crag'}. Pan or zoom between
                points.
              </p>
              <p aria-live="polite">
                {points.length} / 512 points · {pathDistance(points)}
              </p>
              {!points.length && hasCoordinates(crag.parking) && (
                <button
                  type="button"
                  onClick={() => setPoints([[crag.parking.longitude, crag.parking.latitude]])}
                >
                  Start at parking
                </button>
              )}
              {points.length > 0 && points.length < 512 && hasCoordinates(area) && !atDestination && (
                <button type="button" onClick={() => setPoints([...points, [area.longitude, area.latitude]])}>
                  Finish at {sector ? 'sector' : 'crag'} pin
                </button>
              )}
            </>
          ) : (
            <>
              <p>Tap each corner in order. Saving closes the outline.</p>
              <p aria-live="polite">
                {points.length} {points.length === 1 ? 'corner' : 'corners'}
              </p>
            </>
          )}
          <div className="outline-actions">
            <button
              type="button"
              disabled={saving || !points.length}
              onClick={() => setPoints(points.slice(0, -1))}
            >
              Undo
            </button>
            {(saved || approach) && (
              <button type="button" disabled={saving || !points.length} onClick={() => setPoints([])}>
                Redraw
              </button>
            )}
            <button type="button" disabled={saving} onClick={() => (approach ? close() : setPoints(null))}>
              Cancel
            </button>
            <button type="submit" disabled={saving || points.length < (approach ? 2 : 3)}>
              {saving ? 'Saving…' : approach ? 'Save path' : 'Save outline'}
            </button>
          </div>
        </>
      ) : (
        <button type="button" disabled={!ready} onClick={begin}>
          {saved ? 'Edit outline' : 'Draw outline'}
        </button>
      )}
      {saved && approach && (
        <button type="button" disabled={saving} onClick={remove}>
          Remove path
        </button>
      )}
      {saved && !drawing && (
        <button type="button" onClick={remove}>
          Remove outline
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </form>
  );
}
