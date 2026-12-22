import type { ZoneRecord } from '../types';
import {
  IDB_STORE,
  openBulkDb,
  pushToGoogleSheets,
  syncDistrictZonesToSheets,
  UNKNOWN_ACTION_ERROR,
} from './sheetsApi';
import type { SheetResult } from './sheetsApi';
import { makeIdStamp } from '../utils/zoneLogic';

/**
 * Every edit is queued here before it is sent, and leaves the queue only when the Google Sheet confirms it.
 * The queue is stored on the device, so a failed save survives a reload and can be retried.
 */
export interface PendingWrite {
  id: string;
  action: string;
  actorRole: string;
  actorDeviceId: string;
  payload: any;
  /** Records this edit changes: "d:<districtId>", "u:<userId>", "v:<deviceId>" */
  keys: string[];
  error?: string;
}

const KEY_PREFIX = 'pending:';
const ZONE_ACTIONS = ['replaceDistrictZones', 'saveZone', 'deleteZone'];
const RECENT_MS = 10 * 60 * 1000;

let queue: PendingWrite[] = [];
let recentlySaved: Array<{ keys: string[]; at: number }> = [];
let running: Promise<void> | null = null;
const listeners = new Set<() => void>();

function changed(): void {
  queue = [...queue];
  listeners.forEach((fn) => fn());
}

export function getPendingWrites(): PendingWrite[] {
  return queue;
}

export function subscribePendingWrites(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function withStore(run: (store: IDBObjectStore) => void): Promise<void> {
  try {
    const idb = await openBulkDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      run(tx.objectStore(IDB_STORE));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not store the unsaved-changes list on this device', err);
  }
}

const persist = (w: PendingWrite) => withStore((store) => store.put(w, KEY_PREFIX + w.id));
const forget = (ids: string[]) => withStore((store) => ids.forEach((id) => store.delete(KEY_PREFIX + id)));

/** Loads edits left over from the last visit. Call once before the first render. Never rejects. */
export async function initPendingWrites(): Promise<void> {
  try {
    const idb = await openBulkDb();
    queue = await new Promise<PendingWrite[]>((resolve, reject) => {
      const range = IDBKeyRange.bound(KEY_PREFIX, KEY_PREFIX + '\uffff');
      const req = idb.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAll(range);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Could not read the unsaved-changes list on this device', err);
  }
}

/** Records whose Sheet copy may be older than ours: still queued, or saved after `since` (ms). */
export function getUnsavedKeys(since: number): Set<string> {
  const keys = new Set<string>();
  queue.forEach((w) => w.keys.forEach((k) => keys.add(k)));
  recentlySaved.filter((r) => r.at >= since).forEach((r) => r.keys.forEach((k) => keys.add(k)));
  return keys;
}

function send(w: PendingWrite): Promise<SheetResult> {
  return w.action === 'replaceDistrictZones'
    ? syncDistrictZonesToSheets(w.actorRole, w.actorDeviceId, w.payload.districtId, w.payload.zones, w.payload.removedZoneIds)
    : pushToGoogleSheets(w.action, w.actorRole, w.actorDeviceId, w.payload);
}

async function sendAll(): Promise<void> {
  const tried = new Set<string>();
  const blocked = new Set<string>();
  for (;;) {
    const next = queue.find((w) => !tried.has(w.id));
    if (!next) return;
    tried.add(next.id);

    // Keep the order of edits to the same record: a later one must not overtake an earlier failed one
    if (next.keys.some((k) => blocked.has(k))) {
      next.error = 'Waiting for an earlier change to be saved.';
      continue;
    }

    const res = await send(next);
    if (res.ok) {
      const now = Date.now();
      recentlySaved = [...recentlySaved.filter((r) => now - r.at < RECENT_MS), { keys: next.keys, at: now }];
      queue = queue.filter((w) => w.id !== next.id);
      await forget([next.id]);
      changed();
      continue;
    }

    // Replaced by a newer edit while it was being sent: nothing left to retry
    if (!queue.some((w) => w.id === next.id)) {
      if (res.unreachable) return;
      continue;
    }

    if (res.error === UNKNOWN_ACTION_ERROR) {
      // The first Sheet script cannot do this. It stays queued and is sent once the script is updated.
      next.error = 'The Google Sheet script must be updated before this can be saved.';
    } else {
      next.error = res.error || 'The Google Sheet did not accept this change.';
      next.keys.forEach((k) => blocked.add(k));
    }
    await persist(next);
    changed();
    if (res.unreachable) {
      queue.filter((w) => !tried.has(w.id)).forEach((w) => (w.error = next.error));
      changed();
      return;
    }
  }
}

/** Sends everything that is queued. Safe to call at any time; only one run is active. */
export function flushPendingWrites(): Promise<void> {
  if (!running) {
    running = sendAll().finally(() => {
      running = null;
    });
  }
  return running;
}

/** Queues one edit and sends it. The result says whether the Google Sheet confirmed it. */
export async function saveToSheet(
  write: Pick<PendingWrite, 'action' | 'actorRole' | 'actorDeviceId' | 'payload' | 'keys'>
): Promise<{ ok: boolean; error?: string }> {
  const entry: PendingWrite = { ...write, id: `${Date.now()}-${makeIdStamp()}` };

  if (entry.action === 'replaceDistrictZones') {
    // The full set of zones replaces any queued edits to single zones of the same district
    const older = queue.filter((w) => ZONE_ACTIONS.includes(w.action) && w.keys.some((k) => entry.keys.includes(k)));
    const keptIds = new Set((entry.payload.zones as ZoneRecord[]).map((z) => z.id));
    const removed = new Set<string>([
      ...(entry.payload.removedZoneIds || []),
      ...older.flatMap((w) => w.payload.removedZoneIds || (w.action === 'deleteZone' ? [w.payload.zoneId] : [])),
    ]);
    entry.payload = { ...entry.payload, removedZoneIds: Array.from(removed).filter((id) => !keptIds.has(id)) };
    queue = queue.filter((w) => !older.includes(w));
    void forget(older.map((w) => w.id));
  }

  queue.push(entry);
  changed();
  await persist(entry);
  await flushPendingWrites();
  // A run that was already stopping may have missed this entry
  if (queue.some((w) => w.id === entry.id && !w.error)) await flushPendingWrites();

  const left = queue.find((w) => w.id === entry.id);
  return left ? { ok: false, error: left.error } : { ok: true };
}

/** Gives up on every unsaved edit. The next sync then shows what is in the Google Sheet. */
export async function discardPendingWrites(): Promise<void> {
  const ids = queue.map((w) => w.id);
  queue = [];
  changed();
  await forget(ids);
}
