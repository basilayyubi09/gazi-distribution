import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Users,
  X,
} from 'lucide-react';
import type {
  ApprovedDevice,
  DistrictAssignment,
  DistrictRecord,
  StateRecord,
  UserAccount,
  UserRole,
  ZoneComputed,
} from '../types';
import { exportZonesToCSV, formatIN, formatLakhs, STATUS_COLORS } from '../utils/zoneLogic';
import { getSheetsApiUrl, setSheetsApiUrl } from '../services/sheetsApi';

interface AdminDrawerProps {
  open: boolean;
  role: UserRole;
  currentDeviceId: string;
  users: UserAccount[];
  devices: ApprovedDevice[];
  states: StateRecord[];
  districts: DistrictRecord[];
  assignments: DistrictAssignment[];
  computedZones: ZoneComputed[];
  onClose: () => void;
  onJumpToZone: (zone: ZoneComputed) => void;
  onAssignDistricts: (telecallerId: string, telecallerName: string, districtIds: string[]) => void;
  onApproveDevice: (deviceId: string, userId?: string) => Promise<void> | void;
  onRevokeDevice: (deviceId: string, userId?: string) => Promise<void> | void;
  onAddUser: (user: UserAccount) => void;
  onSyncSheets: (url: string) => Promise<void>;
  onSeedStarterZones: () => Promise<void>;
}

export const AdminDrawer: React.FC<AdminDrawerProps> = ({
  open,
  role,
  currentDeviceId,
  users,
  devices,
  states,
  districts,
  assignments,
  computedZones,
  onClose,
  onJumpToZone,
  onAssignDistricts,
  onApproveDevice,
  onRevokeDevice,
  onAddUser,
  onSyncSheets,
  onSeedStarterZones,
}) => {
  const [tab, setTab] = useState<'radar' | 'territory' | 'security' | 'sheets'>('radar');
  const [selectedTelecallerId, setSelectedTelecallerId] = useState(
    users.find((u) => u.role === 'telecaller')?.id || ''
  );
  const [stateFilter, setStateFilter] = useState('MH');
  const [distQuery, setDistQuery] = useState('');
  const [checkedDistIds, setCheckedDistIds] = useState<string[]>([]);
  const [apiUrl, setApiUrl] = useState(getSheetsApiUrl());
  const [syncing, setSyncing] = useState(false);

  // Add user form (Super Admin)
  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', phone: '', role: 'telecaller' as UserRole });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmRevokeKey, setConfirmRevokeKey] = useState<string | null>(null);

  const telecallers = useMemo(() => users.filter((u) => u.role === 'telecaller'), [users]);

  const redZones = useMemo(() => computedZones.filter((c) => c.status === 'red'), [computedZones]);
  const orangeZones = useMemo(() => computedZones.filter((c) => c.status === 'orange'), [computedZones]);
  const availableZones = useMemo(() => computedZones.filter((c) => c.status === 'available'), [computedZones]);

  const atRiskPackets = useMemo(
    () => redZones.reduce((acc, c) => acc + (c.zone.activeOrder?.packets || c.zone.targetPackets), 0),
    [redZones]
  );

  // Telecaller Performance Leaderboard
  const leaderboard = useMemo(() => {
    return telecallers.map((t) => {
      const assignedDists = assignments.filter((a) => a.telecallerId === t.id);
      const myZones = computedZones.filter((c) => c.zone.managedBy.toLowerCase() === t.name.toLowerCase());
      const green = myZones.filter((c) => c.status === 'green').length;
      const orange = myZones.filter((c) => c.status === 'orange').length;
      const red = myZones.filter((c) => c.status === 'red').length;
      const avail = myZones.filter((c) => c.status === 'available').length;
      const activeTotal = green + orange + red;
      const retentionPct = activeTotal > 0 ? Math.round(((green + orange) / activeTotal) * 100) : 100;
      return { user: t, assignedCount: assignedDists.length, myZonesCount: myZones.length, green, orange, red, avail, retentionPct };
    });
  }, [telecallers, assignments, computedZones]);

  const filteredDistricts = useMemo(() => {
    return districts
      .filter((d) => (!stateFilter || d.stateId === stateFilter) && d.name.toLowerCase().includes(distQuery.toLowerCase()))
      .slice(0, 60);
  }, [districts, stateFilter, distQuery]);

  if (!open) return null;

  const canManageTerritory = role === 'super_admin' || role === 'admin';
  const isSuper = role === 'super_admin';

  const handleBulkAssign = () => {
    const tc = telecallers.find((t) => t.id === selectedTelecallerId);
    if (!tc || checkedDistIds.length === 0) return;
    onAssignDistricts(tc.id, tc.name, checkedDistIds);
    setCheckedDistIds([]);
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm flex justify-start">
      <div className="w-full max-w-xl h-full hud-glass border-r border-white/15 flex flex-col">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="./gazi-logo.jpg" alt="Gazi Logo" className="w-9 h-9 rounded-full object-cover border border-white/20" />
            <div>
              <h2 className="text-sm font-bold text-white">GAZI WELLNESS Command Center</h2>
              <p className="text-xs text-slate-400">Alerts Radar · Telecaller Territory · Security · Sheets Sync</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2.5 border-b border-white/10 flex gap-1.5 overflow-x-auto text-xs">
          <button
            onClick={() => setTab('radar')}
            className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition ${
              tab === 'radar' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Packet Radar ({redZones.length} Red)
          </button>
          <button
            onClick={() => setTab('territory')}
            className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition ${
              tab === 'territory' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Telecaller Territory
          </button>
          {isSuper && (
            <button
              onClick={() => setTab('security')}
              className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition ${
                tab === 'security' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              Devices & Users
            </button>
          )}
          <button
            onClick={() => setTab('sheets')}
            className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 transition ${
              tab === 'sheets' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Sheets & Export
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-4 overflow-y-auto thin-scroll flex-1 space-y-4 text-xs">
          {/* ============== TAB 1: PACKET RADAR ============== */}
          {tab === 'radar' && (
            <>
              <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-between gap-3">
                <div>
                  <div className="text-red-300 font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> At-Risk Packet Radar (Next 15 Days)
                  </div>
                  <div className="text-lg font-extrabold text-white mt-0.5">
                    {formatIN(atRiskPackets)} Packets At Risk
                  </div>
                  <div className="text-slate-300">
                    {redZones.length} Red Zones expiring soon · {orangeZones.length} Orange midway · {availableZones.length} Available
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-300 uppercase tracking-wider text-[11px]">
                  Priority Renewal & Vacant Queue (Click to Fly on 3D Map)
                </div>
                {[...redZones, ...orangeZones, ...availableZones].map((cz) => {
                  const m = STATUS_COLORS[cz.status];
                  return (
                    <button
                      key={cz.zone.id}
                      onClick={() => {
                        onJumpToZone(cz);
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-3 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-white">{cz.zone.id}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${m.badgeClass}`}>
                            {cz.zone.distributor ? `${cz.daysLeft}d left` : 'AVAILABLE'}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-200 truncate mt-0.5">
                          {cz.zone.distributor ? cz.zone.distributor.firmName : cz.zone.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {cz.zone.districtName}, {cz.zone.stateId} · Managed By: <b className="text-slate-200">{cz.zone.managedBy}</b>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-white">{formatLakhs(cz.zone.population)}</div>
                        <div className="text-[11px] text-slate-400">{formatIN(cz.zone.targetPackets)} pkts</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* ============== TAB 2: TELECALLER TERRITORY & LEADERBOARD ============== */}
          {tab === 'territory' && (
            <>
              <div className="space-y-2">
                <div className="font-bold text-slate-300 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-400" /> Telecaller Leaderboard & Load Balance
                </div>
                {leaderboard.map((row) => (
                  <div key={row.user.id} className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-white">{row.user.name}</span>
                        <span className="text-slate-400 ml-2">({row.assignedCount} Districts · {row.myZonesCount} Zones)</span>
                      </div>
                      <span className="font-bold text-emerald-400">{row.retentionPct}% Retention</span>
                    </div>
                    <div className="flex gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">{row.green} Green</span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">{row.orange} Orange</span>
                      <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300">{row.red} Red</span>
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">{row.avail} Available</span>
                    </div>
                  </div>
                ))}
              </div>

              {canManageTerritory && (
                <div className="p-3.5 rounded-xl bg-white/5 border border-emerald-500/30 space-y-3">
                  <div className="font-bold text-emerald-300">
                    Bulk Assign Districts (10–20+) to Telecaller
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={selectedTelecallerId}
                      onChange={(e) => setSelectedTelecallerId(e.target.value)}
                      className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-2 text-white"
                    >
                      {telecallers.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                    <select
                      value={stateFilter}
                      onChange={(e) => setStateFilter(e.target.value)}
                      className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-2 text-white"
                    >
                      <option value="">All States</option>
                      {states.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.districtsCount})</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={distQuery}
                    onChange={(e) => setDistQuery(e.target.value)}
                    placeholder="Filter districts..."
                    className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-1.5 text-white"
                  />
                  <div className="max-h-44 overflow-y-auto thin-scroll space-y-1 border border-white/10 rounded-lg p-2 bg-slate-950/60">
                    {filteredDistricts.map((d) => {
                      const checked = checkedDistIds.includes(d.id);
                      const currentOwner = assignments.find((a) => a.districtId === d.id)?.telecallerName || 'Unassigned';
                      return (
                        <label key={d.id} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-white/5 cursor-pointer">
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCheckedDistIds((prev) =>
                                  e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                                )
                              }
                              className="accent-emerald-500"
                            />
                            <span className="text-white truncate">{d.name}</span>
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">{currentOwner}</span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    onClick={handleBulkAssign}
                    disabled={checkedDistIds.length === 0}
                    className="w-full py-2 rounded-xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-bold"
                  >
                    Assign {checkedDistIds.length} Selected Districts
                  </button>
                </div>
              )}
            </>
          )}

          {/* ============== TAB 3: DEVICE SECURITY & USERS (SUPER ADMIN) ============== */}
          {tab === 'security' && isSuper && (
            <>
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="text-slate-300">Your Active Device ID:</div>
                <div className="font-mono font-bold text-emerald-300 text-sm">{currentDeviceId}</div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Registered & Pending Devices ({devices.length})
                </div>
                {devices.map((dev) => {
                  const rowKey = `${dev.deviceId}_${dev.userId}`;
                  const isConfirming = confirmRevokeKey === rowKey;
                  const statusBadge =
                    dev.status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : dev.status === 'revoked'
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-amber-500/20 text-amber-300';
                  return (
                    <div key={rowKey} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">{dev.userName}</span>
                          <span className="uppercase text-[10px] text-emerald-400">{dev.role}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9.5px] uppercase font-bold ${statusBadge}`}>{dev.status}</span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-300">{dev.deviceId}</div>
                        <div className="text-[11px] text-slate-400">{dev.deviceLabel}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {dev.status !== 'approved' ? (
                          <button
                            onClick={() => {
                              setConfirmRevokeKey(null);
                              onApproveDevice(dev.deviceId, dev.userId);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve
                          </button>
                        ) : dev.deviceId !== currentDeviceId ? (
                          isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => {
                                  onRevokeDevice(dev.deviceId, dev.userId);
                                  setConfirmRevokeKey(null);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-red-500 text-white font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setConfirmRevokeKey(null)}
                                className="px-2 py-1.5 rounded-lg bg-white/10 text-slate-200 font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmRevokeKey(rowKey)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 border border-red-500/40 font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <ShieldOff className="w-3.5 h-3.5" /> Revoke
                            </button>
                          )
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">This Device</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add User */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-400" /> Add Admin or Telecaller
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Full Name"
                    value={newUser.name}
                    onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                    className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                  />
                  <input
                    placeholder="Username"
                    value={newUser.username}
                    onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                    className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                  />
                  <div className="relative">
                    <input
                      placeholder="Password"
                      type={showNewPassword ? 'text' : 'password'}
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-white/15 pl-2.5 pr-8 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                    className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-white"
                  >
                    <option value="telecaller">Telecaller (View-Only)</option>
                    <option value="admin">Admin (Manager)</option>
                  </select>
                </div>
                <button
                  onClick={() => {
                    if (!newUser.name || !newUser.username) return;
                    onAddUser({
                      id: `USR-${Date.now().toString().slice(-4)}`,
                      name: newUser.name,
                      username: newUser.username,
                      password: newUser.password || 'gazi@2026',
                      role: newUser.role,
                      phone: newUser.phone || '9800000000',
                      active: true,
                    });
                    setNewUser({ name: '', username: '', password: '', phone: '', role: 'telecaller' });
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold"
                >
                  Create User Account
                </button>
              </div>
            </>
          )}

          {/* ============== TAB 4: GOOGLE SHEETS SYNC & EXCEL EXPORT ============== */}
          {tab === 'sheets' && (
            <>
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-emerald-400" /> Google Sheets Backend URL (Code.gs)
                </div>
                <p className="text-slate-400">
                  Paste your deployed Google Apps Script Web App URL to sync Zones, Distributors, Orders, Users & Devices live with Google Sheets.
                </p>
                <input
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-white font-mono text-[11px]"
                />
                <button
                  onClick={async () => {
                    setSyncing(true);
                    setSheetsApiUrl(apiUrl);
                    await onSyncSheets(apiUrl);
                    setSyncing(false);
                  }}
                  disabled={syncing}
                  className="w-full py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Syncing with Google Sheets...' : 'Save URL & Sync Now'}
                </button>
                {role !== 'telecaller' && (
                  <button
                    onClick={async () => {
                      setSyncing(true);
                      await onSeedStarterZones();
                      setSyncing(false);
                    }}
                    disabled={syncing}
                    className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-semibold"
                  >
                    Push Mysuru, Hyderabad & Nashik Zones to Sheet
                  </button>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="font-bold text-white">Export All-India Zones & Distributors</div>
                <button
                  onClick={() => exportZonesToCSV(computedZones)}
                  className="w-full py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-bold flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download Excel / CSV Report ({computedZones.length} Zones)
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
