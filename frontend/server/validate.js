import { validMinutes, validPath } from '../src/guide/approach.js';
import { gradeSystems, validGrade } from '../src/guide/grades.js';

function check(ok) {
  if (!ok) throw new Error('Invalid guide data');
}
function fields(obj, allowed) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj));
  const keys = allowed.split(' ');
  for (const key of Object.keys(obj)) check(keys.includes(key));
}
function text(value, limit = 100, required = true) {
  check(
    typeof value === 'string' &&
      value.length <= limit &&
      (!required || value.trim()) &&
      !value.includes('\0'),
  );
}
function coords(item) {
  check(
    Number.isFinite(item.latitude) &&
      Math.abs(item.latitude) <= 90 &&
      Number.isFinite(item.longitude) &&
      Math.abs(item.longitude) <= 180,
  );
}
function link(value, image = false) {
  text(value, 2048);
  check(!/[\\\s]/.test(value));
  if (value.startsWith('/')) {
    check(!value.startsWith('//'));
    if (image) check(/^\/photos\/[\w./-]+\.(jpe?g|png|webp|avif)$/i.test(value) && !value.includes('..'));
  } else {
    const url = new URL(value);
    check(url.protocol === 'https:' && !url.username && !url.password);
  }
}
function points(list, geo) {
  check(Array.isArray(list) && list.length >= (geo ? 4 : 2) && list.length <= 513);
  for (const pair of list) {
    check(Array.isArray(pair) && pair.length === 2);
    if (geo) coords({ longitude: pair[0], latitude: pair[1] });
    else check(pair.every((n) => Number.isFinite(n) && n >= 0 && n <= 1));
  }
  if (geo) check(list[0][0] === list.at(-1)[0] && list[0][1] === list.at(-1)[1]);
}
const extra = {
  crags: 'parking sectors approachMinutes approachPath',
  sectors: 'rocks climbs approachMinutes approachPath',
  rocks: '',
  climbs: 'type grade gradeSystem feature lengthMetres topoNumber start line rockId',
};
function entries(list, kind, parent) {
  check(Array.isArray(list));
  const ids = new Set();
  for (const item of list) {
    fields(
      item,
      'id name description latitude longitude locationNote locationPrecision outline details photos ' +
        extra[kind],
    );
    text(item.id, 140);
    check(/^[a-z0-9][a-z0-9-]*$/.test(item.id) && !ids.has(item.id));
    ids.add(item.id);
    text(item.name);
    for (const key of ['description', 'locationNote', 'locationPrecision', 'start', 'line'])
      if (key in item) text(item[key], 6000, false);
    if ('latitude' in item || 'longitude' in item) coords(item);
    if ('parking' in item) {
      fields(item.parking, 'latitude longitude note');
      coords(item.parking);
      if ('note' in item.parking) text(item.parking.note, 1000, false);
    }
    if ('approachMinutes' in item) check(validMinutes(item.approachMinutes));
    if ('approachPath' in item) {
      fields(item.approachPath, 'type coordinates');
      check(validPath(item.approachPath));
    }
    if ('outline' in item) {
      fields(item.outline, 'type coordinates');
      check(
        item.outline.type === 'Polygon' &&
          Array.isArray(item.outline.coordinates) &&
          item.outline.coordinates.length === 1,
      );
      points(item.outline.coordinates[0], true);
    }
    for (const key of ['photos', 'details']) if (key in item) check(Array.isArray(item[key]));
    for (const row of item.details ?? []) {
      fields(row, 'label text url');
      text(row.label);
      text(row.text, 6000, !row.url);
      if ('url' in row) link(row.url);
    }
    const seen = new Set();
    for (const photo of item.photos ?? []) {
      fields(photo, 'src alt caption isTopo topo');
      link(photo.src, true);
      check(!seen.has(photo.src));
      seen.add(photo.src);
      text(photo.alt, 300);
      if ('caption' in photo) text(photo.caption, 1000, false);
      if ('isTopo' in photo) check(typeof photo.isTopo === 'boolean');
      if ('topo' in photo) {
        fields(photo.topo, 'draft points');
        check(photo.topo.draft === true);
        points(photo.topo.points, false);
      }
    }
    if (kind === 'crags') entries(item.sectors, 'sectors', item);
    if (kind === 'sectors') {
      if ('rocks' in item) entries(item.rocks, 'rocks', item);
      entries(item.climbs, 'climbs', item);
    }
    if (kind === 'climbs') {
      check(validGrade(item.type, item.grade) && item.gradeSystem === gradeSystems[item.type]);
      // Older JSON exports can still contain the retired field.
      if ('feature' in item) text(item.feature);
      if ('rockId' in item) check(parent.rocks?.some((r) => r.id === item.rockId));
      if ('lengthMetres' in item) check(Number.isFinite(item.lengthMetres) && item.lengthMetres > 0);
      if ('topoNumber' in item) check(Number.isSafeInteger(item.topoNumber) && item.topoNumber > 0);
    }
  }
}
export function validateBook(book) {
  fields(book, 'title edition introduction website coverPhoto backPhoto');
  for (const [key, limit] of Object.entries({ title: 60, edition: 24, introduction: 4000 }))
    if (key in book) text(book[key], limit);
  for (const key of ['coverPhoto', 'backPhoto'])
    if (key in book) {
      link(book[key], true);
      check(book[key].startsWith('/photos/'));
    }
  if ('website' in book) {
    link(book.website);
    const url = new URL(book.website);
    check(!url.search && !url.hash && !/[?#]/.test(book.website));
  }
}

// Printing accepts a portable catalogue. The public editor and submission
// endpoint still require this installation's own guide ID.
export function validateCatalogue(guide) {
  fields(guide, 'id name country isDemo crags book');
  text(guide.id, 140);
  check(/^[a-z0-9][a-z0-9-]*$/.test(guide.id));
  if ('book' in guide) validateBook(guide.book);
  text(guide.name);
  text(guide.country);
  entries(guide.crags, 'crags', guide);
}

export function validateGuide(guide) {
  validateCatalogue(guide);
  check(guide.id === 'wicklow' && guide.isDemo === false);
}
