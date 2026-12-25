import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ClimbPhotos, { isTopoPhoto } from './ClimbPhotos.jsx';
import GuideDetails from './GuideDetails.jsx';
import GuideEntryEditor from './GuideEntryEditor.jsx';
import { climbNumber, rockForClimb } from './climbMarkers.js';
import { sharedTopoLines } from './topoGeometry.js';
import OfflineGuide from './OfflineGuide.jsx';
import './styles.css';

const Terrain = lazy(() => import('./Terrain.jsx'));
const filters = ['All climbs', 'Boulder', 'Sport', 'Trad'];
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const textMatches = (text, query) => (text ?? '').toLowerCase().includes(query);
const linkTo = (...ids) => ids.length ? `#${ids.join('/')}` : '#';

function readSelection() {
  return location.hash.slice(1).split('/');
}

async function saveGuideEdit(path, payload) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not save the edit.');
  return result;
}

function ClimbNavigation({ crag, sector, climb }) {
  const { groups, climbs } = useMemo(() => {
    const groups = crag.sectors.filter(group => group.climbs.length).map(group => ({
      sector: group,
      climbs: group.climbs.map(item => ({ item, sector: group, href: linkTo(crag.id, group.id, item.id) })),
    }));
    return { groups, climbs: groups.flatMap(group => group.climbs) };
  }, [crag]);
  const currentLink = linkTo(crag.id, sector.id, climb.id);
  const index = climbs.findIndex(option => option.href === currentLink);
  const previous = climbs[index - 1];
  const next = climbs[index + 1];
  const previousLink = previous?.href;
  const nextLink = next?.href;

  useEffect(() => {
    function handleArrowKey(event) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const destination = event.key === 'ArrowLeft' ? previousLink : event.key === 'ArrowRight' ? nextLink : null;
      if (!destination) return;
      if (event.target.closest?.('input, select, textarea, [contenteditable], .map-viewport')) return;
      if (document.querySelector('dialog[open], .guide-entry-editor, .topo-editor, .map-toolbar [aria-expanded="true"]')) return;

      event.preventDefault();
      location.hash = destination;
    }

    document.addEventListener('keydown', handleArrowKey);
    return () => document.removeEventListener('keydown', handleArrowKey);
  }, [previousLink, nextLink]);

  useEffect(() => {
    const sidebar = document.querySelector('.sidebar');
    let start;
    function begin(event) {
      start = null;
      if (!matchMedia('(max-width: 720px)').matches || event.touches.length !== 1
        || event.target.closest('dialog, input, select, textarea, .topo-editor, .topo-hit-area, .guide-entry-editor')
        || document.querySelector('.topo-editor, dialog[open]')) return;
      const touch = event.touches[0];
      if (touch.clientX > 20 && touch.clientX < innerWidth - 20) start = touch;
    }
    function finish(event) {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) < 38 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const back = previous?.sector === sector ? previousLink : linkTo(crag.id, sector.id);
      const destination = dx > 0 ? back : nextLink;
      if (!destination) return;
      if (event.cancelable) event.preventDefault();
      location.hash = destination;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sidebar.animate([{ transform: 'translateX(' + (dx > 0 ? '-30px' : '30px') + ')' },
          { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      }
    }
    sidebar.addEventListener('touchstart', begin, { passive: true });
    sidebar.addEventListener('touchend', finish, { passive: false });
    return () => {
      sidebar.removeEventListener('touchstart', begin);
      sidebar.removeEventListener('touchend', finish);
    };
  }, [crag, sector, previous, previousLink, nextLink]);

  if (climbs.length < 2) return null;

  function destinationName(option) {
    return option.sector === sector ? option.item.name : `${option.item.name} in ${option.sector.name}`;
  }

  return (
    <nav className="climb-navigation" aria-label={`Climbs in ${crag.name}`}>
      {previous ? <a href={previousLink} aria-keyshortcuts="ArrowLeft" aria-label={`Previous climb: ${destinationName(previous)}`}>← Prev</a>
        : <span aria-disabled="true">← Prev</span>}
      <select aria-label="Jump to climb" value={currentLink} onChange={event => { location.hash = event.target.value; }}>
        {groups.map(({ sector: group, climbs: options }) => (
          <optgroup key={group.id} label={group.name}>
            {options.map(({ item, href }) => <option key={href} value={href}>{item.name} · {item.grade}</option>)}
          </optgroup>
        ))}
      </select>
      {next ? <a href={nextLink} aria-keyshortcuts="ArrowRight" aria-label={`Next climb: ${destinationName(next)}`}>Next →</a>
        : <span aria-disabled="true">Next →</span>}
    </nav>
  );
}

function App() {
  const [guide, setGuide] = useState(null);
  const [status, setStatus] = useState('loading');
  const [selection, setSelection] = useState(readSelection);
  const [search, setSearch] = useState('');
  const [type, setType] = useState(filters[0]);
  const [grade, setGrade] = useState('');
  const [mobileView, setMobileView] = useState('list');
  const [showClimbMap, setShowClimbMap] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [newTopo, setNewTopo] = useState(null);
  const selectionPath = selection.join('/');

  function loadGuide() {
    setStatus('loading');
    fetch('/api/guide')
      .then(response => {
        if (!response.ok) throw new Error('Guide request failed');
        return response.json();
      })
      .then(data => {
        setGuide(data);
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }

  useEffect(loadGuide, []);
  useEffect(() => {
    fetch('/api/topos').then(response => response.ok ? response.json() : null)
      .then(result => setCanEdit(result?.writable === true)).catch(() => {});
  }, []);
  useEffect(() => {
    const updateSelection = () => {
      const next = readSelection();
      setSelection(next);
      if (next[2] && !next[3]) {
        setMobileView('list');
        window.scrollTo(0, 0);
      }
      setNewTopo(null);
    };
    window.addEventListener('hashchange', updateSelection);
    return () => window.removeEventListener('hashchange', updateSelection);
  }, []);
  const newlySaved = newTopo?.path === selectionPath;
  useEffect(() => {
    if (newlySaved) document.getElementById('entry-topo')?.scrollIntoView({ block: 'nearest' });
  }, [newlySaved, newTopo]);

  const crags = guide?.crags ?? [];
  const crag = crags.find(item => item.id === selection[0]);
  const sector = crag?.sectors.find(item => item.id === selection[1]);
  const selectedRock = selection[2] === 'rock' ? sector?.rocks?.find(item => item.id === selection[3]) : undefined;
  const climb = !selection[3] && sector?.climbs.find(item => item.id === selection[2]);
  const sharedLines = useMemo(() => sharedTopoLines(crag, climb), [crag, climb]);
  const rock = selectedRock || (climb && rockForClimb(climb, sector));
  const rockClimbs = rock ? sector.climbs.filter(item => rockForClimb(item, sector) === rock) : [];
  const allClimbs = crags.flatMap(item => item.sectors.flatMap(group => group.climbs));
  const grades = [...new Set(allClimbs.filter(item => type === filters[0] || item.type === type)
    .map(item => item.grade))].sort();
  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(query || grade || type !== filters[0]);

  function matchingClimbs(area, group) {
    return group.climbs.filter(item =>
      (type === filters[0] || item.type === type)
      && (!grade || item.grade === grade)
      && [area.name, group.name, item.name, item.grade, item.feature].some(value => textMatches(value, query))
    );
  }

  const guideGroups = crags.map(area => ({
    crag: area,
    sectors: area.sectors.map(group => ({ sector: group, climbs: matchingClimbs(area, group) })),
  }));
  const matchingCrags = guideGroups.filter(area => area.sectors.some(group => group.climbs.length)).map(area => area.crag);
  const mapGroups = hasFilters ? guideGroups.map(area => ({
    ...area, sectors: area.sectors.filter(group => group.climbs.length),
  })).filter(area => area.sectors.length) : guideGroups;
  const visibleCount = sector ? matchingClimbs(crag, sector).length
    : crag ? crag.sectors.reduce((sum, group) => sum + matchingClimbs(crag, group).length, 0)
      : guideGroups.reduce((count, area) => count + area.sectors.reduce((total, group) => total + group.climbs.length, 0), 0);

  function navigate(...ids) {
    location.hash = linkTo(...ids);
    setMobileView('list');
  }

  function resetFilters() {
    setSearch('');
    setType(filters[0]);
    setGrade('');
  }

  function goHome() {
    resetFilters();
    setMobileView('list');
  }

  function updateEntry(update, [cragId, sectorId, climbId], rockId) {
    setGuide(previous => ({ ...previous, crags: previous.crags.map(area => {
      if (area.id !== cragId) return area;
      if (!sectorId) return update(area);
      return { ...area, sectors: area.sectors.map(group => {
        if (group.id !== sectorId) return group;
        if (rockId) return { ...group, rocks: group.rocks.map(item => item.id === rockId ? update(item) : item) };
        if (!climbId) return update(group);
        return { ...group, climbs: group.climbs.map(item => item.id === climbId ? update(item) : item) };
      }) };
    }) }));
  }

  const entryIds = [crag?.id, sector?.id, climb?.id].filter(Boolean);
  const entryReference = selectedRock ? { entryIds, rockId: selectedRock.id } : { entryIds };

  async function saveEntry(changes) {
    const saved = await saveGuideEdit('/api/entries', { ...entryReference, changes });
    updateEntry(entry => {
      const updated = { ...entry, ...saved };
      for (const key of Object.keys(saved)) {
        if (saved[key] === null) delete updated[key];
      }
      return updated;
    }, entryIds, selectedRock?.id);
  }

  async function saveTopo(photoSrc, points) {
    const photo = detailEntry.photos.find(item => item.src === photoSrc);
    const result = await saveGuideEdit('/api/topos', { ...entryReference, photoSrc, points });
    updateEntry(entry => ({ ...entry, photos: (entry.photos ?? []).map(photo => photo.src === photoSrc ? { ...photo, topo: result } : photo) }),
      entryIds, selectedRock?.id);
    if (photo && !isTopoPhoto(photo)) setNewTopo({ path: selectionPath, photoSrc });
  }

  async function saveOutline(shape) {
    const result = await saveGuideEdit('/api/outlines', { ...shape, cragId: crag.id, sectorId: sector?.id });
    updateEntry(entry => {
      if (result.outline) return { ...entry, outline: result.outline };
      const rocks = entry.rocks ?? [];
      return { ...entry, rocks: shape.rockId ? rocks.map(rock => rock.id === shape.rockId ? result.rock : rock) : [...rocks, result.rock] };
    }, entryIds);
    return result;
  }

  async function saveLocation(coordinates) {
    const result = await saveGuideEdit('/api/locations', { ...entryReference, ...coordinates });
    updateEntry(({ locationPrecision, locationNote, ...entry }) => ({ ...entry, ...result }), entryIds, selectedRock?.id);
  }

  const detailEntry = climb || selectedRock || sector || crag;
  const kind = climb ? 'climb' : selectedRock ? 'boulder' : sector ? 'sector' : 'crag';
  const informationTitle = { climb: 'Route information', boulder: 'Boulder information', sector: 'Sector information', crag: 'Crag information' }[kind];
  const guideDetails = [...(detailEntry?.details ?? [])];
  if (Number.isFinite(detailEntry?.latitude) && Number.isFinite(detailEntry.longitude)) {
    guideDetails.push({ label: 'Coordinates', text: detailEntry.latitude + ', ' + detailEntry.longitude });
  }
  const details = detailEntry && <GuideDetails title={informationTitle} details={climb?.lengthMetres
    ? [{ label: 'Length', text: `${climb.lengthMetres} m` }, ...guideDetails]
    : guideDetails} />;
  const entryPhotos = detailEntry?.photos ?? [];
  const isEntryTopoPhoto = photo => isTopoPhoto(photo) || sharedLines.has(photo.src);
  const topoPhotos = entryPhotos.filter(isEntryTopoPhoto);
  const onSaveTopo = canEdit ? saveTopo : undefined;
  const topos = <ClimbPhotos key={`topo:${selectionPath}`} id="entry-topo" title="Topo"
    photos={topoPhotos} onSave={onSaveTopo} newlySavedPhoto={newlySaved ? newTopo.photoSrc : undefined}
    fitOnScreen={Boolean(climb && !showClimbMap)} routeNumber={climb?.topoNumber} sharedLines={sharedLines} />;
  const photos = <ClimbPhotos key={`photos:${selectionPath}`} title="Photos"
    photos={entryPhotos.filter(photo => !isEntryTopoPhoto(photo))} onSave={onSaveTopo} routeNumber={climb?.topoNumber} />;
  const entryEditor = canEdit && detailEntry
    ? <GuideEntryEditor key={selectionPath} entry={detailEntry} kind={kind} onSave={saveEntry} /> : null;

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#" onClick={goHome}>
          <span className="brand-icon" aria-hidden="true"><i /><i /></span>
          Wicklow Climbing
        </a>
        {import.meta.env.MODE === 'pages' && <OfflineGuide />}
        <span className="region"><span aria-hidden="true" /> County Wicklow, Ireland</span>
      </header>
      <main className={`workspace mobile-${mobileView} ${climb ? (showClimbMap ? 'climb-with-map' : 'climb-focus') : ''}`}>
        <aside className={canEdit ? 'sidebar' : 'sidebar reader'} aria-label="Climbing guide">
          <nav className="breadcrumbs" aria-label="Guide location">
            {crag ? <a href="#" onClick={goHome}>Wicklow</a> : <span>Wicklow</span>}
            {crag && <><b aria-hidden="true">/</b>{sector ? <a href={linkTo(crag.id)}>{crag.name}</a> : <span>{crag.name}</span>}</>}
            {sector && <><b aria-hidden="true">/</b>{climb || selectedRock ? <a href={linkTo(crag.id, sector.id)}>{sector.name}</a> : <span>{sector.name}</span>}</>}
          </nav>
          <div className="entry-heading">
            <h1>{detailEntry?.name ?? 'Explore Wicklow'}{climb && <> <span className="grade climb-grade">{climb.grade}</span></>}</h1>
            {climb && !showClimbMap && <button type="button" className="map-fit climb-map-toggle climb-map-toggle-desktop"
              onClick={() => setShowClimbMap(true)}>Show map</button>}
            {climb && <button type="button" className="map-fit climb-map-toggle climb-map-toggle-mobile"
              onClick={() => setMobileView('map')}>Show map</button>}
          </div>
          {!climb && <p className="intro">{detailEntry?.description
            || (selectedRock ? `Boulder in ${sector.name}.` : sector ? `Climbs in ${sector.name}.` : !crag ? 'Find crags, sectors and climbing lines in the Wicklow Mountains.' : '')}</p>}

          {climb ? <div className="climb-toolbar">
            {entryEditor}
            <ClimbNavigation crag={crag} sector={sector} climb={climb} />
          </div> : entryEditor}

          {guide?.isDemo && <div className="demo"><strong>Demo guide</strong><span>Contains sample climbs and locations.</span></div>}
          {climb ? (
            <article className="climb-detail">
              {rock && <section className="rock-summary" aria-label="Climbs on this rock">
                <h2><a href={linkTo(crag.id, sector.id, 'rock', rock.id)}>{rock.name}</a></h2>
                <ul>{rockClimbs.map(item => (
                  <li key={item.id}><a href={linkTo(crag.id, sector.id, item.id)} aria-current={item === climb ? 'page' : undefined}>
                    {climbNumber(item, sector)}. {item.name}
                  </a></li>
                ))}</ul>
              </section>}
              <div className={topoPhotos.length ? 'route-layout' : undefined}>
                {topos}
                <div className="route-info">
                  {climb.start && <><h2>Start</h2><p>{climb.start}</p></>}
                  {climb.line && <><h2>Line</h2><p className="route-line">{climb.line}</p></>}
                  {climb.description && <p>{climb.description}</p>}
                  {climb.locationNote && <p className="location-note">{climb.locationNote}</p>}
                  {details}
                  {climb.source && <p><a className="back-link" href={climb.source}>Climb reference</a></p>}
                </div>
              </div>
              {photos}
              <a className="back-link" href={linkTo(crag.id, sector.id)}>← Back to sector</a>
            </article>
          ) : selectedRock ? (
            <article className="climb-detail">
              {selectedRock.locationNote && <p className="location-note">{selectedRock.locationNote}</p>}
              {details}
              {topos}
              {photos}
              <section aria-label="Climbs on this rock">
                <h2>Climbs</h2>
                {rockClimbs.length > 0 ? <div className="cards">{rockClimbs.map(item => (
                  <a className="card" key={item.id} href={linkTo(crag.id, sector.id, item.id)}>
                    <span className="grade">{item.grade}</span>
                    <span><strong>{climbNumber(item, sector)}. {item.name}</strong><small>{item.type}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>
                ))}</div> : <p>No climbs are mapped to this boulder yet.</p>}
              </section>
            </article>
          ) : status === 'ready' ? (
            <>
              <label className="search">
                <span aria-hidden="true" className="search-icon" />
                <input type="search" placeholder="Search crags, sectors or climbs" aria-label="Search crags, sectors or climbs" value={search} onChange={event => setSearch(event.target.value)} />
              </label>
              <div className="filters">
                <div className="types" aria-label="Climb type">
                  {filters.map(label => <button key={label} type="button" aria-pressed={type === label}
                    onClick={() => { setType(label); setGrade(''); }}>{label}</button>)}
                </div>
                <select aria-label="Grade" value={grade} onChange={event => setGrade(event.target.value)}>
                  <option value="">Any grade</option>
                  {grades.map(value => <option key={value}>{value}</option>)}
                </select>
              </div>
              <div className="result-heading">
                <h2>{sector ? 'Climbs' : crag ? 'Sectors' : 'Crags'}</h2>
                <div className="result-count">
                  {hasFilters && <button type="button" onClick={resetFilters}>Clear filters</button>}
                  <span aria-live="polite">{plural(visibleCount, 'climb')}</span>
                </div>
              </div>
              {visibleCount === 0 && (hasFilters || (sector ? !sector.climbs.length : crag ? !crag.sectors.length : !crags.length)) ? (
                <div className="empty"><p>{hasFilters ? 'No climbs match these filters.' : 'No climbs available here yet.'}</p></div>
              ) : sector ? (
                <div className="cards">{matchingClimbs(crag, sector).map(item => (
                  <a className="card" key={item.id} href={linkTo(crag.id, sector.id, item.id)}>
                    <span className="grade">{item.grade}</span>
                    <span><strong>{item.name}</strong><small>{item.type} · {item.lengthMetres ? `${item.lengthMetres} m` : item.feature}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>
                ))}</div>
              ) : crag ? (
                <div className="cards">{crag.sectors.map(group => {
                  const count = matchingClimbs(crag, group).length;
                  return (count > 0 || !hasFilters) && <a className="card" key={group.id} href={linkTo(crag.id, group.id)}>
                    <span className="crag-icon" aria-hidden="true">◈</span>
                    <span><strong>{group.name}</strong><small>{plural(count, 'climb')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</div>
              ) : (
                <div className="cards">{(hasFilters ? matchingCrags : crags).map(area => {
                  const groups = area.sectors.map(group => matchingClimbs(area, group)).filter(items => items.length || !hasFilters);
                  return <a className="card" key={area.id} href={linkTo(area.id)}>
                    <span className="crag-icon" aria-hidden="true">▲</span>
                    <span><strong>{area.name}</strong><small>{plural(groups.length, 'sector')} · {plural(groups.flat().length, 'climb')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</div>
              )}
              {detailEntry ? details : <GuideDetails title="More climbing guides" details={guide.details} />}
              {topos}
              {photos}
            </>
          ) : status === 'error' ? (
            <div className="empty" role="alert"><p>The guide could not load.</p><button type="button" onClick={loadGuide}>Try again</button></div>
          ) : <p role="status">Loading guide…</p>}
        </aside>
        <Suspense fallback={<section className="map" aria-label="Climbing overview map"><p className="map-status" role="status">Loading map…</p></section>}>
          <Terrain allCrags={crags} groups={mapGroups} crag={crag} sector={sector} climb={climb} rock={selectedRock}
            onHideMap={climb ? () => {
              if (window.matchMedia('(max-width: 720px)').matches) setMobileView('list');
              else setShowClimbMap(false);
            } : undefined}
            onCrag={area => { location.hash = linkTo(area.id); }}
            onSector={(group, area) => { location.hash = linkTo(area.id, group.id); }}
            onRock={(item, group, area) => navigate(area.id, group.id, 'rock', item.id)}
            onClimb={(item, group, area) => {
              navigate(area.id, group.id, item.id);
              window.scrollTo(0, 0);
            }}
            onSaveOutline={canEdit && crag && !climb ? saveOutline : undefined}
            onSaveLocation={canEdit && crag ? saveLocation : undefined} />
        </Suspense>
        {!climb && <div className="mobile-toggle">
          <button type="button" onClick={() => setMobileView(mobileView === 'list' ? 'map' : 'list')}>
            {mobileView === 'list' ? 'Show map' : 'Show guide'}
          </button>
        </div>}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
