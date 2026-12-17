import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Lock,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CityGeo, DistrictRecord, UserAccount, ZoneRecord } from '../types';
import {
  auditDistrictZones,
  autoSuggestZonesForDistrict,
  buildCityGroupedZoneEdges,
  computePolygonCentroid,
  formatIN,
  formatLakhs,
  getNextZoneNumber,
  getRecommendedZoneCount,
  isCityDuplicateOrCovered,
  partitionPolygonVoronoi,
  preserveDistributorsOnRegroup,
  rebalanceDistrictZonePolygons,
  recalcZoneTotals,
  ZONE_VISUAL_PALETTE,
} from '../utils/zoneLogic';

interface ZoneStudioModalProps {
  district: DistrictRecord | null;
  stateSlug?: string;
  initialZones: ZoneRecord[];
  telecallers: UserAccount[];
  defaultTelecaller: string;
  onClose: () => void;
  onSaveDistrictZones: (district: DistrictRecord, nextZones: ZoneRecord[]) => Promise<void>;
}

export const ZoneStudioModal: React.FC<ZoneStudioModalProps> = ({
  district,
  stateSlug,
  initialZones,
  telecallers,
  defaultTelecaller,
  onClose,
  onSaveDistrictZones,
}) => {
  const [draftZones, setDraftZones] = useState<ZoneRecord[]>(() =>
    initialZones.map((z) => ({ ...z, cities: z.cities.map((c) => ({ ...c })), cityIds: [...z.cityIds] }))
  );
  const [customCities, setCustomCities] = useState<CityGeo[]>([]);
  const [districtRing, setDistrictRing] = useState<[number, number][] | undefined>(undefined);
  const [autoCount, setAutoCount] = useState<number>(
    district ? getRecommendedZoneCount(district) : 5
  );
  const [pickedUnassigned, setPickedUnassigned] = useState<string[]>([]);
  const [areaFilter, setAreaFilter] = useState('');
  const [expandedCityIds, setExpandedCityIds] = useState<string[]>([]);
  const [inlineAreaTargetZoneId, setInlineAreaTargetZoneId] = useState<string | null>(null);
  const [inlineAreaForm, setInlineAreaForm] = useState({ name: '', pincode: '', population: '25000' });
  const [showAddCity, setShowAddCity] = useState(false);
  const [newCity, setNewCity] = useState({
    name: '',
    population: '250000',
    areaKm2: '450',
    pincodes: '',
    villages: '',
    targetZoneId: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftZones(
      initialZones.map((z) => ({ ...z, cities: z.cities.map((c) => ({ ...c })), cityIds: [...z.cityIds] }))
    );
    if (district) setAutoCount(getRecommendedZoneCount(district));
    setPickedUnassigned([]);
  }, [district?.id, initialZones]);

  useEffect(() => {
    let cancelled = false;
    if (!district || !stateSlug) return;
    fetch(`./data/geo/states/${stateSlug}.geojson`)
      .then((r) => r.json())
      .then((geo) => {
        if (cancelled) return;
        const feat = geo.features?.find(
          (f: any) =>
            String(f.properties?.district || f.properties?.dt_nm || '').toLowerCase() ===
            district.name.toLowerCase()
        );
        if (feat?.geometry?.type === 'Polygon') {
          setDistrictRing(feat.geometry.coordinates[0]);
        } else if (feat?.geometry?.type === 'MultiPolygon') {
          setDistrictRing(
            feat.geometry.coordinates.reduce(
              (best: any[], poly: any[]) => (poly[0].length > best.length ? poly[0] : best),
              feat.geometry.coordinates[0][0]
            )
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [district?.id, stateSlug]);

  const effectiveDistrict: DistrictRecord | null = useMemo(() => {
    if (!district) return null;
    const mergedMap = new Map<string, CityGeo>();
    district.cities.forEach((c) => mergedMap.set(c.id, c));
    customCities.forEach((c) => mergedMap.set(c.id, c));
    draftZones.forEach((z) =>
      z.cities.forEach((c) => {
        if (!c.id.includes('-S') && !mergedMap.has(c.id)) mergedMap.set(c.id, c);
      })
    );
    return { ...district, cities: Array.from(mergedMap.values()) };
  }, [district, customCities, draftZones]);

  const audit = useMemo(() => {
    if (!effectiveDistrict) return null;
    return auditDistrictZones(effectiveDistrict, draftZones);
  }, [effectiveDistrict, draftZones]);

  // All cities shown in the live SVG Mini-Map (includes split sub-cities)
  const mapPreviewData = useMemo(() => {
    if (!effectiveDistrict) return null;
    const fallbackBox = effectiveDistrict.bbox || [
      effectiveDistrict.center[0] - 0.35,
      effectiveDistrict.center[1] - 0.35,
      effectiveDistrict.center[0] + 0.35,
      effectiveDistrict.center[1] + 0.35,
    ];
    const parentRing: [number, number][] =
      districtRing && districtRing.length >= 4
        ? districtRing
        : [
            [fallbackBox[0], fallbackBox[1]],
            [fallbackBox[2], fallbackBox[1]],
            [fallbackBox[2], fallbackBox[3]],
            [fallbackBox[0], fallbackBox[3]],
            [fallbackBox[0], fallbackBox[1]],
          ];

    const allCitiesMap = new Map<string, CityGeo>();
    const cityToZoneIdx = new Map<string, number>();
    const cityToZoneId = new Map<string, string>();

    draftZones.forEach((z, zIdx) => {
      z.cities.forEach((c) => {
        allCitiesMap.set(c.id, c);
        cityToZoneIdx.set(c.id, zIdx);
        cityToZoneId.set(c.id, z.id);
      });
    });
    const zonedList = draftZones.flatMap((z) => z.cities);
    effectiveDistrict.cities.forEach((c) => {
      if (!isCityDuplicateOrCovered(c, zonedList)) {
        allCitiesMap.set(c.id, c);
      }
    });

    const citiesList = Array.from(allCitiesMap.values());
    const cityPolys = partitionPolygonVoronoi(
      parentRing,
      citiesList.map((c) => [c.lng, c.lat])
    );
    const cityPolyById = new Map<string, [number, number][]>();
    citiesList.forEach((c, idx) => {
      if (cityPolys[idx]) cityPolyById.set(c.id, cityPolys[idx]);
    });

    const { zoneOuterEdges, internalCityEdges } = buildCityGroupedZoneEdges(
      citiesList,
      cityPolyById,
      cityToZoneId
    );

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    parentRing.forEach(([x, y]) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    });
    const w = 360;
    const h = 250;
    const pad = 16;
    const cosLat = Math.cos((((minY + maxY) * 0.5) * Math.PI) / 180);
    const spanX = Math.max(0.05, (maxX - minX) * cosLat);
    const spanY = Math.max(0.05, maxY - minY);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    const ox = pad + (w - pad * 2 - spanX * scale) / 2;
    const oy = pad + (h - pad * 2 - spanY * scale) / 2;
    const proj = ([lng, lat]: [number, number]): [number, number] => [
      ox + (lng - minX) * cosLat * scale,
      oy + (maxY - lat) * scale,
    ];

    return { w, h, citiesList, cityPolyById, cityToZoneIdx, zoneOuterEdges, internalCityEdges, proj };
  }, [effectiveDistrict, districtRing, draftZones]);

  if (!district || !effectiveDistrict || !audit) return null;

  const distCode = district.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DST';

  const handleAutoRegroup = () => {
    const generated = autoSuggestZonesForDistrict(
      effectiveDistrict,
      600000,
      defaultTelecaller,
      districtRing,
      autoCount
    );
    const preserved = preserveDistributorsOnRegroup(draftZones, generated);
    setDraftZones(preserved);
    setPickedUnassigned([]);
  };

  const handleAddEmptyZone = () => {
    const nextNum = getNextZoneNumber(draftZones);
    const newZ: ZoneRecord = {
      id: `${district.stateId}-${distCode}-Z${String(nextNum).padStart(2, '0')}`,
      stateId: district.stateId,
      stateName: district.stateName,
      districtId: district.id,
      districtName: district.name,
      name: `Zone ${nextNum} · Custom Territory`,
      areaKm2: 0,
      population: 0,
      targetPackets: 5000,
      defaultValidityDays: 90,
      alertDaysThreshold: 15,
      managedBy: defaultTelecaller || 'Unassigned',
      cityIds: [],
      cities: [],
      center: district.center,
      distributor: null,
      activeOrder: null,
      history: [],
    };
    setDraftZones((prev) => [...prev, newZ]);
  };

  const handleGroupPickedCities = () => {
    if (pickedUnassigned.length === 0) return;
    const cities = audit.uncoveredCities.filter((c) => pickedUnassigned.includes(c.id));
    if (cities.length === 0) return;
    const nextNum = getNextZoneNumber(draftZones);
    const pop = cities.reduce((s, c) => s + c.population, 0);
    const area = Math.max(10, cities.reduce((s, c) => s + c.areaKm2, 0));
    const newZ: ZoneRecord = {
      id: `${district.stateId}-${distCode}-Z${String(nextNum).padStart(2, '0')}`,
      stateId: district.stateId,
      stateName: district.stateName,
      districtId: district.id,
      districtName: district.name,
      name: `Zone ${nextNum} · ${cities.map((c) => c.name).join(' & ')}`,
      areaKm2: area,
      population: pop,
      targetPackets: Math.max(4000, Math.round(pop / 100000) * 1000),
      defaultValidityDays: 90,
      alertDaysThreshold: 15,
      managedBy: defaultTelecaller || 'Unassigned',
      cityIds: cities.map((c) => c.id),
      cities,
      center: [
        cities.reduce((s, c) => s + c.lng, 0) / cities.length,
        cities.reduce((s, c) => s + c.lat, 0) / cities.length,
      ],
      distributor: null,
      activeOrder: null,
      history: [],
    };
    setDraftZones((prev) => [...prev, newZ]);
    setPickedUnassigned([]);
  };

  const handleMoveCity = (city: CityGeo, fromZoneId: string | null, toTarget: string) => {
    setDraftZones((prev) => {
      const next = prev.map((z, idx) => {
        if (fromZoneId && z.id === fromZoneId) {
          const filtered = z.cities.filter((c) => c.id !== city.id);
          return filtered.length === 0
            ? { ...z, cities: [], cityIds: [], areaKm2: 0, population: 0 }
            : recalcZoneTotals({ ...z, cities: filtered }, idx);
        }
        if (toTarget !== 'unassigned' && z.id === toTarget) {
          if (z.cities.some((c) => c.id === city.id)) return z;
          return recalcZoneTotals({ ...z, cities: [...z.cities, city] }, idx);
        }
        return z;
      });
      return next;
    });
  };

  const handleMergeZones = (sourceZoneId: string, targetZoneId: string) => {
    if (!targetZoneId || sourceZoneId === targetZoneId) return;
    setDraftZones((prev) => {
      const src = prev.find((z) => z.id === sourceZoneId);
      if (!src || src.distributor) return prev;
      return prev
        .filter((z) => z.id !== sourceZoneId)
        .map((z, idx) => {
          if (z.id !== targetZoneId) return z;
          const combined = [...z.cities];
          src.cities.forEach((c) => {
            if (!combined.some((x) => x.id === c.id)) combined.push(c);
          });
          return recalcZoneTotals({ ...z, cities: combined }, idx);
        });
    });
  };

  const handleDeleteZoneDraft = (zId: string) => {
    setDraftZones((prev) => prev.filter((z) => z.id !== zId));
  };

  const handleAddInlineAreaToZone = (targetZoneId: string, name: string, pinCode: string, popNum: number) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const cleanPin = pinCode.trim() || '000000';
    setDraftZones((prev) =>
      prev.map((z, idx) => {
        if (z.id !== targetZoneId) return z;
        // If this zone already has a primary city, append village + pincode onto the matching city OR add as an explicit area entry
        const existingCities = [...z.cities];
        const hostCityIdx = existingCities.findIndex((c) => c.pincodes.some((p) => p.code === cleanPin));
        if (hostCityIdx >= 0) {
          const host = existingCities[hostCityIdx];
          const updatedHost: CityGeo = {
            ...host,
            pincodes: host.pincodes.map((p) =>
              p.code === cleanPin && !p.villages.some((v) => v.toLowerCase() === cleanName.toLowerCase())
                ? { ...p, villageCount: (p.villageCount || p.villages.length) + 1, villages: [...p.villages, cleanName] }
                : p
            ),
          };
          existingCities[hostCityIdx] = updatedHost;
          return recalcZoneTotals({ ...z, cities: existingCities }, idx);
        }

        const areaCity: CityGeo = {
          id: `${district.id}-AREA-${Date.now().toString(36).toUpperCase()}`,
          name: cleanName,
          population: Math.max(2000, popNum || 25000),
          areaKm2: 35,
          lat: z.center[1] || district.center[1],
          lng: z.center[0] || district.center[0],
          pincodes: [
            {
              code: cleanPin,
              lat: z.center[1] || district.center[1],
              lng: z.center[0] || district.center[0],
              villageCount: 1,
              villages: [cleanName],
            },
          ],
        };
        setCustomCities((prevC) => [...prevC, areaCity]);
        return recalcZoneTotals({ ...z, cities: [...existingCities, areaCity] }, idx);
      })
    );
  };

  const handleAddCustomCity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCity.name.trim()) return;
    const pins = newCity.pincodes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const villages = newCity.villages
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const offsetAngle = (customCities.length + 1) * 1.7;
    const lat = Number((district.center[1] + Math.sin(offsetAngle) * 0.08).toFixed(4));
    const lng = Number((district.center[0] + Math.cos(offsetAngle) * 0.08).toFixed(4));

    const createdCity: CityGeo = {
      id: `${district.id}-CUST-${Date.now().toString(36).toUpperCase()}`,
      name: newCity.name.trim(),
      population: Math.max(5000, Number(newCity.population) || 100000),
      areaKm2: Math.max(5, Number(newCity.areaKm2) || 150),
      lat,
      lng,
      pincodes: (pins.length > 0 ? pins : ['000000']).map((code, idx) => ({
        code,
        lat: Number((lat + idx * 0.01).toFixed(4)),
        lng: Number((lng + idx * 0.01).toFixed(4)),
        villageCount: Math.max(villages.length, 12),
        villages: villages.length > 0 ? villages : [`${newCity.name.trim()} Main`, `${newCity.name.trim()} Bazaar`],
      })),
    };
    setCustomCities((prev) => [...prev, createdCity]);
    if (newCity.targetZoneId) {
      handleMoveCity(createdCity, null, newCity.targetZoneId);
    }
    setNewCity({ name: '', population: '250000', areaKm2: '450', pincodes: '', villages: '', targetZoneId: '' });
    setShowAddCity(false);
  };

  const canSave = draftZones.every((z) => z.cities.length > 0) && audit.duplicateCityNames.length === 0;

  const handlePublish = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const finalized = rebalanceDistrictZonePolygons(
        draftZones.map((z, idx) => recalcZoneTotals(z, idx)),
        effectiveDistrict,
        districtRing
      );
      await onSaveDistrictZones(effectiveDistrict, finalized);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl bg-slate-900 border border-white/15 rounded-3xl flex flex-col max-h-[94vh] overflow-hidden text-xs shadow-2xl">
        {/* Top Studio Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 bg-slate-950/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold text-[10px] uppercase tracking-wider">
                Zone Creation Studio
              </span>
              <span className="text-slate-400 font-semibold">{district.stateName}</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
              {district.name} District — Territory & City Grouping Workbench
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Audit Pills */}
            <div className={`px-3 py-1.5 rounded-xl border font-bold flex items-center gap-1.5 ${
              audit.coveragePct === 100
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
            }`}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Coverage: {audit.coveredCitiesCount}/{audit.totalCatalogCities} Cities ({audit.coveragePct}%)</span>
            </div>
            {audit.duplicateCityNames.length > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Duplicate: {audit.duplicateCityNames.join(', ')}
              </div>
            )}
            {audit.activeDistributorCount > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-200 font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                {audit.activeDistributorCount} Active Protected
              </div>
            )}
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left (Live Map + Unassigned Cities + Auto-Cluster) | Right (Editable Zone Cards) */}
        <div className="flex-1 overflow-y-auto thin-scroll p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Live District Mini-Map Preview */}
            {mapPreviewData && (
              <div className="p-3 rounded-2xl bg-slate-950/90 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                    Live Territory Preview (City-Aligned Borders)
                  </span>
                  <span className="text-slate-400">{draftZones.length} Zones</span>
                </div>
                <svg
                  viewBox={`0 0 ${mapPreviewData.w} ${mapPreviewData.h}`}
                  className="w-full h-auto rounded-xl bg-slate-900 border border-white/10"
                >
                  {mapPreviewData.citiesList.map((city) => {
                    const poly = mapPreviewData.cityPolyById.get(city.id);
                    if (!poly || poly.length < 3) return null;
                    const zIdx = mapPreviewData.cityToZoneIdx.get(city.id);
                    const fill =
                      zIdx !== undefined
                        ? ZONE_VISUAL_PALETTE[zIdx % ZONE_VISUAL_PALETTE.length]
                        : '#334155';
                    const pts = poly.map((p) => mapPreviewData.proj(p).join(',')).join(' ');
                    return (
                      <polygon
                        key={city.id}
                        points={pts}
                        fill={fill}
                        fillOpacity={zIdx !== undefined ? 0.72 : 0.45}
                      />
                    );
                  })}
                  {mapPreviewData.internalCityEdges.map((seg, i) => {
                    const [x1, y1] = mapPreviewData.proj(seg[0]);
                    const [x2, y2] = mapPreviewData.proj(seg[1]);
                    return (
                      <line
                        key={`in-${i}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="rgba(255,255,255,0.6)"
                        strokeWidth={1}
                        strokeDasharray="3 2"
                      />
                    );
                  })}
                  {mapPreviewData.zoneOuterEdges.map((seg, i) => {
                    const [x1, y1] = mapPreviewData.proj(seg[0]);
                    const [x2, y2] = mapPreviewData.proj(seg[1]);
                    return (
                      <line
                        key={`out-${i}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#ffffff"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                      />
                    );
                  })}
                  {mapPreviewData.citiesList.map((city) => {
                    const poly = mapPreviewData.cityPolyById.get(city.id);
                    if (!poly) return null;
                    const [cx, cy] = mapPreviewData.proj(computePolygonCentroid(poly));
                    return (
                      <text
                        key={`lbl-${city.id}`}
                        x={cx}
                        y={cy}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="8.5"
                        fontWeight="bold"
                        stroke="#020617"
                        strokeWidth="2.2"
                        paintOrder="stroke"
                      >
                        {city.name.slice(0, 14)}
                      </text>
                    );
                  })}
                </svg>
              </div>
            )}

            {/* Quick Whole-City Auto-Cluster & Add Custom City */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Auto-Group Whole Cities
                </span>
                <span className="text-[11px] text-slate-400">Preserves active distributors</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-950 rounded-xl p-1 border border-white/15">
                  <button
                    type="button"
                    onClick={() => setAutoCount((c) => Math.max(1, c - 1))}
                    className="w-7 h-7 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <span className="px-2.5 font-bold text-white">{autoCount}Z</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAutoCount((c) =>
                        Math.min(Math.max(1, effectiveDistrict.cities.length || 20), c + 1)
                      )
                    }
                    className="w-7 h-7 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAutoRegroup}
                  className="flex-1 py-2 px-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold cursor-pointer"
                >
                  Auto-Cluster Cities
                </button>
              </div>

              <div className="flex gap-2 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleAddEmptyZone}
                  className="flex-1 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> + New Empty Zone
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddCity((v) => !v)}
                  className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> + Missing City / Pin
                </button>
              </div>

              {showAddCity && (
                <form onSubmit={handleAddCustomCity} className="p-3 rounded-xl bg-slate-950 border border-white/15 space-y-2">
                  <div className="font-bold text-white">Add Custom Town / Taluka to {district.name}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="City / Taluka (e.g. Deola)"
                      value={newCity.name}
                      onChange={(e) => setNewCity((p) => ({ ...p, name: e.target.value }))}
                      className="col-span-2 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="number"
                      placeholder="Population"
                      value={newCity.population}
                      onChange={(e) => setNewCity((p) => ({ ...p, population: e.target.value }))}
                      className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="number"
                      placeholder="Area km²"
                      value={newCity.areaKm2}
                      onChange={(e) => setNewCity((p) => ({ ...p, areaKm2: e.target.value }))}
                      className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                    />
                    <input
                      placeholder="Pincodes (423102, ...)"
                      value={newCity.pincodes}
                      onChange={(e) => setNewCity((p) => ({ ...p, pincodes: e.target.value }))}
                      className="col-span-2 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                    />
                    <input
                      placeholder="Villages (comma separated)"
                      value={newCity.villages}
                      onChange={(e) => setNewCity((p) => ({ ...p, villages: e.target.value }))}
                      className="col-span-2 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                    />
                    <select
                      value={newCity.targetZoneId}
                      onChange={(e) => setNewCity((p) => ({ ...p, targetZoneId: e.target.value }))}
                      className="col-span-2 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                    >
                      <option value="">Leave in Unassigned Cities pool</option>
                      {draftZones.map((z, idx) => (
                        <option key={z.id} value={z.id}>
                          Assign directly to Zone {idx + 1} ({z.id})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowAddCity(false)} className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-300 cursor-pointer">
                      Cancel
                    </button>
                    <button type="submit" className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold cursor-pointer">
                      Add City
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Unassigned Cities & Villages Pool */}
            <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-300">
                  Unassigned Talukas &amp; Areas ({audit.uncoveredCities.length})
                </span>
                {pickedUnassigned.length > 0 && (
                  <button
                    type="button"
                    onClick={handleGroupPickedCities}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                  >
                    + New Zone ({pickedUnassigned.length})
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value)}
                  placeholder="Search Taluka, Village, or Pincode (e.g. Dabhadi, Ravalgaon, 423201)..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-[11px] text-white"
                />
              </div>

              {audit.uncoveredCities.length === 0 ? (
                <div className="text-emerald-300/90 text-[11px] py-2">
                  All {audit.totalCatalogCities} Talukas/Areas in {district.name} are covered by Zones!
                </div>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto thin-scroll">
                  {audit.uncoveredCities
                    .filter((uc) => {
                      const q = areaFilter.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        uc.name.toLowerCase().includes(q) ||
                        uc.pincodes.some(
                          (p) => p.code.includes(q) || p.villages.some((v) => v.toLowerCase().includes(q))
                        )
                      );
                    })
                    .map((uc) => {
                      const villagesList = uc.pincodes.flatMap((p) => p.villages);
                      const isExpanded = expandedCityIds.includes(uc.id) || areaFilter.trim().length > 0;
                      return (
                        <div key={uc.id} className="p-2 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={pickedUnassigned.includes(uc.id)}
                                onChange={() =>
                                  setPickedUnassigned((prev) =>
                                    prev.includes(uc.id) ? prev.filter((x) => x !== uc.id) : [...prev, uc.id]
                                  )
                                }
                                className="accent-emerald-500 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate">{uc.name}</div>
                                <div className="text-[10px] text-slate-400">
                                  {formatLakhs(uc.population)} · {uc.areaKm2} km² · {uc.pincodes.length} Pins · {villagesList.length} Villages
                                </div>
                              </div>
                            </label>
                            <div className="flex items-center gap-1 shrink-0">
                              {villagesList.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCityIds((prev) =>
                                      prev.includes(uc.id) ? prev.filter((x) => x !== uc.id) : [...prev, uc.id]
                                    )
                                  }
                                  className="px-1.5 py-1 rounded-lg bg-white/10 text-sky-300 text-[10px] font-bold cursor-pointer"
                                >
                                  {isExpanded ? 'Hide' : 'Areas'}
                                </button>
                              )}
                              {draftZones.length > 0 && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) handleMoveCity(uc, null, e.target.value);
                                  }}
                                  className="rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-[10.5px] text-emerald-300 font-semibold max-w-[110px]"
                                >
                                  <option value="">Assign ▾</option>
                                  {draftZones.map((z, idx) => (
                                    <option key={z.id} value={z.id}>
                                      Zone {idx + 1}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>
                          {isExpanded && villagesList.length > 0 && (
                            <div className="pl-6 flex flex-wrap gap-1 pt-1 border-t border-white/10">
                              {uc.pincodes.map((p) => (
                                <span key={p.code} className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 font-mono text-[9.5px]">
                                  {p.code}: {p.villages.slice(0, 6).join(', ')}
                                  {p.villages.length > 6 ? ` +${p.villages.length - 6}` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (7 cols): Draft Zones Configuration Cards */}
          <div className="lg:col-span-7 space-y-3">
            {draftZones.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-white/20 text-center text-slate-400 space-y-2">
                <div className="text-sm font-bold text-white">No Zones Drafted Yet</div>
                <p>Click <b>Auto-Cluster Cities</b> on the left OR check cities under Unassigned Cities to build custom Zones.</p>
              </div>
            ) : (
              draftZones.map((z, zIdx) => {
                const pillColor = ZONE_VISUAL_PALETTE[zIdx % ZONE_VISUAL_PALETTE.length];
                const isProtected = Boolean(z.distributor);
                const sharePct =
                  effectiveDistrict.population > 0
                    ? Math.round((z.population / effectiveDistrict.population) * 1000) / 10
                    : 0;
                return (
                  <div
                    key={z.id}
                    className={`p-3.5 rounded-2xl border space-y-3 ${
                      z.cities.length === 0
                        ? 'bg-red-950/25 border-red-500/50'
                        : 'bg-slate-950/75 border-white/10'
                    }`}
                  >
                    {/* Zone Header & Name Input */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span
                          className="px-2.5 py-1 rounded-lg text-white font-black text-[11px] shrink-0"
                          style={{ background: pillColor }}
                        >
                          ZONE {zIdx + 1}
                        </span>
                        <span className="font-mono text-[11px] text-emerald-400 font-bold shrink-0">{z.id}</span>
                        <input
                          value={z.name}
                          onChange={(e) =>
                            setDraftZones((prev) =>
                              prev.map((x) => (x.id === z.id ? { ...x, name: e.target.value } : x))
                            )
                          }
                          className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1 text-xs font-bold text-white"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-white">
                          {formatIN(z.population)} ({sharePct}%) · {formatIN(z.areaKm2)} km²
                        </span>
                        {isProtected ? (
                          <span
                            title={`Protected: ${z.distributor?.firmName} active`}
                            className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1"
                          >
                            <Lock className="w-3 h-3" /> {z.distributor?.firmName.slice(0, 14)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteZoneDraft(z.id)}
                            title="Delete Zone (cities return to Unassigned)"
                            className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Commercial Rule Inputs: Target MOQ, Cycle Days, Alert Days, Telecaller */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Target MOQ (Pkts)</label>
                        <input
                          type="number"
                          min={500}
                          step={500}
                          value={z.targetPackets}
                          onChange={(e) =>
                            setDraftZones((prev) =>
                              prev.map((x) =>
                                x.id === z.id ? { ...x, targetPackets: Math.max(100, Number(e.target.value)) } : x
                              )
                            )
                          }
                          className="w-full rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Cycle (Days)</label>
                        <input
                          type="number"
                          min={15}
                          value={z.defaultValidityDays}
                          onChange={(e) =>
                            setDraftZones((prev) =>
                              prev.map((x) =>
                                x.id === z.id ? { ...x, defaultValidityDays: Math.max(7, Number(e.target.value)) } : x
                              )
                            )
                          }
                          className="w-full rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Red Alert (≤ Days)</label>
                        <input
                          type="number"
                          min={3}
                          value={z.alertDaysThreshold}
                          onChange={(e) =>
                            setDraftZones((prev) =>
                              prev.map((x) =>
                                x.id === z.id ? { ...x, alertDaysThreshold: Math.max(1, Number(e.target.value)) } : x
                              )
                            )
                          }
                          className="w-full rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Managed By</label>
                        <select
                          value={z.managedBy}
                          onChange={(e) =>
                            setDraftZones((prev) =>
                              prev.map((x) => (x.id === z.id ? { ...x, managedBy: e.target.value } : x))
                            )
                          }
                          className="w-full rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-white"
                        >
                          {telecallers.map((t) => (
                            <option key={t.id} value={t.name}>{t.name}</option>
                          ))}
                          <option value="Unassigned">Unassigned</option>
                        </select>
                      </div>
                    </div>

                    {/* Assigned Cities List with Move & Explicit Split */}
                    <div className="space-y-1.5">
                      {z.cities.length === 0 ? (
                        <div className="text-red-300 text-[11px] font-semibold">
                          Empty Zone — Assign at least 1 City from the left or delete this Zone before saving.
                        </div>
                      ) : (
                        z.cities.map((ct) => {
                          const cityVillages = ct.pincodes.flatMap((p) => p.villages);
                          const isExp = expandedCityIds.includes(ct.id) || areaFilter.trim().length > 0;
                          return (
                            <div key={ct.id} className="p-2 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <span className="font-bold text-white">{ct.name}</span>
                                  <span className="text-slate-400 ml-2">
                                    {formatIN(ct.population)} · {ct.areaKm2} km² · {ct.pincodes.length} Pins · {cityVillages.length} Villages
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {cityVillages.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedCityIds((prev) =>
                                          prev.includes(ct.id) ? prev.filter((x) => x !== ct.id) : [...prev, ct.id]
                                        )
                                      }
                                      className="px-2 py-1 rounded-lg bg-white/10 text-sky-300 text-[10px] font-bold cursor-pointer"
                                    >
                                      {isExp ? 'Hide Villages' : 'Villages'}
                                    </button>
                                  )}
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value) handleMoveCity(ct, z.id, e.target.value);
                                    }}
                                    className="rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-[10.5px] text-slate-200 cursor-pointer"
                                  >
                                    <option value="">Move Area ▾</option>
                                    {draftZones
                                      .filter((other) => other.id !== z.id)
                                      .map((other, oIdx) => (
                                        <option key={other.id} value={other.id}>
                                          → Zone {draftZones.indexOf(other) + 1} ({other.id || oIdx + 1})
                                        </option>
                                      ))}
                                    <option value="unassigned">→ Unassign</option>
                                  </select>
                                </div>
                              </div>
                              {isExp && cityVillages.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1 border-t border-white/10">
                                  {ct.pincodes.map((pin) => (
                                    <span key={pin.code} className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-200 text-[10px]">
                                      <b className="font-mono text-sky-300">{pin.code}</b>: {pin.villages.slice(0, 8).join(', ')}
                                      {pin.villages.length > 8 ? ` +${pin.villages.length - 8}` : ''}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}

                      {/* Direct + Add Specific Village / Town / Sub-Area to this Zone */}
                      {inlineAreaTargetZoneId === z.id ? (
                        <div className="p-2 rounded-xl bg-slate-900 border border-emerald-500/40 grid grid-cols-1 sm:grid-cols-4 gap-1.5">
                          <input
                            placeholder="Village / Town (e.g. Aghar Bk)"
                            value={inlineAreaForm.name}
                            onChange={(e) => setInlineAreaForm((p) => ({ ...p, name: e.target.value }))}
                            className="sm:col-span-2 rounded-lg bg-slate-950 border border-white/15 px-2 py-1 text-[11px] text-white"
                          />
                          <input
                            placeholder="Pincode (423201)"
                            value={inlineAreaForm.pincode}
                            onChange={(e) => setInlineAreaForm((p) => ({ ...p, pincode: e.target.value }))}
                            className="rounded-lg bg-slate-950 border border-white/15 px-2 py-1 text-[11px] text-white font-mono"
                          />
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                handleAddInlineAreaToZone(
                                  z.id,
                                  inlineAreaForm.name,
                                  inlineAreaForm.pincode,
                                  Number(inlineAreaForm.population)
                                );
                                setInlineAreaForm({ name: '', pincode: '', population: '25000' });
                                setInlineAreaTargetZoneId(null);
                              }}
                              className="flex-1 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[10.5px] cursor-pointer"
                            >
                              Add
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineAreaTargetZoneId(null)}
                              className="px-2 py-1 rounded-lg bg-white/10 text-slate-300 text-[10.5px] cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setInlineAreaTargetZoneId(z.id);
                            setInlineAreaForm({ name: '', pincode: z.cities[0]?.pincodes[0]?.code || '', population: '25000' });
                          }}
                          className="text-[10.5px] font-bold text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer pt-0.5"
                        >
                          <Plus className="w-3 h-3" /> + Add Village / Town / Sub-Area to Zone {zIdx + 1}
                        </button>
                      )}
                    </div>

                    {/* Merge Vacant Zone into Another Zone */}
                    {!isProtected && draftZones.length > 1 && (
                      <div className="flex justify-end">
                        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                          <GitMerge className="w-3.5 h-3.5 text-amber-300" />
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) handleMergeZones(z.id, e.target.value);
                            }}
                            className="rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-slate-300 cursor-pointer"
                          >
                            <option value="">Merge Zone {zIdx + 1} into...</option>
                            {draftZones
                              .filter((other) => other.id !== z.id)
                              .map((other) => (
                                <option key={other.id} value={other.id}>
                                  Zone {draftZones.indexOf(other) + 1} ({other.name.slice(0, 22)})
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sticky Bottom Publish Bar */}
        <div className="px-4 sm:px-6 py-3 border-t border-white/10 bg-slate-950/90 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-300">
            {!canSave ? (
              <span className="text-red-300 font-bold">
                Fix empty zones or duplicate cities above before saving.
              </span>
            ) : (
              <span>
                Ready to save <b>{draftZones.length} Zones</b> ({audit.coveragePct}% of {district.name} cities covered). Changes sync atomically to Google Sheets.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave || saving}
              onClick={handlePublish}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold cursor-pointer"
            >
              {saving ? 'Syncing to Google Sheets...' : `Save & Sync ${draftZones.length} Zones`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
