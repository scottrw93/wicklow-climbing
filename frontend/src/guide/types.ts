export type Point = [number, number];
export interface Coordinates {
  latitude: number;
  longitude: number;
}
export interface Parking extends Coordinates {
  note?: string;
}
export interface Photo {
  src: string;
  alt: string;
  caption?: string;
  isTopo?: boolean;
  topo?: { draft?: boolean; points: Point[]; hiddenByDefault?: boolean };
}
export interface Detail {
  label: string;
  text?: string;
  url?: string;
  linkText?: string;
}
export interface Entry extends Partial<Coordinates> {
  id: string;
  name: string;
  description?: string;
  locationPrecision?: string;
  locationNote?: string;
  outline?: { type: 'Polygon'; coordinates: Point[][] };
  photos?: Photo[];
  details?: Detail[];
}
export type Boulder = Entry;
export interface Climb extends Entry {
  type: 'Boulder' | 'Sport' | 'Trad';
  grade: string;
  gradeSystem: 'Font' | 'French sport' | 'UK trad';
  rockId?: string;
  topoNumber?: number;
  lengthMetres?: number;
  start?: string;
  line?: string;
}
interface Area extends Entry {
  approachMinutes?: number;
  approachPath?: { type: 'LineString'; coordinates: Point[] };
}
export interface Sector extends Area {
  rocks?: Boulder[];
  climbs: Climb[];
}
export interface Crag extends Area {
  parking?: Parking;
  sectors: Sector[];
}
export interface BookSettings {
  title?: string;
  edition?: string;
  website?: string;
  introduction?: string;
  coverPhoto?: string;
  backPhoto?: string;
}
export interface Guide {
  book?: BookSettings;
  id: string;
  name: string;
  country: string;
  isDemo?: boolean;
  crags: Crag[];
}
