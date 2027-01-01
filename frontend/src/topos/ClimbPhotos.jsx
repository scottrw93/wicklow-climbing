import { uploadRoot } from '../editing/uploads.js';
import GuideImage from '../photos/GuideImage.tsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  mutedTopoOpacity,
  topoLabels,
  topoPieces,
  topoStrokes,
  topoRed,
  topoHighlight,
  isTopoPhoto,
  topoLines,
  topoHitTest,
  topoPath,
  topoFinishes,
  finishColor,
  finishOutline,
} from './topoGeometry.js';

const savedMessage = 'Topo saved to your browser draft.';

// Keep decoded neighbours available when a swipe crosses to a different face.
const previews = new Map();
export function warmPhotos(sources) {
  if (navigator.connection?.saveData) return;
  for (const src of sources) {
    if (!src || src.startsWith(uploadRoot) || previews.has(src)) continue;
    const image = new Image();
    image.fetchPriority = 'low';
    image.src = src;
    previews.set(src, image);
    image.decode().catch(() => {
      if (previews.get(src) === image) previews.delete(src);
    });
  }
  for (const src of previews.keys()) if (!sources.includes(src)) previews.delete(src);
}

function imageSize(image) {
  if (!image?.naturalWidth) return null;
  return { width: 900, height: Math.round((900 * image.naturalHeight) / image.naturalWidth) };
}

function TopoCanvas({ size, lines, editing = false }) {
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const context = canvas.current.getContext('2d');
    if (!context) return;
    const { width, height } = size;
    context.clearRect(0, 0, width, height);
    const unit = width / 300;
    context.lineJoin = 'round';
    context.lineCap = 'butt';
    const labels = topoLabels(lines, width, height);
    // Paint the selected route last so forks don't cover its highlight.
    const pieces = topoPieces(lines, width, height, editing).reverse();
    for (const {
      points,
      line: { muted, selected },
    } of pieces) {
      context.globalAlpha = muted ? mutedTopoOpacity : 1;
      const path = new Path2D(topoPath(points, width, height));
      for (const stroke of topoStrokes(unit, selected)) {
        context.setLineDash(stroke.dash ?? []);
        context.strokeStyle = stroke.color;
        context.lineWidth = stroke.width;
        context.stroke(path);
      }
    }
    context.setLineDash([]);
    const ends = pieces
      .filter((piece) => piece.finish)
      .map(({ points, line }) => ({ points, muted: line.muted }));
    for (const { x, y, radius, muted } of topoFinishes(ends, width, height)) {
      context.globalAlpha = muted ? mutedTopoOpacity : 1;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = finishColor;
      context.fill();
      context.strokeStyle = finishOutline;
      context.lineWidth = unit;
      context.stroke();
    }
    for (const { x, y, startX, startY, muted } of labels) {
      context.globalAlpha = muted ? mutedTopoOpacity : 1;
      context.beginPath();
      context.moveTo(startX, startY);
      context.lineTo(x, y);
      context.strokeStyle = '#fff';
      context.lineWidth = 1.4 * unit;
      context.stroke();
    }
    for (const { x, y, radius, fontSize, routeNumber, muted, selected } of labels) {
      context.globalAlpha = muted ? mutedTopoOpacity : 1;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = topoRed;
      context.fill();
      context.lineWidth = (selected ? 2.7 : 1.1) * unit;
      context.strokeStyle = selected ? topoHighlight : '#fff';
      context.stroke();
      context.font = `bold ${fontSize}px Arial, sans-serif`;
      context.textAlign = 'center';
      context.fillStyle = '#fff';
      context.fillText(String(routeNumber), x, y + fontSize * 0.35);
    }
    context.globalAlpha = 1;
  }, [size, lines, editing]);

  return <canvas ref={canvas} width={size.width} height={size.height} aria-hidden="true" />;
}

function topoActions(lines, size, onRoute, expand, onPreview) {
  const findRoute = onRoute && topoHitTest(lines, size.width, size.height);
  function routeAt(event) {
    if (!findRoute) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = size.width / rect.width;
    return findRoute(
      (event.clientX - rect.left) * scale,
      ((event.clientY - rect.top) * size.height) / rect.height,
      (event.pointerType === 'touch' ? 16 : 9) * scale,
    );
  }
  return {
    onPointerMove(event) {
      if (!findRoute || event.pointerType !== 'mouse') return;
      const line = routeAt(event);
      onPreview?.(line?.climbId ?? null);
      event.currentTarget.style.cursor = line ? 'pointer' : '';
      event.currentTarget.title = line?.name ?? (expand ? 'Expand topo' : '');
    },
    onPointerLeave() {
      onPreview?.(null);
    },
    onClick(event) {
      const line = event.detail ? routeAt(event) : undefined;
      if (line) onRoute(line);
      else expand?.();
    },
  };
}

function TopoViewer({ photo, size, lines, onRoute, onClose }) {
  const dialog = useRef(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="topo-viewer" aria-label="Expanded topo" onClose={onClose}>
      <div className="topo-viewer-bar">
        <strong>Topo</strong>
        <div className="topo-actions">
          <button type="button" onClick={() => setZoom(zoom - 0.5)} disabled={zoom <= 1}>
            Zoom out
          </button>
          <button type="button" onClick={() => setZoom(1)} disabled={zoom === 1}>
            Fit image
          </button>
          <button type="button" onClick={() => setZoom(zoom + 0.5)} disabled={zoom >= 4}>
            Zoom in
          </button>
          <button type="button" onClick={() => dialog.current.close()}>
            Close
          </button>
        </div>
      </div>
      <div className="topo-stage" tabIndex={0} aria-label="Scrollable topo">
        <div
          className="photo-frame"
          style={{ '--topo-aspect': size.width / size.height, '--topo-zoom': zoom }}
        >
          {onRoute && <div className="topo-route-overlay" {...topoActions(lines, size, onRoute)} />}
          <GuideImage src={photo.src} alt={photo.alt} draggable="false" />
          {lines.length > 0 && <TopoCanvas size={size} lines={lines} />}
        </div>
      </div>
    </dialog>
  );
}

export function ClimbPhoto({
  entryKey,
  photo,
  onRoute,
  onPreview,
  previewRoute,
  onSave,
  onBack,
  fitOnScreen,
  routeNumber,
  relatedLines = [],
}) {
  const frame = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [size, setSize] = useState(() => imageSize(previews.get(photo.src)));
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState(() => (onBack ? (photo.topo?.points ?? []) : null));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  // The image and canvas stay mounted across routes. Drawing state belongs
  // to the individual entry, even when it shares its neighbour's photo.
  const [owner, setOwner] = useState(entryKey);
  if (owner !== entryKey) {
    setOwner(entryKey);
    setDraft(null);
    setMessage('');
    setExpanded(false);
    setFailed(false);
  }
  const editing = draft !== null;
  const isTopo = isTopoPhoto(photo, relatedLines);
  const lines = topoLines(relatedLines, draft ?? photo.topo?.points, routeNumber);
  const displayLines =
    previewRoute && !editing
      ? lines
          .map((line) => ({
            ...line,
            selected: line.climbId === previewRoute,
            muted: line.climbId !== previewRoute,
          }))
          .sort((a, b) => Number(a.selected) - Number(b.selected))
      : lines;
  const note = photo.topo?.note;

  function pointAt(event) {
    const bounds = frame.current.getBoundingClientRect();
    const fraction = (n) => Number(Math.max(0, Math.min(1, n)).toFixed(4));
    return [
      fraction((event.clientX - bounds.left) / bounds.width),
      fraction((event.clientY - bounds.top) / bounds.height),
    ];
  }

  function addPoint(event) {
    if (!editing || saving || draft.length >= 512 || event.target !== event.currentTarget) return;
    setDraft([...draft, pointAt(event)]);
  }

  async function save() {
    setSaving(true);
    setMessage('');
    try {
      await onSave(photo.src, draft);
      setDraft(null);
      setMessage(savedMessage);
    } catch (error) {
      setMessage(error.message || 'Could not save the topo. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <figure className="climb-photo">
      {failed ? (
        <figcaption role="status">
          {navigator.onLine
            ? 'Photo unavailable.'
            : 'Photo unavailable offline. Save this crag in Downloads when connected.'}
        </figcaption>
      ) : (
        <>
          <div
            ref={frame}
            className={fitOnScreen ? 'photo-frame topo-fit-frame' : 'photo-frame'}
            style={
              size && fitOnScreen
                ? { '--topo-aspect': size.width / size.height, aspectRatio: size.width / size.height }
                : undefined
            }
          >
            <GuideImage
              src={photo.src}
              alt={photo.alt}
              loading={fitOnScreen ? 'eager' : 'lazy'}
              draggable="false"
              onError={() => setFailed(true)}
              onLoad={(event) => {
                setSize(imageSize(event.currentTarget));
              }}
            />
            {size && <TopoCanvas size={size} lines={displayLines} editing={editing} />}
            {size && isTopo && !editing && (
              <button
                className="topo-photo-trigger"
                type="button"
                aria-label="Expand topo"
                title="Expand topo"
                {...topoActions(lines, size, onRoute, () => setExpanded(true), onPreview)}
              />
            )}
            {size && editing && (
              <div className="topo-hit-area" onClick={addPoint}>
                {draft.map(([x, y], i) => (
                  <button
                    key={i}
                    type="button"
                    className="topo-handle"
                    aria-label={'Point ' + (i + 1)}
                    title="Drag to move, double-click to delete"
                    style={{ left: x * 100 + '%', top: y * 100 + '%' }}
                    onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                    onPointerMove={(event) => {
                      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                      const point = pointAt(event);
                      setDraft((previous) => previous.map((p, index) => (index === i ? point : p)));
                    }}
                    onDoubleClick={() => setDraft(draft.filter((_, index) => index !== i))}
                  />
                ))}
              </div>
            )}
          </div>
          {!onBack && !isTopo && photo.caption && <figcaption>{photo.caption}</figcaption>}
          {size && onSave && (
            <div className="topo-actions">
              {onBack ? (
                <button type="button" disabled={saving} onClick={onBack}>
                  Change photo
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setMessage('');
                    setDraft(editing ? null : (photo.topo?.points ?? []));
                  }}
                >
                  {editing ? 'Cancel' : photo.topo?.points?.length ? 'Edit line' : 'Draw line'}
                </button>
              )}
              {editing && photo.topo && (
                <button type="button" disabled={saving} onClick={() => setDraft([])}>
                  Redraw
                </button>
              )}
              {editing && (
                <button
                  type="button"
                  disabled={saving || !draft.length}
                  onClick={() => setDraft(draft.slice(0, -1))}
                >
                  Undo point
                </button>
              )}
              {editing && (
                <button type="button" disabled={saving || draft.length < 2} onClick={() => save()}>
                  {saving ? 'Saving…' : 'Save topo'}
                </button>
              )}
            </div>
          )}
          {!editing && note && <p className="topo-note">{note}</p>}
          {editing && (
            <div className="topo-editor">
              <p>Click from start to finish. Drag a point to move it or double-click to remove it.</p>
            </div>
          )}
          {message && (
            <p className="topo-note" role="status">
              {message}
            </p>
          )}
          {expanded && (
            <TopoViewer
              photo={photo}
              size={size}
              lines={lines}
              onRoute={onRoute}
              onClose={() => setExpanded(false)}
            />
          )}
        </>
      )}
    </figure>
  );
}

export default function ClimbPhotos({
  entryKey,
  title,
  photos,
  onRoute,
  onPreview,
  previewRoute,
  onSave,
  id,
  newlySavedPhoto,
  routeNumber,
  sharedLines,
  fitOnScreen = false,
}) {
  if (!photos?.length) return null;
  return (
    <section className="climb-photos" id={id} aria-label={title}>
      <div className="photo-section-heading">
        <h2>{title}</h2>
      </div>
      {newlySavedPhoto && <p role="status">{savedMessage}</p>}
      {photos.map((photo) => (
        <ClimbPhoto
          key={photo.src}
          entryKey={entryKey}
          photo={photo}
          onRoute={onRoute}
          onPreview={onPreview}
          previewRoute={previewRoute}
          onSave={onSave}
          fitOnScreen={fitOnScreen}
          routeNumber={routeNumber}
          relatedLines={sharedLines?.get(photo.src)}
        />
      ))}
    </section>
  );
}
