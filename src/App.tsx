import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  FileText,
  TrendingUp,
  Globe,
  Info,
  Layers,
  LogOut,
  Plus,
  Search,
  Map as MapIcon,
  UserCheck,
} from 'lucide-react';
import { IndiaMap3D } from './components/IndiaMap3D';
import { DashboardView } from './components/DashboardView';
import { SlideInspector } from './components/SlideInspector';
import { ZoneStudioModal } from './components/ZoneStudioModal';
import { InstallAppButton } from './components/InstallAppWidget';
import { BottomNav, roleLabel, TopNav, type Section } from './components/SectionNav';
import { TodayView } from './components/TodayView';
import {
  DistributorModal,
  LoginGate,
  PosterModal,
  QuickAddDistributorModal,
  ZoneTerritoryModal,
} from './components/Modals';
import {
  discardPendingWrites,
  flushPendingWrites,
  getPendingWrites,
  getUnsavedKeys,
  saveToSheet,
  subscribePendingWrites,
} from './services/pendingWrites';
import {
  getSavedSessionUser,
  fetchAccess,
  getSheetApiVersion,
  getSheetsApiUrl,
  isSameSale,
  loadLocalDb,
  mergeSyncedDb,
  pickActiveOrder,
  pushToGoogleSheets,
  resetLocalToSeedDb,
  saveLocalDb,
  saveSessionUser,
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
import { limitToUser } from './utils/telecallerScope';
import {
  applyDistrictOwners,
  applySharedZones,
  autoSuggestZonesForDistrict,
  DEFAULT_ZONE_TARGET_POP,
  districtPopLabel,
  isJoinedDistrict,
  refreshZonePopulations,
  buildZoneFromCities,
  computeZoneMetrics,
  findDroppedDistributors,
  detectDeviceLabel,
  formatIN,
  formatLakhs,
  getOrCreateDeviceId,
  getRecommendedZoneCount,
  isCityDuplicateOrCovered,
  makeIdStamp,
  normalizePhone,
  preserveDistributorsOnRegroup,
  rebalanceDistrictZonePolygons,
  recalcZoneTotals,
  splitCityIntoZones,
  baseCityId,
  thinRing,
  MAP_STATUS_COLORS,
  STATUS_COLORS,
  validityLabel,
  todayISO,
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
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const [db, setDb] = useState<AppDbState>(() => loadLocalDb());
  const [sessionUser, setSessionUser] = useState<UserAccount | null>(() => getSavedSessionUser());
  // Name and role come from the Sheet's present list, not from the day this person signed in
  const currentUser = useMemo<UserAccount | null>(() => {
    const now = sessionUser && db.users.find((u) => u.id === sessionUser.id);
    return now ? { ...sessionUser, name: now.name, username: now.username, role: now.role, active: now.active } : sessionUser;
  }, [sessionUser, db.users]);
  const [loginNotice, setLoginNotice] = useState('');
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
  const [section, setSection] = useState<Section>('today');
  const viewMode: 'map' | 'dashboard' = section === 'map' ? 'map' : 'dashboard';
  // The next person on this device starts at Today, not in the last person's section
  const handleSignOut = () => {
    setSessionUser(null);
    saveSessionUser(null);
    setSection('today');
    handleResetIndia();
    setFilterStatus('all');
    setWhitespaceMode(false);
    setSearchQuery('');
    setMobileSearchOpen(false);
    setCityBuilderMode(false);
    setSelectedBuilderCityIds([]);
    setDistModalState(null);
    setQuickAddOpen(false);
    setPosterDistrict(null);
    setTerritoryZone(null);
    setTerritoryAllottedZones(null);
    setStudioDistrict(null);
  };
  const [filterStatus, setFilterStatus] = useState<ZoneStatus | 'all'>('all');
  const [whitespaceMode, setWhitespaceMode] = useState(false);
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

  const pendingWrites = useSyncExternalStore(subscribePendingWrites, getPendingWrites);
  const [retrying, setRetrying] = useState(false);

  // Sends queued edits, then loads the Sheet. Edits the Sheet does not have yet stay as they are here.
  // In the background an editor gets only the accounts and devices, so an open form or map is not disturbed.
  const syncNow = async (url: string, background = false): Promise<{ ok: boolean; error?: string }> => {
    lastSyncAt.current = Date.now();
    await flushPendingWrites();
    const startedAt = Date.now();
    const res = await syncFromGoogleSheets(url);
    if (!res.ok) return res;
    // Ignore old unmigrated Google Sheet if it still holds old demo users (no 'Osama')
    const sheetHasNewUsers = (res.users || []).some(
      (u) => u.username.trim().toLowerCase() === 'osama' && u.role === 'super_admin'
    );
    if (!sheetHasNewUsers) return { ok: false, error: 'This Google Sheet has no Super Admin account.' };
    if (background && res.unchanged) return { ok: true };
    setDb((prev) => {
      const merged = mergeSyncedDb(prev, res, getUnsavedKeys(startedAt));
      if (background && userRef.current?.role !== 'telecaller') {
        const next = { ...prev, users: merged.users, devices: merged.devices };
        saveLocalDb(next);
        return next;
      }
      // Populations are refreshed here, so the map is not drawn a second time for them
      const known = catalogRef.current?.districts;
      const next = known ? { ...merged, zones: refreshZonePopulations(merged.zones, known) } : merged;
      saveLocalDb(next);
      return next;
    });
    return { ok: true };
  };

  const handleRetryPending = async () => {
    setRetrying(true);
    await syncNow(getSheetsApiUrl());
    setRetrying(false);
    const left = getPendingWrites().length;
    showToast(left === 0 ? 'All changes are saved in the Google Sheet.' : `${left} changes are still not saved.`);
  };

  const handleDiscardPending = async () => {
    if (!window.confirm('Discard all unsaved changes and load the Google Sheet again? This cannot be undone.')) return;
    setRetrying(true);
    await discardPendingWrites();
    const res = await syncNow(getSheetsApiUrl());
    setRetrying(false);
    showToast(res.ok ? 'Unsaved changes discarded.' : `Could not load the Google Sheet: ${res.error}`);
  };

  const lastSyncAt = useRef(0);
  const userRef = useRef(currentUser);
  userRef.current = currentUser;
  const dbRef = useRef(db);
  dbRef.current = db;

  // An app left open asks again and again whether this device and account may still be used
  useEffect(() => {
    if (!sessionUser) return;
    let busy = false;
    const check = async (cameBack: boolean) => {
      if (busy || document.visibilityState !== 'visible' || !navigator.onLine) return;
      busy = true;
      try {
        const age = Date.now() - lastSyncAt.current;
        const access = await fetchAccess(sessionUser.id, deviceId);
        if (!access) {
          // The older Sheet script has no small answer, so the whole Sheet is loaded, but less often
          if (age > (cameBack ? 5 : 15) * 60_000) await syncNow(getSheetsApiUrl(), true);
          return;
        }
        // Only an approved device goes on. A row that is gone from the Sheet waits for approval like a new one.
        const status = access.status === 'approved' || access.status === 'revoked' ? access.status : 'pending';
        const isThis = (d: { deviceId: string; userId: string }) => d.deviceId === deviceId && d.userId === sessionUser.id;
        const local = dbRef.current;
        if (
          local.users.some((u) => u.id === sessionUser.id && u.active !== access.active) ||
          local.devices.some((d) => isThis(d) && d.status !== status)
        ) {
          updateDb((prev) => ({
            ...prev,
            users: prev.users.map((u) => (u.id === sessionUser.id ? { ...u, active: access.active } : u)),
            devices: prev.devices.map((d) => (isThis(d) ? { ...d, status } : d)),
          }));
        }
        if (!access.active || status !== 'approved') return;
        const known = dbRef.current.assignments.filter((a) => a.telecallerId === sessionUser.id).map((a) => a.districtId);
        const newDistricts =
          userRef.current?.role === 'telecaller' && [...known].sort().join() !== [...access.districts].sort().join();
        if (newDistricts || (cameBack && age > 30 * 60_000)) await syncNow(getSheetsApiUrl(), true);
      } finally {
        busy = false;
      }
    };
    const onReturn = () => void check(true);
    const timer = setInterval(() => void check(false), 60_000);
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('online', onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('online', onReturn);
    };
  }, [sessionUser, deviceId]);

  // A rejected device or a disabled account ends the session here, so the next visit starts with a new request
  const endedBecause = !sessionUser
    ? ''
    : db.users.some((u) => u.id === sessionUser.id && !u.active)
      ? 'Your account was disabled by the Super Admin.'
      : db.devices.some((d) => d.deviceId === deviceId && d.userId === sessionUser.id && d.status === 'revoked')
        ? 'The Super Admin rejected this device. Sign in to send a new request.'
        : '';
  useEffect(() => {
    if (!endedBecause) return;
    setLoginNotice(endedBecause);
    handleSignOut();
  }, [endedBecause]);

  // Load All-India Catalog JSON
  useEffect(() => {
    fetch('./data/india-catalog.json')
      .then((r) => r.json())
      .then((data: CatalogData) => setCatalog(data))
      .catch((err) => console.error('Failed to load india-catalog.json', err));

    const url = getSheetsApiUrl();
    if (url) void syncNow(url);

    const retryWhenOnline = () => void flushPendingWrites();
    window.addEventListener('online', retryWhenOnline);
    return () => window.removeEventListener('online', retryWhenOnline);
  }, []);

  // Re-verify device approval continuously if devices list updates
  const isDeviceStillApproved = useMemo(() => {
    if (!currentUser) return false;
    // A disabled account is signed out on every device, approved or not
    if (db.users.some((u) => u.id === currentUser.id && !u.active)) return false;
    const match = db.devices.find((d) => d.deviceId === deviceId && d.userId === currentUser.id);
    return match?.status === 'approved';
  }, [currentUser, db.devices, db.users, deviceId]);

  const allDistricts = useMemo(() => applySharedZones(catalog?.districts || [], db.zones), [catalog, db.zones]);

  // Zones saved with older population figures show the catalog's present ones
  useEffect(() => {
    if (!catalog || refreshZonePopulations(db.zones, catalog.districts) === db.zones) return;
    updateDb((prev) => ({ ...prev, zones: refreshZonePopulations(prev.zones, catalog.districts) }));
  }, [catalog, db.zones]);

  // Computed Zone Metrics across India
  const allComputedZones = useMemo(() => {
    const distPopMap = new Map(allDistricts.map((d) => [d.id, d.population]));
    return db.zones.map((z) => computeZoneMetrics(z, distPopMap.get(z.districtId) || z.population));
  }, [db.zones, allDistricts]);

  // Every screen below shows only this. `db` keeps the full lists, for saving and for the next person on this device.
  const visible = useMemo(
    () =>
      limitToUser(currentUser, {
        states: catalog?.states || [],
        districts: allDistricts,
        computedZones: allComputedZones,
        orders: db.orders || [],
        assignments: db.assignments,
        users: db.users,
      }),
    [currentUser, catalog, allDistricts, allComputedZones, db.orders, db.assignments, db.users]
  );
  const { states, districts, computedZones } = visible;
  const ownOnly = currentUser?.role === 'telecaller';
  const nothingAssigned = ownOnly && catalog !== null && districts.length === 0;
  // With districts in one state only, the map starts at that state
  const homeStateId = ownOnly && states.length === 1 ? states[0].id : null;
  useEffect(() => {
    if (homeStateId && level === 'india') handleSelectState(homeStateId);
  }, [homeStateId, level]);
  useEffect(() => {
    if (!ownOnly || !catalog) return;
    const gone =
      (districtId && !districts.some((d) => d.id === districtId)) || (stateId && !states.some((s) => s.id === stateId));
    if (gone) handleResetIndia();
  }, [ownOnly, catalog, districts, states, districtId, stateId]);

  // Live Status Counts for Bottom-Left Summary Dock
  const summaryCounts = useMemo(() => {
    const zonedDistrictIds = new Set(computedZones.map((c) => c.zone.districtId));
    return {
      green: computedZones.filter((c) => c.status === 'green').length,
      orange: computedZones.filter((c) => c.status === 'orange').length,
      red: computedZones.filter((c) => c.status === 'red').length,
      expired: computedZones.filter((c) => c.status === 'expired').length,
      available: computedZones.filter((c) => c.status === 'available').length,
      plain: districts.filter((d) => d.cities.length > 0 && !zonedDistrictIds.has(d.id)).length,
    };
  }, [computedZones, districts]);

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
    const explicit = visible.assignments.find((a) => a.districtId === selectedDistrict.id)?.telecallerName;
    if (explicit) return explicit;
    const zoneFallback = computedZones.find(
      ({ zone: z }) => z.districtId === selectedDistrict.id && z.managedBy && z.managedBy !== 'Unassigned'
    )?.zone.managedBy;
    return zoneFallback || 'Unassigned';
  }, [selectedDistrict, visible.assignments, computedZones]);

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
          ? `${cz.zone.distributor.firmName} (${validityLabel(cz)})`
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
          subtitle: `${d.stateName} · ${districtPopLabel(d)}`,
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
    if (!z || (ownOnly && !computedZones.some((c) => c.zone.id === id))) return;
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
      const updated = updater(prev);
      const next = { ...updated, zones: applyDistrictOwners(updated.zones, updated.assignments) };
      saveLocalDb(next);
      return next;
    });
  };

  /** Saves one edit to the Google Sheet and tells the user what really happened. */
  const save = async (action: string, payload: unknown, keys: string[], savedMessage: string): Promise<boolean> => {
    const res = await saveToSheet({
      action,
      payload,
      keys,
      actorRole: currentUser?.role || '',
      actorDeviceId: deviceId,
    });
    showToast(res.ok ? savedMessage : `Not saved in the Google Sheet: ${res.error}`);
    return res.ok;
  };

  const districtKey = (zone: ZoneRecord | undefined) => (zone ? [`d:${zone.districtId}`] : []);

  /** The Sheet row for a zone's distributor, linked to its current order. */
  const distributorRow = (zone: ZoneRecord) =>
    zone.distributor ? { ...zone.distributor, activeOrderId: zone.activeOrder?.id || '' } : undefined;

  /** The first Sheet script has no columns for these, and drops them without an error. */
  const oldScriptNote = (order: OrderRecord) =>
    getSheetApiVersion() < 2 && (order.panNumber || order.dispatchRef || (order.status || 'confirmed') !== 'confirmed' || order.orderType === 'renewal')
      ? ' PAN, order type, status and dispatch ref need the updated Sheet script.'
      : '';

  /** False (with a message) if the new zones would lose a distributor. */
  const keepsAllDistributors = (oldZones: ZoneRecord[], nextZones: ZoneRecord[]): boolean => {
    const dropped = findDroppedDistributors(oldZones, nextZones);
    if (dropped.length === 0) return true;
    showToast(
      `Stopped: ${dropped.map((z) => z.distributor!.firmName).join(', ')} would lose their zone. Remove the distributor first, or choose more zones.`
    );
    return false;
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
  const handlePublishDistrictZones = async (
    district: DistrictRecord,
    nextZones: ZoneRecord[],
    savedMessage = `Saved ${nextZones.length} zones in ${district.name}.`
  ): Promise<boolean> => {
    if (!currentUser || currentUser.role === 'telecaller') return false;
    if (nextZones.length > 0 && district.cities.length === 0 && district.sharedWith) {
      showToast(`${district.name} is already covered by the zones of ${district.sharedWith.join(', ')}. Change it there.`);
      return false;
    }
    const oldZones = db.zones.filter((z) => z.districtId === district.id);
    if (!keepsAllDistributors(oldZones, nextZones)) return false;
    const nextIds = new Set(nextZones.map((z) => z.id));
    const ownedZones = applyDistrictOwners(nextZones, db.assignments).map((z) => (z.polygon ? { ...z, polygon: thinRing(z.polygon) } : z));
    updateDb((prev) => ({
      ...prev,
      zones: [...prev.zones.filter((z) => z.districtId !== district.id), ...ownedZones],
    }));
    await save(
      'replaceDistrictZones',
      {
        districtId: district.id,
        zones: ownedZones,
        removedZoneIds: oldZones.map((z) => z.id).filter((id) => !nextIds.has(id)),
      },
      [`d:${district.id}`],
      savedMessage
    );
    return true;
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

  const handleSplitCityIntoZones = async (district: DistrictRecord, city: CityGeo, parts: number) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const existing = db.zones.filter((z) => z.districtId === district.id);
    const protectedZone = existing.find(
      (z) => z.distributor && z.cities.some((c) => baseCityId(c.id) === city.id || c.name.toLowerCase() === city.name.toLowerCase())
    );
    if (protectedZone) {
      showToast(`Remove active distributor (${protectedZone.distributor?.firmName}) before splitting ${city.name}.`);
      return;
    }

    const owner = db.assignments.find((a) => a.districtId === district.id)?.telecallerName || 'Unassigned';
    const districtRing = await fetchDistrictRing(district);

    const cleanedExisting = existing
      .map((z, idx) => {
        // Areas of this Taluka that are already in other zones are divided again with it
        const remaining = z.cities.filter((c) => c.id !== city.id && baseCityId(c.id) !== city.id);
        if (remaining.length === z.cities.length) return z;
        if (remaining.length === 0) return null;
        return recalcZoneTotals({ ...z, cities: remaining }, idx);
      })
      .filter((z): z is ZoneRecord => Boolean(z));

    const newSubZones = splitCityIntoZones(district, city, parts, cleanedExisting, owner, districtRing);
    const rebalanced = rebalanceDistrictZonePolygons([...cleanedExisting, ...newSubZones], district, districtRing);

    const published = await handlePublishDistrictZones(
      district,
      rebalanced,
      `Split ${city.name} into ${newSubZones.length} zones! Tap any zone to appoint a distributor.`
    );
    if (!published) return;
    setCityId(null);
    setZoneId(null);
    setPincodeCode(null);
    setLevel('district');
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
    await handlePublishDistrictZones(selectedDistrict, rebalanced, `Added ${city.name} to ${targetZoneId}!`);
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
    await handlePublishDistrictZones(selectedDistrict, rebalanced, `Updated ${targetZoneId}!`);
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
    const updatedDest = rebalanced.find((z) => z.id === toZoneId);
    await handlePublishDistrictZones(selectedDistrict, rebalanced, `Moved ${city.name} → ${updatedDest?.name || toZoneId}!`);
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
    const existing = db.zones.find((z) => z.id === targetZoneId);
    if (!existing) return;
    const updatedZone: ZoneRecord = { ...existing, name: clean };
    updateDb((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === targetZoneId ? { ...z, name: clean } : z)),
    }));
    await save('saveZone', updatedZone, districtKey(existing), `Zone renamed to "${clean}"!`);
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
    await save('saveZone', updatedZone, districtKey(existing), `Updated rules for ${targetZoneId}!`);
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
    if (!dist) {
      showToast('The map data is still loading. Try again in a moment.');
      return;
    }
    await handlePublishDistrictZones(dist, rebalanced, `Deleted vacant zone ${targetZoneId}.`);
    if (zoneId === targetZoneId) {
      setZoneId(null);
      setLevel('district');
    }
  };

  /** The first Sheet script does not copy the assignment to the zones, so send the zones too. */
  const saveZoneOwnersOnOldScript = async (districtIds: string[], ownerName: string) => {
    if (getSheetApiVersion() >= 2) return true;
    let allSaved = true;
    for (const dId of districtIds) {
      const zones = db.zones.filter((z) => z.districtId === dId);
      // Zones without a stored owner already follow the assignment
      if (zones.every((z) => z.managedBy === ownerName || z.managedBy === 'Unassigned')) continue;
      const res = await saveToSheet({
        action: 'replaceDistrictZones',
        payload: { districtId: dId, zones: zones.map((z) => ({ ...z, managedBy: ownerName })) },
        keys: [`d:${dId}`],
        actorRole: currentUser?.role || '',
        actorDeviceId: deviceId,
      });
      allSaved = allSaved && res.ok;
    }
    return allSaved;
  };

  const handleUnassignDistrict = async (dId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    updateDb((prev) => ({
      ...prev,
      assignments: prev.assignments.filter((a) => a.districtId !== dId),
      zones: prev.zones.map((z) => (z.districtId === dId ? { ...z, managedBy: 'Unassigned' } : z)),
    }));
    const saved = await save('unassignDistrict', { districtId: dId }, [`d:${dId}`], `Unassigned telecaller from district.`);
    if (saved && !(await saveZoneOwnersOnOldScript([dId], 'Unassigned'))) {
      showToast('The district is unassigned, but its zones are not saved in the Google Sheet yet.');
    }
  };

  const handleUpdateUser = async (u: UserAccount) => {
    if (!currentUser || currentUser.role !== 'super_admin') return;
    const password = u.password?.trim() || undefined;
    // The first Sheet script would erase the password when none is sent
    if (!password && getSheetApiVersion() < 2) {
      showToast(`Not saved. Type a password for ${u.name} too: the current Sheet script would erase it otherwise.`);
      return;
    }
    updateDb((prev) => ({
      ...prev,
      users: prev.users.map((old) => (old.id === u.id ? { ...u, password: password || old.password } : old)),
    }));
    await save('saveUser', { ...u, password }, [`u:${u.id}`], `Updated account ${u.name}.`);
  };

  /** A district without an assignment keeps its owner on the zone itself, so that has to be saved too. */
  const saveZoneOwnerIfFree = async (zone: ZoneRecord, ownerName: string, savedMessage: string) => {
    if (zone.managedBy === ownerName || db.assignments.some((a) => a.districtId === zone.districtId)) return true;
    return save('saveZone', { ...zone, managedBy: ownerName }, districtKey(zone), savedMessage);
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
    const stamp = makeIdStamp();
    const baseDistId = existingZone?.distributor?.id || `DST-${stamp}`;
    const cleanPhone = normalizePhone(form.phone ?? existingZone?.distributor?.phone ?? '');
    const cleanPan = (form.panNumber ?? existingZone?.distributor?.panNumber ?? '').trim().toUpperCase() || undefined;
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
      const activeOrder: OrderRecord | null = existingZone.activeOrder
        ? {
            ...existingZone.activeOrder,
            distributorName: form.firmName,
            ownerName: form.ownerName,
            panNumber: cleanPan,
            gstNumber: form.gstNumber || undefined,
            managedBy: form.managedBy,
          }
        : null;
      const updatedZone: ZoneRecord = { ...existingZone, managedBy: form.managedBy, distributor: distObj, activeOrder };
      updateDb((prev) => ({
        ...prev,
        zones: prev.zones.map((z) => (z.id === form.zoneId ? updatedZone : z)),
        orders: (prev.orders || []).map((o) => (o.id === activeOrder?.id ? { ...o, ...activeOrder } : o)),
      }));
      setDistModalState(null);
      const savedMessage = `Updated ${form.firmName} profile (order dates preserved).`;
      const saved = await save(
        'saveDistributorAndOrder',
        { zoneId: form.zoneId, distributor: distributorRow(updatedZone), order: activeOrder || undefined },
        districtKey(existingZone),
        savedMessage
      );
      if (saved) await saveZoneOwnerIfFree(existingZone, form.managedBy, savedMessage);
      return;
    }

    const targetZoneIds = Array.from(new Set([form.zoneId, ...(form.extraZoneIds || [])]));
    const updatedMap = new Map<string, ZoneRecord>();
    const newOrdersList: OrderRecord[] = [];
    const payloads: Array<{
      zoneId: string;
      distributor: ReturnType<typeof distributorRow>;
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
        distributor: distributorRow(nextZone),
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
    const savedMessage =
      (targetZoneIds.length > 1
        ? `${form.firmName} activated across ${targetZoneIds.length} Zones (GREEN)!`
        : `${form.firmName} activated on ${form.zoneId} (GREEN)!`) + oldScriptNote(newOrdersList[0]);
    let firstError = '';
    for (const p of payloads) {
      const zRec = db.zones.find((z) => z.id === p.zoneId)!;
      const res = await saveToSheet({
        action: 'saveDistributorAndOrder',
        payload: p,
        keys: districtKey(zRec),
        actorRole: currentUser.role,
        actorDeviceId: deviceId,
      });
      if (!res.ok) firstError = firstError || res.error || 'Unknown error';
      else await saveZoneOwnerIfFree(zRec, form.managedBy, savedMessage);
    }

    const wasNewAppoint = distModalState?.mode === 'appoint' || !existingZone?.distributor;
    const primarySaved = updatedMap.get(form.zoneId);
    showToast(firstError ? `Not saved in the Google Sheet: ${firstError}` : savedMessage);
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
    const zone = db.zones.find((z) => z.id === order.zoneId);
    const cancelled = order.status === 'cancelled';
    let nextZone: ZoneRecord | null = null;
    // A cancelled order must not appoint anyone on a vacant zone
    if (zone && alsoUpdateZoneActive && (zone.distributor || !cancelled)) {
      const nextDist = zone.distributor || {
        id: `DST-${makeIdStamp()}`,
        firmName: order.distributorName,
        ownerName: order.ownerName || order.distributorName,
        panNumber: order.panNumber,
        city: zone.cities[0]?.name || zone.districtName,
        gstNumber: order.gstNumber,
      };
      nextZone = {
        ...zone,
        managedBy: order.managedBy || zone.managedBy,
        distributor: { ...nextDist, firmName: order.distributorName, panNumber: order.panNumber || nextDist.panNumber },
        activeOrder: cancelled && zone.activeOrder?.id !== order.id ? zone.activeOrder : order,
      };
    }

    updateDb((prev) => {
      const exists = (prev.orders || []).some((o) => o.id === order.id);
      return {
        ...prev,
        orders: exists ? prev.orders.map((o) => (o.id === order.id ? order : o)) : [order, ...(prev.orders || [])],
        zones: nextZone ? prev.zones.map((z) => (z.id === order.zoneId ? nextZone! : z)) : prev.zones,
      };
    });
    const savedMessage = `Order ${order.id} saved (${formatIN(order.packets)} pkts)!${oldScriptNote(order)}`;
    const saved = await save(
      'saveDistributorAndOrder',
      { zoneId: order.zoneId, distributor: nextZone ? distributorRow(nextZone) : undefined, order },
      districtKey(zone),
      savedMessage
    );
    if (saved && zone && nextZone) await saveZoneOwnerIfFree(zone, nextZone.managedBy, savedMessage);
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderDispatchStatus) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return;
    updateDb((prev) => ({
      ...prev,
      orders: (prev.orders || []).map((o) => (o.id === orderId ? { ...o, status } : o)),
      zones: prev.zones.map((z) =>
        z.activeOrder?.id === orderId ? { ...z, activeOrder: { ...z.activeOrder, status } } : z
      ),
    }));
    await save(
      'updateOrderStatus',
      { orderId, status, order: { ...order, status } },
      districtKey(db.zones.find((z) => z.id === order.zoneId)),
      `Order ${orderId} marked ${status.toUpperCase()}.`
    );
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return;
    updateDb((prev) => {
      const orders = (prev.orders || []).filter((o) => o.id !== orderId);
      return {
        ...prev,
        orders,
        zones: prev.zones.map((z) => {
          if (z.id !== order.zoneId) return z;
          return {
            ...z,
            // Its history row would bring the order back on the next sync
            history: z.history.filter((h) => h.id !== orderId && !isSameSale(order, h)),
            activeOrder:
              z.activeOrder?.id === orderId
                ? pickActiveOrder(orders.filter((o) => o.zoneId === z.id).reverse(), z.distributor)
                : z.activeOrder,
          };
        }),
      };
    });
    await save(
      'deleteOrder',
      { orderId, zoneId: order.zoneId },
      districtKey(db.zones.find((z) => z.id === order.zoneId)),
      `Deleted order ${orderId}.`
    );
  };

  const handleRemoveDistributor = async (zId: string) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    const target = db.zones.find((z) => z.id === zId);
    if (!target || !target.distributor) return;

    const histEntry = {
      id: `HIS-${makeIdStamp()}`,
      zoneId: zId,
      distributorName: target.distributor.firmName,
      phone: target.distributor.phone,
      panNumber: target.distributor.panNumber,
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

    await save(
      'removeDistributor',
      { zoneId: zId, historyEntry: histEntry },
      districtKey(target),
      `${zId} is now Available (Vacant).`
    );
  };

  const handleAssignDistricts = async (telecallerId: string, telecallerName: string, pickedIds: string[]) => {
    if (!currentUser || currentUser.role === 'telecaller') return;
    // A district without own zones follows the telecaller of the neighbour that holds its Talukas
    const joined = districts.filter((d) => pickedIds.includes(d.id) && d.cities.length === 0 && d.sharedWith);
    const districtIds = pickedIds.filter((id) => !joined.some((d) => d.id === id));
    const joinedNote = joined.map((d) => ` ${d.name} is in the zones of ${d.sharedWith!.join(', ')}: assign that district instead.`).join('');
    if (districtIds.length === 0) {
      if (joinedNote) showToast(`Not assigned.${joinedNote}`);
      return;
    }
    const now = todayISO();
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

    const saved = await save(
      'assignDistricts',
      { assignments: newAssignments },
      districtIds.map((dId) => `d:${dId}`),
      `Assigned ${districtIds.length} districts to ${telecallerName}.${joinedNote}`
    );
    if (saved && !(await saveZoneOwnersOnOldScript(districtIds, telecallerName))) {
      showToast('The assignment is saved, but its zones are not saved in the Google Sheet yet.');
    }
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
            // The answer to this sign-in is newer than the list on this device
            const users = prev.users.some((x) => x.id === u.id)
              ? prev.users.map((x) => (x.id === u.id ? { ...x, name: u.name, username: u.username, role: u.role, active: true } : x))
              : [...prev.users, { ...u, active: true }];
            const hasDev = prev.devices.some((d) => d.deviceId === deviceId && d.userId === u.id && d.status === 'approved');
            if (hasDev) return { ...prev, users };
            const others = prev.devices.filter((d) => !(d.deviceId === deviceId && d.userId === u.id));
            return {
              ...prev,
              users,
              devices: [
                ...others,
                {
                  deviceId,
                  userId: u.id,
                  userName: u.name,
                  role: u.role,
                  deviceLabel,
                  status: 'approved',
                  requestedAt: todayISO(),
                  approvedAt: todayISO(),
                },
              ],
            };
          });
          setLoginNotice('');
          setSessionUser(u);
          saveSessionUser(u);
          void syncNow(getSheetsApiUrl());
        }}
        onRegisterPendingDevice={(u) => {
          updateDb((prev) => {
            return {
              ...prev,
              devices: [
                ...prev.devices.filter((d) => !(d.deviceId === deviceId && d.userId === u.id)),
                {
                  deviceId,
                  userId: u.id,
                  userName: u.name,
                  role: u.role,
                  deviceLabel,
                  status: 'pending',
                  requestedAt: todayISO(),
                },
              ],
            };
          });
        }}
        notice={loginNotice || endedBecause || (currentUser ? 'This device is waiting for the Super Admin to approve it.' : '')}
        onResetSuperAdminPassword={async (userId, newPassword, savedInSheet) => {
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
          if (updatedUser && !savedInSheet) {
            await saveToSheet({
              action: 'saveUser',
              payload: updatedUser,
              keys: [`u:${userId}`],
              actorRole: 'super_admin',
              actorDeviceId: deviceId,
            });
          }
        }}
      />
    );
  }

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-white select-none">
      {/* MAIN WORKSPACE: EITHER 3D MAP OR EASY FULL-SCREEN DASHBOARD & DATA ENTRY */}
      <main className="absolute inset-x-0 top-0 bottom-[var(--bar)]">
      {nothingAssigned && (section === 'map' || section === 'today' || section === 'distributors') ? (
        <div className="w-full h-full bg-ground pt-20 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto">
            <h1 className="text-2xl font-semibold text-ink">No district assigned to you yet</h1>
            <p className="mt-2 text-sm text-muted">Ask your admin to give you a district. Its zones will then show up here.</p>
          </div>
        </div>
      ) : section === 'map' ? (
        <IndiaMap3D
          ownOnly={ownOnly}
          theme={theme}
          level={level}
          states={states}
          districts={districts}
          assignments={visible.assignments}
          computedZones={computedZones}
          selectedState={selectedState}
          selectedDistrict={selectedDistrict}
          selectedZone={selectedZone}
          selectedCity={selectedCity}
          selectedPincode={selectedPincode}
          filterStatus={filterStatus}
          whitespaceMode={whitespaceMode}
          showPlaceLabels={showPlaceLabels}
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
      ) : section === 'today' ? (
        <TodayView
          role={currentUser.role}
          currentUserName={currentUser.name}
          computedZones={computedZones}
          orders={visible.orders}
          onNewOrder={() => setQuickAddOpen(true)}
          onOpenDistributorModal={(z, mode) => setDistModalState({ zone: z, mode })}
          onOpenZone={(z) => {
            setSection('map');
            handleSelectZone(z.zone.id);
          }}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onOpenOrders={() => setSection('orders')}
          onOpenDistributors={() => setSection('distributors')}
        />
      ) : (
        <DashboardView
          section={section}
          role={currentUser.role}
          currentUserName={currentUser.name}
          currentDeviceId={deviceId}
          users={visible.users}
          devices={db.devices}
          states={states}
          districts={districts}
          assignments={visible.assignments}
          computedZones={computedZones}
          orders={visible.orders}
          onSaveOrder={handleSaveOrder}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onDeleteOrder={handleDeleteOrder}
          onJumpToZoneOnMap={(cz) => {
            setSection('map');
            handleSelectZone(cz.zone.id);
          }}
          onJumpToDistrictOnMap={(d) => {
            setSection('map');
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
                  ? { ...d, status: 'approved', approvedAt: todayISO() }
                  : d
              ),
            }));
            await save('approveDevice', { deviceId: devId, userId: uId }, [`v:${devId}`], `Device ${devId} approved!`);
          }}
          onRevokeDevice={async (devId, uId) => {
            updateDb((prev) => ({
              ...prev,
              devices: prev.devices.map((d) =>
                d.deviceId === devId && (!uId || d.userId === uId) ? { ...d, status: 'revoked' } : d
              ),
            }));
            await save('revokeDevice', { deviceId: devId, userId: uId }, [`v:${devId}`], `Device ${devId} rejected.`);
          }}
          onAddUser={async (u) => {
            updateDb((prev) => ({ ...prev, users: [...prev.users, u] }));
            await save('saveUser', u, [`u:${u.id}`], `Created user ${u.name} (${u.role}).`);
          }}
          onUpdateUser={handleUpdateUser}
          onSyncSheets={async (url) => {
            const res = await syncNow(url);
            const left = getPendingWrites().length;
            if (!res.ok) showToast(`Sync error: ${res.error}`);
            else if (left > 0) showToast(`Synced, but ${left} of your changes are still not saved.`);
            else showToast('Synced live with Google Sheets!');
          }}
          onSeedStarterZones={async () => {
            if (!currentUser || currentUser.role === 'telecaller') return;
            const failed: string[] = [];
            for (const z of db.zones) {
              const zoneRes = await pushToGoogleSheets('saveZone', currentUser.role, deviceId, z);
              const distRes =
                zoneRes.ok && z.distributor && z.activeOrder
                  ? await pushToGoogleSheets('saveDistributorAndOrder', currentUser.role, deviceId, {
                      zoneId: z.id,
                      distributor: distributorRow(z),
                      order: z.activeOrder,
                    })
                  : zoneRes;
              if (!distRes.ok) failed.push(z.id);
              if (distRes.unreachable) {
                showToast(`Upload stopped at ${z.id}: ${distRes.error}`);
                return;
              }
            }
            const res = await pushToGoogleSheets('assignDistricts', currentUser.role, deviceId, { assignments: db.assignments });
            showToast(
              failed.length === 0 && res.ok
                ? `Uploaded ${db.zones.length} Zones & Assignments to Google Sheets!`
                : `Upload incomplete: ${failed.length} zones${res.ok ? '' : ' and the assignments'} were not saved.`
            );
          }}
          onResetAllTestData={async () => {
            if (!currentUser || currentUser.role !== 'super_admin') return;
            // Old edits must not come back after the reset
            await discardPendingWrites();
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
      </main>

      {/* FLOATING HUD 1: TOP BAR (Slim 1-Row on Mobile + Search Toggle) */}
      <header className="fixed top-0 left-0 right-0 z-20 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-3 sm:px-5 py-2 bg-white border-b border-line">
        {/* Left: Brand & Mode Switcher */}
        <div className="flex items-center gap-2 sm:gap-4 flex-1 sm:flex-initial justify-between sm:justify-start">
          <button
            type="button"
            title="Today"
            onClick={() => setSection('today')}
            className="flex items-center gap-2 pr-1 shrink-0 cursor-pointer"
          >
            <img src="./gazi-logo-wide.png" alt="Gazi Wellness Private Limited" className="h-9 w-auto max-w-none shrink-0" />
          </button>
          <TopNav section={section} onChange={setSection} />
          <div className="flex items-center gap-2 sm:hidden">
            {viewMode === 'map' ? (
              <button
                onClick={() => setMobileSearchOpen((v) => !v)}
                aria-label="Toggle Search"
                className={`p-2.5 rounded-md transition cursor-pointer ${mobileSearchOpen ? 'bg-brand text-white' : 'text-ink hover:bg-ground'}`}
              >
                <Search className="w-5 h-5" />
              </button>
            ) : (
              <span className="text-xs text-muted truncate max-w-40">{currentUser.name}</span>
            )}
          </div>
        </div>

        {/* Center: Spotlight Search & Clickable Breadcrumb (Collapsible on mobile so full map shows!) */}
        {viewMode === 'map' && (
          <div className={`pointer-events-auto w-full sm:flex-1 sm:max-w-3xl sm:min-w-[230px] space-y-1.5 order-3 sm:order-2 ${mobileSearchOpen ? 'block' : 'hidden sm:block'}`}>
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search State, District, Zone ID (KA-MYS-Z01), City, Pincode..."
              className="w-full panel rounded-md pl-10 pr-4 py-2.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand"
            />
            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-12 panel rounded-md overflow-hidden max-h-72 overflow-y-auto thin-scroll z-40">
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
                    className="w-full text-left px-4 py-2.5 hover:bg-ground border-b border-line last:border-0 flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">{hit.title}</div>
                      <div className="text-xs text-muted truncate">{hit.subtitle}</div>
                    </div>
                    {hit.status && (
                      <span className={`text-xs px-2 py-0.5 rounded-md font-semibold shrink-0 ${STATUS_COLORS[hit.status].badgeClass}`}>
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
            {level !== 'india' && !(level === 'state' && homeStateId) && (
              <button
                onClick={handleBack}
                className="panel rounded-md px-2.5 py-1 text-xs font-semibold text-ink hover:bg-ground flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" /> Back
              </button>
            )}
            <div className="panel rounded-md px-3 py-1 text-xs flex items-center gap-1 text-muted">
              <button onClick={handleResetIndia} className={`hover:text-ink cursor-pointer ${level === 'india' ? 'text-brand font-semibold' : ''} ${homeStateId ? 'hidden' : ''}`}>
                {ownOnly ? 'My districts' : 'India'}
                {level === 'india' &&
                  !ownOnly &&
                  ` (${formatLakhs(catalog?.india.population || 0)} · ${formatIN(catalog?.india.areaKm2 || 3287263)} km²)`}
              </button>
              {selectedState && (
                <>
                  {!homeStateId && <ChevronRight className="w-3 h-3 text-muted" />}
                  <button onClick={() => handleSelectState(selectedState.id)} className={`hover:text-ink cursor-pointer ${level === 'state' ? 'text-brand font-semibold' : ''}`}>
                    {selectedState.name}
                  </button>
                </>
              )}
              {selectedDistrict && (
                <>
                  <ChevronRight className="w-3 h-3 text-muted" />
                  <button onClick={() => handleSelectDistrict(selectedDistrict.id)} className={`hover:text-ink cursor-pointer ${level === 'district' ? 'text-brand font-semibold' : ''}`}>
                    {selectedDistrict.name}
                  </button>
                </>
              )}
              {selectedZone && (
                <>
                  <ChevronRight className="w-3 h-3 text-muted" />
                  <button onClick={() => handleSelectZone(selectedZone.zone.id)} className={`hover:text-ink tabular-nums cursor-pointer ${level === 'zone' ? 'text-brand font-semibold' : ''}`}>
                    {selectedZone.zone.id}
                  </button>
                </>
              )}
              {selectedCity && (
                <>
                  <ChevronRight className="w-3 h-3 text-muted" />
                  <span className="text-brand font-semibold">{selectedCity.name}</span>
                </>
              )}
              {selectedPincode && (
                <>
                  <ChevronRight className="w-3 h-3 text-muted" />
                  <span className="text-ink tabular-nums font-semibold">{selectedPincode.code}</span>
                </>
              )}
            </div>
            {selectedDistrict && (
              <div className="panel rounded-md px-3 py-1 text-xs flex items-center gap-1.5 border border-tint-line bg-tint">
                <UserCheck className="w-3.5 h-3.5 text-brand shrink-0" />
                <span className="text-muted hidden sm:inline">Telecaller:</span>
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
                    className="bg-transparent font-semibold text-brand cursor-pointer focus:outline-none"
                  >
                    <option value="Unassigned" className="bg-white text-muted">Unassigned</option>
                    {db.users
                      .filter((u) => u.role === 'telecaller')
                      .map((t) => (
                        <option key={t.id} value={t.name} className="bg-white text-ink">
                          {t.name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <span className="font-semibold text-brand">{assignedTelecaller}</span>
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Right: Role Pill + My Zones + Install App + Sign Out (Desktop) */}
        <div className="hidden sm:flex items-center gap-2 text-xs order-2 sm:order-3">
          <div className="hidden lg:block">
            <InstallAppButton />
          </div>
          <div className="text-right">
            <div className="font-semibold text-ink leading-tight">{currentUser.name}</div>
            <div className="text-xs text-muted leading-tight">{roleLabel(currentUser.role)}</div>
          </div>
          <button
            onClick={handleSignOut}
            aria-label="Sign out"
            className="hidden lg:block p-2 rounded-md hover:bg-ground text-muted cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MOBILE BACK BUTTON WHEN DRILLED IN (Always accessible on 1-tap!) */}
      {viewMode === 'map' && level !== 'india' && !mobileSearchOpen && (
        <div className="sm:hidden fixed top-14 left-2.5 z-20 flex items-center gap-1.5">
          <button
            onClick={handleBack}
            className="panel rounded-md px-3 py-1.5 text-xs font-semibold text-ink flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <span className="panel rounded-md px-3 py-1.5 text-xs font-semibold text-brand truncate max-w-[210px]">
            {selectedPincode?.code || selectedCity?.name || selectedZone?.zone.id || selectedDistrict?.name || selectedState?.name}
          </span>
        </div>
      )}

      {/* DISTRICT TALUKAS STRIP: SHOWS ALL TALUKAS UNDER SELECTED DISTRICT ON MAP */}
      {viewMode === 'map' && level === 'district' && selectedDistrict && !cityBuilderMode && !inspectorOpen && (
        <div className="fixed bottom-[calc(4rem+var(--bar))] left-2.5 right-14 sm:right-4 sm:max-w-4xl z-20 panel rounded-md px-3 py-2 text-xs border border-line">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="font-semibold text-ink truncate">
              {selectedDistrict.name} · All Talukas ({selectedDistrict.cities.length})
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="text-xs font-semibold text-brand hover:text-brand-dark cursor-pointer shrink-0"
            >
              Inspect Details →
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
            {selectedDistrict.cities.map((taluka) => {
              const covering = districtZones.find((cz) => isCityDuplicateOrCovered(taluka, cz.zone.cities));
              const pillCls = covering
                ? STATUS_COLORS[covering.status].pillClass
                : 'bg-ground text-ink border-line hover:bg-ground';
              return (
                <button
                  type="button"
                  key={taluka.id}
                  onClick={() => handleSelectCity(taluka.id)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition ${pillCls}`}
                >
                  <span>{taluka.name}</span>
                  <span className="text-xs opacity-75">{formatLakhs(taluka.population)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CITY BUILDER BAR WHEN TAPPING CITIES TO MERGE INTO A ZONE */}
      {viewMode === 'map' && level === 'district' && selectedDistrict && cityBuilderMode && (
        <div className="fixed bottom-[calc(4rem+var(--bar))] left-2.5 right-14 sm:right-auto sm:max-w-lg z-20 panel rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs border border-tint-line">
          <div>
            <div className="font-semibold text-brand">Tap Cities on Map to Group into 1 Zone</div>
            <div className="text-muted">
              {selectedBuilderCityIds.length} selected · Combined Pop:{' '}
              <b className="text-ink">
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
              className="px-3 py-1.5 rounded-md bg-ground text-ink font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              disabled={selectedBuilderCityIds.length === 0}
              onClick={handleSaveCitiesAsZone}
              className="px-3.5 py-1.5 rounded-md bg-brand disabled:opacity-40 text-white font-semibold cursor-pointer"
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
          <div className="fixed bottom-[calc(4rem+var(--bar))] left-2.5 right-14 sm:right-auto sm:max-w-2xl z-20 panel rounded-md px-3.5 py-2.5 space-y-2 text-xs border border-line">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-ink text-sm">{selectedCity.name}</span>
                  <span className="text-xs text-muted">
                    Pop: <b className="text-brand">{formatLakhs(selectedCity.population)}</b> · {selectedCity.areaKm2} km² · {selectedCity.pincodes.length} Pins
                  </span>
                </div>
                {primary ? (
                  <div className="mt-1 space-y-0.5">
                    <div className="text-xs text-brand font-semibold">
                      Falls in: <span className="text-ink">{primary.zone.name}</span> ({primary.zone.id})
                      {coveringZones.length > 1 ? ` + ${coveringZones.length - 1} more` : ''}
                    </div>
                    <div className="text-xs text-ink">
                      <b>All Cities in this Zone ({primary.zone.cities.length}):</b>{' '}
                      {primary.zone.cities.map((c) => c.name).join(', ')}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-ink font-semibold mt-0.5">
                    Not assigned to any Zone yet — Open Territory!
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {primary && (
                  <button
                    onClick={() => setTerritoryZone(primary)}
                    className="px-3 py-1.5 rounded-md bg-white text-ink font-semibold flex items-center gap-1 cursor-pointer border border-control hover:bg-ground"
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
                        className="px-3 py-1.5 rounded-md bg-brand text-white font-semibold cursor-pointer"
                      >
                        {primary.zone.distributor ? 'Reorder' : 'Appoint'}
                      </button>
                    )}
                    {selectedDistrict && (
                      <button
                        onClick={() => setStudioDistrict(selectedDistrict)}
                        className="px-3 py-1.5 rounded-md bg-white text-ink font-semibold cursor-pointer border border-control hover:bg-ground"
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
        <div className="fixed bottom-[calc(4rem+var(--bar))] left-2.5 right-16 sm:right-auto sm:max-w-xl z-20 panel rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6 text-xs border border-line">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="tabular-nums text-muted whitespace-nowrap">{selectedZone.zone.id}</span>
              <span className={`px-2 py-0.5 rounded-md whitespace-nowrap text-xs font-semibold ${STATUS_COLORS[selectedZone.status].badgeClass}`}>
                {selectedZone.zone.distributor ? validityLabel(selectedZone) : 'AVAILABLE'}
              </span>
            </div>
            <div className="text-sm font-semibold text-ink truncate mt-1.5">
              {selectedZone.zone.distributor
                ? `${selectedZone.zone.distributor.firmName} · ${formatIN(selectedZone.zone.activeOrder?.packets || 0)} pkts`
                : `${selectedZone.zone.name} (Vacant)`}
            </div>
            <div className="text-xs text-muted">
              {selectedZone.zone.managedBy} · {formatLakhs(selectedZone.zone.population)} people
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 [&>*]:flex-1 [&>*]:justify-center">
            <button
              onClick={() => setTerritoryZone(selectedZone)}
              className="px-3 py-2 whitespace-nowrap rounded-md bg-white hover:bg-ground text-ink font-semibold flex items-center gap-1 cursor-pointer border border-control"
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
                className="px-3 py-2 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold shrink-0 cursor-pointer"
              >
                {selectedZone.zone.distributor ? 'Reorder' : 'Appoint'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* FLOATING HUD 2: BOTTOM-LEFT STATUS DOCK (Only on the map) */}
      {viewMode === 'map' && (
      <>
      <div className={`fixed bottom-[calc(0.75rem+var(--bar))] left-2.5 right-14 ${inspectorOpen ? 'md:right-[415px]' : ''} z-20 flex items-center gap-1.5 overflow-x-auto thin-scroll pointer-events-none [&>*]:pointer-events-auto`}>
        <div className="panel rounded-md p-1 sm:p-1.5 flex items-center gap-1 text-xs shrink-0">
          {(['green', 'orange', 'red', 'expired', 'available', 'plain'] as ZoneStatus[]).map((k) => {
            const m = STATUS_COLORS[k];
            const active = filterStatus === k;
            return (
              <button
                key={k}
                onClick={() => setFilterStatus((prev) => (prev === k ? 'all' : k))}
                className={`px-2.5 py-1.5 rounded-md border font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  active ? 'ring-2 ring-ink ' + m.pillClass : m.pillClass + ' opacity-90 hover:opacity-100'
                }`}
              >
                <span className={`w-2 h-2 rounded-full`} style={{ background: MAP_STATUS_COLORS[k] }} />
                <span>{summaryCounts[k]}</span>
                <span className="hidden sm:inline">{m.short}</span>
              </button>
            );
          })}
          {filterStatus !== 'all' && (
            <button
              onClick={() => setFilterStatus('all')}
              className="px-2.5 py-1.5 rounded-md bg-white text-ink font-semibold hover:bg-ground cursor-pointer border border-control"
            >
              All
            </button>
          )}
        </div>

        {/* Expert Whitespace Untapped Market Heatmap Toggle */}
        <button
          onClick={() => setWhitespaceMode((v) => !v)}
          className={`panel rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
            whitespaceMode ? 'ring-2 ring-brand text-ink' : 'text-ink hover:text-ink'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span className="hidden sm:inline">Untapped Market</span>
        </button>

        {/* District-Level City-to-Zone Builders directly on Map */}
        {level === 'district' && selectedDistrict && !isJoinedDistrict(selectedDistrict) && (currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
          <>
            <button
              onClick={() => {
                setCityBuilderMode((v) => !v);
                setSelectedBuilderCityIds([]);
              }}
              className={`rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                cityBuilderMode ? 'bg-brand text-white' : 'bg-brand text-white'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{cityBuilderMode ? 'Picking Cities...' : 'Tap Cities → Zone'}</span>
            </button>
            <button
              onClick={() => handleAutoSuggestZones(selectedDistrict, DEFAULT_ZONE_TARGET_POP)}
              className="rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1 bg-white text-ink cursor-pointer shrink-0 border border-control hover:bg-ground"
            >
              <span>Auto ({getRecommendedZoneCount(selectedDistrict)}Z)</span>
            </button>
            <button
              onClick={() => setStudioDistrict(selectedDistrict)}
              className="rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1 bg-white text-ink cursor-pointer shrink-0 border border-control hover:bg-ground"
            >
                            <span>Zone Studio</span>
            </button>
          </>
        )}

        {level === 'district' && selectedDistrict && districtZones.length > 0 && (
          <button
            onClick={() => setPosterDistrict(selectedDistrict)}
            className="rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1.5 bg-white text-ink cursor-pointer shrink-0 border border-control hover:bg-ground"
          >
                        <span>Poster PNG</span>
          </button>
        )}

        {/* Contextual Details / Quick Edit Pill when drilled in */}
        {level !== 'india' && (
          <button
            onClick={() => setInspectorOpen((v) => !v)}
            className="panel rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1.5 text-brand border border-tint-line cursor-pointer shrink-0"
          >
            <Info className="w-4 h-4" />
            <span>{inspectorOpen ? 'Hide Details' : 'Details / Actions'}</span>
          </button>
        )}

        {(currentUser.role === 'super_admin' || currentUser.role === 'admin') && (
          <button
            onClick={() => setQuickAddOpen(true)}
            className="rounded-md px-3 py-2 text-xs font-semibold flex items-center gap-1 bg-brand text-white cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Quick Add</span>
          </button>
        )}
      </div>

      {/* FLOATING HUD 3: BOTTOM-RIGHT MAP STYLE SWITCHER */}
      <div className="fixed bottom-[calc(7rem+var(--bar))] right-3 z-20 panel rounded-md p-1 flex flex-col gap-1 text-xs">
        {([
          { id: 'satellite', label: 'Satellite', icon: Compass },
          { id: 'terrain', label: 'Streets', icon: Layers },
          { id: 'plain', label: 'Plain', icon: MapIcon },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = theme === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTheme(item.id)}
              title={item.label}
              className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 font-semibold transition cursor-pointer ${
                active ? 'bg-brand text-white' : 'text-muted hover:bg-ground'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
        {theme !== 'plain' && (
          <button
            type="button"
            onClick={() => setShowPlaceLabels((v) => !v)}
            title="Show Google Roads, Towns & Villages"
            className={`px-2.5 py-1.5 rounded-md flex items-center gap-1.5 font-semibold transition cursor-pointer border-t border-line mt-0.5 ${
              showPlaceLabels ? 'bg-ground text-ink' : 'text-muted hover:bg-ground'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Villages {showPlaceLabels ? 'ON' : 'OFF'}</span>
          </button>
        )}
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
        onSplitCityIntoZones={handleSplitCityIntoZones}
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
          onAutoCreateDistrictZones={(d) => handleAutoSuggestZones(d, DEFAULT_ZONE_TARGET_POP)}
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
          isDistrictAssigned={db.assignments.some((a) => a.districtId === studioDistrict.id)}
          onClose={() => setStudioDistrict(null)}
          onSaveDistrictZones={handlePublishDistrictZones}
        />
      )}

      <BottomNav section={section} onChange={setSection} user={currentUser} onSignOut={handleSignOut} />

      {/* UNSAVED CHANGES */}
      {pendingWrites.some((w) => w.error) && (
        <div
          role="alert"
          className="fixed bottom-[calc(0.75rem+var(--bar))] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-xl rounded-md px-4 py-3 bg-white border border-expired-line flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-expired">
              {pendingWrites.length === 1 ? '1 change is' : `${pendingWrites.length} changes are`} not saved in the Google Sheet
            </div>
            <div className="text-muted break-words">{pendingWrites.find((w) => w.error)?.error}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={retrying}
              onClick={handleDiscardPending}
              className="px-3 py-2 rounded-md bg-white hover:bg-ground disabled:opacity-50 text-ink font-semibold cursor-pointer border border-control"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={retrying}
              onClick={handleRetryPending}
              className="px-3 py-2 rounded-md bg-brand hover:bg-brand-dark disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              {retrying ? 'Saving…' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 panel rounded-md px-4 py-2 text-xs font-semibold text-brand border border-tint-line">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
