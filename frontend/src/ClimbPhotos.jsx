import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mutedTopoOpacity, topoNumberPlacement } from './topoGeometry.js';

export const isTopoPhoto = photo => photo.isTopo || Boolean(photo.topo?.points?.length);
const savedMessage = 'Topo saved to the local catalogue as a draft.';

function TopoCanvas({ size, lines }) {
  const canvas = useRef(null);
  useEffect(() => {
    const context = canvas.current.getContext('2d');
    if (!context) return;
    const { width, height } = size;
    context.clearRect(0, 0, width, height);
    const unit = width / 300;
    context.lineJoin = 'round';
    context.lineCap = 'round';

    for (const { points, routeNumber, muted } of lines) {
      context.globalAlpha = muted ? mutedTopoOpacity : 1;
      const scaled = points.map(([x, y]) => [x * width, y * height]);

      if (scaled.length > 1) {
        context.beginPath();
        context.moveTo(...scaled[0]);
        for (const vertex of scaled.slice(1)) context.lineTo(...vertex);
        context.setLineDash([6 * unit, 3 * unit]);
        context.strokeStyle = '#182523b3';
        context.lineWidth = 3 * unit;
        context.stroke();
        context.strokeStyle = '#fffdf5';
        context.lineWidth = 1.5 * unit;
        context.stroke();
        context.setLineDash([]);
      }

      if (routeNumber != null) {
        const { x, y, fontSize } = topoNumberPlacement(scaled[0], width, height, routeNumber);
        context.font = `700 ${fontSize}px system-ui, sans-serif`;
        context.textAlign = 'center';
        context.lineWidth = 2 * unit;
        context.strokeStyle = '#182523';
        context.strokeText(String(routeNumber), x, y);
        context.fillStyle = '#fffdf5';
        context.fillText(String(routeNumber), x, y);
      }
    }
    context.globalAlpha = 1;
  }, [size, lines]);

  return <canvas ref={canvas} width={size.width} height={size.height} aria-hidden="true" />;
}

function TopoViewer({ photo, size, lines, onClose }) {
  const dialog = useRef(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} className="topo-viewer" aria-label="Expanded topo" onClose={onClose}>
      <div className="topo-viewer-bar">
        <strong>Topo</strong>
        <div className="topo-actions">
          <button type="button" onClick={() => setZoom(zoom - 0.5)} disabled={zoom <= 1}>Zoom out</button>
          <button type="button" onClick={() => setZoom(1)} disabled={zoom === 1}>Fit image</button>
          <button type="button" onClick={() => setZoom(zoom + 0.5)} disabled={zoom >= 4}>Zoom in</button>
          <a href={photo.src} target="_blank" rel="noreferrer">Original image</a>
          <button type="button" onClick={() => dialog.current.close()}>Close</button>
        </div>
      </div>
      <div className="topo-stage" tabIndex={0} aria-label="Scrollable topo">
        <div className="photo-frame" style={{ '--topo-aspect': size.width / size.height, '--topo-zoom': zoom }}>
          <img src={photo.src} alt={photo.alt} draggable="false" />
          {lines.length > 0 && <TopoCanvas size={size} lines={lines} />}
        </div>
      </div>
    </dialog>
  );
}

function ClimbPhoto({ photo, onSave, fitOnScreen, routeNumber, relatedLines = [] }) {
  const frame = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [size, setSize] = useState(null);
  const [failed, setFailed] = useState(false);
  const [showTopo, setShowTopo] = useState(!photo.topo?.hiddenByDefault);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const editing = draft !== null;
  const hasLines = Boolean(photo.topo?.points?.length || relatedLines.length);
  const points = draft ?? (showTopo ? photo.topo?.points : null);
  const lines = [...(showTopo ? relatedLines : []), ...(points?.length ? [{ points, routeNumber }] : [])];
  const note = photo.topo?.note || (photo.topo?.draft ? 'Draft topo' : null);

  useLayoutEffect(() => {
    const preview = frame.current;
    if (!fitOnScreen || !size || !preview) return;

    function fit() {
      const top = preview.getBoundingClientRect().top + window.scrollY;
      const height = Math.max(120, Math.floor(window.innerHeight - top - 12));
      preview.style.setProperty('--topo-available-height', `${height}px`);
    }

    const observer = new ResizeObserver(fit);
    const sidebar = preview.closest('.sidebar');
    if (sidebar) observer.observe(sidebar);
    window.addEventListener('resize', fit);
    fit();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [fitOnScreen, size, editing]);

  function addPoint(event) {
    if (!editing || saving || draft.length >= 512) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    setDraft(previous => [...previous, [Number(x.toFixed(4)), Number(y.toFixed(4))]]);
  }

  async function save() {
    setSaving(true);
    setMessage('');
    try {
      await onSave(photo.src, draft);
      setDraft(null);
      setShowTopo(true);
      setMessage(savedMessage);
    } catch (error) {
      setMessage(error.message || 'Could not save the topo. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <figure className="climb-photo">
      {failed ? <figcaption role="status">{navigator.onLine ? 'Photo unavailable.' : 'Photo unavailable offline. Save this crag in Downloads when connected.'}</figcaption> : (
        <>
          <div ref={frame} className={fitOnScreen ? 'photo-frame topo-fit-frame' : 'photo-frame'}
            style={size && fitOnScreen ? { '--topo-aspect': size.width / size.height } : undefined}>
            <img src={photo.src} alt={photo.alt} loading="lazy" draggable="false" onError={() => setFailed(true)}
              onLoad={event => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                const scale = 900 / naturalWidth;
                setSize({ width: 900, height: Math.round(naturalHeight * scale) });
              }} />
            {size && <TopoCanvas size={size} lines={lines} />}
            {size && (isTopoPhoto(photo) || hasLines) && !editing && <button className="topo-photo-trigger" type="button"
              aria-label="Expand topo" title="Expand topo" onClick={() => setExpanded(true)} />}
            {size && editing && <div className="topo-hit-area" aria-hidden="true" onClick={addPoint} />}
          </div>
          <figcaption>{photo.caption}</figcaption>
          {size && <div className="topo-actions">
            {hasLines && !editing && <button type="button" aria-pressed={showTopo}
              onClick={() => setShowTopo(!showTopo)}>{showTopo ? 'Hide topo' : 'Show topo'}</button>}
            {onSave && <button type="button" disabled={saving} onClick={() => { setMessage(''); setDraft(editing ? null : []); }}>
              {editing ? 'Close drawing' : 'Draw topo'}
            </button>}
            {editing && <button type="button" disabled={saving || !draft.length}
              onClick={() => setDraft(draft.slice(0, -1))}>Undo point</button>}
            {editing && onSave && <button type="button" disabled={saving || draft.length < 2} onClick={save}>
              {saving ? 'Saving…' : 'Save topo'}
            </button>}
          </div>}
          {showTopo && !editing && note && <p className="topo-note">{note}</p>}
          {editing && <div className="topo-editor">
            <p>Tap the start, then add points along the climb through to the finish.</p>
            {draft.length >= 2 && <label>Topo JSON
              <textarea readOnly value={JSON.stringify({ draft: true, points: draft })}
                onFocus={event => event.target.select()} />
            </label>}
          </div>}
          {message && <p className="topo-note" role="status">{message}</p>}
          {expanded && <TopoViewer photo={photo} size={size} lines={lines} onClose={() => setExpanded(false)} />}
        </>
      )}
    </figure>
  );
}

export default function ClimbPhotos({ title, photos, onSave, id, newlySavedPhoto, routeNumber, sharedLines, fitOnScreen = false }) {
  const [selectedSrc, setSelectedSrc] = useState('');
  useLayoutEffect(() => {
    if (newlySavedPhoto) setSelectedSrc(newlySavedPhoto);
  }, [newlySavedPhoto]);
  if (!photos?.length) return null;
  const selected = photos.find(photo => photo.src === selectedSrc) ?? photos[0];
  return (
    <section className="climb-photos" id={id} aria-label={title}>
      <div className="photo-section-heading">
        <h2>{title}</h2>
        {fitOnScreen && photos.length > 1 && <label className="topo-image-selection">
          Topo image
          <select value={selected.src} onChange={event => setSelectedSrc(event.target.value)}>
            {photos.map(photo => <option key={photo.src} value={photo.src}>{photo.alt || photo.caption}</option>)}
          </select>
        </label>}
      </div>
      {newlySavedPhoto && <p role="status">{savedMessage}</p>}
      {(fitOnScreen ? [selected] : photos).map(photo => <ClimbPhoto key={photo.src} photo={photo}
        onSave={onSave} fitOnScreen={fitOnScreen} routeNumber={routeNumber} relatedLines={sharedLines?.get(photo.src)} />)}
    </section>
  );
}
