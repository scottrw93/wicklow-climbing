import React, { useRef, useState } from 'react';

const commonFields = [
  { key: 'name', label: 'Name', required: true, maxLength: 100 },
  { key: 'description', label: 'Description', kind: 'textarea', maxLength: 6000 },
];
const climbFields = [
  { key: 'grade', label: 'Grade', required: true, maxLength: 100 },
  { key: 'gradeSystem', label: 'Grade system', required: true, maxLength: 100 },
  { key: 'type', label: 'Climb type', options: ['Boulder', 'Sport', 'Trad'] },
  { key: 'feature', label: 'Rock or feature', required: true, maxLength: 100 },
  { key: 'start', label: 'Start', kind: 'textarea', maxLength: 6000 },
  { key: 'line', label: 'Line', kind: 'textarea', maxLength: 6000 },
  { key: 'lengthMetres', label: 'Length in metres', kind: 'number', step: 'any' },
  { key: 'topoNumber', label: 'Topo number', kind: 'number', step: 1 },
  { key: 'locationNote', label: 'Location note', kind: 'textarea', maxLength: 6000 },
];

const blankRows = {
  details: { label: '', text: '', url: '' },
  photos: { src: '', alt: '', caption: '', isTopo: false },
};

function initialValues(entry, fields) {
  return {
    ...Object.fromEntries(fields.map(({ key }) => [key, String(entry[key] ?? '')])),
    details: (entry.details ?? []).map(({ label, text, url }) => ({ label, text: text ?? '', url: url ?? '' })),
    photos: (entry.photos ?? []).map(({ src, alt, caption, isTopo }) =>
      ({ src, alt: alt ?? '', caption: caption ?? '', isTopo: Boolean(isTopo) })),
  };
}

function EntryField({ field, value, onChange }) {
  const { label, kind, required, maxLength, step, options } = field;
  const input = { value, onChange: event => onChange(event.target.value), required };
  return (
    <label>{label}
      {options ? <select {...input} required>
        <option value="">Choose a type</option>
        {options.map(option => <option key={option}>{option}</option>)}
      </select> : kind === 'textarea' ? <textarea {...input} maxLength={maxLength} rows={3} />
        : <input {...input} type={kind ?? 'text'} step={step} maxLength={maxLength} />}
    </label>
  );
}

export default function GuideEntryEditor({ entry, kind, onSave }) {
  const fields = kind === 'climb' ? [...commonFields, ...climbFields] : commonFields;
  const initial = useRef(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function begin() {
    initial.current = initialValues(entry, fields);
    if (kind === 'crag') {
      const parking = entry.parking;
      initial.current.parking = parking ? `${parking.latitude}, ${parking.longitude}` : '';
      initial.current.parkingNote = parking?.note ?? '';
    }
    setDraft(initial.current);
    setError('');
    setSaved(false);
  }

  function setField(key, value) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  function updateRow(key, index, field, value) {
    setDraft(previous => ({ ...previous, [key]: previous[key].map((row, rowIndex) =>
      rowIndex === index ? { ...row, [field]: value } : row) }));
  }

  function removeRow(key, index) {
    setDraft(previous => ({ ...previous, [key]: previous[key].filter((_, rowIndex) => rowIndex !== index) }));
  }

  function addRow(key) {
    setDraft(previous => ({ ...previous, [key]: [...previous[key], blankRows[key]] }));
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) =>
      JSON.stringify(value) !== JSON.stringify(initial.current[key])));
    for (const { key, kind } of fields) {
      if (kind === 'number' && key in changes) changes[key] = changes[key] === '' ? null : Number(changes[key]);
    }
    if ('parking' in changes || 'parkingNote' in changes) {
      const location = draft.parking.trim();
      const note = draft.parkingNote.trim();
      const parts = location.split(',').map(part => part.trim());
      if ((location || note) && (parts.length !== 2 || parts.some(part => !part || !Number.isFinite(Number(part)))
        || Math.abs(Number(parts[0])) > 90 || Math.abs(Number(parts[1])) > 180)) {
        setError('Enter parking as latitude, longitude or clear both parking fields.');
        return;
      }
      changes.parking = location ? { latitude: Number(parts[0]), longitude: Number(parts[1]), note } : null;
      delete changes.parkingNote;
    }
    if (!Object.keys(changes).length) {
      setDraft(null);
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(changes);
      setDraft(null);
      setSaved(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (!draft) return (
    <div className="entry-edit-controls">
      <button type="button" onClick={begin}>Edit {kind} details</button>
      {saved && <span role="status">Details saved.</span>}
    </div>
  );

  return (
    <form className="guide-entry-editor" aria-label={`Edit ${kind} details`} onSubmit={save}>
      <fieldset className="entry-fields" disabled={saving}>
        <legend>Edit {kind} details</legend>
        {fields.map(field => <EntryField key={field.key} field={field} value={draft[field.key]}
          onChange={value => setField(field.key, value)} />)}

        {kind === 'crag' && <fieldset>
          <legend>Parking</legend>
          <label>Parking coordinates<input placeholder="Latitude, longitude" value={draft.parking}
            onChange={event => setField('parking', event.target.value)} /></label>
          <label>Parking note<textarea rows={2} maxLength={1000} value={draft.parkingNote}
            onChange={event => setField('parkingNote', event.target.value)} /></label>
        </fieldset>}
        <h2>Additional details</h2>
        {draft.details.map((row, index) => (
          <fieldset key={index}>
            <legend>Detail {index + 1}</legend>
            <label>Label<input value={row.label} required maxLength={100}
              onChange={event => updateRow('details', index, 'label', event.target.value)} /></label>
            <label>Text<textarea value={row.text} rows={3} maxLength={6000}
              onChange={event => updateRow('details', index, 'text', event.target.value)} /></label>
            <label>Link<input value={row.url} maxLength={2048}
              onChange={event => updateRow('details', index, 'url', event.target.value)} /></label>
            <button type="button" onClick={() => removeRow('details', index)}>Remove detail</button>
          </fieldset>
        ))}
        <button type="button" onClick={() => addRow('details')}>Add detail</button>

        <h2>Photos</h2>
        {draft.photos.map((photo, index) => (
          <fieldset key={index}>
            <legend>Photo {index + 1}</legend>
            <label>Image path or URL<input value={photo.src} required maxLength={2048} placeholder="/photos/example.webp"
              onChange={event => updateRow('photos', index, 'src', event.target.value)} /></label>
            <label>Alt text<input value={photo.alt} required maxLength={300}
              onChange={event => updateRow('photos', index, 'alt', event.target.value)} /></label>
            <label>Caption<input value={photo.caption} maxLength={1000}
              onChange={event => updateRow('photos', index, 'caption', event.target.value)} /></label>
            <label className="photo-topo-option"><input type="checkbox" checked={photo.isTopo}
              onChange={event => updateRow('photos', index, 'isTopo', event.target.checked)} /> Photo has printed topo markings</label>
            <button type="button" onClick={() => removeRow('photos', index)}>Remove photo</button>
          </fieldset>
        ))}
        <button type="button" onClick={() => addRow('photos')}>Add photo</button>

        <div className="entry-edit-controls">
          <button type="submit">{saving ? 'Saving…' : 'Save changes'}</button>
          <button type="button" onClick={() => setDraft(null)}>Cancel</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}
