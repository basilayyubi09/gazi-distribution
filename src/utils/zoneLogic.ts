import type {
  CityGeo,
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
    hex: '#10b981',
    label: 'Active (>50% Left)',
    short: 'Green',
    pillClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    badgeClass: 'bg-emerald-500 text-slate-950',
    textClass: 'text-emerald-400',
  },
  orange: {
    hex: '#f59e0b',
    label: 'Midway (≥50% Used)',
    short: 'Orange',
    pillClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    badgeClass: 'bg-amber-500 text-slate-950',
    textClass: 'text-amber-400',
  },
  red: {
    hex: '#ef4444',
    label: 'Critical (≤15d Left)',
    short: 'Red',
    pillClass: 'bg-red-500/20 text-red-300 border-red-500/40',
    badgeClass: 'bg-red-500 text-white',
    textClass: 'text-red-400',
  },
  available: {
    hex: '#0ea5e9',
    label: 'Available (Vacant)',
    short: 'Available',
    pillClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    badgeClass: 'bg-sky-500 text-slate-950',
    textClass: 'text-sky-400',
  },
  plain: {
    hex: '#64748b',
    label: 'Plain (Not Zoned)',
    short: 'Plain',
    pillClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    badgeClass: 'bg-slate-600 text-white',
    textClass: 'text-slate-400',
  },
};

export function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + 'T00:00:00').getTime();
  const b = new Date(toISO + 'T00:00:00').getTime();
  return Math.ceil((b - a) / (1000 * 60 * 60 * 24));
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
  '#7c3aed',
  '#16a34a',
  '#ea580c',
  '#0284c7',
  '#eab308',
  '#db2777',
  '#0d9488',
  '#4f46e5',
  '#dc2626',
  '#65a30d',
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
  const safeTarget = Math.max(5000, targetPopPerZone);
  return Math.max(1, Math.min(MAX_ZONES_PER_DISTRICT, Math.round(district.population / safeTarget)));
}

export function getRecommendedZoneCount(district: DistrictRecord, targetPopPerZone = 600000): number {
  const cityCount = district.cities?.length || 0;
  const popGuess = Math.max(1, Math.round(district.population / Math.max(5000, targetPopPerZone)));
  if (cityCount === 0) return Math.min(MAX_ZONES_PER_DISTRICT, popGuess);
  if (targetPopPerZone < 500000) {
    return Math.min(MAX_ZONES_PER_DISTRICT, popGuess);
  }
  // Default whole-Taluka starter count (can always be increased to 300 via target pop or custom count)
  return Math.max(1, Math.min(cityCount, Math.min(popGuess, Math.ceil(cityCount / 2) + (cityCount >= 4 ? 1 : 0))));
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

export function autoSuggestZonesForDistrict(
  district: DistrictRecord,
  targetPopPerZone: number = 600000,
  managedByOverride?: string,
  districtRing?: [number, number][],
  overrideCount?: number
): ZoneRecord[] {
  const rawBaseCount = district.cities?.length || 0;
  const computedFromPop = getZoneCountForTargetPop(district, targetPopPerZone);
  const requestedCount = overrideCount
    ? Math.max(1, Math.min(MAX_ZONES_PER_DISTRICT, overrideCount))
    : targetPopPerZone < 500000
      ? computedFromPop
      : getRecommendedZoneCount(district, targetPopPerZone);

  const rawPool: CityGeo[] = expandCityPoolForZoneCount(district, requestedCount);
  const count = rawPool.length > 0 ? Math.min(rawPool.length, requestedCount) : requestedCount;
  const isMicroSplit = rawBaseCount > 0 && count > rawBaseCount;
  const ring = districtRing && districtRing.length >= 4 ? districtRing : buildDistrictFallbackRing(district);
  const cityPool: CityGeo[] = rawPool.map((c) => ({ ...c }));

  // Hub-Around-City Clustering: keep the District's Main HQ/City + surrounding suburbs together unless micro-splitting!
  const groupedCities: CityGeo[][] = Array.from({ length: count }, () => []);
  const remaining = [...cityPool];

  if (remaining.length > 0 && count >= 1) {
    const distKey = normalizeCityKey(district.name);
    const hqIdx = remaining.findIndex((c) => normalizeCityKey(c.name) === distKey);
    const primaryHub =
      hqIdx >= 0
        ? remaining.splice(hqIdx, 1)[0]
        : remaining.sort((a, b) => b.population - a.population).shift()!;
    groupedCities[0].push(primaryHub);

    // Pull immediate surrounding feeder towns (~20 km around HQ) only in Taluka-level mode
    if (count === 1) {
      groupedCities[0].push(...remaining.splice(0, remaining.length));
    } else if (!isMicroSplit) {
      const keepForOuter = count - 1;
      for (let i = remaining.length - 1; i >= 0; i--) {
        if (remaining.length <= keepForOuter) break;
        const ct = remaining[i];
        const dHub = Math.hypot(ct.lng - primaryHub.lng, ct.lat - primaryHub.lat);
        if (dHub <= 0.21) {
          groupedCities[0].push(ct);
          remaining.splice(i, 1);
        }
      }
    }

    // Pick spread-out anchor Cities/Sub-areas for the remaining Zones
    for (let z = 1; z < count && remaining.length > 0; z++) {
      let bestIdx = 0;
      let bestScore = -1;
      remaining.forEach((ct, rIdx) => {
        const minDistToAssigned = groupedCities
          .slice(0, z)
          .filter((g) => g.length > 0)
          .reduce((minD, grp) => {
            const d = Math.hypot(ct.lng - grp[0].lng, ct.lat - grp[0].lat);
            return Math.min(minD, d);
          }, Infinity);
        if (minDistToAssigned > bestScore) {
          bestScore = minDistToAssigned;
          bestIdx = rIdx;
        }
      });
      groupedCities[z].push(remaining.splice(bestIdx, 1)[0]);
    }

    // Assign remaining areas to nearest + balanced zone
    const avgZonePop = Math.max(1000, district.population / count);
    remaining.forEach((ct) => {
      let bestIdx = 0;
      let bestScore = Infinity;
      groupedCities.forEach((grp, idx) => {
        if (grp.length === 0) return;
        const minD = Math.min(...grp.map((g) => Math.hypot(ct.lng - g.lng, ct.lat - g.lat)));
        const grpPop = grp.reduce((s, g) => s + g.population, 0);
        const popPenalty = isMicroSplit ? 1 + (grpPop / avgZonePop) * 0.45 : 1;
        const score = minD * popPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });
      groupedCities[bestIdx].push(ct);
    });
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
  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const zones: ZoneRecord[] = [];

  for (let i = 0; i < count; i++) {
    const polygon = voronoiPolys[i] && voronoiPolys[i].length >= 4 ? voronoiPolys[i] : ring;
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
      id: `${district.stateId}-${distCode}-Z${String(i + 1).padStart(2, '0')}`,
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
 * Preserves active Distributors, Orders, and History when regrouping District zones
 * by matching overlapping City IDs or Names.
 */
export function preserveDistributorsOnRegroup(
  oldZones: ZoneRecord[],
  nextZones: ZoneRecord[]
): ZoneRecord[] {
  const withDist = oldZones.filter((z) => Boolean(z.distributor));
  if (withDist.length === 0) return nextZones;

  const usedOldIds = new Set<string>();
  return nextZones.map((nz) => {
    const nCityIds = new Set(nz.cities.map((c) => c.id));
    const nCityNames = new Set(nz.cities.map((c) => c.name.toLowerCase()));
    const match = withDist.find(
      (oz) =>
        !usedOldIds.has(oz.id) &&
        oz.cities.some((c) => nCityIds.has(c.id) || nCityNames.has(c.name.toLowerCase()))
    );
    if (!match) return nz;
    usedOldIds.add(match.id);
    return {
      ...nz,
      distributor: match.distributor,
      activeOrder: match.activeOrder,
      history: match.history,
      managedBy: match.managedBy || nz.managedBy,
      defaultValidityDays: match.defaultValidityDays || nz.defaultValidityDays,
      alertDaysThreshold: match.alertDaysThreshold || nz.alertDaysThreshold,
    };
  });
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
  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const nextNum = getNextZoneNumber(existingZones);
  const zId = `${district.stateId}-${distCode}-Z${String(nextNum).padStart(2, '0')}`;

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
  const count = Math.max(2, Math.min(12, parts));
  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const span = 0.14;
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

  const out: ZoneRecord[] = [];
  let seq = getNextZoneNumber(existingZones.filter((z) => !z.cityIds.includes(city.id))) - 1;

  for (let idx = 0; idx < count; idx++) {
    seq++;
    const polygon = cells[idx] && cells[idx].length >= 4 ? cells[idx] : parentRing;
    const center = computePolygonCentroid(polygon);
    const partPop = Math.round(city.population / count);
    const partArea = Math.max(5, Math.round(city.areaKm2 / count));
    const zNum = idx + 1;
    const subCity: CityGeo = {
      ...city,
      id: `${city.id}-S${zNum}`,
      name: `${city.name} (Zone ${zNum})`,
      population: partPop,
      areaKm2: partArea,
      lat: center[1],
      lng: center[0],
      pincodes: city.pincodes.filter((_, pIdx) => pIdx % count === idx),
    };

    out.push({
      id: `${district.stateId}-${distCode}-Z${String(seq).padStart(2, '0')}`,
      stateId: district.stateId,
      stateName: district.stateName,
      districtId: district.id,
      districtName: district.name,
      name: `${city.name} · Part ${zNum}`,
      areaKm2: partArea,
      population: partPop,
      targetPackets: Math.max(4000, Math.round(partPop / 100000) * 1000),
      defaultValidityDays: 90,
      alertDaysThreshold: 15,
      managedBy: managedByOverride || district.managedBy || 'Unassigned',
      cityIds: [city.id],
      cities: [subCity.pincodes.length > 0 ? subCity : { ...subCity, pincodes: city.pincodes }],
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
  const phone = (zone.distributor?.phone || '').replace(/\D/g, '');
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
  const phone = (computed.zone.distributor?.phone || '').replace(/\D/g, '');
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
