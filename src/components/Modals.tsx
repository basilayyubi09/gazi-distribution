import React, { useState } from 'react';
import { Lock, Printer, ShieldAlert, X } from 'lucide-react';
import type {
  ApprovedDevice,
  DistrictRecord,
  StateRecord,
  UserAccount,
  ZoneComputed,
} from '../types';
import { addDaysISO, formatIN, formatLakhs, STATUS_COLORS, todayISO } from '../utils/zoneLogic';
import { getSheetsApiUrl, pushToGoogleSheets } from '../services/sheetsApi';

interface LoginGateProps {
  deviceId: string;
  deviceLabel: string;
  users: UserAccount[];
  devices: ApprovedDevice[];
  onLoginSuccess: (user: UserAccount) => void;
  onRegisterPendingDevice: (user: UserAccount) => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  deviceId,
  deviceLabel,
  users,
  devices,
  onLoginSuccess,
  onRegisterPendingDevice,
}) => {
  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('gazi@2026');
  const [error, setError] = useState('');
  const [pendingMsg, setPendingMsg] = useState('');
  const [loading, setLoading] = useState(false);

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
        setError(res.error);
        return;
      }
    }

    setLoading(false);
    const user = users.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.active
    );
    if (!user) {
      setError('Invalid username or account disabled.');
      return;
    }

    const expectedPass = user.password || (user.username === 'superadmin' ? 'gazi@2026' : `${user.username}@2026`);
    if (password !== expectedPass) {
      setError('Incorrect password.');
      return;
    }

    const matchDev = devices.find((d) => d.deviceId === deviceId && d.userId === user.id);
    if (matchDev && matchDev.status === 'approved') {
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
            <h1 className="text-lg font-extrabold text-white tracking-tight">Gazi Talbina Pvt. Ltd.</h1>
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
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>
        </div>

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

        <div className="text-[11px] text-slate-400 text-center">
          Demo credentials: <span className="font-mono text-slate-200">superadmin / gazi@2026</span> ·{' '}
          <span className="font-mono text-slate-200">admin / admin@2026</span> ·{' '}
          <span className="font-mono text-slate-200">zaid / zaid@2026</span>
        </div>
      </form>
    </div>
  );
};

interface DistributorModalProps {
  zone: ZoneComputed | null;
  mode: 'appoint' | 'reorder';
  telecallers: UserAccount[];
  onClose: () => void;
  onSave: (data: {
    zoneId: string;
    firmName: string;
    ownerName: string;
    phone: string;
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

export const DistributorModal: React.FC<DistributorModalProps> = ({
  zone,
  mode,
  telecallers,
  onClose,
  onSave,
}) => {
  if (!zone) return null;
  const today = todayISO();

  const [firmName, setFirmName] = useState(zone.zone.distributor?.firmName || '');
  const [ownerName, setOwnerName] = useState(zone.zone.distributor?.ownerName || '');
  const [phone, setPhone] = useState(zone.zone.distributor?.phone || '');
  const [city, setCity] = useState(zone.zone.distributor?.city || zone.zone.cities[0]?.name || '');
  const [gstNumber, setGstNumber] = useState(zone.zone.distributor?.gstNumber || '');
  const [packets, setPackets] = useState(zone.zone.activeOrder?.packets || zone.zone.targetPackets || 6000);
  const [validityDays, setValidityDays] = useState(zone.zone.defaultValidityDays || 90);
  const [managedBy, setManagedBy] = useState(zone.zone.managedBy || telecallers[0]?.name || '');
  const [extendExisting, setExtendExisting] = useState(false);

  const startDate = today;
  const baseDate =
    extendExisting && zone.zone.activeOrder && zone.daysLeft > 0
      ? zone.zone.activeOrder.endDate
      : today;
  const endDate = addDaysISO(baseDate, validityDays);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            zoneId: zone.zone.id,
            firmName,
            ownerName,
            phone,
            city,
            gstNumber,
            packets,
            validityDays,
            startDate,
            endDate,
            managedBy,
            extendExisting,
          });
        }}
        className="w-full max-w-lg hud-glass rounded-2xl p-5 space-y-4 border border-white/15 text-xs"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-emerald-400 font-bold">{zone.zone.id}</div>
            <h3 className="text-base font-bold text-white">
              {mode === 'appoint' ? 'Appoint New Distributor' : 'Log Repeat Order / Update Distributor'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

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
            <label className="block text-slate-300 mb-1">Mobile / WhatsApp *</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Total Talbina Packets *</label>
            <input type="number" min={100} value={packets} onChange={(e) => setPackets(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Validity Duration (Days) *</label>
            <input type="number" min={7} value={validityDays} onChange={(e) => setValidityDays(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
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
          <div>
            <label className="block text-slate-300 mb-1">GST Number (Optional)</label>
            <input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
        </div>

        {mode === 'reorder' && zone.daysLeft > 0 && (
          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <input type="checkbox" checked={extendExisting} onChange={(e) => setExtendExisting(e.target.checked)} className="accent-emerald-500" />
            <span className="text-slate-200">
              Extend from existing End Date ({zone.zone.activeOrder?.endDate}) instead of resetting from today
            </span>
          </label>
        )}

        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-emerald-300">
          <span>Validity Window: <b>{startDate}</b> → <b>{endDate}</b></span>
          <span className="font-bold">Zone turns GREEN</span>
        </div>

        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm">
          Save Distributor & Activate Zone
        </button>
      </form>
    </div>
  );
};

interface PosterModalProps {
  district: DistrictRecord | null;
  zones: ZoneComputed[];
  onClose: () => void;
}

export const PosterModal: React.FC<PosterModalProps> = ({ district, zones, onClose }) => {
  if (!district) return null;
  const avgPop = zones.length ? Math.round(district.population / zones.length) : district.population;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-slate-900 border border-white/15 rounded-3xl p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Branded Zone Infographic Card</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF
            </button>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Branded Poster Canvas (inspired by Mysuru & Hyderabad uploaded maps) */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 border border-emerald-500/30 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <img src="./gazi-logo.jpg" alt="Gazi Logo" className="w-12 h-12 rounded-full border border-emerald-400/50" />
              <div>
                <div className="text-emerald-400 font-bold tracking-wider uppercase text-[11px]">Gazi Talbina Private Limited</div>
                <div className="text-lg font-extrabold text-white">
                  {district.name.toUpperCase()} DISTRICT — {zones.length} DISTRIBUTOR ZONES
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-slate-400">Total Pop: <b className="text-white">{formatIN(district.population)}</b></div>
              <div className="text-slate-400">Avg / Zone: <b className="text-emerald-300">{formatIN(avgPop)}</b></div>
            </div>
          </div>

          <div className="space-y-2">
            {zones.map((cz) => {
              const m = STATUS_COLORS[cz.status];
              return (
                <div key={cz.zone.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold px-2 py-1 rounded-lg text-slate-950" style={{ background: m.hex }}>
                      {cz.zone.id}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{cz.zone.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {cz.zone.distributor ? `${cz.zone.distributor.firmName} (${cz.daysLeft}d left)` : 'AVAILABLE FOR APPOINTMENT'} · By {cz.zone.managedBy}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-white">{formatLakhs(cz.zone.population)}</div>
                    <div className="text-[11px] text-emerald-300">{cz.populationSharePct}% share</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Zone-wise Population Share Bar */}
          <div className="pt-2 border-t border-white/10">
            <div className="text-[11px] text-slate-400 mb-1.5 font-semibold">Zone-wise Population Share</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {zones.map((cz) => (
                <div key={cz.zone.id} className="p-2 rounded-lg bg-white/5 border border-white/10 text-center">
                  <div className="font-mono text-[10px] text-slate-300">{cz.zone.id.split('-').pop()}</div>
                  <div className="text-sm font-extrabold text-white">{cz.populationSharePct}%</div>
                </div>
              ))}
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
    firmName: string;
    ownerName: string;
    phone: string;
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
  const [stateId, setStateId] = useState('MH');
  const stateDistricts = districts.filter((d) => d.stateId === stateId);
  const [districtId, setDistrictId] = useState('MH-NASH-07');
  const activeDistrict = stateDistricts.find((d) => d.id === districtId) || stateDistricts[0] || null;
  const distZones = zones.filter((z) => z.zone.districtId === activeDistrict?.id);

  const [zoneId, setZoneId] = useState(distZones[0]?.zone.id || '');
  const selectedZone = distZones.find((z) => z.zone.id === zoneId) || distZones[0] || null;

  const [firmName, setFirmName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [packets, setPackets] = useState(6000);
  const [validityDays, setValidityDays] = useState(90);
  const [managedBy, setManagedBy] = useState(selectedZone?.zone.managedBy || telecallers[0]?.name || 'Unassigned');

  const today = todayISO();
  const endDate = addDaysISO(today, validityDays);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedZone) return;
          onSave({
            zoneId: selectedZone.zone.id,
            firmName,
            ownerName,
            phone,
            city: city || selectedZone.zone.cities[0]?.name || activeDistrict?.name || '',
            gstNumber: '',
            packets,
            validityDays,
            startDate: today,
            endDate,
            managedBy,
            extendExisting: false,
          });
        }}
        className="w-full max-w-lg hud-glass rounded-2xl p-5 space-y-4 border border-white/15 text-xs"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-emerald-400 font-bold uppercase text-[11px]">Fast Data Entry</div>
            <h3 className="text-base font-bold text-white">Quick Add Distributor / Order</h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300">
            <X className="w-4 h-4" />
          </button>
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
            <label className="block text-slate-300 mb-1">Mobile / WhatsApp *</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="10-digit number" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">City / Taluka</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Malegaon" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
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
          Save Distributor & Activate Zone ({today} → {endDate})
        </button>
      </form>
    </div>
  );
};
