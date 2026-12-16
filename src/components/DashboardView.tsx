import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  ApprovedDevice,
  DistrictAssignment,
  DistrictRecord,
  StateRecord,
  UserAccount,
  UserRole,
  ZoneComputed,
  ZoneStatus,
} from '../types';
import {
  buildWhatsAppPitchUrl,
  buildWhatsAppRenewalUrl,
  exportZonesToCSV,
  formatIN,
  formatLakhs,
  STATUS_COLORS,
} from '../utils/zoneLogic';
import { getSheetsApiUrl, setSheetsApiUrl } from '../services/sheetsApi';

interface DashboardViewProps {
  role: UserRole;
  currentUserName: string;
  currentDeviceId: string;
  users: UserAccount[];
  devices: ApprovedDevice[];
  states: StateRecord[];
  districts: DistrictRecord[];
  assignments: DistrictAssignment[];
  computedZones: ZoneComputed[];
  onJumpToZoneOnMap: (zone: ZoneComputed) => void;
  onOpenQuickAdd: () => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'appoint' | 'reorder') => void;
  onRemoveDistributor: (zoneId: string) => void;
  onAutoSuggestZones: (district: DistrictRecord, targetPop: number) => void;
  onAssignDistricts: (telecallerId: string, telecallerName: string, districtIds: string[]) => void;
  onApproveDevice: (deviceId: string) => void;
  onRevokeDevice: (deviceId: string) => void;
  onAddUser: (user: UserAccount) => void;
  onSyncSheets: (url: string) => Promise<void>;
  onSeedStarterZones: () => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  role,
  currentUserName,
  currentDeviceId,
  users,
  devices,
  states,
  districts,
  assignments,
  computedZones,
  onJumpToZoneOnMap,
  onOpenQuickAdd,
  onOpenDistributorModal,
  onRemoveDistributor,
  onAutoSuggestZones,
  onAssignDistricts,
  onApproveDevice,
  onRevokeDevice,
  onAddUser,
  onSyncSheets,
  onSeedStarterZones,
}) => {
  const canEdit = role === 'super_admin' || role === 'admin';
  const isSuper = role === 'super_admin';

  const [subTab, setSubTab] = useState<'zones' | 'builder' | 'telecallers' | 'admin'>('zones');
  const [statusFilter, setStatusFilter] = useState<ZoneStatus | 'all'>('all');
  const [stateFilter, setStateFilter] = useState('');
  const [telecallerFilter, setTelecallerFilter] = useState('');
  const [query, setQuery] = useState('');

  // Zone Builder state
  const [builderStateId, setBuilderStateId] = useState('MH');
  const [builderDistId, setBuilderDistId] = useState('MH-NASH-07');
  const [builderTargetPop, setBuilderTargetPop] = useState(600000);

  // Telecaller Bulk Assign state
  const telecallers = useMemo(() => users.filter((u) => u.role === 'telecaller'), [users]);
  const [assignTcId, setAssignTcId] = useState(telecallers[0]?.id || '');
  const [assignStateId, setAssignStateId] = useState('MH');
  const [checkedDists, setCheckedDists] = useState<string[]>([]);

  // Google Sheets & User creation state
  const [apiUrl, setApiUrl] = useState(getSheetsApiUrl());
  const [syncing, setSyncing] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', phone: '', role: 'telecaller' as UserRole });

  const counts = useMemo(() => {
    const green = computedZones.filter((c) => c.status === 'green');
    const orange = computedZones.filter((c) => c.status === 'orange');
    const red = computedZones.filter((c) => c.status === 'red');
    const available = computedZones.filter((c) => c.status === 'available');
    const atRiskPackets = red.reduce((s, c) => s + (c.zone.activeOrder?.packets || c.zone.targetPackets), 0);
    return {
      green: green.length,
      orange: orange.length,
      red: red.length,
      available: available.length,
      atRiskPackets,
    };
  }, [computedZones]);

  const filteredZones = useMemo(() => {
    const q = query.trim().toLowerCase();
    return computedZones
      .filter((cz) => {
        if (statusFilter !== 'all' && cz.status !== statusFilter) return false;
        if (stateFilter && cz.zone.stateId !== stateFilter) return false;
        if (telecallerFilter && cz.zone.managedBy !== telecallerFilter) return false;
        if (role === 'telecaller' && telecallerFilter === '__me__' && cz.zone.managedBy.toLowerCase() !== currentUserName.toLowerCase()) return false;
        if (!q) return true;
        return (
          cz.zone.id.toLowerCase().includes(q) ||
          cz.zone.name.toLowerCase().includes(q) ||
          cz.zone.districtName.toLowerCase().includes(q) ||
          cz.zone.stateName.toLowerCase().includes(q) ||
          (cz.zone.distributor?.firmName || '').toLowerCase().includes(q) ||
          (cz.zone.distributor?.phone || '').includes(q)
        );
      })
      .sort((a, b) => {
        const rank: Record<ZoneStatus, number> = { red: 0, orange: 1, available: 2, green: 3, plain: 4 };
        return rank[a.status] - rank[b.status];
      });
  }, [computedZones, statusFilter, stateFilter, telecallerFilter, query, role, currentUserName]);

  const builderStateDists = useMemo(
    () => districts.filter((d) => d.stateId === builderStateId),
    [districts, builderStateId]
  );
  const selectedBuilderDist = useMemo(
    () => districts.find((d) => d.id === builderDistId) || builderStateDists[0] || null,
    [districts, builderDistId, builderStateDists]
  );

  const assignStateDists = useMemo(
    () => districts.filter((d) => d.stateId === assignStateId),
    [districts, assignStateId]
  );

  return (
    <div className="w-full h-full overflow-y-auto thin-scroll bg-slate-950 pt-24 sm:pt-20 pb-12 px-3 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Top Action & Summary Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-white tracking-tight">
              Distribution Dashboard & Data Entry
            </h1>
            <p className="text-xs text-slate-400">
              Manage Zones, Appoint Distributors, Log Reorders, Assign Telecallers & Approve Devices in one place
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                onClick={onOpenQuickAdd}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-2 shadow-lg cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
                Quick Add Distributor / Order
              </button>
            )}
            <button
              onClick={() => exportZonesToCSV(computedZones)}
              className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-semibold text-xs flex items-center gap-2 cursor-pointer transition"
            >
              <Download className="w-4 h-4 text-sky-400" />
              Export CSV
            </button>
          </div>
        </div>

        {/* 5 Big Clickable Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { key: 'green' as const, label: 'Green (Active)', count: counts.green, sub: '>50% validity left', border: 'border-emerald-500/40', bg: 'bg-emerald-500/10', text: 'text-emerald-400' },
            { key: 'orange' as const, label: 'Orange (Midway)', count: counts.orange, sub: '≥50% elapsed', border: 'border-amber-500/40', bg: 'bg-amber-500/10', text: 'text-amber-400' },
            { key: 'red' as const, label: 'Red (≤15d Alert)', count: counts.red, sub: 'Urgent renewal', border: 'border-red-500/40', bg: 'bg-red-500/10', text: 'text-red-400' },
            { key: 'available' as const, label: 'Available Zones', count: counts.available, sub: 'Ready to appoint', border: 'border-sky-500/40', bg: 'bg-sky-500/10', text: 'text-sky-400' },
          ].map((c) => {
            const active = statusFilter === c.key;
            return (
              <button
                key={c.key}
                onClick={() => {
                  setSubTab('zones');
                  setStatusFilter((prev) => (prev === c.key ? 'all' : c.key));
                }}
                className={`text-left p-3.5 rounded-2xl border ${c.border} ${c.bg} transition cursor-pointer ${
                  active ? 'ring-2 ring-white' : 'hover:opacity-90'
                }`}
              >
                <div className={`text-2xl font-black ${c.text}`}>{c.count}</div>
                <div className="text-xs font-bold text-white mt-0.5">{c.label}</div>
                <div className="text-[11px] text-slate-400">{c.sub}</div>
              </button>
            );
          })}
          <div className="p-3.5 rounded-2xl border border-red-500/30 bg-slate-900/80">
            <div className="text-2xl font-black text-white">{formatLakhs(counts.atRiskPackets)}</div>
            <div className="text-xs font-bold text-red-300 mt-0.5 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> At-Risk Packets
            </div>
            <div className="text-[11px] text-slate-400">Expiring in ≤15 days</div>
          </div>
        </div>

        {/* Clean Workspace Sub-Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs">
          <button
            onClick={() => setSubTab('zones')}
            className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
              subTab === 'zones' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            All Zones & Distributors ({computedZones.length})
          </button>
          {canEdit && (
            <button
              onClick={() => setSubTab('builder')}
              className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
                subTab === 'builder' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              Divide District into Zones
            </button>
          )}
          <button
            onClick={() => setSubTab('telecallers')}
            className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
              subTab === 'telecallers' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Telecaller Territory & Leaderboard
          </button>
          {isSuper && (
            <button
              onClick={() => setSubTab('admin')}
              className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
                subTab === 'admin' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              Super Admin: Devices, Team & Sheets
            </button>
          )}
        </div>

        {/* ================= SUBTAB 1: ALL ZONES & DISTRIBUTORS TABLE ================= */}
        {subTab === 'zones' && (
          <div className="space-y-3">
            {/* Filters Row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Zone ID, Firm Name, Phone, District, State..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-white"
                />
              </div>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
              >
                <option value="">All States</option>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select
                value={telecallerFilter}
                onChange={(e) => setTelecallerFilter(e.target.value)}
                className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
              >
                <option value="">All Telecallers</option>
                {telecallers.map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </div>

            {/* Mobile Native Stacked Cards */}
            <div className="md:hidden space-y-2.5">
              {filteredZones.map((cz) => {
                const m = STATUS_COLORS[cz.status];
                return (
                  <div key={cz.zone.id} className="p-3.5 rounded-2xl border border-white/10 bg-slate-900/80 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-emerald-400">{cz.zone.id}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${m.badgeClass}`}>
                        {cz.zone.distributor ? `${cz.daysLeft}d left` : 'AVAILABLE'}
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-white">{cz.zone.name}</div>
                      <div className="text-[11px] text-slate-400">{cz.zone.districtName}, {cz.zone.stateName} · {formatLakhs(cz.zone.population)}</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{cz.zone.distributor ? cz.zone.distributor.firmName : 'Vacant Zone'}</div>
                        <div className="text-[11px] text-slate-400">By {cz.zone.managedBy}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-white">{formatIN(cz.zone.activeOrder?.packets || cz.zone.targetPackets)} pkts</div>
                        <div className="text-[11px] text-slate-400">{cz.zone.activeOrder?.endDate || 'MOQ'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => onJumpToZoneOnMap(cz)} className="flex-1 py-2 rounded-xl bg-white/10 text-white font-bold flex items-center justify-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Map
                      </button>
                      <a
                        href={cz.zone.distributor ? buildWhatsAppRenewalUrl(cz.zone, cz.daysLeft) : buildWhatsAppPitchUrl(cz.zone)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 font-bold flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </a>
                      {canEdit && (
                        <button
                          onClick={() => onOpenDistributorModal(cz, cz.zone.distributor ? 'reorder' : 'appoint')}
                          className="flex-1 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold"
                        >
                          {cz.zone.distributor ? 'Reorder' : 'Appoint'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Responsive Table */}
            <div className="hidden md:block rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-slate-300 border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4 font-bold">Zone ID & Territory</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Distributor</th>
                      <th className="py-3 px-4 font-bold">Order & Validity</th>
                      <th className="py-3 px-4 font-bold">Managed By</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredZones.map((cz) => {
                      const m = STATUS_COLORS[cz.status];
                      return (
                        <tr key={cz.zone.id} className="hover:bg-white/5 transition">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-emerald-400">{cz.zone.id}</div>
                            <div className="font-semibold text-white">{cz.zone.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {cz.zone.districtName}, {cz.zone.stateName} · {formatLakhs(cz.zone.population)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${m.badgeClass}`}>
                              {cz.zone.distributor ? `${cz.daysLeft}d left` : 'AVAILABLE'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {cz.zone.distributor ? (
                              <>
                                <div className="font-bold text-white">{cz.zone.distributor.firmName}</div>
                                <div className="text-[11px] text-slate-400">
                                  {cz.zone.distributor.ownerName} · {cz.zone.distributor.phone}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400">Vacant — Ready to appoint</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {cz.zone.activeOrder ? (
                              <div className="space-y-1 min-w-[130px]">
                                <div className="font-semibold text-white">
                                  {formatIN(cz.zone.activeOrder.packets)} pkts · {cz.zone.activeOrder.endDate}
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                  <div className="h-full" style={{ width: `${cz.remainingPct}%`, background: m.hex }} />
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">MOQ: {formatIN(cz.zone.targetPackets)} pkts</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-200">{cz.zone.managedBy}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => onJumpToZoneOnMap(cz)}
                                title="View on 3D Map"
                                className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer"
                              >
                                <MapPin className="w-4 h-4 text-emerald-400" />
                              </button>
                              <a
                                href={
                                  cz.zone.distributor
                                    ? buildWhatsAppRenewalUrl(cz.zone, cz.daysLeft)
                                    : buildWhatsAppPitchUrl(cz.zone)
                                }
                                target="_blank"
                                rel="noreferrer"
                                title="WhatsApp"
                                className="p-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </a>
                              {canEdit && (
                                <>
                                  <button
                                    onClick={() =>
                                      onOpenDistributorModal(cz, cz.zone.distributor ? 'reorder' : 'appoint')
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                                  >
                                    {cz.zone.distributor ? 'Reorder' : 'Appoint'}
                                  </button>
                                  {cz.zone.distributor && (
                                    <button
                                      onClick={() => onRemoveDistributor(cz.zone.id)}
                                      title="Remove Distributor"
                                      className="p-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredZones.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No matching zones found. Use <b>Divide District into Zones</b> or <b>Quick Add Distributor</b> above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= SUBTAB 2: EASY ZONE BUILDER ================= */}
        {subTab === 'builder' && canEdit && (
          <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 max-w-2xl space-y-4 text-xs">
            <div>
              <h2 className="text-base font-bold text-white">Divide Any District into Population Zones (5–7 Lakh Rule)</h2>
              <p className="text-slate-400">Pick a State and District — the app automatically creates balanced Zones with Unique IDs.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">1. Select State</label>
                <select
                  value={builderStateId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    setBuilderStateId(sid);
                    const first = districts.find((d) => d.stateId === sid);
                    if (first) setBuilderDistId(first.id);
                  }}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2.5 text-white"
                >
                  {states.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.districtsCount} Districts)</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">2. Select District</label>
                <select
                  value={selectedBuilderDist?.id || ''}
                  onChange={(e) => setBuilderDistId(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2.5 text-white"
                >
                  {builderStateDists.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({formatLakhs(d.population)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedBuilderDist && (
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">
                    District Population: <b className="text-white">{formatIN(selectedBuilderDist.population)}</b> · Area: <b className="text-white">{formatIN(selectedBuilderDist.areaKm2)} km²</b>
                  </span>
                  <span className="text-emerald-400 font-bold text-sm">
                    {Math.max(1, Math.round(selectedBuilderDist.population / builderTargetPop))} Zones
                  </span>
                </div>
                <label className="block text-slate-300">
                  Target Population per Zone: <b>{(builderTargetPop / 100000).toFixed(2)} Lakh</b>
                  <input
                    type="range"
                    min={500000}
                    max={700000}
                    step={25000}
                    value={builderTargetPop}
                    onChange={(e) => setBuilderTargetPop(Number(e.target.value))}
                    className="w-full accent-emerald-500 mt-1"
                  />
                </label>
                <button
                  onClick={() => {
                    onAutoSuggestZones(selectedBuilderDist, builderTargetPop);
                    setSubTab('zones');
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
                >
                  Generate {Math.max(1, Math.round(selectedBuilderDist.population / builderTargetPop))} Zones for {selectedBuilderDist.name}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= SUBTAB 3: TELECALLER TERRITORY ================= */}
        {subTab === 'telecallers' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="text-sm font-bold text-white">Telecaller Performance</h2>
              {telecallers.map((t) => {
                const distCount = assignments.filter((a) => a.telecallerId === t.id).length;
                const myZones = computedZones.filter((c) => c.zone.managedBy.toLowerCase() === t.name.toLowerCase());
                const g = myZones.filter((c) => c.status === 'green').length;
                const o = myZones.filter((c) => c.status === 'orange').length;
                const r = myZones.filter((c) => c.status === 'red').length;
                const av = myZones.filter((c) => c.status === 'available').length;
                return (
                  <div key={t.id} className="p-3.5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-white text-sm">{t.name}</div>
                        <div className="text-slate-400">{distCount} Districts · {myZones.length} Zones</div>
                      </div>
                      <span className="font-mono text-slate-400">{t.phone}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">{g} Green</span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">{o} Orange</span>
                      <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 font-semibold">{r} Red</span>
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-semibold">{av} Available</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {canEdit && (
              <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                <h2 className="text-sm font-bold text-white">Assign Districts (10–20+) to Telecaller</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={assignTcId}
                    onChange={(e) => setAssignTcId(e.target.value)}
                    className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
                  >
                    {telecallers.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <select
                    value={assignStateId}
                    onChange={(e) => setAssignStateId(e.target.value)}
                    className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
                  >
                    {states.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.districtsCount})</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-72 overflow-y-auto thin-scroll p-2 rounded-xl bg-slate-950 border border-white/10">
                  {assignStateDists.map((d) => {
                    const checked = checkedDists.includes(d.id);
                    const owner = assignments.find((a) => a.districtId === d.id)?.telecallerName || 'Unassigned';
                    return (
                      <label key={d.id} className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-white/5 cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCheckedDists((prev) =>
                                e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)
                              )
                            }
                            className="accent-emerald-500"
                          />
                          <span className="text-white truncate">{d.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">{owner}</span>
                      </label>
                    );
                  })}
                </div>

                <button
                  disabled={checkedDists.length === 0}
                  onClick={() => {
                    const tc = telecallers.find((t) => t.id === assignTcId);
                    if (!tc) return;
                    onAssignDistricts(tc.id, tc.name, checkedDists);
                    setCheckedDists([]);
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-extrabold cursor-pointer"
                >
                  Assign {checkedDists.length} Selected Districts
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= SUBTAB 4: SUPER ADMIN (DEVICES, TEAM & SHEETS) ================= */}
        {subTab === 'admin' && isSuper && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            {/* Devices */}
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Device Whitelist ({devices.length})
                </h2>
                <span className="font-mono text-[11px] text-emerald-400">Yours: {currentDeviceId}</span>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto thin-scroll">
                {devices.map((dev) => (
                  <div key={`${dev.deviceId}_${dev.userId}`} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {dev.userName} <span className="text-emerald-400 uppercase text-[10px]">({dev.role})</span>
                      </div>
                      <div className="font-mono text-slate-300">{dev.deviceId}</div>
                      <div className="text-[11px] text-slate-400">{dev.deviceLabel}</div>
                    </div>
                    <div className="shrink-0">
                      {dev.status !== 'approved' ? (
                        <button
                          onClick={() => onApproveDevice(dev.deviceId)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                      ) : dev.deviceId !== currentDeviceId ? (
                        <button
                          onClick={() => onRevokeDevice(dev.deviceId)}
                          className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 border border-red-500/40 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldOff className="w-3.5 h-3.5" /> Revoke
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 font-bold">Active</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Add Team Member + Google Sheets */}
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" /> Add Admin / Telecaller
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <input placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white" />
                  <input placeholder="Username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white" />
                  <input placeholder="Password" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white" />
                  <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })} className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white">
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
                  className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold cursor-pointer flex items-center justify-center gap-2"
                >
                  <Users className="w-4 h-4" /> Create Team Account
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-400" /> Google Sheets Sync
                </h2>
                <input
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white font-mono text-[11px]"
                />
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      setSyncing(true);
                      setSheetsApiUrl(apiUrl);
                      await onSyncSheets(apiUrl);
                      setSyncing(false);
                    }}
                    disabled={syncing}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                    Sync Now
                  </button>
                  <button
                    onClick={async () => {
                      setSyncing(true);
                      await onSeedStarterZones();
                      setSyncing(false);
                    }}
                    disabled={syncing}
                    className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold cursor-pointer"
                  >
                    Push Starter Zones
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
