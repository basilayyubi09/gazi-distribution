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

function getSS() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function setupSheets() {
  const ss = getSS();
  const schemas = {
    [SHEETS.USERS]: ['id', 'name', 'username', 'password', 'role', 'phone', 'active'],
    [SHEETS.DEVICES]: ['deviceId', 'userId', 'userName', 'role', 'deviceLabel', 'status', 'requestedAt', 'approvedAt'],
    [SHEETS.ASSIGNMENTS]: ['districtId', 'districtName', 'stateId', 'telecallerId', 'telecallerName', 'assignedAt'],
    [SHEETS.ZONES]: ['id', 'stateId', 'stateName', 'districtId', 'districtName', 'name', 'areaKm2', 'population', 'targetPackets', 'defaultValidityDays', 'alertDaysThreshold', 'managedBy', 'cityIdsJson', 'citiesJson', 'polygonJson', 'centerJson'],
    [SHEETS.DISTRIBUTORS]: ['id', 'zoneId', 'firmName', 'ownerName', 'phone', 'city', 'gstNumber', 'updatedAt'],
    [SHEETS.ORDERS]: ['id', 'zoneId', 'distributorName', 'packets', 'validityDays', 'startDate', 'endDate', 'managedBy', 'createdAt', 'notes'],
    [SHEETS.HISTORY]: ['id', 'zoneId', 'distributorName', 'phone', 'startDate', 'endDate', 'totalPackets', 'outcome', 'note'],
  };

  Object.keys(schemas).forEach((name) => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(schemas[name]);
      sheet.getRange(1, 1, 1, schemas[name].length).setFontWeight('bold');
    }
  });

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
      obj[h] = row[i];
    });
    return obj;
  });
}

function upsertRow(sheetName, keyCol, keyVal, recordObj) {
  const sheet = getSS().getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const keyIdx = headers.indexOf(keyCol);
  const rowValues = headers.map((h) => (recordObj[h] !== undefined ? recordObj[h] : ''));

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][keyIdx]) === String(keyVal)) {
      sheet.getRange(r + 1, 1, 1, headers.length).setValues([rowValues]);
      return;
    }
  }
  sheet.appendRow(rowValues);
}

function upsertDeviceRow(recordObj) {
  const sheet = getSS().getSheetByName(SHEETS.DEVICES);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const devIdx = headers.indexOf('deviceId');
  const userIdx = headers.indexOf('userId');
  const rowValues = headers.map((h) => (recordObj[h] !== undefined ? recordObj[h] : ''));

  let updatedFirst = false;
  for (let r = data.length - 1; r >= 1; r--) {
    const sameDev = String(data[r][devIdx]).trim() === String(recordObj.deviceId).trim();
    const sameUser = !recordObj.userId || String(data[r][userIdx]).trim() === String(recordObj.userId).trim();
    if (sameDev && sameUser) {
      if (!updatedFirst) {
        sheet.getRange(r + 1, 1, 1, headers.length).setValues([rowValues]);
        updatedFirst = true;
      } else {
        sheet.deleteRow(r + 1);
      }
    }
  }
  if (!updatedFirst) {
    sheet.appendRow(rowValues);
  }
}

function deleteRowByKey(sheetName, keyCol, keyVal) {
  const sheet = getSS().getSheetByName(sheetName);
  if (!sheet) return;
  const data = sheet.getDataRange().getValues();
  const keyIdx = data[0].indexOf(keyCol);
  for (let r = data.length - 1; r >= 1; r--) {
    if (String(data[r][keyIdx]) === String(keyVal)) {
      sheet.deleteRow(r + 1);
    }
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'ping') {
    return jsonResponse({ ok: true, app: 'GAZI WELLNESS PVT LTD Distribution API', time: new Date().toISOString() });
  }
  if (action === 'init') {
    return jsonResponse(setupSheets());
  }
  if (action === 'bootstrap') {
    setupSheets();
    return jsonResponse({
      ok: true,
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
    return { ok: false, code: normalizedStatus === 'revoked' ? 'DEVICE_REVOKED' : 'DEVICE_PENDING', deviceId, error: `Device status: ${normalizedStatus}` };
  }

  return {
    ok: true,
    user: { id: user.id, name: user.name, username: user.username, role: user.role, phone: user.phone, active: true },
    deviceStatus: 'approved',
  };
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const { action, actorRole, actorDeviceId, payload } = body;

    if (action === 'login') {
      setupSheets();
      return jsonResponse(verifyDeviceAndRole(payload.username, payload.password, payload.deviceId, payload.deviceLabel));
    }

    if (action === 'resetSuperAdminPassword') {
      setupSheets();
      const users = sheetToObjects(SHEETS.USERS);
      const user = users.find(
        (u) =>
          String(u.username).trim().toLowerCase() === String(payload.username || '').trim().toLowerCase() &&
          String(u.role).trim() === 'super_admin'
      );
      if (!user) {
        return jsonResponse({ ok: false, error: 'SuperAdmin account not found. Only SuperAdmin can reset password here.' });
      }
      const props = PropertiesService.getScriptProperties();
      const expectedKey = props.getProperty('SA_RECOVERY_KEY') || 'GAZI-OSAMA-2026';
      if (String(payload.recoveryKey || '').trim() !== expectedKey) {
        return jsonResponse({ ok: false, error: 'Invalid Master Recovery Key.' });
      }
      if (!payload.newPassword || String(payload.newPassword).length < 6) {
        return jsonResponse({ ok: false, error: 'New password must be at least 6 characters.' });
      }
      upsertRow(SHEETS.USERS, 'id', user.id, { ...user, password: String(payload.newPassword) });
      return jsonResponse({ ok: true, userId: user.id });
    }

    // Server-side guard: Telecaller is strictly 100% View-Only
    if (actorRole === 'telecaller') {
      return jsonResponse({ ok: false, error: 'Permission denied: Telecaller is 100% View-Only.' });
    }

    if (action === 'setSuperAdminRecoveryKey') {
      if (actorRole !== 'super_admin') return jsonResponse({ ok: false, error: 'Only Super Admin can update recovery key.' });
      if (!payload.recoveryKey || String(payload.recoveryKey).trim().length < 6) {
        return jsonResponse({ ok: false, error: 'Recovery key must be at least 6 characters.' });
      }
      PropertiesService.getScriptProperties().setProperty('SA_RECOVERY_KEY', String(payload.recoveryKey).trim());
      return jsonResponse({ ok: true });
    }

    if (action === 'approveDevice' || action === 'revokeDevice') {
      if (actorRole !== 'super_admin') return jsonResponse({ ok: false, error: 'Only Super Admin can manage devices.' });
      const devices = sheetToObjects(SHEETS.DEVICES);
      const matches = devices.filter(
        (d) =>
          String(d.deviceId).trim() === String(payload.deviceId).trim() &&
          (!payload.userId || String(d.userId).trim() === String(payload.userId).trim())
      );
      if (matches.length === 0) return jsonResponse({ ok: false, error: 'Device not found in Google Sheet.' });
      const nextStatus = action === 'approveDevice' ? 'approved' : 'revoked';
      matches.forEach((target) => {
        target.status = nextStatus;
        if (nextStatus === 'approved') target.approvedAt = new Date().toISOString();
        upsertDeviceRow(target);
      });
      return jsonResponse({ ok: true, device: matches[0], updatedCount: matches.length });
    }

    if (action === 'saveUser') {
      if (actorRole !== 'super_admin') return jsonResponse({ ok: false, error: 'Only Super Admin can manage users.' });
      upsertRow(SHEETS.USERS, 'id', payload.id, payload);
      return jsonResponse({ ok: true });
    }

    if (action === 'saveZone') {
      upsertRow(SHEETS.ZONES, 'id', payload.id, {
        ...payload,
        cityIdsJson: JSON.stringify(payload.cityIds || []),
        citiesJson: JSON.stringify(payload.cities || []),
        polygonJson: JSON.stringify(payload.polygon || []),
        centerJson: JSON.stringify(payload.center || []),
      });
      return jsonResponse({ ok: true });
    }

    if (action === 'deleteZone') {
      deleteRowByKey(SHEETS.ZONES, 'id', payload.zoneId);
      return jsonResponse({ ok: true });
    }

    if (action === 'replaceDistrictZones') {
      deleteRowByKey(SHEETS.ZONES, 'districtId', payload.districtId);
      (payload.zones || []).forEach((z) => {
        upsertRow(SHEETS.ZONES, 'id', z.id, {
          ...z,
          cityIdsJson: JSON.stringify(z.cityIds || []),
          citiesJson: JSON.stringify(z.cities || []),
          polygonJson: JSON.stringify(z.polygon || []),
          centerJson: JSON.stringify(z.center || []),
        });
      });
      return jsonResponse({ ok: true, count: (payload.zones || []).length });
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
      return jsonResponse({ ok: true });
    }

    if (action === 'removeDistributor') {
      deleteRowByKey(SHEETS.DISTRIBUTORS, 'zoneId', payload.zoneId);
      deleteRowByKey(SHEETS.ORDERS, 'zoneId', payload.zoneId);
      if (payload.historyEntry) {
        upsertRow(SHEETS.HISTORY, 'id', payload.historyEntry.id, payload.historyEntry);
      }
      return jsonResponse({ ok: true });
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
        upsertRow(SHEETS.ZONES, 'id', payload.zone.id, {
          ...payload.zone,
          cityIdsJson: JSON.stringify(payload.zone.cityIds || []),
          citiesJson: JSON.stringify(payload.zone.cities || []),
          polygonJson: JSON.stringify(payload.zone.polygon || []),
          centerJson: JSON.stringify(payload.zone.center || []),
        });
      }
      return jsonResponse({ ok: true });
    }

    if (action === 'assignDistricts') {
      (payload.assignments || []).forEach((a) => {
        upsertRow(SHEETS.ASSIGNMENTS, 'districtId', a.districtId, a);
      });
      return jsonResponse({ ok: true });
    }

    if (action === 'unassignDistrict') {
      deleteRowByKey(SHEETS.ASSIGNMENTS, 'districtId', payload.districtId);
      return jsonResponse({ ok: true });
    }

    if (action === 'resetTestDatabase') {
      if (actorRole !== 'super_admin') return jsonResponse({ ok: false, error: 'Only Super Admin can reset data.' });
      setupSheets();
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
        upsertRow(SHEETS.ZONES, 'id', z.id, {
          ...z,
          cityIdsJson: JSON.stringify(z.cityIds || []),
          citiesJson: JSON.stringify(z.cities || []),
          polygonJson: JSON.stringify(z.polygon || []),
          centerJson: JSON.stringify(z.center || []),
        });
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
      return jsonResponse({ ok: true, zonesCount: (payload.zones || []).length });
    }

    return jsonResponse({ ok: false, error: 'Unknown POST action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
