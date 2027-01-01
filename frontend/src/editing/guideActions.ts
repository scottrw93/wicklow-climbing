import type {
  Boulder,
  Climb,
  Coordinates,
  Crag,
  Entry,
  Guide,
  Parking,
  Photo,
  Point,
  Sector,
} from '../guide/types.ts';
import {
  attachTopo,
  attachRouteTopo,
  editDetails,
  editOutline,
  numberClimbs,
  positionClimb,
} from './guideDraft.js';

type Order = ['crags', Crag[]] | ['sectors', Sector[]] | ['climbs', Climb[]];
type Fields = Entry & Pick<Sector, 'approachMinutes' | 'approachPath' | 'rocks'> & Partial<Climb>;
type Changes = { [K in keyof Fields]?: Fields[K] | null };

function replace<T extends Entry>(items: T[], next: T) {
  return items.map((item) => (item.id === next.id ? next : item));
}

// Save the changed branch in one undo step. Other branches retain their identities.
export function guideActions(
  guide: Guide | null,
  save: (next: Guide) => void,
  crag?: Crag,
  sector?: Sector,
  climb?: Climb,
) {
  function currentGuide() {
    if (!guide) throw new Error('Wait for the guide to load.');
    return guide;
  }
  const entry = climb ?? sector ?? crag;
  function saveCrag(next: Crag) {
    save({ ...currentGuide(), crags: replace(currentGuide().crags, next) });
  }
  function saveSector(next: Sector) {
    if (!crag) throw new Error('Choose a crag.');
    saveCrag({ ...crag, sectors: replace(crag.sectors, next) });
  }
  function updateEntry(update: <T extends Entry>(item: T) => T) {
    if (climb && sector) saveSector({ ...sector, climbs: replace(sector.climbs, update(climb)) });
    else if (sector) saveSector(update(sector));
    else if (crag) saveCrag(update(crag));
    else throw new Error('Choose a guide entry.');
  }
  function saveOrder(...[field, items]: Order) {
    if (field === 'crags') save({ ...currentGuide(), crags: items });
    else if (field === 'sectors' && crag) saveCrag({ ...crag, sectors: items });
    else if (field === 'climbs' && sector) saveSector({ ...sector, climbs: numberClimbs(items) });
    else throw new Error('Choose a parent before reordering.');
  }
  function saveRegion(fields: Partial<Pick<Guide, 'country' | 'name' | 'book'>>) {
    save({ ...currentGuide(), ...fields });
  }
  function saveEntry(changes: Changes) {
    if (climb && sector && 'topoNumber' in changes) {
      saveSector({ ...sector, climbs: positionClimb(sector.climbs, climb, changes.topoNumber) });
      return;
    }
    updateEntry((item) => editDetails(item, changes));
  }
  function saveTopo(photoSrc: string, points: Point[] | null) {
    const photo = entry?.photos?.find((item) => item.src === photoSrc);
    if (!photo) throw new Error('Choose a photo on this entry.');
    updateEntry((item) => attachTopo(item, photo, points));
  }
  function saveOutline(shape: { remove: true } | { remove?: false; points: Point[] }) {
    saveEntry({
      outline: shape.remove ? null : { type: 'Polygon', coordinates: editOutline(shape.points).coordinates },
    });
  }
  function saveLocation(coordinates: Coordinates | null, pinRock?: Boulder) {
    const fields = {
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
      locationPrecision: null,
    };
    if (pinRock) {
      if (!sector?.rocks?.some((r) => r.id === pinRock.id)) throw new Error('Choose a boulder.');
      saveSector({ ...sector, rocks: replace(sector.rocks, editDetails(pinRock, fields)) });
    } else saveEntry(fields);
  }
  function saveParking(coordinates: Parking | null) {
    if (!crag) throw new Error('Choose a crag.');
    saveCrag(editDetails(crag, { parking: coordinates ? { ...crag.parking, ...coordinates } : null }));
  }
  function saveRouteTopo(photo: Photo, points: Point[] | null) {
    if (!sector || !climb) throw new Error('Choose a climb.');
    saveSector(attachRouteTopo(sector, climb.id, photo, points));
  }
  return {
    saveRegion,
    saveOrder,
    saveEntry,
    saveTopo,
    saveRouteTopo,
    saveParking,
    saveLocation,
    saveOutline,
  };
}
