import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  FileText,
  MapPin,
  MessageCircle,
  Pencil,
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
  getRecommendedZoneCount,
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
  onJumpToDistrictOnMap?: (district: DistrictRecord) => void;
  onOpenZoneTerritory?: (zone: ZoneComputed) => void;
  onOpenZoneStudio?: (district: DistrictRecord) => void;
  onOpenQuickAdd: () => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'appoint' | 'reorder') => void;
  onRemoveDistributor: (zoneId: string) => void;
  onAutoSuggestZones: (district: DistrictRecord, targetPop: number, overrideCount?: number) => void;
  onRenameZone?: (zoneId: string, newName: string) => void;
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
  onJumpToDistrictOnMap,
  onOpenZoneTerritory,
  onOpenZoneStudio,
  onOpenQuickAdd,
  onOpenDistributorModal,
  onRemoveDistributor,
  onAutoSuggestZones,
  onRenameZone,
  onAssignDistricts,
  onApproveDevice,
  onRevokeDevice,
  onAddUser,
  onSyncSheets,
  onSeedStarterZones,
}) => {
  const canEdit = role === 'super_admin' || role === 'admin';
  const isSuper = role === 'super_admin';

  // Clean 3-tab structure
  const [subTab, setSubTab] = useState<'distributors' | 'zones_team' | 'admin'>('distributors');
  const [statusFilter, setStatusFilter] = useState<ZoneStatus | 'all'>('all');
  const [stateFilter, setStateFilter] = useState('');
  const [query, setQuery] = useState('');
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [draftZoneName, setDraftZoneName] = useState('');

  // Simple Zone Count Stepper
  const [builderStateId, setBuilderStateId] = useState('MH');
  const [builderDistId, setBuilderDistId] = useState('MH-NASH-07');
  const builderStateDists = useMemo(
    () => districts.filter((d) => d.stateId === builderStateId),
    [districts, builderStateId]
  );
  const selectedBuilderDist = useMemo(
    () => districts.find((d) => d.id === builderDistId) || builderStateDists[0] || null,
    [districts, builderDistId, builderStateDists]
  );
  const [zoneCount, setZoneCount] = useState(5);

  // Telecaller Bulk Assign
  const telecallers = useMemo(() => users.filter((u) => u.role === 'telecaller'), [users]);
  const [assignTcId, setAssignTcId] = useState(telecallers[0]?.id || '');
  const [assignStateId, setAssignStateId] = useState('MH');
  const [checkedDists, setCheckedDists] = useState<string[]>([]);

  // Google Sheets & User creation
  const [apiUrl, setApiUrl] = useState(getSheetsApiUrl());
  const [syncing, setSyncing] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', phone: '', role: 'telecaller' as UserRole });

  const counts = useMemo(() => {
    const green = computedZones.filter((c) => c.status === 'green').length;
    const orange = computedZones.filter((c) => c.status === 'orange').length;
    const redList = computedZones.filter((c) => c.status === 'red');
    const available = computedZones.filter((c) => c.status === 'available').length;
    const atRiskPackets = redList.reduce((s, c) => s + (c.zone.activeOrder?.packets || c.zone.targetPackets), 0);
    return { green, orange, red: redList.length, available, atRiskPackets };
  }, [computedZones]);

  const filteredZones = useMemo(() => {
    const q = query.trim().toLowerCase();
    return computedZones
      .filter((cz) => {
        if (role === 'telecaller' && cz.zone.managedBy.toLowerCase() !== currentUserName.toLowerCase()) {
          // Telecaller sees all or can filter easily; show all by default sorted with theirs first
        }
        if (statusFilter !== 'all' && cz.status !== statusFilter) return false;
        if (stateFilter && cz.zone.stateId !== stateFilter) return false;
        if (!q) return true;
        const matchesCityPinVillage = cz.zone.cities.some(
          (ct) =>
            ct.name.toLowerCase().includes(q) ||
            ct.pincodes.some(
              (p) =>
                p.code.toLowerCase().includes(q) ||
                p.villages.some((v) => v.toLowerCase().includes(q))
            )
        );
        return (
          matchesCityPinVillage ||
          cz.zone.id.toLowerCase().includes(q) ||
          cz.zone.name.toLowerCase().includes(q) ||
          cz.zone.districtName.toLowerCase().includes(q) ||
          cz.zone.stateName.toLowerCase().includes(q) ||
          cz.zone.managedBy.toLowerCase().includes(q) ||
          (cz.zone.distributor?.firmName || '').toLowerCase().includes(q) ||
          (cz.zone.distributor?.ownerName || '').toLowerCase().includes(q) ||
          (cz.zone.distributor?.phone || '').includes(q)
        );
      })
      .sort((a, b) => {
        const rank: Record<ZoneStatus, number> = { red: 0, orange: 1, available: 2, green: 3, plain: 4 };
        return rank[a.status] - rank[b.status];
      });
  }, [computedZones, statusFilter, stateFilter, query, role, currentUserName]);

  const catalogFallbackHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || filteredZones.length > 0) return [];
    const out: Array<{ district: DistrictRecord; cityName?: string; pincode?: string }> = [];
    for (const d of districts) {
      if (stateFilter && d.stateId !== stateFilter) continue;
      for (const ct of d.cities) {
        const pinHit = ct.pincodes.find(
          (p) => p.code.includes(q) || p.villages.some((v) => v.toLowerCase().includes(q))
        );
        if (ct.name.toLowerCase().includes(q) || pinHit) {
          out.push({ district: d, cityName: ct.name, pincode: pinHit?.code });
          if (out.length >= 6) return out;
        }
      }
      if (d.name.toLowerCase().includes(q)) {
        out.push({ district: d });
        if (out.length >= 6) return out;
      }
    }
    return out;
  }, [query, filteredZones.length, districts, stateFilter]);

  const assignStateDists = useMemo(
    () => districts.filter((d) => d.stateId === assignStateId),
    [districts, assignStateId]
  );

  return (
    <div className="w-full h-full overflow-y-auto thin-scroll bg-slate-950 pt-20 pb-12 px-3 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
              Manage Distribution & Data Entry
            </h1>
            <p className="text-xs text-slate-400">
              Simple workflow: Create Zones → Assign Telecaller → Appoint Distributor → Track Renewals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                onClick={onOpenQuickAdd}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
                Add Distributor / Order
              </button>
            )}
            <button
              onClick={() => exportZonesToCSV(computedZones)}
              className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="w-4 h-4 text-sky-400" />
              Export CSV
            </button>
          </div>
        </div>

        {/* 5 Clickable KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            { key: 'red' as const, label: 'Red (≤15d Alert)', count: counts.red, bg: 'bg-red-500/12 border-red-500/40 text-red-400' },
            { key: 'orange' as const, label: 'Orange (Midway)', count: counts.orange, bg: 'bg-amber-500/12 border-amber-500/40 text-amber-400' },
            { key: 'available' as const, label: 'Available (Open)', count: counts.available, bg: 'bg-sky-500/12 border-sky-500/40 text-sky-400' },
            { key: 'green' as const, label: 'Green (Active)', count: counts.green, bg: 'bg-emerald-500/12 border-emerald-500/40 text-emerald-400' },
          ].map((c) => (
            <button
              key={c.key}
              onClick={() => {
                setSubTab('distributors');
                setStatusFilter((prev) => (prev === c.key ? 'all' : c.key));
              }}
              className={`text-left p-3 rounded-2xl border ${c.bg} cursor-pointer transition ${
                statusFilter === c.key ? 'ring-2 ring-white' : 'hover:opacity-90'
              }`}
            >
              <div className="text-2xl font-black">{c.count}</div>
              <div className="text-xs font-bold text-white mt-0.5">{c.label}</div>
            </button>
          ))}
          <div className="p-3 rounded-2xl border border-red-500/30 bg-slate-900">
            <div className="text-2xl font-black text-white">{formatLakhs(counts.atRiskPackets)}</div>
            <div className="text-xs font-bold text-red-300 mt-0.5 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Packets at Risk
            </div>
          </div>
        </div>

        {/* Simple 3-Tab Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs">
          <button
            onClick={() => setSubTab('distributors')}
            className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
              subTab === 'distributors' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            1. Distributors & Renewals ({computedZones.length})
          </button>
          <button
            onClick={() => setSubTab('zones_team')}
            className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
              subTab === 'zones_team' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            2. Create Zones & Assign Telecallers
          </button>
          {isSuper && (
            <button
              onClick={() => setSubTab('admin')}
              className={`px-4 py-2 rounded-xl font-bold cursor-pointer transition ${
                subTab === 'admin' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              3. Super Admin: Devices, Team & Google Sheet
            </button>
          )}
        </div>

        {/* ================= TAB 1: DISTRIBUTORS & RENEWALS ================= */}
        {subTab === 'distributors' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Pincode (e.g. 423203), City, Zone ID, Distributor, Owner, or Phone..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-white/15 text-white"
                />
              </div>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2.5 text-white"
              >
                <option value="">All States</option>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            {/* Telecaller Instant Spoken Script Box when Searching a City / Pincode */}
            {query.trim().length > 0 && filteredZones.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-400/40 space-y-1.5 text-xs">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  Call-Desk Answer for &ldquo;{query.trim()}&rdquo;
                </div>
                {filteredZones.slice(0, 2).map((match) => (
                  <div key={match.zone.id} className="text-slate-100 leading-relaxed">
                    • Customer falls in <b className="text-white">{match.zone.name}</b> ({match.zone.id}) →{' '}
                    <span className="text-sky-300 font-bold">
                      Handles ALL {match.zone.cities.length} Cities: {match.zone.cities.map((c) => c.name).join(', ')}
                    </span>{' '}
                    ({formatLakhs(match.zone.population)} · {formatIN(match.zone.areaKm2)} km²) —{' '}
                    <b className={STATUS_COLORS[match.status].textClass}>
                      {match.zone.distributor
                        ? `${match.zone.distributor.firmName} (${match.daysLeft}d left)`
                        : 'AVAILABLE (Open for Distributorship)'}
                    </b>
                  </div>
                ))}
              </div>
            )}

            {/* Clean Scannable List (Works identically & smoothly on Mobile + Desktop) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredZones.map((cz) => {
                const m = STATUS_COLORS[cz.status];
                return (
                  <div key={cz.zone.id} className="p-4 rounded-2xl border border-white/10 bg-slate-900/75 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-emerald-400">{cz.zone.id}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${m.badgeClass}`}>
                              {cz.zone.distributor ? `${cz.daysLeft}d left` : 'AVAILABLE'}
                            </span>
                          </div>
                          {canEdit && onRenameZone && (
                            <button
                              type="button"
                              title="Rename Zone"
                              onClick={() => {
                                setEditingZoneId(cz.zone.id);
                                setDraftZoneName(cz.zone.name);
                              }}
                              className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-emerald-300 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {editingZoneId === cz.zone.id && onRenameZone ? (
                          <div className="flex items-center gap-1.5 mt-1.5">
                            <input
                              value={draftZoneName}
                              onChange={(e) => setDraftZoneName(e.target.value)}
                              className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-emerald-400/50 px-2.5 py-1.5 text-xs text-white font-bold"
                              placeholder="Enter Zone Name"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onRenameZone(cz.zone.id, draftZoneName);
                                setEditingZoneId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingZoneId(null)}
                              className="px-2 py-1.5 rounded-lg bg-white/10 text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="font-bold text-white text-sm truncate mt-0.5">
                            {cz.zone.distributor ? `${cz.zone.distributor.firmName} · ${cz.zone.name}` : cz.zone.name}
                          </div>
                        )}

                        <div className="text-slate-400 mt-0.5">
                          {cz.zone.districtName}, {cz.zone.stateName} · {formatLakhs(cz.zone.population)} · {formatIN(cz.zone.areaKm2)} km² · By <b className="text-slate-200">{cz.zone.managedBy}</b>
                        </div>

                        {/* Clear Pill List of EVERY City & Pincode in this Zone */}
                        <div className="flex flex-wrap gap-1 mt-2">
                          <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wide self-center mr-1">
                            Zone Cities ({cz.zone.cities.length}):
                          </span>
                          {cz.zone.cities.map((ct) => (
                            <span
                              key={ct.id}
                              className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-sky-200 text-[10.5px] font-semibold"
                            >
                              {ct.name} ({ct.pincodes.map((p) => p.code).join(', ')})
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {cz.zone.activeOrder ? (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-300">
                          <span>{formatIN(cz.zone.activeOrder.packets)} packets · {cz.zone.distributor?.phone}</span>
                          <span>Exp: {cz.zone.activeOrder.endDate}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full" style={{ width: `${cz.remainingPct}%`, background: m.hex }} />
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-400 text-[11px]">
                        Vacant Zone · Target MOQ: <b className="text-white">{formatIN(cz.zone.targetPackets)} pkts</b>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        onClick={() => onJumpToZoneOnMap(cz)}
                        className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Map
                      </button>
                      {onOpenZoneTerritory && (
                        <button
                          onClick={() => onOpenZoneTerritory(cz)}
                          className="px-2.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" /> Area Sheet
                        </button>
                      )}
                      <a
                        href={cz.zone.distributor ? buildWhatsAppRenewalUrl(cz.zone, cz.daysLeft) : buildWhatsAppPitchUrl(cz.zone)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </a>
                      {canEdit && (
                        <>
                          <button
                            onClick={() => onOpenDistributorModal(cz, cz.zone.distributor ? 'reorder' : 'appoint')}
                            className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer"
                          >
                            {cz.zone.distributor ? 'Log Repeat Order' : 'Appoint Distributor'}
                          </button>
                          {cz.zone.distributor && (
                            <button
                              onClick={() => onRemoveDistributor(cz.zone.id)}
                              title="Remove Distributor"
                              className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredZones.length === 0 && (
              <div className="p-5 rounded-2xl border border-white/10 bg-slate-900/60 space-y-3 text-xs">
                <div className="text-slate-300 font-semibold">
                  No existing zone matched <span className="text-amber-300 font-mono">"{query}"</span>
                  {statusFilter !== 'all' ? ` under filter "${STATUS_COLORS[statusFilter].short}"` : ''}.
                </div>
                {catalogFallbackHits.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-[11px] text-emerald-300 font-bold">
                      Found in All-India Directory (Zones not created yet for this district — tap to open on Map or Create Zones):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {catalogFallbackHits.map((hit, idx) => (
                        <div key={`${hit.district.id}-${idx}`} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {hit.pincode ? `PIN ${hit.pincode} · ` : ''}
                              {hit.cityName || hit.district.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {hit.district.name}, {hit.district.stateName} · Pop: {formatLakhs(hit.district.population)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {onJumpToDistrictOnMap && (
                              <button
                                type="button"
                                onClick={() => onJumpToDistrictOnMap(hit.district)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                              >
                                Open Map
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => onAutoSuggestZones(hit.district, 600000)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold cursor-pointer"
                              >
                                Create Zones
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-400">
                    Tip: Check if a status/state filter is active above, or create zones for that district in Tab 2 first.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: SIMPLE ZONE CREATION & TELECALLER ASSIGNMENT ================= */}
        {subTab === 'zones_team' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            {/* Step A: Divide District into Zones */}
            {canEdit && (
              <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">A. Divide Any District into Zones</h2>
                  <p className="text-slate-400">Pick State & District, choose how many zones you want, and click Create.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">State</label>
                    <select
                      value={builderStateId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        setBuilderStateId(sid);
                        const first = districts.find((d) => d.stateId === sid);
                        if (first) {
                          setBuilderDistId(first.id);
                          setZoneCount(getRecommendedZoneCount(first));
                        }
                      }}
                      className="w-full rounded-xl bg-slate-950 border border-white/15 px-3 py-2.5 text-white"
                    >
                      {states.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">District</label>
                    <select
                      value={selectedBuilderDist?.id || ''}
                      onChange={(e) => {
                        const d = districts.find((x) => x.id === e.target.value);
                        setBuilderDistId(e.target.value);
                        if (d) setZoneCount(getRecommendedZoneCount(d));
                      }}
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
                        Population: <b className="text-white">{formatIN(selectedBuilderDist.population)}</b>
                      </span>
                      <span className="text-emerald-400 font-bold">
                        ~{formatLakhs(Math.round(selectedBuilderDist.population / Math.max(1, zoneCount)))} / zone
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 bg-slate-950 rounded-xl p-1 border border-white/15">
                        <button
                          type="button"
                          onClick={() => setZoneCount((c) => Math.max(1, c - 1))}
                          className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-base cursor-pointer"
                        >
                          -
                        </button>
                        <span className="px-3 font-extrabold text-white text-sm">{zoneCount} Zones</span>
                        <button
                          type="button"
                          onClick={() =>
                            setZoneCount((c) =>
                              Math.min(Math.max(1, selectedBuilderDist.cities.length || 20), c + 1)
                            )
                          }
                          className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-base cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <button
                        onClick={() => {
                          onAutoSuggestZones(selectedBuilderDist, 600000, zoneCount);
                          setSubTab('distributors');
                        }}
                        className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
                      >
                        Create {zoneCount} Zones
                      </button>
                    </div>
                    {onOpenZoneStudio && (
                      <button
                        type="button"
                        onClick={() => onOpenZoneStudio(selectedBuilderDist)}
                        className="w-full py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        Open Production Zone Studio (Live Map + MOQ + Merge + Missing Cities)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step B: Assign Districts to Telecaller */}
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-4">
              <div>
                <h2 className="text-base font-bold text-white">B. Assign Districts to Telecaller</h2>
                <p className="text-slate-400">Pick a Telecaller and check 10–20+ Districts they will manage.</p>
              </div>

              {canEdit && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={assignTcId}
                      onChange={(e) => setAssignTcId(e.target.value)}
                      className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2.5 text-white"
                    >
                      {telecallers.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                    <select
                      value={assignStateId}
                      onChange={(e) => {
                        setAssignStateId(e.target.value);
                        setCheckedDists([]);
                      }}
                      className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2.5 text-white"
                    >
                      {states.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.districtsCount})</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">{checkedDists.length} selected in this state</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCheckedDists(assignStateDists.map((d) => d.id))}
                        className="text-emerald-400 font-bold hover:underline cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setCheckedDists([])}
                        className="text-slate-400 font-bold hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto thin-scroll p-2 rounded-xl bg-slate-950 border border-white/10">
                    {assignStateDists.map((d) => {
                      const checked = checkedDists.includes(d.id);
                      const owner = assignments.find((a) => a.districtId === d.id)?.telecallerName || 'Open';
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
                          <span className="text-[10px] text-slate-400 shrink-0">{owner}</span>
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
                    Assign {checkedDists.length} Districts
                  </button>
                </>
              )}

              {/* Compact Telecaller Summary */}
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                {telecallers.map((t) => {
                  const distCount = assignments.filter((a) => a.telecallerId === t.id).length;
                  const myZones = computedZones.filter((c) => c.zone.managedBy.toLowerCase() === t.name.toLowerCase());
                  return (
                    <div key={t.id} className="flex items-center justify-between p-2 rounded-xl bg-white/5">
                      <span className="font-bold text-white">{t.name}</span>
                      <span className="text-slate-300">{distCount} Districts · {myZones.length} Zones</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: SUPER ADMIN (DEVICES, TEAM & GOOGLE SHEET) ================= */}
        {subTab === 'admin' && isSuper && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Approved & Pending Devices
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
                        <span className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 font-bold">This Device</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" /> Add Admin or Telecaller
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
