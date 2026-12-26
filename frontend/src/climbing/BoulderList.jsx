import { useState } from 'react';
import { EditorDialog, Pencil } from '../editing/QuickEdit.jsx';
import { boulderFor, boulderPhotos, editBoulder, canGroup, groupSector } from './boulders.ts';
import { hasCoordinates } from '../guide/climbMarkers.ts';
import GuideImage from '../photos/GuideImage.tsx';
import OrderList from '../editing/OrderList.jsx';

export function BoulderEditor({ crag, sector, rock, initialClimb, close, save, saveSectors, place }) {
  const sources = rock || initialClimb ? [] : crag.sectors.filter((item) => canGroup(item, sector));
  const [sourceId, setSourceId] = useState('');
  const source = sources.find((item) => item.id === sourceId);
  const [error, setError] = useState('');
  function update(fields, pickLocation = false) {
    try {
      if (source) saveSectors(groupSector(crag, sector, source, fields.name));
      else {
        const changes = editBoulder(sector, rock, fields);
        save(changes);
        if (pickLocation) place(rock ?? changes.rocks.at(-1));
      }
      close();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <EditorDialog title={rock ? 'Edit boulder' : 'Add boulder'} close={close}>
      <form
        className="guide-entry-editor"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          update(
            { name: data.get('name'), coordinates: data.get('coordinates'), ids: data.getAll('climbs') },
            event.nativeEvent.submitter?.value === 'place',
          );
        }}
      >
        <fieldset className="entry-fields">
          {sources.length > 0 && (
            <label>
              Source
              <select
                value={sourceId}
                onChange={(event) => {
                  setSourceId(event.target.value);
                  setError('');
                }}
              >
                <option value="">Group climbs in this sector</option>
                <optgroup label="Move an existing sector here">
                  {sources.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          )}
          <label>
            Boulder name
            <input
              key={sourceId}
              name="name"
              required
              maxLength={100}
              data-focus
              defaultValue={rock?.name ?? source?.name}
            />
          </label>
          {source ? (
            <p>
              Move all {source.climbs.length} {source.climbs.length === 1 ? 'climb' : 'climbs'}, photos and
              coordinates from <strong>{source.name}</strong> into <strong>{sector.name}</strong>. The old
              sector will disappear from the sector list.
            </p>
          ) : (
            <>
              <label>
                Coordinates (optional)
                <input
                  name="coordinates"
                  placeholder="Latitude, longitude"
                  defaultValue={hasCoordinates(rock) ? rock.latitude + ', ' + rock.longitude : ''}
                />
              </label>
              <strong>Climbs on this boulder</strong>
              <small>
                Choose the problems that share this rock. Selecting a problem moves it from its current
                boulder.
              </small>
              <div className="boulder-members">
                {sector.climbs
                  .filter((item) => item.type === 'Boulder')
                  .map((item) => {
                    const owner = boulderFor(sector, item);
                    return (
                      <label key={item.id}>
                        <input
                          type="checkbox"
                          name="climbs"
                          value={item.id}
                          defaultChecked={
                            initialClimb ? initialClimb.id === item.id : !!rock && owner === rock
                          }
                        />
                        {item.photos?.[0] && <GuideImage src={item.photos[0].src} alt="" />}
                        {item.name} {owner && owner !== rock && <small>{owner.name}</small>}
                      </label>
                    );
                  })}
              </div>
            </>
          )}
          <div className="entry-edit-controls">
            <button type="submit">{source ? 'Move into sector' : 'Save boulder'}</button>
            {!source && (
              <button type="submit" value="place">
                Save &amp; place on map
              </button>
            )}
            <button type="button" onClick={close}>
              Cancel
            </button>
            {rock && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('Remove this grouping and keep all climbs in the sector?')) update(null);
                }}
              >
                Ungroup
              </button>
            )}
          </div>
          {error && <span role="alert">{error}</span>}
        </fieldset>
      </form>
    </EditorDialog>
  );
}

export function BoulderList({
  sector,
  items,
  face,
  choose,
  edit,
  place,
  add,
  remove,
  reorder,
  transfer,
  children,
}) {
  return [...sector.rocks, null].map((rock) => {
    const routes = items.filter((item) => (rock ? item.rockId === rock.id : !item.rockId));
    if (!routes.length && (!rock || !edit)) return null;
    const photos = rock ? boulderPhotos(sector, rock) : [];
    const active = photos.some((photo) => photo.src === face?.src);
    const title = rock?.name ?? 'Other climbs';
    return (
      <section
        key={rock?.id ?? ''}
        className="boulder-group"
        data-drop-group={edit && rock ? rock.id : undefined}
        aria-label={title}
      >
        <div className="boulder-head">
          <button
            type="button"
            disabled={!photos.length}
            aria-pressed={active}
            onClick={() => choose(photos[0])}
          >
            {photos.length > 0 && <GuideImage src={photos[0].src} alt="" />}
            {title}
          </button>
          {edit && rock && (
            <>
              <button
                type="button"
                aria-label={'Place ' + title + ' on map'}
                title={hasCoordinates(rock) ? 'Move pin on map' : 'Place on map'}
                onClick={() => place(rock)}
              >
                <svg
                  width="17"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" fill={hasCoordinates(rock) ? 'currentColor' : 'none'} />
                </svg>
              </button>
              <button aria-label={'Edit boulder ' + title} onClick={() => edit(rock)}>
                <Pencil />
              </button>
              <button aria-label={'Add climb to ' + title} onClick={() => add(rock)}>
                + Climb
              </button>
            </>
          )}
        </div>
        {edit && !routes.length && <small className="boulder-empty">Drop a climb here</small>}
        <OrderList
          items={routes}
          onTransfer={transfer}
          label={title}
          className="cards"
          actions={remove}
          onOrder={
            reorder &&
            ((ordered) => {
              let i = 0;
              reorder(sector.climbs.map((item) => (routes.includes(item) ? ordered[i++] : item)));
            })
          }
        >
          {routes.map(children)}
        </OrderList>
      </section>
    );
  });
}
