import { InlineEditor, Pencil } from '../editing/QuickEdit.jsx';
import { pathDistance, walkingTime } from './approach.js';

export default function Approach({ entry, save, showPath, drawPath }) {
  const { approachMinutes: minutes, approachPath: path } = entry;
  if (!save && !minutes && !path) return null;
  const time = minutes && walkingTime(minutes);
  return (
    <section className="approach" aria-label="Approach">
      <strong>Approach</strong>
      {save ? (
        <InlineEditor
          label="Walking time"
          empty={!minutes}
          preview={
            <>
              <span>{time || 'Add time'}</span>
              <Pencil />
            </>
          }
          save={({ minutes }) => save({ approachMinutes: Number(minutes) })}
          remove={minutes ? () => save({ approachMinutes: null }) : undefined}
        >
          <label>
            Walking time (minutes)
            <input type="number" min="1" max="1440" name="minutes" required defaultValue={minutes} />
          </label>
        </InlineEditor>
      ) : (
        time && <span>About {time}</span>
      )}
      {path && <span>≈ {pathDistance(path.coordinates)}</span>}
      {save ? (
        <button className="section-add" onClick={drawPath}>
          {path ? 'Edit path' : 'Draw path'}
        </button>
      ) : (
        path && (
          <button className="section-add" onClick={showPath}>
            Show path
          </button>
        )
      )}
    </section>
  );
}
