import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ApprovedDevice,
  DistrictAssignment,
  DistrictRecord,
  OrderDispatchStatus,
  OrderRecord,
  StateRecord,
  UserAccount,
  UserRole,
  ZoneComputed,
  ZoneRecord,
  ZoneStatus,
} from '../types';
import {
  auditDistrictZones,
  buildWhatsAppPitchUrl,
  buildWhatsAppRenewalUrl,
  exportZonesToCSV,
  exportZonesToExcel,
  formatDay,
  formatIN,
  formatLakhs,
  districtPopLabel,
  getRecommendedZoneCount,
  STATUS_COLORS,
  activePacketsOf,
  validityLabel,
  makeIdStamp,
  todayISO,
} from '../utils/zoneLogic';
import { downloadFormattedExcel } from '../utils/excelExport';
import { ZoneCoverage } from './ZoneCoverage';
import { ZoneDivisionControls } from './ZoneDivisionControls';
import { OrdersReportsView } from './OrdersReportsView';
import {
  getSheetsApiUrl,
  getSuperAdminRecoveryKey,
  pushToGoogleSheets,
  setSheetsApiUrl,
  setSuperAdminRecoveryKey,
} from '../services/sheetsApi';

/** Long lists show this many rows at a time: thousands of cards at once freeze the page */
const LIST_STEP = 40;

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
  orders: OrderRecord[];
  onSaveOrder: (order: OrderRecord, alsoUpdateZoneActive?: boolean) => Promise<void> | void;
  onUpdateOrderStatus: (orderId: string, status: OrderDispatchStatus) => Promise<void> | void;
  onDeleteOrder: (orderId: string) => Promise<void> | void;
  onJumpToZoneOnMap: (zone: ZoneComputed) => void;
  onJumpToDistrictOnMap?: (district: DistrictRecord) => void;
  onOpenZoneTerritory?: (zone: ZoneComputed) => void;
  onOpenZoneStudio?: (district: DistrictRecord) => void;
  onOpenPoster?: (district: DistrictRecord) => void;
  onOpenQuickAdd: () => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'appoint' | 'reorder' | 'profile') => void;
  onRemoveDistributor: (zoneId: string) => void;
  onAutoSuggestZones: (district: DistrictRecord, targetPop: number, overrideCount?: number) => void;
  onRenameZone?: (zoneId: string, newName: string) => void;
  onUpdateZoneConfig?: (
    zoneId: string,
    patch: Partial<Pick<ZoneRecord, 'name' | 'targetPackets' | 'defaultValidityDays' | 'alertDaysThreshold' | 'managedBy'>>
  ) => void;
  onDeleteZoneById?: (zoneId: string, districtId: string) => void;
  onAssignDistricts: (telecallerId: string, telecallerName: string, districtIds: string[]) => void;
  onUnassignDistrict?: (districtId: string) => void;
  onApproveDevice: (deviceId: string, userId?: string) => Promise<void> | void;
  onRevokeDevice: (deviceId: string, userId?: string) => Promise<void> | void;
  onAddUser: (user: UserAccount) => void;
  onUpdateUser?: (user: UserAccount) => void;
  onSyncSheets: (url: string) => Promise<void>;
  onSeedStarterZones: () => Promise<void>;
  onResetAllTestData?: () => Promise<void>;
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
  orders,
  onSaveOrder,
  onUpdateOrderStatus,
  onDeleteOrder,
  onJumpToZoneOnMap,
  onJumpToDistrictOnMap,
  onOpenZoneTerritory,
  onOpenZoneStudio,
  onOpenPoster,
  onOpenQuickAdd,
  onOpenDistributorModal,
  onRemoveDistributor,
  onAutoSuggestZones,
  onRenameZone,
  onUpdateZoneConfig,
  onDeleteZoneById,
  onAssignDistricts,
  onUnassignDistrict,
  onApproveDevice,
  onRevokeDevice,
  onAddUser,
  onUpdateUser,
  onSyncSheets,
  onSeedStarterZones,
  onResetAllTestData,
}) => {
  const canEdit = role === 'super_admin' || role === 'admin';
  const isSuper = role === 'super_admin';

  // 7-Tab Enterprise & Reports Workspace
  const [subTab, setSubTab] = useState<
    'overview' | 'distributors' | 'orders' | 'performance' | 'expiry' | 'zones_team' | 'admin'
  >(role === 'telecaller' ? 'performance' : 'distributors');
  const [statusFilter, setStatusFilter] = useState<ZoneStatus | 'all'>('all');
  const tabRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = tabRow.current;
    const tab = row?.querySelector<HTMLElement>('.bg-brand');
    if (row && tab) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [subTab]);
  const [stateFilter, setStateFilter] = useState('');
  const [query, setQuery] = useState('');
  const [shownDistricts, setShownDistricts] = useState(LIST_STEP);
  const [shownZones, setShownZones] = useState(LIST_STEP);
  // A new search or filter starts again from the top of the list
  useEffect(() => setShownZones(LIST_STEP), [query, statusFilter, stateFilter]);

  // Multi-zone count per distributor (by phone or normalized firmName)
  const distZoneCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cz of computedZones) {
      if (!cz.zone.distributor) continue;
      const key =
        (cz.zone.distributor.phone || '').replace(/\D/g, '') ||
        cz.zone.distributor.firmName.trim().toLowerCase();
      if (key) map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [computedZones]);

  // Zone inline rename + rules editor
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [draftZoneName, setDraftZoneName] = useState('');
  const [rulesZoneId, setRulesZoneId] = useState<string | null>(null);
  const [draftRules, setDraftRules] = useState({
    targetPackets: 6000,
    defaultValidityDays: 90,
    alertDaysThreshold: 15,
    managedBy: 'Unassigned',
  });

  // Tab 3: Zone Builder + Telecaller Assignment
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
  const selectedBuilderDistZones = useMemo(
    () =>
      selectedBuilderDist
        ? computedZones.filter((c) => c.zone.districtId === selectedBuilderDist.id)
        : [],
    [computedZones, selectedBuilderDist]
  );
  const selectedBuilderAudit = useMemo(
    () =>
      selectedBuilderDist
        ? auditDistrictZones(selectedBuilderDist, selectedBuilderDistZones.map((c) => c.zone))
        : null,
    [selectedBuilderDist, selectedBuilderDistZones]
  );
  const [zoneCount, setZoneCount] = useState(4);

  const telecallers = useMemo(() => users.filter((u) => u.role === 'telecaller'), [users]);
  const [assignTcId, setAssignTcId] = useState(telecallers[0]?.id || '');
  const [assignStateId, setAssignStateId] = useState('MH');
  const [assignDistQuery, setAssignDistQuery] = useState('');
  const [checkedDists, setCheckedDists] = useState<string[]>([]);

  // Tab 4: Users + Devices + Google Sheets
  const [apiUrl, setApiUrl] = useState(getSheetsApiUrl());
  const [syncing, setSyncing] = useState(false);
  const [confirmResetData, setConfirmResetData] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', phone: '', role: 'telecaller' as UserRole });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [saCurrentPass, setSaCurrentPass] = useState('');
  const [saNewPass, setSaNewPass] = useState('');
  const [saConfirmPass, setSaConfirmPass] = useState('');
  const [showSaPasses, setShowSaPasses] = useState(false);
  const [saRecoveryKey, setSaRecoveryKey] = useState(getSuperAdminRecoveryKey());
  const [showSaRecoveryKey, setShowSaRecoveryKey] = useState(false);
  const [saSecurityMsg, setSaSecurityMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRevokeKey, setConfirmRevokeKey] = useState<string | null>(null);
  const [busyDeviceKey, setBusyDeviceKey] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [draftUser, setDraftUser] = useState<UserAccount | null>(null);

  const counts = useMemo(() => {
    const green = computedZones.filter((c) => c.status === 'green');
    const orange = computedZones.filter((c) => c.status === 'orange');
    const redList = computedZones.filter((c) => c.status === 'red');
    const expired = computedZones.filter((c) => c.status === 'expired');
    const available = computedZones.filter((c) => c.status === 'available');
    const urgent7 = redList.filter((c) => c.daysLeft <= 7);
    const totalActivePackets = computedZones.reduce((s, c) => s + activePacketsOf(c), 0);
    const atRiskPackets = redList.reduce((s, c) => s + (c.zone.activeOrder?.packets || c.zone.targetPackets), 0);
    const zonedDistrictCount = new Set(computedZones.map((c) => c.zone.districtId)).size;
    return {
      green: green.length,
      orange: orange.length,
      red: redList.length,
      urgent7: urgent7.length,
      expired: expired.length,
      available: available.length,
      activeCount: green.length + orange.length + redList.length,
      totalActivePackets,
      atRiskPackets,
      zonedDistrictCount,
    };
  }, [computedZones]);

  // District Summary Rows for Overview Table
  const districtOverviewRows = useMemo(() => {
    const districtById = new Map(districts.map((d) => [d.id, d]));
    const map = new Map<
      string,
      {
        district: DistrictRecord;
        zones: ZoneComputed[];
        green: number;
        orange: number;
        red: number;
        expired: number;
        available: number;
        packets: number;
        managedBy: string;
      }
    >();
    computedZones.forEach((cz) => {
      const dist = districtById.get(cz.zone.districtId);
      if (!dist) return;
      let row = map.get(dist.id);
      if (!row) {
        row = {
          district: dist,
          zones: [],
          green: 0,
          orange: 0,
          red: 0,
          expired: 0,
          available: 0,
          packets: 0,
          managedBy:
            assignments.find((a) => a.districtId === dist.id)?.telecallerName || cz.zone.managedBy || 'Unassigned',
        };
        map.set(dist.id, row);
      }
      row.zones.push(cz);
      if (cz.status === 'green') row.green++;
      else if (cz.status === 'orange') row.orange++;
      else if (cz.status === 'red') row.red++;
      else if (cz.status === 'expired') row.expired++;
      else if (cz.status === 'available') row.available++;
      row.packets += activePacketsOf(cz);
    });
    return Array.from(map.values()).sort((a, b) => b.expired - a.expired || b.red - a.red || b.zones.length - a.zones.length);
  }, [computedZones, districts, assignments]);

  const filteredZones = useMemo(() => {
    const q = query.trim().toLowerCase();
    return computedZones
      .filter((cz) => {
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
          (cz.zone.distributor?.panNumber || '').toLowerCase().includes(q) ||
          (cz.zone.distributor?.gstNumber || '').toLowerCase().includes(q) ||
          (cz.zone.distributor?.phone || '').includes(q)
        );
      })
      .sort((a, b) => {
        // Empty zones come last: there are thousands, and the list opens with its first rows only
        const rank: Record<ZoneStatus, number> = { expired: 0, red: 1, orange: 2, green: 3, available: 4, plain: 5 };
        return rank[a.status] - rank[b.status];
      });
  }, [computedZones, statusFilter, stateFilter, query]);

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

  const assignStateDists = useMemo(() => {
    const list = districts.filter((d) => d.stateId === assignStateId);
    const dq = assignDistQuery.trim().toLowerCase();
    return dq ? list.filter((d) => d.name.toLowerCase().includes(dq)) : list;
  }, [districts, assignStateId, assignDistQuery]);

  return (
    <div className="w-full h-full overflow-y-auto thin-scroll bg-ground pt-20 pb-16 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold text-ink">
              <span className="hidden sm:inline">GAZI WELLNESS PVT LTD — </span>Operations & Territory Management
            </h1>
            <p className="hidden sm:block mt-1 text-xs text-muted">
              Complete Create, Edit, Update & Delete controls across Distributors, Zones, Cities, Telecallers & Devices
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                onClick={onOpenQuickAdd}
                className="px-3 sm:px-4 py-2.5 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
                Add Distributor / Order
              </button>
            )}
            <button
              onClick={() => exportZonesToExcel(computedZones)}
              className="px-3 sm:px-3.5 py-2.5 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="hidden sm:block w-4 h-4 text-ink" />
              Excel<span className="hidden sm:inline">(.xlsx)</span>
            </button>
            <button
              onClick={() => exportZonesToCSV(computedZones)}
              className="px-3 py-2.5 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download className="hidden sm:block w-4 h-4 text-ink" />
              CSV
            </button>
          </div>
        </div>

        {/* 5 Clickable KPI Cards */}
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { key: 'expired' as const, label: 'Expired', count: counts.expired, bg: 'bg-expired-tint border-expired-line text-expired-dark' },
            { key: 'red' as const, label: 'Ending soon', count: counts.red, bg: 'bg-expired-tint border-expired-line text-expired' },
            { key: 'orange' as const, label: 'Midway', count: counts.orange, bg: 'bg-soon-tint border-soon-line text-soon' },
            { key: 'available' as const, label: 'Available', count: counts.available, bg: 'bg-white border-line text-ink' },
            { key: 'green' as const, label: 'Active', count: counts.green, bg: 'bg-tint border-tint-line text-brand' },
          ].map((c) => (
            <button
              key={c.key}
              onClick={() => {
                setSubTab('distributors');
                setStatusFilter((prev) => (prev === c.key ? 'all' : c.key));
              }}
              className={`text-left px-3 py-3 sm:p-4 rounded-md border ${c.bg} cursor-pointer transition ${
                statusFilter === c.key ? 'ring-2 ring-ink' : 'hover:opacity-90'
              }`}
            >
              <div className="text-xl sm:text-2xl font-semibold tabular-nums">{formatIN(c.count)}</div>
              <div className="text-xs text-ink mt-1">{c.label}</div>
            </button>
          ))}
          <div className="px-3 py-3 sm:p-4 rounded-md border border-line bg-white">
            <div className="text-xl sm:text-2xl font-semibold text-ink tabular-nums">{formatLakhs(counts.totalActivePackets)}</div>
            <div className="text-xs text-ink mt-1">Packets</div>
          </div>
        </div>

        {/* Tab Switcher (Overview, Distributors, Orders, Telecaller Performance, Expiry, Planner, Admin) */}
        <div ref={tabRow} className="relative -mx-4 px-4 sm:mx-0 sm:px-1.5 py-1.5 flex sm:flex-wrap gap-1 overflow-x-auto [scrollbar-width:none] bg-white border-y sm:border border-line sm:rounded-md text-xs">
          <button
            onClick={() => setSubTab('overview')}
            className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition ${
              subTab === 'overview' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Overview
          </button>
          <button
            onClick={() => setSubTab('distributors')}
            className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
              subTab === 'distributors' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
            }`}
          >
            Distributors & Zones ({computedZones.length})
          </button>
          <button
            onClick={() => setSubTab('orders')}
            className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
              subTab === 'orders' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
            }`}
          >
            Orders Ledger ({orders.length})
          </button>
          <button
            onClick={() => setSubTab('performance')}
            className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
              subTab === 'performance' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
            }`}
          >
            {role === 'telecaller' ? 'My Performance & Empty Zones' : 'Telecaller Performance (Salary)'}
          </button>
          <button
            onClick={() => setSubTab('expiry')}
            className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
              subTab === 'expiry' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
            }`}
          >
            Current vs Expired
          </button>
          <button
            onClick={() => setSubTab('zones_team')}
            className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
              subTab === 'zones_team' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
            }`}
          >
            Planner & Team
          </button>
          {isSuper && (
            <button
              onClick={() => setSubTab('admin')}
              className={`px-3.5 py-2.5 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                subTab === 'admin' ? 'bg-brand text-white' : 'bg-white text-muted hover:bg-ground'
              }`}
            >
              Team, Devices & Sheet
            </button>
          )}
        </div>

        {(subTab === 'orders' || subTab === 'performance' || subTab === 'expiry') && (
          <OrdersReportsView
            mode={subTab}
            role={role}
            currentUserName={currentUserName}
            states={states}
            users={users}
            assignments={assignments}
            computedZones={computedZones}
            orders={orders}
            onSaveOrder={onSaveOrder}
            onUpdateOrderStatus={onUpdateOrderStatus}
            onDeleteOrder={onDeleteOrder}
            onJumpToZoneOnMap={onJumpToZoneOnMap}
            onOpenDistributorModal={onOpenDistributorModal}
          />
        )}

        {/* ================= TAB 1: EXECUTIVE DASHBOARD OVERVIEW ================= */}
        {subTab === 'overview' && (
          <div className="space-y-5 text-xs">
            {/* District-Wise Operations Table */}
            <div className="rounded-md bg-white border border-line overflow-hidden">
              <div className="px-4 sm:px-5 py-5">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-ink">
                    Active Zoned Districts ({districtOverviewRows.length} Districts · {computedZones.length} Zones)
                  </h2>
                  <p className="mt-1 text-muted">
                    Click any District to inspect on the map, open Zone Studio, or generate a poster.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-line bg-ground text-muted">
                      <th className="py-3 pl-4 sm:pl-5 pr-3 font-semibold">District</th>
                      <th className="py-3 px-3 font-semibold text-right">Zones</th>
                      {(['green', 'orange', 'red', 'expired', 'available'] as const).map((k) => (
                        <th key={k} className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                          {{ green: 'Active', orange: 'Midway', red: 'Ending', expired: 'Expired', available: 'Open' }[k]}
                        </th>
                      ))}
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">Active Packets</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">Telecaller</th>
                      <th className="py-3 pl-3 pr-4 sm:pr-5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {districtOverviewRows.slice(0, shownDistricts).map((row) => (
                      <tr key={row.district.id} className="hover:bg-ground">
                        <td className="py-4 pl-4 sm:pl-5 pr-3 min-w-56">
                          <div className="font-semibold text-ink">{row.district.name}</div>
                          <div className="mt-0.5 text-muted">
                            {row.district.stateName} · {districtPopLabel(row.district)} · {formatIN(row.district.areaKm2)} km²
                          </div>
                        </td>
                        <td className="py-4 px-3 text-right tabular-nums font-semibold text-ink">{row.zones.length}</td>
                        {(['green', 'orange', 'red', 'expired', 'available'] as const).map((k) => (
                          <td
                            key={k}
                            className={`py-4 px-3 text-right tabular-nums font-semibold ${row[k] > 0 ? STATUS_COLORS[k].textClass : 'text-muted font-normal'}`}
                          >
                            {row[k]}
                          </td>
                        ))}
                        <td className="py-4 px-3 font-semibold text-ink tabular-nums whitespace-nowrap">
                          {formatIN(row.packets)} pkts
                        </td>
                        <td className="py-4 px-3 text-ink whitespace-nowrap">{row.managedBy}</td>
                        <td className="py-4 pl-3 pr-4 sm:pr-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {onJumpToDistrictOnMap && (
                              <button
                                type="button"
                                onClick={() => onJumpToDistrictOnMap(row.district)}
                                className="px-3 py-2 rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                              >
                                Map
                              </button>
                            )}
                            {canEdit && onOpenZoneStudio && (
                              <button
                                type="button"
                                onClick={() => onOpenZoneStudio(row.district)}
                                className="px-3 py-2 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold cursor-pointer"
                              >
                                Studio
                              </button>
                            )}
                            {onOpenPoster && (
                              <button
                                type="button"
                                onClick={() => onOpenPoster(row.district)}
                                className="px-3 py-2 rounded-md bg-white text-ink font-semibold cursor-pointer border border-control hover:bg-ground"
                              >
                                Poster
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {districtOverviewRows.length > shownDistricts && (
                <button
                  type="button"
                  onClick={() => setShownDistricts((n) => n + LIST_STEP)}
                  className="w-full py-4 bg-white hover:bg-ground border-t border-line text-brand font-semibold cursor-pointer"
                >
                  Show more districts ({formatIN(shownDistricts)} of {formatIN(districtOverviewRows.length)} shown)
                </button>
              )}
            </div>

            {/* Telecaller Workload & Urgent Red Renewals side-by-side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-md bg-white border border-line space-y-5">
                <h3 className="text-sm font-semibold text-ink">Telecaller Territory Performance</h3>
                <div className="space-y-3">
                  {telecallers.map((t) => {
                    const tcDists = assignments.filter((a) => a.telecallerId === t.id);
                    const tcZones = computedZones.filter(
                      (c) => c.zone.managedBy.toLowerCase() === t.name.toLowerCase()
                    );
                    const tcRed = tcZones.filter((c) => c.status === 'red').length;
                    const tcActivePkts = tcZones.reduce((s, c) => s + activePacketsOf(c), 0);
                    return (
                      <div key={t.id} className="p-3 rounded-md bg-white border border-line space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-ink text-sm">{t.name}</span>
                          <span className="font-semibold text-brand">{formatIN(tcActivePkts)} pkts</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                          <span>
                            {tcDists.length} Districts · {tcZones.length} Zones ·{' '}
                            <b className="text-expired">{tcRed} Red Alert</b>
                          </span>
                          <span className="text-muted truncate max-w-[240px]">
                            {tcDists.map((d) => d.districtName).join(', ') || 'No district assigned'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-md bg-white border border-expired-line space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-expired flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> Urgent Renewal Follow-Ups ({counts.expired + counts.red + counts.orange})
                  </h3>
                  <span className="text-xs text-muted">{counts.urgent7} expiring in ≤7d</span>
                </div>
                <div className="space-y-3 max-h-72 overflow-y-auto thin-scroll">
                  {computedZones
                    .filter((c) => c.status === 'expired' || c.status === 'red' || c.status === 'orange')
                    .sort((a, b) => a.daysLeft - b.daysLeft)
                    .map((cz) => (
                      <div key={cz.zone.id} className="p-4 rounded-md bg-white border border-line flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${STATUS_COLORS[cz.status].badgeClass}`}>
                              {validityLabel(cz)}
                            </span>
                            <span className="font-semibold text-ink truncate">{cz.zone.distributor?.firmName}</span>
                          </div>
                          <div className="text-xs text-muted truncate">
                            {cz.zone.name} ({cz.zone.districtName}) · By {cz.zone.managedBy}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={buildWhatsAppRenewalUrl(cz.zone, cz.daysLeft)}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-2 rounded-md bg-tint text-brand font-semibold"
                          >
                            WhatsApp
                          </a>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onOpenDistributorModal(cz, 'reorder')}
                              className="px-3 py-2 rounded-md bg-brand text-white font-semibold cursor-pointer"
                            >
                              Renew
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: DISTRIBUTORS & ZONES FULL CRUD ================= */}
        {subTab === 'distributors' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-muted absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Pincode (423203), City (Malegaon), Zone ID, Distributor, Owner, Phone..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-md bg-white border border-control text-ink"
                />
              </div>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="rounded-md bg-white border border-control px-3 py-2.5 text-ink"
              >
                <option value="">All States</option>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            {query.trim().length > 0 && filteredZones.length > 0 && (
              <div className="p-3.5 rounded-md bg-tint border border-tint-line space-y-1.5 text-xs">
                <div className="text-xs font-semibold text-brand">
                  Call-Desk Answer for &ldquo;{query.trim()}&rdquo;
                </div>
                {filteredZones.slice(0, 2).map((match) => (
                  <div key={match.zone.id} className="text-ink leading-relaxed">
                    • Customer falls in <b className="text-ink">{match.zone.name}</b> ({match.zone.id}) →{' '}
                    <span className="text-ink font-semibold">
                      Handles ALL {match.zone.cities.length} Cities: {match.zone.cities.map((c) => c.name).join(', ')}
                    </span>{' '}
                    ({formatLakhs(match.zone.population)} · {formatIN(match.zone.areaKm2)} km²) —{' '}
                    <b className={STATUS_COLORS[match.status].textClass}>
                      {match.zone.distributor
                        ? `${match.zone.distributor.firmName} (${validityLabel(match)})`
                        : 'AVAILABLE (Open)'}
                    </b>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredZones.slice(0, shownZones).map((cz) => {
                const m = STATUS_COLORS[cz.status];
                const isEditingRules = rulesZoneId === cz.zone.id;
                const distKey = cz.zone.distributor
                  ? (cz.zone.distributor.phone || '').replace(/\D/g, '') ||
                    cz.zone.distributor.firmName.trim().toLowerCase()
                  : '';
                const multiZoneCount = distKey ? distZoneCountMap.get(distKey) || 1 : 0;
                return (
                  <article key={cz.zone.id} className="flex flex-col rounded-md border border-line bg-white text-xs overflow-hidden">
                    {/* 1. Which zone, and how it stands */}
                    <header className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-5 pb-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${m.badgeClass}`}>
                            {validityLabel(cz)}
                          </span>
                          <span className="tabular-nums text-muted">{cz.zone.id}</span>
                          {multiZoneCount > 1 && <span className="text-ink">Handles {multiZoneCount} zones</span>}
                        </div>
                        {editingZoneId === cz.zone.id && onRenameZone ? (
                          <div className="flex flex-wrap items-center gap-2 mt-3">
                            <input
                              value={draftZoneName}
                              onChange={(e) => setDraftZoneName(e.target.value)}
                              className="flex-1 min-w-40 rounded-md bg-white border border-control px-3 py-2 text-ink font-semibold"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onRenameZone(cz.zone.id, draftZoneName);
                                setEditingZoneId(null);
                              }}
                              className="px-4 py-2.5 rounded-md bg-brand text-white font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingZoneId(null)}
                              className="px-3 py-2.5 rounded-md bg-white border border-control text-ink cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <h3 className="mt-2.5 text-base leading-snug font-semibold text-ink">
                              {cz.zone.distributor?.firmName || cz.zone.name}
                            </h3>
                            {cz.zone.distributor && <p className="mt-0.5 text-sm text-muted">{cz.zone.name}</p>}
                          </>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 shrink-0 -mt-1 -mr-1.5">
                          {onRenameZone && (
                            <button
                              type="button"
                              title="Rename Zone"
                              onClick={() => {
                                setEditingZoneId(cz.zone.id);
                                setDraftZoneName(cz.zone.name);
                              }}
                              className="p-2.5 rounded-md hover:bg-ground text-muted hover:text-ink cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {onUpdateZoneConfig && (
                            <button
                              type="button"
                              title="Edit Zone Rules (MOQ, Days, Alert, Telecaller)"
                              onClick={() => {
                                if (isEditingRules) {
                                  setRulesZoneId(null);
                                } else {
                                  setRulesZoneId(cz.zone.id);
                                  setDraftRules({
                                    targetPackets: cz.zone.targetPackets,
                                    defaultValidityDays: cz.zone.defaultValidityDays,
                                    alertDaysThreshold: cz.zone.alertDaysThreshold,
                                    managedBy: cz.zone.managedBy,
                                  });
                                }
                              }}
                              className={`p-2.5 rounded-md cursor-pointer ${isEditingRules ? 'bg-brand text-white' : 'hover:bg-ground text-muted hover:text-ink'}`}
                            >
                              <Sliders className="w-4 h-4" />
                            </button>
                          )}
                          {cz.zone.distributor ? (
                            <button
                              type="button"
                              title="Remove Distributor"
                              onClick={() => onRemoveDistributor(cz.zone.id)}
                              className="p-2.5 rounded-md hover:bg-expired-tint text-expired cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            onDeleteZoneById && (
                              <button
                                type="button"
                                title="Delete Vacant Zone"
                                onClick={() => onDeleteZoneById(cz.zone.id, cz.zone.districtId)}
                                className="p-2.5 rounded-md hover:bg-expired-tint text-expired cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </header>

                    {/* 2. The facts, one per column */}
                    <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 px-4 sm:px-5 py-4 bg-ground border-y border-line">
                      {[
                        ['District', cz.zone.districtName, cz.zone.stateName],
                        ['People', formatLakhs(cz.zone.population), ''],
                        ['Area', `${formatIN(cz.zone.areaKm2)} km²`, ''],
                        ['Telecaller', cz.zone.managedBy, ''],
                      ].map(([label, value, note]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-muted">{label}</dt>
                          <dd className="mt-0.5 text-sm font-semibold text-ink break-words">{value}</dd>
                          {note && <dd className="text-muted">{note}</dd>}
                        </div>
                      ))}
                    </dl>

                    {/* 3. What the zone covers */}
                    <ZoneCoverage cities={cz.zone.cities} />

                    {/* Inline Zone Rules Editor */}
                    {isEditingRules && onUpdateZoneConfig && (
                      <div className="px-4 sm:px-5 py-4 bg-ground border-t border-line space-y-3">
                        <div className="text-xs font-semibold text-ink">Zone rules and telecaller</div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block mb-1.5 text-muted">Target packets</label>
                            <input
                              type="number"
                              value={draftRules.targetPackets}
                              onChange={(e) => setDraftRules((r) => ({ ...r, targetPackets: Number(e.target.value) }))}
                              className="w-full rounded-md bg-white border border-control px-3 py-2 text-ink font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block mb-1.5 text-muted">Days per order</label>
                            <input
                              type="number"
                              value={draftRules.defaultValidityDays}
                              onChange={(e) => setDraftRules((r) => ({ ...r, defaultValidityDays: Number(e.target.value) }))}
                              className="w-full rounded-md bg-white border border-control px-3 py-2 text-ink font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block mb-1.5 text-muted">Alert before (days)</label>
                            <input
                              type="number"
                              value={draftRules.alertDaysThreshold}
                              onChange={(e) => setDraftRules((r) => ({ ...r, alertDaysThreshold: Number(e.target.value) }))}
                              className="w-full rounded-md bg-white border border-control px-3 py-2 text-ink font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block mb-1.5 text-muted">Telecaller</label>
                            <select
                              value={draftRules.managedBy}
                              disabled={assignments.some((a) => a.districtId === cz.zone.districtId)}
                              title={
                                assignments.some((a) => a.districtId === cz.zone.districtId)
                                  ? 'This district is assigned to a telecaller. Change the district assignment instead.'
                                  : undefined
                              }
                              onChange={(e) => setDraftRules((r) => ({ ...r, managedBy: e.target.value }))}
                              className="w-full rounded-md bg-white border border-control px-3 py-2 text-ink"
                            >
                              {telecallers.map((t) => (
                                <option key={t.id} value={t.name}>{t.name}</option>
                              ))}
                              <option value="Unassigned">Unassigned</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2.5">
                          <button type="button" onClick={() => setRulesZoneId(null)} className="px-4 py-2.5 rounded-md bg-white border border-control text-ink cursor-pointer">Cancel</button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateZoneConfig(cz.zone.id, draftRules);
                              setRulesZoneId(null);
                            }}
                            className="px-4 py-2.5 rounded-md bg-white text-ink font-semibold cursor-pointer border border-control hover:bg-ground"
                          >
                            Update Zone
                          </button>
                        </div>
                      </div>
                    )}
                    {/* 4. The order, or the target when there is none */}
                    <div className="mt-auto px-4 sm:px-5 py-4 border-t border-line">
                      {cz.zone.activeOrder ? (
                        <>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <span className="text-sm font-semibold text-ink">{formatIN(cz.zone.activeOrder.packets)} packets</span>
                            <span className="text-muted">
                              Ends <b className="text-ink font-semibold">{formatDay(cz.zone.activeOrder.endDate)}</b>
                            </span>
                          </div>
                          <div className="mt-2.5 w-full h-1.5 rounded-full bg-line overflow-hidden">
                            <div className="h-full" style={{ width: `${cz.remainingPct}%`, background: m.hex }} />
                          </div>
                          {(cz.zone.distributor?.phone || cz.zone.distributor?.panNumber) && (
                            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-muted tabular-nums">
                              {cz.zone.distributor.phone && <span>Phone {cz.zone.distributor.phone}</span>}
                              {cz.zone.distributor.panNumber && <span>PAN {cz.zone.distributor.panNumber}</span>}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <span className="text-muted">{cz.zone.distributor ? 'No active order. Target' : 'Target order'}</span>
                          <span className="text-sm font-semibold text-ink">
                            {formatIN(cz.zone.targetPackets)} packets in {cz.zone.defaultValidityDays} days
                          </span>
                        </div>
                      )}
                    </div>

                    {/* 5. What can be done */}
                    <footer className="flex flex-wrap items-center gap-2.5 px-4 sm:px-5 py-4 border-t border-line">
                      <button
                        onClick={() => onJumpToZoneOnMap(cz)}
                        className="flex-1 sm:flex-none justify-center px-3 py-2.5 rounded-md bg-white hover:bg-ground text-ink font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer border border-control"
                      >
                        <MapPin className="w-4 h-4 text-brand" /> Map
                      </button>
                      {onOpenZoneTerritory && (
                        <button
                          onClick={() => onOpenZoneTerritory(cz)}
                          className="flex-1 sm:flex-none justify-center px-3 py-2.5 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-4 h-4" /> Area Sheet
                        </button>
                      )}
                      <a
                        href={cz.zone.distributor ? buildWhatsAppRenewalUrl(cz.zone, cz.daysLeft) : buildWhatsAppPitchUrl(cz.zone)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 sm:flex-none justify-center px-3 py-2.5 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 text-brand" /> WhatsApp
                      </a>
                      {canEdit && cz.zone.distributor && (
                        <button
                          onClick={() => onOpenDistributorModal(cz, 'profile')}
                          title="Edit Distributor Firm, Owner, Phone, GST without logging new order"
                          className="flex-1 sm:flex-none justify-center px-3 py-2.5 rounded-md bg-white hover:bg-ground text-ink font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer border border-control"
                        >
                          <Edit3 className="w-4 h-4" /> Edit
                        </button>
                      )}
                      {canEdit && (
                        <button
                          onClick={() => onOpenDistributorModal(cz, cz.zone.distributor ? 'reorder' : 'appoint')}
                          className="basis-full sm:basis-auto sm:grow py-2.5 px-4 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {cz.zone.distributor ? 'Renew / Reorder' : 'Appoint'}
                        </button>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>

            {filteredZones.length > shownZones && (
              <button
                type="button"
                onClick={() => setShownZones((n) => n + LIST_STEP)}
                className="w-full py-2.5 rounded-md bg-white hover:bg-ground border border-control text-ink text-xs font-semibold cursor-pointer"
              >
                Show more zones ({formatIN(shownZones)} of {formatIN(filteredZones.length)} shown)
              </button>
            )}

            {filteredZones.length === 0 && (
              <div className="p-5 rounded-md border border-line bg-white space-y-5 text-xs">
                <div className="text-muted font-semibold">
                  No existing zone matched <span className="text-ink tabular-nums">"{query}"</span>
                  {statusFilter !== 'all' ? ` under filter "${STATUS_COLORS[statusFilter].short}"` : ''}.
                </div>
                {catalogFallbackHits.length > 0 && (
                  <div className="space-y-3">
                    <div className="text-xs text-brand font-semibold">
                      Found in All-India Directory (Zones not created yet — tap to open Map or Zone Studio):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {catalogFallbackHits.map((hit, idx) => (
                        <div key={`${hit.district.id}-${idx}`} className="p-3 rounded-md bg-white border border-line flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-ink truncate">
                              {hit.pincode ? `PIN ${hit.pincode} · ` : ''}
                              {hit.cityName || hit.district.name}
                            </div>
                            <div className="text-xs text-muted">
                              {hit.district.name}, {hit.district.stateName} · {districtPopLabel(hit.district)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {onJumpToDistrictOnMap && (
                              <button
                                type="button"
                                onClick={() => onJumpToDistrictOnMap(hit.district)}
                                className="px-3 py-2 rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                              >
                                Map
                              </button>
                            )}
                            {canEdit && onOpenZoneStudio && (
                              <button
                                type="button"
                                onClick={() => onOpenZoneStudio(hit.district)}
                                className="px-3 py-2 rounded-md bg-white text-ink font-semibold cursor-pointer border border-control hover:bg-ground"
                              >
                                Zone Studio
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: TERRITORY PLANNER & TELECALLERS FULL CRUD ================= */}
        {subTab === 'zones_team' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            {/* Step A: Hub-Around-City Zone Engineering + Inline Existing Zones List */}
            {canEdit && (
              <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-ink">A. District Zone Planner</h2>
                  <p className="text-muted">
                    Makes zones of 4–7 lakh people. Talukas stay whole unless one is too big for a zone.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-muted font-semibold mb-1.5">State</label>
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
                      className="w-full rounded-md bg-white border border-control px-3 py-2.5 text-ink"
                    >
                      {states.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-muted font-semibold mb-1.5">District</label>
                    <select
                      value={selectedBuilderDist?.id || ''}
                      onChange={(e) => {
                        const d = districts.find((x) => x.id === e.target.value);
                        setBuilderDistId(e.target.value);
                        if (d) setZoneCount(getRecommendedZoneCount(d));
                      }}
                      className="w-full rounded-md bg-white border border-control px-3 py-2.5 text-ink"
                    >
                      {builderStateDists.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({districtPopLabel(d)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedBuilderDist && (
                  <div className="p-4 rounded-md bg-white border border-line space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted">
                        Pop: <b className="text-ink">{formatIN(selectedBuilderDist.population)}</b> ·{' '}
                        <b className="text-ink">{formatIN(selectedBuilderDist.areaKm2)} km²</b>
                      </span>
                      {selectedBuilderAudit && (
                        <span className="text-brand font-semibold">
                          Coverage: {selectedBuilderAudit.coveredCitiesCount}/{selectedBuilderAudit.totalCatalogCities} Cities ({selectedBuilderAudit.coveragePct}%)
                        </span>
                      )}
                    </div>

                    <ZoneDivisionControls
                      district={selectedBuilderDist}
                      zoneCount={zoneCount}
                      onChangeZoneCount={setZoneCount}
                      onGenerate={(targetPop, count) => onAutoSuggestZones(selectedBuilderDist, targetPop, count)}
                      hasExistingZones={selectedBuilderDistZones.length > 0}
                      primaryClassName="flex-1 py-3 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold text-sm cursor-pointer"
                    />

                    <div className="flex flex-wrap gap-2">
                      {onOpenZoneStudio && (
                        <button
                          type="button"
                          onClick={() => onOpenZoneStudio(selectedBuilderDist)}
                          className="flex-1 py-2.5 px-3 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        > Open Production Zone Studio
                        </button>
                      )}
                      {onOpenPoster && selectedBuilderDistZones.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenPoster(selectedBuilderDist)}
                          className="px-3 py-2.5 rounded-md bg-white text-ink font-semibold cursor-pointer border border-control hover:bg-ground"
                        >
                          Poster PNG
                        </button>
                      )}
                    </div>

                    {/* Current Zones of Selected District with Direct Delete / Area Sheet */}
                    {selectedBuilderDistZones.length > 0 && (
                      <div className="divide-y divide-line border-t border-line max-h-96 overflow-y-auto thin-scroll">
                        {selectedBuilderDistZones.map((cz) => (
                          <div key={cz.zone.id} className="py-3 pr-2 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="font-semibold text-ink truncate">
                                <span className="tabular-nums text-brand mr-1.5">{cz.zone.id}</span>
                                {cz.zone.name}
                              </div>
                              <div className="text-xs text-muted truncate">
                                {formatLakhs(cz.zone.population)} · {cz.zone.areaKm2} km² · {cz.zone.cities.map((c) => c.name).join(', ')}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {onOpenZoneTerritory && (
                                <button
                                  type="button"
                                  onClick={() => onOpenZoneTerritory(cz)}
                                  className="px-3 py-2 rounded bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                                >
                                  Area
                                </button>
                              )}
                              {!cz.zone.distributor && onDeleteZoneById && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteZoneById(cz.zone.id, cz.zone.districtId)}
                                  className="p-1 rounded bg-expired-tint text-expired cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step B: Assign & Unassign Districts to Telecaller */}
            <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
              <div>
                <h2 className="text-base font-semibold text-ink">B. Telecaller Territory Assignments</h2>
                <p className="text-muted">Assign 10–20+ Districts per Telecaller or remove assignments anytime.</p>
              </div>

              {canEdit && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <select
                      value={assignTcId}
                      onChange={(e) => setAssignTcId(e.target.value)}
                      className="rounded-md bg-white border border-control px-3 py-2.5 text-ink"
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
                        setAssignDistQuery('');
                      }}
                      className="rounded-md bg-white border border-control px-3 py-2.5 text-ink"
                    >
                      {states.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.districtsCount})</option>
                      ))}
                    </select>
                  </div>

                  <input
                    value={assignDistQuery}
                    onChange={(e) => setAssignDistQuery(e.target.value)}
                    placeholder="Filter districts in selected state..."
                    className="w-full rounded-md bg-white border border-control px-3 py-2 text-ink"
                  />

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">{checkedDists.length} selected</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCheckedDists(assignStateDists.map((d) => d.id))}
                        className="text-brand font-semibold hover:underline cursor-pointer"
                      >
                        Select All ({assignStateDists.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCheckedDists([])}
                        className="text-muted font-semibold hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto thin-scroll p-2 rounded-md bg-white border border-line">
                    {assignStateDists.map((d) => {
                      const checked = checkedDists.includes(d.id);
                      const owner = assignments.find((a) => a.districtId === d.id)?.telecallerName || 'Open';
                      return (
                        <label key={d.id} className="flex items-center justify-between gap-2 p-2 rounded-md hover:bg-ground cursor-pointer">
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCheckedDists((prev) =>
                                  e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)
                                )
                              }
                              className="accent-brand"
                            />
                            <span className="text-ink truncate">{d.name}</span>
                          </div>
                          <span className="text-xs text-muted shrink-0">{owner}</span>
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
                    className="w-full py-2.5 rounded-md bg-brand disabled:opacity-40 text-white font-semibold cursor-pointer"
                  >
                    Assign {checkedDists.length} Districts to {telecallers.find((t) => t.id === assignTcId)?.name}
                  </button>
                </>
              )}

              {/* Telecaller Assigned District Chips with Unassign (×) */}
              <div className="divide-y divide-line border-y border-line">
                {telecallers.map((t) => {
                  const myAssigns = assignments.filter((a) => a.telecallerId === t.id);
                  const myZones = computedZones.filter((c) => c.zone.managedBy.toLowerCase() === t.name.toLowerCase());
                  return (
                    <details key={t.id} className="group py-3">
                      <summary className="flex items-center justify-between gap-4 py-1 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                        <span className="text-sm font-semibold text-ink">{t.name}</span>
                        <span className="flex items-center gap-3 text-muted">
                          {myAssigns.length} districts · {myZones.length} zones
                          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                        </span>
                      </summary>
                      {myAssigns.length > 0 ? (
                        <div className="flex flex-wrap gap-2 pt-3 pb-1">
                          {myAssigns.map((a) => (
                            <span key={a.districtId} className="inline-flex items-center gap-1 pl-3 pr-1 rounded-md bg-white border border-line text-ink">
                              <span className="py-1.5 pr-1">{a.districtName}</span>
                              {canEdit && onUnassignDistrict && (
                                <button
                                  type="button"
                                  title={`Unassign ${a.districtName}`}
                                  onClick={() => onUnassignDistrict(a.districtId)}
                                  className="p-1.5 text-muted hover:text-expired cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="pt-2 pb-1 text-muted">No district assigned yet.</p>
                      )}
                    </details>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 4: SUPER ADMIN (TEAM CRUD, DEVICES & GOOGLE SHEET) ================= */}
        {subTab === 'admin' && isSuper && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            {/* Left: Team Accounts Full CRUD */}
            <div className="space-y-5">
              <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                    <Users className="w-4 h-4 text-brand" /> Team Accounts ({users.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      const today = todayISO();
                      const rows: Array<Array<string | number>> = users.map((u) => {
                        const uLower = u.name.toLowerCase();
                        const uAssign = assignments.filter(
                          (a) => a.telecallerId === u.id || a.telecallerName.toLowerCase() === uLower
                        );
                        const uZones = computedZones.filter(
                          (cz) => cz.zone.managedBy.toLowerCase() === uLower
                        );
                        const uActive = uZones.filter((cz) => cz.zone.distributor && cz.daysLeft > 0).length;
                        const uRed = uZones.filter((cz) => cz.status === 'red').length;
                        const uDevices = devices.filter(
                          (d) => d.userId === u.id && d.status === 'approved'
                        ).length;
                        return [
                          u.id,
                          u.name,
                          u.username,
                          u.phone || '-',
                          u.role.replace('_', ' ').toUpperCase(),
                          u.active ? 'ACTIVE' : 'DISABLED',
                          uAssign.length,
                          uAssign.map((a) => `${a.districtName} (${a.stateId})`).join(' | ') || '-',
                          uZones.length,
                          uActive,
                          uRed,
                          uDevices,
                        ];
                      });
                      downloadFormattedExcel({
                        title: 'GAZI WELLNESS PVT LTD — EMPLOYEE & TEAM DIRECTORY',
                        subtitle: `Generated on ${today} · Total Staff Accounts: ${users.length}`,
                        sheetName: 'Employees Directory',
                        headers: [
                          'Emp ID',
                          'Employee Name',
                          'Username',
                          'Mobile / Phone',
                          'Role',
                          'Account Status',
                          'Assigned Districts Count',
                          'Assigned Districts',
                          'Total Zones Managed',
                          'Active Distributor Zones',
                          'Red Alert Zones',
                          'Approved Devices',
                        ],
                        rows,
                        filename: `gazi-wellness-employees-${today}.xlsx`,
                        sumColumnIndices: [6, 8, 9, 10, 11],
                      });
                    }}
                    className="px-3 py-2 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold text-xs flex items-center gap-2 cursor-pointer transition"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Staff Excel (.xlsx)
                  </button>
                </div>
                <div className="divide-y divide-line border-y border-line max-h-[28rem] overflow-y-auto thin-scroll">
                  {users.map((u) => {
                    const isEditing = editingUserId === u.id && draftUser;
                    return (
                      <div key={u.id} className="p-3 sm:py-4 space-y-4">
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                              <input
                                value={draftUser.name}
                                onChange={(e) => setDraftUser({ ...draftUser, name: e.target.value })}
                                placeholder="Full Name"
                                className="rounded-md bg-white border border-control px-3 py-2 text-ink"
                              />
                              <input
                                value={draftUser.phone || ''}
                                onChange={(e) => setDraftUser({ ...draftUser, phone: e.target.value })}
                                placeholder="Phone"
                                className="rounded-md bg-white border border-control px-3 py-2 text-ink"
                              />
                              <div className="relative">
                                <input
                                  type={showEditPassword ? 'text' : 'password'}
                                  value={draftUser.password || ''}
                                  onChange={(e) => setDraftUser({ ...draftUser, password: e.target.value })}
                                  placeholder="New Password (optional)"
                                  className="w-full rounded-md bg-white border border-control pl-2.5 pr-8 py-2 text-ink"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowEditPassword((v) => !v)}
                                  aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                                >
                                  {showEditPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                              </div>
                              <select
                                value={draftUser.role}
                                onChange={(e) => setDraftUser({ ...draftUser, role: e.target.value as UserRole })}
                                disabled={u.role === 'super_admin'}
                                className="rounded-md bg-white border border-control px-3 py-2 text-ink"
                              >
                                <option value="telecaller">Telecaller</option>
                                <option value="admin">Admin</option>
                                {u.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                              </select>
                            </div>
                            <div className="flex items-center justify-between">
                              <label className="flex items-center gap-2 text-muted cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draftUser.active}
                                  onChange={(e) => setDraftUser({ ...draftUser, active: e.target.checked })}
                                  className="accent-brand"
                                />
                                Active Account
                              </label>
                              <div className="flex gap-2">
                                <button type="button" onClick={() => setEditingUserId(null)} className="px-3 py-2 rounded-md bg-ground text-muted cursor-pointer">Cancel</button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onUpdateUser) onUpdateUser(draftUser);
                                    setEditingUserId(null);
                                  }}
                                  className="px-3 py-2 rounded-md bg-brand text-white font-semibold cursor-pointer"
                                >
                                  Save User
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-ink flex items-center gap-2">
                                <span>{u.name}</span>
                                <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${u.active ? 'bg-tint text-brand' : 'bg-expired-tint text-expired'}`}>
                                  {u.active ? u.role.replace('_', ' ') : 'DISABLED'}
                                </span>
                              </div>
                              <div className="text-xs text-muted">
                                @{u.username}{u.phone ? ` · ${u.phone}` : ''}
                              </div>
                            </div>
                            {onUpdateUser && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUserId(u.id);
                                  setDraftUser({ ...u, password: '' });
                                }}
                                className="p-1.5 rounded-md bg-white hover:bg-ground text-ink cursor-pointer border border-control"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
                <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-brand" /> Add Admin or Telecaller
                </h2>
                <div className="grid grid-cols-2 gap-4">
                  <input placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="rounded-md bg-white border border-control px-3 py-2 text-ink" />
                  <input placeholder="Username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className="rounded-md bg-white border border-control px-3 py-2 text-ink" />
                  <div className="relative">
                    <input
                      placeholder="Password"
                      type={showNewPassword ? 'text' : 'password'}
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      className="w-full rounded-md bg-white border border-control pl-3 pr-9 py-2 text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })} className="rounded-md bg-white border border-control px-3 py-2 text-ink">
                    <option value="telecaller">Telecaller (View-Only)</option>
                    <option value="admin">Admin (Manager)</option>
                  </select>
                </div>
                <button
                  onClick={() => {
                    if (!newUser.name || !newUser.username) return;
                    onAddUser({
                      id: `USR-${makeIdStamp()}`,
                      name: newUser.name,
                      username: newUser.username,
                      password: newUser.password || 'gazi@2026',
                      role: newUser.role,
                      phone: newUser.phone || '9800000000',
                      active: true,
                    });
                    setNewUser({ name: '', username: '', password: '', phone: '', role: 'telecaller' });
                  }}
                  className="w-full py-2.5 rounded-md bg-brand text-white font-semibold cursor-pointer flex items-center justify-center gap-2"
                >
                  <Users className="w-4 h-4" /> Create Team Account
                </button>
              </div>
            </div>

            {/* Right: Devices & Google Sheets Sync */}
            <div className="space-y-5">
              <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-brand" /> Approved & Pending Devices
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-xs text-brand">Yours: {currentDeviceId}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        setSyncing(true);
                        await onSyncSheets(apiUrl);
                        setSyncing(false);
                      }}
                      className="px-3 py-2 rounded-md bg-white hover:bg-ground text-ink text-xs font-semibold flex items-center gap-2 cursor-pointer border border-control"
                    >
                      <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-line border-y border-line max-h-[28rem] overflow-y-auto thin-scroll">
                  {devices.map((dev) => {
                    const rowKey = `${dev.deviceId}_${dev.userId}`;
                    const isBusy = busyDeviceKey === rowKey;
                    const isConfirmingRevoke = confirmRevokeKey === rowKey;
                    const statusBadge =
                      dev.status === 'approved'
                        ? 'bg-tint text-brand border-tint-line'
                        : dev.status === 'revoked'
                          ? 'bg-expired-tint text-expired border-expired-line'
                          : 'bg-soon-tint text-soon border-soon-line';
                    return (
                      <div key={rowKey} className="p-3 sm:py-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink flex items-center gap-2 flex-wrap">
                            <span className="truncate">{dev.userName}</span>
                            <span className="font-normal text-muted text-xs">{dev.role.replace('_', ' ')}</span>
                            <span className={`px-1.5 py-0.5 rounded border text-xs font-semibold ${statusBadge}`}>
                              {dev.status}
                            </span>
                          </div>
                          <div className="tabular-nums text-muted">{dev.deviceId}</div>
                          <div className="text-xs text-muted">{dev.deviceLabel}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {dev.status !== 'approved' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyDeviceKey(rowKey);
                                setConfirmRevokeKey(null);
                                try {
                                  await onApproveDevice(dev.deviceId, dev.userId);
                                } finally {
                                  setBusyDeviceKey(null);
                                }
                              }}
                              className="px-3 py-2 rounded-md bg-brand hover:bg-brand-dark disabled:opacity-50 text-white font-semibold flex items-center gap-2 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> {isBusy ? 'Saving...' : 'Approve'}
                            </button>
                          ) : dev.deviceId !== currentDeviceId ? (
                            isConfirmingRevoke ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyDeviceKey(rowKey);
                                    try {
                                      await onRevokeDevice(dev.deviceId, dev.userId);
                                    } finally {
                                      setBusyDeviceKey(null);
                                      setConfirmRevokeKey(null);
                                    }
                                  }}
                                  className="px-3 py-2 rounded-md bg-expired text-white font-semibold cursor-pointer"
                                >
                                  Confirm Revoke
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeKey(null)}
                                  className="px-3 py-2 rounded-md bg-ground text-ink font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRevokeKey(rowKey)}
                                className="px-3 py-2 rounded-md bg-expired-tint hover:bg-expired-tint text-expired border border-expired-line font-semibold flex items-center gap-2 cursor-pointer"
                              >
                                <ShieldOff className="w-3.5 h-3.5" /> Revoke
                              </button>
                            )
                          ) : (
                            <span className="px-3 py-2 rounded bg-tint text-brand font-semibold">This Device</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
                <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Database className="w-4 h-4 text-brand" /> Google Sheets Backend Sync
                </h2>
                <input
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  className="w-full rounded-md bg-white border border-control px-3 py-2 text-ink tabular-nums text-xs"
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
                    className="flex-1 py-2.5 rounded-md bg-brand text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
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
                    className="flex-1 py-2.5 rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                  >
                    Push Starter Zones
                  </button>
                </div>

                {onResetAllTestData && (
                  <div className="pt-3 mt-2 border-t border-line space-y-3">
                    <div className="text-xs text-ink font-semibold">
                      Wipe all existing zones, orders &amp; assignments and reset to clean empty production state (keeps approved devices &amp; 20 staff accounts):
                    </div>
                    {confirmResetData ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={syncing}
                          onClick={async () => {
                            setSyncing(true);
                            try {
                              await onResetAllTestData();
                            } finally {
                              setSyncing(false);
                              setConfirmResetData(false);
                            }
                          }}
                          className="flex-1 py-2.5 rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                        >
                          {syncing ? 'Wiping Data...' : 'Confirm Wipe & Clean Reset'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetData(false)}
                          className="px-3.5 py-2.5 rounded-md bg-ground text-ink font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetData(true)}
                        className="w-full py-2.5 rounded-md bg-expired-tint hover:bg-expired-line border border-expired-line text-expired font-semibold cursor-pointer"
                      >
                        Wipe All Data &amp; Start Clean Production
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* SuperAdmin-Only Password Update & Master Recovery Key */}
              <div className="p-5 sm:p-6 rounded-md bg-white border border-line space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-ink" /> SuperAdmin Password &amp; Recovery Key
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-ground text-ink text-xs font-semibold">
                    SuperAdmin Only
                  </span>
                </div>

                {saSecurityMsg && (
                  <div
                    className={`p-4 rounded-md text-xs font-semibold border ${
                      saSecurityMsg.ok
                        ? 'bg-tint border-tint-line text-brand'
                        : 'bg-expired-tint border-expired-line text-expired'
                    }`}
                  >
                    {saSecurityMsg.text}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="text-xs text-muted font-semibold">Update SuperAdmin Login Password</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="relative">
                      <input
                        type={showSaPasses ? 'text' : 'password'}
                        value={saCurrentPass}
                        onChange={(e) => setSaCurrentPass(e.target.value)}
                        placeholder="Current Password"
                        className="w-full rounded-md bg-white border border-control pl-3 pr-8 py-2 text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSaPasses((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                      >
                        {showSaPasses ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <input
                      type={showSaPasses ? 'text' : 'password'}
                      value={saNewPass}
                      onChange={(e) => setSaNewPass(e.target.value)}
                      placeholder="New Password (min 6)"
                      className="rounded-md bg-white border border-control px-3 py-2 text-ink"
                    />
                    <input
                      type={showSaPasses ? 'text' : 'password'}
                      value={saConfirmPass}
                      onChange={(e) => setSaConfirmPass(e.target.value)}
                      placeholder="Confirm New Password"
                      className="rounded-md bg-white border border-control px-3 py-2 text-ink"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setSaSecurityMsg(null);
                      const saAccount = users.find((u) => u.role === 'super_admin');
                      if (!saAccount) return;
                      if (saCurrentPass !== (saAccount.password || '')) {
                        setSaSecurityMsg({ ok: false, text: 'Current SuperAdmin password is incorrect.' });
                        return;
                      }
                      if (saNewPass.length < 6) {
                        setSaSecurityMsg({ ok: false, text: 'New password must be at least 6 characters.' });
                        return;
                      }
                      if (saNewPass !== saConfirmPass) {
                        setSaSecurityMsg({ ok: false, text: 'New password and Confirm password do not match.' });
                        return;
                      }
                      if (onUpdateUser) {
                        onUpdateUser({ ...saAccount, password: saNewPass });
                      }
                      setSaCurrentPass('');
                      setSaNewPass('');
                      setSaConfirmPass('');
                      setSaSecurityMsg({ ok: true, text: `SuperAdmin (@${saAccount.username}) password updated & synced!` });
                    }}
                    className="w-full py-2 rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                  >
                    Update SuperAdmin Password
                  </button>
                </div>

                <div className="pt-3 border-t border-line space-y-3">
                  <div className="text-xs text-muted font-semibold">
                    Master Recovery Key (Used for SuperAdmin Forgot Password on Login Screen)
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showSaRecoveryKey ? 'text' : 'password'}
                        value={saRecoveryKey}
                        onChange={(e) => setSaRecoveryKey(e.target.value)}
                        placeholder="Master Recovery Key"
                        className="w-full rounded-md bg-white border border-control pl-3 pr-9 py-2 text-ink tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSaRecoveryKey((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                      >
                        {showSaRecoveryKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setSaSecurityMsg(null);
                        if (saRecoveryKey.trim().length < 6) {
                          setSaSecurityMsg({ ok: false, text: 'Recovery Key must be at least 6 characters.' });
                          return;
                        }
                        setSuperAdminRecoveryKey(saRecoveryKey.trim());
                        await pushToGoogleSheets('setSuperAdminRecoveryKey', role, currentDeviceId, {
                          recoveryKey: saRecoveryKey.trim(),
                        });
                        setSaSecurityMsg({ ok: true, text: 'Master Recovery Key saved & synced!' });
                      }}
                      className="px-4 py-2 rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer border border-control"
                    >
                      Save Key
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
