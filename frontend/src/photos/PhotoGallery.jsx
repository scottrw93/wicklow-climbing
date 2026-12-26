import GuideImage from './GuideImage.tsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './gallery.css';

function Picture({ photo, lazy = false }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="gallery-missing">Photo unavailable</span>
  ) : (
    <GuideImage
      alt={photo.alt || photo.caption || ''}
      src={photo.src}
      loading={lazy ? 'lazy' : 'eager'}
      draggable="false"
      onError={() => setFailed(true)}
    />
  );
}

function Lightbox({ name, photos, initial, close }) {
  const dialog = useRef(null);
  const strip = useRef(null);
  const thumbs = useRef(null);
  const [index, setIndex] = useState(initial);
  const current = photos[index];

  useLayoutEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    const row = strip.current;
    row.scrollLeft = initial * row.clientWidth;
    const onHash = () => modal.close();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [initial]);

  useEffect(() => {
    thumbs.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index]);

  function select(next) {
    if (next < 0 || next >= photos.length) return;
    const row = strip.current;
    row.scrollTo({
      left: next * row.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function onKey(event) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    select(index + step);
  }

  return (
    <dialog className="lightbox" ref={dialog} onClose={close} onKeyDown={onKey} aria-label={name + ' photos'}>
      <div className="lightbox-header">
        <strong>{name}</strong>
        <span>
          {index + 1} / {photos.length}
        </span>
        <button type="button" aria-label="Close photos" onClick={() => dialog.current.close()}>
          ×
        </button>
      </div>
      <div className="lightbox-stage">
        <div
          className="lightbox-strip"
          ref={strip}
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            if (clientWidth)
              setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(scrollLeft / clientWidth))));
          }}
        >
          {photos.map((photo, i) => (
            <div className="lightbox-slide" key={photo.src} aria-hidden={i !== index}>
              <Picture photo={photo} lazy={Math.abs(index - i) > 1} />
            </div>
          ))}
        </div>
        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              className="gallery-prev"
              disabled={!index}
              onClick={() => select(index - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next photo"
              className="gallery-next"
              disabled={index === photos.length - 1}
              onClick={() => select(index + 1)}
            >
              ›
            </button>
          </>
        )}
      </div>
      <div className="lightbox-footer">
        <p aria-live="polite">{current.caption || current.alt}</p>
        {photos.length > 1 && (
          <div ref={thumbs} className="lightbox-thumbs">
            {photos.map((photo, i) => (
              <button
                key={photo.src}
                type="button"
                aria-label={`Show photo ${i + 1}`}
                aria-current={i === index ? 'true' : undefined}
                onClick={() => select(i)}
              >
                <Picture photo={photo} lazy />
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}

export default function PhotoGallery({ name, photos, editor }) {
  const [opened, setOpened] = useState(null);
  if (!photos.length) return editor ?? null;
  return (
    <section className="gallery" aria-label="Photos">
      <div className="gallery-header">
        <h2>Photos</h2>
        {editor}
      </div>
      <div className="gallery-grid" data-count={Math.min(3, photos.length)}>
        {photos.slice(0, 3).map((photo, i) => (
          <button
            type="button"
            key={photo.src}
            aria-label={`Open photo ${i + 1} of ${photos.length}: ${photo.alt || photo.caption || name}`}
            aria-haspopup="dialog"
            onClick={() => setOpened(i)}
          >
            <Picture photo={photo} lazy />
            {i === 0 && (
              <span className="gallery-count">
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  width="17"
                  height="17"
                  aria-hidden="true"
                >
                  <rect x="2" y="3" width="16" height="14" rx="3" />
                  <circle cx="7" cy="8" r="1.5" />
                  <path d="m3 15 5-4 3 2 4-5 3 4" />
                </svg>
                {photos.length}
              </span>
            )}
            {i === 2 && photos.length > 3 && <span className="gallery-more">+{photos.length - 3}</span>}
          </button>
        ))}
      </div>
      {opened !== null && (
        <Lightbox name={name} photos={photos} initial={opened} close={() => setOpened(null)} />
      )}
    </section>
  );
}
