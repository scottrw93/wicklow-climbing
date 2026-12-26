import type { Finding } from './quality/checkGuide.ts';
import type { Guide, Crag, Sector, Climb, Boulder, Photo, Point } from './guide/types.ts';
import GuideList from './guide/GuideList.jsx';
import EntryHeader from './guide/EntryHeader.jsx';
import EntryDetails from './guide/EntryDetails.jsx';
import EntryPhotos from './photos/EntryPhotos.jsx';
import GuideMap from './maps/GuideMap.jsx';
import { BoulderEditor } from './climbing/BoulderList.jsx';
import { boulderPhotos } from './climbing/boulders.ts';
import CreateDialog from './editing/CreateEntry.jsx';
import TopoEditor from './topos/TopoEditor.jsx';
import EntryTools from './editing/EntryTools.jsx';
import { useDraft } from './editing/useDraft.ts';
import TopBar from './navigation/TopBar.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import ClimbPhotos from './topos/ClimbPhotos.jsx';
import { useGuidePage } from './navigation/useGuidePage.ts';
import { ClimbNavigation, linkTo, useGuidePosition } from './navigation/GuideNavigation.jsx';
import ClimbDetail from './climbing/ClimbDetail.jsx';
import { useTopoViews, type TopoLine } from './topos/useTopoViews.tsx';
import { guideActions } from './editing/guideActions.ts';
import { allTypes, searchGuide } from './guide/guideSearch.ts';
import { useMedia } from './useMedia.ts';
import { usePublishedGuide } from './guide/usePublishedGuide.ts';

type Tool =
  | { kind: 'draw' }
  | { kind: 'crag' | 'sector' | 'climb'; rock?: Boulder }
  | { kind: 'boulder'; rock?: Boulder; initialClimb?: Climb };
type MapTool = { path: string; mode: 'location' | 'outline' | 'parking' | 'approach'; rockId?: string };
const sectorViewKey = 'wicklow.sectorView';

function readSectorView(): 'map' | 'topo' {
  try {
    return localStorage.getItem(sectorViewKey) === 'map' ? 'map' : 'topo';
  } catch {
    return 'topo';
  }
}

export default function App() {
  const { published, status, retry } = usePublishedGuide();
  const editor = useDraft(published);
  const desktop = useMedia('(min-width: 721px)');
  const hasPointer = useMedia('(hover: hover) and (pointer: fine)');
  const desktopEditor = desktop && hasPointer && !import.meta.env.VITE_GUIDE_PREVIEW;
  const canEdit = desktopEditor && editor.editing;
  const guide: Guide | null = canEdit ? editor.guide : published;
  const [search, setSearch] = useState('');
  const [type, setType] = useState(allTypes);
  const [mapOpened, setMapOpened] = useState(false);
  const [picker, setPicker] = useState(false);
  const [guideView, setGuideView] = useState('list');
  const [sectorView, setSectorView] = useState(readSectorView);

  function chooseSectorView(view: 'topo' | 'map') {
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
  const pendingDraw = useRef<string | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  useEffect(() => {
    if (!canEdit) setTool(null);
  }, [canEdit]);
  const [pathFocus, setPathFocus] = useState(0);
  const [mapTool, setMapTool] = useState<MapTool | null>(null);
  useEffect(() => {
    if (!canEdit) setMapTool(null);
  }, [canEdit]);
  const [showClimbMap, setShowClimbMap] = useState(false);
  const [newTopo, setNewTopo] = useState<{ path: string; photoSrc: string } | null>(null);
  const page = useGuidePage(guide, (path) => {
    setTool(pendingDraw.current === location.hash ? { kind: 'draw' } : null);
    pendingDraw.current = null;
    setMapTool((tool) => (tool?.path === path ? tool : null));
    setGuideView('list');
    setNewTopo(null);
  });
  const { crags, crag, sector, climb, currentRock, selectionPath } = page;
  const newlySaved = newTopo?.path === selectionPath;
  useEffect(() => {
    if (newlySaved) document.getElementById('entry-topo')?.scrollIntoView({ block: 'nearest' });
  }, [newlySaved, newTopo]);

  const matches = useMemo(
    () => searchGuide(crags, crag, sector, search, type),
    [crags, crag, sector, search, type],
  );
  const { mapGroups, climbCount } = matches;
  const filters = { ...matches, search, setSearch, type, setType, resetFilters };

  function navigate(href: string) {
    if (location.hash === href) setGuideView('list');
    else location.hash = href;
  }

  function resetFilters() {
    setSearch('');
    setType(allTypes);
  }

  function goHome() {
    resetFilters();
    setGuideView('list');
  }

  const actions = guideActions(guide, editor.save, crag, sector, climb);
  const { saveOrder, saveEntry, saveTopo, saveRouteTopo } = actions;

  function openBoulder(rock?: Boulder, initialClimb?: Climb) {
    setTool({ kind: 'boulder', rock, initialClimb });
  }
  function saveNewTopo(photo: Photo, points: Point[] | null) {
    saveRouteTopo(photo, points);
    setMapTool(null);
    setShowClimbMap(false);
    setNewTopo({ path: selectionPath, photoSrc: photo.src });
  }

  function placeBoulder(rock: Boulder) {
    setSectorView('map');
    setMapTool({ path: selectionPath, mode: 'location', rockId: rock.id });
  }
  function placePin(path: string) {
    if (path.split('/').length === 3) setShowClimbMap(true);
    if (path.split('/').length === 2) setSectorView('map');
    setMapTool({ path, mode: 'location' });
  }

  function openFinding(issue: Finding) {
    resetFilters();
    const [sectorPath, rockId] = issue.path.split('/rock/');
    const pin = canEdit && issue.check === 'coordinates';
    const href = '#' + (pin ? sectorPath : issue.path);
    if (pin) {
      setSectorView('map');
      setMapTool({ path: sectorPath, mode: 'location', rockId });
    } else if (canEdit && issue.check === 'topo') {
      if (location.hash === href) setTool({ kind: 'draw' });
      else pendingDraw.current = href;
    }
    navigate(href);
  }

  function goAfterEdit(href: string, place = false, draw = false) {
    if (draw) pendingDraw.current = href;
    resetFilters();
    if (place) placePin(href.slice(1));
    navigate(href);
  }

  const detailEntry = climb || sector || crag;
  const details = detailEntry && (
    <EntryDetails
      key={'details:' + selectionPath}
      page={page}
      actions={canEdit ? actions : null}
      place={() => placePin(selectionPath)}
    />
  );
  const mapVisible = climb ? showClimbMap : sectorView === 'map';
  const topo = useTopoViews(page, desktop, mapVisible, setSectorView);
  const {
    face,
    topoPhotos,
    topoPage,
    sectorPage,
    facePicker,
    sharedLines,
    showBoulder,
    showTopo,
    previewRoute,
    setPreviewRoute,
    gallery,
    editable,
  } = topo;
  function showApproach(draw: boolean) {
    if (sectorPage) setSectorView('map');
    else if (!desktop) openMap();
    setPathFocus((n) => n + 1);
    if (draw) setMapTool({ path: selectionPath, mode: 'approach' });
  }
  const mobileView = topoPage ? (mapVisible ? 'map' : 'list') : guideView;
  useGuidePosition(selectionPath, mobileView, detailEntry?.name, status === 'ready');
  function selectBoulder(rock: Boulder, group: Sector, area: Crag) {
    const href = linkTo(area.id, group.id, 'rock', rock.id);
    if (location.hash === href) {
      const photo = boulderPhotos(group, rock)[0];
      if (photo) showBoulder(photo);
    } else navigate(href);
  }
  const climbNavigation = climb && (
    <ClimbNavigation crag={crag} sector={sector} climb={climb} openPicker={() => setPicker(true)} />
  );
  const navInPanel = Boolean(desktop && topoPage && climb);
  const switchInHeader = topoPage && !desktop && mobileView === 'list';
  function switchView(map: boolean) {
    if (!topoPage) return map ? openMap() : setGuideView('list');
    if (climb) setShowClimbMap(map);
    else chooseSectorView(map ? 'map' : 'topo');
  }
  const viewSwitch = (topoPage || !desktop) && (
    <nav
      className={desktop || switchInHeader ? 'sector-switch' : 'mobile-toggle'}
      aria-label={climb ? 'Climb view' : sectorPage ? 'Sector view' : 'View'}
    >
      <button type="button" aria-pressed={mobileView === 'list'} onClick={() => switchView(false)}>
        {topoPage ? 'Topo' : 'Guide'}
      </button>
      <button type="button" aria-pressed={mobileView === 'map'} onClick={() => switchView(true)}>
        Map
      </button>
    </nav>
  );
  const onSaveTopo = canEdit && climb ? saveTopo : undefined;
  const topos = (
    <ClimbPhotos
      key={String(canEdit)}
      entryKey={selectionPath}
      id="entry-topo"
      title="Topo"
      onRoute={
        crag && (sectorPage || climb)
          ? (line: TopoLine) => navigate(linkTo(crag.id, line.sectorId, line.climbId))
          : undefined
      }
      previewRoute={showTopo ? previewRoute : null}
      onPreview={showTopo ? setPreviewRoute : undefined}
      photos={topoPage ? [face] : topoPhotos}
      onSave={onSaveTopo}
      newlySavedPhoto={canEdit && newlySaved ? newTopo.photoSrc : undefined}
      fitOnScreen={topoPage}
      routeNumber={climb?.topoNumber}
      sharedLines={sharedLines}
    />
  );
  const photos = detailEntry && (
    <EntryPhotos
      key={'photos:' + selectionPath}
      page={page}
      gallery={gallery}
      editable={editable}
      saveEntry={canEdit ? saveEntry : null}
    />
  );
  return (
    <>
      <TopBar
        openFinding={openFinding}
        page={page}
        editor={desktopEditor && published ? editor : null}
        picker={picker}
        setPicker={setPicker}
        goHome={goHome}
        onLoad={() => {
          goHome();
          setMapTool(null);
          navigate('#');
        }}
        choose={(href) => {
          resetFilters();
          navigate(href);
        }}
      />
      <main
        className={`workspace mobile-${mobileView} ${topoPage ? 'sector-page' : ''} ${climb ? 'climb-page' : ''}`}
      >
        <aside className={canEdit ? 'sidebar' : 'sidebar reader'} aria-label="Climbing guide">
          <EntryHeader
            page={page}
            actions={canEdit ? actions : null}
            goHome={goHome}
            climbCount={climbCount}
            viewSwitch={switchInHeader && viewSwitch}
            showApproach={showApproach}
          >
            {topoPage && !desktop && (
              <>
                {facePicker}
                {topos}
              </>
            )}
          </EntryHeader>
          {climb ? (
            <ClimbDetail
              selectionPath={selectionPath}
              crag={crag}
              sector={sector}
              climb={climb}
              currentRock={currentRock}
              save={canEdit ? saveEntry : null}
              onOrder={canEdit ? (items: Climb[]) => saveOrder('climbs', items) : null}
              navigation={!navInPanel && climbNavigation}
              details={details}
              photos={photos}
            />
          ) : status === 'ready' ? (
            <>
              <GuideList
                page={page}
                filters={filters}
                topo={topo}
                desktop={desktop}
                editing={
                  canEdit
                    ? {
                        save: editor.save,
                        saveOrder,
                        openBoulder,
                        placeBoulder,
                        addEntry: (kind: 'crag' | 'sector' | 'climb', rock?: Boulder) =>
                          setTool({ kind, rock }),
                      }
                    : null
                }
              />
              {canEdit && !sectorPage && topos}
              {photos}
              {details}
              {!canEdit && !sectorPage && topos}
            </>
          ) : status === 'error' ? (
            <div className="empty" role="alert">
              <p>The guide could not load.</p>
              <button type="button" onClick={retry}>
                Try again
              </button>
            </div>
          ) : (
            <p role="status">Loading guide…</p>
          )}
          {canEdit && detailEntry && (
            <EntryTools
              key={'tools:' + selectionPath}
              guide={guide}
              crag={crag}
              sector={sector}
              climb={climb}
              save={editor.save}
              go={goAfterEdit}
            />
          )}
        </aside>
        <div className="visual-panel">
          {desktop && (facePicker || navInPanel) ? (
            <div className="sector-tools">
              {facePicker}
              {viewSwitch}
              {navInPanel && climbNavigation}
            </div>
          ) : (
            !switchInHeader && viewSwitch
          )}
          {desktop && topoPage && (
            <div className="sector-topo" hidden={mobileView === 'map'}>
              {topos}
            </div>
          )}
          {(desktop || mapOpened || mobileView === 'map') && (
            <GuideMap
              page={page}
              groups={mapGroups}
              navigate={navigate}
              selectBoulder={selectBoulder}
              mapTool={mapTool}
              setMapTool={setMapTool}
              actions={canEdit ? actions : null}
              pathFocus={pathFocus}
            />
          )}
        </div>
      </main>
      {canEdit && tool?.kind === 'draw' && climb && (
        <TopoEditor
          sector={sector}
          crag={crag}
          climb={climb}
          close={() => setTool(null)}
          save={saveNewTopo}
        />
      )}
      {canEdit && tool?.kind === 'boulder' && sector && (
        <BoulderEditor
          crag={crag}
          sector={sector}
          place={placeBoulder}
          rock={tool.rock}
          initialClimb={tool.initialClimb}
          saveSectors={(sectors: Sector[]) => saveOrder('sectors', sectors)}
          close={() => setTool(null)}
          save={saveEntry}
        />
      )}
      {canEdit && tool && tool.kind !== 'draw' && tool.kind !== 'boulder' && (
        <CreateDialog
          rock={tool.rock}
          initialKind={tool.kind}
          currentFace={showTopo ? face : null}
          guide={guide}
          crag={crag}
          sector={sector}
          go={goAfterEdit}
          save={editor.save}
          close={() => {
            setTool(null);
          }}
        />
      )}
    </>
  );
}
