import { orderedTopoPhotos, boulderLabels, boulderPhotos } from '../climbing/boulders.ts';
import { GradeFields } from './GradeFields.jsx';
import { useState } from 'react';
import { newEntry, positionClimb } from './guideDraft.js';
import { linkTo } from '../navigation/GuideNavigation.jsx';
import { hasCoordinates } from '../guide/climbMarkers.ts';
import GuideImage from '../photos/GuideImage.tsx';
import { faceLabel, sharedTopoLines } from '../topos/topoGeometry.js';
import { EditorDialog } from './QuickEdit.jsx';

function TopoPicker({ sector, photos, currentFace, area }) {
  const labels = boulderLabels(sector);
  const lines = sharedTopoLines(area);
  const initial = photos.find((photo) => photo.src === currentFace?.src);
  return (
    <fieldset className="climb-image-picker">
      <legend>Topo image</legend>
      <div className="face-options">
        {orderedTopoPhotos(photos, labels).map((photo, i) => {
          const { label, range } = faceLabel(photo, i, lines.get(photo.src));
          return (
            <label key={photo.src}>
              <GuideImage src={photo.src} alt="" />
              <input type="radio" name="image" value={photo.src} defaultChecked={photo === initial} />
              <span>
                {labels.get(photo.src) ?? label}
                {range && <small>Routes {range}</small>}
              </span>
            </label>
          );
        })}
      </div>
      <label>
        <input type="radio" name="image" value="" defaultChecked={!initial} />
        <span>Choose or upload when drawing</span>
      </label>
      <small>
        Only “Create &amp; draw topo” opens the drawing tool. Other options save the climb without a line.
      </small>
    </fieldset>
  );
}

function CreateEntry({ kind, parent, create, cancel, notice, currentFace, area, rock }) {
  const [error, setError] = useState('');
  const routes = parent.climbs ?? [];
  const [rockId, setRockId] = useState(rock?.id ?? '');
  const selectedRock = parent.rocks?.find((item) => item.id === rockId);
  const photos = selectedRock ? boulderPhotos(parent, selectedRock) : (parent.photos ?? []);
  const selectedFace = selectedRock
    ? (photos.find((photo) => photo.src === currentFace?.src) ?? photos[0])
    : currentFace;
  const nextNumber = routes.length + 1;
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (selectedRock && fields.type !== 'Boulder')
        throw new Error('Only boulder problems can be linked to a boulder.');
      if (fields.technical) fields.grade += ' ' + fields.technical;
      const siblings = parent[kind + 's'];
      const item = newEntry(
        kind,
        { ...fields, photo: photos.find((photo) => photo.src === fields.image) },
        siblings,
      );
      if (fields.coordinates?.trim()) {
        const parts = fields.coordinates
          .trim()
          .split(/[,\s]+/)
          .map(Number);
        const [latitude, longitude] = parts;
        if (parts.length !== 2 || !hasCoordinates({ latitude, longitude }))
          throw new Error('Enter latitude, longitude or leave blank to use the map.');
        Object.assign(item, { latitude, longitude });
      }
      create(item, event.nativeEvent.submitter?.value);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <form className="guide-entry-editor create-entry" onSubmit={submit}>
      <fieldset className="entry-fields">
        {notice && <small role="status">{notice}</small>}
        <label>
          Name
          <input name="name" data-focus autoFocus required maxLength={100} />
        </label>
        {kind === 'climb' ? (
          <>
            {!!parent.rocks?.length && (
              <label>
                Boulder
                <select name="rockId" value={rockId} onChange={(event) => setRockId(event.target.value)}>
                  <option value="">No boulder</option>
                  {parent.rocks.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="coordinate-fields" key={parent.id}>
              <GradeFields
                key={rockId}
                initialType={
                  selectedRock || parent.rocks?.length ? 'Boulder' : (routes.at(-1)?.type ?? 'Trad')
                }
              />
              <label>
                Length (m)
                <input name="lengthMetres" type="number" step="any" min="0.01" />
              </label>
              <label>
                Topo number
                <input
                  name="topoNumber"
                  type="number"
                  min="1"
                  max={nextNumber}
                  required
                  defaultValue={nextNumber}
                />
              </label>
            </div>
            <label>
              Start
              <textarea name="start" required rows={2} maxLength={6000} />
            </label>
          </>
        ) : (
          <label>
            Description
            <textarea name="description" rows={3} maxLength={6000} />
          </label>
        )}
        <label>
          Coordinates (optional)
          <input name="coordinates" placeholder="Paste latitude, longitude or place on map later" />
        </label>
        <small>Leave blank to place the pin on the map after creation.</small>
        <div className="entry-edit-controls">
          <button type="submit">Create {kind}</button>
          {kind === 'climb' && (
            <button type="submit" value="draw">
              Create &amp; draw topo
            </button>
          )}
          <button type="submit" value="another">
            Save &amp; add another
          </button>
          {kind !== 'climb' && (
            <button type="button" onClick={cancel}>
              Cancel
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </fieldset>
      {kind === 'climb' && (
        <TopoPicker sector={parent} key={rockId} photos={photos} currentFace={selectedFace} area={area} />
      )}
    </form>
  );
}

export default function CreateDialog({
  rock,
  currentFace,
  initialKind,
  guide,
  crag,
  sector,
  save,
  go,
  close,
}) {
  const [kind, setKind] = useState(initialKind);
  const [areaId, setAreaId] = useState(crag?.id ?? guide.crags[0]?.id);
  const [groupId, setGroupId] = useState(sector?.id);
  const [notice, setNotice] = useState('');
  const area = guide.crags.find((item) => item.id === areaId);
  const group = area?.sectors.find((item) => item.id === groupId) ?? area?.sectors[0];
  const inSector = kind === 'climb';
  const parent = inSector ? group : kind === 'sector' ? area : guide;
  function create(item, action) {
    const next = structuredClone(guide);
    const target = next.crags.find((item) => item.id === areaId);
    const container = inSector
      ? target.sectors.find((item) => item.id === group.id)
      : kind === 'sector'
        ? target
        : next;
    if (inSector) container.climbs = positionClimb(container.climbs, item, item.topoNumber);
    else container[kind + 's'].push(item);
    save(next);
    if (action === 'another') {
      setNotice(item.name + ' saved to draft. Add another ' + kind + ' below.');
      return;
    }
    const path = kind === 'crag' ? [] : inSector ? [area.id, group.id] : [area.id];
    close();
    go(
      linkTo(...path, item.id),
      action !== 'draw' && !item.rockId && !hasCoordinates(item),
      action === 'draw',
    );
  }
  return (
    <EditorDialog title={'New ' + kind} close={close} className="create-dialog">
      <div className="kind-picker">
        {['crag', 'sector', 'climb'].map((value) => (
          <button
            key={value}
            aria-pressed={kind === value}
            onClick={() => {
              setKind(value);
              setNotice('');
            }}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="guide-entry-editor parent-picker">
        {kind !== 'crag' && area && (
          <label>
            Crag
            <select
              value={areaId}
              onChange={(event) => {
                setAreaId(event.target.value);
                setGroupId(null);
                setNotice('');
              }}
            >
              {guide.crags.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {inSector && group && (
          <label>
            Sector
            <select
              value={group.id}
              onChange={(event) => {
                setGroupId(event.target.value);
                setNotice('');
              }}
            >
              {area.sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {parent ? (
        <CreateEntry
          key={[kind, areaId, parent.id, notice].join('/')}
          rock={inSector && group === sector ? rock : null}
          kind={kind}
          parent={parent}
          area={area}
          currentFace={group === sector ? currentFace : null}
          create={create}
          cancel={close}
          notice={notice}
        />
      ) : (
        <p>{area ? 'Add a sector to this crag first.' : 'Add a crag first.'}</p>
      )}
    </EditorDialog>
  );
}
