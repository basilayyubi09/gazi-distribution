import type {
  DistrictAssignment,
  DistrictRecord,
  OrderRecord,
  StateRecord,
  UserAccount,
  ZoneComputed,
} from '../types';
import { homeDistrictId } from './zoneLogic';

type Point = [number, number];
type Box = [number, number, number, number];

export interface VisibleData {
  states: StateRecord[];
  districts: DistrictRecord[];
  computedZones: ZoneComputed[];
  orders: OrderRecord[];
  assignments: DistrictAssignment[];
  users: UserAccount[];
}

const clean = (s?: string) => (s || '').trim().toLowerCase();

function joinBoxes(boxes: Box[]): Box {
  return boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
}

/** The map frame around some districts, or null when there are none */
export function boundsOfDistricts(districts: DistrictRecord[]): Box | null {
  const boxes = districts.map((d) => d.bbox as Box | undefined).filter((b): b is Box => Boolean(b));
  return boxes.length > 0 ? joinBoxes(boxes) : null;
}

/** What a telecaller may see: the districts given to them, with their zones and orders. Everyone else sees all. */
export function limitToUser(user: UserAccount | null, all: VisibleData): VisibleData {
  if (!user || user.role !== 'telecaller') return all;
  const me = clean(user.name);

  const assignments = all.assignments.filter((a) =>
    a.telecallerId ? a.telecallerId === user.id : clean(a.telecallerName) === me
  );
  const assigned = new Set(assignments.map((a) => a.districtId));
  const taken = new Set(all.assignments.map((a) => a.districtId));
  // A zone follows its district. Only in a district given to nobody does the zone's own telecaller count.
  const computedZones = all.computedZones.filter((c) =>
    taken.has(c.zone.districtId) ? assigned.has(c.zone.districtId) : me !== '' && clean(c.zone.managedBy) === me
  );

  const visible = new Set(assigned);
  computedZones.forEach((c) => {
    visible.add(c.zone.districtId);
    // A small district inside a neighbour's zone belongs to that zone
    c.zone.cities.forEach((city) => visible.add(homeDistrictId(city.id)));
  });
  const districts = all.districts.filter((d) => visible.has(d.id));

  const states = all.states
    .map((s) => {
      const own = districts.filter((d) => d.stateId === s.id);
      const box = boundsOfDistricts(own);
      if (own.length === 0) return null;
      const people = own.reduce((sum, d) => sum + d.population, 0);
      return {
        ...s,
        population: people,
        areaKm2: own.reduce((sum, d) => sum + d.areaKm2, 0),
        districtsCount: own.length,
        ...(box ? { bbox: box, center: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] as Point } : {}),
      };
    })
    .filter((s): s is StateRecord => s !== null);

  const zoneIds = new Set(computedZones.map((c) => c.zone.id));
  return {
    states,
    districts,
    computedZones,
    // Orders they took themselves stay, because their salary is counted from them
    orders: all.orders.filter((o) => zoneIds.has(o.zoneId) || clean(o.managedBy) === me),
    assignments,
    users: all.users.filter((u) => u.id === user.id),
  };
}
