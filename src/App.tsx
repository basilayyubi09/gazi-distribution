import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  FileText,
  Flame,
  Globe,
  Info,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { IndiaMap3D } from './components/IndiaMap3D';
import { DashboardView } from './components/DashboardView';
import { SlideInspector } from './components/SlideInspector';
import { ZoneStudioModal } from './components/ZoneStudioModal';
import { InstallAppButton } from './components/InstallAppWidget';
import {
  DistributorModal,
  LoginGate,
  PosterModal,
  QuickAddDistributorModal,
  ZoneTerritoryModal,
} from './components/Modals';
import {
  getSavedSessionUser,
  getSheetsApiUrl,
  loadLocalDb,
  pushToGoogleSheets,
  resetLocalToSeedDb,
  saveLocalDb,
  saveSessionUser,
  syncDistrictZonesToSheets,
  syncFromGoogleSheets,
} from './services/sheetsApi';
import type { AppDbState } from './services/sheetsApi';
import type {
  CityGeo,
  DistrictRecord,
  MapLevel,
  MapTheme,
  OrderDispatchStatus,
  OrderRecord,
  PincodeGeo,
  SearchHit,
  StateRecord,
  UserAccount,
  ZoneComputed,
  ZoneRecord,
  ZoneStatus,
} from './types';
import {
  autoSuggestZonesForDistrict,
  buildZoneFromCities,
  computeZoneMetrics,
  detectDeviceLabel,
  formatIN,
  formatLakhs,
  getOrCreateDeviceId,
  getRecommendedZoneCount,
  isCityDuplicateOrCovered,
  preserveDistributorsOnRegroup,
  rebalanceDistrictZonePolygons,
  recalcZoneTotals,
  STATUS_COLORS,
} from './utils/zoneLogic';

interface CatalogData {
  india: {
    name: string;
    areaKm2: number;
    population: number;
    statesCount: number;
    utsCount: number;
    districtsCount: number;
  };
  states: StateRecord[];
  districts: DistrictRecord[];
}

export function App() {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [db, setDb] = useState<AppDbState>(() => loadLocalDb());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => getSavedSessionUser());
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [deviceLabel] = useState(() => detectDeviceLabel());

  // Map & Navigation state
  const [theme, setTheme] = useState<MapTheme>('satellite');
  const [showPlaceLabels, setShowPlaceLabels] = useState(true);
  const [level, setLevel] = useState<MapLevel>('india');
  const [stateId, setStateId] = useState<string | null>(null);
  const [districtId, setDistrictId] = useState<string | null>(null);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [pincodeCode, setPincodeCode] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  // Filters & Modes
  const [viewMode, setViewMode] = useState<'map' | 'dashboard'>('map');
  const [filterStatus, setFilterStatus] = useState<ZoneStatus | 'all'>('all');
  const [whitespaceMode, setWhitespaceMode] = useState(false);
  const [myAssignedOnly, setMyAssignedOnly] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [cityBuilderMode, setCityBuilderMode] = useState(false);
  const [selectedBuilderCityIds, setSelectedBuilderCityIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [distModalState, setDistModalState] = useState<{
    zone: ZoneComputed;
    mode: 'appoint' | 'reorder' | 'profile';
  } | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [posterDistrict, setPosterDistrict] = useState<DistrictRecord | null>(null);
  const [territoryZone, setTerritoryZone] = useState<ZoneComputed | null>(null);
  const [territoryAllottedZones, setTerritoryAllottedZones] = useState<ZoneComputed[] | null>(null);
  const [studioDistrict, setStudioDistrict] = useState<DistrictRecord | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Load All-India Catalog JSON
  useEffect(() => {
    fetch('./data/india-catalog.json')
      .then((r) => r.json())
      .then((data: CatalogData) => setCatalog(data))
      .catch((err) => console.error('Failed to load india-catalog.json', err));

    const url = getSheetsApiUrl();
    if (url) {
      syncFromGoogleSheets(url).then((res) => {
        if (res.ok) {
          // Ignore old unmigrated Google Sheet if it still holds old demo users (no 'Osama')
          const sheetHasNewUsers = (res.users || []).some(
            (u) => u.username.trim().toLowerCase() === 'osama' && u.role === 'super_admin'
          );
          if (!sheetHasNewUsers) return;

          setDb((prev) => {
            const next: AppDbState = {
              users: res.users?.length ? res.users : prev.users,
              devices: res.devices?.length ? res.devices : prev.devices,
              assignments: res.assignments || prev.assignments,
              zones: res.zones || prev.zones,
              orders: res.orders || prev.orders,
            };
            saveLocalDb(next);
            return next;
          });
        }
      });
    }
  }, []);

  // Re-verify device approval continuously if devices list updates
  const isDeviceStillApproved = useMemo(() => {
    if (!currentUser) return false;
    const match = db.devices.find((d) => d.deviceId === deviceId && d.userId === currentUser.id);
    return match?.status === 'approved';
  }, [currentUser, db.devices, deviceId]);

  const districts = catalog?.districts || [];
  const states = catalog?.states || [];

  // Computed Zone Metrics across India
  const computedZones = useMemo(() => {
    const distPopMap = new Map(districts.map((d) => [d.id, d.population]));
    return db.zones.map((z) => computeZoneMetrics(z, distPopMap.get(z.districtId) || z.population));
  }, [db.zones, districts]);

  // Live Status Counts for Bottom-Left Summary Dock
  const summaryCounts = useMemo(() => {
    const zonedDistrictIds = new Set(db.zones.map((z) => z.districtId));
    return {
      green: computedZones.filter((c) => c.status === 'green').length,
      orange: computedZones.filter((c) => c.status === 'orange').length,
      red: computedZones.filter((c) => c.status === 'red').length,
      available: computedZones.filter((c) => c.status === 'available').length,
      plain: Math.max(0, districts.length - zonedDistrictIds.size),
    };
  }, [computedZones, db.zones, districts.length]);

  const selectedState = useMemo(() => states.find((s) => s.id === stateId) || null, [states, stateId]);
  const selectedDistrict = useMemo(() => districts.find((d) => d.id === districtId) || null, [districts, districtId]);
  const selectedZone = useMemo(() => computedZones.find((c) => c.zone.id === zoneId) || null, [computedZones, zoneId]);
  const districtZones = useMemo(
    () => computedZones.filter((c) => c.zone.districtId === districtId),
    [computedZones, districtId]
  );

  const selectedCity: CityGeo | null = useMemo(() => {
    if (!cityId) return null;
    const fromZone = selectedZone?.zone.cities.find((c) => c.id === cityId);
    if (fromZone) return fromZone;
    for (const cz of districtZones) {
      const hit = cz.zone.cities.find((c) => c.id === cityId);
      if (hit) return hit;
    }
    const fromDist = selectedDistrict?.cities.find((c) => c.id === cityId);
    if (fromDist) return fromDist;
    for (const cz of computedZones) {
      const hit = cz.zone.cities.find((c) => c.id === cityId);
      if (hit) return hit;
    }
    return null;
  }, [cityId, selectedZone, districtZones, selectedDistrict, computedZones]);

  const selectedPincode: PincodeGeo | null = useMemo(
    () => selectedCity?.pincodes.find((p) => p.code === pincodeCode) || null,
    [selectedCity, pincodeCode]
  );

  const stateDistricts = useMemo(
    () => districts.filter((d) => d.stateId === stateId),
    [districts, stateId]
  );

  const assignedTelecaller = useMemo(() => {
    if (!selectedDistrict) return 'Unassigned';
    const explicit = db.assignments.find((a) => a.districtId === selectedDistrict.id)?.telecallerName;
    if (explicit) return explicit;
    const zoneFallback = db.zones.find(
      (z) => z.districtId === selectedDistrict.id && z.managedBy && z.managedBy !== 'Unassigned'
    )?.managedBy;
    return zoneFallback || 'Unassigned';
  }, [selectedDistrict, db.assignments, db.zones]);

  // Global Instant Search across States, 737 Districts, Zones, Cities & Pincodes
  const searchResults: SearchHit[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];

    for (const cz of computedZones) {
      if (
        cz.zone.id.toLowerCase().includes(q) ||
        cz.zone.name.toLowerCase().includes(q) ||
        cz.zone.distributor?.firmName.toLowerCase().includes(q)
      ) {
        hits.push({
          type: 'zone',
          title: `${cz.zone.id} · ${cz.zone.distributor?.firmName || cz.zone.name}`,
          subtitle: `${cz.zone.districtName}, ${cz.zone.stateId} · By ${cz.zone.managedBy}`,
          stateId: cz.zone.stateId,
          districtId: cz.zone.districtId,
          zoneId: cz.zone.id,
          status: cz.status,
          center: cz.zone.center,
        });
      }
      for (const ct of cz.zone.cities) {
        const allZoneCities = cz.zone.cities.map((c) => c.name).join(', ');
        const statusStr = cz.zone.distributor
          ? `${cz.zone.distributor.firmName} (${cz.daysLeft}d left)`
          : 'AVAILABLE (Open)';
        if (ct.name.toLowerCase().includes(q)) {
          hits.push({
            type: 'city',
            title: `${ct.name} → Falls in ${cz.zone.name}`,
            subtitle: `Handles: ${allZoneCities} · ${statusStr}`,
            stateId: cz.zone.stateId,
            districtId: cz.zone.districtId,
            zoneId: cz.zone.id,
            cityId: ct.id,
            status: cz.status,
            center: [ct.lng, ct.lat],
          });
        }
        for (const pin of ct.pincodes) {
          const matchedVillage = pin.villages.find((v) => v.toLowerCase().includes(q));
          if (pin.code.includes(q) || matchedVillage) {
            hits.push({
              type: 'pincode',
              title: matchedVillage
                ? `${matchedVillage} (PIN ${pin.code}, ${ct.name}) → ${cz.zone.name}`
                : `PIN ${pin.code} (${ct.name}) → ${cz.zone.name}`,
              subtitle: `Handles: ${allZoneCities} · ${statusStr}`,
              stateId: cz.zone.stateId,
              districtId: cz.zone.districtId,
              zoneId: cz.zone.id,
              cityId: ct.id,
              pincode: pin.code,
              status: cz.status,
              center: [pin.lng, pin.lat],
            });
          }
        }
      }
    }

    for (const s of states) {
      if (s.name.toLowerCase().includes(q)) {
        hits.push({
          type: 'state',
          title: `${s.name} (${s.type})`,
          subtitle: `Pop: ${formatLakhs(s.population)} · ${s.districtsCount} Districts`,
          stateId: s.id,
          center: s.center,
        });
      }
    }

    for (const d of districts) {
      if (d.name.toLowerCase().includes(q)) {
        hits.push({
          type: 'district',
          title: `${d.name} District`,
          subtitle: `${d.stateName} · Pop: ${formatLakhs(d.population)}`,
          stateId: d.stateId,
          districtId: d.id,
          center: d.center,
        });
      }
      if (hits.length < 14) {
        for (const ct of d.cities) {
          if (ct.name.toLowerCase().includes(q) && !hits.some((h) => h.cityId === ct.id)) {
            hits.push({
              type: 'city',
              title: `${ct.name} (${d.name})`,
              subtitle: `${d.stateName} · Pop: ${formatLakhs(ct.population)}`,
              stateId: d.stateId,
              districtId: d.id,
              cityId: ct.id,
              center: [ct.lng, ct.lat],
            });
          }
          for (const pin of ct.pincodes) {
            const matchedVillage = pin.villages.find((v) => v.toLowerCase().includes(q));
            if ((pin.code.includes(q) || matchedVillage) && !hits.some((h) => h.pincode === pin.code && h.cityId === ct.id)) {
              hits.push({
                type: 'pincode',
                title: matchedVillage
                  ? `${matchedVillage} · PIN ${pin.code} (${ct.name})`
                  : `PIN ${pin.code} (${ct.name})`,
                subtitle: `${d.name}, ${d.stateName} · ${pin.villageCount || pin.villages.length} villages`,
                stateId: d.stateId,
                districtId: d.id,
                cityId: ct.id,
                pincode: pin.code,
                center: [pin.lng, pin.lat],
              });
            }
          }
          if (hits.length >= 14) break;
        }
      }
      if (hits.length >= 14) break;
    }

    return hits.slice(0, 10);
  }, [searchQuery, computedZones, states, districts]);

  // Navigation Handlers (Focus-only: keep full map unobstructed!)
  const handleSelectState = (id: string) => {
    setStateId(id);
    setDistrictId(null);
    setZoneId(null);
    setCityId(null);
    setPincodeCode(null);
    setLevel('state');
    setInspectorOpen(false);
  };

  const handleSelectDistrict = (id: string) => {
    const d = districts.find((x) => x.id === id);
    if (!d) return;
    setStateId(d.stateId);
    setDistrictId(d.id);
    setZoneId(null);
    setCityId(null);
    setPincodeCode(null);
    setLevel('district');
    setInspectorOpen(typeof window !== 'undefined' && window.innerWidth >= 768);
  };

  const handleSelectZone = (id: string) => {
    const z = db.zones.find((x) => x.id === id);
    if (!z) return;
    setStateId(z.stateId);
    setDistrictId(z.districtId);
    setZoneId(z.id);
    setCityId(null);
    setPincodeCode(null);
    setLevel('zone');
    setInspectorOpen(false);
  };

  const handleSelectCity = (id: string) => {
    setCityId(id);
    setPincodeCode(null);
    setLevel('city');
    setInspectorOpen(false);
  };

  const handleSelectPincode = (code: string, parentCityId?: string) => {
    if (parentCityId) setCityId(parentCityId);
    setPincodeCode(code);
    setLevel('pincode');
    setInspectorOpen(false);
  };

  const handleBack = () => {
    if (level === 'pincode') {
      setPincodeCode(null);
      setLevel('city');
    } else if (level === 'city') {
      setCityId(null);
      setLevel(zoneId ? 'zone' : 'district');
    } else if (level === 'zone') {
      setZoneId(null);
      setLevel('district');
    } else if (level === 'district') {
      setDistrictId(null);
      setLevel('state');
    } else if (level === 'state') {
      setStateId(null);
      setLevel('india');
      setInspectorOpen(false);
    }
  };

  const handleResetIndia = () => {
    setLevel('india');
    setStateId(null);
    setDistrictId(null);
    setZoneId(null);
    setCityId(null);
    setPincodeCode(null);
    setInspectorOpen(false);
  };

  const updateDb = (updater: (prev: AppDbState) => AppDbState) => {
    setDb((prev) => {
      const next = updater(prev);
      saveLocalDb(next);
      return next;
    });
  };

  // Helper: fetch District GeoJSON outer ring
  const fetchDistrictRing = async (district: DistrictRecord): Promise<[number, number][] | undefined> => {
    try {
      const st = states.find((s) => s.id === district.stateId) as any;
      if (st?.slug) {
        const res = await fetch(`./data/geo/states/${st.slug}.geojson`);
        const geo = await res.json();
        const feat = geo.features?.find(
          (f: any) =>
            String(f.properties?.district || f.properties?.dt_nm || '').toLowerCase() ===
            district.name.toLowerCase()
        );
        if (feat?.geometry?.type === 'Polygon') return feat.geometry.coordinates[0];
        if (feat?.geometry?.type === 'MultiPolygon') {
          return feat.geometry.coordinates.reduce(
            (best: any[], poly: any[]) => (poly[0].length > best.length ? poly[0] : best),
            feat.geometry.coordinates[0][0]
          );
        }
      }
    } catch {
      // fallback
    }
    return undefined;
  };

  // Business Actions
  const handlePublishDistrictZones = async (district: DistrictRecord, nextZones: ZoneRecord[]) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    updateDb((prev) => ({
      ...prev,
      zones: [...prev.zones.filter((z) => z.districtId !== district.id), ...nextZones],
    }));
    const res = await syncDistrictZonesToSheets(currentUser.role, deviceId, district.id, nextZones);
    if (!res.ok) {
      showToast(`Saved locally. Sheets sync warning: ${res.error}`);
    } else {
      showToast(`Saved & synced ${nextZones.length} Zones in ${district.name}!`);
    }
  };

  const handleAutoSuggestZones = async (district: DistrictRecord, targetPop: number, overrideCount?: number) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const owner = db.assignments.find((a) => a.districtId === district.id)?.telecallerName || 'Unassigned';
    const districtRing = await fetchDistrictRing(district);
    const prevDistZones = db.zones.filter((z) => z.districtId === district.id);

    const generated = autoSuggestZonesForDistrict(district, targetPop, owner, districtRing, overrideCount);
    const newZones = preserveDistributorsOnRegroup(prevDistZones, generated);

    await handlePublishDistrictZones(district, newZones);
  };

  const handleCreateZoneFromCitiesList = async (district: DistrictRecord, pickedCities: CityGeo[]) => {
    if (!currentUser || currentUser.role === 'telecaller' || pickedCities.length === 0) return;
    const existing = db.zones.filter((z) => z.districtId === district.id);
    const owner = db.assignments.find((a) => a.districtId === district.id)?.telecallerName || 'Unassigned';
    const districtRing = await fetchDistrictRing(district);

    // Prevent double-assigning same city if already inside another zone
    const pickedIds = new Set(pickedCities.map((c) => c.id));
    const cleanedExisting = existing
      .map((z, idx) => {
        const remainingCities = z.cities.filter((c) => !pickedIds.has(c.id));
        if (remainingCities.length === z.cities.length) return z;
        if (remainingCities.length === 0) return null;
        return recalcZoneTotals({ ...z, cities: remainingCities }, idx);
      })
      .filter((z): z is ZoneRecord => Boolean(z));

    const newZone = buildZoneFromCities(district, pickedCities, cleanedExisting, owner, districtRing);
    const rebalanced = rebalanceDistrictZonePolygons([...cleanedExisting, newZone], district, districtRing);

    await handlePublishDistrictZones(district, rebalanced);
  };

  const handleSaveCitiesAsZone = async () => {
    if (!selectedDistrict || selectedBuilderCityIds.length === 0) return;
    const existing = db.zones.filter((z) => z.districtId === selectedDistrict.id);
    const allDistrictCities = [...selectedDistrict.cities, ...existing.flatMap((z) => z.cities)];
    const pickedCities = selectedBuilderCityIds
      .map((id) => allDistrictCities.find((c) => c.id === id))
      .filter((c): c is CityGeo => Boolean(c));
    setCityBuilderMode(false);
    setSelectedBuilderCityIds([]);
    await handleCreateZoneFromCitiesList(selectedDistrict, pickedCities);
  };

  const handleAddCityToZone = async (targetZoneId: string, city: CityGeo) => {
    if (!currentUser || currentUser.role === 'telecaller' || !selectedDistrict) return;
    const districtRing = await fetchDistrictRing(selectedDistrict);
    const distZones = db.zones
      .filter((z) => z.districtId === selectedDistrict.id)
      .map((z, idx) => {
        if (z.id !== targetZoneId) return z;
        if (z.cities.some((c) => c.id === city.id)) return z;
        return recalcZoneTotals({ ...z, cities: [...z.cities, city] }, idx);
      });
    const rebalanced = rebalanceDistrictZonePolygons(distZones, selectedDistrict, districtRing);
    updateDb((prev) => ({
      ...prev,
      zones: [...prev.zones.filter((z) => z.districtId !== selectedDistrict.id), ...rebalanced],
    }));
    const updated = rebalanced.find((z) => z.id === targetZoneId);
    if (updated) await pushToGoogleSheets('saveZone', currentUser.role, deviceId, updated);
    showToast(`Added ${city.name} to ${targetZoneId}!`);
  };

  const handleRemoveCityFromZone = async (targetZoneId: string, remCityId: string) => {
    if (!currentUser || currentUser.role === 'telecaller' || !selectedDistrict) return;
    const districtRing = await fetchDistrictRing(selectedDistrict);
    const distZones = db.zones
      .filter((z) => z.districtId === selectedDistrict.id)
      .map((z, idx) => {
        if (z.id !== targetZoneId) return z;
        const left = z.cities.filter((c) => c.id !== remCityId);
        return left.length > 0 ? recalcZoneTotals({ ...z, cities: left }, idx) : z;
      });
    const rebalanced = rebalanceDistrictZonePolygons(distZones, selectedDistrict, districtRing);
    updateDb((prev) => ({
      ...prev,
      zones: [...prev.zones.filter((z) => z.districtId !== selectedDistrict.id), ...rebalanced],
    }));
    const updated = rebalanced.find((z) => z.id === targetZoneId);
    if (updated) await pushToGoogleSheets('saveZone', currentUser.role, deviceId, updated);
    showToast(`Updated ${targetZoneId}!`);
  };

  const handleMoveCityBetweenZones = async (city: CityGeo, fromZoneId: string, toZoneId: string) => {
    if (!currentUser || currentUser.role === 'telecaller' || !selectedDistrict || fromZoneId === toZoneId) return;
    const sourceZone = db.zones.find((z) => z.id === fromZoneId);
    const destZone = db.zones.find((z) => z.id === toZoneId);
    if (!sourceZone || !destZone) return;
    if (sourceZone.cities.length <= 1) {
      showToast(`Cannot leave ${fromZoneId} empty — use Zone Studio to merge or delete it.`);
      return;
    }
    const districtRing = await fetchDistrictRing(selectedDistrict);
    const distZones = db.zones
      .filter((z) => z.districtId === selectedDistrict.id)
      .map((z, idx) => {
        if (z.id === fromZoneId) {
          const left = z.cities.filter((c) => c.id !== city.id);
          return left.length > 0 ? recalcZoneTotals({ ...z, cities: left }, idx) : z;
        }
        if (z.id === toZoneId) {
          if (z.cities.some((c) => c.id === city.id)) return z;
          return recalcZoneTotals({ ...z, cities: [...z.cities, city] }, idx);
        }
        return z;
      });
    const rebalanced = rebalanceDistrictZonePolygons(distZones, selectedDistrict, districtRing);
    updateDb((prev) => ({
      ...prev,
      zones: [...prev.zones.filter((z) => z.districtId !== selectedDistrict.id), ...rebalanced],
    }));
    const updatedSource = rebalanced.find((z) => z.id === fromZoneId);
    const updatedDest = rebalanced.find((z) => z.id === toZoneId);
    if (updatedSource) await pushToGoogleSheets('saveZone', currentUser.role, deviceId, updatedSource);
    if (updatedDest) await pushToGoogleSheets('saveZone', currentUser.role, deviceId, updatedDest);
    showToast(`Moved ${city.name} → ${updatedDest?.name || toZoneId}!`);
  };

  const handleDeleteZone = async (targetZoneId: string) => {
    if (!currentUser || currentUser.role === 'telecaller' || !selectedDistrict) return;
    const targetZone = db.zones.find((z) => z.id === targetZoneId);
    if (targetZone?.distributor) {
      showToast('Remove active distributor before deleting this zone.');
      return;
    }
    const districtRing = await fetchDistrictRing(selectedDistrict);
    const remaining = db.zones.filter((z) => z.districtId === selectedDistrict.id && z.id !== targetZoneId);
    const rebalanced = rebalanceDistrictZonePolygons(remaining, selectedDistrict, districtRing);
    await handlePublishDistrictZones(selectedDistrict, rebalanced);
    if (zoneId === targetZoneId) {
      setZoneId(null);
      setLevel('district');
    }
  };

  const handleRenameZone = async (targetZoneId: string, nextName: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const clean = nextName.trim();
    if (!clean) return;
    let updatedZone: ZoneRecord | null = null;
    updateDb((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => {
        if (z.id !== targetZoneId) return z;
        updatedZone = { ...z, name: clean };
        return updatedZone;
      }),
    }));
    if (updatedZone) {
      await pushToGoogleSheets('saveZone', currentUser.role, deviceId, updatedZone);
      showToast(`Zone renamed to "${clean}"!`);
    }
  };

  const handleUpdateZoneConfig = async (
    targetZoneId: string,
    patch: { name?: string; targetPackets?: number; defaultValidityDays?: number; alertDaysThreshold?: number; managedBy?: string }
  ) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const existing = db.zones.find((z) => z.id === targetZoneId);
    if (!existing) return;
    const updatedZone: ZoneRecord = {
      ...existing,
      name: patch.name !== undefined && patch.name.trim() ? patch.name.trim() : existing.name,
      targetPackets: patch.targetPackets ?? existing.targetPackets,
      defaultValidityDays: patch.defaultValidityDays ?? existing.defaultValidityDays,
      alertDaysThreshold: patch.alertDaysThreshold ?? existing.alertDaysThreshold,
      managedBy: patch.managedBy ?? existing.managedBy,
    };
    updateDb((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === targetZoneId ? updatedZone : z)),
    }));
    await pushToGoogleSheets('saveZone', currentUser.role, deviceId, updatedZone);
    showToast(`Updated rules for ${targetZoneId}!`);
  };

  const handleDeleteZoneById = async (targetZoneId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const targetZone = db.zones.find((z) => z.id === targetZoneId);
    if (!targetZone) return;
    if (targetZone.distributor) {
      showToast('Remove active distributor before deleting this zone.');
      return;
    }
    const dist = districts.find((d) => d.id === targetZone.districtId) || null;
    const districtRing = dist ? await fetchDistrictRing(dist) : undefined;
    const remaining = db.zones.filter((z) => z.districtId === targetZone.districtId && z.id !== targetZoneId);
    const rebalanced = dist ? rebalanceDistrictZonePolygons(remaining, dist, districtRing) : remaining;
    updateDb((prev) => ({
      ...prev,
      zones: [...prev.zones.filter((z) => z.districtId !== targetZone.districtId), ...rebalanced],
    }));
    await pushToGoogleSheets('deleteZone', currentUser.role, deviceId, { zoneId: targetZoneId });
    if (dist && rebalanced.length > 0) {
      await syncDistrictZonesToSheets(currentUser.role, deviceId, dist.id, rebalanced);
    }
    if (zoneId === targetZoneId) {
      setZoneId(null);
      setLevel('district');
    }
    showToast(`Deleted vacant zone ${targetZoneId}.`);
  };

  const handleUnassignDistrict = async (dId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    updateDb((prev) => ({
      ...prev,
      assignments: prev.assignments.filter((a) => a.districtId !== dId),
      zones: prev.zones.map((z) => (z.districtId === dId ? { ...z, managedBy: 'Unassigned' } : z)),
    }));
    await pushToGoogleSheets('unassignDistrict', currentUser.role, deviceId, { districtId: dId });
    showToast(`Unassigned telecaller from district.`);
  };

  const handleUpdateUser = async (u: UserAccount) => {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((old) => (old.id === u.id ? u : old)),
    }));
    await pushToGoogleSheets('saveUser', currentUser.role, deviceId, u);
    showToast(`Updated account ${u.name}.`);
  };

  const handleSaveDistributor = async (form: {
    zoneId: string;
    extraZoneIds?: string[];
    firmName: string;
    ownerName: string;
    phone?: string;
    panNumber?: string;
    city: string;
    gstNumber: string;
    packets: number;
    validityDays: number;
    startDate: string;
    endDate: string;
    managedBy: string;
    extendExisting: boolean;
    profileOnly?: boolean;
  }) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const existingZone = db.zones.find((z) => z.id === form.zoneId);
    const baseDistId = existingZone?.distributor?.id || `DST-${Date.now().toString().slice(-5)}`;
    const cleanPhone = form.phone?.trim() || existingZone?.distributor?.phone || '';
    const cleanPan = form.panNumber?.trim().toUpperCase() || existingZone?.distributor?.panNumber || undefined;
    const distObj = {
      id: baseDistId,
      firmName: form.firmName,
      ownerName: form.ownerName,
      phone: cleanPhone || undefined,
      panNumber: cleanPan,
      city: form.city,
      gstNumber: form.gstNumber || undefined,
    };

    if (form.profileOnly && existingZone?.distributor) {
      updateDb((prev) => ({
        ...prev,
        zones: prev.zones.map((z) =>
          z.id === form.zoneId
            ? {
                ...z,
                managedBy: form.managedBy,
                distributor: distObj,
                activeOrder: z.activeOrder
                  ? { ...z.activeOrder, distributorName: form.firmName, panNumber: cleanPan, managedBy: form.managedBy }
                  : null,
              }
            : z
        ),
        orders: (prev.orders || []).map((o) =>
          o.zoneId === form.zoneId && o.id === existingZone.activeOrder?.id
            ? { ...o, distributorName: form.firmName, panNumber: cleanPan, managedBy: form.managedBy }
            : o
        ),
      }));
      setDistModalState(null);
      await pushToGoogleSheets('updateDistributorProfile', currentUser.role, deviceId, {
        zoneId: form.zoneId,
        distributor: distObj,
        managedBy: form.managedBy,
      });
      showToast(`Updated ${form.firmName} profile (order dates preserved).`);
      return;
    }

    const targetZoneIds = Array.from(new Set([form.zoneId, ...(form.extraZoneIds || [])]));
    const stamp = Date.now().toString().slice(-5);
    const updatedMap = new Map<string, ZoneRecord>();
    const newOrdersList: OrderRecord[] = [];
    const payloads: Array<{
      zoneId: string;
      distributor: NonNullable<ZoneRecord['distributor']>;
      order: NonNullable<ZoneRecord['activeOrder']>;
      historyEntry: ZoneRecord['history'][number];
    }> = [];

    targetZoneIds.forEach((zId, idx) => {
      const zRec = db.zones.find((z) => z.id === zId);
      if (!zRec) return;
      const suffix = targetZoneIds.length > 1 ? `-${idx + 1}` : '';
      const isRenewal = distModalState?.mode === 'reorder' || Boolean(zRec.distributor);
      const orderObj: OrderRecord = {
        id: `ORD-${stamp}${suffix}`,
        zoneId: zId,
        zoneName: zRec.name,
        districtId: zRec.districtId,
        districtName: zRec.districtName,
        stateId: zRec.stateId,
        stateName: zRec.stateName,
        distributorName: form.firmName,
        ownerName: form.ownerName,
        panNumber: cleanPan,
        gstNumber: form.gstNumber || undefined,
        packets: form.packets,
        validityDays: form.validityDays,
        startDate: form.startDate,
        endDate: form.endDate,
        managedBy: form.managedBy,
        createdAt: form.startDate,
        orderType: isRenewal ? 'renewal' : 'new',
        status: 'confirmed',
      };
      const histEntry: ZoneRecord['history'][number] = {
        id: `HIS-${stamp}${suffix}`,
        zoneId: zId,
        distributorName: form.firmName,
        phone: cleanPhone || undefined,
        panNumber: cleanPan,
        startDate: form.startDate,
        endDate: form.endDate,
        totalPackets: form.packets,
        outcome: (distModalState?.mode === 'reorder' ? 'renewed' : 'active') as 'renewed' | 'active',
        note: `${distModalState?.mode === 'reorder' ? 'Repeat order' : 'Appointed'} · ${formatIN(form.packets)} packets`,
      };
      const zoneDistributor: NonNullable<ZoneRecord['distributor']> = {
        ...distObj,
        id: zRec.distributor?.id || `${baseDistId}${suffix}`,
      };
      const nextZone: ZoneRecord = {
        ...zRec,
        managedBy: form.managedBy,
        distributor: zoneDistributor,
        activeOrder: orderObj,
        history: [histEntry, ...zRec.history],
      };
      updatedMap.set(zId, nextZone);
      newOrdersList.push(orderObj);
      payloads.push({
        zoneId: zId,
        distributor: zoneDistributor,
        order: orderObj,
        historyEntry: histEntry,
      });
    });

    updateDb((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => updatedMap.get(z.id) || z),
      orders: [...newOrdersList, ...(prev.orders || [])],
    }));

    setDistModalState(null);
    for (const p of payloads) {
      await pushToGoogleSheets('saveDistributorAndOrder', currentUser.role, deviceId, p);
    }

    const wasNewAppoint = distModalState?.mode === 'appoint' || !existingZone?.distributor;
    const primarySaved = updatedMap.get(form.zoneId);
    showToast(
      targetZoneIds.length > 1
        ? `${form.firmName} activated across ${targetZoneIds.length} Zones (GREEN)!`
        : `${form.firmName} activated on ${form.zoneId} (GREEN)!`
    );
    if (wasNewAppoint && primarySaved) {
      const savedList = Array.from(updatedMap.values()).map((zRec) => {
        const dPop = districts.find((d) => d.id === zRec.districtId)?.population || zRec.population;
        return computeZoneMetrics(zRec, dPop);
      });
      setTerritoryAllottedZones(savedList);
      setTerritoryZone(savedList[0] || null);
    }
  };

  const handleSaveOrder = async (order: OrderRecord, alsoUpdateZoneActive = true) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    updateDb((prev) => {
      const exists = (prev.orders || []).some((o) => o.id === order.id);
      const nextOrders = exists
        ? prev.orders.map((o) => (o.id === order.id ? order : o))
        : [order, ...(prev.orders || [])];
      const nextZones = alsoUpdateZoneActive
        ? prev.zones.map((z) => {
            if (z.id !== order.zoneId) return z;
            const nextDist = z.distributor || {
              id: `DST-${Date.now().toString().slice(-5)}`,
              firmName: order.distributorName,
              ownerName: order.ownerName || order.distributorName,
              panNumber: order.panNumber,
              city: z.cities[0]?.name || z.districtName,
              gstNumber: order.gstNumber,
            };
            return {
              ...z,
              managedBy: order.managedBy || z.managedBy,
              distributor: { ...nextDist, firmName: order.distributorName, panNumber: order.panNumber || nextDist.panNumber },
              activeOrder: order.status === 'cancelled' ? z.activeOrder : order,
            };
          })
        : prev.zones;
      return { ...prev, orders: nextOrders, zones: nextZones };
    });
    await pushToGoogleSheets('saveOrder', currentUser.role, deviceId, order);
    showToast(`Order ${order.id} saved (${formatIN(order.packets)} pkts)!`);
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderDispatchStatus) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    updateDb((prev) => ({
      ...prev,
      orders: (prev.orders || []).map((o) => (o.id === orderId ? { ...o, status } : o)),
      zones: prev.zones.map((z) =>
        z.activeOrder?.id === orderId ? { ...z, activeOrder: { ...z.activeOrder, status } } : z
      ),
    }));
    await pushToGoogleSheets('updateOrderStatus', currentUser.role, deviceId, { orderId, status });
    showToast(`Order ${orderId} marked ${status.toUpperCase()}.`);
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    updateDb((prev) => ({
      ...prev,
      orders: (prev.orders || []).filter((o) => o.id !== orderId),
    }));
    await pushToGoogleSheets('deleteOrder', currentUser.role, deviceId, { orderId });
    showToast(`Deleted order ${orderId}.`);
  };

  const handleRemoveDistributor = async (zId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const target = db.zones.find((z) => z.id === zId);
    if (!target || !target.distributor) return;

    const histEntry = {
      id: `HIS-${Date.now().toString().slice(-5)}`,
      zoneId: zId,
      distributorName: target.distributor.firmName,
      phone: target.distributor.phone,
      startDate: target.activeOrder?.startDate || '',
      endDate: target.activeOrder?.endDate || '',
      totalPackets: target.activeOrder?.packets || 0,
      outcome: 'removed' as const,
      note: `Removed by ${currentUser.name}`,
    };

    updateDb((prev) => ({
      ...prev,
      zones: prev.zones.map((z) =>
        z.id === zId ? { ...z, distributor: null, activeOrder: null, history: [histEntry, ...z.history] } : z
      ),
    }));

    await pushToGoogleSheets('removeDistributor', currentUser.role, deviceId, { zoneId: zId, historyEntry: histEntry });
    showToast(`${zId} is now Available (Vacant).`);
  };

  const handleAssignDistricts = async (telecallerId: string, telecallerName: string, districtIds: string[]) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const now = new Date().toISOString().slice(0, 10);
    const newAssignments = districtIds.map((dId) => {
      const d = districts.find((x) => x.id === dId);
      return {
        districtId: dId,
        districtName: d?.name || dId,
        stateId: d?.stateId || '',
        telecallerId,
        telecallerName,
        assignedAt: now,
      };
    });

    updateDb((prev) => {
      const filtered = prev.assignments.filter((a) => !districtIds.includes(a.districtId));
      return {
        ...prev,
        assignments: [...filtered, ...newAssignments],
        zones: prev.zones.map((z) =>
          districtIds.includes(z.districtId) ? { ...z, managedBy: telecallerName } : z
        ),
      };
    });

    await pushToGoogleSheets('assignDistricts', currentUser.role, deviceId, { assignments: newAssignments });
    showToast(`Assigned ${districtIds.length} districts to ${telecallerName}.`);
  };

  // Show Login Gate if not signed in or device revoked/pending
  if (!currentUser || !isDeviceStillApproved) {
    return (
      <LoginGate
        deviceId={deviceId}
        deviceLabel={deviceLabel}
        users={db.users}
        devices={db.devices}
        onLoginSuccess={(u) => {
          updateDb((prev) => {
            const hasDev = prev.devices.some((d) => d.deviceId === deviceId && d.userId === u.id && d.status === 'approved');
            if (hasDev) return prev;
            const others = prev.devices.filter((d) => !(d.deviceId === deviceId && d.userId === u.id));
            return {
              ...prev,
              devices: [
                ...others,
                {
                  deviceId,
                  userId: u.id,
                  userName: u.name,
                  role: u.role,
                  deviceLabel,
                  status: 'approved',
                  requestedAt: new Date().toISOString().slice(0, 10),
                  approvedAt: new Date().toISOString().slice(0, 10),
                },
              ],
            };
          });
          setCurrentUser(u);
          saveSessionUser(u);
        }}
        onRegisterPendingDevice={(u) => {
          updateDb((prev) => {
            if (prev.devices.some((d) => d.deviceId === deviceId && d.userId === u.id)) return prev;
            return {
              ...prev,
              devices: [
                ...prev.devices,
                {
                  deviceId,
                  userId: u.id,
                  userName: u.name,
                  role: u.role,
                  deviceLabel,
                  status: 'pending',
                  requestedAt: new Date().toISOString().slice(0, 10),
                },
              ],
            };
          });
        }}
        onResetSuperAdminPassword={async (userId, newPassword) => {
          let updatedUser: UserAccount | null = null;
          updateDb((prev) => ({
            ...prev,
            users: prev.users.map((u) => {
              if (u.id === userId && u.role === 'super_admin') {
                updatedUser = { ...u, password: newPassword };
                return updatedUser;
              }
              return u;
            }),
          }));
          if (updatedUser) {
            await pushToGoogleSheets('saveUser', 'super_admin', deviceId, updatedUser);
          }
        }}
      />
    );
  }

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950 select-none">
      {/* MAIN WORKSPACE: EITHER 3D MAP OR EASY FULL-SCREEN DASHBOARD & DATA ENTRY */}
      {viewMode === 'map' ? (
        <IndiaMap3D
          theme={theme}
          level={level}
          states={states}
          districts={districts}
          assignments={db.assignments}
          computedZones={computedZones}
          selectedState={selectedState}
          selectedDistrict={selectedDistrict}
          selectedZone={selectedZone}
          selectedCity={selectedCity}
          selectedPincode={selectedPincode}
          filterStatus={filterStatus}
          whitespaceMode={whitespaceMode}
          myAssignedOnly={myAssignedOnly}
          showPlaceLabels={showPlaceLabels}
          currentUserName={currentUser.name}
          cityBuilderMode={cityBuilderMode}
          selectedBuilderCityIds={selectedBuilderCityIds}
          onToggleBuilderCity={(cId) =>
            setSelectedBuilderCityIds((prev) =>
              prev.includes(cId) ? prev.filter((x) => x !== cId) : [...prev, cId]
            )
          }
          onSelectState={handleSelectState}
          onSelectDistrict={handleSelectDistrict}
          onSelectZone={handleSelectZone}
          onSelectCity={handleSelectCity}
          onSelectPincode={handleSelectPincode}
        />
      ) : (
        <DashboardView
          role={currentUser.role}
          currentUserName={currentUser.name}
          currentDeviceId={deviceId}
          users={db.users}
          devices={db.devices}
          states={states}
          districts={districts}
          assignments={db.assignments}
          computedZones={computedZones}
          orders={db.orders || []}
          onSaveOrder={handleSaveOrder}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onDeleteOrder={handleDeleteOrder}
          onJumpToZoneOnMap={(cz) => {
            setViewMode('map');
            handleSelectZone(cz.zone.id);
          }}
          onJumpToDistrictOnMap={(d) => {
            setViewMode('map');
            handleSelectDistrict(d.id);
          }}
          onOpenZoneTerritory={(z) => setTerritoryZone(z)}
          onOpenZoneStudio={(d) => setStudioDistrict(d)}
          onOpenPoster={(d) => setPosterDistrict(d)}
          onOpenQuickAdd={() => setQuickAddOpen(true)}
          onOpenDistributorModal={(z, mode) => setDistModalState({ zone: z, mode })}
          onRemoveDistributor={handleRemoveDistributor}
          onAutoSuggestZones={handleAutoSuggestZones}
          onRenameZone={handleRenameZone}
          onUpdateZoneConfig={handleUpdateZoneConfig}
          onDeleteZoneById={handleDeleteZoneById}
          onAssignDistricts={handleAssignDistricts}
          onUnassignDistrict={handleUnassignDistrict}
          onApproveDevice={async (devId, uId) => {
            updateDb((prev) => ({
              ...prev,
              devices: prev.devices.map((d) =>
                d.deviceId === devId && (!uId || d.userId === uId)
                  ? { ...d, status: 'approved', approvedAt: new Date().toISOString().slice(0, 10) }
                  : d
              ),
            }));
            const res = await pushToGoogleSheets('approveDevice', currentUser.role, deviceId, {
              deviceId: devId,
              userId: uId,
            });
            if (!res.ok) {
              showToast(`Approved locally. Google Sheet warning: ${res.error}`);
            } else {
              showToast(`Device ${devId} approved!`);
            }
          }}
          onRevokeDevice={async (devId, uId) => {
            updateDb((prev) => ({
              ...prev,
              devices: prev.devices.map((d) =>
                d.deviceId === devId && (!uId || d.userId === uId) ? { ...d, status: 'revoked' } : d
              ),
            }));
            const res = await pushToGoogleSheets('revokeDevice', currentUser.role, deviceId, {
              deviceId: devId,
              userId: uId,
            });
            if (!res.ok) {
              showToast(`Revoked locally. Google Sheet warning: ${res.error}`);
            } else {
              showToast(`Device ${devId} revoked.`);
            }
          }}
          onAddUser={async (u) => {
            updateDb((prev) => ({ ...prev, users: [...prev.users, u] }));
            await pushToGoogleSheets('saveUser', currentUser.role, deviceId, u);
            showToast(`Created user ${u.name} (${u.role}).`);
          }}
          onUpdateUser={handleUpdateUser}
          onSyncSheets={async (url) => {
            const res = await syncFromGoogleSheets(url);
            if (res.ok) {
              updateDb((prev) => ({
                users: res.users?.length ? res.users : prev.users,
                devices: res.devices?.length ? res.devices : prev.devices,
                assignments: res.assignments?.length ? res.assignments : prev.assignments,
                zones: res.zones?.length ? res.zones : prev.zones,
                orders: res.orders?.length ? res.orders : prev.orders,
              }));
              showToast('Synced live with Google Sheets!');
            } else {
              showToast(`Sync error: ${res.error}`);
            }
          }}
          onSeedStarterZones={async () => {
            if (!currentUser || currentUser.role === 'telecaller') return;
            for (const z of db.zones) {
              await pushToGoogleSheets('saveZone', currentUser.role, deviceId, z);
              if (z.distributor && z.activeOrder) {
                await pushToGoogleSheets('saveDistributorAndOrder', currentUser.role, deviceId, {
                  zoneId: z.id,
                  distributor: z.distributor,
                  order: z.activeOrder,
                });
              }
            }
            await pushToGoogleSheets('assignDistricts', currentUser.role, deviceId, { assignments: db.assignments });
            showToast(`Uploaded ${db.zones.length} Zones & Assignments to Google Sheets!`);
          }}
          onResetAllTestData={async () => {
            if (!currentUser || currentUser.role !== 'super_admin') return;
            const freshDb = resetLocalToSeedDb(db.devices);
            setDb(freshDb);
            setStateId(null);
            setDistrictId(null);
            setZoneId(null);
            setCityId(null);
            setPincodeCode(null);
            setLevel('india');
            const res = await pushToGoogleSheets('resetTestDatabase', currentUser.role, deviceId, {
              users: freshDb.users,
              assignments: freshDb.assignments,
              zones: freshDb.zones,
              devices: freshDb.devices,
            });
            if (!res.ok) {
              showToast(`Clean production data loaded locally. Sheets warning: ${res.error}`);
            } else {
              showToast(`All old zones, orders & assignments cleared! Fresh clean production data synced.`);
            }
          }}
        />
      )}

      {/* FLOATING HUD 1: TOP BAR (Slim 1-Row on Mobile + Search Toggle) */}
      <header className="fixed top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left: Brand & Mode Switcher */}
        <div className="pointer-events-auto flex items-center gap-1.5 hud-glass rounded-2xl px-2 py-1 flex-1 sm:flex-initial justify-between sm:justify-start">
          <button onClick={() => { setViewMode('map'); handleResetIndia(); }} className="flex items-center gap-2 pr-1 cursor-pointer">
            <img src="./gazi-logo.jpg" alt="Gazi Wellness Pvt Ltd" className="w-7 h-7 rounded-full object-cover border border-emerald-500/40" />
            <span className="text-xs font-extrabold text-white hidden md:inline">Gazi Wellness Pvt. Ltd.</span>
          </button>
          <div className="flex items-center bg-slate-950/70 rounded-xl p-0.5 border border-white/10 text-[11px] sm:text-xs">
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition ${
                viewMode === 'map' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Map</span>
            </button>
            <button
              onClick={() => setViewMode('dashboard')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition ${
                viewMode === 'dashboard' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Manage</span>
            </button>
          </div>
          <div className="flex items-center gap-0.5 sm:hidden">
            <InstallAppButton compact />
            {viewMode === 'map' && (
              <button
                onClick={() => setMobileSearchOpen((v) => !v)}
                aria-label="Toggle Search"
                className={`p-2 rounded-xl transition cursor-pointer ${mobileSearchOpen ? 'bg-emerald-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'}`}
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => {
                setCurrentUser(null);
                saveSessionUser(null);
              }}
              aria-label="Sign out"
              className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center: Spotlight Search & Clickable Breadcrumb (Collapsible on mobile so full map shows!) */}
        {viewMode === 'map' && (
          <div className={`pointer-events-auto w-full sm:flex-1 sm:max-w-xl sm:min-w-[230px] space-y-1.5 order-3 sm:order-2 ${mobileSearchOpen ? 'block' : 'hidden sm:block'}`}>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search State, District, Zone ID (KA-MYS-Z01), City, Pincode..."
              className="w-full hud-glass rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-12 hud-glass rounded-2xl overflow-hidden max-h-72 overflow-y-auto thin-scroll z-40">
                {searchResults.map((hit, i) => (
                  <button
                    key={`${hit.type}-${hit.title}-${i}`}
                    onClick={() => {
                      setSearchQuery('');
                      setMobileSearchOpen(false);
                      if (hit.type === 'state') handleSelectState(hit.stateId);
                      else if (hit.type === 'district' && hit.districtId) handleSelectDistrict(hit.districtId);
                      else if (hit.type === 'zone' && hit.zoneId) handleSelectZone(hit.zoneId);
                      else if (hit.type === 'city' && hit.cityId) {
                        setStateId(hit.stateId);
                        setDistrictId(hit.districtId || null);
                        setZoneId(hit.zoneId || null);
                        setCityId(hit.cityId);
                        setPincodeCode(null);
                        setLevel('city');
                        setInspectorOpen(false);
                      } else if (hit.type === 'pincode' && hit.cityId && hit.pincode) {
                        setStateId(hit.stateId);
                        setDistrictId(hit.districtId || null);
                        setZoneId(hit.zoneId || null);
                        setCityId(hit.cityId);
                        setPincodeCode(hit.pincode);
                        setLevel('pincode');
                        setInspectorOpen(true);
                      }
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-white/10 border-b border-white/10 last:border-0 flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{hit.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{hit.subtitle}</div>
                    </div>
                    {hit.status && (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${STATUS_COLORS[hit.status].badgeClass}`}>
                        {STATUS_COLORS[hit.status].short}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Breadcrumb + Back */}
          <div className="flex items-center gap-1.5 flex-wrap px-1">
            {level !== 'india' && (
              <button
                onClick={handleBack}
                className="hud-glass rounded-full px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/10 flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" /> Back
              </button>
            )}
            <div className="hud-glass rounded-full px-3 py-1 text-[11px] flex items-center gap-1 text-slate-300">
              <button onClick={handleResetIndia} className={`hover:text-white cursor-pointer ${level === 'india' ? 'text-emerald-400 font-bold' : ''}`}>
                India ({formatLakhs(catalog?.india.population || 0)} · {formatIN(catalog?.india.areaKm2 || 3287263)} km²)
              </button>
              {selectedState && (
                <>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                  <button onClick={() => handleSelectState(selectedState.id)} className={`hover:text-white cursor-pointer ${level === 'state' ? 'text-emerald-400 font-bold' : ''}`}>
                    {selectedState.name}
                  </button>
                </>
              )}
              {selectedDistrict && (
                <>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                  <button onClick={() => handleSelectDistrict(selectedDistrict.id)} className={`hover:text-white cursor-pointer ${level === 'district' ? 'text-emerald-400 font-bold' : ''}`}>
                    {selectedDistrict.name}
                  </button>
                </>
              )}
              {selectedZone && (
                <>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                  <button onClick={() => handleSelectZone(selectedZone.zone.id)} className={`hover:text-white font-mono cursor-pointer ${level === 'zone' ? 'text-emerald-400 font-bold' : ''}`}>
                    {selectedZone.zone.id}
                  </button>
                </>
              )}
              {selectedCity && (
                <>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                  <span className="text-emerald-400 font-bold">{selectedCity.name}</span>
                </>
              )}
              {selectedPincode && (
                <>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                  <span className="text-sky-400 font-mono font-bold">{selectedPincode.code}</span>
                </>
              )}
            </div>
            {selectedDistrict && (
              <div className="hud-glass rounded-full px-3 py-1 text-[11px] flex items-center gap-1.5 border border-emerald-400/40 bg-emerald-950/75">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-slate-300 hidden sm:inline">District Telecaller:</span>
                {currentUser.role === 'super_admin' || currentUser.role === 'admin' ? (
                  <select
                    value={assignedTelecaller}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'Unassigned') {
                        handleUnassignDistrict(selectedDistrict.id);
                      } else {
                        const tcUser = db.users.find((u) => u.name === val);
                        if (tcUser) handleAssignDistricts(tcUser.id, tcUser.name, [selectedDistrict.id]);
                      }
                    }}
                    title="Assign Entire District to Telecaller"
                    className="bg-transparent font-extrabold text-emerald-300 cursor-pointer focus:outline-none"
                  >
                    <option value="Unassigned" className="bg-slate-900 text-slate-300">Unassigned</option>
                    {db.users
                      .filter((u) => u.role === 'telecaller')
                      .map((t) => (
                        <option key={t.id} value={t.name} className="bg-slate-900 text-white">
                          {t.name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <span className="font-extrabold text-emerald-300">{assignedTelecaller}</span>
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Right: Role Pill + My Zones + Install App + Sign Out (Desktop) */}
        <div className="hidden sm:flex pointer-events-auto items-center gap-2 hud-glass rounded-2xl px-3 py-1.5 text-xs order-2 sm:order-3">
          <InstallAppButton />
          {currentUser.role === 'telecaller' && (
            <button
              onClick={() => setMyAssignedOnly((v) => !v)}
              className={`px-2.5 py-1 rounded-xl font-bold flex items-center gap-1 transition cursor-pointer ${
                myAssignedOnly ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> My Zones
            </button>
          )}
          <div className="text-right hidden md:block">
            <div className="font-bold text-white leading-tight">{currentUser.name}</div>
            <div className="text-[10px] text-emerald-400 uppercase font-semibold leading-tight">
              {currentUser.role === 'telecaller' ? 'Telecaller (View-Only)' : currentUser.role.replace('_', ' ')}
            </div>
          </div>
          <button
            onClick={() => {
              setCurrentUser(null);
              saveSessionUser(null);
            }}
            aria-label="Sign out"
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MOBILE BACK BUTTON WHEN DRILLED IN (Always accessible on 1-tap!) */}
      {viewMode === 'map' && level !== 'india' && (
        <div className="sm:hidden fixed top-14 left-2.5 z-20 flex items-center gap-1.5">
          <button
            onClick={handleBack}
            className="hud-glass rounded-full px-3 py-1.5 text-xs font-bold text-white flex items-center gap-1 cursor-pointer shadow-lg"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <span className="hud-glass rounded-full px-3 py-1.5 text-[11px] font-bold text-emerald-300 truncate max-w-[210px]">
            {selectedPincode?.code || selectedCity?.name || selectedZone?.zone.id || selectedDistrict?.name || selectedState?.name}
          </span>
        </div>
      )}

      {/* DISTRICT TALUKAS STRIP: SHOWS ALL TALUKAS UNDER SELECTED DISTRICT ON MAP */}
      {viewMode === 'map' && level === 'district' && selectedDistrict && !cityBuilderMode && !inspectorOpen && (
        <div className="fixed bottom-16 left-2.5 right-14 sm:right-4 sm:max-w-4xl z-20 hud-glass rounded-2xl px-3 py-2 text-xs border border-white/15">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="font-extrabold text-white truncate">
              {selectedDistrict.name} · All Talukas ({selectedDistrict.cities.length})
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer shrink-0"
            >
              Inspect Details →
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
            {selectedDistrict.cities.map((taluka) => {
              const covering = districtZones.find((cz) => isCityDuplicateOrCovered(taluka, cz.zone.cities));
              const pillCls = covering
                ? STATUS_COLORS[covering.status].pillClass
                : 'bg-slate-800/80 text-slate-100 border-white/15 hover:bg-slate-700';
              return (
                <button
                  type="button"
                  key={taluka.id}
                  onClick={() => handleSelectCity(taluka.id)}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition ${pillCls}`}
                >
                  <span>{taluka.name}</span>
                  <span className="text-[10px] opacity-75">{formatLakhs(taluka.population)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CITY BUILDER BAR WHEN TAPPING CITIES TO MERGE INTO A ZONE */}
      {viewMode === 'map' && level === 'district' && selectedDistrict && cityBuilderMode && (
        <div className="fixed bottom-16 left-2.5 right-14 sm:right-auto sm:max-w-lg z-20 hud-glass rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs border border-emerald-400/50">
          <div>
            <div className="font-bold text-emerald-300">Tap Cities on Map to Group into 1 Zone</div>
            <div className="text-slate-300">
              {selectedBuilderCityIds.length} selected · Combined Pop:{' '}
              <b className="text-white">
                {formatLakhs(
                  selectedBuilderCityIds.reduce((sum, id) => {
                    const c = selectedDistrict.cities.find((x) => x.id === id);
                    return sum + (c?.population || 0);
                  }, 0)
                )}
              </b>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setCityBuilderMode(false);
                setSelectedBuilderCityIds([]);
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 text-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              disabled={selectedBuilderCityIds.length === 0}
              onClick={handleSaveCitiesAsZone}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-extrabold cursor-pointer"
            >
              Save Zone
            </button>
          </div>
        </div>
      )}

      {/* CITY VIEW BAR: TELLS CALLER EXACT ZONE & ALL TALUKAS COVERED + APPOINT */}
      {viewMode === 'map' && level === 'city' && selectedCity && selectedDistrict && !inspectorOpen && (() => {
        const coveringZones = districtZones.filter(
          (cz) =>
            cz.zone.cityIds.includes(selectedCity.id) ||
            isCityDuplicateOrCovered(selectedCity, cz.zone.cities)
        );
        const primary = coveringZones[0] || null;
        return (
          <div className="fixed bottom-16 left-2.5 right-14 sm:right-auto sm:max-w-2xl z-20 hud-glass rounded-2xl px-3.5 py-2.5 space-y-2 text-xs border border-white/15">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-white text-sm">{selectedCity.name}</span>
                  <span className="text-[11px] text-slate-300">
                    Pop: <b className="text-emerald-300">{formatLakhs(selectedCity.population)}</b> · {selectedCity.areaKm2} km² · {selectedCity.pincodes.length} Pins
                  </span>
                </div>
                {primary ? (
                  <div className="mt-1 space-y-0.5">
                    <div className="text-[11px] text-emerald-300 font-bold">
                      Falls in: <span className="text-white">{primary.zone.name}</span> ({primary.zone.id})
                      {coveringZones.length > 1 ? ` + ${coveringZones.length - 1} more` : ''}
                    </div>
                    <div className="text-[11px] text-sky-200">
                      <b>All Cities in this Zone ({primary.zone.cities.length}):</b>{' '}
                      {primary.zone.cities.map((c) => c.name).join(', ')}
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                    Not assigned to any Zone yet — Open Territory!
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {primary && (
                  <button
                    onClick={() => setTerritoryZone(primary)}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Area Sheet</span>
                  </button>
                )}
                {(currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
                  <>
                    {primary && (
                      <button
                        onClick={() =>
                          setDistModalState({
                            zone: primary,
                            mode: primary.zone.distributor ? 'reorder' : 'appoint',
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold cursor-pointer"
                      >
                        {primary.zone.distributor ? 'Reorder' : 'Appoint'}
                      </button>
                    )}
                    {selectedDistrict && (
                      <button
                        onClick={() => setStudioDistrict(selectedDistrict)}
                        className="px-3 py-1.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold cursor-pointer"
                      >
                        Zone Studio
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* COMPACT ZONE DISTRIBUTOR BANNER WHEN INSIDE A ZONE (Never blocks map!) */}
      {viewMode === 'map' && level === 'zone' && selectedZone && !inspectorOpen && (
        <div className="fixed bottom-16 left-2.5 right-14 sm:right-auto sm:max-w-lg z-20 hud-glass rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs border border-white/15">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-white">{selectedZone.zone.id}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${STATUS_COLORS[selectedZone.status].badgeClass}`}>
                {selectedZone.zone.distributor ? `${selectedZone.daysLeft}d left` : 'AVAILABLE'}
              </span>
            </div>
            <div className="font-bold text-white truncate mt-0.5">
              {selectedZone.zone.distributor
                ? `${selectedZone.zone.distributor.firmName} · ${formatIN(selectedZone.zone.activeOrder?.packets || 0)} pkts`
                : `${selectedZone.zone.name} (Vacant)`}
            </div>
            <div className="text-[11px] text-slate-300">
              Managed By: <b>{selectedZone.zone.managedBy}</b> · Pop: {formatLakhs(selectedZone.zone.population)}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setTerritoryZone(selectedZone)}
              className="px-2.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Area Sheet</span>
            </button>
            {(currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
              <button
                onClick={() =>
                  setDistModalState({
                    zone: selectedZone,
                    mode: selectedZone.zone.distributor ? 'reorder' : 'appoint',
                  })
                }
                className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold shrink-0 cursor-pointer"
              >
                {selectedZone.zone.distributor ? 'Reorder' : 'Appoint'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* FLOATING HUD 2: BOTTOM-LEFT STATUS DOCK (Only on 3D Map) */}
      {viewMode === 'map' && (
      <>
      <div className="fixed bottom-3 left-2.5 right-14 sm:right-auto z-20 flex items-center gap-1.5 overflow-x-auto thin-scroll">
        <div className="hud-glass rounded-2xl p-1 sm:p-1.5 flex items-center gap-1 text-xs shrink-0">
          {(['green', 'orange', 'red', 'available', 'plain'] as ZoneStatus[]).map((k) => {
            const m = STATUS_COLORS[k];
            const active = filterStatus === k;
            return (
              <button
                key={k}
                onClick={() => setFilterStatus((prev) => (prev === k ? 'all' : k))}
                className={`px-2.5 py-1.5 rounded-xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  active ? 'ring-2 ring-white ' + m.pillClass : m.pillClass + ' opacity-90 hover:opacity-100'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${k === 'red' ? 'pulse-red-dot' : ''}`} style={{ background: m.hex }} />
                <span>{summaryCounts[k]}</span>
                <span className="hidden sm:inline">{m.short}</span>
              </button>
            );
          })}
          {filterStatus !== 'all' && (
            <button
              onClick={() => setFilterStatus('all')}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 text-white font-semibold hover:bg-white/20 cursor-pointer"
            >
              All
            </button>
          )}
        </div>

        {/* Expert Whitespace Untapped Market Heatmap Toggle */}
        <button
          onClick={() => setWhitespaceMode((v) => !v)}
          className={`hud-glass rounded-2xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
            whitespaceMode ? 'ring-2 ring-amber-400 text-amber-300' : 'text-slate-200 hover:text-white'
          }`}
        >
          <Flame className="w-4 h-4 text-amber-400" />
          <span className="hidden sm:inline">Untapped Market</span>
        </button>

        {/* District-Level City-to-Zone Builders directly on Map */}
        {level === 'district' && selectedDistrict && (currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
          <>
            <button
              onClick={() => {
                setCityBuilderMode((v) => !v);
                setSelectedBuilderCityIds([]);
              }}
              className={`rounded-2xl px-3 py-2 text-xs font-extrabold flex items-center gap-1.5 shadow-lg cursor-pointer shrink-0 ${
                cityBuilderMode ? 'bg-amber-400 text-slate-950' : 'bg-emerald-500 text-slate-950'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{cityBuilderMode ? 'Picking Cities...' : 'Tap Cities → Zone'}</span>
            </button>
            <button
              onClick={() => handleAutoSuggestZones(selectedDistrict, 600000)}
              className="rounded-2xl px-3 py-2 text-xs font-extrabold flex items-center gap-1 bg-sky-400 text-slate-950 shadow-lg cursor-pointer shrink-0"
            >
              <span>Auto ({getRecommendedZoneCount(selectedDistrict)}Z)</span>
            </button>
            <button
              onClick={() => setStudioDistrict(selectedDistrict)}
              className="rounded-2xl px-3 py-2 text-xs font-extrabold flex items-center gap-1 bg-indigo-400 text-slate-950 shadow-lg cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Zone Studio</span>
            </button>
          </>
        )}

        {level === 'district' && selectedDistrict && districtZones.length > 0 && (
          <button
            onClick={() => setPosterDistrict(selectedDistrict)}
            className="rounded-2xl px-3 py-2 text-xs font-extrabold flex items-center gap-1.5 bg-amber-400 text-slate-950 shadow-lg cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Poster PNG</span>
          </button>
        )}

        {/* Contextual Details / Quick Edit Pill when drilled in */}
        {level !== 'india' && (
          <button
            onClick={() => setInspectorOpen((v) => !v)}
            className="hud-glass rounded-2xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 text-emerald-300 border border-emerald-500/40 cursor-pointer shrink-0"
          >
            <Info className="w-4 h-4" />
            <span>{inspectorOpen ? 'Hide Details' : 'Details / Actions'}</span>
          </button>
        )}

        {(currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
          <button
            onClick={() => setQuickAddOpen(true)}
            className="rounded-2xl px-3 py-2 text-xs font-extrabold flex items-center gap-1 bg-emerald-500 text-slate-950 shadow-lg cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Quick Add</span>
          </button>
        )}
      </div>

      {/* FLOATING HUD 3: BOTTOM-RIGHT MAP STYLE SWITCHER */}
      <div className="fixed bottom-28 right-3 z-20 hud-glass rounded-2xl p-1 flex flex-col gap-1 text-[11px]">
        {([
          { id: 'satellite', label: '3D Satellite', icon: Compass },
          { id: 'dark', label: 'Night Ops', icon: Sparkles },
          { id: 'terrain', label: 'Streets', icon: Layers },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTheme(item.id)}
              title={item.label}
              className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 font-semibold transition cursor-pointer ${
                active ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setShowPlaceLabels((v) => !v)}
          title="Show Google Roads, Towns & Villages"
          className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 font-semibold transition cursor-pointer border-t border-white/10 mt-0.5 ${
            showPlaceLabels ? 'bg-sky-400/20 text-sky-300' : 'text-slate-400 hover:bg-white/10'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Villages {showPlaceLabels ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      {/* FLOATING SLIDE-OVER INSPECTOR (Only visible when inspecting a State/District/Zone/City/Pincode!) */}
      <SlideInspector
        open={inspectorOpen}
        level={level}
        role={currentUser.role}
        selectedState={selectedState}
        selectedDistrict={selectedDistrict}
        selectedZone={selectedZone}
        selectedCity={selectedCity}
        selectedPincode={selectedPincode}
        stateDistricts={stateDistricts}
        districtZones={districtZones}
        assignedTelecaller={assignedTelecaller}
        telecallers={db.users.filter((u) => u.role === 'telecaller')}
        onAssignDistrictTelecaller={(dId, tc) => {
          if (!tc) handleUnassignDistrict(dId);
          else handleAssignDistricts(tc.id, tc.name, [dId]);
        }}
        onClose={() => setInspectorOpen(false)}
        onSelectDistrict={handleSelectDistrict}
        onSelectZone={handleSelectZone}
        onSelectCity={handleSelectCity}
        onSelectPincode={handleSelectPincode}
        onAutoSuggestZones={handleAutoSuggestZones}
        onCreateZoneFromCities={handleCreateZoneFromCitiesList}
        onAddCityToZone={handleAddCityToZone}
        onRemoveCityFromZone={handleRemoveCityFromZone}
        onMoveCityBetweenZones={handleMoveCityBetweenZones}
        onDeleteZone={handleDeleteZone}
        onRenameZone={handleRenameZone}
        onOpenDistributorModal={(z, mode) => setDistModalState({ zone: z, mode })}
        onRemoveDistributor={handleRemoveDistributor}
        onOpenPoster={(d) => setPosterDistrict(d)}
        onOpenZoneTerritory={(z) => setTerritoryZone(z)}
        onOpenZoneStudio={(d) => setStudioDistrict(d)}
      />
      </>
      )}

      {/* MODALS */}
      {distModalState && (
        <DistributorModal
          zone={distModalState.zone}
          allZones={computedZones}
          mode={distModalState.mode}
          telecallers={db.users.filter((u) => u.role === 'telecaller')}
          onClose={() => setDistModalState(null)}
          onSave={handleSaveDistributor}
        />
      )}

      {quickAddOpen && (
        <QuickAddDistributorModal
          states={states}
          districts={districts}
          zones={computedZones}
          telecallers={db.users.filter((u) => u.role === 'telecaller')}
          onClose={() => setQuickAddOpen(false)}
          onAutoCreateDistrictZones={(d) => handleAutoSuggestZones(d, 600000)}
          onSave={(form) => {
            setQuickAddOpen(false);
            handleSaveDistributor(form);
          }}
        />
      )}

      {posterDistrict && (
        <PosterModal
          district={posterDistrict}
          stateSlug={(states.find((s) => s.id === posterDistrict.stateId) as any)?.slug}
          zones={computedZones.filter((c) => c.zone.districtId === posterDistrict.id)}
          onClose={() => setPosterDistrict(null)}
        />
      )}

      {territoryZone && (() => {
        const tzDist = districts.find((d) => d.id === territoryZone.zone.districtId) || null;
        const firmLower = (territoryZone.zone.distributor?.firmName || '').trim().toLowerCase();
        const panUpper = (territoryZone.zone.distributor?.panNumber || '').trim().toUpperCase();
        const matchedAllotted =
          territoryAllottedZones && territoryAllottedZones.length > 0
            ? territoryAllottedZones
            : firmLower
              ? computedZones.filter(
                  (c) =>
                    c.zone.distributor &&
                    (c.zone.distributor.firmName.trim().toLowerCase() === firmLower ||
                      (panUpper && (c.zone.distributor.panNumber || '').trim().toUpperCase() === panUpper))
                )
              : [territoryZone];
        return (
          <ZoneTerritoryModal
            computedZone={territoryZone}
            allottedZones={matchedAllotted}
            district={tzDist}
            districtZones={computedZones.filter((c) => c.zone.districtId === territoryZone.zone.districtId)}
            stateSlug={(states.find((s) => s.id === territoryZone.zone.stateId) as any)?.slug}
            onClose={() => {
              setTerritoryZone(null);
              setTerritoryAllottedZones(null);
            }}
          />
        );
      })()}

      {studioDistrict && (
        <ZoneStudioModal
          district={studioDistrict}
          stateSlug={(states.find((s) => s.id === studioDistrict.stateId) as any)?.slug}
          initialZones={db.zones.filter((z) => z.districtId === studioDistrict.id)}
          telecallers={db.users.filter((u) => u.role === 'telecaller')}
          defaultTelecaller={
            db.assignments.find((a) => a.districtId === studioDistrict.id)?.telecallerName || 'Unassigned'
          }
          onClose={() => setStudioDistrict(null)}
          onSaveDistrictZones={handlePublishDistrictZones}
        />
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 hud-glass rounded-full px-4 py-2 text-xs font-bold text-emerald-300 border border-emerald-500/40 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
