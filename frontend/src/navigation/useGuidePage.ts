import { useEffect, useEffectEvent, useState } from 'react';
import { boulderFor } from '../climbing/boulders.ts';
import type { Guide, Crag } from '../guide/types.ts';
import { linkTo } from './GuideNavigation.jsx';
const emptyCrags: Crag[] = [];
function readSelection() {
  return location.hash.slice(1).split('/');
}

export function useGuidePage(guide: Guide | null, onNavigate: (path: string) => void) {
  const [selection, setSelection] = useState(readSelection);
  const reset = useEffectEvent(onNavigate);
  useEffect(() => {
    const updateSelection = () => {
      const next = readSelection();
      setSelection(next);
      reset(next.join('/'));
    };
    window.addEventListener('hashchange', updateSelection);
    return () => window.removeEventListener('hashchange', updateSelection);
  }, []);
  const crags = guide?.crags ?? emptyCrags;
  const crag = crags.find((item) => item.id === selection[0]);
  const sector = crag?.sectors.find((item) => item.id === selection[1]);
  // Old sector links can follow a boulder into its new sector.
  useEffect(() => {
    if (!crag || sector || !selection[1]) return;
    const id = crag.id === 'the-scalp' && selection[1] === 'gnarly-oak' ? 'gnarly-rocks' : selection[1];
    const matches = crag.sectors.filter((group) => group.rocks?.some((rock) => rock.id === id));
    if (matches.length !== 1) return;
    const group = matches[0];
    const route = group.climbs.find((item) => item.id === selection[2] && item.rockId === id);
    location.replace(linkTo(crag.id, group.id, ...(route ? [route.id] : ['rock', id])));
  }, [crag, sector, selection]);
  const climb = selection[3] ? undefined : sector?.climbs.find((item) => item.id === selection[2]);
  const currentRock = boulderFor(sector, climb);
  return { guide, crags, crag, sector, climb, currentRock, selection, selectionPath: selection.join('/') };
}
export type GuidePage = ReturnType<typeof useGuidePage>;
