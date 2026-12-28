import type {
  CityGeo,
  DistrictAssignment,
  DistrictRecord,
  ZoneComputed,
  ZoneRecord,
  ZoneStatus,
} from '../types';
import { downloadFormattedExcel } from './excelExport';
import { groupUnitsIntoZones } from './zoneGrouping';

export const STATUS_COLORS: Record<
  ZoneStatus,
  { hex: string; label: string; short: string; pillClass: string; badgeClass: string; textClass: string }
> = {
  green: {
    hex: '#8CC7AA',
    label: 'Active (>50% Left)',
    short: 'Green',
    pillClass: 'bg-tint text-brand border-tint-line',
    badgeClass: 'bg-brand text-white',
    textClass: 'text-brand',
  },
  orange: {
    hex: '#E9B44C',
    label: 'Midway (≥50% Used)',
    short: 'Orange',
    pillClass: 'bg-soon-tint text-soon border-soon-line',
    badgeClass: 'bg-soon-tint text-soon',
    textClass: 'text-soon',
  },
  red: {
    hex: '#C4473A',
    label: 'Critical (≤15d Left)',
    short: 'Red',
    pillClass: 'bg-expired-tint text-expired border-expired-line',
    badgeClass: 'bg-expired text-white',
    textClass: 'text-expired',
  },
  expired: {
    hex: '#8F1E18',
    label: 'Expired (Needs Renewal)',
    short: 'Expired',
    pillClass: 'bg-expired-tint text-expired-dark border-expired-line',
    badgeClass: 'bg-expired-dark text-white',
    textClass: 'text-expired-dark',
  },
  available: {
    hex: '#C9D4D9',
    label: 'Available (Vacant)',
    short: 'Available',
    pillClass: 'bg-ground text-ink border-line',
    badgeClass: 'bg-white text-ink border border-control',
    textClass: 'text-ink',
  },
  plain: {
    hex: '#E9EDEF',
    label: 'Plain (Not Zoned)',
    short: 'Plain',
    pillClass: 'bg-ground text-muted border-line',
    badgeClass: 'bg-ground text-muted',
    textClass: 'text-muted',
  },
};

/** Strong colours that stay clear over the satellite photo; also the dots of the map's legend */
export const MAP_STATUS_COLORS: Record<ZoneStatus, string> = {
  green: '#10b981',
  orange: '#f59e0b',
  red: '#ef4444',
  expired: '#7f1d1d',
  available: '#0ea5e9',
  plain: '#64748b',
};

/**
 * The colour of a zone or district always means its status. Touching ones with the same status differ only in how light
 * or dark that colour is. Orange, red and dark red have one shade each, so that they are never mixed up.
 */
export const ZONE_SHADE_COUNT = 5;
// Light and dark shades cover the photo more, or the brown ground turns them grey or black
const ZONE_SHADES: Partial<Record<ZoneStatus, Array<[color: string, opacity: number]>>> = {
  available: [['#0c95dc', 0.68], ['#1e3a8a', 0.76], ['#b3e2ff', 0.86], ['#2f62f0', 0.72], ['#62c8ff', 0.8]],
  green: [['#12b27a', 0.68], ['#04543c', 0.84], ['#bdf7cf', 0.86], ['#178f35', 0.8], ['#66e58a', 0.8]],
};
export function zoneFillShade(status: ZoneStatus, shade = 0): { color: string; opacity: number } {
  const [color, opacity] = ZONE_SHADES[status]?.[shade] || [MAP_STATUS_COLORS[status], 0.62];
  return { color, opacity };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The calendar date in India at this moment. toISOString() alone gives the UTC date, a day behind until 5:30 am. */
function toIndiaDate(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight UTC of a YYYY-MM-DD date, so day arithmetic never crosses a time zone. */
function dateToUtcMs(dateStr: string): number {
  return Date.parse(dateStr.slice(0, 10) + 'T00:00:00Z');
}

export function addDaysISO(dateStr: string, days: number): string {
  const ms = dateToUtcMs(dateStr);
  return Number.isNaN(ms) ? '' : new Date(ms + days * DAY_MS).toISOString().slice(0, 10);
}

export function todayISO(): string {
  return toIndiaDate(new Date());
}

export function diffDays(fromISO: string, toISO: string): number {
  return Math.round((dateToUtcMs(toISO) - dateToUtcMs(fromISO)) / DAY_MS);
}

/** Dates from the Google Sheet arrive as YYYY-MM-DD, or as a timestamp of midnight in India. */
export function normalizeSheetDate(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text.includes('T')) return text.slice(0, 10);
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? text.slice(0, 10) : toIndiaDate(d);
}

/** Unique suffix for record ids. An order and its history row share one: ORD-x and HIS-x. */
export function makeIdStamp(): string {
  const rand = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  return `${Date.now().toString(36)}${rand}`.toUpperCase();
}

/** Zone numbers use the full district id: the first letters of a name are shared by many districts. */
export function makeZoneId(district: Pick<DistrictRecord, 'id'>, zoneNumber: number): string {
  return `${district.id}-Z${String(zoneNumber).padStart(2, '0')}`;
}

/** An assigned district's telecaller owns all of its zones. Unassigned districts keep the zone's own value. */
export function applyDistrictOwners(zones: ZoneRecord[], assignments: DistrictAssignment[]): ZoneRecord[] {
  const owners = new Map(assignments.map((a) => [a.districtId, a.telecallerName]));
  return zones.map((z) => {
    const owner = owners.get(z.districtId);
    return owner && owner !== z.managedBy ? { ...z, managedBy: owner } : z;
  });
}

/** 10-digit Indian mobile number, without +91 or a leading 0. */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length > 10 ? digits.replace(/^(0|91)/, '') : digits;
}

export function computeZoneMetrics(zone: ZoneRecord, districtPopulation: number): ZoneComputed {
  const popShare = districtPopulation > 0 ? Math.round((zone.population / districtPopulation) * 1000) / 10 : 0;

  if (!zone.distributor || !zone.activeOrder) {
    return {
      zone,
      // A zone that still has a distributor is not open for someone else
      status: zone.distributor ? 'expired' : 'available',
      daysLeft: 0,
      totalDays: zone.defaultValidityDays || 90,
      elapsedPct: 0,
      remainingPct: 0,
      populationSharePct: popShare,
    };
  }

  const totalDays = Math.max(1, zone.activeOrder.validityDays || zone.defaultValidityDays || 90);
  const daysLeft = diffDays(todayISO(), zone.activeOrder.endDate);

  // Past the end date, or no readable end date. daysLeft stays 0; validityLabel says how long ago it ended.
  if (!(daysLeft > 0)) {
    return {
      zone,
      status: 'expired',
      daysLeft: 0,
      totalDays,
      elapsedPct: 100,
      remainingPct: 0,
      populationSharePct: popShare,
    };
  }

  const remainingPct = Math.min(100, Math.max(0, Math.round((daysLeft / totalDays) * 100)));
  const elapsedPct = 100 - remainingPct;
  const alertThreshold = zone.alertDaysThreshold || 15;

  let status: ZoneStatus = 'green';
  if (daysLeft <= alertThreshold) {
    status = 'red';
  } else if (elapsedPct >= 50) {
    status = 'orange';
  }

  return {
    zone,
    status,
    daysLeft,
    totalDays,
    elapsedPct,
    remainingPct,
    populationSharePct: popShare,
  };
}

/** What a person needs to know about a zone's validity, in words. */
export function validityLabel(cz: Pick<ZoneComputed, 'zone'>): string {
  const { distributor, activeOrder } = cz.zone;
  if (!distributor) return 'Available';
  if (!activeOrder) return 'No active order';
  const days = diffDays(todayISO(), activeOrder.endDate);
  if (Number.isNaN(days)) return 'No end date';
  if (days === 0) return 'Ended today';
  const n = Math.abs(days);
  const unit = n === 1 ? 'day' : 'days';
  return days > 0 ? `${n} ${unit} left` : `Expired ${n} ${unit} ago`;
}

/** Packets of orders that are still running */
export const activePacketsOf = (cz: ZoneComputed): number =>
  cz.status === 'expired' ? 0 : cz.zone.activeOrder?.packets || 0;

/**
 * Sutherland-Hodgman polygon clipper: clips a GeoJSON ring strictly inside a [minX, minY, maxX, maxY] box
 * so divided zones follow the exact real-world District boundary without sticking out!
 */
export function clipPolygonToBox(
  ring: [number, number][],
  box: [number, number, number, number]
): [number, number][] {
  const [minX, minY, maxX, maxY] = box;
  if (!ring || ring.length < 3) return [];

  const clipEdge = (
    pts: [number, number][],
    inside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number]
  ): [number, number][] => {
    if (pts.length === 0) return [];
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const cIn = inside(curr);
      const pIn = inside(prev);
      if (cIn) {
        if (!pIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (pIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };

  let pts = ring.slice(0, ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : undefined);
  pts = clipEdge(pts, (p) => p[0] >= minX, (a, b) => [minX, a[1] + ((b[1] - a[1]) * (minX - a[0])) / (b[0] - a[0] || 1e-9)]);
  pts = clipEdge(pts, (p) => p[0] <= maxX, (a, b) => [maxX, a[1] + ((b[1] - a[1]) * (maxX - a[0])) / (b[0] - a[0] || 1e-9)]);
  pts = clipEdge(pts, (p) => p[1] >= minY, (a, b) => [a[0] + ((b[0] - a[0]) * (minY - a[1])) / (b[1] - a[1] || 1e-9), minY]);
  pts = clipEdge(pts, (p) => p[1] <= maxY, (a, b) => [a[0] + ((b[0] - a[0]) * (maxY - a[1])) / (b[1] - a[1] || 1e-9), maxY]);

  if (pts.length < 3) return [];
  const closed = pts.map((p) => [Number(p[0].toFixed(4)), Number(p[1].toFixed(4))] as [number, number]);
  closed.push(closed[0]);
  return closed;
}

export const ZONE_VISUAL_PALETTE = [
  '#9CC5E0',
  '#C9B8DF',
  '#F0C9A0',
  '#A8D5BA',
  '#EBB9C2',
  '#C3CC94',
  '#97D0CB',
  '#DDCB8A',
  '#B4BFD9',
  '#D3B49C',
];

export function computePolygonCentroid(ring: [number, number][]): [number, number] {
  if (!ring || ring.length === 0) return [78.96, 20.59];
  let sx = 0;
  let sy = 0;
  const n = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.length - 1 : ring.length;
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  return [Number((sx / n).toFixed(4)), Number((sy / n).toFixed(4))];
}

/**
 * Clips polygon ring to the half-plane closer to seed `a` than seed `b`
 * (weighted Voronoi bisector in latitude-corrected coordinates).
 */
export function clipPolygonToHalfPlane(
  ring: [number, number][],
  a: [number, number],
  b: [number, number]
): [number, number][] {
  if (!ring || ring.length < 3) return [];
  const mx = (a[0] + b[0]) * 0.5;
  const my = (a[1] + b[1]) * 0.5;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const cosLat = Math.cos((my * Math.PI) / 180);
  const cos2 = cosLat * cosLat;

  const evalFn = (p: [number, number]) => (p[0] - mx) * cos2 * dx + (p[1] - my) * dy;

  const openPts =
    ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring;

  const out: [number, number][] = [];
  for (let i = 0; i < openPts.length; i++) {
    const curr = openPts[i];
    const prev = openPts[(i + openPts.length - 1) % openPts.length];
    const fCurr = evalFn(curr);
    const fPrev = evalFn(prev);
    const cIn = fCurr <= 0;
    const pIn = fPrev <= 0;

    if (cIn) {
      if (!pIn) {
        const denom = fPrev - fCurr;
        const t = Math.abs(denom) < 1e-12 ? 0.5 : fPrev / denom;
        out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
      }
      out.push(curr);
    } else if (pIn) {
      const denom = fPrev - fCurr;
      const t = Math.abs(denom) < 1e-12 ? 0.5 : fPrev / denom;
      out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
    }
  }

  if (out.length < 3) return [];
  const closed = out.map((p) => [Number(p[0].toFixed(4)), Number(p[1].toFixed(4))] as [number, number]);
  closed.push(closed[0]);
  return closed;
}

/**
 * Partitions a parent District polygon into seamless interlocking organic Voronoi zones
 * with zero gaps and zero overlaps.
 */
export function partitionPolygonVoronoi(
  districtRing: [number, number][],
  seeds: [number, number][]
): [number, number][][] {
  if (!districtRing || districtRing.length < 4 || seeds.length === 0) return [];
  if (seeds.length === 1) return [districtRing];

  // Ensure every seed is slightly unique so bisectors never collapse
  const uniqueSeeds: [number, number][] = seeds.map((s, idx) => {
    const dupIdx = seeds.slice(0, idx).filter((o) => Math.hypot(o[0] - s[0], o[1] - s[1]) < 0.0025).length;
    if (dupIdx === 0) return s;
    const angle = (idx * 2.39996) % (Math.PI * 2);
    const radius = 0.008 * Math.ceil(dupIdx / 6 + 0.5);
    return [s[0] + Math.cos(angle) * radius, s[1] + Math.sin(angle) * radius];
  });

  const midLat = uniqueSeeds.reduce((acc, s) => acc + s[1], 0) / uniqueSeeds.length;
  const cosLat = Math.cos((midLat * Math.PI) / 180);
  const wDist = (a: [number, number], b: [number, number]) =>
    Math.hypot((a[0] - b[0]) * cosLat, a[1] - b[1]);

  return uniqueSeeds.map((seedA, i) => {
    let poly = districtRing;
    // Sort candidate neighbors ascending by weighted distance so triangle-inequality early exit is exact & O(N)
    const neighbors = uniqueSeeds
      .map((seedB, j) => (i === j ? null : { seedB, d: wDist(seedA, seedB) }))
      .filter((x): x is { seedB: [number, number]; d: number } => Boolean(x))
      .sort((u, v) => u.d - v.d);

    let maxVertexDist = 0;
    for (const pt of poly) {
      const d = wDist(seedA, pt);
      if (d > maxVertexDist) maxVertexDist = d;
    }

    for (const { seedB, d } of neighbors) {
      if (d * 0.5 > maxVertexDist + 0.002) break;
      const next = clipPolygonToHalfPlane(poly, seedA, seedB);
      if (next.length >= 4) {
        poly = next;
        maxVertexDist = 0;
        for (const pt of poly) {
          const vd = wDist(seedA, pt);
          if (vd > maxVertexDist) maxVertexDist = vd;
        }
      }
    }
    return poly;
  });
}

function buildDistrictFallbackRing(district: DistrictRecord): [number, number][] {
  const bbox = district.bbox || [
    district.center[0] - 0.35,
    district.center[1] - 0.35,
    district.center[0] + 0.35,
    district.center[1] + 0.35,
  ];
  const [minX, minY, maxX, maxY] = bbox;
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
    [minX, minY],
  ];
}

function generateSeedsInRing(
  ring: [number, number][],
  count: number,
  districtCenter: [number, number]
): [number, number][] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const w = Math.max(0.08, maxX - minX);
  const h = Math.max(0.08, maxY - minY);
  const seeds: [number, number][] = [];

  if (count === 1) return [districtCenter];

  // Golden-angle spiral + boundary pull produces natural organic Mysuru/Hyderabad-style wedges
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  for (let i = 0; i < count; i++) {
    const r = count <= 5 && i === count - 1 ? 0.06 : 0.24 + 0.14 * Math.sqrt((i + 0.5) / count);
    const angle = i * ((Math.PI * 2) / (count <= 5 && i === count - 1 ? 1 : count - (count <= 5 ? 1 : 0))) - Math.PI * 0.65;
    seeds.push([cx + Math.cos(angle) * w * r, cy + Math.sin(angle) * h * r]);
  }
  return seeds;
}

/**
 * Computes organic Voronoi cells for an existing list of District Zones inside a District GeoJSON ring.
 */
export function computeDistrictVoronoiPolygons(
  zones: ZoneRecord[],
  districtRing?: [number, number][]
): [number, number][][] {
  if (!districtRing || districtRing.length < 4 || zones.length === 0) {
    return zones.map((z) => z.polygon || []);
  }
  const seeds: [number, number][] = zones.map((z) => {
    if (z.cities && z.cities.length > 0) {
      const lng = z.cities.reduce((s, c) => s + c.lng, 0) / z.cities.length;
      const lat = z.cities.reduce((s, c) => s + c.lat, 0) / z.cities.length;
      return [lng, lat];
    }
    return z.center;
  });
  return partitionPolygonVoronoi(districtRing, seeds);
}

/**
 * Recalculates Zone totals & display title after adding/removing Cities.
 */
export function recalcZoneTotals(zone: ZoneRecord, zoneIndex?: number): ZoneRecord {
  const totalPop = zone.cities.reduce((s, c) => s + c.population, 0);
  const totalArea = Math.max(5, zone.cities.reduce((s, c) => s + c.areaKm2, 0));
  const numLabel = zoneIndex !== undefined ? `Zone ${zoneIndex + 1}` : zone.name.split('·')[0].trim() || 'Zone';
  return {
    ...zone,
    areaKm2: totalArea,
    population: totalPop,
    targetPackets: Math.max(500, Math.round(totalPop / 10000) * 100),
    cityIds: zone.cities.map((c) => c.id),
    name: `${numLabel} · ${zone.cities.map((c) => c.name).join(' & ') || zone.districtName}`,
  };
}

/**
 * Re-partitions all Zones inside a District cleanly using Voronoi cells so there are zero overlaps or gaps.
 */
export function rebalanceDistrictZonePolygons(
  districtZones: ZoneRecord[],
  district: DistrictRecord,
  districtRing?: [number, number][]
): ZoneRecord[] {
  if (districtZones.length === 0) return [];
  const ring = districtRing && districtRing.length >= 4 ? districtRing : buildDistrictFallbackRing(district);
  const polys = computeDistrictVoronoiPolygons(districtZones, ring);
  return districtZones.map((z, idx) => {
    const polygon = polys[idx] && polys[idx].length >= 4 ? polys[idx] : ring;
    return {
      ...z,
      polygon,
      center: computePolygonCentroid(polygon),
    };
  });
}

export const MAX_ZONES_PER_DISTRICT = 300;

export function getZoneCountForTargetPop(district: DistrictRecord, targetPopPerZone: number): number {
  if (targetPopPerZone === DEFAULT_ZONE_TARGET_POP) return getBalancedZoneCount(district.population);
  const safeTarget = Math.max(5000, targetPopPerZone);
  return Math.max(1, Math.min(MAX_ZONES_PER_DISTRICT, Math.round(district.population / safeTarget)));
}

export function getRecommendedZoneCount(district: DistrictRecord, targetPopPerZone = DEFAULT_ZONE_TARGET_POP): number {
  return getZoneCountForTargetPop(district, targetPopPerZone);
}

export const ZONE_MIN_POP = 400000;
export const ZONE_MAX_POP = 700000;
export const DEFAULT_ZONE_TARGET_POP = 600000;

/**
 * Number of zones that keeps every zone between 4 and 7 lakh people.
 * Impossible only below 4 lakh (one small zone) and between 7 and 8 lakh (whichever choice misses by less).
 */
export function getBalancedZoneCount(population: number): number {
  if (population < ZONE_MAX_POP) return 1;
  if (population < ZONE_MIN_POP * 2) return population - ZONE_MAX_POP <= ZONE_MIN_POP - population / 2 ? 1 : 2;
  const fewest = Math.ceil(population / ZONE_MAX_POP);
  const most = Math.floor(population / ZONE_MIN_POP);
  return Math.min(MAX_ZONES_PER_DISTRICT, Math.max(fewest, Math.min(most, Math.round(population / DEFAULT_ZONE_TARGET_POP))));
}

/** The Taluka id behind a natural area or an older split part ("…-T3-A2", "…-T3-S2" -> "…-T3") */
export const baseCityId = (id: string) => id.replace(/(-[SA]\d+)+$/, '');

/** A natural area of a big Taluka: a pincode or a block of neighbourhoods with its own real outline */
export const isNaturalArea = (id: string) => /-A\d+(-S\d+)*$/.test(id);

/** The district a Taluka or part lies in ("TG-MULU-20-T3-S2" -> "TG-MULU-20") */
export const homeDistrictId = (cityId: string) => cityId.replace(/-T\d+(x\d+)?(-.*)?$/, '');

/** Cuts a Taluka's real boundary among its split parts, each on the side where the part lies */
export function splitRingAmongParts(ring: [number, number][], parts: CityGeo[]): [number, number][][] {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const area = parts.reduce((s, c) => s + c.areaKm2, 0) || 1;
  const midLng = parts.reduce((s, c) => s + c.lng * c.areaKm2, 0) / area;
  const midLat = parts.reduce((s, c) => s + c.lat * c.areaKm2, 0) / area;
  const half = Math.sqrt(area) / 222;
  // Automatic parts are placed in a square of the Taluka's size: stretch that square over the real shape
  const isAutomatic = parts.every((c) => Math.abs(c.lng - midLng) <= half && Math.abs(c.lat - midLat) <= half);
  const contains = (x: number, y: number) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  };
  const middle = computePolygonCentroid(ring);
  const seeds = parts.map((c): [number, number] => {
    let x = isAutomatic ? (minX + maxX) / 2 + (((c.lng - midLng) / half) * (maxX - minX)) / 2 : c.lng;
    let y = isAutomatic ? (minY + maxY) / 2 + (((c.lat - midLat) / half) * (maxY - minY)) / 2 : c.lat;
    for (let step = 0; step < 12 && !contains(x, y); step++) {
      x += (middle[0] - x) * 0.2;
      y += (middle[1] - y) * 0.2;
    }
    return [x, y];
  });
  return partitionPolygonVoronoi(ring, seeds).map((piece) => (piece.length >= 4 ? piece : ring));
}

/**
 * Separates City polygon boundary edges into:
 * - zoneOuterEdges: borders between different Zones (or District outer border) — bold white border
 * - internalCityEdges: borders between Cities inside the SAME Zone — subtle city divider
 * Guarantees ZERO random cuts across any City!
 */
export function buildCityGroupedZoneEdges(
  cities: CityGeo[],
  cityPolyById: Map<string, [number, number][]>,
  cityToZoneId: Map<string, string>
): { zoneOuterEdges: [number, number][][]; internalCityEdges: [number, number][][] } {
  const qPt = (p: [number, number]) => `${Math.round(p[0] * 4000)},${Math.round(p[1] * 4000)}`;
  const exactMap = new Map<string, { seg: [number, number][]; count: number; owners: Set<string> }>();
  cities.forEach((city) => {
    const poly = cityPolyById.get(city.id);
    if (!poly || poly.length < 3) return;
    const zOwner = cityToZoneId.get(city.id) || `__UNZONED_${city.id}`;
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i];
      const b = poly[i + 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue;
      const ka = qPt(a);
      const kb = qPt(b);
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const prev = exactMap.get(key);
      if (prev) {
        prev.count += 1;
        prev.owners.add(zOwner);
      } else {
        exactMap.set(key, { seg: [a, b], count: 1, owners: new Set([zOwner]) });
      }
    }
  });

  const outer: [number, number][][] = [];
  const internal: [number, number][][] = [];
  exactMap.forEach(({ seg, count, owners }) => {
    if (count >= 2 && owners.size === 1) {
      // Shared border between two Cities inside the SAME Zone
      internal.push(seg);
    } else {
      // Either District outer boundary (count===1) OR border between two DIFFERENT Zones (owners.size > 1)
      outer.push(seg);
    }
  });
  return { zoneOuterEdges: outer, internalCityEdges: internal };
}

const pointKey = ([x, y]: [number, number]) => `${Math.round(x * 4000)},${Math.round(y * 4000)}`;

/** Which areas share a point of their outlines */
function findTouching(ids: string[], outlines: Array<[id: string, ring: [number, number][]]>): Map<string, Set<string>> {
  const idsAtPoint = new Map<string, Set<string>>();
  outlines.forEach(([id, ring]) =>
    ring.forEach((point) => {
      const key = pointKey(point);
      const at = idsAtPoint.get(key);
      if (at) at.add(id);
      else idsAtPoint.set(key, new Set([id]));
    })
  );
  const touching = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  idsAtPoint.forEach((at) => {
    if (at.size > 1) at.forEach((a) => at.forEach((b) => a !== b && touching.get(a)?.add(b)));
  });
  return touching;
}

/** Gives each zone a shade number that no touching zone has. The same zones always get the same shades. */
export function pickZoneShades(
  zoneIds: string[],
  cities: CityGeo[],
  cityPolyById: Map<string, [number, number][]>,
  cityToZoneId: Map<string, string>,
  near: Record<string, string[]>,
  shadeCount: number
): Map<string, number> {
  const outlines: Array<[string, [number, number][]]> = [];
  cities.forEach((city) => {
    const zoneId = cityToZoneId.get(city.id);
    if (zoneId) outlines.push([zoneId, cityPolyById.get(city.id) || []]);
  });
  const touching = findTouching(zoneIds, outlines);
  // Neighbours across a creek or a small gap share no point
  Object.entries(near).forEach(([city, others]) => {
    const a = cityToZoneId.get(city);
    others.forEach((o) => {
      const b = cityToZoneId.get(o);
      if (a && b && a !== b) touching.get(a)?.add(b);
    });
  });
  return pickShades(touching, shadeCount);
}

/**
 * The same for the districts of a state map. With spread off, a district keeps the first shade unless one it
 * touches already has it.
 */
export function pickDistrictShades(
  districts: Array<{ id: string; geometry?: { type: string; coordinates: any } | null }>,
  shadeCount: number,
  spread = true
): Map<string, number> {
  const outlines: Array<[string, [number, number][]]> = [];
  districts.forEach(({ id, geometry }) => {
    const polygons: [number, number][][][] =
      geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
    polygons.forEach((rings) => rings.forEach((ring) => outlines.push([id, ring])));
  });
  return pickShades(findTouching(districts.map((d) => d.id), outlines), shadeCount, spread);
}

function pickShades(touching: Map<string, Set<string>>, shadeCount: number, spread = true): Map<string, number> {
  const shades = new Map<string, number>();
  const used = new Array<number>(shadeCount).fill(0);
  const left = new Set([...touching.keys()].sort());
  while (left.size > 0) {
    // The area with the most shades around it has the fewest left to choose from
    let next = '';
    let most = -1;
    left.forEach((id) => {
      const around = new Set([...touching.get(id)!].map((o) => shades.get(o)).filter((s) => s !== undefined)).size;
      const rank = around * 100 + touching.get(id)!.size;
      if (rank > most) [next, most] = [id, rank];
    });
    left.delete(next);
    const clashes = new Array<number>(shadeCount).fill(0);
    touching.get(next)!.forEach((o) => shades.has(o) && clashes[shades.get(o)!]++);
    let best = 0;
    for (let s = 1; s < shadeCount; s++) {
      if (clashes[s] < clashes[best] || (spread && clashes[s] === clashes[best] && used[s] < used[best])) best = s;
    }
    shades.set(next, best);
    used[best]++;
  }
  return shades;
}

/**
 * Generates seamless whole-City Zones fitted inside a district's real boundary.
 * NEVER cuts or splits a City across multiple distributors unless explicitly split via Split City.
 */
const TALUK_EQUIVALENCE: Record<string, string> = {
  baglan: 'satana',
  satana: 'baglan',
  peth: 'peint',
  peint: 'peth',
  yevla: 'yeola',
  yeola: 'yevla',
  chandvad: 'chandwad',
  chandwad: 'chandvad',
  kalwan: 'kalvan',
  kalvan: 'kalwan',
  tnarasipura: 'tirumakudalnarsipur',
  tirumakudalnarsipur: 'tnarasipura',
  hdkote: 'heggadadevankote',
  heggadadevankote: 'hdkote',
  krnagar: 'krishnarajanagara',
  krishnarajanagara: 'krnagar',
  periyapatna: 'piriyapatna',
  piriyapatna: 'periyapatna',
  maredpalle: 'marredpally',
  marredpally: 'maredpalle',
  tirumalagiri: 'tirumalgiri',
  tirumalgiri: 'tirumalagiri',
  himayathnagar: 'himayatnagar',
  himayatnagar: 'himayathnagar',
};

export function normalizeCityKey(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(city|taluk|taluka|tehsil|mandal|town|urban|rural|mun|corp|cantt)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
  return TALUK_EQUIVALENCE[base] || base;
}

function getNormalizedCityTokens(name: string): string[] {
  const parts = name
    .split(/\s*(?:&|,|\/|\+| and )\s*/i)
    .map((p) => normalizeCityKey(p))
    .filter(Boolean);
  const full = normalizeCityKey(name);
  if (full && !parts.includes(full)) parts.push(full);
  return parts;
}

export function isCityDuplicateOrCovered(candidate: CityGeo, existingCities: CityGeo[]): boolean {
  const cTokens = getNormalizedCityTokens(candidate.name);
  return existingCities.some((ec) => {
    if (ec.id === candidate.id || ec.id.startsWith(`${candidate.id}-`)) return true;
    // An area can carry the name of another Taluka: only its id counts
    if (isNaturalArea(ec.id) || isNaturalArea(candidate.id)) return false;
    const eTokens = getNormalizedCityTokens(ec.name);
    if (cTokens.some((ct) => eTokens.includes(ct))) return true;
    return false;
  });
}

/** Keeps a zone outline small enough for one Sheet cell (50,000 characters); big district borders have thousands of points */
export function thinRing(ring: [number, number][], maxPoints = 600): [number, number][] {
  if (ring.length <= maxPoints) return ring;
  const step = Math.ceil(ring.length / maxPoints);
  return [...ring.slice(0, -1).filter((_, i) => i % step === 0), ring[ring.length - 1]];
}

/** The areas zones are built from: whole Talukas, and for a big Taluka its pincodes and neighbourhoods */
export function getDistrictUnits(district: DistrictRecord): CityGeo[] {
  return (district.cities || [])
    // A zone never holds land of another district
    .filter((c) => !/-T\d/.test(c.id) || homeDistrictId(c.id) === district.id)
    .flatMap((c) => district.areas?.[c.id] || [c])
    .map((c) => ({ ...c }));
}

/** Which areas touch, by full id and in both directions */
export function getDistrictNear(district: DistrictRecord): Record<string, string[]> {
  const full = (id: string) => (/^T\d/.test(id) ? `${district.id}-${id}` : id);
  const out: Record<string, string[]> = {};
  Object.entries(district.near || {}).forEach(([a, list]) =>
    list.forEach((b) => {
      (out[full(a)] ??= []).push(full(b));
      (out[full(b)] ??= []).push(full(a));
    })
  );
  return out;
}

/** For zones smaller than the areas: cuts an area into parts with equal numbers of people, spread around its middle */
function cutUnitsForSmallZones(units: CityGeo[], near: Record<string, string[]>, average: number) {
  const partsOf = new Map<string, CityGeo[]>();
  units.forEach((u) => {
    const n = Math.max(1, Math.min(60, Math.ceil(u.population / (average * 0.28))));
    if (n === 1) {
      partsOf.set(u.id, [u]);
      return;
    }
    const radius = Math.sqrt(u.areaKm2 / Math.PI) / 111;
    const share = (total: number, k: number) => Math.round((total * (k + 1)) / n) - Math.round((total * k) / n);
    partsOf.set(
      u.id,
      Array.from({ length: n }, (_, k) => {
        const angle = k * 2.39996;
        const far = radius * 0.85 * Math.sqrt((k + 0.5) / n);
        return {
          ...u,
          id: `${u.id}-S${k + 1}`,
          name: `${shortAreaName(u.name)} — Part ${k + 1}`,
          population: share(u.population, k),
          census2011Population: u.census2011Population ? share(u.census2011Population, k) : undefined,
          areaKm2: Math.max(0.1, Number((u.areaKm2 / n).toFixed(1))),
          lng: Number((u.lng + far * Math.cos(angle)).toFixed(4)),
          lat: Number((u.lat + far * Math.sin(angle)).toFixed(4)),
        };
      })
    );
  });
  const apart = (a: CityGeo, b: CityGeo) => Math.hypot(a.lng - b.lng, a.lat - b.lat);
  const out: Record<string, string[]> = {};
  partsOf.forEach((parts, id) => {
    const around = (near[id] || []).flatMap((other) => partsOf.get(other) || []);
    parts.forEach((p) => {
      const inside = parts.filter((q) => q !== p).sort((a, b) => apart(a, p) - apart(b, p)).slice(0, 3);
      const beside = around.filter((q) => parts.every((x) => apart(x, q) >= apart(p, q)));
      out[p.id] = [...inside, ...beside].map((q) => q.id);
    });
  });
  return { units: [...partsOf.values()].flat(), near: out };
}

/** Joins areas into `count` connected zones; a Taluka whose areas all landed in one zone is written as the whole Taluka */
function groupAreas(district: DistrictRecord, allUnits: CityGeo[], count: number, min: number, max: number, mayCut = true): CityGeo[][] {
  const people = allUnits.reduce((s, u) => s + u.population, 0);
  const districtNear = getDistrictNear(district);
  // Zones of 4-7 lakh are only joined. Much smaller ones need parts of an area
  const isSmall = mayCut && people / count < 300000 && allUnits.some((u) => u.population > (people / count) * 0.4);
  const { units, near } = isSmall
    ? cutUnitsForSmallZones(allUnits, districtNear, people / count)
    : { units: allUnits, near: districtNear };
  const byId = new Map(units.map((u) => [u.id, u]));
  const zoneOf = groupUnitsIntoZones(
    units.map((u) => ({
      id: u.id,
      parent: baseCityId(u.id),
      pop: u.population,
      lng: u.lng,
      lat: u.lat,
      areaKm2: u.areaKm2,
      near: (near[u.id] || []).filter((id) => byId.has(id)),
    })),
    count,
    min,
    max
  );
  const groups: CityGeo[][] = Array.from({ length: count }, () => []);
  units.forEach((u, i) => groups[zoneOf[i]].push(u));
  const wholeById = new Map((district.cities || []).map((c) => [c.id, c]));
  const unitById = new Map(allUnits.map((u) => [u.id, u]));
  const partCount = new Map<string, number>();
  const unitOf = (id: string) => (unitById.has(id) ? id : id.replace(/-S\d+$/, ''));
  units.forEach((u) => partCount.set(unitOf(u.id), (partCount.get(unitOf(u.id)) || 0) + 1));
  return groups.map((parts) => {
    // All parts of one area in one zone: write the area itself
    const group = [...new Set(parts.map((c) => unitOf(c.id)))].flatMap((id) => {
      const mine = parts.filter((c) => unitOf(c.id) === id);
      return mine.length === partCount.get(id) ? [unitById.get(id)!] : mine;
    });
    const out: CityGeo[] = [];
    new Set(group.map((c) => baseCityId(c.id))).forEach((root) => {
      const mine = group.filter((c) => baseCityId(c.id) === root);
      const whole = wholeById.get(root);
      const all = district.areas?.[root];
      out.push(...(whole && all && all.every((a) => mine.some((c) => c.id === a.id)) ? [{ ...whole }] : mine));
    });
    return out;
  });
}

/** "Andheri East (400069)" -> "Andheri East" */
const shortAreaName = (name: string) => name.replace(/\s*\(\d{6}.*?\)$/, '').replace(/( part)? \d+$/, '').split(' / ')[0];

export function autoSuggestZonesForDistrict(
  district: DistrictRecord,
  targetPopPerZone: number = DEFAULT_ZONE_TARGET_POP,
  managedByOverride?: string,
  districtRing?: [number, number][],
  overrideCount?: number
): ZoneRecord[] {
  const units = getDistrictUnits(district);
  const totalPop = units.reduce((s, c) => s + c.population, 0);
  const count = overrideCount
    ? Math.max(1, Math.min(MAX_ZONES_PER_DISTRICT, overrideCount))
    : getRecommendedZoneCount({ ...district, population: totalPop || district.population }, targetPopPerZone);
  const ring = districtRing && districtRing.length >= 4 ? districtRing : buildDistrictFallbackRing(district);
  const average = totalPop / count;

  let groupedCities: CityGeo[][] = Array.from({ length: count }, () => []);
  if (count === 1) {
    groupedCities = groupAreas(district, units, 1, 0, Infinity);
  } else if (totalPop > 0) {
    // 4-7 lakh whenever the zone count allows it, else close to the average the user asked for
    const inRange = average >= ZONE_MIN_POP && average <= ZONE_MAX_POP;
    // A 7-8 lakh district cannot have two zones of 4 lakh: keep its two halves nearly equal
    const tolerance = average > 350000 && average < ZONE_MIN_POP ? 0.08 : 0.25;
    groupedCities = groupAreas(
      district,
      units,
      count,
      inRange ? ZONE_MIN_POP : average * (1 - tolerance),
      inRange ? ZONE_MAX_POP : average * (1 + tolerance)
    );
    // Main town's zone first, then the others by distance from it
    const distKey = normalizeCityKey(district.name);
    const hq =
      units.find((c) => normalizeCityKey(c.name) === distKey) ||
      [...units].sort((a, b) => b.population - a.population)[0];
    const distance = (group: CityGeo[]) => Math.min(...group.map((c) => Math.hypot(c.lng - hq.lng, c.lat - hq.lat)));
    groupedCities.sort((a, b) => distance(a) - distance(b));
    groupedCities.forEach((group) =>
      group.sort((a, b) => Number(b.id === hq.id) - Number(a.id === hq.id) || b.population - a.population)
    );
  }

  const fallbackSeeds = generateSeedsInRing(ring, count, district.center);
  const refinedSeeds: [number, number][] = groupedCities.map((grp, idx) => {
    if (grp.length > 0) {
      return [
        grp.reduce((sum, c) => sum + c.lng, 0) / grp.length,
        grp.reduce((sum, c) => sum + c.lat, 0) / grp.length,
      ];
    }
    return fallbackSeeds[idx] || district.center;
  });

  const voronoiPolys = partitionPolygonVoronoi(ring, refinedSeeds);
  const zones: ZoneRecord[] = [];

  for (let i = 0; i < count; i++) {
    const polygon = thinRing(voronoiPolys[i] && voronoiPolys[i].length >= 4 ? voronoiPolys[i] : ring);
    const center = computePolygonCentroid(polygon);

    const assignedCities = groupedCities[i];
    const fallbackCity: CityGeo = {
      id: `${district.id}-ZC-${i + 1}`,
      name: `${district.name} Area ${i + 1}`,
      areaKm2: Math.max(10, Math.round(district.areaKm2 / count)),
      population: Math.round(district.population / count),
      lat: center[1],
      lng: center[0],
      pincodes: [
        {
          code: String(400001 + i * 11),
          lat: center[1],
          lng: center[0],
          villageCount: Math.max(8, Math.round(district.villagesCount / count)),
          villages: [`Main Ward ${i + 1}`, `Market Yard ${i + 1}`, `Cluster ${i + 1}`],
        },
      ],
    };

    const zoneCities = assignedCities.length > 0 ? assignedCities : [fallbackCity];
    const zPop =
      assignedCities.length > 0
        ? assignedCities.reduce((s, c) => s + c.population, 0)
        : Math.round(district.population / count);
    const zArea =
      assignedCities.length > 0
        ? Math.max(2, assignedCities.reduce((s, c) => s + c.areaKm2, 0))
        : Math.max(2, Math.round(district.areaKm2 / count));

    const placeNames = [...new Set(zoneCities.map((ct) => shortAreaName(ct.name)))];
    const labelSuffix =
      i === 0 && zoneCities.length >= 2 && normalizeCityKey(zoneCities[0].name) === normalizeCityKey(district.name)
        ? `${zoneCities[0].name} & Around`
        : placeNames.length > 3
          ? `${placeNames.slice(0, 2).join(' & ')} +${placeNames.length - 2} more`
          : placeNames.join(' & ');

    zones.push({
      id: makeZoneId(district, i + 1),
      stateId: district.stateId,
      stateName: district.stateName,
      districtId: district.id,
      districtName: district.name,
      name: `Zone ${i + 1} · ${labelSuffix}`,
      areaKm2: zArea,
      population: zPop,
      targetPackets: Math.max(500, Math.round(zPop / 10000) * 100),
      defaultValidityDays: 90,
      alertDaysThreshold: 15,
      managedBy: managedByOverride || district.managedBy || 'Unassigned',
      cityIds: zoneCities.map((ct) => ct.id),
      cities: zoneCities,
      polygon,
      center,
      distributor: null,
      activeOrder: null,
      history: [],
    });
  }

  return zones;
}

/** A joined district has no people of its own to show: say where its Talukas are instead */
export const isJoinedDistrict = (d: DistrictRecord) => d.cities.length === 0 && Boolean(d.sharedWith);
export const districtPopLabel = (d: DistrictRecord) =>
  isJoinedDistrict(d) ? `In zones of ${d.sharedWith!.join(', ')}` : formatLakhs(d.population);

/**
 * Zones in the Sheet keep the population they had when they were made. This gives them the catalog's present figures,
 * so that a zone, its Talukas and its district add up on every screen. Returns the same array when nothing changes.
 */
export function refreshZonePopulations(zones: ZoneRecord[], districts: DistrictRecord[]): ZoneRecord[] {
  const rootOf = (id: string) => id.match(/^.*?-T\d+(x\d+)?(?=-|$)/)?.[0];
  const plainName = (name: string) => name.split(' — ')[0].trim().toLowerCase();
  const byId = new Map<string, CityGeo>();
  const byName = new Map<string, CityGeo>();
  districts.forEach((d) => {
    d.cities.forEach((c) => {
      byId.set(c.id, c);
      byName.set(`${d.id}|${plainName(c.name)}`, c);
    });
    Object.values(d.areas || {}).forEach((list) => list.forEach((a) => byId.set(a.id, a)));
  });
  const recordOf = (c: CityGeo) => {
    // An area has its own figures; its name may be the same as another Taluka's
    if (isNaturalArea(c.id)) return undefined;
    const root = rootOf(c.id);
    if (!root) return undefined;
    const same = byId.get(root);
    // Older catalogs gave one id to two Talukas: the name decides
    return same && plainName(same.name) === plainName(c.name) ? same : byName.get(`${homeDistrictId(root)}|${plainName(c.name)}`);
  };
  const parts = new Map<CityGeo, { pop: number; area: number }>();
  zones.forEach((z) =>
    z.cities.forEach((c) => {
      const rec = recordOf(c);
      if (!rec || rootOf(c.id) === c.id) return;
      const sum = parts.get(rec) || { pop: 0, area: 0 };
      parts.set(rec, { pop: sum.pop + c.population, area: sum.area + c.areaKm2 });
    })
  );
  let anyChange = false;
  const next = zones.map((z) => {
    let changed = false;
    const cities = z.cities.map((c) => {
      const area = isNaturalArea(c.id) ? byId.get(c.id) : undefined;
      if (area && area.population !== c.population) {
        changed = true;
        return { ...c, population: area.population, census2011Population: area.census2011Population };
      }
      const rec = recordOf(c);
      if (!rec) return c;
      let share = 1;
      if (rootOf(c.id) !== c.id) {
        const sum = parts.get(rec)!;
        const isComplete = sum.area >= rec.areaKm2 * 0.9;
        const wanted = isComplete ? rec.population : rec.population * Math.min(1, sum.area / Math.max(1, rec.areaKm2));
        if (sum.pop <= 0 || Math.abs(sum.pop / Math.max(1, wanted) - 1) < 0.02) return c;
        share = (c.population / sum.pop) * (wanted / Math.max(1, rec.population));
      }
      const population = Math.round(rec.population * share);
      const id = rootOf(c.id) === c.id ? rec.id : c.id;
      if (population === c.population && id === c.id) return c;
      changed = true;
      return {
        ...c,
        id,
        population,
        census2011Population: rec.census2011Population ? Math.round(rec.census2011Population * share) : undefined,
      };
    });
    if (!changed) return z;
    anyChange = true;
    return { ...z, cities, cityIds: cities.map((c) => c.id), population: cities.reduce((s, c) => s + c.population, 0) };
  });
  return anyChange ? next : zones;
}

/**
 * Shows each Taluka under the district whose zone holds it.
 * A district that shares a zone with its neighbour loses or gains Talukas here, so every screen counts them once.
 */
export function applySharedZones(districts: DistrictRecord[], zones: ZoneRecord[]): DistrictRecord[] {
  const known = new Set(districts.map((d) => d.id));
  const shared = new Set<string>();
  const rootId = baseCityId;
  zones.forEach((z) =>
    z.cities.forEach((c) => {
      const home = homeDistrictId(c.id);
      if (home !== z.districtId && known.has(home) && known.has(z.districtId)) shared.add(rootId(c.id));
    })
  );
  if (shared.size === 0) return districts;

  const gained = new Map<string, CityGeo[]>();
  const hosts = new Map<string, Set<string>>();
  zones.forEach((z) =>
    z.cities.forEach((c) => {
      if (!shared.has(rootId(c.id))) return;
      gained.set(z.districtId, [...(gained.get(z.districtId) || []), c]);
      const home = homeDistrictId(c.id);
      if (home !== z.districtId) hosts.set(home, (hosts.get(home) || new Set()).add(z.districtName));
    })
  );
  return districts.map((d) => {
    const own = d.cities.filter((c) => !shared.has(c.id));
    const extra = gained.get(d.id) || [];
    if (own.length === d.cities.length && extra.length === 0) return d;
    const cities = [...own, ...extra];
    return {
      ...d,
      cities,
      citiesCount: cities.length,
      population: cities.reduce((s, c) => s + c.population, 0),
      census2011Population: cities.reduce((s, c) => s + (c.census2011Population || 0), 0),
      sharedWith: hosts.has(d.id) ? [...hosts.get(d.id)!] : undefined,
    };
  });
}

export function getNextZoneNumber(existingZones: ZoneRecord[]): number {
  let maxNum = 0;
  existingZones.forEach((z) => {
    const m = z.id.match(/Z(\d+)$/i);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  });
  return Math.max(maxNum, existingZones.length) + 1;
}

/**
 * Carries Distributors, Orders, and History over when a District is regrouped, by matching shared Cities.
 * The matched zone keeps its old zone number too: the Google Sheet links all of these records by zone number.
 * Occupied zones that find no place are NOT in the result; check with findDroppedDistributors().
 */
export function preserveDistributorsOnRegroup(
  oldZones: ZoneRecord[],
  nextZones: ZoneRecord[]
): ZoneRecord[] {
  // Occupied zones choose first, then vacant zones that have past records
  const toKeep = [
    ...oldZones.filter((z) => Boolean(z.distributor)),
    ...oldZones.filter((z) => !z.distributor && z.history.length > 0),
  ];
  if (toKeep.length === 0) return nextZones;

  const matchByIndex = new Map<number, ZoneRecord>();
  toKeep.forEach((oz) => {
    const cityIds = new Set(oz.cities.map((c) => baseCityId(c.id)));
    const cityNames = new Set(oz.cities.map((c) => c.name.toLowerCase()));
    const exactIds = new Set(oz.cities.map((c) => c.id));
    let bestIdx = -1;
    let bestPop = -1;
    nextZones.forEach((nz, idx) => {
      if (matchByIndex.has(idx)) return;
      const shared = nz.cities.filter((c) => cityIds.has(baseCityId(c.id)) || cityNames.has(c.name.toLowerCase()));
      if (shared.length === 0) return;
      const exact = shared.filter((c) => exactIds.has(c.id)).reduce((s, c) => s + c.population, 0);
      // Parts of one big Taluka: the same areas count most, then the nearest zone
      const km = oz.center && nz.center ? Math.hypot(oz.center[0] - nz.center[0], oz.center[1] - nz.center[1]) * 111 : 0;
      const pop = exact * 100 + shared.reduce((s, c) => s + c.population, 0) / (1 + km / 5);
      if (pop > bestPop) {
        bestPop = pop;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0) matchByIndex.set(bestIdx, oz);
  });

  const zoneNumber = (id: string) => Number(id.match(/Z(\d+)$/i)?.[1] || 0);
  const usedNumbers = new Set(toKeep.map((z) => zoneNumber(z.id)));
  let nextNumber = 1;

  return nextZones.map((nz, idx) => {
    const match = matchByIndex.get(idx);
    if (!match) {
      while (usedNumbers.has(nextNumber)) nextNumber++;
      const num = nextNumber++;
      return {
        ...nz,
        id: makeZoneId({ id: nz.districtId }, num),
        name: nz.name.replace(/^Zone \d+/, `Zone ${num}`),
      };
    }
    return {
      ...nz,
      id: match.id,
      name: nz.name.replace(/^Zone \d+/, `Zone ${zoneNumber(match.id)}`),
      distributor: match.distributor,
      activeOrder: match.activeOrder,
      history: match.history,
      managedBy: match.managedBy || nz.managedBy,
      defaultValidityDays: match.defaultValidityDays || nz.defaultValidityDays,
      alertDaysThreshold: match.alertDaysThreshold || nz.alertDaysThreshold,
    };
  });
}

/** Occupied zones whose distributor would be lost if oldZones were replaced by nextZones. */
export function findDroppedDistributors(oldZones: ZoneRecord[], nextZones: ZoneRecord[]): ZoneRecord[] {
  const kept = new Set(nextZones.filter((z) => Boolean(z.distributor)).map((z) => z.id));
  return oldZones.filter((z) => Boolean(z.distributor) && !kept.has(z.id));
}

export interface DistrictZoneAudit {
  totalCatalogCities: number;
  coveredCitiesCount: number;
  coveragePct: number;
  uncoveredCities: CityGeo[];
  duplicateCityNames: string[];
  emptyZones: ZoneRecord[];
  activeDistributorCount: number;
}

/** Talukas no zone has yet; of a Taluka that is only partly in zones, its left-over areas */
export function getUncoveredCities(district: DistrictRecord, zonedCities: CityGeo[]): CityGeo[] {
  const ids = new Set(zonedCities.map((c) => c.id));
  return district.cities.flatMap((c) => {
    const areas = district.areas?.[c.id];
    const isUsed = (a: CityGeo) => ids.has(a.id) || zonedCities.some((z) => z.id.startsWith(`${a.id}-`));
    if (!ids.has(c.id) && areas?.some(isUsed)) return areas.filter((a) => !isUsed(a));
    return isCityDuplicateOrCovered(c, zonedCities) ? [] : [c];
  });
}

export function auditDistrictZones(
  district: DistrictRecord,
  zones: ZoneRecord[]
): DistrictZoneAudit {
  const assignedCounts = new Map<string, number>();
  const zonedCities: CityGeo[] = [];
  zones.forEach((z) => {
    const seenInZone = new Set<string>();
    z.cities.forEach((c) => {
      zonedCities.push(c);
      // Two areas may share a name; Talukas are compared by name because older ids differ
      const key = isNaturalArea(c.id) ? c.id : normalizeCityKey(c.name) || c.id.toLowerCase();
      if (!seenInZone.has(key)) {
        seenInZone.add(key);
        assignedCounts.set(key, (assignedCounts.get(key) || 0) + 1);
      }
    });
  });

  const duplicateCityNames: string[] = [];
  const nameOfArea = new Map(zonedCities.filter((c) => isNaturalArea(c.id)).map((c) => [c.id, c.name]));
  assignedCounts.forEach((count, name) => {
    if (count > 1) duplicateCityNames.push(nameOfArea.get(name) || name);
  });

  const uncoveredCities = getUncoveredCities(district, zonedCities);
  const coveredCitiesCount = district.cities.length - new Set(uncoveredCities.map((c) => baseCityId(c.id))).size;
  const coveragePct =
    district.cities.length > 0
      ? Math.round((coveredCitiesCount / district.cities.length) * 100)
      : zones.length > 0
        ? 100
        : 0;

  return {
    totalCatalogCities: district.cities.length,
    coveredCitiesCount,
    coveragePct,
    uncoveredCities,
    duplicateCityNames,
    emptyZones: zones.filter((z) => z.cities.length === 0),
    activeDistributorCount: zones.filter((z) => Boolean(z.distributor)).length,
  };
}

/**
 * Merges 1 or more Cities tapped on the District map into a single Zone, using Voronoi inside the district ring.
 */
export function buildZoneFromCities(
  district: DistrictRecord,
  selectedCities: CityGeo[],
  existingZones: ZoneRecord[],
  managedByOverride?: string,
  districtRing?: [number, number][]
): ZoneRecord {
  const nextNum = getNextZoneNumber(existingZones);
  const zId = makeZoneId(district, nextNum);

  const avgLng = selectedCities.reduce((s, c) => s + c.lng, 0) / selectedCities.length;
  const avgLat = selectedCities.reduce((s, c) => s + c.lat, 0) / selectedCities.length;

  const ring = districtRing && districtRing.length >= 4 ? districtRing : buildDistrictFallbackRing(district);
  const allSeeds: [number, number][] = [
    ...existingZones.map((z) => z.center),
    [avgLng, avgLat],
  ];
  const cells = partitionPolygonVoronoi(ring, allSeeds);
  const polygon = cells[cells.length - 1] && cells[cells.length - 1].length >= 4 ? cells[cells.length - 1] : ring;
  const center = computePolygonCentroid(polygon);

  const totalPop = selectedCities.reduce((s, c) => s + c.population, 0);
  const totalArea = selectedCities.reduce((s, c) => s + c.areaKm2, 0);

  return {
    id: zId,
    stateId: district.stateId,
    stateName: district.stateName,
    districtId: district.id,
    districtName: district.name,
    name: `Zone ${nextNum} · ${selectedCities.map((c) => c.name).join(' & ')}`,
    areaKm2: Math.max(10, totalArea),
    population: totalPop,
    targetPackets: Math.max(4000, Math.round(totalPop / 100000) * 1000),
    defaultValidityDays: 90,
    alertDaysThreshold: 15,
    managedBy: managedByOverride || district.managedBy || 'Unassigned',
    cityIds: selectedCities.map((c) => c.id),
    cities: selectedCities,
    polygon,
    center,
    distributor: null,
    activeOrder: null,
    history: [],
  };
}

/**
 * Splits a single large City into N organic Voronoi Zones (e.g., Mysuru Taluk or Pune City into 3–6 zones).
 */
export function splitCityIntoZones(
  district: DistrictRecord,
  city: CityGeo,
  parts: number,
  existingZones: ZoneRecord[],
  managedByOverride?: string,
  districtRing?: [number, number][]
): ZoneRecord[] {
  const count = Math.max(2, Math.min(24, Math.round(parts)));
  // A big Taluka is divided along its real pincodes and neighbourhoods
  const areas = district.areas?.[city.id];
  if (areas) {
    const pop = areas.reduce((s, a) => s + a.population, 0) / count;
    const first = getNextZoneNumber(existingZones.filter((z) => !z.cities.some((c) => c.id === city.id)));
    return groupAreas(district, areas.map((a) => ({ ...a })), count, pop * 0.8, pop * 1.2, areas.length < count).map((cities, i) => {
      const zone = buildZoneFromCities(district, cities, existingZones, managedByOverride || district.managedBy || 'Unassigned', districtRing);
      return { ...zone, id: makeZoneId(district, first + i) };
    });
  }
  const span = Math.max(0.06, Math.min(0.2, Math.sqrt(Math.max(10, city.areaKm2)) / 220));
  const cityRing: [number, number][] = [
    [city.lng - span, city.lat - span],
    [city.lng + span, city.lat - span],
    [city.lng + span, city.lat + span],
    [city.lng - span, city.lat + span],
    [city.lng - span, city.lat - span],
  ];
  const parentRing = districtRing && districtRing.length >= 4 ? districtRing : cityRing;
  const seeds = generateSeedsInRing(cityRing, count, [city.lng, city.lat]);
  const cells = partitionPolygonVoronoi(parentRing, seeds);

  // Cluster real pincodes geographically (sorted by angle/lng around city center) so neighboring pincodes stay together!
  const sortedPins = [...(city.pincodes || [])].sort((a, b) => {
    const angA = Math.atan2((a.lat || city.lat) - city.lat, (a.lng || city.lng) - city.lng);
    const angB = Math.atan2((b.lat || city.lat) - city.lat, (b.lng || city.lng) - city.lng);
    return angA - angB;
  });

  const pinGroups: typeof sortedPins[] = Array.from({ length: count }, () => []);
  if (sortedPins.length >= count) {
    // Contiguous angular slices so pincodes form clean geographic zones
    sortedPins.forEach((pin, i) => {
      const bucket = Math.min(count - 1, Math.floor((i * count) / sortedPins.length));
      pinGroups[bucket].push(pin);
    });
  } else if (sortedPins.length > 0) {
    // Fewer pincodes than zones: assign each pincode cleanly to its own slice, rest share city pincode list
    for (let i = 0; i < sortedPins.length; i++) {
      pinGroups[i].push(sortedPins[i]);
    }
  }

  // Weight population & area by real village counts when every bucket has pincodes
  const bucketWeights = pinGroups.map((pg) =>
    pg.reduce((s, p) => s + Math.max(1, p.villageCount || p.villages?.length || 1), 0)
  );
  const allHavePins = bucketWeights.every((w) => w > 0);
  const totalWeight = allHavePins ? bucketWeights.reduce((s, w) => s + w, 0) : count;

  const out: ZoneRecord[] = [];
  let seq = getNextZoneNumber(existingZones.filter((z) => !z.cities.some((c) => c.id === city.id))) - 1;
  let popUsed = 0;
  let areaUsed = 0;

  for (let idx = 0; idx < count; idx++) {
    seq++;
    const assignedPins = pinGroups[idx];
    const weight = allHavePins ? bucketWeights[idx] : 1;
    const isLast = idx === count - 1;
    const partPop = isLast
      ? Math.max(1000, city.population - popUsed)
      : Math.max(1000, Math.round((city.population * weight) / totalWeight));
    const partArea = isLast
      ? Math.max(1, city.areaKm2 - areaUsed)
      : Math.max(1, Math.round((city.areaKm2 * weight) / totalWeight));
    popUsed += partPop;
    areaUsed += partArea;

    const partC2011 = city.census2011Population
      ? Math.round((city.census2011Population * weight) / totalWeight)
      : undefined;

    const polygon = cells[idx] && cells[idx].length >= 4 ? cells[idx] : parentRing;
    const pinCenter: [number, number] | null =
      assignedPins.length > 0
        ? [
            assignedPins.reduce((s, p) => s + (p.lng || city.lng), 0) / assignedPins.length,
            assignedPins.reduce((s, p) => s + (p.lat || city.lat), 0) / assignedPins.length,
          ]
        : null;
    const center = pinCenter || computePolygonCentroid(polygon);

    const zNum = idx + 1;
    const pinTag =
      assignedPins.length > 0
        ? ` (${assignedPins.slice(0, 2).map((p) => p.code).join(', ')}${assignedPins.length > 2 ? '…' : ''})`
        : '';

    const subCity: CityGeo = {
      ...city,
      id: `${city.id}-S${zNum}`,
      name: `${city.name} — Zone ${zNum}${pinTag}`,
      population: partPop,
      census2011Population: partC2011,
      areaKm2: partArea,
      lat: center[1],
      lng: center[0],
      pincodes: assignedPins.length > 0 ? assignedPins : city.pincodes,
    };

    out.push({
      id: makeZoneId(district, seq),
      stateId: district.stateId,
      stateName: district.stateName,
      districtId: district.id,
      districtName: district.name,
      name: `${city.name} · Zone ${zNum}${pinTag}`,
      areaKm2: partArea,
      population: partPop,
      targetPackets: Math.max(1000, Math.round(partPop / 100000) * 1000 || 2000),
      defaultValidityDays: 90,
      alertDaysThreshold: 15,
      managedBy: managedByOverride || district.managedBy || 'Unassigned',
      cityIds: [subCity.id],
      cities: [subCity],
      polygon,
      center,
      distributor: null,
      activeOrder: null,
      history: [],
    });
  }
  return out;
}

export function formatIN(num: number): string {
  return Number(num || 0).toLocaleString('en-IN');
}

/** 2026-12-19 becomes "19 Dec 2026" */
export function formatDay(iso?: string): string {
  const [y, m, d] = (iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 'not set';
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}

export function formatLakhs(num: number): string {
  if (num >= 10000000) return `${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `${(num / 100000).toFixed(2)} L`;
  return formatIN(num);
}

export function getOrCreateDeviceId(): string {
  const key = 'gazi_device_id_v1';
  let id = localStorage.getItem(key);
  if (!id) {
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const rand2 = Date.now().toString(36).slice(-4).toUpperCase();
    id = `GAZI-${rand}-${rand2}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function detectDeviceLabel(): string {
  const ua = navigator.userAgent;
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac/i.test(ua)
          ? 'macOS'
          : 'Linux';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
      ? 'Chrome'
      : /Safari/i.test(ua)
        ? 'Safari'
        : /Firefox/i.test(ua)
          ? 'Firefox'
          : 'Browser';
  return `${os} ${isMobile ? 'Mobile' : 'Desktop'} (${browser})`;
}

export function buildWhatsAppRenewalUrl(zone: ZoneRecord, daysLeft: number): string {
  const phone = normalizePhone(zone.distributor?.phone || '');
  const fullPhone = phone.length === 10 ? `91${phone}` : phone;
  const msg =
    `Assalamu Alaikum ${zone.distributor?.ownerName || 'Partner'},\n\n` +
    `This is a reminder from *GAZI WELLNESS PVT LTD* regarding your distributorship for *${zone.id} (${zone.name}, ${zone.districtName})*.\n` +
    `• Current Order: ${formatIN(zone.activeOrder?.packets || 0)} packets\n` +
    (daysLeft > 0
      ? `• Validity Remaining: *${daysLeft} days* (Expires: ${zone.activeOrder?.endDate})\n\n` +
        `Please place your repeat order of ${formatIN(zone.targetPackets)} packets before ${zone.activeOrder?.endDate} to keep your exclusive zone active.`
      : `• Validity: *${zone.activeOrder?.endDate ? `Ended on ${zone.activeOrder.endDate}` : 'Not active'}*\n\n` +
        `Please place your repeat order of ${formatIN(zone.targetPackets)} packets to make your exclusive zone active again.`);
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;
}

export function getZoneTerritoryCounts(zone: ZoneRecord): {
  citiesCount: number;
  pincodesCount: number;
  villagesCount: number;
  allPincodes: string[];
} {
  const pinSet = new Set<string>();
  let villagesCount = 0;
  zone.cities.forEach((ct) => {
    ct.pincodes.forEach((p) => {
      pinSet.add(p.code);
      villagesCount += p.villageCount || p.villages.length || 0;
    });
  });
  return {
    citiesCount: zone.cities.length,
    pincodesCount: pinSet.size,
    villagesCount,
    allPincodes: Array.from(pinSet),
  };
}

export function getExcludedDistrictTalukas(
  zone: ZoneRecord,
  districtCities?: CityGeo[]
): CityGeo[] {
  if (!districtCities || districtCities.length === 0) return [];
  return districtCities.filter((c) => !isCityDuplicateOrCovered(c, zone.cities));
}

export function buildZoneTerritoryReportText(
  computed: ZoneComputed,
  districtCities?: CityGeo[]
): string {
  const { zone, populationSharePct } = computed;
  const counts = getZoneTerritoryCounts(zone);
  const excluded = getExcludedDistrictTalukas(zone, districtCities);
  const isAppointed = Boolean(zone.distributor && zone.activeOrder);

  const header = isAppointed
    ? `*GAZI WELLNESS PVT LTD — OFFICIAL ALLOTTED DISTRIBUTOR TERRITORY*`
    : `*GAZI WELLNESS PVT LTD — EXCLUSIVE DISTRIBUTORSHIP TERRITORY SHEET*`;

  const partyBlock = isAppointed
    ? `• *Distributor:* ${zone.distributor!.firmName} (${zone.distributor!.ownerName})\n` +
      (zone.distributor!.panNumber ? `• *PAN:* ${zone.distributor!.panNumber}\n` : '') +
      (zone.distributor!.gstNumber ? `• *GST:* ${zone.distributor!.gstNumber}\n` : '') +
      `• *Order & Validity:* ${formatIN(zone.activeOrder!.packets)} pkts | ${zone.activeOrder!.startDate} to ${zone.activeOrder!.endDate} (${validityLabel(computed)})\n`
    : `• *Status:* AVAILABLE (Open for Appointment)\n` +
      `• *Target MOQ:* ${formatIN(zone.targetPackets)} packets / ${zone.defaultValidityDays} days\n`;

  const cityLines = zone.cities
    .map((ct, idx) => {
      const pinDetails = ct.pincodes
        .map(
          (p) =>
            `    - PIN ${p.code} (~${p.villageCount || p.villages.length} villages): ${p.villages.join(', ')}`
        )
        .join('\n');
      return `${idx + 1}. *${ct.name}* — Pop: *${formatIN(ct.population)}* | Area: ${formatIN(ct.areaKm2)} km²\n${pinDetails}`;
    })
    .join('\n\n');

  const excludedBlock =
    excluded.length > 0
      ? `\n\n*EXCLUDED AREAS (NOT IN THIS ZONE — ${zone.districtName} District):*\n${excluded.map((e) => e.name).join(', ')}`
      : '';

  return (
    `${header}\n\n` +
    `• *Zone:* ${zone.name} (${zone.id})\n` +
    `• *District & State:* ${zone.districtName}, ${zone.stateName}\n` +
    partyBlock +
    `• *Assigned Telecaller:* ${zone.managedBy}\n` +
    `• *Total Coverage:* ${counts.citiesCount} Talukas/Cities | ${counts.pincodesCount} Pincodes | ~${formatIN(counts.villagesCount)} Villages\n` +
    `• *Total Population:* *${formatIN(zone.population)}* (${formatLakhs(zone.population)} · ${populationSharePct}% of ${zone.districtName})\n` +
    `• *Total Area:* ${formatIN(zone.areaKm2)} km²\n` +
    `• *MASTER PINCODE LIST:* ${counts.allPincodes.join(', ') || 'See taluka details'}\n\n` +
    `*EXACT ALLOTTED AREAS (TALUKAS, PINCODES & VILLAGES):*\n` +
    `${cityLines}${excludedBlock}\n\n` +
    `_Note: Only the listed Talukas, Pincodes & Villages above fall exclusively under ${zone.id}._`
  );
}

export function buildWhatsAppAllotmentUrl(
  computed: ZoneComputed,
  districtCities?: CityGeo[]
): string {
  const phone = normalizePhone(computed.zone.distributor?.phone || '');
  const fullPhone = phone.length === 10 ? `91${phone}` : phone;
  const text = buildZoneTerritoryReportText(computed, districtCities);
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppPitchUrl(zone: ZoneRecord): string {
  const counts = getZoneTerritoryCounts(zone);
  const cityBreakdown = zone.cities
    .map(
      (c, i) =>
        `  ${i + 1}. ${c.name} — Pop: ${formatIN(c.population)} | ${c.areaKm2} km² | PIN: ${c.pincodes.map((p) => p.code).join(', ')}`
    )
    .join('\n');
  const msg =
    `*GAZI WELLNESS PVT LTD — Exclusive Distributorship Territory*\n\n` +
    `• Zone ID: *${zone.id}* (${zone.name})\n` +
    `• District: ${zone.districtName}, ${zone.stateName}\n` +
    `• Total Population: *${formatIN(zone.population)}* (${formatLakhs(zone.population)})\n` +
    `• Coverage: ${counts.citiesCount} Cities · ${counts.pincodesCount} Pincodes · ~${formatIN(counts.villagesCount)} Villages · ${formatIN(zone.areaKm2)} km²\n` +
    `• Target MOQ: ${formatIN(zone.targetPackets)} packets / ${zone.defaultValidityDays} days\n\n` +
    `*Included Areas & Population:*\n${cityBreakdown}\n\n` +
    `Reply to book this exclusive zone!`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function exportZonesToExcel(
  computedZones: ZoneComputed[],
  filename = `gazi-wellness-zones-${todayISO()}.xlsx`
): void {
  const headers = [
    'Zone ID',
    'State',
    'District',
    'Zone Name',
    'Status',
    'Distributor Firm',
    'Owner Name',
    'PAN Card',
    'GST Number',
    'Packets Ordered',
    'Target Packets',
    'Start Date',
    'End Date',
    'Days Left',
    'Managed By (Telecaller)',
    'Population',
    'Share %',
    'Area (km2)',
    'Cities / Towns',
  ];

  const rows: Array<Array<string | number>> = computedZones.map((c) => [
    c.zone.id,
    c.zone.stateName,
    c.zone.districtName,
    c.zone.name,
    c.status.toUpperCase(),
    c.zone.distributor?.firmName || 'VACANT',
    c.zone.distributor?.ownerName || '',
    c.zone.distributor?.panNumber || '',
    c.zone.distributor?.gstNumber || '',
    c.zone.activeOrder?.packets || 0,
    c.zone.targetPackets,
    c.zone.activeOrder?.startDate || '',
    c.zone.activeOrder?.endDate || '',
    c.daysLeft,
    c.zone.managedBy,
    c.zone.population,
    `${c.populationSharePct}%`,
    c.zone.areaKm2,
    c.zone.cities.map((ct) => ct.name).join(' | '),
  ]);

  downloadFormattedExcel({
    title: 'GAZI WELLNESS PVT LTD — ZONES & DISTRIBUTOR TERRITORY REPORT',
    subtitle: `Generated on ${todayISO()} · Total Zones: ${computedZones.length}`,
    sheetName: 'Zones Master',
    headers,
    rows,
    filename,
    sumColumnIndices: [9, 10, 15, 17],
  });
}

export function exportZonesToCSV(computedZones: ZoneComputed[], filename = `gazi-wellness-zones-${todayISO()}.csv`): void {
  const headers = [
    'Zone ID',
    'State',
    'District',
    'Zone Name',
    'Status',
    'Distributor Firm',
    'Owner Name',
    'PAN Card',
    'GST Number',
    'Packets Ordered',
    'Target Packets',
    'Start Date',
    'End Date',
    'Days Left',
    'Managed By (Telecaller)',
    'Population',
    'Share %',
    'Area km2',
    'Cities',
  ];

  const rows = computedZones.map((c) => [
    c.zone.id,
    c.zone.stateName,
    c.zone.districtName,
    c.zone.name,
    c.status.toUpperCase(),
    c.zone.distributor?.firmName || 'VACANT',
    c.zone.distributor?.ownerName || '',
    c.zone.distributor?.panNumber || '',
    c.zone.distributor?.gstNumber || '',
    c.zone.activeOrder?.packets || 0,
    c.zone.targetPackets,
    c.zone.activeOrder?.startDate || '',
    c.zone.activeOrder?.endDate || '',
    c.daysLeft,
    c.zone.managedBy,
    c.zone.population,
    `${c.populationSharePct}%`,
    c.zone.areaKm2,
    c.zone.cities.map((ct) => ct.name).join(' | '),
  ]);

  downloadCSVFile(headers, rows, filename);
}

export function downloadCSVFile(
  headers: string[],
  rows: Array<Array<string | number>>,
  filename: string
): void {
  const csv = [headers, ...rows]
    .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');

  // Prepend UTF-8 BOM so Microsoft Excel renders ₹, km², and unicode cleanly without garbling
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
