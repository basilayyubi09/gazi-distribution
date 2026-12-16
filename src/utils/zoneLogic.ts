import type {
  CityGeo,
  DistrictRecord,
  ZoneComputed,
  ZoneRecord,
  ZoneStatus,
} from '../types';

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

export function computePolygonCentroid(ring: [number, number][]): [number, number] {
  if (!ring || ring.length === 0) return [78.96, 20.59];
  let sx = 0;
  let sy = 0;
  const n = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] ? ring.length - 1 : ring.length;
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  return [Number((sx / n).toFixed(4)), Number((sy / n).toFixed(4))];
}

/**
 * Generates clean polygon sectors fitted inside a district's real shape/bbox
 * divided according to the 5–7 Lakh population target rule.
 */
export function autoSuggestZonesForDistrict(
  district: DistrictRecord,
  targetPopPerZone: number = 600000,
  managedByOverride?: string,
  districtRing?: [number, number][],
  overrideCount?: number
): ZoneRecord[] {
  const count = overrideCount
    ? Math.max(1, Math.min(20, overrideCount))
    : Math.max(1, Math.min(20, Math.round(district.population / targetPopPerZone)));
  const bbox = district.bbox || [
    district.center[0] - 0.35,
    district.center[1] - 0.35,
    district.center[0] + 0.35,
    district.center[1] + 0.35,
  ];
  const [minX, minY, maxX, maxY] = bbox;
  const rows = Math.max(1, Math.round(Math.sqrt(count)));
  const basePerRow = Math.floor(count / rows);
  const extra = count % rows;
  const rowCounts: number[] = [];
  for (let r = 0; r < rows; r++) {
    rowCounts.push(basePerRow + (r < extra ? 1 : 0));
  }
  const cellH = (maxY - minY) / rows;

  const boxes: [number, number, number, number][] = [];
  for (let r = 0; r < rows; r++) {
    const cCount = rowCounts[r];
    const cellW = (maxX - minX) / cCount;
    const y1 = maxY - (r + 1) * cellH;
    const y2 = maxY - r * cellH;
    for (let c = 0; c < cCount; c++) {
      const x1 = minX + c * cellW;
      const x2 = minX + (c + 1) * cellW;
      boxes.push([x1, y1, x2, y2]);
    }
  }

  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const zones: ZoneRecord[] = [];
  const cityPool: CityGeo[] = district.cities || [];

  for (let i = 0; i < count; i++) {
    const [x1, y1, x2, y2] = boxes[i];

    let polygon: [number, number][] = [
      [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
      [Number(x2.toFixed(4)), Number(y1.toFixed(4))],
      [Number(x2.toFixed(4)), Number(y2.toFixed(4))],
      [Number(x1.toFixed(4)), Number(y2.toFixed(4))],
      [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
    ];
    let center: [number, number] = [
      Number(((x1 + x2) / 2).toFixed(4)),
      Number(((y1 + y2) / 2).toFixed(4)),
    ];

    if (districtRing && districtRing.length >= 4) {
      const clipped = clipPolygonToBox(districtRing, [x1, y1, x2, y2]);
      if (clipped.length >= 4) {
        polygon = clipped;
        center = computePolygonCentroid(clipped);
      }
    }

    const assignedCities = cityPool.filter((_, idx) => idx % count === i);
    const parentCity = cityPool.length > 0 ? cityPool[i % cityPool.length] : null;
    const fallbackCity: CityGeo = assignedCities[0] || (parentCity
      ? {
          ...parentCity,
          id: `${parentCity.id}-P${i + 1}`,
          name: `${parentCity.name} (Part ${Math.floor(i / cityPool.length) + 1})`,
          areaKm2: Math.max(8, Math.round(district.areaKm2 / count)),
          population: Math.round(district.population / count),
        }
      : {
          id: `${district.id}-ZC-${i + 1}`,
          name: `${district.name} Part ${i + 1}`,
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
        });

    const zoneCities = assignedCities.length > 0 ? assignedCities : [fallbackCity];
    const zPop = Math.round(district.population / count);
    const zArea = Math.max(10, Math.round(district.areaKm2 / count));

    zones.push({
      id: `${district.stateId}-${distCode}-Z${String(i + 1).padStart(2, '0')}`,
      stateId: district.stateId,
      stateName: district.stateName,
      districtId: district.id,
      districtName: district.name,
      name: `Zone ${i + 1} · ${zoneCities.map((ct) => ct.name).join(' & ')}`,
      areaKm2: zArea,
      population: zPop,
      targetPackets: Math.max(4000, Math.round(zPop / 100000) * 1000),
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
 * Merges 1 or more Cities tapped on the District map into a single Zone.
 */
export function buildZoneFromCities(
  district: DistrictRecord,
  selectedCities: CityGeo[],
  existingZones: ZoneRecord[],
  managedByOverride?: string,
  districtRing?: [number, number][]
): ZoneRecord {
  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const nextNum = existingZones.length + 1;
  const zId = `${district.stateId}-${distCode}-Z${String(nextNum).padStart(2, '0')}`;

  const lngs = selectedCities.map((c) => c.lng);
  const lats = selectedCities.map((c) => c.lat);
  const pad = 0.08;
  const minX = Math.min(...lngs) - pad;
  const maxX = Math.max(...lngs) + pad;
  const minY = Math.min(...lats) - pad;
  const maxY = Math.max(...lats) + pad;

  let polygon: [number, number][] = [
    [Number(minX.toFixed(4)), Number(minY.toFixed(4))],
    [Number(maxX.toFixed(4)), Number(minY.toFixed(4))],
    [Number(maxX.toFixed(4)), Number(maxY.toFixed(4))],
    [Number(minX.toFixed(4)), Number(maxY.toFixed(4))],
    [Number(minX.toFixed(4)), Number(minY.toFixed(4))],
  ];
  let center: [number, number] = [
    Number(((minX + maxX) / 2).toFixed(4)),
    Number(((minY + maxY) / 2).toFixed(4)),
  ];

  if (districtRing && districtRing.length >= 4) {
    const clipped = clipPolygonToBox(districtRing, [minX, minY, maxX, maxY]);
    if (clipped.length >= 4) {
      polygon = clipped;
      center = computePolygonCentroid(clipped);
    }
  }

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
 * Splits a single large City into N Zones (e.g., Pune City or Mysuru City into 3–6 zones).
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
  const span = 0.12;
  const minX = city.lng - span;
  const maxX = city.lng + span;
  const minY = city.lat - span;
  const maxY = city.lat + span;

  const rows = Math.max(1, Math.round(Math.sqrt(count)));
  const basePerRow = Math.floor(count / rows);
  const extra = count % rows;
  const cellH = (maxY - minY) / rows;
  const out: ZoneRecord[] = [];
  let seq = existingZones.filter((z) => !z.cityIds.includes(city.id)).length;

  for (let r = 0; r < rows; r++) {
    const cCount = basePerRow + (r < extra ? 1 : 0);
    const cellW = (maxX - minX) / cCount;
    const y1 = maxY - (r + 1) * cellH;
    const y2 = maxY - r * cellH;
    for (let c = 0; c < cCount; c++) {
      seq++;
      const x1 = minX + c * cellW;
      const x2 = minX + (c + 1) * cellW;
      let polygon: [number, number][] = [
        [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
        [Number(x2.toFixed(4)), Number(y1.toFixed(4))],
        [Number(x2.toFixed(4)), Number(y2.toFixed(4))],
        [Number(x1.toFixed(4)), Number(y2.toFixed(4))],
        [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
      ];
      let center: [number, number] = [
        Number(((x1 + x2) / 2).toFixed(4)),
        Number(((y1 + y2) / 2).toFixed(4)),
      ];
      if (districtRing && districtRing.length >= 4) {
        const clipped = clipPolygonToBox(districtRing, [x1, y1, x2, y2]);
        if (clipped.length >= 4) {
          polygon = clipped;
          center = computePolygonCentroid(clipped);
        }
      }
      const partPop = Math.round(city.population / count);
      const partArea = Math.max(5, Math.round(city.areaKm2 / count));
      const zNum = out.length + 1;
      const subCity: CityGeo = {
        ...city,
        id: `${city.id}-S${zNum}`,
        name: `${city.name} (Zone ${zNum})`,
        population: partPop,
        areaKm2: partArea,
        lat: center[1],
        lng: center[0],
        pincodes: city.pincodes.filter((_, pIdx) => pIdx % count === out.length),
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
    `This is a reminder from *Gazi Talbina Private Limited* regarding your distributorship for *${zone.id} (${zone.name}, ${zone.districtName})*.\n` +
    `• Current Order: ${formatIN(zone.activeOrder?.packets || 0)} packets\n` +
    `• Validity Remaining: *${daysLeft} days* (Expires: ${zone.activeOrder?.endDate})\n\n` +
    `Please place your repeat order of ${formatIN(zone.targetPackets)} packets before ${zone.activeOrder?.endDate} to keep your exclusive zone active.`;
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;
}

export function buildWhatsAppPitchUrl(zone: ZoneRecord): string {
  const msg =
    `*Gazi Talbina Private Limited — Exclusive Distributorship Opportunity*\n\n` +
    `• Zone ID: *${zone.id}*\n` +
    `• Territory: ${zone.name} (${zone.districtName}, ${zone.stateName})\n` +
    `• Population Covered: ${formatIN(zone.population)} (${formatLakhs(zone.population)})\n` +
    `• Area Covered: ${formatIN(zone.areaKm2)} km²\n` +
    `• Cities/Talukas: ${zone.cities.map((c) => c.name).join(', ')}\n` +
    `• Target MOQ: ${formatIN(zone.targetPackets)} packets / ${zone.defaultValidityDays} days\n\n` +
    `Reply to book this exclusive zone before it is allotted!`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function exportZonesToCSV(computedZones: ZoneComputed[], filename = 'gazi-zones-report.csv'): void {
  const headers = [
    'Zone ID',
    'State',
    'District',
    'Zone Name',
    'Status',
    'Distributor Firm',
    'Owner Name',
    'Phone',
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
    c.zone.distributor?.phone || '',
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

  const csv = [headers, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
