import React, { useEffect, useRef, useState } from 'react';
import { Marker } from 'maplibre-gl';
import { hasCoordinates } from './climbMarkers.js';

export default function MapLocationEditor({ map, entry, onSave }) {
  const [latitude, setLatitude] = useState(String(entry.latitude ?? ''));
  const [longitude, setLongitude] = useState(String(entry.longitude ?? ''));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const marker = useRef(null);
  const position = {
    latitude: latitude.trim() ? Number(latitude) : NaN,
    longitude: longitude.trim() ? Number(longitude) : NaN,
  };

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
  }, [map, position.latitude, position.longitude]);

  async function save(event) {
    event.preventDefault();
    if (saving || !hasCoordinates(position)) return;
    setSaving(true);
    setMessage('');
    try {
      await onSave(position);
      setMessage('Location saved.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="map-editor-panel" onSubmit={save}>
      <strong>{entry.name}</strong>
      <p>{map ? 'Click or tap the map to place the pin, or enter coordinates.' : 'Enter the pin coordinates.'}</p>
      <div className="coordinate-fields">
        <label>Latitude<input type="number" min="-90" max="90" step="any" value={latitude} disabled={saving}
          onChange={event => { setLatitude(event.target.value); setMessage(''); }} required /></label>
        <label>Longitude<input type="number" min="-180" max="180" step="any" value={longitude} disabled={saving}
          onChange={event => { setLongitude(event.target.value); setMessage(''); }} required /></label>
      </div>
      <div className="outline-actions">
        <button type="submit" disabled={saving || !hasCoordinates(position)}>{saving ? 'Saving…' : 'Save location'}</button>
      </div>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
