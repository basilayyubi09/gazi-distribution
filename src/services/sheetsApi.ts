import type {
  ApprovedDevice,
  DistrictAssignment,
  UserAccount,
  ZoneRecord,
} from '../types';
import { getSeedDevices, SEED_ASSIGNMENTS, SEED_USERS, SEED_ZONES } from '../data/seedData';

const DB_SCHEMA_VERSION = 'gazi_clean_v2';

const STORAGE_KEYS = {
  API_URL: 'gazi_sheets_webapp_url_v1',
  VERSION: 'gazi_db_version',
  USERS: 'gazi_users_v1',
  DEVICES: 'gazi_devices_v1',
  ASSIGNMENTS: 'gazi_assignments_v1',
  ZONES: 'gazi_zones_v1',
  SESSION_USER: 'gazi_session_user_v1',
};

export interface AppDbState {
  users: UserAccount[];
  devices: ApprovedDevice[];
  assignments: DistrictAssignment[];
  zones: ZoneRecord[];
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
  };
  localStorage.setItem(STORAGE_KEYS.VERSION, DB_SCHEMA_VERSION);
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
  const zonesRaw = localStorage.getItem(STORAGE_KEYS.ZONES);

  const db: AppDbState = {
    users: usersRaw ? JSON.parse(usersRaw) : SEED_USERS,
    devices: devRaw ? JSON.parse(devRaw) : getSeedDevices(),
    assignments: assignRaw ? JSON.parse(assignRaw) : SEED_ASSIGNMENTS,
    zones: zonesRaw ? JSON.parse(zonesRaw) : SEED_ZONES,
  };

  saveLocalDb(db);
  return db;
}

export function saveLocalDb(db: AppDbState): void {
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(db.users));
  localStorage.setItem(STORAGE_KEYS.DEVICES, JSON.stringify(db.devices));
  localStorage.setItem(STORAGE_KEYS.ASSIGNMENTS, JSON.stringify(db.assignments));
  localStorage.setItem(STORAGE_KEYS.ZONES, JSON.stringify(db.zones));
}

export function getSavedSessionUser(): UserAccount | null {
  const raw = localStorage.getItem(STORAGE_KEYS.SESSION_USER);
  return raw ? JSON.parse(raw) : null;
}

export function saveSessionUser(user: UserAccount | null): void {
  if (user) {
    localStorage.setItem(STORAGE_KEYS.SESSION_USER, JSON.stringify(user));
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
              phone: String(dist.phone),
              city: String(dist.city),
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
              notes: ord.notes ? String(ord.notes) : undefined,
            }
          : null,
        history: histMap.get(String(z.id)) || [],
      };
    });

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
