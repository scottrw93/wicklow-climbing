import GuideImage from '../photos/GuideImage.tsx';
import OrderList from '../editing/OrderList.jsx';
import { moveToBoulder } from '../climbing/boulders.ts';
import { BoulderList } from '../climbing/BoulderList.jsx';
import { linkTo } from '../navigation/GuideNavigation.jsx';
import EntryTools from '../editing/EntryTools.jsx';
import { isTopoPhoto } from '../topos/topoGeometry.js';
import { plural } from './labels.ts';
function AreaPhoto({ area }) {
  const group = area.sectors?.[0] ?? area;
  const photos = [...(area.photos ?? []), ...(area.sectors ? (group.photos ?? []) : [])];
  const src =
    photos.find(
      (photo) =>
        !isTopoPhoto(photo) && !group.climbs?.some((item) => item.photos?.some((p) => p.src === photo.src)),
    )?.src ??
    group.climbs?.[0]?.photos?.[0]?.src ??
    photos[0]?.src;
  return (
    <span className="area-photo" aria-hidden="true">
      {src && (
        <GuideImage
          src={src}
          alt=""
          loading="lazy"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
    </span>
  );
}

export default function GuideList({ page, filters, topo, desktop, editing }) {
  const { guide, crags, crag, sector } = page;
  const { search, setSearch, type, setType, results, types, hasFilters, resetFilters } = filters;
  const {
    multipleFaces,
    sectorPage,
    face,
    showBoulder,
    showTopo,
    visibleRoutes,
    previewRoute,
    previewClimb,
    setPreviewRoute,
  } = topo;
  const canEdit = Boolean(editing);
  const { saveOrder, openBoulder, placeBoulder, addEntry } = editing ?? {};
  const visibleCount = results.length;
  const grouped = Boolean(sector?.rocks?.length);
  const bouldering =
    grouped ||
    sector?.climbs.some((item) => item.type === 'Boulder') ||
    (sector &&
      !sector.climbs.length &&
      crag.sectors.some((s) => s.climbs.some((item) => item.type === 'Boulder')));
  const transferClimb =
    canEdit &&
    sector &&
    bouldering &&
    !hasFilters &&
    ((item, rockId) => {
      if (!rockId) openBoulder(null, item);
      else saveOrder('climbs', moveToBoulder(sector, item, rockId));
    });
  // Keep the list stationary beneath a mouse. On phones show this side first.
  const listedRoutes =
    multipleFaces && !desktop
      ? [...results].sort(
          (a, b) => Number(visibleRoutes.has(b.item.id)) - Number(visibleRoutes.has(a.item.id)),
        )
      : results;
  function climbRow(item) {
    const href = linkTo(crag.id, sector.id, item.id);
    return (
      <a
        key={href}
        href={href}
        className="card sector-climb"
        data-preview={(showTopo && previewRoute === item.id) || undefined}
        data-other-face={(multipleFaces && !visibleRoutes.has(item.id)) || undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') previewClimb(item);
        }}
        onPointerLeave={() => setPreviewRoute(null)}
        onFocus={(event) => {
          if (event.target.matches(':focus-visible')) previewClimb(item);
        }}
        onBlur={() => setPreviewRoute(null)}
      >
        <span className="route-index">{item.topoNumber ?? '–'}</span>
        <strong>{item.name}</strong>
        <small>{item.lengthMetres && `${item.lengthMetres} m`}</small>
        <span className="grade">{item.grade}</span>
      </a>
    );
  }
  const add = (type) =>
    canEdit && (
      <button className="section-add" onClick={() => addEntry(type)}>
        + Add {type}
      </button>
    );
  const remove = (area, group, route) => (
    <EntryTools row guide={guide} crag={area} sector={group} climb={route} save={editing?.save} />
  );
  return (
    <>
      <label className="search">
        <span aria-hidden="true" className="search-icon" />
        <input
          type="search"
          placeholder="Search crags, sectors or climbs"
          aria-label="Search crags, sectors or climbs"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {(!grouped || sector.climbs.some((item) => item.type !== 'Boulder') || hasFilters) && (
        <div className="types" role="group" aria-label="Climb type">
          {types.map((label) => (
            <button key={label} type="button" aria-pressed={type === label} onClick={() => setType(label)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="result-heading">
        <h2>{grouped ? 'Boulders' : sector || hasFilters ? 'Climbs' : crag ? 'Sectors' : 'Crags'}</h2>
        {!hasFilters && !grouped && add(sector ? 'climb' : crag ? 'sector' : 'crag')}
        <div className="result-count">
          {hasFilters && (
            <button type="button" onClick={resetFilters}>
              Clear filters
            </button>
          )}
          <span aria-live="polite">{plural(visibleCount, 'climb')}</span>
        </div>
      </div>
      {canEdit && bouldering && !hasFilters && (
        <div className="boulder-tools">
          <button className="section-add" data-drop-group="" onClick={() => openBoulder(null)}>
            + Add boulder
          </button>
          {grouped && add('climb')}
        </div>
      )}
      {transferClimb && sector.climbs.length > 0 && (
        <small className="order-hint">
          Drag a climb’s handle onto {grouped ? 'a boulder or ' : ''}
          <strong>+ Add boulder</strong>.
        </small>
      )}
      {canEdit &&
        !transferClimb &&
        !grouped &&
        (hasFilters || (sector?.climbs ?? crag?.sectors ?? crags).length > 1) && (
          <small className="order-hint">
            {hasFilters
              ? 'Clear filters to reorder the full list.'
              : 'Drag the handles to reorder or focus one and use ↑ ↓.'}
          </small>
        )}
      {grouped && (!hasFilters || visibleCount) ? (
        <BoulderList
          sector={sector}
          items={results.map((row) => row.item)}
          face={face}
          choose={showBoulder}
          place={placeBoulder}
          edit={canEdit && !hasFilters && openBoulder}
          transfer={transferClimb}
          add={(rock) => addEntry('climb', rock)}
          remove={(item) => remove(crag, sector, item)}
          reorder={canEdit && !hasFilters && ((items) => saveOrder('climbs', items))}
        >
          {climbRow}
        </BoulderList>
      ) : visibleCount === 0 &&
        (hasFilters || (sector ? !sector.climbs.length : crag ? !crag.sectors.length : !crags.length)) ? (
        <div className="empty">
          <p>{hasFilters ? 'No climbs match these filters.' : 'No climbs available here yet.'}</p>
        </div>
      ) : sector || hasFilters ? (
        <OrderList
          className="cards"
          label="Climbs"
          onTransfer={transferClimb}
          actions={(item) => remove(crag, sector, item)}
          items={sector?.climbs ?? []}
          onOrder={canEdit && sector && !hasFilters ? (items) => saveOrder('climbs', items) : null}
        >
          {listedRoutes.map(({ area, group, item }) => {
            const href = linkTo(area.id, group.id, item.id);
            if (sectorPage) return climbRow(item);
            return (
              <a className="card" key={href} href={href}>
                <span className="grade">{item.grade}</span>
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {sector
                      ? [item.type, item.lengthMetres && `${item.lengthMetres} m`].filter(Boolean).join(' · ')
                      : [!crag && area.name, group.name].filter(Boolean).join(' · ')}
                  </small>
                </span>
                <span className="arrow" aria-hidden="true">
                  ›
                </span>
              </a>
            );
          })}
        </OrderList>
      ) : crag ? (
        <OrderList
          className="cards"
          label="Sectors"
          actions={(group) => remove(crag, group)}
          items={crag.sectors}
          onOrder={canEdit ? (items) => saveOrder('sectors', items) : null}
        >
          {crag.sectors.map((group) => (
            <a className="card" key={group.id} href={linkTo(crag.id, group.id)}>
              <AreaPhoto area={group} />
              <span>
                <strong>{group.name}</strong>
                <small>
                  {group.rocks?.length ? plural(group.rocks.length, 'boulder') + ' · ' : ''}
                  {plural(group.climbs.length, 'climb')}
                </small>
              </span>
              <span className="arrow" aria-hidden="true">
                ›
              </span>
            </a>
          ))}
        </OrderList>
      ) : (
        <OrderList
          className="cards crag-cards"
          label="Crags"
          actions={(area) => remove(area)}
          items={crags}
          onOrder={canEdit ? (items) => saveOrder('crags', items) : null}
        >
          {crags.map((area) => {
            const groups = area.sectors;
            return (
              <a className="card" key={area.id} href={linkTo(area.id)}>
                <AreaPhoto area={area} />
                <span>
                  <strong>{area.name}</strong>
                  <small>
                    {plural(groups.length, 'sector')} ·{' '}
                    {plural(groups.flatMap((group) => group.climbs).length, 'climb')}
                  </small>
                </span>
                <span className="arrow" aria-hidden="true">
                  ›
                </span>
              </a>
            );
          })}
        </OrderList>
      )}
    </>
  );
}
