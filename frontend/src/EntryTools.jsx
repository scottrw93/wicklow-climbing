import React, { useState } from 'react';
import { newEntry } from './guideDraft.js';
import { linkTo } from './GuideNavigation.jsx';

function CreateEntry({ kind, parent, rock, create, cancel }) {
  const [error, setError] = useState('');
  const routes = parent.climbs ?? [];
  const photos = [...(parent.photos ?? []), ...(rock?.photos ?? [])];
  const nextNumber = Math.max(0, ...routes.map(route => route.topoNumber ?? 0)) + 1;
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const selected = parent.rocks?.find(item => item.id === fields.rockId);
      const siblings = kind === 'boulder' ? parent.rocks ?? [] : parent[kind + 's'];
      const item = newEntry(kind, { ...fields, feature: selected?.name ?? parent.name, photo: photos[fields.image] }, siblings);
      create(item);
    } catch (e) { setError(e.message); }
  }
  return <form className="guide-entry-editor create-entry" onSubmit={submit}>
    <fieldset className="entry-fields">
      <legend>New {kind} in {parent.name}</legend>
      <label>Name<input name="name" autoFocus required maxLength={100} /></label>
      {kind === 'climb' ? <>
        <div className="coordinate-fields">
          <label>Climb type<select name="type" defaultValue={routes.at(-1)?.type ?? 'Trad'}>
            <option>Trad</option><option>Sport</option><option>Boulder</option>
          </select></label>
          <label>Grade<input name="grade" required maxLength={100} /></label>
          <label>Length (m)<input name="lengthMetres" type="number" step="any" min="0.01" /></label>
          <label>Topo number<input name="topoNumber" type="number" min="1" defaultValue={nextNumber} /></label>
        </div>
        {!!parent.rocks?.length && <label>Boulder or cliff<select name="rockId" defaultValue={rock?.id ?? ''}>
          <option value="">Match by location</option>
          {parent.rocks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
        <label>Start<textarea name="start" required rows={2} maxLength={6000} /></label>
        {photos.length > 0 && <label>Sector photo<select name="image" defaultValue="">
          <option value="">Choose later</option>
          {photos.map((photo, i) => <option value={i} key={photo.src}>{i+1}. {photo.alt || photo.src}</option>)}
        </select></label>}
      </> : <label>Description<textarea name="description" rows={3} maxLength={6000} /></label>}
      <small>Next, click the map to place a pin or enter coordinates. You can skip this and add details later.</small>
      <div className="entry-edit-controls"><button type="submit">Create {kind}</button>
        <button type="button" onClick={cancel}>Cancel</button></div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  </form>;
}

export default function EntryTools({ guide, crag, sector, climb, rock, save, go, place, children }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const entry = climb ?? rock ?? sector ?? crag;
  const kind = climb ? 'climb' : rock ? 'boulder' : sector ? 'sector' : 'crag';
  const child = !crag ? 'crag' : !sector ? 'sector' : 'climb';
  const parent = sector ?? crag ?? guide;
  const path = [crag?.id, sector?.id].filter(Boolean);
  function create(item) {
    const next = structuredClone(guide);
    const target = !crag ? next : next.crags[guide.crags.indexOf(crag)];
    const container = sector ? target.sectors[crag.sectors.indexOf(sector)] : target;
    const isRock = adding === 'boulder';
    if (isRock) (container.rocks ??= []).push(item);
    else container[child + 's'].push(item);
    save(next);
    go(linkTo(...path, ...(isRock ? ['rock'] : []), item.id), true);
  }
  if (adding) return <CreateEntry kind={adding} parent={parent} rock={rock} create={create} cancel={() => setAdding(false)} />;

  const collection = rock ? 'rocks' : kind + 's';
  const owner = climb || rock ? sector : sector ? crag : guide;
  const list = owner[collection];
  const index = list.indexOf(entry);
  const up = path.slice(0, climb || rock ? 2 : sector ? 1 : 0);
  const destinations = climb || rock ? guide.crags.flatMap(area => area.sectors.map(group => ({
    path: [area.id, group.id], label: area.name + ' / ' + group.name
  }))) : sector ? guide.crags.map(area => ({ path: [area.id], label: area.name })) : [];
  function change(action, destination = up) {
    try {
      const next = structuredClone(guide);
      function container(ids) {
        const area = next.crags.find(item => item.id === ids[0]);
        return ids.length === 2 ? area.sectors.find(item => item.id === ids[1]) : area ?? next;
      }
      const source = container(up)[collection];
      if (action === 'remove' && !confirm('Remove “' + entry.name + '” and all its contents from your draft?')) return;
      const [item] = source.splice(index, 1);
      if (rock && (action === 'move' || action === 'remove')) {
        const linked = container(up).climbs.filter(route => route.rockId === item.id);
        if (linked.length && !confirm('Keep ' + linked.length + ' linked climb(s) in this sector and unlink them?')) return;
        for (const route of linked) delete route.rockId;
      }
      if (action === 'move') {
        if (climb) delete item.rockId;
        const target = container(destination)[collection] ??= [];
        if (target.some(other => other.id === item.id)) throw new Error('An entry with the same link exists there.');
        target.push(item);
      } else if (action !== 'remove') source.splice(index + action, 0, item);
      save(next);
      setError('');
      if (action === 'remove') go(linkTo(...up));
      if (action === 'move') go(linkTo(...destination, ...(rock ? ['rock'] : []), item.id));
    } catch (e) { setError(e.message); }
  }
  return <section className="entry-tools" aria-label="Guide editing">
    <div className="entry-edit-controls">
      {!climb && <button className="add-entry" onClick={() => setAdding(child)}>+ Add {child}</button>}
      {sector && !climb && !rock && <button onClick={() => setAdding('boulder')}>+ Add boulder</button>}
      {entry && <button onClick={place}>{entry.latitude == null ? 'Place on map' : 'Move pin'}</button>}
    </div>
    {!entry && <details>
      <summary>Edit region</summary>
      <form className="region-editor" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const name = fields.get('name').trim(), country = fields.get('country').trim();
        if (!name || !country) return setError('Enter the region and country.');
        try {
          save({ ...guide, name, country });
          setError('');
          event.currentTarget.closest('details').open = false;
        } catch (e) { setError(e.message); }
      }}>
        <label>Region<input name="name" required maxLength={100} defaultValue={guide.name} /></label>
        <label>Country<input name="country" required maxLength={100} defaultValue={guide.country} /></label>
        <button>Save region</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </details>}
    {children}
    {entry && <details>
      <summary>Organise {kind}</summary>
      <div className="entry-edit-controls">
        <button disabled={index <= 0} onClick={() => change(-1)}>Move up</button>
        <button disabled={index >= list.length - 1} onClick={() => change(1)}>Move down</button>
        <button className="remove-entry" onClick={() => change('remove')}>Remove {kind}</button>
      </div>
      {destinations.length > 1 && <form onSubmit={event => {
        event.preventDefault();
        change('move', event.currentTarget.elements.destination.value.split('/'));
      }}>
        <select required name="destination" aria-label="Move to" defaultValue="">
          <option value="">Choose another {up.length === 1 ? 'crag' : 'sector'}</option>
          {destinations.filter(d => d.path.join('/') !== up.join('/')).map(d =>
            <option key={d.path.join('/')} value={d.path.join('/')}>{d.label}</option>)}
        </select>
        <button>Move</button>
      </form>}
      {error && <p role="alert">{error}</p>}
    </details>}
  </section>;
}
