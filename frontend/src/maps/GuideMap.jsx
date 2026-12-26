import { lazy, Suspense } from 'react';
import { linkTo } from '../navigation/GuideNavigation.jsx';
const Terrain = lazy(() => import('./Terrain.jsx'));
export default function GuideMap({
  page,
  groups,
  navigate,
  selectBoulder,
  mapTool,
  setMapTool,
  actions,
  pathFocus,
}) {
  const { crags, crag, sector, climb, selectionPath } = page;
  const canEdit = Boolean(actions);
  const { saveEntry, saveOutline, saveParking, saveLocation } = actions ?? {};
  const pinRock =
    mapTool?.path === selectionPath && mapTool.rockId
      ? sector?.rocks?.find((rock) => rock.id === mapTool.rockId)
      : null;

  return (
    <Suspense
      fallback={
        <section className="map" aria-label="Climbing overview map">
          <p className="map-status" role="status">
            Loading map…
          </p>
        </section>
      }
    >
      <Terrain
        allCrags={crags}
        groups={groups}
        crag={crag}
        sector={sector}
        climb={climb}
        onBoulder={selectBoulder}
        onCrag={(area) => navigate(linkTo(area.id))}
        onSector={(group, area) => navigate(linkTo(area.id, group.id))}
        onClimb={(item, group, area) => navigate(linkTo(area.id, group.id, item.id))}
        pinRock={canEdit ? pinRock : null}
        openEditor={
          canEdit && mapTool?.path === selectionPath && (!mapTool.rockId || pinRock) ? mapTool.mode : null
        }
        setEditor={(mode) => setMapTool(mode ? { path: selectionPath, mode } : null)}
        onSaveParking={canEdit && crag && !sector ? saveParking : undefined}
        pathFocus={pathFocus}
        onSaveApproach={
          canEdit && crag && !climb
            ? (shape) =>
                saveEntry({
                  approachPath: shape.remove ? null : { type: 'LineString', coordinates: shape.points },
                })
            : undefined
        }
        onSaveOutline={canEdit && crag && !climb ? saveOutline : undefined}
        onSaveLocation={canEdit && crag ? (coordinates) => saveLocation(coordinates, pinRock) : undefined}
      />
    </Suspense>
  );
}
