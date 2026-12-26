import { InlineEditor, Pencil, QuickText } from './QuickEdit.jsx';
import OrderList from './OrderList.jsx';
import { hasCoordinates } from '../guide/climbMarkers.ts';

import { GradeEditor } from './GradeFields.jsx';

function Location({ item, parking, save }) {
  const label = parking ? 'Parking' : 'Coordinates';
  const position = hasCoordinates(item) ? item.latitude + ', ' + item.longitude : '';
  return (
    <InlineEditor
      label={label}
      empty={!position}
      preview={
        <>
          <span>{label}</span>
          <Pencil />
          <span className="quick-value">
            {position || 'Add ' + label.toLowerCase()}
            {item?.note && <small>{item.note}</small>}
          </span>
        </>
      }
      save={({ coordinates, note }) => {
        const parts = coordinates
          .trim()
          .split(/[,\s]+/)
          .map(Number);
        const [latitude, longitude] = parts;
        if (parts.length !== 2 || !hasCoordinates({ latitude, longitude }))
          throw new Error('Enter latitude, longitude.');
        save(parking ? { latitude, longitude, note: note.trim() } : { latitude, longitude });
      }}
      remove={position ? () => save(null) : undefined}
    >
      <label>
        {label}
        <input name="coordinates" defaultValue={position} placeholder="Latitude, longitude" required />
      </label>
      {parking && (
        <label>
          Parking note
          <textarea
            aria-label="Parking note"
            name="note"
            rows={3}
            defaultValue={item?.note}
            maxLength={1000}
          />
        </label>
      )}
    </InlineEditor>
  );
}

function Note({ item, save, remove }) {
  return (
    <InlineEditor
      label={item?.label ?? 'detail'}
      empty={!item}
      remove={remove}
      save={save}
      preview={
        item ? (
          <>
            <span>{item.label}</span>
            <Pencil />
            <span className="quick-value">
              {item.text}
              {item.url && <small>{item.url}</small>}
            </span>
          </>
        ) : (
          '+ Add detail'
        )
      }
    >
      <label>
        Label
        <input name="label" defaultValue={item?.label} required maxLength={100} />
      </label>
      <label>
        Text
        <textarea aria-label="Text" name="text" defaultValue={item?.text} rows={4} maxLength={6000} />
      </label>
      <label>
        Link
        <input name="url" defaultValue={item?.url} maxLength={2048} />
      </label>
    </InlineEditor>
  );
}

export default function EditableDetails({
  title,
  entry,
  kind,
  crag,
  save,
  saveLocation,
  saveParking,
  place,
}) {
  const notes = entry.details ?? [];
  const saveNotes = (details) => save({ details });
  const field = { entry, save };
  return (
    <section className="edit-information" aria-label={title}>
      <h2>{title}</h2>
      {kind === 'climb' && (
        <div className="climb-fields">
          <QuickText {...field} label="Length" field="lengthMetres" type="number" suffix=" m" />
          <QuickText {...field} label="Topo number" field="topoNumber" type="number" required />
          <GradeEditor {...field} changeType />
        </div>
      )}
      <OrderList items={notes} onOrder={saveNotes} label="Additional details">
        {notes.map((item, index) => (
          <Note
            key={item.label + index}
            item={item}
            save={(row) => saveNotes(notes.map((other, i) => (index === i ? row : other)))}
            remove={() => saveNotes(notes.filter((_, i) => i !== index))}
          />
        ))}
      </OrderList>
      <Note save={(row) => saveNotes([...notes, row])} />
      <Location item={entry} save={saveLocation} />
      <button className="section-add" onClick={place}>
        {hasCoordinates(entry) ? 'Move pin' : 'Place on map'}
      </button>
      {(kind === 'crag' || kind === 'sector') && (
        <>
          {kind === 'sector' && <small>Parking is shared across {crag.name}.</small>}
          <Location parking item={crag.parking} save={saveParking} />
        </>
      )}
      <QuickText {...field} label="Location note" field="locationNote" />
    </section>
  );
}
