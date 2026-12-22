import type {
  CityGeo,
  DistrictAssignment,
  DistrictRecord,
  ZoneComputed,
  ZoneRecord,
  ZoneStatus,
} from '../types';
import { downloadFormattedExcel } from './excelExport';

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
  available: '#0ea5e9',
  plain: '#64748b',
};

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
      status: 'available',
      daysLeft: 0,
      totalDays: zone.defaultValidityDays || 90,
      elapsedPct: 0,
      remainingPct: 0,
      populationSharePct: popShare,
    };
  }

  const totalDays = Math.max(1, zone.activeOrder.validityDays || zone.defaultValidityDays || 90);
  const daysLeft = diffDays(todayISO(), zone.activeOrder.endDate);

  // Auto-expire if past deadline
  if (daysLeft <= 0) {
    return {
      zone,
      status: 'available',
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

/** The Taluka id behind a split part ("…-T3-S2" -> "…-T3") */
export const baseCityId = (id: string) => id.replace(/-S\d+$/, '');

/** The district a Taluka or part lies in ("TG-MULU-20-T3-S2" -> "TG-MULU-20") */
export const homeDistrictId = (cityId: string) => cityId.replace(/-T\d+(x\d+)?(-.*)?$/, '');

/** A Taluka, or a rectangular part of one */
interface AreaPiece {
  city: CityGeo;
  share: number;
  pop: number;
  pins: CityGeo['pincodes'];
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const ZONE_CUT_AXES: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

/**
 * Divides areas into `count` compact groups whose population stays between `min` and `max`.
 * Cuts the district in two again and again, between whole Talukas where possible.
 * A Taluka is split only when no cut between whole Talukas can keep both sides inside the range.
 */
function divideAreasEvenly(cities: CityGeo[], count: number, min: number, max: number): AreaPiece[][] {
  const start: AreaPiece[] = cities.map((city) => {
    const half = Math.sqrt(Math.max(1, city.areaKm2)) / 222;
    return {
      city,
      share: 1,
      pop: city.population,
      pins: city.pincodes || [],
      x0: city.lng - half,
      x1: city.lng + half,
      y0: city.lat - half,
      y1: city.lat + half,
    };
  });
  const sumPop = (ps: AreaPiece[]) => ps.reduce((s, p) => s + p.pop, 0);
  // How spread out a group is, weighted by people
  const spread = (ps: AreaPiece[]) => {
    const total = sumPop(ps) || 1;
    const cx = ps.reduce((s, p) => s + p.pop * (p.x0 + p.x1), 0) / 2 / total;
    const cy = ps.reduce((s, p) => s + p.pop * (p.y0 + p.y1), 0) / 2 / total;
    return ps.reduce((s, p) => s + p.pop * (((p.x0 + p.x1) / 2 - cx) ** 2 + ((p.y0 + p.y1) / 2 - cy) ** 2), 0);
  };

  const splitPiece = (p: AreaPiece, axis: [number, number], leftMin: number, leftMax: number): [AreaPiece, AreaPiece] => {
    const alongX = axis[0] !== 0 && (axis[1] === 0 || p.x1 - p.x0 >= p.y1 - p.y0);
    const upward = alongX || axis[1] > 0;
    const pins = [...p.pins].sort((a, b) => (alongX ? a.lng - b.lng : upward ? a.lat - b.lat : b.lat - a.lat));
    const weights = pins.map((pin) => Math.max(1, pin.villageCount || pin.villages?.length || 1));
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    const ideal = (leftMin + leftMax) / 2 / p.pop;
    // Cut between two pincodes when that keeps the population in range, else by an even share
    let pinCut = 0;
    let pinShare = 0;
    let used = 0;
    let bestGap = Infinity;
    for (let i = 0; i < pins.length - 1; i++) {
      used += weights[i];
      const gap = Math.abs(used / totalWeight - ideal);
      if (gap < bestGap) {
        bestGap = gap;
        pinCut = i + 1;
        pinShare = used / totalWeight;
      }
    }
    const pinPop = pinShare * p.pop;
    const f = pinCut > 0 && pinPop >= leftMin && pinPop <= leftMax ? pinShare : ideal;
    const leftPop = Math.round(p.pop * f);
    const left: AreaPiece = { ...p, share: p.share * f, pop: leftPop, pins: pinCut > 0 ? pins.slice(0, pinCut) : pins };
    const right: AreaPiece = { ...p, share: p.share * (1 - f), pop: p.pop - leftPop, pins: pinCut > 0 ? pins.slice(pinCut) : pins };
    if (alongX) {
      left.x1 = right.x0 = p.x0 + (p.x1 - p.x0) * f;
    } else if (upward) {
      left.y1 = right.y0 = p.y0 + (p.y1 - p.y0) * f;
    } else {
      left.y0 = right.y1 = p.y1 - (p.y1 - p.y0) * f;
    }
    return [left, right];
  };

  // Zones that reach over a district border cost as much as a split Taluka
  const isMixed = (ps: AreaPiece[]) => (ps.some((p) => homeDistrictId(p.city.id) !== homeDistrictId(ps[0].city.id)) ? 1 : 0);

  interface Division {
    groups: AreaPiece[][];
    splits: number;
    spread: number;
  }

  const divide = (pieces: AreaPiece[], n: number): Division => {
    if (n <= 1) return { groups: [pieces], splits: isMixed(pieces), spread: spread(pieces) };
    const total = sumPop(pieces);
    const options: { left: AreaPiece[]; right: AreaPiece[]; a: number; splits: number; cost: number }[] = [];
    const sizes = n <= 4 ? Array.from({ length: n - 1 }, (_, i) => i + 1) : [Math.floor(n / 2), Math.ceil(n / 2)];

    ZONE_CUT_AXES.forEach((axis) => {
      const at = (p: AreaPiece) => ((p.x0 + p.x1) * axis[0] + (p.y0 + p.y1) * axis[1]) / 2;
      const sorted = [...pieces].sort((p, q) => at(p) - at(q));
      new Set(sizes).forEach((a) => {
        const b = n - a;
        const low = Math.max(min * a, total - max * b);
        const high = Math.min(max * a, total - min * b);
        const ideal = Math.min(high, Math.max(low, (total * a) / n));
        let before = 0;
        let crossing = -1;
        let popBefore = 0;
        sorted.forEach((p, i) => {
          const after = before + p.pop;
          if (after >= low && after <= high && i < sorted.length - 1) {
            const left = sorted.slice(0, i + 1);
            const right = sorted.slice(i + 1);
            options.push({ left, right, a, splits: 0, cost: spread(left) + spread(right) });
          }
          if (crossing < 0 && after > ideal) {
            crossing = i;
            popBefore = before;
          }
          before = after;
        });
        if (crossing < 0) crossing = sorted.length - 1;
        const p = sorted[crossing];
        const leftMin = Math.max(low - popBefore, 1);
        const leftMax = Math.min(high - popBefore, p.pop - 1);
        if (p.pop > 2 && leftMin <= leftMax) {
          const want = Math.min(leftMax, Math.max(leftMin, ideal - popBefore));
          const room = Math.min(want - leftMin, leftMax - want);
          const [l, r] = splitPiece(p, axis, want - room, want + room);
          const left = [...sorted.slice(0, crossing), l];
          const right = [r, ...sorted.slice(crossing + 1)];
          options.push({ left, right, a, splits: 1, cost: spread(left) + spread(right) });
        }
      });
    });

    // Fewest split Talukas first, then the most compact
    options.sort((p, q) => p.splits - q.splits || p.cost - q.cost);
    const whole = options.filter((o) => o.splits === 0).slice(0, n <= 4 ? 5 : 2);
    const cut = options.filter((o) => o.splits === 1).slice(0, n <= 4 ? 3 : 1);
    let best: Division | null = null;
    [...whole, ...cut].forEach((o) => {
      const l = divide(o.left, o.a);
      const r = divide(o.right, n - o.a);
      const d: Division = {
        groups: [...l.groups, ...r.groups],
        splits: o.splits + l.splits + r.splits,
        spread: l.spread + r.spread,
      };
      if (!best || d.splits < best.splits || (d.splits === best.splits && d.spread < best.spread)) best = d;
    });
    return best || { groups: [pieces, ...Array.from({ length: n - 1 }, () => [])], splits: 0, spread: 0 };
  };

  return divide(start, count).groups;
}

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

/** Turns divided pieces back into City records; split Talukas become "-S1", "-S2"… like Split City does */
function piecesToCities(groups: AreaPiece[][]): CityGeo[][] {
  const merged = groups.map((group) => {
    const byCity = new Map<string, AreaPiece[]>();
    group.forEach((p) => byCity.set(p.city.id, [...(byCity.get(p.city.id) || []), p]));
    return [...byCity.values()];
  });
  const partCount = new Map<string, number>();
  merged.forEach((group) => group.forEach((ps) => partCount.set(ps[0].city.id, (partCount.get(ps[0].city.id) || 0) + 1)));
  const nextPart = new Map<string, number>();

  return merged.map((group) =>
    group.map((ps) => {
      const city = ps[0].city;
      if (partCount.get(city.id) === 1) return { ...city };
      const part = (nextPart.get(city.id) || 0) + 1;
      nextPart.set(city.id, part);
      const pop = ps.reduce((s, p) => s + p.pop, 0);
      const share = ps.reduce((s, p) => s + p.share, 0);
      const pins = [...new Map(ps.flatMap((p) => p.pins).map((pin) => [pin.code, pin])).values()];
      const tag = pins.length > 0 ? ` (${pins.slice(0, 2).map((p) => p.code).join(', ')}${pins.length > 2 ? '…' : ''})` : '';
      return {
        ...city,
        id: `${city.id}-S${part}`,
        name: `${city.name} — Part ${part}${tag}`,
        population: pop,
        census2011Population: city.census2011Population ? Math.round(city.census2011Population * share) : undefined,
        areaKm2: Math.max(1, Math.round(city.areaKm2 * share)),
        lat: Number((ps.reduce((s, p) => s + p.pop * (p.y0 + p.y1), 0) / 2 / Math.max(1, pop)).toFixed(5)),
        lng: Number((ps.reduce((s, p) => s + p.pop * (p.x0 + p.x1), 0) / 2 / Math.max(1, pop)).toFixed(5)),
        pincodes: pins,
      };
    })
  );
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
    const eTokens = getNormalizedCityTokens(ec.name);
    if (cTokens.some((ct) => eTokens.includes(ct))) return true;
    return false;
  });
}

/**
 * Expands a district's Taluka list down to Pincode -> Village -> Sector sub-units
 * whenever the user wants MORE zones than the district has Talukas (e.g. >14 in Pune, or 10k-10L slabs).
 */
export function expandCityPoolForZoneCount(district: DistrictRecord, targetCount: number): CityGeo[] {
  const baseCities = (district.cities || []).map((c) => ({ ...c }));
  if (baseCities.length === 0 || targetCount <= baseCities.length) {
    return baseCities;
  }

  const units: CityGeo[] = baseCities;
  let guard = 0;
  const maxSteps = targetCount * 3;

  while (units.length < targetCount && guard++ < maxSteps) {
    const needed = targetCount - units.length;

    // 1. Prefer splitting the highest-population multi-pincode Taluka into individual Pincodes
    let pinIdx = -1;
    let bestPinPop = -1;
    for (let i = 0; i < units.length; i++) {
      if (units[i].pincodes.length > 1 && units[i].population > bestPinPop) {
        bestPinPop = units[i].population;
        pinIdx = i;
      }
    }
    if (pinIdx >= 0) {
      const parent = units.splice(pinIdx, 1)[0];
      const totalWeights = parent.pincodes.reduce((s, p) => s + Math.max(1, p.villageCount || p.villages.length || 1), 0);
      let remPop = parent.population;
      let remArea = parent.areaKm2;
      parent.pincodes.forEach((pin, idx) => {
        const isLast = idx === parent.pincodes.length - 1;
        const w = Math.max(1, pin.villageCount || pin.villages.length || 1);
        const popShare = isLast ? Math.max(1000, remPop) : Math.max(1000, Math.round((parent.population * w) / totalWeights));
        const areaShare = isLast ? Math.max(2, remArea) : Math.max(2, Math.round((parent.areaKm2 * w) / totalWeights));
        remPop -= popShare;
        remArea -= areaShare;
        const leadVillage = pin.villages[0] ? ` · ${pin.villages[0]}` : '';
        units.push({
          id: `${parent.id}-P${pin.code}-${idx + 1}`,
          name: `${parent.name} — ${pin.code}${leadVillage}`,
          population: popShare,
          areaKm2: areaShare,
          lat: pin.lat || parent.lat,
          lng: pin.lng || parent.lng,
          pincodes: [pin],
        });
      });
      continue;
    }

    // 2. Otherwise split the highest-population unit whose pincode has multiple villages into Village clusters
    let vilIdx = -1;
    let bestVilPop = -1;
    for (let i = 0; i < units.length; i++) {
      const vLen = units[i].pincodes[0]?.villages?.length || 0;
      if (vLen > 1 && units[i].population > bestVilPop) {
        bestVilPop = units[i].population;
        vilIdx = i;
      }
    }
    if (vilIdx >= 0) {
      const parent = units.splice(vilIdx, 1)[0];
      const pin = parent.pincodes[0];
      const vList = pin.villages;
      const chunksCount = Math.min(vList.length, needed + 1, 6);
      const chunkSize = Math.ceil(vList.length / chunksCount);
      let remPop = parent.population;
      let remArea = parent.areaKm2;
      const baseName = parent.name.split(' — ')[0];
      let created = 0;
      for (let c = 0; c < chunksCount; c++) {
        const subVillages = vList.slice(c * chunkSize, (c + 1) * chunkSize);
        if (subVillages.length === 0) continue;
        created++;
        const isLast = (c + 1) * chunkSize >= vList.length || c === chunksCount - 1;
        const popShare = isLast ? Math.max(1000, remPop) : Math.max(1000, Math.round((parent.population * subVillages.length) / vList.length));
        const areaShare = isLast ? Math.max(1, remArea) : Math.max(1, Math.round((parent.areaKm2 * subVillages.length) / vList.length));
        remPop -= popShare;
        remArea -= areaShare;
        const angle = (c * 2 * Math.PI) / chunksCount;
        const offsetLat = Number((parent.lat + Math.sin(angle) * 0.014).toFixed(4));
        const offsetLng = Number((parent.lng + Math.cos(angle) * 0.014).toFixed(4));
        units.push({
          id: `${parent.id}-V${created}`,
          name: `${baseName} — ${subVillages[0]} (${pin.code})`.replace(/\(([^)]+)\)/, '$1'),
          population: popShare,
          areaKm2: areaShare,
          lat: offsetLat,
          lng: offsetLng,
          pincodes: [
            {
              ...pin,
              lat: offsetLat,
              lng: offsetLng,
              villageCount: subVillages.length,
              villages: subVillages,
            },
          ],
        });
      }
      continue;
    }

    // 3. Final urban/micro-sector split (for dense 10k-50k target pops on high-density cities)
    let secIdx = 0;
    for (let i = 1; i < units.length; i++) {
      if (units[i].population > units[secIdx].population) secIdx = i;
    }
    const parent = units.splice(secIdx, 1)[0];
    if (parent.population < 4000) {
      units.push(parent);
      break;
    }
    const ways = Math.min(4, needed + 1);
    let remPop = parent.population;
    let remArea = parent.areaKm2;
    for (let w = 0; w < ways; w++) {
      const isLast = w === ways - 1;
      const popShare = isLast ? Math.max(1000, remPop) : Math.max(1000, Math.round(parent.population / ways));
      const areaShare = isLast ? Math.max(1, remArea) : Math.max(1, Math.round(parent.areaKm2 / ways));
      remPop -= popShare;
      remArea -= areaShare;
      const angle = (w * 2 * Math.PI) / ways + 0.4;
      const lat = Number((parent.lat + Math.sin(angle) * 0.009).toFixed(4));
      const lng = Number((parent.lng + Math.cos(angle) * 0.009).toFixed(4));
      units.push({
        id: `${parent.id}-S${w + 1}`,
        name: `${parent.name} — Sec ${w + 1}`,
        population: popShare,
        areaKm2: areaShare,
        lat,
        lng,
        pincodes: parent.pincodes.map((p) => ({ ...p, lat, lng })),
      });
    }
  }

  return units;
}

/** Keeps a zone outline small enough for one Sheet cell (50,000 characters); big district borders have thousands of points */
export function thinRing(ring: [number, number][], maxPoints = 600): [number, number][] {
  if (ring.length <= maxPoints) return ring;
  const step = Math.ceil(ring.length / maxPoints);
  return [...ring.slice(0, -1).filter((_, i) => i % step === 0), ring[ring.length - 1]];
}

export function autoSuggestZonesForDistrict(
  district: DistrictRecord,
  targetPopPerZone: number = DEFAULT_ZONE_TARGET_POP,
  managedByOverride?: string,
  districtRing?: [number, number][],
  overrideCount?: number
): ZoneRecord[] {
  const count = overrideCount
    ? Math.max(1, Math.min(MAX_ZONES_PER_DISTRICT, overrideCount))
    : getRecommendedZoneCount(district, targetPopPerZone);
  const ring = districtRing && districtRing.length >= 4 ? districtRing : buildDistrictFallbackRing(district);
  const baseCities = district.cities || [];
  const totalPop = baseCities.reduce((s, c) => s + c.population, 0);
  const average = totalPop / count;

  let groupedCities: CityGeo[][] = Array.from({ length: count }, () => []);
  if (count === 1) {
    groupedCities = [baseCities.map((c) => ({ ...c }))];
  } else if (totalPop > 0) {
    // 4-7 lakh whenever the zone count allows it, else close to the average the user asked for
    const inRange = average >= ZONE_MIN_POP && average <= ZONE_MAX_POP;
    // A 7-8 lakh district cannot have two zones of 4 lakh: keep its two halves nearly equal
    const tolerance = average > 350000 && average < ZONE_MIN_POP ? 0.08 : 0.25;
    // Small custom zones start from pincodes and villages instead of whole Talukas
    const pool = average < 300000 ? expandCityPoolForZoneCount(district, count) : baseCities;
    const divided = divideAreasEvenly(
      pool,
      count,
      inRange ? ZONE_MIN_POP : average * (1 - tolerance),
      inRange ? ZONE_MAX_POP : average * (1 + tolerance)
    );
    // Main town's zone first, then the others by distance from it
    const distKey = normalizeCityKey(district.name);
    const hq =
      pool.find((c) => normalizeCityKey(c.name) === distKey) ||
      [...pool].sort((a, b) => b.population - a.population)[0];
    const distance = (group: AreaPiece[]) =>
      Math.min(...group.map((p) => Math.hypot((p.x0 + p.x1) / 2 - hq.lng, (p.y0 + p.y1) / 2 - hq.lat)));
    divided.sort((a, b) => distance(a) - distance(b));
    groupedCities = piecesToCities(divided).map((group) =>
      group.sort((a, b) => Number(baseCityId(b.id) === hq.id) - Number(baseCityId(a.id) === hq.id) || b.population - a.population)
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

    const labelSuffix =
      i === 0 && zoneCities.length >= 2 && normalizeCityKey(zoneCities[0].name) === normalizeCityKey(district.name)
        ? `${zoneCities[0].name} & Around`
        : zoneCities.length > 3
          ? `${zoneCities.slice(0, 2).map((ct) => ct.name).join(' & ')} +${zoneCities.length - 2} more`
          : zoneCities.map((ct) => ct.name).join(' & ');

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

/**
 * Divides neighbouring districts together, so that a district with too few people shares a zone with the next one.
 * Each zone belongs to the district where most of its people live; the result can leave a small district without own zones.
 */
export function autoSuggestZonesForGroup(
  group: DistrictRecord[],
  ownerOf: (districtId: string) => string = () => 'Unassigned'
): ZoneRecord[] {
  const boxes = group.map((d) => d.bbox).filter((b): b is [number, number, number, number] => Boolean(b));
  const largest = [...group].sort((a, b) => b.population - a.population)[0];
  const together: DistrictRecord = {
    ...largest,
    population: group.reduce((s, d) => s + d.population, 0),
    areaKm2: group.reduce((s, d) => s + d.areaKm2, 0),
    cities: group.flatMap((d) => d.cities),
    bbox:
      boxes.length > 0
        ? [
            Math.min(...boxes.map((b) => b[0])),
            Math.min(...boxes.map((b) => b[1])),
            Math.max(...boxes.map((b) => b[2])),
            Math.max(...boxes.map((b) => b[3])),
          ]
        : undefined,
  };
  const used = new Map<string, number>();
  return autoSuggestZonesForDistrict(together).map((z) => {
    const people = new Map<string, number>();
    z.cities.forEach((c) => people.set(homeDistrictId(c.id), (people.get(homeDistrictId(c.id)) || 0) + c.population));
    const members = [...people.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => group.find((d) => d.id === id))
      .filter((d): d is DistrictRecord => Boolean(d));
    const host = members[0] || largest;
    const num = (used.get(host.id) || 0) + 1;
    used.set(host.id, num);
    const label = members.length > 1 ? members.map((d) => d.name).join(' + ') : z.name.replace(/^Zone \d+ · /, '');
    return {
      ...z,
      id: makeZoneId(host, num),
      name: `Zone ${num} · ${label}`,
      districtId: host.id,
      districtName: host.name,
      managedBy: ownerOf(host.id),
    };
  });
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
  districts.forEach((d) =>
    d.cities.forEach((c) => {
      byId.set(c.id, c);
      byName.set(`${d.id}|${plainName(c.name)}`, c);
    })
  );
  const recordOf = (c: CityGeo) => {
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
  const rootId = (id: string) => id.replace(/(-S\d+)+$/, '');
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
    let bestIdx = -1;
    let bestPop = -1;
    nextZones.forEach((nz, idx) => {
      if (matchByIndex.has(idx)) return;
      const shared = nz.cities.filter((c) => cityIds.has(baseCityId(c.id)) || cityNames.has(c.name.toLowerCase()));
      if (shared.length === 0) return;
      const pop = shared.reduce((s, c) => s + c.population, 0);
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
      const key = normalizeCityKey(c.name) || c.id.toLowerCase();
      if (!seenInZone.has(key)) {
        seenInZone.add(key);
        assignedCounts.set(key, (assignedCounts.get(key) || 0) + 1);
      }
    });
  });

  const duplicateCityNames: string[] = [];
  assignedCounts.forEach((count, name) => {
    if (count > 1) duplicateCityNames.push(name);
  });

  const uncoveredCities = district.cities.filter((c) => !isCityDuplicateOrCovered(c, zonedCities));
  const coveredCitiesCount = district.cities.length - uncoveredCities.length;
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
    `• Validity Remaining: *${daysLeft} days* (Expires: ${zone.activeOrder?.endDate})\n\n` +
    `Please place your repeat order of ${formatIN(zone.targetPackets)} packets before ${zone.activeOrder?.endDate} to keep your exclusive zone active.`;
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
  const { zone, daysLeft, populationSharePct } = computed;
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
      `• *Order & Validity:* ${formatIN(zone.activeOrder!.packets)} pkts | ${zone.activeOrder!.startDate} to ${zone.activeOrder!.endDate} (${daysLeft}d left)\n`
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
