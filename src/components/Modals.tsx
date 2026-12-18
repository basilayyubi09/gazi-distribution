import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Eye, EyeOff, KeyRound, Lock, MessageCircle, Printer, Search, ShieldAlert, X } from 'lucide-react';
import type {
  ApprovedDevice,
  DistrictRecord,
  StateRecord,
  UserAccount,
  ZoneComputed,
} from '../types';
import {
  addDaysISO,
  buildWhatsAppAllotmentUrl,
  buildZoneTerritoryReportText,
  computeDistrictVoronoiPolygons,
  computePolygonCentroid,
  formatIN,
  formatLakhs,
  getExcludedDistrictTalukas,
  getZoneTerritoryCounts,
  isCityDuplicateOrCovered,
  partitionPolygonVoronoi,
  STATUS_COLORS,
  todayISO,
  ZONE_VISUAL_PALETTE,
} from '../utils/zoneLogic';
import { getSheetsApiUrl, getSuperAdminRecoveryKey, pushToGoogleSheets } from '../services/sheetsApi';
import { SEED_USERS } from '../data/seedData';
import { InstallAppButton } from './InstallAppWidget';

interface LoginGateProps {
  deviceId: string;
  deviceLabel: string;
  users: UserAccount[];
  devices: ApprovedDevice[];
  onLoginSuccess: (user: UserAccount) => void;
  onRegisterPendingDevice: (user: UserAccount) => void;
  onResetSuperAdminPassword?: (userId: string, newPassword: string) => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  deviceId,
  deviceLabel,
  users,
  devices,
  onLoginSuccess,
  onRegisterPendingDevice,
  onResetSuperAdminPassword,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pendingMsg, setPendingMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // SuperAdmin-Only Forgot Password state
  const [forgotMode, setForgotMode] = useState(false);
  const [saUser, setSaUser] = useState('Osama');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newSaPass, setNewSaPass] = useState('');
  const [confirmSaPass, setConfirmSaPass] = useState('');
  const [showSaResetPass, setShowSaResetPass] = useState(false);
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPendingMsg('');
    setLoading(true);

    const apiUrl = getSheetsApiUrl();
    if (apiUrl) {
      const res = await pushToGoogleSheets('login', '', deviceId, {
        username: username.trim(),
        password,
        deviceId,
        deviceLabel,
      });
      setLoading(false);
      if (res.ok && res.user) {
        onLoginSuccess(res.user);
        return;
      }
      if (res.code === 'DEVICE_PENDING') {
        const matchedUser = users.find((u) => u.username.toLowerCase() === username.trim().toLowerCase());
        if (matchedUser) onRegisterPendingDevice(matchedUser);
        setPendingMsg(
          `Device ${deviceId} is registered as Pending. Ask Super Admin to approve this Device ID in Command Center → Devices & Users.`
        );
        return;
      }
      if (res.code === 'DEVICE_REVOKED') {
        setError(`This device (${deviceId}) was revoked by Super Admin.`);
        return;
      }
      if (res.error) {
        const pool = [...users, ...SEED_USERS];
        const localMatch = pool.find(
          (u) =>
            u.username.toLowerCase() === username.trim().toLowerCase() &&
            u.active &&
            Boolean(u.password) &&
            u.password === password
        );
        // If Google Sheet still holds old unmigrated users, fall back to clean production credentials
        if (!localMatch) {
          setError(res.error);
          return;
        }
      }
    }

    setLoading(false);
    const pool = [...users, ...SEED_USERS];
    const user = pool.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.active
    );
    if (!user) {
      setError('Invalid username or account disabled.');
      return;
    }

    const expectedPass = user.password || '';
    if (!expectedPass || password !== expectedPass) {
      setError('Incorrect password.');
      return;
    }

    const matchDev = devices.find((d) => d.deviceId === deviceId && d.userId === user.id);
    const anySuperApproved = devices.some((d) => d.role === 'super_admin' && d.status === 'approved');
    if ((matchDev && matchDev.status === 'approved') || (!matchDev && user.role === 'super_admin' && !anySuperApproved)) {
      onLoginSuccess(user);
      return;
    }

    if (matchDev && matchDev.status === 'revoked') {
      setError(`This device (${deviceId}) was revoked by Super Admin.`);
      return;
    }

    if (!matchDev) {
      onRegisterPendingDevice(user);
    }
    setPendingMsg(
      `Device ${deviceId} is not yet authorized for ${user.name}. Share this Device ID with Super Admin to approve access.`
    );
  };

  const handleResetSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPendingMsg('');
    setSuccessMsg('');

    const target = users.find(
      (u) => u.username.toLowerCase() === saUser.trim().toLowerCase()
    );
    if (!target || target.role !== 'super_admin') {
      setError('Password reset is restricted to SuperAdmin only. Admins & Telecallers must contact SuperAdmin.');
      return;
    }
    if (newSaPass.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newSaPass !== confirmSaPass) {
      setError('New password and Confirm password do not match.');
      return;
    }

    setLoading(true);
    const apiUrl = getSheetsApiUrl();
    if (apiUrl) {
      const res = await pushToGoogleSheets('resetSuperAdminPassword', 'super_admin', deviceId, {
        username: saUser.trim(),
        recoveryKey: recoveryKey.trim(),
        newPassword: newSaPass,
      });
      if (res.ok) {
        setLoading(false);
        onResetSuperAdminPassword?.(target.id, newSaPass);
        setSuccessMsg('SuperAdmin password reset successfully! Sign in with your new password.');
        setUsername(target.username);
        setPassword('');
        setRecoveryKey('');
        setNewSaPass('');
        setConfirmSaPass('');
        setForgotMode(false);
        return;
      }
      if (res.error && !res.error.toLowerCase().includes('network') && !res.error.toLowerCase().includes('unknown')) {
        setLoading(false);
        setError(res.error);
        return;
      }
    }

    setLoading(false);
    if (recoveryKey.trim() !== getSuperAdminRecoveryKey()) {
      setError('Invalid Master Recovery Key.');
      return;
    }
    onResetSuperAdminPassword?.(target.id, newSaPass);
    setSuccessMsg('SuperAdmin password reset successfully! Sign in with your new password.');
    setUsername(target.username);
    setPassword('');
    setRecoveryKey('');
    setNewSaPass('');
    setConfirmSaPass('');
    setForgotMode(false);
  };

  if (forgotMode) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.18),transparent_55%)]" />
        <form
          onSubmit={handleResetSuperAdminSubmit}
          className="relative w-full max-w-md hud-glass rounded-3xl p-6 space-y-4 border border-amber-400/25"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white">SuperAdmin Password Reset</h2>
                <p className="text-[11px] text-amber-300 font-semibold">Restricted to SuperAdmin Only</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setForgotMode(false); setError(''); }}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300">
            Enter your SuperAdmin username and Master Recovery Key to set a new password. Admins &amp; Telecallers cannot reset passwords here.
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">SuperAdmin Username</label>
              <input
                value={saUser}
                onChange={(e) => setSaUser(e.target.value)}
                required
                placeholder="Osama"
                className="w-full rounded-xl bg-slate-900/80 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Master Recovery Key</label>
              <div className="relative">
                <input
                  type={showRecoveryKey ? 'text' : 'password'}
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  required
                  placeholder="Enter Master Recovery Key"
                  className="w-full rounded-xl bg-slate-900/80 border border-white/15 pl-3.5 pr-10 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowRecoveryKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  {showRecoveryKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">New Password</label>
              <div className="relative">
                <input
                  type={showSaResetPass ? 'text' : 'password'}
                  value={newSaPass}
                  onChange={(e) => setNewSaPass(e.target.value)}
                  required
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl bg-slate-900/80 border border-white/15 pl-3.5 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowSaResetPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  {showSaResetPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Confirm New Password</label>
              <input
                type={showSaResetPass ? 'text' : 'password'}
                value={confirmSaPass}
                onChange={(e) => setConfirmSaPass(e.target.value)}
                required
                placeholder="Re-enter new password"
                className="w-full rounded-xl bg-slate-900/80 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-sm transition cursor-pointer"
          >
            {loading ? 'Resetting Password...' : 'Reset SuperAdmin Password'}
          </button>
          <button
            type="button"
            onClick={() => { setForgotMode(false); setError(''); }}
            className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-xs cursor-pointer"
          >
            Back to Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.22),transparent_55%)]" />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md hud-glass rounded-3xl p-6 space-y-5 border border-white/15"
      >
        <div className="flex items-center gap-3.5">
          <img src="./gazi-logo.jpg" alt="Gazi Logo" className="w-14 h-14 rounded-full object-cover border-2 border-emerald-500/40" />
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-tight">GAZI WELLNESS PVT LTD</h1>
            <p className="text-xs text-emerald-400 font-medium">3D All-India Distribution Command Center</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs flex items-center justify-between gap-2">
          <div>
            <div className="text-slate-400">This Device ID (Super Admin Whitelist)</div>
            <div className="font-mono font-bold text-white mt-0.5">{deviceId}</div>
            <div className="text-[11px] text-slate-400">{deviceLabel}</div>
          </div>
          <Lock className="w-5 h-5 text-emerald-400 shrink-0" />
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-white/15 pl-3.5 pr-10 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex justify-end mt-1.5">
              <button
                type="button"
                onClick={() => { setForgotMode(true); setError(''); setSuccessMsg(''); }}
                className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
              >
                SuperAdmin Forgot Password?
              </button>
            </div>
          </div>
        </div>

        {successMsg && (
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" /> {successMsg}
          </div>
        )}
        {error && (
          <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}
        {pendingMsg && (
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs">
            {pendingMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm transition cursor-pointer"
        >
          {loading ? 'Verifying Device & Sheet...' : 'Verify Device & Sign In'}
        </button>

        <InstallAppButton fullWidth />

        <div className="text-[11px] text-slate-400 text-center">
          Authorized GAZI WELLNESS PVT LTD Staff Only · Device-Verified Access
        </div>
      </form>
    </div>
  );
};

interface DistributorModalProps {
  zone: ZoneComputed | null;
  allZones?: ZoneComputed[];
  mode: 'appoint' | 'reorder' | 'profile';
  telecallers: UserAccount[];
  onClose: () => void;
  onSave: (data: {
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
  }) => void;
}

export const DistributorModal: React.FC<DistributorModalProps> = ({
  zone,
  allZones = [],
  mode,
  telecallers,
  onClose,
  onSave,
}) => {
  if (!zone) return null;
  const today = todayISO();

  const [editTab, setEditTab] = useState<'order' | 'profile'>(mode === 'profile' ? 'profile' : 'order');
  const [firmName, setFirmName] = useState(zone.zone.distributor?.firmName || '');
  const [ownerName, setOwnerName] = useState(zone.zone.distributor?.ownerName || '');
  const [panNumber, setPanNumber] = useState(zone.zone.distributor?.panNumber || '');
  const [city, setCity] = useState(zone.zone.distributor?.city || zone.zone.cities[0]?.name || '');
  const [gstNumber, setGstNumber] = useState(zone.zone.distributor?.gstNumber || '');
  const [packets, setPackets] = useState(zone.zone.activeOrder?.packets || zone.zone.targetPackets || 6000);
  const [validityDays, setValidityDays] = useState(zone.zone.defaultValidityDays || 90);
  const [managedBy, setManagedBy] = useState(zone.zone.managedBy || telecallers[0]?.name || '');
  const [extendExisting, setExtendExisting] = useState(false);
  const [extraZoneIds, setExtraZoneIds] = useState<string[]>([]);
  const [showOtherDistrictZones, setShowOtherDistrictZones] = useState(false);

  const sameDistrictOtherZones = React.useMemo(
    () => allZones.filter((z) => z.zone.districtId === zone.zone.districtId && z.zone.id !== zone.zone.id),
    [allZones, zone.zone.districtId, zone.zone.id]
  );
  const otherDistrictVacantZones = React.useMemo(
    () =>
      allZones.filter(
        (z) =>
          z.zone.districtId !== zone.zone.districtId &&
          z.zone.stateId === zone.zone.stateId &&
          !z.zone.distributor
      ),
    [allZones, zone.zone.districtId, zone.zone.stateId]
  );
  const candidateExtraZones = showOtherDistrictZones
    ? [...sameDistrictOtherZones, ...otherDistrictVacantZones]
    : sameDistrictOtherZones;
  const selectedExtraPop = allZones
    .filter((z) => extraZoneIds.includes(z.zone.id))
    .reduce((sum, z) => sum + z.zone.population, 0);
  const totalSelectedZones = 1 + (editTab === 'order' ? extraZoneIds.length : 0);

  const startDate = today;
  const baseDate =
    extendExisting && zone.zone.activeOrder && zone.daysLeft > 0
      ? zone.zone.activeOrder.endDate
      : today;
  const endDate = addDaysISO(baseDate, validityDays);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            zoneId: zone.zone.id,
            extraZoneIds: editTab === 'order' && extraZoneIds.length > 0 ? extraZoneIds : undefined,
            firmName,
            ownerName,
            phone: zone.zone.distributor?.phone || '',
            panNumber: panNumber.trim().toUpperCase(),
            city,
            gstNumber,
            packets,
            validityDays,
            startDate,
            endDate,
            managedBy,
            extendExisting,
            profileOnly: mode !== 'appoint' && editTab === 'profile',
          });
        }}
        className="w-full max-w-lg hud-glass rounded-2xl p-4 sm:p-5 space-y-4 border border-white/15 text-xs my-auto max-h-[92vh] overflow-y-auto thin-scroll"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-emerald-400 font-bold">{zone.zone.id} · {zone.zone.name}</div>
            <h3 className="text-base font-bold text-white">
              {mode === 'appoint'
                ? 'Appoint New Distributor'
                : editTab === 'profile'
                  ? 'Edit Distributor Profile'
                  : 'Log Repeat Order / Renewal'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode !== 'appoint' && zone.zone.distributor && (
          <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setEditTab('order')}
              className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                editTab === 'order' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Log New / Repeat Order
            </button>
            <button
              type="button"
              onClick={() => setEditTab('profile')}
              className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                editTab === 'profile' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              Edit Profile Only (Keep Dates)
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-300 mb-1">Firm / Agency Name *</label>
            <input value={firmName} onChange={(e) => setFirmName(e.target.value)} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Owner / Contact Name *</label>
            <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">PAN Card (Optional)</label>
            <input
              value={panNumber}
              onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
              maxLength={10}
              placeholder="e.g. ABCDE1234F"
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          {editTab === 'order' && (
            <>
              <div>
                <label className="block text-slate-300 mb-1">Total Talbina Packets *</label>
                <input type="number" min={100} value={packets} onChange={(e) => setPackets(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Validity Duration (Days) *</label>
                <input type="number" min={7} value={validityDays} onChange={(e) => setValidityDays(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
              </div>
            </>
          )}
          <div>
            <label className="block text-slate-300 mb-1">Managed By (Telecaller)</label>
            <select value={managedBy} onChange={(e) => setManagedBy(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white">
              {telecallers.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
              <option value="Unassigned">Unassigned</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">GST Number (Optional)</label>
            <input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
        </div>

        {editTab === 'order' && candidateExtraZones.length > 0 && (
          <div className="p-3 rounded-xl bg-slate-950/90 border border-sky-400/25 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold text-sky-300 uppercase tracking-wider">
                  Assign Multiple Zones Together (Optional)
                </div>
                <div className="text-[10px] text-slate-400">
                  Tick extra zones to appoint this distributor on multiple zones in 1 click.
                </div>
              </div>
              {otherDistrictVacantZones.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOtherDistrictZones((v) => !v)}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-slate-200 font-bold cursor-pointer shrink-0"
                >
                  {showOtherDistrictZones ? 'Same District Only' : '+ Nearby Districts'}
                </button>
              )}
            </div>

            <div className="max-h-36 overflow-y-auto thin-scroll grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {candidateExtraZones.map((cz) => {
                const checked = extraZoneIds.includes(cz.zone.id);
                const occupied = Boolean(cz.zone.distributor);
                return (
                  <label
                    key={cz.zone.id}
                    className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition ${
                      checked
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                        : occupied
                          ? 'bg-amber-500/5 border-amber-500/20 text-slate-300'
                          : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setExtraZoneIds((prev) =>
                          prev.includes(cz.zone.id) ? prev.filter((id) => id !== cz.zone.id) : [...prev, cz.zone.id]
                        )
                      }
                      className="mt-0.5 accent-emerald-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[11px] truncate">
                        {cz.zone.id.split('-').pop()} · {cz.zone.name}
                      </div>
                      <div className="text-[9.5px] text-slate-400 truncate">
                        {cz.zone.districtName} · {formatLakhs(cz.zone.population)} ·{' '}
                        {occupied ? (
                          <span className="text-amber-300">Has: {cz.zone.distributor?.firmName}</span>
                        ) : (
                          <span className="text-emerald-300">Available</span>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {extraZoneIds.length > 0 && (
              <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>
                  Combined: <b>{totalSelectedZones} Zones</b> · {formatLakhs(zone.zone.population + selectedExtraPop)} Pop
                </span>
                <span>
                  {formatIN(packets)} pkts/zone = <b>{formatIN(packets * totalSelectedZones)} Total Pkts</b>
                </span>
              </div>
            )}
          </div>
        )}

        {editTab === 'order' && mode === 'reorder' && zone.daysLeft > 0 && (
          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <input type="checkbox" checked={extendExisting} onChange={(e) => setExtendExisting(e.target.checked)} className="accent-emerald-500" />
            <span className="text-slate-200">
              Extend from existing End Date ({zone.zone.activeOrder?.endDate}) instead of resetting from today
            </span>
          </label>
        )}

        {editTab === 'order' && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-emerald-300">
            <span>Validity Window: <b>{startDate}</b> → <b>{endDate}</b></span>
            <span className="font-bold">
              {totalSelectedZones > 1 ? `${totalSelectedZones} Zones turn GREEN` : 'Zone turns GREEN'}
            </span>
          </div>
        )}

        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer">
          {editTab === 'profile'
            ? 'Update Distributor Profile'
            : totalSelectedZones > 1
              ? `Save Distributor & Activate ${totalSelectedZones} Zones`
              : 'Save Distributor & Activate Zone'}
        </button>
      </form>
    </div>
  );
};

interface PosterModalProps {
  district: DistrictRecord | null;
  stateSlug?: string;
  zones: ZoneComputed[];
  onClose: () => void;
}

export const PosterModal: React.FC<PosterModalProps> = ({ district, stateSlug, zones, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [districtRing, setDistrictRing] = useState<[number, number][] | undefined>(undefined);
  const [colorMode, setColorMode] = useState<'poster' | 'status'>('poster');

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

  const drawPoster = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !district) return;
    const W = 1600;
    const rowCount = Math.max(1, zones.length);
    const dynamicRowH = rowCount <= 5 ? 104 : Math.max(70, Math.floor(540 / rowCount));
    const tableHeight = 60 + rowCount * (dynamicRowH + 10) + 125;
    const H = Math.max(960, 210 + tableHeight + 64);

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const totalDistVillages = district.cities.reduce(
      (sum, ct) => sum + ct.pincodes.reduce((ps, p) => ps + (p.villageCount || p.villages.length || 0), 0),
      0
    ) || district.villagesCount || 0;
    const avgPop = zones.length ? Math.round(district.population / zones.length) : district.population;

    // 1. Sky-tinted crisp light poster background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#eaf4fb');
    bgGrad.addColorStop(0.55, '#f8fafc');
    bgGrad.addColorStop(1, '#e2eef8');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft sun halo behind map
    const mapGlow = ctx.createRadialGradient(410, 490, 40, 410, 490, 440);
    mapGlow.addColorStop(0, 'rgba(255,255,255,0.92)');
    mapGlow.addColorStop(1, 'rgba(234,244,251,0)');
    ctx.fillStyle = mapGlow;
    ctx.fillRect(0, 120, 820, H - 170);

    // 2. Top Rounded Banner (<DISTRICT> DISTRICT – <N> DISTRIBUTOR ZONES)
    ctx.fillStyle = '#062c22';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(48, 22, W - 96, 84, 42);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px sans-serif';
    ctx.textAlign = 'center';
    const titlePrefix = `${district.name.toUpperCase()} DISTRICT `;
    const titleRest = `– ${zones.length} DISTRIBUTOR ZONES`;
    const fullW = ctx.measureText(titlePrefix + titleRest).width;
    const startX = W / 2 - fullW / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#facc15';
    ctx.fillText(titlePrefix, startX, 78);
    const prefixW = ctx.measureText(titlePrefix).width;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(titleRest, startX + prefixW, 78);

    // 3. Sub-header KPIs (Population, Area + Cities/Villages, Avg/Distributor)
    const drawKpi = (x: number, y: number, w: number, label: string, val: string) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#062c22';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 68, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 16, y + 24);

      ctx.fillStyle = '#020617';
      ctx.font = val.length > 15 ? '900 16px sans-serif' : '900 22px sans-serif';
      ctx.fillText(val, x + 16, y + 54);
    };

    drawKpi(48, 124, 240, `Total Population`, formatIN(district.population));
    drawKpi(300, 124, 240, `Total Area (${formatIN(district.areaKm2)} km²)`, `${district.citiesCount || district.cities.length} Cities · ~${formatIN(totalDistVillages)} Villages`);
    drawKpi(552, 124, 240, 'Avg Pop / Zone', formatIN(avgPop));

    // 4. LEFT HALF: REAL ORGANIC VORONOI MAP INSIDE DISTRICT GEOJSON
    const mapBox = { x: 48, y: 214, w: 740, h: H - 290 };
    const voronoiPolys =
      districtRing && districtRing.length >= 4 && zones.length > 0
        ? computeDistrictVoronoiPolygons(
            zones.map((cz) => cz.zone),
            districtRing
          )
        : zones.map((cz) => cz.zone.polygon || []);

    // Calculate bounding box across polygons (fallback to district.bbox)
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    const allPolys = voronoiPolys.filter((p) => p && p.length >= 3);
    allPolys.forEach((poly) =>
      poly.forEach(([lng, lat]) => {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
      })
    );
    if (!Number.isFinite(minLng) && district.bbox) {
      [minLng, minLat, maxLng, maxLat] = district.bbox;
    }

    const padX = 28;
    const padY = 28;
    const drawW = mapBox.w - padX * 2;
    const drawH = mapBox.h - padY * 2;
    const spanLng = Math.max(0.05, maxLng - minLng);
    const spanLat = Math.max(0.05, maxLat - minLat);
    const midLat = (minLat + maxLat) * 0.5;
    const cosLat = Math.cos((midLat * Math.PI) / 180);
    const scale = Math.min(drawW / (spanLng * cosLat), drawH / spanLat);
    const renderedW = spanLng * cosLat * scale;
    const renderedH = spanLat * scale;
    const offsetX = mapBox.x + padX + (drawW - renderedW) / 2;
    const offsetY = mapBox.y + padY + (drawH - renderedH) / 2;

    const project = ([lng, lat]: [number, number]): [number, number] => [
      offsetX + (lng - minLng) * cosLat * scale,
      offsetY + (maxLat - lat) * scale,
    ];

    // Drop shadow under whole district map
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;

    zones.forEach((cz, idx) => {
      const poly = voronoiPolys[idx] || cz.zone.polygon;
      if (!poly || poly.length < 3) return;
      const fillHex =
        colorMode === 'status'
          ? STATUS_COLORS[cz.status].hex
          : ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];

      ctx.beginPath();
      poly.forEach((pt, pIdx) => {
        const [px, py] = project(pt);
        if (pIdx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = fillHex;
      ctx.fill();
    });
    ctx.restore();

    // Crisp pure white borders separating every Zone polygon
    zones.forEach((cz, idx) => {
      const poly = voronoiPolys[idx] || cz.zone.polygon;
      if (!poly || poly.length < 3) return;
      ctx.beginPath();
      poly.forEach((pt, pIdx) => {
        const [px, py] = project(pt);
        if (pIdx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });

    // Zone Pill + City / Population / Area / Villages labels directly INSIDE each Zone polygon!
    zones.forEach((cz, idx) => {
      const poly = voronoiPolys[idx] || cz.zone.polygon;
      const centroid = poly && poly.length >= 3 ? computePolygonCentroid(poly) : cz.zone.center;
      const [cx, cy] = project(centroid);
      const zVillages = cz.zone.cities.reduce(
        (sum, ct) => sum + ct.pincodes.reduce((ps, p) => ps + (p.villageCount || p.villages.length || 0), 0),
        0
      );

      // ZONE X Pill
      ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 50, cy - 42, 100, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 13.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ZONE ${idx + 1}`, cx, cy - 25);

      // Cities label + Population + Area + City/Village Count inside polygon
      const citySummary = cz.zone.cities.map((c) => c.name).slice(0, 2).join(' & ');
      ctx.fillStyle = '#020617';
      ctx.font = 'bold 15.5px sans-serif';
      ctx.fillText(citySummary.slice(0, 24), cx + 1, cy + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(citySummary.slice(0, 24), cx, cy);

      const popLine = cz.zone.distributor
        ? `${formatIN(cz.zone.population)} · ${cz.zone.distributor.firmName.slice(0, 12)}`
        : formatIN(cz.zone.population);
      ctx.fillStyle = '#020617';
      ctx.font = '900 15.5px sans-serif';
      ctx.fillText(popLine, cx + 1, cy + 21);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(popLine, cx, cy + 20);

      const metaLine = `${formatIN(cz.zone.areaKm2)} km² · ${cz.zone.cities.length}C · ~${formatIN(zVillages)}V`;
      ctx.fillStyle = '#020617';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(metaLine, cx + 1, cy + 39);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(metaLine, cx, cy + 38);
    });

    // District title watermark under left map
    ctx.textAlign = 'right';
    ctx.fillStyle = '#062c22';
    ctx.font = 'italic 900 30px serif';
    ctx.fillText(`${district.name} District`, mapBox.x + mapBox.w - 18, mapBox.y + mapBox.h - 14);
    ctx.textAlign = 'left';

    // 5. RIGHT HALF: MYSURU/HYDERABAD ZONE TABLE + POPULATION SHARE BAR
    const tx = 816;
    const tw = W - tx - 48;
    const ty = 124;

    // Table Header
    ctx.fillStyle = '#062c22';
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('Zone / Area', tx + 24, ty + 31);
    ctx.fillText('Taluka / City', tx + 160, ty + 31);
    ctx.fillText('Pop & Villages', tx + 408, ty + 31);
    ctx.fillText('Zone Total', tx + 576, ty + 31);

    let cursorY = ty + 58;
    zones.forEach((cz, idx) => {
      const hex =
        colorMode === 'status'
          ? STATUS_COLORS[cz.status].hex
          : ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];
      const zVillages = cz.zone.cities.reduce(
        (sum, ct) => sum + ct.pincodes.reduce((ps, p) => ps + (p.villageCount || p.villages.length || 0), 0),
        0
      );

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx, cursorY, tw, dynamicRowH, 16);
      ctx.fill();
      ctx.stroke();

      // Colored ZONE badge on left (with Area + Cities/Villages count)
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(tx + 12, cursorY + 10, 134, dynamicRowH - 20, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ZONE ${idx + 1}`, tx + 79, cursorY + dynamicRowH / 2 - 4);
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText(`${formatIN(cz.zone.areaKm2)} km²`, tx + 79, cursorY + dynamicRowH / 2 + 13);
      ctx.fillText(
        `${cz.zone.cities.length}C · ~${formatIN(zVillages)}V`,
        tx + 79,
        cursorY + dynamicRowH / 2 + 28
      );

      // Taluka / Cities & Individual Populations + Villages
      ctx.textAlign = 'left';
      const cityList = cz.zone.cities.slice(0, 4);
      const lineStep = Math.min(22, Math.floor((dynamicRowH - 18) / Math.max(1, cityList.length)));
      const textTop = cursorY + (dynamicRowH - cityList.length * lineStep) / 2 + 14;
      cityList.forEach((ct, cIdx) => {
        const ctVillages = ct.pincodes.reduce((ps, p) => ps + (p.villageCount || p.villages.length || 0), 0);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(ct.name.slice(0, 21), tx + 158, textTop + cIdx * lineStep);

        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 14.5px sans-serif';
        ctx.fillText(`${formatIN(ct.population)} (${ctVillages}V)`, tx + 392, textTop + cIdx * lineStep);
      });

      // Right tinted Zone Total Box (Pop + Area + Cities/Villages + Firm)
      ctx.fillStyle = `${hex}22`;
      ctx.strokeStyle = `${hex}66`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx + 566, cursorY + 8, tw - 578, dynamicRowH - 16, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 19px sans-serif';
      ctx.fillText(formatIN(cz.zone.population), tx + 566 + (tw - 578) / 2, cursorY + dynamicRowH / 2 - 4);
      ctx.fillStyle = '#065f46';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText(
        `${formatIN(cz.zone.areaKm2)} km² · ${cz.zone.cities.length}C / ~${formatIN(zVillages)}V`,
        tx + 566 + (tw - 578) / 2,
        cursorY + dynamicRowH / 2 + 14
      );
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(
        cz.zone.distributor ? `${cz.zone.distributor.firmName.slice(0, 15)} (${cz.daysLeft}d)` : 'AVAILABLE',
        tx + 566 + (tw - 578) / 2,
        cursorY + dynamicRowH / 2 + 30
      );
      ctx.textAlign = 'left';

      cursorY += dynamicRowH + 10;
    });

    // Zone-wise Population Share Bottom Box
    const shareY = cursorY + 8;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#062c22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(tx, shareY, tw, 114, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#062c22';
    ctx.beginPath();
    ctx.roundRect(tx + 10, shareY + 8, tw - 20, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Zone-wise Population Share', tx + tw / 2, shareY + 31);

    const pillW = Math.min(134, (tw - 28) / Math.max(1, zones.length));
    zones.forEach((cz, idx) => {
      const hex =
        colorMode === 'status'
          ? STATUS_COLORS[cz.status].hex
          : ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];
      const px = tx + 16 + idx * ((tw - 32) / Math.max(1, zones.length));
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(px, shareY + 50, pillW - 6, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Zone ${idx + 1}`, px + (pillW - 6) / 2, shareY + 68);

      ctx.fillStyle = '#020617';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(`${cz.populationSharePct}%`, px + (pillW - 6) / 2, shareY + 100);
    });
    ctx.textAlign = 'left';

    // 6. Footer Banner
    const fy = H - 44;
    ctx.fillStyle = '#062c22';
    ctx.fillRect(0, fy, W, 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px sans-serif';
    ctx.fillText(
      `ⓘ GAZI WELLNESS PVT LTD · 2026 Commercial Distributor Planning (${district.name}, ${district.stateName}) · Managed By: ${zones[0]?.zone.managedBy || district.managedBy || 'Team'}`,
      48,
      fy + 28
    );
  }, [district, districtRing, zones, colorMode]);

  useEffect(() => {
    drawPoster();
  }, [drawPoster]);

  if (!district) return null;

  const downloadPng = () => {
    drawPoster();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const filename = `${district.name.toLowerCase()}-gazi-distributor-zones.png`;
    const triggerAnchor = (href: string, revokeAfter = false) => {
      const a = document.createElement('a');
      a.download = filename;
      a.href = href;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revokeAfter) setTimeout(() => URL.revokeObjectURL(href), 2000);
    };
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) triggerAnchor(URL.createObjectURL(blob), true);
        else triggerAnchor(canvas.toDataURL('image/png'));
      }, 'image/png');
    } else {
      triggerAnchor(canvas.toDataURL('image/png'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-slate-900 border border-white/15 rounded-3xl p-3.5 sm:p-5 space-y-3 text-xs my-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              {district.name} District — Distributor Zones Infographic
            </h3>
            <p className="text-[11px] text-slate-400">
              High-Res PNG matching Mysuru / Hyderabad commercial pitch layout
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-950 rounded-xl p-0.5 border border-white/15">
              <button
                type="button"
                onClick={() => setColorMode('poster')}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                  colorMode === 'poster' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Zone Colors
              </button>
              <button
                type="button"
                onClick={() => setColorMode('status')}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                  colorMode === 'status' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Live Status Colors
              </button>
            </div>
            <button
              onClick={downloadPng}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PNG
            </button>
            <button
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live High-Res Canvas Poster Preview */}
        <div className="rounded-2xl overflow-hidden border border-white/20 bg-slate-100 shadow-2xl">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>
      </div>
    </div>
  );
};

interface ZoneTerritoryModalProps {
  computedZone: ZoneComputed | null;
  allottedZones?: ZoneComputed[];
  district: DistrictRecord | null;
  districtZones: ZoneComputed[];
  stateSlug?: string;
  onClose: () => void;
}

export const ZoneTerritoryModal: React.FC<ZoneTerritoryModalProps> = ({
  computedZone,
  allottedZones = [],
  district,
  districtZones,
  stateSlug,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [districtRing, setDistrictRing] = useState<[number, number][] | undefined>(undefined);
  const [viewTab, setViewTab] = useState<'details' | 'certificate'>('details');
  const [scopeMode, setScopeMode] = useState<'all' | 'single'>('all');
  const [copied, setCopied] = useState(false);
  const [copiedPins, setCopiedPins] = useState(false);
  const [areaCheckQuery, setAreaCheckQuery] = useState('');

  useEffect(() => {
    setScopeMode('all');
  }, [computedZone?.zone.id, allottedZones.length]);

  const effectiveComputed = React.useMemo<ZoneComputed | null>(() => {
    if (!computedZone) return null;
    if (scopeMode === 'single' || allottedZones.length <= 1) return computedZone;

    const mergedCitiesMap = new Map<string, ZoneComputed['zone']['cities'][number]>();
    let totalPop = 0;
    let totalArea = 0;
    let totalTargetPkts = 0;
    let totalOrderedPkts = 0;
    let totalSharePct = 0;

    allottedZones.forEach((az) => {
      totalPop += az.zone.population;
      totalArea += az.zone.areaKm2;
      totalTargetPkts += az.zone.targetPackets;
      totalOrderedPkts += az.zone.activeOrder?.packets || 0;
      totalSharePct += az.populationSharePct;
      az.zone.cities.forEach((c) => {
        if (!mergedCitiesMap.has(c.id)) mergedCitiesMap.set(c.id, c);
      });
    });

    const mergedCities = Array.from(mergedCitiesMap.values());
    const shortZoneTags = allottedZones.map((az) => az.zone.id.split('-').pop() || az.zone.id);
    const sameDistrict = new Set(allottedZones.map((az) => az.zone.districtId)).size === 1;
    const base = computedZone.zone;
    const combinedId =
      allottedZones.length <= 3
        ? allottedZones.map((az) => az.zone.id).join(' + ')
        : `${base.id} (+${allottedZones.length - 1})`;

    return {
      ...computedZone,
      populationSharePct: Math.min(100, Math.round(totalSharePct * 10) / 10),
      zone: {
        ...base,
        id: combinedId,
        name: `${allottedZones.length} Zones (${shortZoneTags.join(', ')})`,
        districtName: sameDistrict ? base.districtName : `${allottedZones.length} Districts`,
        areaKm2: totalArea,
        population: totalPop,
        targetPackets: totalTargetPkts,
        cityIds: mergedCities.map((c) => c.id),
        cities: mergedCities,
        activeOrder: base.activeOrder
          ? {
              ...base.activeOrder,
              packets: totalOrderedPkts || base.activeOrder.packets,
            }
          : null,
      },
    };
  }, [computedZone, allottedZones, scopeMode]);

  useEffect(() => {
    const img = new Image();
    img.src = './gazi-logo.jpg';
    img.onload = () => {
      logoImgRef.current = img;
      setLogoLoaded(true);
    };
  }, []);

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

  const drawCertificate = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !effectiveComputed) return;
    const { zone, daysLeft, populationSharePct, status, remainingPct } = effectiveComputed;
    const counts = getZoneTerritoryCounts(zone);
    const excludedTalukas = getExcludedDistrictTalukas(zone, district?.cities);
    const isAppointed = Boolean(zone.distributor && zone.activeOrder);

    const W = 1760;
    const rx = 824;
    const rw = W - rx - 56;
    const ry = 312;

    // Word-wrap helper for clean non-overflowing schedules
    const wrapLines = (ctx2: CanvasRenderingContext2D, text: string, maxW: number): string[] => {
      const words = text.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx2.measureText(test).width > maxW && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      return lines;
    };

    // Measure schedule rows dynamically so nothing ever clips
    const tmpCtx = canvas.getContext('2d');
    if (!tmpCtx) return;
    tmpCtx.font = '13.5px sans-serif';
    const rowLayouts = zone.cities.map((ct) => {
      const pinText = ct.pincodes.map((p) => p.code).join(', ') || 'District HQ mapped';
      const villagesList = ct.pincodes.flatMap((p) => p.villages).slice(0, 12).join(', ') || ct.name;
      tmpCtx.font = 'bold 14px monospace';
      const pinLines = wrapLines(tmpCtx, `PIN: ${pinText}`, 340).slice(0, 3);
      tmpCtx.font = '13px sans-serif';
      const vilLines = wrapLines(tmpCtx, villagesList, 340).slice(0, 3);
      const cardH = Math.max(96, 36 + pinLines.length * 18 + vilLines.length * 17 + 16);
      return { ct, pinLines, vilLines, cardH };
    });

    const totalScheduleH = rowLayouts.reduce((s, r) => s + r.cardH + 10, 0);
    const H = Math.max(1140, ry + 56 + totalScheduleH + 225);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Warm Ivory Parchment Background + Diagonal Brand Watermark
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#fcfdf9');
    bgGrad.addColorStop(0.5, '#ffffff');
    bgGrad.addColorStop(1, '#f1f7f4');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-0.28);
    ctx.fillStyle = 'rgba(6, 78, 59, 0.028)';
    ctx.font = '900 54px Georgia, serif';
    ctx.textAlign = 'center';
    for (let wy = -700; wy <= 700; wy += 210) {
      for (let wx = -1100; wx <= 1100; wx += 740) {
        ctx.fillText('GAZI WELLNESS PVT. LTD.', wx, wy);
      }
    }
    ctx.restore();

    // 2. Luxury Double Ornamental Border (Forest Emerald + Metallic Gold + Corner Flourishes)
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, W - 60, H - 60);

    const drawCornerOrnament = (cx: number, cy: number, sx: number, sy: number) => {
      ctx.save();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * 28);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * 28, cy);
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(cx + sx * 8, cy + sy * 8, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawCornerOrnament(40, 40, 1, 1);
    drawCornerOrnament(W - 40, 40, -1, 1);
    drawCornerOrnament(40, H - 40, 1, -1);
    drawCornerOrnament(W - 40, H - 40, -1, -1);

    // 3. Top Executive Emerald & Gold Crest Header
    const headerGrad = ctx.createLinearGradient(54, 48, W - 54, 174);
    headerGrad.addColorStop(0, '#04261d');
    headerGrad.addColorStop(0.6, '#064e3b');
    headerGrad.addColorStop(1, '#083a2d');
    ctx.fillStyle = headerGrad;
    ctx.beginPath();
    ctx.roundRect(54, 48, W - 108, 126, 20);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Circular Gold-Rimmed Company Logo Crest
    const crestX = 122;
    const crestY = 111;
    ctx.save();
    ctx.beginPath();
    ctx.arc(crestX, crestY, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(crestX, crestY, 40, 0, Math.PI * 2);
    ctx.clip();
    if (logoImgRef.current) {
      ctx.drawImage(logoImgRef.current, crestX - 40, crestY - 40, 80, 80);
    } else {
      ctx.fillStyle = '#064e3b';
      ctx.font = '900 36px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('G', crestX, crestY + 13);
    }
    ctx.restore();

    // Title & Certificate Metadata
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fcd34d';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('GAZI WELLNESS PVT LTD  •  B2B AUTHORIZED DISTRIBUTION NETWORK', 186, 82);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 31px Georgia, serif';
    ctx.fillText(
      isAppointed
        ? 'OFFICIAL DISTRIBUTOR TERRITORY ALLOTMENT CERTIFICATE'
        : 'EXCLUSIVE DISTRIBUTOR TERRITORY COVERAGE ANNEXURE',
      186,
      121
    );

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 15px sans-serif';
    ctx.fillText(
      `Certificate Ref: CERT-${zone.id}   |   Zone: ${zone.name}   |   ${zone.districtName} District, ${zone.stateName}`,
      186,
      152
    );

    // Top-Right Status Seal Ribbon
    const ribbonColor = isAppointed ? STATUS_COLORS[status].hex : '#0284c7';
    const ribbonLabel = isAppointed
      ? status === 'red'
        ? `RENEWAL DUE • ${daysLeft}D LEFT`
        : `ACTIVE AUTHORIZED • ${daysLeft}D LEFT`
      : 'AVAILABLE FOR ALLOTMENT';
    ctx.fillStyle = ribbonColor;
    ctx.beginPath();
    ctx.roundRect(W - 356, 74, 276, 40, 20);
    ctx.fill();
    ctx.fillStyle = status === 'red' ? '#ffffff' : '#022c22';
    ctx.font = '900 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ribbonLabel, W - 218, 99);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Issued: ${todayISO()}  •  Desk: ${zone.managedBy}`, W - 218, 146);
    ctx.textAlign = 'left';

    // 4. Four Executive KPI Cards with Left Jewel Accent Bars
    const infoCards = [
      {
        accent: '#059669',
        label: isAppointed ? 'APPOINTED DISTRIBUTOR' : 'ZONE ALLOCATION STATUS',
        val: isAppointed ? zone.distributor!.firmName.slice(0, 28) : 'OPEN / VACANT TERRITORY',
        sub: isAppointed
          ? [
              zone.distributor!.ownerName,
              zone.distributor!.panNumber ? `PAN: ${zone.distributor!.panNumber}` : '',
              zone.distributor!.gstNumber ? `GST: ${zone.distributor!.gstNumber}` : '',
              !zone.distributor!.panNumber && !zone.distributor!.gstNumber && zone.distributor!.phone
                ? `Ph: ${zone.distributor!.phone}`
                : '',
            ]
              .filter(Boolean)
              .join('  •  ')
          : `Target MOQ: ${formatIN(zone.targetPackets)} Packets / ${zone.defaultValidityDays} Days`,
      },
      {
        accent: '#0284c7',
        label: 'EXCLUSIVE CONSUMER BASE',
        val: `${formatIN(zone.population)} (${formatLakhs(zone.population)})`,
        sub: `${populationSharePct}% population share of ${zone.districtName} District`,
      },
      {
        accent: '#d97706',
        label: 'ALLOTTED FOOTPRINT & PINCODES',
        val: `${formatIN(zone.areaKm2)} km²  •  ${counts.citiesCount} Talukas`,
        sub: `${counts.pincodesCount} Master Pincodes  •  ~${formatIN(counts.villagesCount)} Villages / Towns`,
      },
      {
        accent: isAppointed ? STATUS_COLORS[status].hex : '#475569',
        label: isAppointed ? 'ORDER COMMITMENT & VALIDITY' : 'TERRITORY COORDINATOR',
        val: isAppointed ? `${formatIN(zone.activeOrder!.packets)} Packets` : zone.managedBy,
        sub: isAppointed
          ? `${zone.activeOrder!.startDate} → ${zone.activeOrder!.endDate}  (${remainingPct}% cycle left)`
          : 'Gazi Territory Command Center',
        progressPct: isAppointed ? remainingPct : undefined,
      },
    ];
    const cardW = (W - 108 - 42) / 4;
    infoCards.forEach((c, idx) => {
      const cx = 54 + idx * (cardW + 14);
      const cy = 192;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#d1d5db';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cardW, 102, 14);
      ctx.fill();
      ctx.stroke();

      // Left vertical accent stripe
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.roundRect(cx, cy, 7, 102, [14, 0, 0, 14]);
      ctx.fill();

      ctx.fillStyle = '#065f46';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(c.label, cx + 20, cy + 26);

      ctx.fillStyle = '#0f172a';
      ctx.font = '900 19px sans-serif';
      ctx.fillText(c.val, cx + 20, cy + 54);

      ctx.fillStyle = '#475569';
      ctx.font = '12.5px sans-serif';
      ctx.fillText(c.sub.slice(0, 44), cx + 20, cy + 78);

      if (c.progressPct !== undefined) {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.roundRect(cx + 20, cy + 87, cardW - 36, 6, 3);
        ctx.fill();
        ctx.fillStyle = c.accent;
        ctx.beginPath();
        ctx.roundRect(cx + 20, cy + 87, Math.max(8, ((cardW - 36) * c.progressPct) / 100), 6, 3);
        ctx.fill();
      }
    });

    // 5. LEFT COLUMN: Geographic Territory Map + Master Pincodes Strip + Excluded Talukas Box
    const mapBox = { x: 54, y: 312, w: 742, h: H - 565 };
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h, 18);
    ctx.fill();
    ctx.stroke();

    // Map Panel Header Bar
    ctx.fillStyle = '#064e3b';
    ctx.beginPath();
    ctx.roundRect(mapBox.x, mapBox.y, mapBox.w, 46, [18, 18, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15.5px sans-serif';
    ctx.fillText(`GEOGRAPHIC TERRITORY MAP  •  ${zone.districtName.toUpperCase()} DISTRICT`, mapBox.x + 20, mapBox.y + 29);

    const fallbackBox = district?.bbox || [
      zone.center[0] - 0.35,
      zone.center[1] - 0.35,
      zone.center[0] + 0.35,
      zone.center[1] + 0.35,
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

    const allDistrictCitiesMap = new Map<string, typeof zone.cities[number]>();
    const zonedList: typeof zone.cities = [];
    zone.cities.forEach((c) => {
      zonedList.push(c);
      allDistrictCitiesMap.set(c.id, c);
    });
    districtZones.forEach((dz) =>
      dz.zone.cities.forEach((c) => {
        if (!isCityDuplicateOrCovered(c, zonedList) && !allDistrictCitiesMap.has(c.id)) {
          zonedList.push(c);
          allDistrictCitiesMap.set(c.id, c);
        }
      })
    );
    (district?.cities || []).forEach((c) => {
      if (!isCityDuplicateOrCovered(c, zonedList) && !allDistrictCitiesMap.has(c.id)) {
        allDistrictCitiesMap.set(c.id, c);
      }
    });
    const allCities = Array.from(allDistrictCitiesMap.values());
    const ownedCityIds = new Set(zone.cities.map((c) => c.id));

    const cityPolys =
      allCities.length > 0
        ? partitionPolygonVoronoi(
            parentRing,
            allCities.map((c) => [c.lng, c.lat])
          )
        : computeDistrictVoronoiPolygons(
            districtZones.map((dz) => dz.zone),
            parentRing
          );

    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    parentRing.forEach(([lng, lat]) => {
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
    });
    const spanLng = Math.max(0.05, maxLng - minLng);
    const spanLat = Math.max(0.05, maxLat - minLat);
    const cosLat = Math.cos((((minLat + maxLat) * 0.5) * Math.PI) / 180);
    const drawW = mapBox.w - 64;
    const drawH = mapBox.h - 118;
    const scale = Math.min(drawW / (spanLng * cosLat), drawH / spanLat);
    const offsetX = mapBox.x + 32 + (drawW - spanLng * cosLat * scale) / 2;
    const offsetY = mapBox.y + 62 + (drawH - spanLat * scale) / 2;

    const project = ([lng, lat]: [number, number]): [number, number] => [
      offsetX + (lng - minLng) * cosLat * scale,
      offsetY + (maxLat - lat) * scale,
    ];

    if (allCities.length > 0) {
      // Draw unowned muted cells first, then owned luminous cells on top
      const sortedIndices = allCities
        .map((c, idx) => ({
          idx,
          city: c,
          isOwned: ownedCityIds.has(c.id) || isCityDuplicateOrCovered(c, zone.cities),
        }))
        .sort((a, b) => Number(a.isOwned) - Number(b.isOwned));

      sortedIndices.forEach(({ idx, isOwned }) => {
        const poly = cityPolys[idx];
        if (!poly || poly.length < 3) return;
        ctx.save();
        ctx.beginPath();
        poly.forEach((pt, pIdx) => {
          const [px, py] = project(pt);
          if (pIdx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        if (isOwned) {
          ctx.shadowColor = 'rgba(4, 120, 87, 0.35)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = isAppointed ? STATUS_COLORS[status].hex : '#0284c7';
        } else {
          ctx.fillStyle = '#e2e8f0';
        }
        ctx.fill();
        ctx.strokeStyle = isOwned ? '#ffffff' : '#cbd5e1';
        ctx.lineWidth = isOwned ? 3.2 : 1.3;
        ctx.stroke();
        ctx.restore();
      });

      // Crisp labels on map
      sortedIndices.forEach(({ idx, city, isOwned }) => {
        const poly = cityPolys[idx];
        if (!poly || poly.length < 3) return;
        const [cx, cy] = project(computePolygonCentroid(poly));
        ctx.textAlign = 'center';
        if (isOwned) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
          ctx.beginPath();
          ctx.roundRect(cx - 70, cy - 21, 140, 42, 9);
          ctx.fill();
          ctx.strokeStyle = '#fcd34d';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 13.5px sans-serif';
          ctx.fillText(city.name.slice(0, 18), cx, cy - 2);
          ctx.fillStyle = '#fde68a';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`${formatLakhs(city.population)}`, cx, cy + 14);
        } else {
          ctx.fillStyle = '#64748b';
          ctx.font = '600 11px sans-serif';
          ctx.fillText(city.name.slice(0, 14), cx, cy + 4);
        }
      });
      ctx.textAlign = 'left';
    }

    // Map Legend Bar
    ctx.fillStyle = isAppointed ? STATUS_COLORS[status].hex : '#0284c7';
    ctx.beginPath();
    ctx.roundRect(mapBox.x + 20, mapBox.y + mapBox.h - 36, 16, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`Allotted Zone (${zone.cities.length} Talukas)`, mapBox.x + 44, mapBox.y + mapBox.h - 23);

    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mapBox.x + 280, mapBox.y + mapBox.h - 36, 16, 16, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Excluded Areas in ${zone.districtName}`, mapBox.x + 304, mapBox.y + mapBox.h - 23);

    // Master Pincodes Pill Strip + Excluded Boundary Box under Map
    const subBoxY = mapBox.y + mapBox.h + 14;
    ctx.fillStyle = '#f0f9ff';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(54, subBoxY, 742, 86, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 12.5px sans-serif';
    ctx.fillText(`MASTER ALLOTTED PINCODES (${counts.pincodesCount} TOTAL):`, 70, subBoxY + 23);

    let pxCursor = 70;
    let pyCursor = subBoxY + 34;
    counts.allPincodes.slice(0, 16).forEach((code) => {
      const pw = 74;
      if (pxCursor + pw > 780) {
        pxCursor = 70;
        pyCursor += 25;
      }
      if (pyCursor <= subBoxY + 62) {
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.roundRect(pxCursor, pyCursor, pw - 6, 21, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(code, pxCursor + (pw - 6) / 2, pyCursor + 15);
        ctx.textAlign = 'left';
      }
      pxCursor += pw;
    });

    const exBoxY = subBoxY + 98;
    ctx.fillStyle = '#fff1f2';
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(54, exBoxY, 742, 68, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#be123c';
    ctx.font = 'bold 12.5px sans-serif';
    ctx.fillText(`EXCLUDED TALUKAS (NOT PART OF ${zone.id}):`, 70, exBoxY + 23);
    ctx.fillStyle = '#475569';
    ctx.font = '12.5px sans-serif';
    const exStr = excludedTalukas.length > 0 ? excludedTalukas.map((e) => e.name).join(', ') : 'None (Entire district covered)';
    const exLines = wrapLines(ctx, exStr, 710).slice(0, 2);
    exLines.forEach((ln, li) => ctx.fillText(ln, 70, exBoxY + 43 + li * 17));

    // 6. RIGHT COLUMN: Complete Allotted Area Schedule + Total Strip + Official Vector Seal
    ctx.fillStyle = '#064e3b';
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, 46, 12);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 14.5px sans-serif';
    ctx.fillText('ALLOTTED TALUKA / CITY', rx + 18, ry + 29);
    ctx.fillText('PINCODES & LOCALITIES', rx + 275, ry + 29);
    ctx.fillText('POPULATION & AREA', rx + 655, ry + 29);

    let cursorY = ry + 56;
    rowLayouts.forEach(({ ct, pinLines, vilLines, cardH }, idx) => {
      const hex = ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(rx, cursorY, rw, cardH, 12);
      ctx.fill();
      ctx.stroke();

      // Taluka Pill
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(rx + 14, cursorY + 14, 240, 32, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14.5px sans-serif';
      ctx.fillText(`${idx + 1}. ${ct.name.slice(0, 22)}`, rx + 24, cursorY + 35);

      const cityVillages = ct.pincodes.reduce((s, p) => s + (p.villageCount || p.villages.length), 0);
      ctx.fillStyle = '#475569';
      ctx.font = '12.5px sans-serif';
      ctx.fillText(`${ct.pincodes.length} Pincodes  •  ~${cityVillages} Villages`, rx + 16, cursorY + 66);

      // Wrapped Pincodes & Villages
      ctx.fillStyle = '#0369a1';
      ctx.font = 'bold 13.5px monospace';
      pinLines.forEach((ln, li) => ctx.fillText(ln, rx + 275, cursorY + 30 + li * 18));

      const vilStartY = cursorY + 30 + pinLines.length * 18 + 4;
      ctx.fillStyle = '#334155';
      ctx.font = '12.5px sans-serif';
      vilLines.forEach((ln, li) => ctx.fillText(ln, rx + 275, vilStartY + li * 17));

      // Population & Area
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 18.5px sans-serif';
      ctx.fillText(formatIN(ct.population), rx + 655, cursorY + 35);
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`${formatIN(ct.areaKm2)} km²  (${formatLakhs(ct.population)})`, rx + 655, cursorY + 60);

      cursorY += cardH + 10;
    });

    // Bottom Official Total + Vector Gold/Emerald Stamp Block
    const footerBoxY = Math.max(cursorY + 6, H - 170);
    ctx.fillStyle = '#ecfdf5';
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rx, footerBoxY, rw, 108, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#064e3b';
    ctx.font = '900 17px sans-serif';
    ctx.fillText(
      `TOTAL ALLOTTED: ${counts.citiesCount} Talukas  •  ${counts.pincodesCount} Pincodes  •  ~${formatIN(counts.villagesCount)} Villages`,
      rx + 20,
      footerBoxY + 32
    );
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15.5px sans-serif';
    ctx.fillText(
      `Population: ${formatIN(zone.population)} (${formatLakhs(zone.population)})  •  Area: ${formatIN(zone.areaKm2)} km²`,
      rx + 20,
      footerBoxY + 58
    );
    ctx.fillStyle = '#475569';
    ctx.font = '12.5px sans-serif';
    ctx.fillText(
      `Exclusive B2B distributorship valid subject to MOQ of ${formatIN(zone.targetPackets)} pkts / ${zone.defaultValidityDays} days.`,
      rx + 20,
      footerBoxY + 84
    );

    // Official Circular Emerald & Gold Seal Stamp on Right
    const sealX = rx + rw - 68;
    const sealY = footerBoxY + 54;
    ctx.save();
    ctx.translate(sealX, sealY);
    ctx.rotate(-0.14);
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#064e3b';
    ctx.font = '900 9.5px sans-serif';
    ctx.fillText('GAZI WELLNESS', 0, -14);
    ctx.fillStyle = '#b45309';
    ctx.font = '900 11px sans-serif';
    ctx.fillText('AUTHORIZED', 0, 2);
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 9.5px monospace';
    ctx.fillText(zone.id, 0, 17);
    ctx.restore();
    ctx.textAlign = 'left';

    // 7. Bottom Dark Emerald Legal Footer Strip
    ctx.fillStyle = '#04261d';
    ctx.fillRect(34, H - 52, W - 68, 22);
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      `GAZI WELLNESS PVT LTD  •  Official Territory Certificate (${zone.id})  •  Generated ${todayISO()}  •  Managed By ${zone.managedBy}`,
      54,
      H - 36
    );
  }, [effectiveComputed, district, districtRing, districtZones, logoLoaded]);

  useEffect(() => {
    drawCertificate();
  }, [viewTab, drawCertificate]);

  if (!effectiveComputed) return null;
  const { zone, daysLeft, populationSharePct, status } = effectiveComputed;
  const counts = getZoneTerritoryCounts(zone);
  const excludedTalukas = getExcludedDistrictTalukas(zone, district?.cities);
  const fullText = buildZoneTerritoryReportText(effectiveComputed, district?.cities);

  const areaCheckResult = React.useMemo(() => {
    const q = areaCheckQuery.trim().toLowerCase();
    if (!q) return null;

    const includedHits: string[] = [];
    for (const ct of zone.cities) {
      if (ct.name.toLowerCase().includes(q)) includedHits.push(`${ct.name} Taluka (All Pincodes)`);
      for (const pin of ct.pincodes) {
        if (pin.code.includes(q)) includedHits.push(`PIN ${pin.code} (${ct.name})`);
        for (const v of pin.villages) {
          if (v.toLowerCase().includes(q)) includedHits.push(`${v} — PIN ${pin.code} (${ct.name})`);
        }
      }
    }
    if (includedHits.length > 0) {
      return { included: true as const, matches: includedHits.slice(0, 5) };
    }

    const outsideHits: string[] = [];
    for (const ct of excludedTalukas) {
      const otherZone = districtZones.find((dz) => isCityDuplicateOrCovered(ct, dz.zone.cities));
      const locLabel = otherZone ? `${ct.name} (${otherZone.zone.id})` : `${ct.name} (Other/Unzoned)`;
      if (ct.name.toLowerCase().includes(q)) outsideHits.push(locLabel);
      for (const pin of ct.pincodes) {
        if (pin.code.includes(q)) outsideHits.push(`PIN ${pin.code} → ${locLabel}`);
        for (const v of pin.villages) {
          if (v.toLowerCase().includes(q)) outsideHits.push(`${v} (PIN ${pin.code}) → ${locLabel}`);
        }
      }
    }
    return { included: false as const, matches: outsideHits.slice(0, 4) };
  }, [areaCheckQuery, zone.cities, excludedTalukas, districtZones]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyPins = async () => {
    try {
      await navigator.clipboard.writeText(counts.allPincodes.join(', '));
      setCopiedPins(true);
      setTimeout(() => setCopiedPins(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const downloadPng = () => {
    drawCertificate();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const filename = `${zone.id.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}-allotted-territory.png`;
    const triggerAnchor = (href: string, revokeAfter = false) => {
      const a = document.createElement('a');
      a.download = filename;
      a.href = href;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revokeAfter) setTimeout(() => URL.revokeObjectURL(href), 2000);
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          triggerAnchor(URL.createObjectURL(blob), true);
        } else {
          try {
            triggerAnchor(canvas.toDataURL('image/png'));
          } catch {
            // fallback handled
          }
        }
      }, 'image/png');
    } else {
      triggerAnchor(canvas.toDataURL('image/png'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-slate-900 border border-white/15 rounded-3xl p-4 sm:p-6 space-y-4 text-xs my-auto max-h-[94vh] overflow-y-auto thin-scroll">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (viewTab === 'certificate') setViewTab('details');
                else onClose();
              }}
              aria-label="Back"
              className="mt-0.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{viewTab === 'certificate' ? 'Back' : 'Close'}</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-black text-emerald-400">{zone.id}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${STATUS_COLORS[status].badgeClass}`}>
                  {zone.distributor ? `ACTIVE · ${daysLeft}d left` : 'AVAILABLE ZONE'}
                </span>
              </div>
              <h3 className="text-sm sm:text-lg font-extrabold text-white mt-0.5 truncate">
                {zone.name} — Complete Allotted Area & Population
              </h3>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied!' : 'Copy Full List'}</span>
            </button>
            <a
              href={buildWhatsAppAllotmentUrl(effectiveComputed, district?.cities)}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" /> Send on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => {
                setViewTab('certificate');
                requestAnimationFrame(() => downloadPng());
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PNG
            </button>
            <button onClick={onClose} aria-label="Close modal" className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Multi-Zone Scope Switcher when Distributor holds 2+ Zones */}
        {allottedZones.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-purple-950/50 border border-purple-400/35">
            <span className="text-[11px] font-extrabold text-purple-200">
              Multi-Zone Distributor ({allottedZones.length} Allotted Zones):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScopeMode('all')}
                className={`px-3 py-1 rounded-xl font-extrabold cursor-pointer transition ${
                  scopeMode === 'all' ? 'bg-purple-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                All {allottedZones.length} Zones Combined
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('single')}
                className={`px-3 py-1 rounded-xl font-bold cursor-pointer transition ${
                  scopeMode === 'single' ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                Only {computedZone?.zone.id}
              </button>
            </div>
          </div>
        )}

        {/* View Toggle: Complete Area Breakdown vs Certificate Visual */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
          <button
            type="button"
            onClick={() => setViewTab('details')}
            className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
              viewTab === 'details' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
            }`}
          >
            1. Complete Area, Pincodes & Villages ({counts.citiesCount} Cities)
          </button>
          <button
            type="button"
            onClick={() => setViewTab('certificate')}
            className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
              viewTab === 'certificate' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
            }`}
          >
            2. Territory Certificate Map (PNG Preview)
          </button>
        </div>

        {viewTab === 'details' && (
          <div className="space-y-4">
            {/* Multi-Zone Breakdown Strip */}
            {scopeMode === 'all' && allottedZones.length > 1 && (
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-purple-400/30 space-y-2">
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-purple-300">
                  Included Zones in This Combined Certificate ({allottedZones.length} Zones)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {allottedZones.map((az) => (
                    <div key={az.zone.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold text-emerald-300">{az.zone.id}</span>
                        <span className="text-[10px] font-bold text-amber-300">
                          {formatIN(az.zone.activeOrder?.packets || az.zone.targetPackets)} pkts
                        </span>
                      </div>
                      <div className="font-bold text-white truncate mt-0.5">{az.zone.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {formatLakhs(az.zone.population)} · {formatIN(az.zone.areaKm2)} km² · {az.zone.cities.length} Cities
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Call-Desk Spoken Script Box */}
            <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-400/40 space-y-2">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">
                What to Tell {zone.distributor ? zone.distributor.firmName : 'Customer / Distributor'} on Call
              </div>
              <p className="text-slate-100 leading-relaxed">
                &ldquo;Under <b className="text-white">{zone.name}</b> ({zone.id}, {zone.districtName}), your exclusive allotted area covers{' '}
                <b className="text-emerald-300">{counts.citiesCount} Talukas/Cities ({zone.cities.map((c) => c.name).join(', ')})</b>,{' '}
                <b className="text-sky-300">{counts.pincodesCount} Pincodes ({counts.allPincodes.join(', ')})</b>, ~<b className="text-amber-300">{formatIN(counts.villagesCount)} Villages</b>,{' '}
                covering <b className="text-white">{formatIN(zone.areaKm2)} km²</b> with a total population of{' '}
                <b className="text-emerald-300">{formatIN(zone.population)} ({formatLakhs(zone.population)})</b>.&rdquo;
              </p>

              {/* Master Pincode Copy Bar + Quick Area Inclusion Checker */}
              <div className="pt-2 border-t border-emerald-400/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10.5px] font-bold text-sky-300 mr-1">Master Pincodes:</span>
                  {counts.allPincodes.map((pc) => (
                    <span key={pc} className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/30 font-mono font-bold text-sky-200 text-[10.5px]">
                      {pc}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCopyPins}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-[10.5px] cursor-pointer shrink-0"
                >
                  {copiedPins ? '✓ Pincodes Copied' : 'Copy Only Pincodes'}
                </button>
              </div>
            </div>

            {/* Instant Verification: Check if a Village / Pincode / Town falls inside this Zone */}
            <div className="p-3 rounded-2xl bg-slate-950/80 border border-white/15 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={areaCheckQuery}
                    onChange={(e) => setAreaCheckQuery(e.target.value)}
                    placeholder="Verify if a Village, Town, or Pincode falls in this Zone (e.g. Dabhadi, 423201, Deola)..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-white text-xs"
                  />
                </div>
                {areaCheckResult && (
                  <div
                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
                      areaCheckResult.included
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-red-500/20 border-red-400/50 text-red-300'
                    }`}
                  >
                    {areaCheckResult.included
                      ? `✓ YES, INCLUDED: ${areaCheckResult.matches.join(' · ')}`
                      : areaCheckResult.matches.length > 0
                        ? `✗ NOT IN THIS ZONE: Falls in ${areaCheckResult.matches.join(' · ')}`
                        : `✗ NOT FOUND in ${zone.name} (${zone.districtName})`}
                  </div>
                )}
              </div>

              {excludedTalukas.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-emerald-950/35 border border-emerald-500/25">
                    <span className="font-extrabold text-emerald-300">✓ INCLUDED TALUKAS ({zone.cities.length}): </span>
                    <span className="text-slate-200">{zone.cities.map((c) => c.name).join(', ')}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-red-950/25 border border-red-500/25">
                    <span className="font-extrabold text-red-300">✗ EXCLUDED / NOT YOUR AREA ({excludedTalukas.length}): </span>
                    <span className="text-slate-300">{excludedTalukas.map((c) => c.name).join(', ')}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">{zone.distributor ? 'Allotted Distributor' : 'Status'}</div>
                <div className="font-bold text-white mt-0.5 truncate">
                  {zone.distributor ? zone.distributor.firmName : 'AVAILABLE (Open)'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {zone.distributor ? `${zone.distributor.ownerName} · ${zone.distributor.phone}` : `Target ${formatIN(zone.targetPackets)} pkts`}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Zone Population</div>
                <div className="font-black text-emerald-300 text-sm mt-0.5">{formatIN(zone.population)}</div>
                <div className="text-[11px] text-slate-400">{populationSharePct}% of {zone.districtName}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Total Territory Size</div>
                <div className="font-black text-white text-sm mt-0.5">{formatIN(zone.areaKm2)} km²</div>
                <div className="text-[11px] text-sky-300">{counts.citiesCount} Cities · {counts.pincodesCount} Pins</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Managed By</div>
                <div className="font-bold text-white mt-0.5">{zone.managedBy}</div>
                <div className="text-[11px] text-slate-400">
                  {zone.activeOrder ? `${zone.activeOrder.startDate} → ${zone.activeOrder.endDate}` : `${zone.defaultValidityDays}d cycle`}
                </div>
              </div>
            </div>

            {/* City -> Pincode -> Villages Complete Tree */}
            <div className="space-y-2.5">
              <div className="font-bold text-slate-200">
                Complete Breakdown of All {counts.citiesCount} Cities, {counts.pincodesCount} Pincodes & ~{formatIN(counts.villagesCount)} Villages:
              </div>
              {zone.cities.map((ct, idx) => (
                <div key={ct.id} className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2 py-0.5 rounded-md text-white font-black text-[11px]"
                        style={{ background: ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length] }}
                      >
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-extrabold text-white">{ct.name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="text-emerald-300 font-bold">Pop: {formatIN(ct.population)} ({formatLakhs(ct.population)})</span>
                      <span className="text-slate-300 font-semibold">{formatIN(ct.areaKm2)} km²</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ct.pincodes.map((pin) => (
                      <div key={pin.code} className="p-2.5 rounded-xl bg-white/5 border border-sky-400/25 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-black text-sky-300">PIN {pin.code}</span>
                          <span className="text-[10.5px] text-amber-300 font-semibold">
                            ~{pin.villageCount || pin.villages.length} Villages
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {pin.villages.map((v) => (
                            <span key={v} className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 text-[10.5px]">
                              {v}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Always-mounted Certificate Canvas + Mobile/Desktop Sticky Action Bar */}
        <div className={viewTab === 'certificate' ? 'space-y-3' : 'hidden'}>
          <div className="rounded-2xl overflow-hidden border border-white/20 bg-slate-100 shadow-2xl">
            <canvas ref={canvasRef} className="w-full h-auto block" />
          </div>
          <div className="sticky bottom-0 z-10 bg-slate-900/95 backdrop-blur py-2.5 px-2 -mx-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewTab('details')}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Details
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadPng}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Save High-Res Certificate PNG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface QuickAddModalProps {
  states: StateRecord[];
  districts: DistrictRecord[];
  zones: ZoneComputed[];
  telecallers: UserAccount[];
  onClose: () => void;
  onAutoCreateDistrictZones: (district: DistrictRecord) => void;
  onSave: (data: {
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
  }) => void;
}

export const QuickAddDistributorModal: React.FC<QuickAddModalProps> = ({
  states,
  districts,
  zones,
  telecallers,
  onClose,
  onAutoCreateDistrictZones,
  onSave,
}) => {
  const [citySearch, setCitySearch] = useState('');
  const [stateId, setStateId] = useState('MH');
  const stateDistricts = districts.filter((d) => d.stateId === stateId);
  const [districtId, setDistrictId] = useState('MH-NASH-07');
  const activeDistrict = stateDistricts.find((d) => d.id === districtId) || stateDistricts[0] || null;
  const distZones = zones.filter((z) => z.zone.districtId === activeDistrict?.id);

  const [zoneId, setZoneId] = useState(distZones[0]?.zone.id || '');
  const selectedZone = distZones.find((z) => z.zone.id === zoneId) || distZones[0] || null;
  const [extraZoneIds, setExtraZoneIds] = useState<string[]>([]);

  const [firmName, setFirmName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [city, setCity] = useState('');
  const [packets, setPackets] = useState(6000);
  const [validityDays, setValidityDays] = useState(90);
  const [managedBy, setManagedBy] = useState(selectedZone?.zone.managedBy || telecallers[0]?.name || 'Unassigned');

  const validExtraZoneIds = extraZoneIds.filter((id) => id !== selectedZone?.zone.id);
  const otherDistZones = distZones.filter((z) => z.zone.id !== selectedZone?.zone.id);
  const totalSelectedZones = 1 + validExtraZoneIds.length;

  const quickCityHits = React.useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ district: DistrictRecord; cityName: string; pincode?: string; zone?: ZoneComputed }> = [];
    for (const d of districts) {
      for (const ct of d.cities) {
        const pinMatch = ct.pincodes.find((p) => p.code.includes(q));
        if (ct.name.toLowerCase().includes(q) || pinMatch) {
          const zMatch = zones.find(
            (z) =>
              z.zone.districtId === d.id &&
              z.zone.cities.some((zc) => zc.id === ct.id || zc.name.toLowerCase() === ct.name.toLowerCase())
          );
          hits.push({ district: d, cityName: ct.name, pincode: pinMatch?.code, zone: zMatch });
          if (hits.length >= 6) return hits;
        }
      }
    }
    return hits;
  }, [citySearch, districts, zones]);

  const today = todayISO();
  const endDate = addDaysISO(today, validityDays);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedZone) return;
          onSave({
            zoneId: selectedZone.zone.id,
            extraZoneIds: validExtraZoneIds.length > 0 ? validExtraZoneIds : undefined,
            firmName,
            ownerName,
            phone: '',
            panNumber: panNumber.trim().toUpperCase(),
            city: city || selectedZone.zone.cities[0]?.name || activeDistrict?.name || '',
            gstNumber: gstNumber.trim().toUpperCase(),
            packets,
            validityDays,
            startDate: today,
            endDate,
            managedBy,
            extendExisting: false,
          });
        }}
        className="w-full max-w-lg hud-glass rounded-2xl p-5 space-y-3.5 border border-white/15 text-xs my-auto"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-emerald-400 font-bold uppercase text-[11px]">City-First Fast Entry</div>
            <h3 className="text-base font-bold text-white">Appoint Distributor / Log Order</h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fast City / Pincode Jump Search */}
        <div className="relative">
          <input
            value={citySearch}
            onChange={(e) => setCitySearch(e.target.value)}
            placeholder="Quick find by City or Pincode (e.g. Malegaon, 423203, Hunsur)..."
            className="w-full rounded-xl bg-slate-950 border border-emerald-500/40 px-3 py-2 text-white placeholder:text-slate-400"
          />
          {quickCityHits.length > 0 && (
            <div className="absolute left-0 right-0 top-10 bg-slate-950 border border-white/20 rounded-xl shadow-2xl z-20 max-h-44 overflow-y-auto">
              {quickCityHits.map((h, i) => (
                <button
                  type="button"
                  key={`${h.district.id}-${h.cityName}-${i}`}
                  onClick={() => {
                    setStateId(h.district.stateId);
                    setDistrictId(h.district.id);
                    if (h.zone) setZoneId(h.zone.zone.id);
                    setCity(h.cityName);
                    setCitySearch('');
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-white/10 border-b border-white/5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-white">
                      {h.cityName} {h.pincode ? `(${h.pincode})` : ''}
                    </div>
                    <div className="text-[10.5px] text-slate-400">{h.district.name}, {h.district.stateName}</div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${h.zone ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                    {h.zone ? h.zone.zone.id : 'No Zone Yet'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Step 1: Pick State -> District -> Zone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-slate-300 mb-1">State</label>
            <select
              value={stateId}
              onChange={(e) => {
                const sid = e.target.value;
                setStateId(sid);
                const firstD = districts.find((d) => d.stateId === sid);
                if (firstD) setDistrictId(firstD.id);
              }}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
            >
              {states.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">District</label>
            <select
              value={activeDistrict?.id || ''}
              onChange={(e) => setDistrictId(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
            >
              {stateDistricts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>

        {distZones.length === 0 && activeDistrict ? (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
            <span className="text-amber-200">
              <b>{activeDistrict.name}</b> has no zones yet. Create 5–7L zones in 1 click:
            </span>
            <button
              type="button"
              onClick={() => onAutoCreateDistrictZones(activeDistrict)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold shrink-0 cursor-pointer"
            >
              Create Zones
            </button>
          </div>
        ) : (
          <div>
            <label className="block text-slate-300 mb-1">Select Zone</label>
            <select
              value={selectedZone?.zone.id || ''}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
            >
              {distZones.map((z) => (
                <option key={z.zone.id} value={z.zone.id}>
                  {z.zone.id} · {z.zone.name} ({z.zone.distributor ? `Current: ${z.zone.distributor.firmName}` : 'AVAILABLE'})
                </option>
              ))}
            </select>
            {otherDistZones.length > 0 && (
              <div className="mt-2 p-2.5 rounded-xl bg-slate-950/80 border border-white/10 space-y-1.5">
                <div className="text-[10.5px] font-bold text-sky-300">
                  + Also Assign Extra Zones in {activeDistrict?.name} (Multi-Zone Distributor):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {otherDistZones.map((oz) => {
                    const checked = validExtraZoneIds.includes(oz.zone.id);
                    return (
                      <button
                        key={oz.zone.id}
                        type="button"
                        onClick={() =>
                          setExtraZoneIds((prev) =>
                            prev.includes(oz.zone.id) ? prev.filter((id) => id !== oz.zone.id) : [...prev, oz.zone.id]
                          )
                        }
                        className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                          checked
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {checked ? '✓ ' : '+ '}
                        {oz.zone.id.split('-').pop()} · {oz.zone.name.slice(0, 22)}
                      </button>
                    );
                  })}
                </div>
                {validExtraZoneIds.length > 0 && (
                  <div className="text-[10px] text-emerald-300 font-semibold">
                    Selected {totalSelectedZones} Zones · {formatIN(packets)} pkts/zone ={' '}
                    <b>{formatIN(packets * totalSelectedZones)} Total Packets</b>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Distributor & Order */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-slate-300 mb-1">Firm Name *</label>
            <input value={firmName} onChange={(e) => setFirmName(e.target.value)} required placeholder="e.g. Al-Madina Traders" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Owner Name *</label>
            <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required placeholder="Contact person" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">PAN Card (Optional)</label>
            <input
              value={panNumber}
              onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
              maxLength={10}
              placeholder="e.g. ABCDE1234F"
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">City / Taluka</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Malegaon" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">GST Number (Optional)</label>
            <input
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
              placeholder="e.g. 27ABCDE1234F1Z5"
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Total Packets *</label>
            <input type="number" min={100} value={packets} onChange={(e) => setPackets(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Validity (Days) *</label>
            <input type="number" min={7} value={validityDays} onChange={(e) => setValidityDays(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 mb-1">Managed By (Telecaller)</label>
          <select value={managedBy} onChange={(e) => setManagedBy(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white">
            {telecallers.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
            <option value="Unassigned">Unassigned</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={!selectedZone}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm cursor-pointer"
        >
          Save Distributor & Activate {totalSelectedZones > 1 ? `${totalSelectedZones} Zones` : 'Zone'} ({today} → {endDate})
        </button>
      </form>
    </div>
  );
};
