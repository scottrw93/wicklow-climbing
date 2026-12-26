import RemoveButton from './RemoveButton.jsx';
import React, { useState } from 'react';
import { linkTo } from './GuideNavigation.jsx';

export default function EntryTools({ guide, crag, sector, climb, rock, save, go, row = false }) {
  const [error, setError] = useState('');
  const entry = climb ?? rock ?? sector ?? crag;
  const kind = climb ? 'climb' : rock ? 'boulder' : sector ? 'sector' : 'crag';
  const path = [crag?.id, sector?.id].filter(Boolean);
  const collection = rock ? 'rocks' : kind + 's';
  const owner = climb || rock ? sector : sector ? crag : guide;
  const list = owner[collection];
  const index = list.indexOf(entry);
  const up = path.slice(0, climb || rock ? 2 : sector ? 1 : 0);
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
      if (!row && action === 'remove') go(linkTo(...up));
      if (action === 'move') go(linkTo(...destination, ...(rock ? ['rock'] : []), item.id));
    } catch (e) { if (row) alert(e.message); else setError(e.message); }
  }
  if (row) return <RemoveButton label={'Remove ' + kind + ' ' + entry.name} onRemove={() => change('remove')} />;
  const destinations = climb || rock ? guide.crags.flatMap(area => area.sectors.map(group => ({
    path: [area.id, group.id], label: area.name + ' / ' + group.name
  }))) : sector ? guide.crags.map(area => ({ path: [area.id], label: area.name })) : [];
  return <section className="entry-tools" aria-label="Guide editing">
    <details>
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
    </details>
  </section>;
}
