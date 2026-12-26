import { useState, useEffect, useEffectEvent, useMemo, useCallback } from 'react';
import type { Climb, Photo } from '../guide/types.ts';
import type { GuidePage } from '../navigation/useGuidePage.ts';
import { useArrowNavigation, useSwipe } from '../navigation/GuideNavigation.jsx';
import { boulderLabels, boulderPhotos, orderedTopoPhotos } from '../climbing/boulders.ts';
import FacePicker from './FacePicker.tsx';
import { entryPhotos, sharedTopoLines } from './topoGeometry.js';
export type TopoLine = { sectorId: string; climbId: string; routeNumber?: number };
export function useTopoViews(
  page: GuidePage,
  desktop: boolean,
  mapVisible: boolean,
  setSectorView: (view: 'topo' | 'map') => void,
) {
  const { selection, crag, sector, climb, selectionPath } = page;
  const detailEntry = climb ?? sector ?? crag;
  const [faceSrc, setFaceSrc] = useState<string | null>(null);
  const [previewRoute, setPreviewRoute] = useState<string | null>(null);
  useEffect(() => setPreviewRoute(null), [selectionPath]);
  const openSelectedRock = useEffectEvent(() => {
    if (selection[2] !== 'rock' || !sector) return;
    const rock = sector.rocks?.find((item) => item.id === selection[3]);
    const photo = rock && boulderPhotos(sector, rock)[0];
    if (photo) {
      setFaceSrc(photo.src);
      setSectorView('topo');
    }
  });
  useEffect(() => {
    openSelectedRock();
  }, [selection, sector?.id]);

  const sharedLines: Map<string, TopoLine[]> = useMemo(() => sharedTopoLines(crag, climb), [crag, climb]);
  const { topos: rawTopos, gallery, editable } = entryPhotos(detailEntry, sharedLines);
  const labels = useMemo(() => boulderLabels(sector), [sector]);
  const topoPhotos = orderedTopoPhotos(rawTopos, labels);
  const topoPage = Boolean(sector && topoPhotos.length);
  const sectorPage = topoPage && !climb;
  const showTopo = sectorPage && !mapVisible;
  const face = topoPhotos.find((photo) => photo.src === faceSrc) ?? topoPhotos[0];
  // Keep the same face when opening a climb or returning to its sector.
  useEffect(() => {
    if (climb && face) setFaceSrc(face.src);
  }, [climb, face]);
  const faceLines = sharedLines.get(face?.src) ?? [];
  const visibleRoutes = new Set(faceLines.map((line) => line.climbId));
  const multipleFaces = showTopo && topoPhotos.length > 1;
  const faceIndex = multipleFaces ? topoPhotos.indexOf(face) : -1;
  const previousFace = topoPhotos[faceIndex - 1]?.src;
  const nextFace = multipleFaces ? topoPhotos[faceIndex + 1]?.src : undefined;
  const chooseFace = useCallback((src: string) => {
    setPreviewRoute(null);
    setFaceSrc(src);
  }, []);
  useArrowNavigation(previousFace, nextFace, chooseFace);
  useSwipe('#entry-topo', !desktop && previousFace, !desktop && nextFace, chooseFace);
  const facePicker = topoPage && !mapVisible && topoPhotos.length > 1 && (
    <FacePicker
      labels={labels}
      photos={topoPhotos}
      current={face}
      sharedLines={climb ? sharedTopoLines(crag) : sharedLines}
      choose={chooseFace}
    />
  );
  function previewClimb(item: Climb) {
    if (!showTopo || document.querySelector('#entry-topo .topo-editor')) return;
    const match = topoPhotos.find((photo) =>
      sharedLines.get(photo.src)?.some((line) => line.climbId === item.id),
    );
    if (match) setFaceSrc(match.src);
    setPreviewRoute(match ? item.id : null);
  }
  function showBoulder(photo: Photo) {
    chooseFace(photo.src);
    setSectorView('topo');
    if (!desktop) window.scrollTo(0, 0);
  }
  return {
    multipleFaces,
    sectorPage,
    face,
    showBoulder,
    showTopo,
    visibleRoutes,
    previewRoute,
    previewClimb,
    setPreviewRoute,
    topoPhotos,
    topoPage,
    facePicker,
    sharedLines,
    gallery,
    editable,
  };
}
