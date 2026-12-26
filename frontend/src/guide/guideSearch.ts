import type { Crag, Sector } from './types.ts';
import { boulderFor } from '../climbing/boulders.ts';

export const allTypes = 'All climbs';
const filters = [allTypes, 'Boulder', 'Sport', 'Trad'];

// The map covers the whole guide. Only the list is scoped to the current page.
export function searchGuide(
  crags: Crag[],
  crag: Crag | undefined,
  sector: Sector | undefined,
  search: string,
  type: string,
) {
  const allClimbs = crags.flatMap((item) => item.sectors.flatMap((group) => group.climbs));
  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(query || type !== allTypes);

  const terms = query.split(/\s+/);
  function matchingClimbs(area: Crag, group: Sector) {
    if (!hasFilters) return group.climbs;
    return group.climbs.filter(
      (item) =>
        (type === allTypes || item.type === type) &&
        terms.every((term) =>
          [area.name, group.name, boulderFor(group, item)?.name, item.name, item.grade, item.type].some(
            (value) => value?.toLowerCase().includes(term),
          ),
        ),
    );
  }

  const guideGroups = crags.map((area) => ({
    crag: area,
    sectors: area.sectors.map((group) => ({ sector: group, climbs: matchingClimbs(area, group) })),
  }));
  const results = guideGroups
    .filter((area) => !crag || area.crag === crag)
    .flatMap((area) =>
      area.sectors
        .filter((group) => !sector || group.sector === sector)
        .flatMap((group) => group.climbs.map((item) => ({ area: area.crag, group: group.sector, item }))),
    );
  const types = filters.filter((label, index) => !index || allClimbs.some((item) => item.type === label));
  const mapGroups = hasFilters
    ? guideGroups
        .map((area) => ({
          ...area,
          sectors: area.sectors.filter((group) => group.climbs.length),
        }))
        .filter((area) => area.sectors.length)
    : guideGroups;
  return { results, types, mapGroups, hasFilters, climbCount: allClimbs.length };
}
