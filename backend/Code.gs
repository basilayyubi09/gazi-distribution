/**
 * GAZI WELLNESS PVT LTD — Google Apps Script Backend API
 * Deploy as Web App: Execute as "Me", Who has access: "Anyone"
 *
 * Uses text/plain POST payloads to avoid CORS preflight failures on GitHub Pages.
 */

const SHEETS = {
  USERS: 'Users',
  DEVICES: 'Approved_Devices',
  ASSIGNMENTS: 'District_Assignments',
  ZONES: 'Zones',
  DISTRIBUTORS: 'Distributors',
  ORDERS: 'Orders',
  HISTORY: 'Distributor_History',
};

// Bump when the client needs to know what this script supports (returned by ping and bootstrap)
const API_VERSION = 3;
const SCHEMA_VERSION = '2';
const MAX_CELL_CHARS = 50000;

const SCHEMAS = {
  [SHEETS.USERS]: ['id', 'name', 'username', 'password', 'role', 'phone', 'active'],
  [SHEETS.DEVICES]: ['deviceId', 'userId', 'userName', 'role', 'deviceLabel', 'status', 'requestedAt', 'approvedAt'],
  [SHEETS.ASSIGNMENTS]: ['districtId', 'districtName', 'stateId', 'telecallerId', 'telecallerName', 'assignedAt'],
  [SHEETS.ZONES]: ['id', 'stateId', 'stateName', 'districtId', 'districtName', 'name', 'areaKm2', 'population', 'targetPackets', 'defaultValidityDays', 'alertDaysThreshold', 'managedBy', 'cityIdsJson', 'citiesJson', 'polygonJson', 'centerJson'],
  [SHEETS.DISTRIBUTORS]: ['id', 'zoneId', 'firmName', 'ownerName', 'phone', 'city', 'gstNumber', 'updatedAt', 'panNumber', 'activeOrderId'],
  [SHEETS.ORDERS]: ['id', 'zoneId', 'distributorName', 'packets', 'validityDays', 'startDate', 'endDate', 'managedBy', 'createdAt', 'notes', 'orderType', 'status', 'dispatchRef', 'ownerName', 'panNumber', 'gstNumber'],
  [SHEETS.HISTORY]: ['id', 'zoneId', 'distributorName', 'phone', 'startDate', 'endDate', 'totalPackets', 'outcome', 'note', 'panNumber'],
};

// Every other column is stored as plain text, so Sheets cannot turn dates and phone numbers into something else
const NUMBER_COLS = ['areaKm2', 'population', 'targetPackets', 'defaultValidityDays', 'alertDaysThreshold', 'packets', 'validityDays', 'totalPackets', 'active'];
const TIMESTAMP_COLS = ['requestedAt', 'approvedAt', 'updatedAt'];
const COLS_TO_CONVERT = ['startDate', 'endDate', 'createdAt', 'assignedAt', 'phone', 'password', 'gstNumber', 'panNumber', 'dispatchRef'].concat(TIMESTAMP_COLS);

function getSS() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getHeaders(sheet) {
  const width = sheet.getLastColumn();
  return width > 0 ? sheet.getRange(1, 1, 1, width).getValues()[0].map(String) : [];
}

function needsSetup() {
  if (PropertiesService.getScriptProperties().getProperty('SCHEMA_VERSION') !== SCHEMA_VERSION) return true;
  const ss = getSS();
  return Object.keys(SCHEMAS).some((name) => {
    const sheet = ss.getSheetByName(name);
    if (!sheet) return true;
    const headers = getHeaders(sheet);
    return SCHEMAS[name].some((h) => headers.indexOf(h) < 0);
  });
}

/** A cell value as the plain text the app expects. */
function toPlainText(header, value) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    if (TIMESTAMP_COLS.indexOf(header) >= 0) return value.toISOString();
    return Utilities.formatDate(value, getSS().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  return value;
}

/** Rewrites dates and phone numbers that Sheets had auto-converted as plain text. Runs once. */
function convertColumnsToText(sheet) {
  const rows = sheet.getLastRow() - 1;
  if (rows < 1) return;
  getHeaders(sheet).forEach((h, i) => {
    if (COLS_TO_CONVERT.indexOf(h) < 0) return;
    const range = sheet.getRange(2, i + 1, rows, 1);
    const values = range.getValues().map((r) => [String(toPlainText(h, r[0]))]);
    range.setNumberFormat('@');
    range.setValues(values);
  });
}

function setupSheets() {
  const ss = getSS();
  const props = PropertiesService.getScriptProperties();
  const convert = props.getProperty('SCHEMA_VERSION') !== SCHEMA_VERSION;

  Object.keys(SCHEMAS).forEach((name) => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(SCHEMAS[name]);
      sheet.getRange(1, 1, 1, SCHEMAS[name].length).setFontWeight('bold');
      return;
    }
    // Existing sheet: add columns introduced since it was created, always at the end
    const headers = getHeaders(sheet);
    const missing = SCHEMAS[name].filter((h) => headers.indexOf(h) < 0);
    if (missing.length > 0) {
      const needed = headers.length + missing.length;
      if (sheet.getMaxColumns() < needed) sheet.insertColumnsAfter(sheet.getMaxColumns(), needed - sheet.getMaxColumns());
      sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    }
    if (convert) convertColumnsToText(sheet);
  });
  if (convert) props.setProperty('SCHEMA_VERSION', SCHEMA_VERSION);

  // Seed production Super Admin, Admins, and Telecallers if Users is empty
  const userSheet = ss.getSheetByName(SHEETS.USERS);
  if (userSheet.getLastRow() <= 1) {
    const defaultUsers = [
      ['USR-001', 'Osama', 'Osama', 'Osama@123', 'super_admin', '', true],
      ['USR-002', 'Admin 1', 'admin1', 'Admin1@123', 'admin', '', true],
      ['USR-003', 'Admin 2', 'admin2', 'Admin2@123', 'admin', '', true],
      ['USR-004', 'Admin 3', 'admin3', 'Admin3@123', 'admin', '', true],
      ['USR-005', 'Zareena', 'zareena', 'Zareena@123', 'telecaller', '', true],
      ['USR-006', 'Tooba', 'tooba', 'Tooba@123', 'telecaller', '', true],
      ['USR-007', 'Musfera', 'musfera', 'Musfera@123', 'telecaller', '', true],
      ['USR-008', 'Iram', 'iram', 'Iram@123', 'telecaller', '', true],
      ['USR-009', 'Swaleha', 'swaleha', 'Swaleha@123', 'telecaller', '', true],
      ['USR-010', 'Aarfa', 'aarfa', 'Aarfa@123', 'telecaller', '', true],
      ['USR-011', 'Faiza', 'faiza', 'Faiza@123', 'telecaller', '', true],
      ['USR-012', 'Fauziya', 'fauziya', 'Fauziya@123', 'telecaller', '', true],
      ['USR-013', 'Aaisha', 'aaisha', 'Aaisha@123', 'telecaller', '', true],
      ['USR-014', 'Saniya', 'saniya', 'Saniya@123', 'telecaller', '', true],
      ['USR-015', 'Misbah', 'misbah', 'Misbah@123', 'telecaller', '', true],
      ['USR-016', 'Aaisha 2', 'aaisha2', 'Aaisha2@123', 'telecaller', '', true],
      ['USR-017', 'Fatma', 'fatma', 'Fatma@123', 'telecaller', '', true],
      ['USR-018', 'Aabit', 'aabit', 'Aabit@123', 'telecaller', '', true],
      ['USR-019', 'Saim', 'saim', 'Saim@123', 'telecaller', '', true],
      ['USR-020', 'Aadil', 'aadil', 'Aadil@123', 'telecaller', '', true],
    ];
    defaultUsers.forEach((row) => userSheet.appendRow(row));
  }
  return { ok: true, message: 'All Gazi Wellness Pvt. Ltd. sheets initialized.' };
}

function sheetToObjects(sheetName) {
  const sheet = getSS().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  return data.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = toPlainText(h, row[i]);
    });
    return obj;
  });
}

/** Writes rows with the right cell formats (format first, or Sheets re-parses the text). */
function writeRows(sheet, startRow, headers, rows) {
  const lastNeeded = startRow + rows.length - 1;
  if (sheet.getMaxRows() < lastNeeded) sheet.insertRowsAfter(sheet.getMaxRows(), lastNeeded - sheet.getMaxRows());
  const range = sheet.getRange(startRow, 1, rows.length, headers.length);
  const formats = headers.map((h) => (NUMBER_COLS.indexOf(h) >= 0 ? 'General' : '@'));
  range.setNumberFormats(rows.map(() => formats));
  range.setValues(rows);
}

/** All values of one column below the header, as text. */
function readColumn(sheet, header) {
  const rows = sheet.getLastRow() - 1;
  const idx = getHeaders(sheet).indexOf(header);
  if (rows < 1 || idx < 0) return [];
  return sheet.getRange(2, idx + 1, rows, 1).getValues().map((r) => String(r[0]));
}

function upsertRows(sheetName, keyCol, records) {
  if (!records || records.length === 0) return;
  const sheet = getSS().getSheetByName(sheetName);
  const headers = getHeaders(sheet);
  const rowByKey = new Map();
  readColumn(sheet, keyCol).forEach((key, i) => {
    if (!rowByKey.has(key)) rowByKey.set(key, i + 2);
  });
  const fresh = new Map();
  records.forEach((rec) => {
    const key = String(rec[keyCol]);
    const values = headers.map((h) => (rec[h] !== undefined && rec[h] !== null ? rec[h] : ''));
    if (rowByKey.has(key)) writeRows(sheet, rowByKey.get(key), headers, [values]);
    else fresh.set(key, values);
  });
  if (fresh.size > 0) writeRows(sheet, sheet.getLastRow() + 1, headers, Array.from(fresh.values()));
}

function upsertRow(sheetName, keyCol, keyVal, recordObj) {
  upsertRows(sheetName, keyCol, [{ ...recordObj, [keyCol]: keyVal }]);
}

function upsertDeviceRow(recordObj) {
  const sheet = getSS().getSheetByName(SHEETS.DEVICES);
  const headers = getHeaders(sheet);
  const devs = readColumn(sheet, 'deviceId');
  const users = readColumn(sheet, 'userId');
  const rowValues = headers.map((h) => (recordObj[h] !== undefined ? recordObj[h] : ''));

  let updatedFirst = false;
  for (let i = devs.length - 1; i >= 0; i--) {
    const sameDev = devs[i].trim() === String(recordObj.deviceId).trim();
    const sameUser = !recordObj.userId || users[i].trim() === String(recordObj.userId).trim();
    if (sameDev && sameUser) {
      if (!updatedFirst) {
        writeRows(sheet, i + 2, headers, [rowValues]);
        updatedFirst = true;
      } else {
        sheet.deleteRow(i + 2);
      }
    }
  }
  if (!updatedFirst) writeRows(sheet, sheet.getLastRow() + 1, headers, [rowValues]);
}

function deleteRowsByKeys(sheetName, keyCol, keys) {
  const sheet = getSS().getSheetByName(sheetName);
  if (!sheet || keys.length === 0) return;
  const wanted = new Set(keys.map(String));
  const values = readColumn(sheet, keyCol);
  for (let i = values.length - 1; i >= 0; i--) {
    if (wanted.has(values[i])) sheet.deleteRow(i + 2);
  }
}

function deleteRowByKey(sheetName, keyCol, keyVal) {
  deleteRowsByKeys(sheetName, keyCol, [keyVal]);
}

function zoneToRow(z) {
  return {
    ...z,
    cityIdsJson: JSON.stringify(z.cityIds || []),
    citiesJson: JSON.stringify(z.cities || []),
    polygonJson: JSON.stringify(z.polygon || []),
    centerJson: JSON.stringify(z.center || []),
  };
}

/** Returns an error message if these zones must not be written, or '' when they are safe. */
function checkZonesBeforeWrite(zones) {
  const sheet = getSS().getSheetByName(SHEETS.ZONES);
  const districtOf = new Map();
  const districtIds = readColumn(sheet, 'districtId');
  readColumn(sheet, 'id').forEach((id, i) => districtOf.set(id, districtIds[i]));
  for (const z of zones) {
    const owner = districtOf.get(String(z.id));
    if (owner && owner !== String(z.districtId)) {
      return `Zone number ${z.id} already belongs to another district. Reload the app to get the latest version, then try again.`;
    }
    const row = zoneToRow(z);
    if ([row.cityIdsJson, row.citiesJson, row.polygonJson].some((json) => json.length > MAX_CELL_CHARS)) {
      return `Zone ${z.id} is too large for one Google Sheet cell. Split it into smaller zones.`;
    }
  }
  return '';
}

/** Returns an error message if any of these zones still has a distributor. */
function checkZonesAreVacant(zoneIds) {
  const occupied = new Set(readColumn(getSS().getSheetByName(SHEETS.DISTRIBUTORS), 'zoneId'));
  const hit = zoneIds.find((id) => occupied.has(String(id)));
  return hit ? `Zone ${hit} has an active distributor. Remove the distributor first.` : '';
}

/** Keeps the Zones sheet in step with the district assignment. owners: Map districtId -> name */
function setZoneOwners(owners) {
  const sheet = getSS().getSheetByName(SHEETS.ZONES);
  const districtIds = readColumn(sheet, 'districtId');
  if (districtIds.length === 0) return;
  const current = readColumn(sheet, 'managedBy');
  const next = current.map((name, i) => [owners.has(districtIds[i]) ? owners.get(districtIds[i]) : name]);
  if (next.every((r, i) => r[0] === current[i])) return;
  sheet.getRange(2, getHeaders(sheet).indexOf('managedBy') + 1, next.length, 1).setValues(next);
}

/** ORD-x and HIS-x written together share x. */
function pairKey(id) {
  return String(id).replace(/^(ORD|HIS)-/, '');
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'ping') {
    return jsonResponse({ ok: true, apiVersion: API_VERSION, app: 'GAZI WELLNESS PVT LTD Distribution API', time: new Date().toISOString() });
  }
  if (action === 'init') {
    return jsonResponse(runLocked(setupSheets));
  }
  // A small answer the open app asks for every minute, so a rejected device stops at once
  if (action === 'access') {
    const deviceId = String(e.parameter.deviceId || '').trim();
    const userId = String(e.parameter.userId || '').trim();
    const user = sheetToObjects(SHEETS.USERS).find((u) => String(u.id).trim() === userId);
    const device = sheetToObjects(SHEETS.DEVICES).find(
      (d) => String(d.deviceId).trim() === deviceId && String(d.userId).trim() === userId
    );
    return jsonResponse({
      ok: true,
      active: Boolean(user) && (user.active === true || String(user.active).toUpperCase() === 'TRUE'),
      status: device ? String(device.status || 'pending').trim().toLowerCase() : 'unknown',
      districts: sheetToObjects(SHEETS.ASSIGNMENTS).filter((a) => String(a.telecallerId).trim() === userId).map((a) => String(a.districtId)),
    });
  }
  if (action === 'bootstrap') {
    if (needsSetup()) {
      const setup = runLocked(() => (needsSetup() ? setupSheets() : { ok: true }));
      if (!setup.ok) return jsonResponse(setup);
    }
    return jsonResponse({
      ok: true,
      apiVersion: API_VERSION,
      users: sheetToObjects(SHEETS.USERS).map((u) => ({
        id: u.id, name: u.name, username: u.username, role: u.role, phone: u.phone, active: u.active
      })),
      devices: sheetToObjects(SHEETS.DEVICES).map((d) => ({
        ...d,
        deviceId: String(d.deviceId || '').trim(),
        userId: String(d.userId || '').trim(),
        status: String(d.status || 'pending').trim().toLowerCase(),
      })),
      assignments: sheetToObjects(SHEETS.ASSIGNMENTS),
      zones: sheetToObjects(SHEETS.ZONES),
      distributors: sheetToObjects(SHEETS.DISTRIBUTORS),
      orders: sheetToObjects(SHEETS.ORDERS),
      history: sheetToObjects(SHEETS.HISTORY),
    });
  }
  return jsonResponse({ ok: false, error: 'Unknown GET action' });
}

function verifyDeviceAndRole(username, password, deviceId, deviceLabel) {
  const users = sheetToObjects(SHEETS.USERS);
  const user = users.find((u) => String(u.username).toLowerCase() === String(username).toLowerCase() && String(u.password) === String(password) && (u.active === true || u.active === 'TRUE'));
  if (!user) return { ok: false, error: 'Invalid username or password' };

  const devices = sheetToObjects(SHEETS.DEVICES);
  const existing = devices.find(
    (d) => String(d.deviceId).trim() === String(deviceId).trim() && String(d.userId).trim() === String(user.id).trim()
  );

  // First-ever Super Admin device auto-registers as approved if no approved super_admin device exists yet
  const anyApprovedSuper = devices.some(
    (d) => String(d.role).trim() === 'super_admin' && String(d.status).trim().toLowerCase() === 'approved'
  );
  if (!existing && user.role === 'super_admin' && !anyApprovedSuper) {
    const dev = {
      deviceId,
      userId: user.id,
      userName: user.name,
      role: user.role,
      deviceLabel: deviceLabel || 'Primary Super Admin Browser',
      status: 'approved',
      requestedAt: new Date().toISOString(),
      approvedAt: new Date().toISOString(),
    };
    upsertDeviceRow(dev);
    return { ok: true, user: { id: user.id, name: user.name, username: user.username, role: user.role, phone: user.phone, active: true }, deviceStatus: 'approved' };
  }

  if (!existing) {
    upsertDeviceRow({
      deviceId,
      userId: user.id,
      userName: user.name,
      role: user.role,
      deviceLabel: deviceLabel || 'Web Device',
      status: 'pending',
      requestedAt: new Date().toISOString(),
      approvedAt: '',
    });
    return { ok: false, code: 'DEVICE_PENDING', deviceId, error: 'Device not authorized. Pending Super Admin approval.' };
  }

  const normalizedStatus = String(existing.status || '').trim().toLowerCase();
  if (normalizedStatus !== 'approved') {
    // Signing in on a rejected device sends a new request
    if (normalizedStatus !== 'pending') {
      upsertDeviceRow({ ...existing, status: 'pending', requestedAt: new Date().toISOString(), approvedAt: '' });
    }
    return { ok: false, code: 'DEVICE_PENDING', deviceId, error: 'Device not authorized. Pending Super Admin approval.' };
  }

  return {
    ok: true,
    user: { id: user.id, name: user.name, username: user.username, role: user.role, phone: user.phone, active: true },
    deviceStatus: 'approved',
  };
}

/** One write at a time. fn returns a plain result object. */
function runLocked(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return { ok: false, code: 'BUSY', error: 'Google Sheet is busy with another save. Try again.' };
  }
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    return jsonResponse(
      runLocked(() => {
        // Without this, the first save after a script update would drop values for columns not added yet
        if (needsSetup()) setupSheets();
        return handlePost(body);
      })
    );
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

/** Handles one write. Runs inside the lock and returns a plain result object. */
function handlePost(body) {
  const { action, actorRole, actorDeviceId, payload } = body;

  if (action === 'login') {
    return verifyDeviceAndRole(payload.username, payload.password, payload.deviceId, payload.deviceLabel);
  }

  if (action === 'resetSuperAdminPassword') {
    const users = sheetToObjects(SHEETS.USERS);
    const user = users.find(
      (u) =>
        String(u.username).trim().toLowerCase() === String(payload.username || '').trim().toLowerCase() &&
        String(u.role).trim() === 'super_admin'
    );
    if (!user) {
      return { ok: false, error: 'SuperAdmin account not found. Only SuperAdmin can reset password here.' };
    }
    const props = PropertiesService.getScriptProperties();
    const expectedKey = props.getProperty('SA_RECOVERY_KEY') || 'GAZI-OSAMA-2026';
    if (String(payload.recoveryKey || '').trim() !== expectedKey) {
      return { ok: false, error: 'Invalid Master Recovery Key.' };
    }
    if (!payload.newPassword || String(payload.newPassword).length < 6) {
      return { ok: false, error: 'New password must be at least 6 characters.' };
    }
    upsertRow(SHEETS.USERS, 'id', user.id, { ...user, password: String(payload.newPassword) });
    return { ok: true, userId: user.id };
  }

  // Server-side guard: Telecaller is strictly 100% View-Only
  if (actorRole === 'telecaller') {
    return { ok: false, error: 'Permission denied: Telecaller is 100% View-Only.' };
  }

  // A rejected device cannot save, even while the app is still open on it
  const ownRows = sheetToObjects(SHEETS.DEVICES).filter((d) => String(d.deviceId).trim() === String(actorDeviceId || '').trim());
  if (ownRows.length > 0 && !ownRows.some((d) => String(d.status).trim().toLowerCase() === 'approved')) {
    return { ok: false, code: 'DEVICE_REVOKED', error: 'This device is not approved. Sign in again to send a request.' };
  }

  if (action === 'setSuperAdminRecoveryKey') {
    if (actorRole !== 'super_admin') return { ok: false, error: 'Only Super Admin can update recovery key.' };
    if (!payload.recoveryKey || String(payload.recoveryKey).trim().length < 6) {
      return { ok: false, error: 'Recovery key must be at least 6 characters.' };
    }
    PropertiesService.getScriptProperties().setProperty('SA_RECOVERY_KEY', String(payload.recoveryKey).trim());
    return { ok: true };
  }

  if (action === 'approveDevice' || action === 'revokeDevice') {
    if (actorRole !== 'super_admin') return { ok: false, error: 'Only Super Admin can manage devices.' };
    const devices = sheetToObjects(SHEETS.DEVICES);
    const matches = devices.filter(
      (d) =>
        String(d.deviceId).trim() === String(payload.deviceId).trim() &&
        (!payload.userId || String(d.userId).trim() === String(payload.userId).trim())
    );
    if (matches.length === 0) return { ok: false, error: 'Device not found in Google Sheet.' };
    const nextStatus = action === 'approveDevice' ? 'approved' : 'revoked';
    matches.forEach((target) => {
      target.status = nextStatus;
      if (nextStatus === 'approved') target.approvedAt = new Date().toISOString();
      upsertDeviceRow(target);
    });
    return { ok: true, device: matches[0], updatedCount: matches.length };
  }

  if (action === 'saveUser') {
    if (actorRole !== 'super_admin') return { ok: false, error: 'Only Super Admin can manage users.' };
    const stored = sheetToObjects(SHEETS.USERS).find((u) => String(u.id) === String(payload.id));
    // The app never receives passwords, so an edit without one means "keep the current password"
    const password = payload.password ? String(payload.password) : stored ? stored.password : '';
    if (!password) return { ok: false, error: 'Enter a password for this new account.' };
    upsertRow(SHEETS.USERS, 'id', payload.id, { ...(stored || {}), ...payload, password });
    return { ok: true };
  }

  if (action === 'saveZone') {
    const problem = checkZonesBeforeWrite([payload]);
    if (problem) return { ok: false, error: problem };
    upsertRow(SHEETS.ZONES, 'id', payload.id, zoneToRow(payload));
    return { ok: true };
  }

  if (action === 'deleteZone') {
    const problem = checkZonesAreVacant([payload.zoneId]);
    if (problem) return { ok: false, error: problem };
    deleteRowByKey(SHEETS.ZONES, 'id', payload.zoneId);
    return { ok: true };
  }

  if (action === 'replaceDistrictZones') {
    const zones = payload.zones || [];
    if (zones.some((z) => String(z.districtId) !== String(payload.districtId))) {
      return { ok: false, error: 'These zones do not all belong to this district.' };
    }
    const keep = new Set(zones.map((z) => String(z.id)));
    const zoneSheet = getSS().getSheetByName(SHEETS.ZONES);
    const districtIds = readColumn(zoneSheet, 'districtId');
    const stale = readColumn(zoneSheet, 'id').filter(
      (id, i) => districtIds[i] === String(payload.districtId) && !keep.has(id)
    );
    const problem = checkZonesBeforeWrite(zones) || checkZonesAreVacant(stale);
    if (problem) return { ok: false, error: problem };
    // Write first and delete second: a failure half way leaves extra rows, never missing ones
    upsertRows(SHEETS.ZONES, 'id', zones.map(zoneToRow));
    deleteRowsByKeys(SHEETS.ZONES, 'id', stale);
    return { ok: true, count: zones.length };
  }

  if (action === 'saveOrder') {
    upsertRow(SHEETS.ORDERS, 'id', payload.id, payload);
    return { ok: true };
  }

  if (action === 'updateOrderStatus') {
    const stored = sheetToObjects(SHEETS.ORDERS).find((o) => String(o.id) === String(payload.orderId));
    const order = stored || payload.order;
    if (!order) return { ok: false, error: `Order ${payload.orderId} is not in the Google Sheet.` };
    upsertRow(SHEETS.ORDERS, 'id', payload.orderId, { ...order, status: payload.status });
    return { ok: true };
  }

  if (action === 'deleteOrder') {
    deleteRowByKey(SHEETS.ORDERS, 'id', payload.orderId);
    // Its history row would otherwise bring the order back on the next sync
    const paired = sheetToObjects(SHEETS.HISTORY)
      .filter(
        (h) =>
          h.outcome !== 'removed' &&
          pairKey(h.id) === pairKey(payload.orderId) &&
          (!payload.zoneId || String(h.zoneId) === String(payload.zoneId))
      )
      .map((h) => h.id);
    deleteRowsByKeys(SHEETS.HISTORY, 'id', paired);
    return { ok: true };
  }

  if (action === 'saveDistributorAndOrder') {
    if (payload.distributor) {
      upsertRow(SHEETS.DISTRIBUTORS, 'zoneId', payload.zoneId, {
        ...payload.distributor,
        zoneId: payload.zoneId,
        updatedAt: new Date().toISOString(),
      });
    }
    if (payload.order) {
      upsertRow(SHEETS.ORDERS, 'id', payload.order.id, payload.order);
    }
    if (payload.historyEntry) {
      upsertRow(SHEETS.HISTORY, 'id', payload.historyEntry.id, payload.historyEntry);
    }
    return { ok: true };
  }

  if (action === 'removeDistributor') {
    deleteRowByKey(SHEETS.DISTRIBUTORS, 'zoneId', payload.zoneId);
    // Orders stay: they are the sales record used for performance and salary
    if (payload.historyEntry) {
      upsertRow(SHEETS.HISTORY, 'id', payload.historyEntry.id, payload.historyEntry);
    }
    return { ok: true };
  }

  if (action === 'updateDistributorProfile') {
    if (payload.distributor) {
      upsertRow(SHEETS.DISTRIBUTORS, 'zoneId', payload.zoneId, {
        ...payload.distributor,
        zoneId: payload.zoneId,
        updatedAt: new Date().toISOString(),
      });
    }
    if (payload.zone) {
      const problem = checkZonesBeforeWrite([payload.zone]);
      if (problem) return { ok: false, error: problem };
      upsertRow(SHEETS.ZONES, 'id', payload.zone.id, zoneToRow(payload.zone));
    }
    return { ok: true };
  }

  if (action === 'assignDistricts') {
    const assignments = payload.assignments || [];
    upsertRows(SHEETS.ASSIGNMENTS, 'districtId', assignments);
    setZoneOwners(new Map(assignments.map((a) => [String(a.districtId), a.telecallerName])));
    return { ok: true };
  }

  if (action === 'unassignDistrict') {
    deleteRowByKey(SHEETS.ASSIGNMENTS, 'districtId', payload.districtId);
    setZoneOwners(new Map([[String(payload.districtId), 'Unassigned']]));
    return { ok: true };
  }

  if (action === 'resetTestDatabase') {
    if (actorRole !== 'super_admin') return { ok: false, error: 'Only Super Admin can reset data.' };
    [SHEETS.ZONES, SHEETS.DISTRIBUTORS, SHEETS.ORDERS, SHEETS.HISTORY, SHEETS.ASSIGNMENTS].forEach((name) => {
      const s = getSS().getSheetByName(name);
      if (s && s.getLastRow() > 1) {
        s.deleteRows(2, s.getLastRow() - 1);
      }
    });

    if (Array.isArray(payload.users) && payload.users.length > 0) {
      const us = getSS().getSheetByName(SHEETS.USERS);
      if (us && us.getLastRow() > 1) {
        us.deleteRows(2, us.getLastRow() - 1);
      }
      payload.users.forEach((u) => upsertRow(SHEETS.USERS, 'id', u.id, u));
    }

    (payload.assignments || []).forEach((a) => upsertRow(SHEETS.ASSIGNMENTS, 'districtId', a.districtId, a));

    (payload.zones || []).forEach((z) => {
      upsertRow(SHEETS.ZONES, 'id', z.id, zoneToRow(z));
      if (z.distributor) {
        upsertRow(SHEETS.DISTRIBUTORS, 'zoneId', z.id, {
          ...z.distributor,
          zoneId: z.id,
          updatedAt: new Date().toISOString(),
        });
      }
      if (z.activeOrder) {
        upsertRow(SHEETS.ORDERS, 'id', z.activeOrder.id, z.activeOrder);
      }
      (z.history || []).forEach((h) => upsertRow(SHEETS.HISTORY, 'id', h.id, h));
    });

    (payload.devices || []).forEach((d) => upsertDeviceRow(d));
    return { ok: true, zonesCount: (payload.zones || []).length };
  }

  return { ok: false, error: 'Unknown POST action' };
}

// ---------------------------------------------------------------------------
// New zone plan. It lives in its own tab, "Zones_New". The app never reads that tab, and the team's "Zones" tab
// stays as it is until someone chooses "Use the new zones" in the menu. That step only renames the team's tab.
// ---------------------------------------------------------------------------
const NEW_ZONES_TAB = 'Zones_New';
const TEAM_COPY_PREFIX = 'Zones_Team_';

/** Adds the "Gazi Zones" menu to the Google Sheet. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Gazi Zones')
    .addItem('1. Check the new zones (changes nothing)', 'menuCheckNewZones')
    .addItem('2. Use the new zones (keeps a copy of the team zones)', 'menuUseNewZones')
    .addItem('3. Go back to the team zones', 'menuGoBackToTeamZones')
    .addToUi();
}

function menuCheckNewZones() {
  const plan = planNewZones();
  SpreadsheetApp.getUi().alert(plan.ok ? plan.message : `Problem: ${plan.error}`);
}

function menuUseNewZones() {
  const ui = SpreadsheetApp.getUi();
  const plan = planNewZones();
  if (!plan.ok) return ui.alert(`Nothing was changed. ${plan.error}`);
  if (ui.alert('Use the new zones?', plan.message, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const res = runLocked(useNewZones);
  ui.alert(res.ok ? res.message : `Not finished: ${res.error}`);
}

function menuGoBackToTeamZones() {
  const ui = SpreadsheetApp.getUi();
  const copy = latestTeamCopy();
  if (!copy) return ui.alert('There is no copy of the team zones.');
  const text = `The Zones tab will be replaced by "${copy.getName()}". The present zones stay in their own tab.`;
  if (ui.alert('Go back to the team zones?', text, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const res = runLocked(goBackToTeamZones);
  ui.alert(res.ok ? res.message : `Not finished: ${res.error}`);
}

function readRecords(sheet) {
  const headers = getHeaders(sheet);
  const rows = sheet.getLastRow() - 1;
  if (rows < 1) return [];
  return sheet
    .getRange(2, 1, rows, headers.length)
    .getValues()
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])))
    .filter((r) => String(r.id) !== '');
}

/** Works out the Zones tab after the switch. Districts with a distributor or a past order keep the team's zones. */
function planNewZones() {
  const ss = getSS();
  const newSheet = ss.getSheetByName(NEW_ZONES_TAB);
  if (!newSheet) return { ok: false, error: `The tab "${NEW_ZONES_TAB}" is missing. Import the file first.` };
  const headers = getHeaders(newSheet);
  const missing = SCHEMAS[SHEETS.ZONES].filter((h) => headers.indexOf(h) < 0);
  if (missing.length > 0) return { ok: false, error: `The tab "${NEW_ZONES_TAB}" has no column ${missing.join(', ')}.` };
  const fresh = readRecords(newSheet);
  if (fresh.length === 0) return { ok: false, error: `The tab "${NEW_ZONES_TAB}" is empty.` };
  if (new Set(fresh.map((z) => String(z.id))).size !== fresh.length) return { ok: false, error: 'A zone number is there twice.' };

  const team = readRecords(ss.getSheetByName(SHEETS.ZONES));
  // A second run would keep the new zones as "the team's" and going back would then bring the wrong list
  const newIds = new Set(fresh.map((z) => String(z.id)));
  if (team.filter((z) => newIds.has(String(z.id))).length > team.length / 2) {
    return { ok: false, error: 'The new zones are already in use. To start again, first go back to the team zones.' };
  }
  const occupied = new Set(
    [SHEETS.DISTRIBUTORS, SHEETS.ORDERS, SHEETS.HISTORY].flatMap((name) => readColumn(ss.getSheetByName(name), 'zoneId'))
  );
  const homeOf = (cityId) => String(cityId).replace(/-T\d+(x\d+)?(-.*)?$/, '');
  const districtsOf = (z) => Array.from(new Set([String(z.districtId)].concat(JSON.parse(z.cityIdsJson || '[]').map(homeOf))));
  const reach = fresh.map(districtsOf);
  const kept = new Set();
  team.filter((z) => occupied.has(String(z.id))).forEach((z) => districtsOf(z).forEach((d) => kept.add(d)));
  // A new zone over two districts can only be used when both change
  for (let before = -1; before !== kept.size; ) {
    before = kept.size;
    reach.forEach((ds) => {
      if (ds.some((d) => kept.has(d))) ds.forEach((d) => kept.add(d));
    });
  }
  const covered = new Set();
  reach.forEach((ds) => ds.forEach((d) => covered.add(d)));
  const use = fresh.filter((z, i) => !reach[i].some((d) => kept.has(d)));
  const stay = team.filter((z) => kept.has(String(z.districtId)) || !covered.has(String(z.districtId)));
  const owners = new Map();
  readRecordsByKey(SHEETS.ASSIGNMENTS, 'districtId').forEach((a) => owners.set(String(a.districtId), a.telecallerName));
  const rows = stay.concat(
    use.map((z) => {
      const row = { ...z, managedBy: owners.get(String(z.districtId)) || 'Unassigned' };
      // The import may have stored the numbers as text
      NUMBER_COLS.forEach((c) => {
        if (c in row && row[c] !== '') row[c] = Number(row[c]);
      });
      return row;
    })
  );
  if (new Set(rows.map((z) => String(z.id))).size !== rows.length) return { ok: false, error: 'Two zones would have the same number.' };
  return {
    ok: true,
    rows,
    teamCount: team.length,
    message:
      `${team.length} team zones now. After the switch: ${rows.length} zones, ${use.length} new and ${stay.length} from the team.` +
      (kept.size > 0 ? ` ${kept.size} districts keep the team's zones because of a distributor or a past order.` : '') +
      ' The team zones stay safe in their own tab.',
  };
}

function readRecordsByKey(sheetName, key) {
  const sheet = getSS().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const headers = getHeaders(sheet);
  return sheet
    .getRange(2, 1, sheet.getLastRow() - 1, headers.length)
    .getValues()
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])))
    .filter((r) => String(r[key]) !== '');
}

function latestTeamCopy() {
  const names = getSS().getSheets().map((s) => s.getName()).filter((n) => n.indexOf(TEAM_COPY_PREFIX) === 0).sort();
  return names.length > 0 ? getSS().getSheetByName(names[names.length - 1]) : null;
}

const stampedName = (prefix) => prefix + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd_HH-mm-ss');

/** Builds the new list in a tab of its own. The team's tab is renamed, never written to, so nothing in it can be lost. */
function useNewZones() {
  if (needsSetup()) setupSheets();
  const plan = planNewZones();
  if (!plan.ok) return plan;
  const ss = getSS();
  const team = ss.getSheetByName(SHEETS.ZONES);
  const headers = getHeaders(team);
  const unfinished = ss.getSheetByName('Zones_Building');
  if (unfinished) ss.deleteSheet(unfinished);
  const fresh = ss.insertSheet('Zones_Building');
  fresh.appendRow(headers);
  const cell = (z, h) => {
    const v = z[h] !== undefined && z[h] !== null ? z[h] : '';
    // A drawing too long for one cell cannot be written again. The app draws the zone from its talukas.
    return h === 'polygonJson' && String(v).length >= MAX_CELL_CHARS ? '[]' : v;
  };
  writeRows(fresh, 2, headers, plan.rows.map((z) => headers.map((h) => cell(z, h))));
  SpreadsheetApp.flush();
  if (fresh.getLastRow() !== plan.rows.length + 1) return { ok: false, error: 'The new list is not complete. The team zones are still in use.' };
  const name = stampedName(TEAM_COPY_PREFIX);
  team.setName(name);
  fresh.setName(SHEETS.ZONES);
  SpreadsheetApp.flush();
  return { ok: true, message: `Done: ${plan.rows.length} zones. The team's ${plan.teamCount} zones are safe in the tab "${name}".` };
}

function goBackToTeamZones() {
  const from = latestTeamCopy();
  if (!from) return { ok: false, error: 'There is no copy of the team zones.' };
  const ids = new Set(readColumn(from, 'id'));
  if (ids.size === 0) return { ok: false, error: 'The copy of the team zones is empty.' };
  const present = new Set(readColumn(getSS().getSheetByName(SHEETS.ZONES), 'id'));
  const lost = [SHEETS.DISTRIBUTORS, SHEETS.ORDERS, SHEETS.HISTORY]
    .flatMap((name) => readColumn(getSS().getSheetByName(name), 'zoneId'))
    .filter((id) => present.has(id) && !ids.has(id));
  if (lost.length > 0) {
    const names = Array.from(new Set(lost)).slice(0, 5).join(', ');
    return { ok: false, error: `New zones already have a distributor or an order: ${names}. Move them first.` };
  }
  const copy = from.copyTo(getSS());
  SpreadsheetApp.flush();
  if (copy.getLastRow() !== from.getLastRow()) return { ok: false, error: 'The copy is not complete. Nothing was changed.' };
  getSS().getSheetByName(SHEETS.ZONES).setName(stampedName('Zones_Before_Going_Back_'));
  copy.setName(SHEETS.ZONES);
  SpreadsheetApp.flush();
  return { ok: true, message: `Done: the team zones are back from "${from.getName()}".` };
}
