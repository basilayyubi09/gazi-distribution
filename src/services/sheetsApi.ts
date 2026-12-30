import type {
  ApprovedDevice,
  DistributorInfo,
  DistrictAssignment,
  OrderRecord,
  UserAccount,
  ZoneRecord,
} from '../types';
import { getSeedDevices, SEED_ASSIGNMENTS, SEED_USERS, SEED_ZONES } from '../data/seedData';
import { applyDistrictOwners, diffDays, normalizeSheetDate } from '../utils/zoneLogic';

const DB_SCHEMA_VERSION = 'gazi_prod_v3';

export const DEFAULT_SUPERADMIN_RECOVERY_KEY = 'GAZI-OSAMA-2026';

const STORAGE_KEYS = {
  API_URL: 'gazi_sheets_webapp_url_v1',
  API_VERSION: 'gazi_sheets_api_version_v1',
  VERSION: 'gazi_db_version',
  USERS: 'gazi_users_v1',
  DEVICES: 'gazi_devices_v1',
  ASSIGNMENTS: 'gazi_assignments_v1',
  ZONES: 'gazi_zones_v1',
  ORDERS: 'gazi_orders_v1',
  SESSION_USER: 'gazi_session_user_v1',
  SA_RECOVERY_KEY: 'gazi_sa_recovery_key_v1',
};

export function getSuperAdminRecoveryKey(): string {
  return localStorage.getItem(STORAGE_KEYS.SA_RECOVERY_KEY) || DEFAULT_SUPERADMIN_RECOVERY_KEY;
}

export function setSuperAdminRecoveryKey(key: string): void {
  const clean = key.trim();
  if (clean) {
    localStorage.setItem(STORAGE_KEYS.SA_RECOVERY_KEY, clean);
  }
}

export interface AppDbState {
  users: UserAccount[];
  devices: ApprovedDevice[];
  assignments: DistrictAssignment[];
  zones: ZoneRecord[];
  orders: OrderRecord[];
}

// Zones and orders are several MB once many districts are zoned, which is more than
// localStorage allows (~5 MB). They live in IndexedDB; only small records stay in localStorage.
type BulkData = Pick<AppDbState, 'zones' | 'orders'>;

const IDB_NAME = 'gazi_distribution';
export const IDB_STORE = 'bulk';
const IDB_KEY = 'zones_orders';
const IDB_OPEN_TIMEOUT_MS = 4000;

let bulkCache: BulkData | null = null;
let idbPromise: Promise<IDBDatabase> | null = null;
let pendingBulk: BulkData | null = null;
let bulkWriteRunning = false;

/** localStorage.setItem that reports failure instead of throwing (quota full, storage blocked). */
export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`Could not save ${key} on this device`, err);
    return false;
  }
}

export function openBulkDb(): Promise<IDBDatabase> {
  if (!idbPromise) {
    idbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => {
        // Browsers may close an idle connection; reopen on next use
        req.result.onclose = () => {
          idbPromise = null;
        };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
    idbPromise.catch(() => {
      idbPromise = null;
    });
  }
  return idbPromise;
}

async function readBulk(): Promise<BulkData | null> {
  const idb = await openBulkDb();
  return new Promise((resolve, reject) => {
    const req = idb.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function writeBulk(data: BulkData): Promise<void> {
  const idb = await openBulkDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(data, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Writes one snapshot at a time; if several saves queue up, only the newest is written. */
async function flushBulk(): Promise<void> {
  if (bulkWriteRunning) return;
  bulkWriteRunning = true;
  try {
    while (pendingBulk) {
      const data = pendingBulk;
      pendingBulk = null;
      try {
        await writeBulk(data);
        // Old copies are only removed once the new copy is safely stored
        localStorage.removeItem(STORAGE_KEYS.ZONES);
        localStorage.removeItem(STORAGE_KEYS.ORDERS);
      } catch (err) {
        console.warn('IndexedDB save failed, trying localStorage', err);
        safeSetItem(STORAGE_KEYS.ZONES, JSON.stringify(data.zones));
        safeSetItem(STORAGE_KEYS.ORDERS, JSON.stringify(data.orders));
      }
    }
  } finally {
    bulkWriteRunning = false;
  }
}

/** Call once before the first render so loadLocalDb() can stay synchronous. Never rejects. */
export async function initLocalDb(): Promise<void> {
  try {
    // Data saved by older app versions (moved to IndexedDB by loadLocalDb)
    const zonesRaw = localStorage.getItem(STORAGE_KEYS.ZONES);
    if (zonesRaw) {
      const ordersRaw = localStorage.getItem(STORAGE_KEYS.ORDERS);
      bulkCache = { zones: JSON.parse(zonesRaw), orders: ordersRaw ? JSON.parse(ordersRaw) : [] };
      return;
    }
    bulkCache = await Promise.race([
      readBulk(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), IDB_OPEN_TIMEOUT_MS)),
    ]);
  } catch (err) {
    console.warn('Could not read saved zones on this device', err);
  }
}

/** ORD-x and HIS-x saved together share x. */
function pairKey(id: string): string {
  return id.replace(/^(ORD|HIS)-/, '');
}

/** True when this history row records the same sale as this order. */
export function isSameSale(
  order: Pick<OrderRecord, 'id' | 'zoneId' | 'distributorName' | 'startDate' | 'packets'>,
  h: ZoneRecord['history'][number]
): boolean {
  if (h.outcome === 'removed' || order.zoneId !== h.zoneId) return false;
  return (
    pairKey(order.id) === pairKey(h.id) ||
    (order.distributorName === h.distributorName && order.startDate === h.startDate && order.packets === h.totalPackets)
  );
}

/**
 * Builds the order ledger. Every sale writes an order and a history row, so a history row only becomes
 * an order when its own order is missing. A 'removed' row is an event, not a sale.
 */
export function deriveOrdersFromZones(zones: ZoneRecord[], existingOrders: OrderRecord[] = []): OrderRecord[] {
  const byId = new Map<string, OrderRecord>();
  const ordersByZone = new Map<string, OrderRecord[]>();
  const add = (o: OrderRecord) => {
    byId.set(o.id, o);
    ordersByZone.set(o.zoneId, [...(ordersByZone.get(o.zoneId) || []), o]);
  };
  existingOrders.forEach(add);

  zones.forEach((z) => {
    const baseMeta = {
      zoneName: z.name,
      districtId: z.districtId,
      districtName: z.districtName,
      stateId: z.stateId,
      stateName: z.stateName,
      ownerName: z.distributor?.ownerName,
      panNumber: z.distributor?.panNumber,
      gstNumber: z.distributor?.gstNumber,
    };

    if (z.activeOrder && !byId.has(z.activeOrder.id)) {
      add({
        ...z.activeOrder,
        ...baseMeta,
        orderType: z.activeOrder.orderType || (z.history.some((h) => h.outcome === 'renewed') ? 'renewal' : 'new'),
        status: z.activeOrder.status || 'confirmed',
      });
    }

    (z.history || []).forEach((h) => {
      if (h.outcome === 'removed' || byId.has(h.id)) return;
      if ((ordersByZone.get(z.id) || []).some((o) => isSameSale(o, h))) return;

      add({
        id: h.id,
        zoneId: z.id,
        zoneName: z.name,
        districtId: z.districtId,
        districtName: z.districtName,
        stateId: z.stateId,
        stateName: z.stateName,
        distributorName: h.distributorName,
        panNumber: h.panNumber,
        packets: h.totalPackets,
        validityDays: Math.max(1, diffDays(h.startDate, h.endDate) || z.defaultValidityDays || 90),
        startDate: h.startDate,
        endDate: h.endDate,
        managedBy: z.managedBy || 'Unassigned',
        createdAt: h.startDate,
        orderType: h.outcome === 'renewed' ? 'renewal' : 'new',
        status: 'delivered',
        notes: h.note,
      });
    });
  });

  return Array.from(byId.values()).sort((a, b) => (b.createdAt || b.startDate).localeCompare(a.createdAt || a.startDate));
}

/** Past orders stay in the Sheet, so pick the one that belongs to the zone's current distributor. */
export function pickActiveOrder(
  zoneOrders: OrderRecord[],
  distributor: DistributorInfo | null,
  activeOrderId?: string
): OrderRecord | null {
  if (!distributor || zoneOrders.length === 0) return null;
  const linked = activeOrderId ? zoneOrders.find((o) => o.id === activeOrderId) : undefined;
  if (linked) return linked;
  // The first version of the Sheet script deletes past orders, so whatever is left is the current one
  if (getSheetApiVersion() < 2) return zoneOrders[zoneOrders.length - 1];
  const firm = distributor.firmName.trim().toLowerCase();
  return zoneOrders
    .filter((o) => o.distributorName.trim().toLowerCase() === firm && o.status !== 'cancelled')
    .reduce<OrderRecord | null>((best, o) => (!best || o.endDate >= best.endDate ? o : best), null);
}

export const DEFAULT_SHEETS_API_URL =
  'https://script.google.com/macros/s/AKfycbxKwMy9B8ic2r53eLRc-daVcW__eDmB3qk1yf28KNsyqZWWbJHygFig5Kw8ZjX4VP-MCg/exec';

export function getSheetsApiUrl(): string {
  return localStorage.getItem(STORAGE_KEYS.API_URL) || DEFAULT_SHEETS_API_URL;
}

export function setSheetsApiUrl(url: string): void {
  localStorage.setItem(STORAGE_KEYS.API_URL, url.trim());
}

/** 1 = the first Sheet script (no order edits, PAN, status or dispatch ref). Learned from the last sync. */
export function getSheetApiVersion(): number {
  return Number(localStorage.getItem(STORAGE_KEYS.API_VERSION)) || 1;
}

export function resetLocalToSeedDb(existingDevices?: ApprovedDevice[]): AppDbState {
  const seedDevs = getSeedDevices();
  const mergedDevices =
    existingDevices && existingDevices.length > 0
      ? [
          ...seedDevs,
          ...existingDevices.filter(
            (ed) =>
              ed.status === 'approved' &&
              !seedDevs.some((sd) => sd.deviceId === ed.deviceId && sd.userId === ed.userId)
          ),
        ]
      : seedDevs;

  const db: AppDbState = {
    users: SEED_USERS,
    devices: mergedDevices,
    assignments: SEED_ASSIGNMENTS,
    zones: SEED_ZONES,
    orders: deriveOrdersFromZones(SEED_ZONES),
  };
  safeSetItem(STORAGE_KEYS.VERSION, DB_SCHEMA_VERSION);
  saveLocalDb(db);
  return db;
}

export function loadLocalDb(): AppDbState {
  const currentVer = localStorage.getItem(STORAGE_KEYS.VERSION);
  if (currentVer !== DB_SCHEMA_VERSION) {
    return resetLocalToSeedDb();
  }

  const usersRaw = localStorage.getItem(STORAGE_KEYS.USERS);
  const devRaw = localStorage.getItem(STORAGE_KEYS.DEVICES);
  const assignRaw = localStorage.getItem(STORAGE_KEYS.ASSIGNMENTS);

  const assignments: DistrictAssignment[] = assignRaw ? JSON.parse(assignRaw) : SEED_ASSIGNMENTS;
  const zones: ZoneRecord[] = applyDistrictOwners(bulkCache?.zones || SEED_ZONES, assignments);
  // Older versions also turned 'removed' events and already-counted sales into orders
  const history = new Map(zones.flatMap((z) => z.history.map((h) => [h.id, h] as const)));
  const allSaved: OrderRecord[] = bulkCache?.orders || [];
  const savedOrders = allSaved.filter((o) => {
    const h = history.get(o.id);
    return !h || (h.outcome !== 'removed' && !allSaved.some((x) => x.id !== o.id && isSameSale(x, h)));
  });

  const db: AppDbState = {
    users: usersRaw ? JSON.parse(usersRaw) : SEED_USERS,
    devices: devRaw ? JSON.parse(devRaw) : getSeedDevices(),
    assignments,
    zones,
    orders: deriveOrdersFromZones(zones, savedOrders),
  };

  // Only write on boot when moving old localStorage data across
  if (localStorage.getItem(STORAGE_KEYS.ZONES)) saveLocalDb(db);
  return db;
}

/** Never throws: this runs inside React state updates, where an error would blank the whole app. */
export function saveLocalDb(db: AppDbState): void {
  safeSetItem(STORAGE_KEYS.USERS, JSON.stringify(db.users));
  safeSetItem(STORAGE_KEYS.DEVICES, JSON.stringify(db.devices));
  safeSetItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(db.assignments));
  bulkCache = { zones: db.zones, orders: db.orders || [] };
  pendingBulk = bulkCache;
  void flushBulk();
}

export function getSavedSessionUser(): UserAccount | null {
  const raw = localStorage.getItem(STORAGE_KEYS.SESSION_USER);
  return raw ? JSON.parse(raw) : null;
}

export function saveSessionUser(user: UserAccount | null): void {
  if (user) {
    safeSetItem(STORAGE_KEYS.SESSION_USER, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.SESSION_USER);
  }
}

export interface AccessState {
  active: boolean;
  status: string;
  /** Districts assigned to this user in the Sheet */
  districts: string[];
}

/** Asks the Sheet whether this device may still be used. Null when there is no answer, or the script is older. */
export async function fetchAccess(userId: string, deviceId: string): Promise<AccessState | null> {
  const apiUrl = getSheetsApiUrl();
  if (!apiUrl || getSheetApiVersion() < 3) return null;
  try {
    const query = new URLSearchParams({ action: 'access', userId, deviceId });
    const data = await (await fetch(`${apiUrl}?${query}`)).json();
    return data.ok ? { active: data.active, status: data.status, districts: data.districts || [] } : null;
  } catch {
    return null;
  }
}

let lastSheetText = '';

export async function syncFromGoogleSheets(
  apiUrl: string
): Promise<Partial<AppDbState> & { ok: boolean; error?: string; unchanged?: boolean }> {
  if (!apiUrl) return { ok: false, error: 'No Web App URL configured' };
  try {
    const res = await fetch(`${apiUrl}?action=bootstrap`);
    const text = await res.text();
    const data = JSON.parse(text);
    if (!data.ok) return { ok: false, error: data.error || 'Sync failed' };
    const unchanged = text === lastSheetText;
    lastSheetText = text;
    safeSetItem(STORAGE_KEYS.API_VERSION, String(Number(data.apiVersion) || 1));

    const distMap = new Map<string, any>();
    (data.distributors || []).forEach((d: any) => distMap.set(String(d.zoneId), d));

    const syncedOrders: OrderRecord[] = (data.orders || []).map((ord: any) => ({
      id: String(ord.id),
      zoneId: String(ord.zoneId),
      distributorName: String(ord.distributorName),
      ownerName: ord.ownerName ? String(ord.ownerName) : undefined,
      panNumber: ord.panNumber ? String(ord.panNumber) : undefined,
      gstNumber: ord.gstNumber ? String(ord.gstNumber) : undefined,
      packets: Number(ord.packets) || 0,
      validityDays: Number(ord.validityDays) || 90,
      startDate: normalizeSheetDate(ord.startDate),
      endDate: normalizeSheetDate(ord.endDate),
      managedBy: String(ord.managedBy || 'Unassigned'),
      createdAt: normalizeSheetDate(ord.createdAt || ord.startDate),
      orderType: ord.orderType ? (String(ord.orderType) as OrderRecord['orderType']) : undefined,
      status: ord.status ? (String(ord.status) as OrderRecord['status']) : undefined,
      dispatchRef: ord.dispatchRef ? String(ord.dispatchRef) : undefined,
      notes: ord.notes ? String(ord.notes) : undefined,
    }));

    const ordersByZone = new Map<string, OrderRecord[]>();
    syncedOrders.forEach((o) => {
      const arr = ordersByZone.get(o.zoneId) || [];
      arr.push(o);
      ordersByZone.set(o.zoneId, arr);
    });

    const histMap = new Map<string, ZoneRecord['history']>();
    (data.history || []).forEach((h: any) => {
      const arr = histMap.get(String(h.zoneId)) || [];
      // Rows are appended to the Sheet; the app shows the newest first
      arr.unshift({
        id: String(h.id),
        zoneId: String(h.zoneId),
        distributorName: String(h.distributorName),
        phone: h.phone ? String(h.phone) : undefined,
        panNumber: h.panNumber ? String(h.panNumber) : undefined,
        startDate: normalizeSheetDate(h.startDate),
        endDate: normalizeSheetDate(h.endDate),
        totalPackets: Number(h.totalPackets) || 0,
        outcome: String(h.outcome) as ZoneRecord['history'][number]['outcome'],
        note: String(h.note || ''),
      });
      histMap.set(String(h.zoneId), arr);
    });

    const assignments: DistrictAssignment[] = (data.assignments || []).map((a: any) => ({
      districtId: String(a.districtId),
      districtName: String(a.districtName),
      stateId: String(a.stateId),
      telecallerId: String(a.telecallerId),
      telecallerName: String(a.telecallerName),
      assignedAt: normalizeSheetDate(a.assignedAt),
    }));

    const sheetZones: ZoneRecord[] = (data.zones || []).map((z: any) => {
      const dist = distMap.get(String(z.id));
      const distributor: DistributorInfo | null = dist
        ? {
            id: String(dist.id),
            firmName: String(dist.firmName),
            ownerName: String(dist.ownerName),
            phone: dist.phone ? String(dist.phone) : undefined,
            panNumber: dist.panNumber ? String(dist.panNumber) : undefined,
            city: String(dist.city || ''),
            gstNumber: dist.gstNumber ? String(dist.gstNumber) : undefined,
          }
        : null;
      return {
        id: String(z.id),
        stateId: String(z.stateId),
        stateName: String(z.stateName),
        districtId: String(z.districtId),
        districtName: String(z.districtName),
        name: String(z.name),
        areaKm2: Number(z.areaKm2) || 0,
        population: Number(z.population) || 0,
        targetPackets: Number(z.targetPackets) || 6000,
        defaultValidityDays: Number(z.defaultValidityDays) || 90,
        alertDaysThreshold: Number(z.alertDaysThreshold) || 15,
        managedBy: String(z.managedBy || 'Unassigned'),
        cityIds: z.cityIdsJson ? JSON.parse(z.cityIdsJson) : [],
        cities: z.citiesJson ? JSON.parse(z.citiesJson) : [],
        polygon: z.polygonJson ? JSON.parse(z.polygonJson) : undefined,
        center: z.centerJson ? JSON.parse(z.centerJson) : [78.96, 20.59],
        distributor,
        activeOrder: pickActiveOrder(
          ordersByZone.get(String(z.id)) || [],
          distributor,
          dist?.activeOrderId ? String(dist.activeOrderId) : undefined
        ),
        history: histMap.get(String(z.id)) || [],
      };
    });

    const zones = applyDistrictOwners(sheetZones, assignments);

    const users: UserAccount[] = (data.users || []).map((u: any) => ({
      ...u,
      id: String(u.id),
      name: String(u.name),
      username: String(u.username),
      phone: String(u.phone || ''),
      active: u.active === true || String(u.active).trim().toUpperCase() === 'TRUE',
    }));

    const devices: ApprovedDevice[] = (data.devices || []).map((d: any) => {
      const rawStatus = String(d.status || 'pending').trim().toLowerCase();
      const status: ApprovedDevice['status'] =
        rawStatus === 'approved' ? 'approved' : rawStatus === 'revoked' ? 'revoked' : 'pending';
      return {
        deviceId: String(d.deviceId || '').trim(),
        userId: String(d.userId || '').trim(),
        userName: String(d.userName || ''),
        role: (String(d.role || 'telecaller').trim() as ApprovedDevice['role']),
        deviceLabel: String(d.deviceLabel || ''),
        status,
        requestedAt: String(d.requestedAt || ''),
        approvedAt: d.approvedAt ? String(d.approvedAt) : undefined,
      };
    });

    return {
      ok: true,
      unchanged,
      users,
      devices,
      assignments,
      zones: zones.length > 0 ? zones : undefined,
      orders: zones.length > 0 ? deriveOrdersFromZones(zones, syncedOrders) : undefined,
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

/**
 * Applies a sync result, except for records in `unsaved` ("d:<districtId>", "u:<userId>", "v:<deviceId>"):
 * those were edited here and the Sheet copy may not have the edit yet.
 */
export function mergeSyncedDb(prev: AppDbState, remote: Partial<AppDbState>, unsaved: Set<string>): AppDbState {
  function pick<T>(local: T[], fresh: T[] | undefined, key: (item: T) => string): T[] {
    if (!fresh) return local;
    if (unsaved.size === 0) return fresh;
    return [...fresh.filter((x) => !unsaved.has(key(x))), ...local.filter((x) => unsaved.has(key(x)))];
  }
  const districtOfZone = new Map<string, string>();
  [...prev.zones, ...(remote.zones || [])].forEach((z) => districtOfZone.set(z.id, z.districtId));

  const assignments = pick(prev.assignments, remote.assignments, (a) => `d:${a.districtId}`);
  return {
    users: pick(prev.users, remote.users?.length ? remote.users : undefined, (u) => `u:${u.id}`),
    devices: pick(prev.devices, remote.devices?.length ? remote.devices : undefined, (d) => `v:${d.deviceId}`),
    assignments,
    zones: applyDistrictOwners(pick(prev.zones, remote.zones, (z) => `d:${z.districtId}`), assignments),
    orders: pick(prev.orders, remote.orders, (o) => `d:${districtOfZone.get(o.zoneId) || o.districtId || ''}`),
  };
}

export interface SheetResult {
  ok: boolean;
  error?: string;
  code?: string;
  user?: UserAccount;
  /** The Sheet gave no usable answer (offline, timeout, busy): the same request can simply be sent again. */
  unreachable?: boolean;
}

export const UNKNOWN_ACTION_ERROR = 'Unknown POST action';

export async function pushToGoogleSheets(
  action: string,
  actorRole: string,
  actorDeviceId: string,
  payload: unknown
): Promise<SheetResult> {
  const apiUrl = getSheetsApiUrl();
  if (!apiUrl) return { ok: true }; // Local mode active

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, actorRole, actorDeviceId, payload }),
    });
    const data = (await res.json()) as SheetResult;
    return data.code === 'BUSY' ? { ...data, unreachable: true } : data;
  } catch (err) {
    console.warn(`Google Sheet did not answer (${action})`, err);
    return { ok: false, unreachable: true, error: 'Could not reach the Google Sheet. Check the internet connection.' };
  }
}

export async function syncDistrictZonesToSheets(
  actorRole: string,
  actorDeviceId: string,
  districtId: string,
  zones: ZoneRecord[],
  removedZoneIds: string[] = []
): Promise<SheetResult> {
  const res = await pushToGoogleSheets('replaceDistrictZones', actorRole, actorDeviceId, {
    districtId,
    zones,
  });
  // Fallback for the first Sheet script, which can only save or delete one zone at a time
  if (!res.ok && res.error === UNKNOWN_ACTION_ERROR) {
    for (const z of zones) {
      const saved = await pushToGoogleSheets('saveZone', actorRole, actorDeviceId, z);
      if (!saved.ok) return saved;
    }
    for (const zoneId of removedZoneIds) {
      const removed = await pushToGoogleSheets('deleteZone', actorRole, actorDeviceId, { zoneId });
      if (!removed.ok) return removed;
    }
    return { ok: true };
  }
  return res;
}
