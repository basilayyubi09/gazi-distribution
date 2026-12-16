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
 * Generates clean 3D-ready polygon sectors inside a district's bounding box
 * divided according to the 5–7 Lakh population target rule.
 */
export function autoSuggestZonesForDistrict(
  district: DistrictRecord,
  targetPopPerZone: number = 600000,
  managedByOverride?: string
): ZoneRecord[] {
  const count = Math.max(1, Math.min(16, Math.round(district.population / targetPopPerZone)));
  const bbox = district.bbox || [
    district.center[0] - 0.35,
    district.center[1] - 0.35,
    district.center[0] + 0.35,
    district.center[1] + 0.35,
  ];
  const [minX, minY, maxX, maxY] = bbox;
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const cellW = (maxX - minX) / cols;
  const cellH = (maxY - minY) / rows;

  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';
  const zones: ZoneRecord[] = [];
  const cityPool: CityGeo[] = district.cities || [];

  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const padX = cellW * 0.06;
    const padY = cellH * 0.06;
    const x1 = minX + c * cellW + padX;
    const x2 = minX + (c + 1) * cellW - padX;
    const y1 = maxY - (r + 1) * cellH + padY;
    const y2 = maxY - r * cellH - padY;

    const polygon: [number, number][] = [
      [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
      [Number(x2.toFixed(4)), Number(y1.toFixed(4))],
      [Number(x2.toFixed(4)), Number(y2.toFixed(4))],
      [Number(x1.toFixed(4)), Number(y2.toFixed(4))],
      [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
    ];
    const center: [number, number] = [
      Number(((x1 + x2) / 2).toFixed(4)),
      Number(((y1 + y2) / 2).toFixed(4)),
    ];

    const assignedCities = cityPool.filter((_, idx) => idx % count === i);
    const fallbackCity: CityGeo = assignedCities[0] || {
      id: `${district.id}-ZC-${i + 1}`,
      name: `${district.name} Sector ${i + 1}`,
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
          villages: [`Sector ${i + 1} Main`, `Market Yard ${i + 1}`, `Gram Cluster ${i + 1}`],
        },
      ],
    };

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
