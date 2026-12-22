import type {
  ApprovedDevice,
  DistrictAssignment,
  OrderRecord,
  UserAccount,
  ZoneRecord,
} from '../types';
import { getSeedDevices, SEED_ASSIGNMENTS, SEED_USERS, SEED_ZONES } from '../data/seedData';

const DB_SCHEMA_VERSION = 'gazi_prod_v3';

export const DEFAULT_SUPERADMIN_RECOVERY_KEY = 'GAZI-OSAMA-2026';

const STORAGE_KEYS = {
  API_URL: 'gazi_sheets_webapp_url_v1',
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
const IDB_STORE = 'bulk';
const IDB_KEY = 'zones_orders';
const IDB_OPEN_TIMEOUT_MS = 4000;

let bulkCache: BulkData | null = null;
let idbPromise: Promise<IDBDatabase> | null = null;
let pendingBulk: BulkData | null = null;
let bulkWriteRunning = false;

/** localStorage.setItem that reports failure instead of throwing (quota full, storage blocked). */
function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`Could not save ${key} on this device`, err);
    return false;
  }
}

function openBulkDb(): Promise<IDBDatabase> {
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

export function deriveOrdersFromZones(zones: ZoneRecord[], existingOrders: OrderRecord[] = []): OrderRecord[] {
  const byId = new Map<string, OrderRecord>();
  existingOrders.forEach((o) => byId.set(o.id, o));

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
      byId.set(z.activeOrder.id, {
        ...z.activeOrder,
        ...baseMeta,
        orderType: z.activeOrder.orderType || (z.history.some((h) => h.outcome === 'renewed') ? 'renewal' : 'new'),
        status: z.activeOrder.status || 'confirmed',
      });
    }

    (z.history || []).forEach((h) => {
      if (byId.has(h.id)) return;
      // Avoid duplicating if activeOrder already covers exact same startDate + distributorName + packets
      const sameActive =
        z.activeOrder &&
        z.activeOrder.distributorName === h.distributorName &&
        z.activeOrder.startDate === h.startDate &&
        z.activeOrder.packets === h.totalPackets;
      if (sameActive) return;

      byId.set(h.id, {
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
        validityDays: Math.max(
          1,
          Math.round(
            (new Date(h.endDate + 'T00:00:00').getTime() - new Date(h.startDate + 'T00:00:00').getTime()) /
              (1000 * 60 * 60 * 24)
          ) || z.defaultValidityDays || 90
        ),
        startDate: h.startDate,
        endDate: h.endDate,
        managedBy: z.managedBy || 'Unassigned',
        createdAt: h.startDate,
        orderType: h.outcome === 'renewed' ? 'renewal' : 'new',
        status: h.outcome === 'removed' ? 'cancelled' : 'delivered',
        notes: h.note,
      });
    });
  });

  return Array.from(byId.values()).sort((a, b) => (b.createdAt || b.startDate).localeCompare(a.createdAt || a.startDate));
}

export const DEFAULT_SHEETS_API_URL =
  'https://script.google.com/macros/s/AKfycbxKwMy9B8ic2r53eLRc-daVcW__eDmB3qk1yf28KNsyqZWWbJHygFig5Kw8ZjX4VP-MCg/exec';

export function getSheetsApiUrl(): string {
  return localStorage.getItem(STORAGE_KEYS.API_URL) || DEFAULT_SHEETS_API_URL;
}

export function setSheetsApiUrl(url: string): void {
  localStorage.setItem(STORAGE_KEYS.API_URL, url.trim());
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

  const zones: ZoneRecord[] = bulkCache?.zones || SEED_ZONES;
  const savedOrders: OrderRecord[] = bulkCache?.orders || [];

  const db: AppDbState = {
    users: usersRaw ? JSON.parse(usersRaw) : SEED_USERS,
    devices: devRaw ? JSON.parse(devRaw) : getSeedDevices(),
    assignments: assignRaw ? JSON.parse(assignRaw) : SEED_ASSIGNMENTS,
    zones,
    orders: savedOrders.length > 0 ? savedOrders : deriveOrdersFromZones(zones),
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

export async function syncFromGoogleSheets(apiUrl: string): Promise<Partial<AppDbState> & { ok: boolean; error?: string }> {
  if (!apiUrl) return { ok: false, error: 'No Web App URL configured' };
  try {
    const res = await fetch(`${apiUrl}?action=bootstrap`);
    const data = await res.json();
    if (!data.ok) return { ok: false, error: data.error || 'Sync failed' };

    const distMap = new Map<string, any>();
    (data.distributors || []).forEach((d: any) => distMap.set(String(d.zoneId), d));

    const orderMap = new Map<string, any>();
    (data.orders || []).forEach((o: any) => orderMap.set(String(o.zoneId), o));

    const histMap = new Map<string, any[]>();
    (data.history || []).forEach((h: any) => {
      const arr = histMap.get(String(h.zoneId)) || [];
      arr.push(h);
      histMap.set(String(h.zoneId), arr);
    });

    const zones: ZoneRecord[] = (data.zones || []).map((z: any) => {
      const dist = distMap.get(String(z.id));
      const ord = orderMap.get(String(z.id));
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
        distributor: dist
          ? {
              id: String(dist.id),
              firmName: String(dist.firmName),
              ownerName: String(dist.ownerName),
              phone: dist.phone ? String(dist.phone) : undefined,
              panNumber: dist.panNumber ? String(dist.panNumber) : undefined,
              city: String(dist.city || ''),
              gstNumber: dist.gstNumber ? String(dist.gstNumber) : undefined,
            }
          : null,
        activeOrder: ord
          ? {
              id: String(ord.id),
              zoneId: String(ord.zoneId),
              distributorName: String(ord.distributorName),
              packets: Number(ord.packets) || 0,
              validityDays: Number(ord.validityDays) || 90,
              startDate: String(ord.startDate).slice(0, 10),
              endDate: String(ord.endDate).slice(0, 10),
              managedBy: String(ord.managedBy),
              createdAt: String(ord.createdAt),
              orderType: ord.orderType ? String(ord.orderType) as OrderRecord['orderType'] : undefined,
              status: ord.status ? String(ord.status) as OrderRecord['status'] : undefined,
              dispatchRef: ord.dispatchRef ? String(ord.dispatchRef) : undefined,
              notes: ord.notes ? String(ord.notes) : undefined,
            }
          : null,
        history: histMap.get(String(z.id)) || [],
      };
    });

    const syncedOrders: OrderRecord[] = (data.orders || []).map((ord: any) => ({
      id: String(ord.id),
      zoneId: String(ord.zoneId),
      distributorName: String(ord.distributorName),
      packets: Number(ord.packets) || 0,
      validityDays: Number(ord.validityDays) || 90,
      startDate: String(ord.startDate).slice(0, 10),
      endDate: String(ord.endDate).slice(0, 10),
      managedBy: String(ord.managedBy || 'Unassigned'),
      createdAt: String(ord.createdAt || ord.startDate).slice(0, 10),
      orderType: ord.orderType ? (String(ord.orderType) as OrderRecord['orderType']) : undefined,
      status: ord.status ? (String(ord.status) as OrderRecord['status']) : undefined,
      dispatchRef: ord.dispatchRef ? String(ord.dispatchRef) : undefined,
      notes: ord.notes ? String(ord.notes) : undefined,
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
      users: data.users,
      devices,
      assignments: data.assignments,
      zones: zones.length > 0 ? zones : undefined,
      orders: zones.length > 0 ? deriveOrdersFromZones(zones, syncedOrders) : undefined,
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function pushToGoogleSheets(
  action: string,
  actorRole: string,
  actorDeviceId: string,
  payload: unknown
): Promise<{ ok: boolean; error?: string; code?: string; user?: UserAccount }> {
  const apiUrl = getSheetsApiUrl();
  if (!apiUrl) return { ok: true }; // Local mode active

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, actorRole, actorDeviceId, payload }),
    });
    return await res.json();
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function syncDistrictZonesToSheets(
  actorRole: string,
  actorDeviceId: string,
  districtId: string,
  zones: ZoneRecord[]
): Promise<{ ok: boolean; error?: string }> {
  const res = await pushToGoogleSheets('replaceDistrictZones', actorRole, actorDeviceId, {
    districtId,
    zones,
  });
  // Backwards-compatible fallback if Apps Script Web App has not been re-deployed yet
  if (!res.ok && res.error === 'Unknown POST action') {
    for (const z of zones) {
      await pushToGoogleSheets('saveZone', actorRole, actorDeviceId, z);
    }
    return { ok: true };
  }
  return res;
}
