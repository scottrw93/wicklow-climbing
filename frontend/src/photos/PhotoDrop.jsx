import React, { useRef, useState } from 'react';
import { compressPhoto } from '../editing/draftPhotos.js';
import { maxPhotos } from '../editing/uploads.js';

export function PendingImage({ blob }) {
  const image = useRef(null);
  React.useEffect(() => {
    const url = URL.createObjectURL(blob);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <img ref={image} alt="New photo preview" className="draft-preview" />;
}

export default function PhotoDrop({ onAdd, busy, setBusy, single = false }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [message, setMessage] = useState('');
  async function add(files) {
    if (!files.length || busy) return;
    if (single && files.length > 1) return setMessage('Choose one photo to draw on.');
    if (files.length > maxPhotos) return setMessage('Choose up to four photos.');
    setBusy(true);
    try {
      const photos = [];
      for (const file of files) {
        setMessage('Preparing photo ' + (photos.length + 1) + ' of ' + files.length + '…');
        photos.push(await compressPhoto(file));
      }
      onAdd(photos);
      if (!single) setMessage('Add alt text below, then save changes to keep the photos in this browser.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple={!single}
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          add([...event.target.files]);
          event.target.value = '';
        }}
      />
      <button
        className="photo-drop"
        type="button"
        data-over={over}
        disabled={busy}
        onClick={() => input.current.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          add([...event.dataTransfer.files]);
        }}
      >
        <strong>{single ? 'Choose a photo or drop it here' : 'Choose photos or drop them here'}</strong>
        <small>JPEG, PNG or WebP · 30 MiB each · Up to four per submission</small>
      </button>
      {message && <small role="status">{message}</small>}
    </>
  );
}
