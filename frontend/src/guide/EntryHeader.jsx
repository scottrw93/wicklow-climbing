import BookSettings from '../editing/BookSettings.jsx';
import { GradeEditor } from '../editing/GradeFields.jsx';
import { QuickText } from '../editing/QuickEdit.jsx';
import Approach from './Approach.jsx';
import { plural } from './labels.ts';
import { linkTo } from '../navigation/GuideNavigation.jsx';

export default function EntryHeader({
  page,
  actions,
  goHome,
  climbCount,
  viewSwitch,
  showApproach,
  children,
}) {
  const { guide, crags, crag, sector, climb, currentRock, selectionPath } = page;
  const detailEntry = climb ?? sector ?? crag;
  const grouped = Boolean(sector?.rocks?.length);
  const canEdit = Boolean(actions);
  const { saveEntry, saveRegion } = actions ?? {};
  return (
    <>
      {crag && (
        <div className="guide-nav">
          <nav className="breadcrumbs" aria-label="Guide location">
            <a href="#" onClick={goHome}>
              {guide.name}
            </a>
            {sector && (
              <>
                <b aria-hidden="true">/</b>
                <a href={linkTo(crag.id)}>{crag.name}</a>
              </>
            )}
            {climb && (
              <>
                <b aria-hidden="true">/</b>
                <a href={linkTo(crag.id, sector.id)}>{sector.name}</a>
              </>
            )}
            {currentRock && (
              <>
                <b aria-hidden="true">/</b>
                <a href={linkTo(crag.id, sector.id, 'rock', currentRock.id)}>{currentRock.name}</a>
              </>
            )}
          </nav>
          {viewSwitch}
        </div>
      )}
      <div className="entry-heading">
        {climb?.topoNumber && (
          <span className="route-index" aria-label={'Climb ' + climb.topoNumber}>
            {climb.topoNumber}
          </span>
        )}
        {canEdit && guide ? (
          <div className="editable-title" key={selectionPath}>
            <QuickText
              label={detailEntry ? 'Name' : 'Region'}
              field="name"
              type="text"
              heading
              required
              entry={detailEntry ?? guide}
              save={detailEntry ? saveEntry : saveRegion}
              className="title-field"
            />
            {climb && <GradeEditor entry={climb} save={saveEntry} />}
            {!detailEntry && (
              <QuickText
                label="Country"
                field="country"
                type="text"
                required
                entry={guide}
                save={saveRegion}
                className="country-field"
              />
            )}
          </div>
        ) : (
          <h1 aria-live="polite">
            {detailEntry?.name ?? 'Explore ' + (guide?.name ?? 'Wicklow')}
            {climb && (
              <>
                {' '}
                <span className="grade climb-grade">{climb.grade}</span>
              </>
            )}
          </h1>
        )}
      </div>
      {canEdit && guide && !detailEntry && <BookSettings guide={guide} save={saveRegion} />}
      {children}
      {!climb && !(canEdit && detailEntry) && (
        <p className="intro">
          {detailEntry?.description ||
            (grouped
              ? plural(sector.rocks.length, 'boulder') + ' · ' + plural(sector.climbs.length, 'climb')
              : sector
                ? `Climbs in ${sector.name}.`
                : !crag && guide
                  ? `${plural(crags.length, 'crag')} · ${plural(crags.flatMap((area) => area.sectors).length, 'sector')} · ${plural(climbCount, 'climb')}`
                  : '')}
        </p>
      )}

      {canEdit && detailEntry && !climb && (
        <QuickText
          key={'text-' + selectionPath}
          entry={detailEntry}
          label="Description"
          field="description"
          save={saveEntry}
        />
      )}
      {crag && !climb && (
        <Approach
          key={'approach-' + selectionPath}
          entry={detailEntry}
          save={canEdit ? saveEntry : null}
          showPath={() => showApproach(false)}
          drawPath={() => showApproach(true)}
        />
      )}
      {guide?.isDemo && (
        <div className="demo">
          <strong>Demo guide</strong>
          <span>Contains sample climbs and locations.</span>
        </div>
      )}
    </>
  );
}
