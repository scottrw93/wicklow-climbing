import { useMemo, useEffect, useRef, useState } from 'react';
import { Marker } from 'maplibre-gl';
import { hasCoordinates } from '../guide/climbMarkers.ts';

export default function MapLocationEditor({ map, entry, onSave }) {
  const [latitude, setLatitude] = useState(String(entry.latitude ?? ''));
  const [longitude, setLongitude] = useState(String(entry.longitude ?? ''));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const marker = useRef(null);
  const position = useMemo(
    () => ({
      latitude: latitude.trim() ? Number(latitude) : NaN,
      longitude: longitude.trim() ? Number(longitude) : NaN,
    }),
    [latitude, longitude],
  );

  useEffect(() => {
    if (!map || saving) return;
    function pickLocation(event) {
      const point = event.lngLat.wrap();
      setLatitude(String(Number(point.lat.toFixed(7))));
      setLongitude(String(Number(point.lng.toFixed(7))));
      setMessage('');
    }

    const container = map.getCanvasContainer();
    container.classList.add('map-location-picking');
    map.on('click', pickLocation);
    return () => {
      map.off('click', pickLocation);
      container.classList.remove('map-location-picking');
    };
  }, [map, saving]);

  useEffect(() => {
    if (!map || !hasCoordinates(position)) return;
    if (!marker.current) {
      const element = document.createElement('span');
      element.className = 'map-location-preview';
      element.setAttribute('aria-hidden', 'true');
      marker.current = new Marker({ element });
    }
    marker.current.setLngLat([position.longitude, position.latitude]).addTo(map);
    return () => marker.current.remove();
  }, [map, position]);

  function pasteCoordinates(event) {
    const parts = event.clipboardData
      .getData('text')
      .trim()
      .split(/[,\s]+/);
    if (parts.length !== 2) return;
    const [lat, lon] = parts.map(Number);
    if (!hasCoordinates({ latitude: lat, longitude: lon })) return;
    event.preventDefault();
    setLatitude(String(lat));
    setLongitude(String(lon));
    setMessage('');
  }

  async function save(event, remove = false) {
    event.preventDefault();
    if (saving || (!remove && !hasCoordinates(position))) return;
    if (remove && !confirm('Remove this pin from your draft?')) return;
    setSaving(true);
    setMessage('');
    try {
      await onSave(remove ? null : position);
      if (remove) {
        setLatitude('');
        setLongitude('');
      }
      setMessage(remove ? 'Pin removed.' : 'Location saved.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="map-editor-panel" onSubmit={save}>
      <strong>{entry.name}</strong>
      <p>
        {map ? 'Click the map or paste latitude, longitude into either field.' : 'Enter the pin coordinates.'}
      </p>
      <div className="coordinate-fields" onPaste={pasteCoordinates}>
        <label>
          Latitude
          <input
            type="number"
            min="-90"
            max="90"
            step="any"
            value={latitude}
            disabled={saving}
            onChange={(event) => {
              setLatitude(event.target.value);
              setMessage('');
            }}
            required
          />
        </label>
        <label>
          Longitude
          <input
            type="number"
            min="-180"
            max="180"
            step="any"
            value={longitude}
            disabled={saving}
            onChange={(event) => {
              setLongitude(event.target.value);
              setMessage('');
            }}
            required
          />
        </label>
      </div>
      <div className="outline-actions">
        <button type="submit" disabled={saving || !hasCoordinates(position)}>
          {saving ? 'Saving…' : 'Save location'}
        </button>
        {hasCoordinates(entry) && (
          <button type="button" disabled={saving} onClick={(event) => save(event, true)}>
            Remove pin
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
