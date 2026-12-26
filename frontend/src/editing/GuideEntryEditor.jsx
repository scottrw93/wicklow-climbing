import RemoveButton from './RemoveButton.jsx';
import { useState } from 'react';
import PhotoDrop, { PendingImage } from '../photos/PhotoDrop.jsx';
import { storePhotos } from './draftPhotos.js';
import { uploadRoot } from './uploads.js';
import GuideImage from '../photos/GuideImage.tsx';
import { InlineEditor, Pencil } from './QuickEdit.jsx';
import OrderList from './OrderList.jsx';

function fields(photo = {}) {
  const { src = '', alt = '', caption = '', isTopo = false } = photo;
  return { src, alt, caption, isTopo };
}

function PhotoFields({ photo }) {
  return (
    <>
      {photo.blob ? (
        <PendingImage blob={photo.blob} />
      ) : photo.src.startsWith(uploadRoot) ? (
        <GuideImage className="draft-preview" src={photo.src} alt={photo.alt} />
      ) : (
        <label>
          Image path or URL
          <input
            name="src"
            defaultValue={photo.src}
            required
            maxLength={2048}
            placeholder="/photos/example.webp"
          />
        </label>
      )}
      <label>
        Alt text
        <input name="alt" required maxLength={300} defaultValue={photo.alt} />
      </label>
      <label>
        Caption
        <input aria-label="Caption" name="caption" maxLength={1000} defaultValue={photo.caption} />
      </label>
      <label className="photo-topo-option">
        <input name="isTopo" type="checkbox" defaultChecked={photo.isTopo} /> Photo has printed topo markings
      </label>
    </>
  );
}

export function PhotoDetails({ entry, save }) {
  const photos = entry.photos ?? [];
  if (!photos.length) return null;
  const update = (list) => save({ photos: list.map(fields) });
  function remove(photo, index) {
    const warning = photo.topo ? ' Its drawn line will also be removed.' : '';
    if (
      confirm(
        'Remove photo ' + (index + 1) + ' from ' + entry.name + '?' + warning + ' Other uses are unchanged.',
      )
    ) {
      try {
        update(photos.filter((_, i) => i !== index));
      } catch (error) {
        alert(error.message);
      }
    }
  }
  return (
    <section className="photo-details" aria-label="Photo details">
      <h2>Photo details</h2>
      <OrderList
        items={photos}
        label="Photos"
        onOrder={update}
        actions={(photo, i) => (
          <RemoveButton label={'Remove photo ' + (i + 1)} onRemove={() => remove(photo, i)} />
        )}
      >
        {photos.map((photo, i) => (
          <InlineEditor
            key={photo.src}
            label={'photo ' + (i + 1)}
            preview={
              <>
                <span>
                  Photo {i + 1}
                  {photo.topo ? ' · Topo' : ''}
                </span>
                <Pencil />
                <span className="quick-value">
                  <GuideImage src={photo.src} alt="" loading="lazy" />
                  <span>
                    {photo.alt}
                    <small>{photo.caption || 'Add caption'}</small>
                  </span>
                </span>
              </>
            }
            save={(data) =>
              update(
                photos.map((original, index) =>
                  index === i ? { ...photo, ...data, isTopo: !!data.isTopo } : original,
                ),
              )
            }
          >
            <PhotoFields photo={photo} />
          </InlineEditor>
        ))}
      </OrderList>
    </section>
  );
}

export default function GuideEntryEditor({ entry, crag, onSave }) {
  const [rows, setRows] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  if (!rows)
    return (
      <button
        type="button"
        className="section-add add-photos"
        onClick={() => {
          setError('');
          setRows([]);
        }}
      >
        Add photos
      </button>
    );
  const existing = (entry.photos ?? []).map(fields);
  const used = new Set([...existing, ...rows].map((photo) => photo.src));
  const available = new Map();
  for (const item of [
    crag,
    ...crag.sectors.flatMap((group) => [group, ...group.climbs, ...(group.rocks ?? [])]),
  ]) {
    for (const photo of item.photos ?? []) if (!used.has(photo.src)) available.set(photo.src, photo);
  }
  function add(photos) {
    const fresh = [];
    for (const photo of photos) {
      if (photo.src && used.has(photo.src)) continue;
      used.add(photo.src);
      fresh.push({ ...fields(), ...photo, key: crypto.randomUUID() });
    }
    if (!fresh.length) throw new Error('Already added to this entry.');
    setRows([...rows, ...fresh]);
  }
  async function submit(event) {
    event.preventDefault();
    if (processing) return;
    const updated = [...event.currentTarget.querySelectorAll('fieldset[data-photo]')].map((el, i) => ({
      src: el.elements.src?.value ?? rows[i].src,
      alt: el.elements.alt.value,
      caption: el.elements.caption.value,
      isTopo: el.elements.isTopo.checked,
    }));
    setProcessing(true);
    try {
      await storePhotos(rows.filter((row) => row.blob));
      onSave({ photos: [...existing, ...updated] });
      setRows(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setProcessing(false);
    }
  }
  return (
    <form className="guide-entry-editor" aria-label="Add photos" onSubmit={submit}>
      <fieldset className="entry-fields" disabled={processing}>
        <legend>Photos for {entry.name}</legend>
        <PhotoDrop busy={processing} setBusy={setProcessing} onAdd={add} />
        {available.size > 0 && (
          <details>
            <summary>Reuse a photo from {crag.name}</summary>
            <div className="photo-library">
              {Array.from(available.values(), ({ src, alt, isTopo }) => (
                <button
                  type="button"
                  key={src}
                  title={alt || src}
                  onClick={() => add([{ src, alt, isTopo }])}
                >
                  <GuideImage src={src} loading="lazy" alt={alt || src} />
                </button>
              ))}
            </div>
          </details>
        )}
        {rows.map((row, i) => (
          <fieldset key={row.key} data-photo="">
            <legend>New photo {i + 1}</legend>
            <PhotoFields photo={row} />
            <button type="button" onClick={() => setRows(rows.filter((r) => r !== row))}>
              Remove photo
            </button>
          </fieldset>
        ))}
        <button type="button" onClick={() => add([{}])}>
          Add by URL or path
        </button>
        <div className="entry-edit-controls">
          <button type="submit" disabled={!rows.length}>
            Save changes
          </button>
          <button type="button" onClick={() => setRows(null)}>
            Cancel
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
