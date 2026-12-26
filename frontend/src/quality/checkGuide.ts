import type { Guide, Entry } from '../guide/types.ts';
import { hasCoordinates } from '../guide/climbMarkers.ts';

export const checks = {
  coordinates: 'Missing coordinates',
  topo: 'Missing topo lines',
  description: 'Missing descriptions',
  boulder: 'Boulder assignments',
  photo: 'Duplicate photos',
  number: 'Topo numbering',
};
export type Check = keyof typeof checks;
export interface Finding {
  check: Check;
  crag: string;
  path: string;
  title: string;
  context: string;
  message: string;
}
type Location = Pick<Finding, 'path' | 'title' | 'context' | 'crag'>;

export function checkGuide(guide: Guide, duplicateFiles: string[][] = []) {
  const issues: Finding[] = [];
  const owners = new Map<string, Location>();
  function add(where: Location, check: Check, message: string) {
    issues.push({ ...where, check, message });
  }
  function inspect(entry: Entry, where: Location) {
    const paths = new Set<string>();
    for (const { src } of entry.photos ?? []) {
      if (paths.has(src)) add(where, 'photo', 'Repeated on this entry: ' + src.split('/').pop());
      paths.add(src);
      if (!owners.has(src)) owners.set(src, where);
    }
  }
  for (const area of guide.crags) {
    const crag = { crag: area.id, title: area.name, context: 'Crag', path: area.id };
    inspect(area, crag);
    if (!hasCoordinates(area)) add(crag, 'coordinates', 'Set the crag pin.');
    if (!area.description?.trim()) add(crag, 'description', 'Add a crag description.');
    for (const sector of area.sectors) {
      const group = {
        crag: area.id,
        title: sector.name,
        context: area.name,
        path: area.id + '/' + sector.id,
      };
      inspect(sector, group);
      if (!hasCoordinates(sector)) add(group, 'coordinates', 'Set the sector pin.');
      if (!sector.description?.trim()) add(group, 'description', 'Add a sector description.');
      const context = area.name + ' / ' + sector.name;
      const rocks = new Set(sector.rocks?.map((r) => r.id));
      const assigned = new Set(sector.climbs.map((item) => item.rockId));
      for (const rock of sector.rocks ?? []) {
        const where = { ...group, title: rock.name, context, path: group.path + '/rock/' + rock.id };
        inspect(rock, where);
        if (!hasCoordinates(rock)) add(where, 'coordinates', 'Set the boulder pin.');
        if (!assigned.has(rock.id)) add(where, 'boulder', 'No problems assigned to this boulder.');
      }
      const numbers = new Set<number>();
      sector.climbs.forEach((route, index) => {
        const where = { ...group, title: route.name, context, path: group.path + '/' + route.id };
        inspect(route, where);
        if (!route.photos?.some((photo) => (photo.topo?.points.length ?? 0) >= 2))
          add(where, 'topo', 'Draw a line for this climb.');
        const needsStart = !route.start?.trim();
        const needsLine = !route.description?.trim() && !route.line?.trim();
        if (needsStart || needsLine)
          add(
            where,
            'description',
            needsStart
              ? needsLine
                ? 'Add a start and route description.'
                : 'Add the starting position.'
              : 'Describe the route.',
          );
        if (route.type === 'Boulder' && (!route.rockId || !rocks.has(route.rockId))) {
          add(
            where,
            'boulder',
            rocks.size
              ? 'Assign this problem to a boulder.'
              : 'No named boulders in this sector. Check whether grouping is needed.',
          );
        }
        const number = route.topoNumber;
        const expected = index + 1;
        if (!number || numbers.has(number) || number !== expected) {
          const reason = !number
            ? 'Missing number'
            : numbers.has(number)
              ? 'Duplicate number ' + number
              : 'Number ' + number + ' is out of order';
          add(where, 'number', reason + '. Expected ' + expected + ' in sector order.');
        }
        if (number) numbers.add(number);
      });
    }
  }
  // Many climbs intentionally reference a single image. Only distinct files with identical bytes count.
  for (const group of duplicateFiles) {
    const [original, ...copies] = group.filter((path) => owners.has(path));
    for (const path of copies) {
      add(
        owners.get(path)!,
        'photo',
        path.split('/').pop() +
          ' matches ' +
          original.split('/').pop() +
          ' on ' +
          owners.get(original)!.title +
          '.',
      );
    }
  }
  return issues;
}
