import { useRef, useState } from 'react';
import { validateBook } from '../../server/validate.js';
import GuideImage from '../photos/GuideImage.tsx';

function photosIn(guide) {
  const options = new Map();
  function visit(entry) {
    for (const photo of entry.photos ?? []) {
      if (photo.src.startsWith('/photos/') && !options.has(photo.src))
        options.set(photo.src, entry.name + ' · ' + (photo.caption || photo.alt));
    }
    for (const key of ['crags', 'sectors', 'rocks', 'climbs']) entry[key]?.forEach(visit);
  }
  visit(guide);
  return options;
}

export default function BookSettings({ guide, save }) {
  const dialog = useRef(null);
  const [values, setValues] = useState(null);
  const [error, setError] = useState('');
  function input(key) {
    return {
      value: values[key] ?? '',
      onChange: (event) => setValues({ ...values, [key]: event.target.value }),
    };
  }
  function submit(event) {
    event.preventDefault();
    const book = Object.fromEntries(
      Object.entries(values)
        .filter(([, v]) => v.trim())
        .map(([k, v]) => [k, v.trim()]),
    );
    try {
      validateBook(book);
    } catch {
      setError('Use an HTTPS website address without a query or # fragment.');
      return;
    }
    try {
      save({ book });
      dialog.current.close();
    } catch (err) {
      setError(err.message);
    }
  }
  const photos = values && photosIn(guide);
  return (
    <>
      <button
        type="button"
        className="book-toggle"
        onClick={() => {
          setValues(guide.book ?? {});
          setError('');
          dialog.current.showModal();
        }}
      >
        Book settings
      </button>
      <dialog
        ref={dialog}
        className="draft-menu book-settings"
        aria-label="Book settings"
        onClose={() => setValues(null)}
      >
        {values && (
          <form onSubmit={submit}>
            <h2>Printed guide</h2>
            <p>These settings go into the guide JSON for the next PDF build.</p>
            <label>
              Book title
              <input maxLength={60} placeholder={guide.name + ' Climbing'} {...input('title')} />
            </label>
            <label>
              Edition
              <input maxLength={24} placeholder="Field proof" {...input('edition')} />
            </label>
            <label>
              Website for QR codes
              <input type="url" placeholder="Leave empty to omit QR codes" {...input('website')} />
            </label>
            {['coverPhoto', 'backPhoto'].map((key, i) => (
              <div className="book-photo" key={key}>
                <label>
                  {i ? 'Back cover' : 'Front cover'}
                  <select {...input(key)}>
                    <option value="">Automatic</option>
                    {values[key] && !photos.has(values[key]) && (
                      <option value={values[key]}>Missing photo — choose another</option>
                    )}
                    {[...photos].map(([src, name]) => (
                      <option value={src} key={src}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                {values[key] && photos.has(values[key]) && (
                  <GuideImage alt={i ? 'Back preview' : 'Front preview'} src={values[key]} />
                )}
              </div>
            ))}
            <label>
              Introduction
              <textarea rows={4} maxLength={4000} {...input('introduction')} />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="draft-actions">
              <button type="button" onClick={() => dialog.current.close()}>
                Cancel
              </button>
              <button type="submit">Save book settings</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
