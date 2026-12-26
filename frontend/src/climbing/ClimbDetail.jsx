import { SectorRoutes, linkTo } from '../navigation/GuideNavigation.jsx';
import { QuickText } from '../editing/QuickEdit.jsx';

export default function ClimbDetail({
  crag,
  sector,
  climb,
  currentRock,
  selectionPath,
  save,
  onOrder,
  navigation,
  details,
  photos,
}) {
  return (
    <article className="climb-detail">
      <div className="route-info">
        {save ? (
          <div key={selectionPath}>
            <QuickText entry={climb} label="Start" field="start" save={save} />
            <QuickText entry={climb} label="Route line" field="line" save={save} />
            <QuickText entry={climb} label="Description" field="description" save={save} />
          </div>
        ) : (
          <>
            {climb.start && (
              <>
                <h2>Start</h2>
                <p>{climb.start}</p>
              </>
            )}
            {climb.line && (
              <>
                <h2>Line</h2>
                <p className="route-line">{climb.line}</p>
              </>
            )}
            {climb.description && <p>{climb.description}</p>}
          </>
        )}
        {!save && climb.locationNote && <p className="location-note">{climb.locationNote}</p>}
        {details}
      </div>
      <div className="result-heading">
        <h2>{currentRock ? 'Climbs on ' + currentRock.name : 'Climbs'}</h2>
        {navigation}
      </div>
      <SectorRoutes crag={crag} sector={sector} climb={climb} onOrder={onOrder} />
      {currentRock && (
        <a className="sector-return" href={linkTo(crag.id, sector.id)}>
          All boulders in {sector.name} →
        </a>
      )}
      {photos}
    </article>
  );
}
