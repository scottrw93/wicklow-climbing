import CreateDialog from './CreateEntry.jsx';
import { QuickText } from './QuickEdit.jsx';
import TopoEditor from './TopoEditor.jsx';
import GuideImage from './GuideImage.jsx';
import EntryTools from './EntryTools.jsx';
import DraftMenu, { useDraft } from './DraftMenu.jsx';
import { attachTopo, attachRouteTopo, editDetails, editOutline } from './guideDraft.js';
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ClimbPhotos from './ClimbPhotos.jsx';
import PhotoGallery from './PhotoGallery.jsx';
import GuideDetails from './GuideDetails.jsx';
import OrderList from './OrderList.jsx';
import EditableDetails from './EditableDetails.jsx';
import GuideEntryEditor, { PhotoDetails } from './GuideEntryEditor.jsx';
import { climbNumber, guideNotes, rockForClimb } from './climbMarkers.js';
import { faceLabel, entryPhotos, isTopoPhoto, sharedTopoLines } from './topoGeometry.js';
import OfflineGuide from './OfflineGuide.jsx';
import { ClimbNavigation, GuidePicker, SectorRoutes, linkTo, useArrowNavigation, useGuidePosition, useSwipe } from './GuideNavigation.jsx';
import './styles.css';
import './navigation.css';

const Terrain = lazy(() => import('./Terrain.jsx'));
const filters = ['All climbs', 'Boulder', 'Sport', 'Trad'];
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const sectorViewKey = 'wicklow.sectorView';

function readSectorView() {
  try {
    return localStorage.getItem(sectorViewKey) === 'map' ? 'map' : 'topo';
  } catch {
    return 'topo';
  }
}

function readSelection() {
  return location.hash.slice(1).split('/');
}

function AreaPhoto({ area }) {
  const group = area.sectors?.[0] ?? area;
  const photos = [...(area.photos ?? []), ...(area.sectors ? group.photos ?? [] : [])];
  const src = photos.find(photo => !isTopoPhoto(photo) && !group.climbs?.some(item => item.photos?.some(p => p.src === photo.src)))?.src
    ?? group.climbs?.[0]?.photos?.[0]?.src ?? photos[0]?.src;
  return <span className="area-photo" aria-hidden="true">
    {src && <GuideImage src={src} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} />}
  </span>;
}

function FacePicker({ photos, current, sharedLines, choose }) {
  return <div className="face-picker" role="group" aria-label="Topo image">
    {photos.map((photo, index) => {
      const { label, range } = faceLabel(photo, index, sharedLines.get(photo.src));
      return <button key={photo.src} type="button" aria-pressed={current === photo} onClick={() => choose(photo.src)}>
        <GuideImage src={photo.src} alt="" />
        <span>{label}{range && <small>Routes {range}</small>}</span>
      </button>;
    })}
  </div>;
}

function useMedia(query) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function App() {
  const [published, setGuide] = useState(null);
  const editor = useDraft(published);
  const desktop = useMedia('(min-width: 721px)');
  const hasPointer = useMedia('(hover: hover) and (pointer: fine)');
  const desktopEditor = desktop && hasPointer;
  const canEdit = desktopEditor && editor.editing;
  const guide = canEdit ? editor.guide : published;
  const [status, setStatus] = useState('loading');
  const [selection, setSelection] = useState(readSelection);
  const [search, setSearch] = useState('');
  const [type, setType] = useState(filters[0]);
  const [mapOpened, setMapOpened] = useState(false);
  const [picker, setPicker] = useState(false);
  const [guideView, setGuideView] = useState('list');
  const [faceSrc, setFaceSrc] = useState(null);
  const [previewRoute, setPreviewRoute] = useState(null);
  const [sectorView, setSectorView] = useState(readSectorView);

  function chooseSectorView(view) {
    setSectorView(view);
    try {
      localStorage.setItem(sectorViewKey, view);
    } catch {
      // Keep the in-memory preference when storage is disabled.
    }
  }

  function openMap() {
    setMapOpened(true);
    setGuideView('map');
  }
  const pendingDraw = useRef(null);
  const [tool, setTool] = useState(null);
  useEffect(() => { if (!canEdit) setTool(null); }, [canEdit]);
  const [mapTool, setMapTool] = useState(null);
  useEffect(() => { if (!canEdit) setMapTool(null); }, [canEdit]);
  const [showClimbMap, setShowClimbMap] = useState(false);
  const [newTopo, setNewTopo] = useState(null);
  const selectionPath = selection.join('/');

  function loadGuide() {
    setStatus('loading');
    fetch('/wicklow.json')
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
    function shortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open], .guide-entry-editor, .topo-editor')) {
        event.preventDefault();
        setPicker(true);
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    const updateSelection = () => {
      const next = readSelection();
      setPreviewRoute(null);
      setTool(pendingDraw.current === location.hash ? 'draw' : null);
      pendingDraw.current = null;
      setSelection(next);
      setMapTool(tool => tool?.path === next.join('/') ? tool : null);
      setGuideView('list');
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
  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(query || type !== filters[0]);

  const terms = query.split(/\s+/);
  function matchingClimbs(area, group) {
    if (!hasFilters) return group.climbs;
    return group.climbs.filter(item =>
      (type === filters[0] || item.type === type)
      && terms.every(term => [area.name, group.name, item.name, item.grade, item.type, item.feature]
        .some(value => value?.toLowerCase().includes(term)))
    );
  }

  const guideGroups = crags.map(area => ({
    crag: area,
    sectors: area.sectors.map(group => ({ sector: group, climbs: matchingClimbs(area, group) })),
  }));
  const results = guideGroups.filter(area => !crag || area.crag === crag)
    .flatMap(area => area.sectors.filter(group => !sector || group.sector === sector)
      .flatMap(group => group.climbs.map(item => ({ area: area.crag, group: group.sector, item }))));
  const types = filters.filter((label, index) => !index || allClimbs.some(item => item.type === label));
  const mapGroups = hasFilters ? guideGroups.map(area => ({
    ...area, sectors: area.sectors.filter(group => group.climbs.length),
  })).filter(area => area.sectors.length) : guideGroups;
  const visibleCount = results.length;

  function navigate(href) {
    if (location.hash === href) setGuideView('list');
    else location.hash = href;
  }

  function resetFilters() {
    setSearch('');
    setType(filters[0]);
  }

  function goHome() {
    resetFilters();
    setGuideView('list');
  }

  function updateEntry(update, [cragId, sectorId, climbId], rockId) {
    editor.save({ ...guide, crags: guide.crags.map(area => {
      if (area.id !== cragId) return area;
      if (!sectorId) return update(area);
      return { ...area, sectors: area.sectors.map(group => {
        if (group.id !== sectorId) return group;
        if (rockId) return { ...group, rocks: group.rocks.map(item => item.id === rockId ? update(item) : item) };
        if (!climbId) return update(group);
        return { ...group, climbs: group.climbs.map(item => item.id === climbId ? update(item) : item) };
      }) };
    }) });
  }

  const entryIds = [crag?.id, sector?.id, climb?.id].filter(Boolean);
  function saveOrder(field, items) {
    if (field === 'crags') editor.save({ ...guide, crags: items });
    else updateEntry(parent => ({ ...parent, [field]: items }), field === 'sectors' ? [crag.id] : [crag.id, sector.id]);
  }
  function saveRegion(fields) {
    editor.save({ ...guide, ...fields });
  }
  function saveEntry(changes) {
    updateEntry(entry => editDetails(entry, changes), entryIds, selectedRock?.id);
  }

  function saveTopo(photoSrc, points) {
    const photo = detailEntry.photos.find(item => item.src === photoSrc);
    if (!photo) throw new Error('Choose a photo on this entry.');
    updateEntry(entry => attachTopo(entry, photo, points), entryIds, selectedRock?.id);
  }

  function saveNewTopo(photo, points) {
    updateEntry(group => attachRouteTopo(group, climb.id, photo, points), [crag.id, sector.id]);
    setMapTool(null);
    setShowClimbMap(false);
    setNewTopo({ path: selectionPath, photoSrc: photo.src });
  }

  function saveOutline(shape) {
    if (shape.remove) {
      updateEntry(({ outline, ...entry }) => entry, entryIds, shape.rockId);
      return {};
    }
    const result = editOutline(sector ?? crag, shape);
    updateEntry(entry => {
      if (result.outline) return { ...entry, outline: result.outline };
      const rocks = entry.rocks ?? [];
      return { ...entry, rocks: shape.rockId ? rocks.map(rock => rock.id === shape.rockId ? result.rock : rock) : [...rocks, result.rock] };
    }, entryIds);
    return result;
  }

  function saveLocation(coordinates) {
    updateEntry(({ latitude, longitude, locationPrecision, ...entry }) => ({ ...entry, ...coordinates }), entryIds, selectedRock?.id);
  }

  function saveParking(coordinates) {
    updateEntry(area => editDetails(area, {
      parking: coordinates ? { ...area.parking, ...coordinates } : null,
    }), [crag.id]);
  }

  function placePin(path) {
    if (path.split('/').length === 3) setShowClimbMap(true);
    if (path.split('/').length === 2) setSectorView('map');
    setMapTool({ path, mode: 'location' });
  }

  function goAfterEdit(href, place, draw = false) {
    if (draw) pendingDraw.current = href;
    resetFilters();
    if (place) placePin(href.slice(1));
    navigate(href);
  }

  const detailEntry = climb || selectedRock || sector || crag;
  const kind = climb ? 'climb' : selectedRock ? 'boulder' : sector ? 'sector' : 'crag';
  const informationTitle = { climb: 'Route information', boulder: 'Boulder information', sector: 'Sector information', crag: 'Crag information' }[kind];
  const guideDetails = guideNotes(detailEntry, crag);
  const details = detailEntry && canEdit ? <EditableDetails key={selectionPath} title={informationTitle}
    entry={detailEntry} kind={kind} sector={sector} crag={crag} save={saveEntry}
    saveParking={saveParking} saveLocation={saveLocation} place={() => placePin(selectionPath)} /> : detailEntry && <GuideDetails title={informationTitle} entry={detailEntry} details={climb?.lengthMetres
    ? [{ label: 'Length', text: `${climb.lengthMetres} m` }, ...guideDetails]
    : guideDetails} />;
  const { topos: topoPhotos, gallery, editable } = entryPhotos(detailEntry, sharedLines);
  const sectorPage = Boolean(sector && !climb && !selectedRock && topoPhotos.length);
  const mobileView = sectorPage ? (sectorView === 'map' ? 'map' : 'list') : guideView;
  useGuidePosition(selectionPath, mobileView, detailEntry?.name, status === 'ready');
  // Returning from a climb should bring back its side of a multi-photo sector.
  useEffect(() => {
    if (!climb) return;
    const face = sector.photos?.find(photo => climb.photos?.some(item => item.src === photo.src));
    if (face) setFaceSrc(face.src);
  }, [sector, climb]);
  const showTopo = sectorPage && mobileView === 'list';
  const face = topoPhotos.find(photo => photo.src === faceSrc) ?? topoPhotos[0];
  const faceLines = sharedLines.get(face?.src) ?? [];
  const visibleRoutes = new Set(faceLines.map(line => line.climbId));
  const multipleFaces = showTopo && topoPhotos.length > 1;
  const faceIndex = multipleFaces ? topoPhotos.indexOf(face) : -1;
  const previousFace = topoPhotos[faceIndex - 1]?.src;
  const nextFace = multipleFaces ? topoPhotos[faceIndex + 1]?.src : undefined;
  const chooseFace = useCallback(src => {
    setPreviewRoute(null);
    setFaceSrc(src);
  }, []);
  useArrowNavigation(previousFace, nextFace, chooseFace);
  useSwipe('#entry-topo', !desktop && previousFace, !desktop && nextFace, chooseFace);
  const facePicker = multipleFaces && <FacePicker photos={topoPhotos}
    current={face} sharedLines={sharedLines} choose={chooseFace} />;
  // Keep the list stationary beneath a mouse. On phones show this side first.
  const listedRoutes = multipleFaces && !desktop
    ? [...results].sort((a, b) => Number(visibleRoutes.has(b.item.id)) - Number(visibleRoutes.has(a.item.id)))
    : results;
  function previewClimb(item) {
    if (!showTopo || document.querySelector('#entry-topo .topo-editor')) return;
    const match = topoPhotos.find(photo => sharedLines.get(photo.src)?.some(line => line.climbId === item.id));
    if (match) setFaceSrc(match.src);
    setPreviewRoute(match ? item.id : null);
  }
  const switchInHeader = sectorPage && !desktop && mobileView === 'list';
  const viewSwitch = !climb && (sectorPage || !desktop) && <nav className={desktop || switchInHeader ? 'sector-switch' : 'mobile-toggle'}
    aria-label={sectorPage ? 'Sector view' : 'View'}>
    <button type="button" aria-pressed={mobileView === 'list'} onClick={() => sectorPage ? chooseSectorView('topo') : setGuideView('list')}>{sectorPage ? 'Topo' : 'Guide'}</button>
    <button type="button" aria-pressed={mobileView === 'map'} onClick={sectorPage ? () => chooseSectorView('map') : openMap}>Map</button>
  </nav>;
  const onSaveTopo = canEdit ? saveTopo : undefined;
  const entryEditor = canEdit && detailEntry
    ? <GuideEntryEditor key={selectionPath} entry={detailEntry} crag={crag} onSave={saveEntry} /> : null;

  const add = type => canEdit && <button className="section-add" onClick={() => setTool(type)}>+ Add {type}</button>;
  const remove = (area, group, route, boulder) => <EntryTools row guide={guide} crag={area}
    sector={group} climb={route} rock={boulder} save={editor.save} />;
  const topos = <ClimbPhotos key={canEdit} entryKey={selectionPath} id="entry-topo" title="Topo"
    onRoute={sectorPage || climb ? line => navigate(linkTo(crag.id, line.sectorId, line.climbId)) : undefined}
    previewRoute={showTopo ? previewRoute : null} onPreview={showTopo ? setPreviewRoute : undefined}
    photos={sectorPage ? [face] : topoPhotos} onSave={onSaveTopo} newlySavedPhoto={canEdit && newlySaved ? newTopo.photoSrc : undefined}
    fitOnScreen={sectorPage || Boolean(climb && !showClimbMap)} routeNumber={climb?.topoNumber} sharedLines={sharedLines} />;
  const boulders = sector && (canEdit || sector.rocks?.length > 0) && !climb && !selectedRock && <>
    {canEdit && <div className="result-heading"><h2>Boulders</h2>{add('boulder')}</div>}
    <OrderList items={sector.rocks ?? []} actions={item => remove(crag, sector, null, item)}
      label="Boulders" onOrder={canEdit ? items => saveOrder('rocks', items) : null}>
      {sector.rocks?.map(item =>
        <a className="card" key={item.id} href={linkTo(crag.id, sector.id, 'rock', item.id)}>{item.name} ›</a>)}
    </OrderList>
  </>;
  const inherited = new Set(gallery.slice(editable.length).map(photo => photo.src));
  const sources = canEdit && inherited.size ? detailEntry.sectors.filter(group =>
    group.photos?.some(photo => inherited.has(photo.src))) : [];
  const photos = detailEntry && <>
    <PhotoGallery key={selectionPath + canEdit} name={detailEntry.name}
      editor={entryEditor} photos={gallery} />
    {sources.length > 0 && <small>Edit shared photos on {sources.map((group, i) =>
      <React.Fragment key={group.id}>{i > 0 && ', '}<a href={linkTo(crag.id, group.id)}>{group.name}</a></React.Fragment>)}.</small>}
    {canEdit && <PhotoDetails key={selectionPath} entry={detailEntry} save={saveEntry} />}
  </>;
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#" onClick={goHome}>
          <span className="brand-icon" aria-hidden="true"><i /><i /></span>
          Wicklow Climbing
        </a>
        <button className="find-guide" type="button" aria-label="Search guide" aria-keyshortcuts="Meta+k Control+k"
          onClick={() => setPicker(true)}><span className="search-icon" aria-hidden="true" /><span>Find a climb</span></button>
        {desktopEditor && published && <DraftMenu editor={editor} />}
        {import.meta.env.MODE === 'pages' && window.isSecureContext && <OfflineGuide />}
      </header>
      {picker && <GuidePicker crags={crags} selected={linkTo(...selection)} close={() => setPicker(false)}
        choose={href => {
          resetFilters();
          navigate(href);
        }} />}
      <main className={`workspace mobile-${mobileView} ${sectorPage ? 'sector-page' : ''} ${climb ? (showClimbMap ? 'climb-with-map' : 'climb-focus') : ''}`}>
        <aside className={canEdit ? 'sidebar' : 'sidebar reader'} aria-label="Climbing guide">
          {crag && <div className="guide-nav">
            <nav className="breadcrumbs" aria-label="Guide location">
              <a href="#" onClick={goHome}>{guide.name}</a>
              {sector && <><b aria-hidden="true">/</b><a href={linkTo(crag.id)}>{crag.name}</a></>}
              {(climb || selectedRock) && <><b aria-hidden="true">/</b><a href={linkTo(crag.id, sector.id)}>{sector.name}</a></>}
            </nav>
            {switchInHeader && viewSwitch}
            {climb && <ClimbNavigation crag={crag} sector={sector} climb={climb} openPicker={() => setPicker(true)} />}
          </div>}
          <div className="entry-heading">
            {canEdit && guide ? <div className="editable-title" key={selectionPath}>
              <QuickText label={detailEntry ? 'Name' : 'Region'} field="name" type="text" heading required
                entry={detailEntry ?? guide} save={detailEntry ? saveEntry : saveRegion} className="title-field" />
              {climb && <QuickText label="Grade" field="grade" type="text" required entry={climb} save={saveEntry} className="grade-field" />}
              {!detailEntry && <QuickText label="Country" field="country" type="text" required entry={guide} save={saveRegion} className="country-field" />}
            </div> : <h1 aria-live="polite">{detailEntry?.name ?? 'Explore ' + (guide?.name ?? 'Wicklow')}{climb && <> <span className="grade climb-grade">{climb.grade}</span></>}</h1>}
            {climb && !showClimbMap && <button type="button" className="map-fit climb-map-toggle climb-map-toggle-desktop"
              onClick={() => setShowClimbMap(true)}>Show map</button>}
            {climb && <button type="button" className="map-fit climb-map-toggle climb-map-toggle-mobile"
              onClick={openMap}>Show map</button>}
          </div>
          {sectorPage && !desktop && <>{facePicker}{topos}</>}
          {!climb && !(canEdit && detailEntry) && <p className="intro">{detailEntry?.description
            || (selectedRock ? `Boulder in ${sector.name}.` : sector ? `Climbs in ${sector.name}.` : !crag && status === 'ready' ? `${plural(crags.length, 'crag')} · ${plural(crags.flatMap(area => area.sectors).length, 'sector')} · ${plural(allClimbs.length, 'climb')}` : '')}</p>}

          {canEdit && detailEntry && !climb && <QuickText key={'text-' + selectionPath} entry={detailEntry} label="Description" field="description" save={saveEntry} />}
          {!canEdit && boulders}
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
                {topoPhotos.length > 0 && <SectorRoutes crag={crag} sector={sector} climb={climb}
                  onOrder={canEdit ? items => saveOrder('climbs', items) : null} />}
                {topos}
                <div className="route-info">
                  {canEdit ? <div key={selectionPath}>
                    <QuickText entry={climb} label="Start" field="start" save={saveEntry} />
                    <QuickText entry={climb} label="Route line" field="line" save={saveEntry} />
                    <QuickText entry={climb} label="Description" field="description" save={saveEntry} />
                  </div> : <>
                  {climb.start && <><h2>Start</h2><p>{climb.start}</p></>}
                  {climb.line && <><h2>Line</h2><p className="route-line">{climb.line}</p></>}
                  {climb.description && <p>{climb.description}</p>}
                  </>}
                  {!canEdit && climb.locationNote && <p className="location-note">{climb.locationNote}</p>}
                  {details}
                </div>
              </div>
              {photos}
              <a className="back-link" href={linkTo(crag.id, sector.id)}>← Back to sector</a>
            </article>
          ) : selectedRock ? (
            <article className="climb-detail">
              {!canEdit && selectedRock.locationNote && <p className="location-note">{selectedRock.locationNote}</p>}
              {photos}
              {details}
              {topos}
              <section aria-label="Climbs on this rock">
                {canEdit ? <div className="result-heading"><h2>Climbs</h2>{add('climb')}</div> : <h2>Climbs</h2>}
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
              <div className="types" role="group" aria-label="Climb type">
                {types.map(label => <button key={label} type="button" aria-pressed={type === label}
                  onClick={() => setType(label)}>{label}</button>)}
              </div>
              <div className="result-heading">
                <h2>{sector || hasFilters ? 'Climbs' : crag ? 'Sectors' : 'Crags'}</h2>
                {!hasFilters && add(sector ? 'climb' : crag ? 'sector' : 'crag')}
                <div className="result-count">
                  {hasFilters && <button type="button" onClick={resetFilters}>Clear filters</button>}
                  <span aria-live="polite">{plural(visibleCount, 'climb')}</span>
                </div>
              </div>
              {canEdit && (hasFilters || (sector?.climbs ?? crag?.sectors ?? crags).length > 1) &&
                <small className="order-hint">{hasFilters ? 'Clear filters to reorder the full list.' : 'Drag the handles to reorder or focus one and use ↑ ↓.'}</small>}
              {visibleCount === 0 && (hasFilters || (sector ? !sector.climbs.length : crag ? !crag.sectors.length : !crags.length)) ? (
                <div className="empty"><p>{hasFilters ? 'No climbs match these filters.' : 'No climbs available here yet.'}</p></div>
              ) : sector || hasFilters ? (
                <OrderList className="cards" label="Climbs" actions={item => remove(crag, sector, item)} items={sector?.climbs ?? []}
                  onOrder={canEdit && sector && !hasFilters ? items => saveOrder('climbs', items) : null}>{listedRoutes.map(({ area, group, item }) => {
                  const href = linkTo(area.id, group.id, item.id);
                  if (sectorPage) {
                    return <a key={href} href={href} className="card sector-climb"
                      data-preview={showTopo && previewRoute === item.id || undefined}
                      data-other-face={multipleFaces && !visibleRoutes.has(item.id) || undefined}
                      onPointerEnter={event => { if (event.pointerType === 'mouse') previewClimb(item); }}
                      onPointerLeave={() => setPreviewRoute(null)}
                      onFocus={event => { if (event.target.matches(':focus-visible')) previewClimb(item); }}
                      onBlur={() => setPreviewRoute(null)}>
                      <span className="route-index">{item.topoNumber ?? '–'}</span>
                      <strong>{item.name}</strong>
                      <small>{item.lengthMetres && `${item.lengthMetres} m`}</small>
                      <span className="grade">{item.grade}</span>
                    </a>;
                  }
                  return <a className="card" key={href} href={href}>
                    <span className="grade">{item.grade}</span>
                    <span><strong>{item.name}</strong><small>{sector
                      ? [item.type, item.lengthMetres ? `${item.lengthMetres} m` : item.feature].filter(Boolean).join(' · ')
                      : [!crag && area.name, group.name].filter(Boolean).join(' · ')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</OrderList>
              ) : crag ? (
                <OrderList className="cards" label="Sectors" actions={group => remove(crag, group)} items={crag.sectors}
                  onOrder={canEdit ? items => saveOrder('sectors', items) : null}>{crag.sectors.map(group => (
                  <a className="card" key={group.id} href={linkTo(crag.id, group.id)}>
                    <AreaPhoto area={group} />
                    <span><strong>{group.name}</strong><small>{plural(group.climbs.length, 'climb')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>
                ))}</OrderList>
              ) : (
                <OrderList className="cards crag-cards" label="Crags" actions={area => remove(area)} items={crags}
                  onOrder={canEdit ? items => saveOrder('crags', items) : null}>{crags.map(area => {
                  const groups = area.sectors;
                  return <a className="card" key={area.id} href={linkTo(area.id)}>
                    <AreaPhoto area={area} />
                    <span><strong>{area.name}</strong><small>{plural(groups.length, 'sector')} · {plural(groups.flatMap(group => group.climbs).length, 'climb')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</OrderList>
              )}
              {canEdit && boulders}
              {canEdit && !sectorPage && topos}
              {photos}
              {details}
              {!canEdit && !sectorPage && topos}
            </>
          ) : status === 'error' ? (
            <div className="empty" role="alert"><p>The guide could not load.</p><button type="button" onClick={loadGuide}>Try again</button></div>
          ) : <p role="status">Loading guide…</p>}
          {canEdit && detailEntry && <EntryTools key={selectionPath} guide={guide} crag={crag} sector={sector}
            climb={climb} rock={selectedRock} save={editor.save} go={goAfterEdit} />}
        </aside>
        <div className="visual-panel">
          {desktop && facePicker
            ? <div className="sector-tools">{facePicker}{viewSwitch}</div>
            : !switchInHeader && viewSwitch}
          {desktop && sectorPage && <div className="sector-topo" hidden={mobileView === 'map'}>{topos}</div>}
          {(desktop || mapOpened || mobileView === 'map') && <Suspense fallback={<section className="map" aria-label="Climbing overview map"><p className="map-status" role="status">Loading map…</p></section>}>
            <Terrain allCrags={crags} groups={mapGroups} crag={crag} sector={sector} climb={climb} rock={selectedRock}
              onHideMap={climb ? () => {
                if (window.matchMedia('(max-width: 720px)').matches) setGuideView('list');
                else setShowClimbMap(false);
              } : undefined}
              onCrag={area => navigate(linkTo(area.id))}
              onSector={(group, area) => navigate(linkTo(area.id, group.id))}
              onRock={(item, group, area) => navigate(linkTo(area.id, group.id, 'rock', item.id))}
              onClimb={(item, group, area) => navigate(linkTo(area.id, group.id, item.id))}
              openEditor={canEdit && mapTool?.path === selectionPath ? mapTool.mode : null}
              setEditor={mode => setMapTool(mode ? { path: selectionPath, mode } : null)}
              onSaveParking={canEdit && crag && !sector ? saveParking : undefined}
              onSaveOutline={canEdit && crag && !climb ? saveOutline : undefined}
              onSaveLocation={canEdit && crag ? saveLocation : undefined} />
          </Suspense>}
        </div>
      </main>
      {canEdit && tool === 'draw' && climb && <TopoEditor sector={sector}
        crag={crag} climb={climb} close={() => setTool(null)} save={saveNewTopo} />}
      {canEdit && tool && tool !== 'draw' && <CreateDialog initialKind={tool} currentFace={showTopo ? face : null} guide={guide}
        crag={crag} sector={sector} rock={selectedRock} go={goAfterEdit} save={editor.save} close={() => setTool(null)} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
