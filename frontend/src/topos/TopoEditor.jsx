import { useEffect, useState } from 'react';
import { orderedTopoPhotos, boulderLabels } from '../climbing/boulders.ts';
import { ClimbPhoto } from './ClimbPhotos.jsx';
import GuideImage from '../photos/GuideImage.tsx';
import { EditorDialog } from '../editing/QuickEdit.jsx';
import PhotoDrop from '../photos/PhotoDrop.jsx';
import { storePhotos } from '../editing/draftPhotos.js';
import { sharedTopoLines } from './topoGeometry.js';

export default function TopoEditor({ sector, crag, climb, close, save }) {
  const [selected, setSelected] = useState(climb.photos?.[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const [alt, setAlt] = useState('');
  const labels = boulderLabels(sector);
  const photos = new Map();
  for (const source of [climb, sector, ...sector.climbs]) {
    for (const photo of source?.photos ?? []) {
      if (!photos.has(photo.src)) photos.set(photo.src, photo);
    }
  }
  useEffect(() => {
    if (!selected?.blob) return;
    const url = URL.createObjectURL(selected.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);

  function back() {
    setSelected(null);
    setPreview('');
  }
  async function finish(src, points) {
    if (selected.blob && !alt.trim()) throw new Error('Describe the photo before saving.');
    if (selected.blob) await storePhotos([selected]);
    save({ ...selected, alt: selected.blob ? alt.trim() : selected.alt }, points);
    close();
  }
  const own = climb.photos?.find((photo) => photo.src === selected?.src);
  return (
    <EditorDialog
      title={selected ? 'Draw topo · ' + climb.name : 'Choose topo image'}
      close={close}
      className={selected ? 'draw-dialog' : 'photo-dialog'}
    >
      {!selected ? (
        <>
          <p>
            Choose a face for <strong>{climb.name}</strong> or drop a new photo below.
          </p>
          <PhotoDrop
            single
            busy={busy}
            setBusy={setBusy}
            onAdd={([photo]) => {
              setAlt('Rock face at ' + climb.name);
              setSelected(photos.get(photo.src) ?? photo);
            }}
          />
          <div className="topo-choices">
            {orderedTopoPhotos([...photos.values()], labels).map((photo) => (
              <button key={photo.src} disabled={busy} onClick={() => setSelected(photo)}>
                <GuideImage src={photo.src} alt="" />
                <span>{labels.get(photo.src) ?? photo.alt}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          {selected.blob && (
            <label>
              Photo description
              <input value={alt} maxLength={300} onChange={(event) => setAlt(event.target.value)} />
            </label>
          )}
          {(!selected.blob || preview) && (
            <ClimbPhoto
              photo={own ?? { src: preview || selected.src, alt: selected.alt ?? alt }}
              onSave={finish}
              onBack={back}
              fitOnScreen
              routeNumber={climb.topoNumber}
              relatedLines={sharedTopoLines(crag, climb).get(selected.src)}
            />
          )}
        </>
      )}
    </EditorDialog>
  );
}
