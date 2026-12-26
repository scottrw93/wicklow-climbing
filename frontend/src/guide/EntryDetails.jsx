import GuideDetails from './GuideDetails.jsx';
import EditableDetails from '../editing/EditableDetails.jsx';
import { guideNotes } from './climbMarkers.ts';
export default function EntryDetails({ page, actions, place }) {
  const { crag, sector, climb, selectionPath } = page;
  const detailEntry = climb ?? sector ?? crag;
  const { saveEntry, saveLocation, saveParking } = actions ?? {};
  const kind = climb ? 'climb' : sector ? 'sector' : 'crag';
  const informationTitle = {
    climb: 'Route information',
    sector: 'Sector information',
    crag: 'Crag information',
  }[kind];
  const guideDetails = guideNotes(detailEntry, crag);
  return actions ? (
    <EditableDetails
      key={selectionPath}
      title={informationTitle}
      entry={detailEntry}
      kind={kind}
      crag={crag}
      save={saveEntry}
      saveParking={saveParking}
      saveLocation={saveLocation}
      place={place}
    />
  ) : (
    <GuideDetails
      title={informationTitle}
      entry={detailEntry}
      details={
        climb?.lengthMetres
          ? [{ label: 'Length', text: `${climb.lengthMetres} m` }, ...guideDetails]
          : guideDetails
      }
    />
  );
}
