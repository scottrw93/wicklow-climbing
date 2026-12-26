import { BoulderEditor, BoulderList } from './Boulders.jsx';
import { orderedTopoPhotos, boulderFor, boulderLabels, boulderPhotos, moveToBoulder } from './boulders.js';
import Approach from './Approach.jsx';
import { GradeEditor } from './GradeFields.jsx';
import CreateDialog from './CreateEntry.jsx';
import { QuickText } from './QuickEdit.jsx';
import TopoEditor from './TopoEditor.jsx';
import GuideImage from './GuideImage.jsx';
import EntryTools from './EntryTools.jsx';
import DraftMenu, { useDraft } from './DraftMenu.jsx';
import { attachTopo, attachRouteTopo, editDetails, editOutline, numberClimbs, positionClimb } from './guideDraft.js';
import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ClimbPhotos from './ClimbPhotos.jsx';
import PhotoGallery from './PhotoGallery.jsx';
import GuideDetails from './GuideDetails.jsx';
import OrderList from './OrderList.jsx';
import EditableDetails from './EditableDetails.jsx';
import GuideEntryEditor, { PhotoDetails } from './GuideEntryEditor.jsx';
import { guideNotes } from './climbMarkers.js';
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

function FacePicker({ labels, photos, current, sharedLines, choose }) {
  const strip = useRef(null);
  useLayoutEffect(() => {
    const list = strip.current;
    const active = list.querySelector('[aria-pressed=true]');
    if (!active) return;
    const outer = list.getBoundingClientRect();
    const inner = active.getBoundingClientRect();
    if (inner.left < outer.left || inner.right > outer.right)
      list.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
  }, [current]);
  return <div ref={strip} className="face-picker" role="group" aria-label="Topo image">
    {photos.map((photo, index) => {
      const { label, range } = faceLabel(photo, index, sharedLines.get(photo.src));
      return <button key={photo.src} type="button" aria-pressed={current === photo} onClick={() => choose(photo.src)}>
        <GuideImage src={photo.src} alt="" />
        <span>{labels.get(photo.src) ?? label}{range && <small>{/^\d+$/.test(range) ? 'Route' : 'Routes'} {range}</small>}</span>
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
  const [boulderForm, setBoulderForm] = useState({});
  const [newClimbRock, setNewClimbRock] = useState(null);
  const [tool, setTool] = useState(null);
  useEffect(() => { if (!canEdit) setTool(null); }, [canEdit]);
  const [pathFocus, setPathFocus] = useState(0);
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
      setNewClimbRock(null);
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
  // Old sector links can follow a boulder into its new sector.
  useEffect(() => {
    if (!crag || sector || !selection[1]) return;
    const id = crag.id === 'the-scalp' && selection[1] === 'gnarly-oak' ? 'gnarly-rocks' : selection[1];
    const matches = crag.sectors.filter(group => group.rocks?.some(rock => rock.id === id));
    if (matches.length !== 1) return;
    const group = matches[0];
    const route = group.climbs.find(item => item.id === selection[2] && item.rockId === id);
    location.replace(linkTo(crag.id, group.id, ...(route ? [route.id] : ['rock', id])));
  }, [crag, sector, selection]);
  const climb = !selection[3] && sector?.climbs.find(item => item.id === selection[2]);
  const grouped = Boolean(sector?.rocks?.length);
  const bouldering = grouped || sector?.climbs.some(item => item.type === 'Boulder') ||
    (sector && !sector.climbs.length && crag.sectors.some(s => s.climbs.some(item => item.type === 'Boulder')));
  const currentRock = boulderFor(sector, climb);
  useEffect(() => {
    if (selection[2] !== 'rock' || !sector) return;
    const rock = sector.rocks?.find(item => item.id === selection[3]);
    const photo = rock && boulderPhotos(sector, rock)[0];
    if (photo) {
      setFaceSrc(photo.src);
      setSectorView('topo');
    }
  }, [selection, sector?.id]);

  const sharedLines = useMemo(() => sharedTopoLines(crag, climb), [crag, climb]);
  const allClimbs = crags.flatMap(item => item.sectors.flatMap(group => group.climbs));
  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(query || type !== filters[0]);

  const terms = query.split(/\s+/);
  function matchingClimbs(area, group) {
    if (!hasFilters) return group.climbs;
    return group.climbs.filter(item =>
      (type === filters[0] || item.type === type)
      && terms.every(term => [area.name, group.name, boulderFor(group, item)?.name, item.name, item.grade, item.type]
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

  function updateEntry(update, [cragId, sectorId, climbId]) {
    editor.save({ ...guide, crags: guide.crags.map(area => {
      if (area.id !== cragId) return area;
      if (!sectorId) return update(area);
      return { ...area, sectors: area.sectors.map(group => {
        if (group.id !== sectorId) return group;
        if (!climbId) return update(group);
        return { ...group, climbs: group.climbs.map(item => item.id === climbId ? update(item) : item) };
      }) };
    }) });
  }

  const entryIds = [crag?.id, sector?.id, climb?.id].filter(Boolean);
  function saveOrder(field, items) {
    if (field === 'crags') editor.save({ ...guide, crags: items });
    else if (field === 'climbs') updateEntry(group => ({ ...group, climbs: numberClimbs(items) }), [crag.id, sector.id]);
    else updateEntry(area => ({ ...area, sectors: items }), [crag.id]);
  }
  function openBoulder(rock, initialClimb) {
    setBoulderForm({ rock, initialClimb });
    setTool('boulder');
  }
  const transferClimb = canEdit && sector && bouldering && !hasFilters && ((item, rockId) => {
    if (!rockId) openBoulder(null, item);
    else saveOrder('climbs', moveToBoulder(sector, item, rockId));
  });
  function saveRegion(fields) {
    editor.save({ ...guide, ...fields });
  }
  function saveEntry(changes) {
    if (climb && 'topoNumber' in changes) {
      updateEntry(group => ({ ...group, climbs: positionClimb(group.climbs, climb, changes.topoNumber) }), [crag.id, sector.id]);
      return;
    }
    updateEntry(entry => editDetails(entry, changes), entryIds);
  }

  function saveTopo(photoSrc, points) {
    const photo = detailEntry.photos.find(item => item.src === photoSrc);
    if (!photo) throw new Error('Choose a photo on this entry.');
    updateEntry(entry => attachTopo(entry, photo, points), entryIds);
  }

  function saveNewTopo(photo, points) {
    updateEntry(group => attachRouteTopo(group, climb.id, photo, points), [crag.id, sector.id]);
    setMapTool(null);
    setShowClimbMap(false);
    setNewTopo({ path: selectionPath, photoSrc: photo.src });
  }

  function saveOutline(shape) {
    if (shape.remove) updateEntry(({ outline, ...entry }) => entry, entryIds);
    else updateEntry(entry => ({ ...entry, outline: editOutline(shape.points) }), entryIds);
  }

  function placeBoulder(rock) {
    setSectorView('map');
    setMapTool({ path: selectionPath, mode: 'location', rockId: rock.id });
  }
  const pinRock = mapTool?.path === selectionPath && mapTool.rockId
    ? sector?.rocks?.find(rock => rock.id === mapTool.rockId) : null;

  function saveLocation(coordinates) {
    const withPin = ({ latitude, longitude, locationPrecision, ...entry }) => ({ ...entry, ...coordinates });
    if (pinRock) {
      saveEntry({ rocks: sector.rocks.map(rock => rock === pinRock ? withPin(rock) : rock) });
    } else {
      updateEntry(withPin, entryIds);
    }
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

  const detailEntry = climb || sector || crag;
  const kind = climb ? 'climb' : sector ? 'sector' : 'crag';
  const informationTitle = { climb: 'Route information', sector: 'Sector information', crag: 'Crag information' }[kind];
  const guideDetails = guideNotes(detailEntry, crag);
  const details = detailEntry && canEdit ? <EditableDetails key={selectionPath} title={informationTitle}
    entry={detailEntry} kind={kind} crag={crag} save={saveEntry}
    saveParking={saveParking} saveLocation={saveLocation} place={() => placePin(selectionPath)} /> : detailEntry && <GuideDetails title={informationTitle} entry={detailEntry} details={climb?.lengthMetres
    ? [{ label: 'Length', text: `${climb.lengthMetres} m` }, ...guideDetails]
    : guideDetails} />;
  const { topos: rawTopos, gallery, editable } = entryPhotos(detailEntry, sharedLines);
  const labels = boulderLabels(sector);
  const topoPhotos = orderedTopoPhotos(rawTopos, labels);
  const topoPage = Boolean(sector && topoPhotos.length);
  const sectorPage = topoPage && !climb;
  function showApproach(draw) {
    if (sectorPage) setSectorView('map');
    else if (!desktop) openMap();
    setPathFocus(n => n + 1);
    if (draw) setMapTool({ path: selectionPath, mode: 'approach' });
  }
  const mapVisible = climb ? showClimbMap : sectorView === 'map';
  const mobileView = topoPage ? (mapVisible ? 'map' : 'list') : guideView;
  useGuidePosition(selectionPath, mobileView, detailEntry?.name, status === 'ready');
  const showTopo = sectorPage && mobileView === 'list';
  const face = topoPhotos.find(photo => photo.src === faceSrc) ?? topoPhotos[0];
  // Keep the same face when opening a climb or returning to its sector.
  useEffect(() => {
    if (climb && face) setFaceSrc(face.src);
  }, [climb, face]);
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
  const facePicker = topoPage && !mapVisible && topoPhotos.length > 1 && <FacePicker labels={labels} photos={topoPhotos}
    current={face} sharedLines={climb ? sharedTopoLines(crag) : sharedLines} choose={chooseFace} />;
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
  function showBoulder(photo) {
    chooseFace(photo.src);
    setSectorView('topo');
    if (!desktop) window.scrollTo(0, 0);
  }
  function selectBoulder(rock, group, area) {
    const href = linkTo(area.id, group.id, 'rock', rock.id);
    if (location.hash === href) {
      const photo = boulderPhotos(group, rock)[0];
      if (photo) showBoulder(photo);
    } else navigate(href);
  }
  function climbRow(item) {
    const href = linkTo(crag.id, sector.id, item.id);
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
  const climbNavigation = climb && <ClimbNavigation crag={crag} sector={sector} climb={climb} openPicker={() => setPicker(true)} />;
  const navInPanel = Boolean(desktop && topoPage && climb);
  const switchInHeader = topoPage && !desktop && mobileView === 'list';
  function switchView(map) {
    if (!topoPage) return map ? openMap() : setGuideView('list');
    if (climb) setShowClimbMap(map);
    else chooseSectorView(map ? 'map' : 'topo');
  }
  const viewSwitch = (topoPage || !desktop) && <nav className={desktop || switchInHeader ? 'sector-switch' : 'mobile-toggle'}
    aria-label={climb ? 'Climb view' : sectorPage ? 'Sector view' : 'View'}>
    <button type="button" aria-pressed={mobileView === 'list'} onClick={() => switchView(false)}>{topoPage ? 'Topo' : 'Guide'}</button>
    <button type="button" aria-pressed={mobileView === 'map'} onClick={() => switchView(true)}>Map</button>
  </nav>;
  const onSaveTopo = canEdit ? saveTopo : undefined;
  const entryEditor = canEdit && detailEntry
    ? <GuideEntryEditor key={selectionPath} entry={detailEntry} crag={crag} onSave={saveEntry} /> : null;

  const add = type => canEdit && <button className="section-add" onClick={() => setTool(type)}>+ Add {type}</button>;
  const remove = (area, group, route) => <EntryTools row guide={guide} crag={area}
    sector={group} climb={route} save={editor.save} />;
  const topos = <ClimbPhotos key={canEdit} entryKey={selectionPath} id="entry-topo" title="Topo"
    onRoute={sectorPage || climb ? line => navigate(linkTo(crag.id, line.sectorId, line.climbId)) : undefined}
    previewRoute={showTopo ? previewRoute : null} onPreview={showTopo ? setPreviewRoute : undefined}
    photos={topoPage ? [face] : topoPhotos} onSave={onSaveTopo} newlySavedPhoto={canEdit && newlySaved ? newTopo.photoSrc : undefined}
    fitOnScreen={topoPage} routeNumber={climb?.topoNumber} sharedLines={sharedLines} />;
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
        {desktopEditor && published && <DraftMenu editor={editor} onLoad={() => {
          goHome();
          setMapTool(null);
          navigate('#');
        }} />}
        {import.meta.env.MODE === 'pages' && window.isSecureContext && <OfflineGuide />}
      </header>
      {picker && <GuidePicker crags={crags} selected={linkTo(...selection)} close={() => setPicker(false)}
        choose={href => {
          resetFilters();
          navigate(href);
        }} />}
      <main className={`workspace mobile-${mobileView} ${topoPage ? 'sector-page' : ''} ${climb ? 'climb-page' : ''}`}>
        <aside className={canEdit ? 'sidebar' : 'sidebar reader'} aria-label="Climbing guide">
          {crag && <div className="guide-nav">
            <nav className="breadcrumbs" aria-label="Guide location">
              <a href="#" onClick={goHome}>{guide.name}</a>
              {sector && <><b aria-hidden="true">/</b><a href={linkTo(crag.id)}>{crag.name}</a></>}
              {climb && <><b aria-hidden="true">/</b><a href={linkTo(crag.id, sector.id)}>{sector.name}</a></>}
              {currentRock && <><b aria-hidden="true">/</b><a href={linkTo(crag.id, sector.id, 'rock', currentRock.id)}>{currentRock.name}</a></>}
            </nav>
            {switchInHeader && viewSwitch}
          </div>}
          <div className="entry-heading">
            {climb?.topoNumber && <span className="route-index" aria-label={'Climb ' + climb.topoNumber}>{climb.topoNumber}</span>}
            {canEdit && guide ? <div className="editable-title" key={selectionPath}>
              <QuickText label={detailEntry ? 'Name' : 'Region'} field="name" type="text" heading required
                entry={detailEntry ?? guide} save={detailEntry ? saveEntry : saveRegion} className="title-field" />
              {climb && <GradeEditor entry={climb} save={saveEntry} />}
              {!detailEntry && <QuickText label="Country" field="country" type="text" required entry={guide} save={saveRegion} className="country-field" />}
            </div> : <h1 aria-live="polite">{detailEntry?.name ?? 'Explore ' + (guide?.name ?? 'Wicklow')}{climb && <> <span className="grade climb-grade">{climb.grade}</span></>}</h1>}
          </div>
          {topoPage && !desktop && <>{facePicker}{topos}</>}
          {!climb && !(canEdit && detailEntry) && <p className="intro">{detailEntry?.description
            || (grouped ? plural(sector.rocks.length, 'boulder') + ' · ' + plural(sector.climbs.length, 'climb') : sector ? `Climbs in ${sector.name}.` : !crag && status === 'ready' ? `${plural(crags.length, 'crag')} · ${plural(crags.flatMap(area => area.sectors).length, 'sector')} · ${plural(allClimbs.length, 'climb')}` : '')}</p>}

          {canEdit && detailEntry && !climb && <QuickText key={'text-' + selectionPath} entry={detailEntry} label="Description" field="description" save={saveEntry} />}
          {crag && !climb && <Approach key={'approach-' + selectionPath} entry={detailEntry} save={canEdit ? saveEntry : null}
            showPath={() => showApproach(false)} drawPath={() => showApproach(true)} />}
          {guide?.isDemo && <div className="demo"><strong>Demo guide</strong><span>Contains sample climbs and locations.</span></div>}
          {climb ? (
            <article className="climb-detail">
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
              <div className="result-heading">
                <h2>{currentRock ? 'Climbs on ' + currentRock.name : 'Climbs'}</h2>
                {!navInPanel && climbNavigation}
              </div>
              <SectorRoutes crag={crag} sector={sector} climb={climb}
                onOrder={canEdit ? items => saveOrder('climbs', items) : null} />
              {currentRock && <a className="sector-return" href={linkTo(crag.id, sector.id)}>All boulders in {sector.name} →</a>}
              {photos}
            </article>
          ) : status === 'ready' ? (
            <>
              <label className="search">
                <span aria-hidden="true" className="search-icon" />
                <input type="search" placeholder="Search crags, sectors or climbs" aria-label="Search crags, sectors or climbs" value={search} onChange={event => setSearch(event.target.value)} />
              </label>
              {(!grouped || sector.climbs.some(item => item.type !== 'Boulder') || hasFilters) && <div className="types" role="group" aria-label="Climb type">
                {types.map(label => <button key={label} type="button" aria-pressed={type === label}
                  onClick={() => setType(label)}>{label}</button>)}
              </div>}
              <div className="result-heading">
                <h2>{grouped ? 'Boulders' : sector || hasFilters ? 'Climbs' : crag ? 'Sectors' : 'Crags'}</h2>
                {!hasFilters && !grouped && add(sector ? 'climb' : crag ? 'sector' : 'crag')}
                <div className="result-count">
                  {hasFilters && <button type="button" onClick={resetFilters}>Clear filters</button>}
                  <span aria-live="polite">{plural(visibleCount, 'climb')}</span>
                </div>
              </div>
              {canEdit && bouldering && !hasFilters && <div className="boulder-tools">
                <button className="section-add" data-drop-group="" onClick={() => openBoulder(null)}>+ Add boulder</button>
                {grouped && add('climb')}
              </div>}
              {transferClimb && sector.climbs.length > 0 && <small className="order-hint">
                Drag a climb’s handle onto {grouped ? 'a boulder or ' : ''}<strong>+ Add boulder</strong>.
              </small>}
              {canEdit && !transferClimb && !grouped && (hasFilters || (sector?.climbs ?? crag?.sectors ?? crags).length > 1) &&
                <small className="order-hint">{hasFilters ? 'Clear filters to reorder the full list.' : 'Drag the handles to reorder or focus one and use ↑ ↓.'}</small>}
              {grouped && (!hasFilters || visibleCount) ? (
                <BoulderList sector={sector} items={results.map(row => row.item)} face={face} choose={showBoulder} place={placeBoulder}
                  edit={canEdit && !hasFilters && openBoulder} transfer={transferClimb}
                  add={rock => { setNewClimbRock(rock); setTool('climb'); }}
                  remove={item => remove(crag, sector, item)}
                  reorder={canEdit && !hasFilters && (items => saveOrder('climbs', items))}>
                  {climbRow}
                </BoulderList>
              ) : visibleCount === 0 && (hasFilters || (sector ? !sector.climbs.length : crag ? !crag.sectors.length : !crags.length)) ? (
                <div className="empty"><p>{hasFilters ? 'No climbs match these filters.' : 'No climbs available here yet.'}</p></div>
              ) : sector || hasFilters ? (
                <OrderList className="cards" label="Climbs" onTransfer={transferClimb} actions={item => remove(crag, sector, item)} items={sector?.climbs ?? []}
                  onOrder={canEdit && sector && !hasFilters ? items => saveOrder('climbs', items) : null}>{listedRoutes.map(({ area, group, item }) => {
                  const href = linkTo(area.id, group.id, item.id);
                  if (sectorPage) return climbRow(item);
                  return <a className="card" key={href} href={href}>
                    <span className="grade">{item.grade}</span>
                    <span><strong>{item.name}</strong><small>{sector
                      ? [item.type, item.lengthMetres && `${item.lengthMetres} m`].filter(Boolean).join(' · ')
                      : [!crag && area.name, group.name].filter(Boolean).join(' · ')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</OrderList>
              ) : crag ? (
                <OrderList className="cards" label="Sectors" actions={group => remove(crag, group)} items={crag.sectors}
                  onOrder={canEdit ? items => saveOrder('sectors', items) : null}>{crag.sectors.map(group => (
                  <a className="card" key={group.id} href={linkTo(crag.id, group.id)}>
                    <AreaPhoto area={group} />
                    <span><strong>{group.name}</strong><small>{group.rocks?.length ? plural(group.rocks.length, 'boulder') + ' · ' : ''}{plural(group.climbs.length, 'climb')}</small></span>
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
              {canEdit && !sectorPage && topos}
              {photos}
              {details}
              {!canEdit && !sectorPage && topos}
            </>
          ) : status === 'error' ? (
            <div className="empty" role="alert"><p>The guide could not load.</p><button type="button" onClick={loadGuide}>Try again</button></div>
          ) : <p role="status">Loading guide…</p>}
          {canEdit && detailEntry && <EntryTools key={selectionPath} guide={guide} crag={crag} sector={sector}
            climb={climb} save={editor.save} go={goAfterEdit} />}
        </aside>
        <div className="visual-panel">
          {desktop && (facePicker || navInPanel)
            ? <div className="sector-tools">{facePicker}{viewSwitch}{navInPanel && climbNavigation}</div>
            : !switchInHeader && viewSwitch}
          {desktop && topoPage && <div className="sector-topo" hidden={mobileView === 'map'}>{topos}</div>}
          {(desktop || mapOpened || mobileView === 'map') && <Suspense fallback={<section className="map" aria-label="Climbing overview map"><p className="map-status" role="status">Loading map…</p></section>}>
            <Terrain allCrags={crags} groups={mapGroups} crag={crag} sector={sector} climb={climb}
              onBoulder={selectBoulder}
              onCrag={area => navigate(linkTo(area.id))}
              onSector={(group, area) => navigate(linkTo(area.id, group.id))}
              onClimb={(item, group, area) => navigate(linkTo(area.id, group.id, item.id))}
              pinRock={canEdit ? pinRock : null}
              openEditor={canEdit && mapTool?.path === selectionPath && (!mapTool.rockId || pinRock) ? mapTool.mode : null}
              setEditor={mode => setMapTool(mode ? { path: selectionPath, mode } : null)}
              onSaveParking={canEdit && crag && !sector ? saveParking : undefined}
              pathFocus={pathFocus}
              onSaveApproach={canEdit && crag && !climb ? shape => saveEntry({
                approachPath: shape.remove ? null : { type: 'LineString', coordinates: shape.points }
              }) : undefined}
              onSaveOutline={canEdit && crag && !climb ? saveOutline : undefined}
              onSaveLocation={canEdit && crag ? saveLocation : undefined} />
          </Suspense>}
        </div>
      </main>
      {canEdit && tool === 'draw' && climb && <TopoEditor sector={sector}
        crag={crag} climb={climb} close={() => setTool(null)} save={saveNewTopo} />}
      {canEdit && tool === 'boulder' && sector && <BoulderEditor crag={crag} sector={sector} place={placeBoulder} {...boulderForm}
        saveSectors={sectors => saveOrder('sectors', sectors)}
        close={() => setTool(null)} save={saveEntry} />}
      {canEdit && tool && !['draw','boulder'].includes(tool) && <CreateDialog rock={newClimbRock} initialKind={tool} currentFace={showTopo ? face : null} guide={guide}
        crag={crag} sector={sector} go={goAfterEdit} save={editor.save} close={() => { setTool(null); setNewClimbRock(null); }} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
