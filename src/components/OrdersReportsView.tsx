import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  DistrictAssignment,
  OrderDispatchStatus,
  OrderRecord,
  StateRecord,
  UserAccount,
  UserRole,
  ZoneComputed,
} from '../types';
import {
  addDaysISO,
  buildWhatsAppPitchUrl,
  diffDays,
  downloadCSVFile,
  formatIN,
  formatLakhs,
  STATUS_COLORS,
  todayISO,
} from '../utils/zoneLogic';
import { downloadFormattedExcel } from '../utils/excelExport';

export type ReportsMode = 'orders' | 'performance' | 'expiry';

interface OrdersReportsViewProps {
  mode: ReportsMode;
  role: UserRole;
  currentUserName: string;
  states: StateRecord[];
  users: UserAccount[];
  assignments: DistrictAssignment[];
  computedZones: ZoneComputed[];
  orders: OrderRecord[];
  onSaveOrder: (order: OrderRecord, alsoUpdateZoneActive?: boolean) => Promise<void> | void;
  onUpdateOrderStatus: (orderId: string, status: OrderDispatchStatus) => Promise<void> | void;
  onDeleteOrder: (orderId: string) => Promise<void> | void;
  onJumpToZoneOnMap: (zone: ZoneComputed) => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'appoint' | 'reorder' | 'profile') => void;
}

const ORDER_STATUS_STYLE: Record<OrderDispatchStatus, string> = {
  confirmed: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  dispatched: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  delivered: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  cancelled: 'bg-red-500/20 text-red-300 border-red-400/40',
};

const NEXT_STATUS: Record<OrderDispatchStatus, OrderDispatchStatus> = {
  confirmed: 'dispatched',
  dispatched: 'delivered',
  delivered: 'confirmed',
  cancelled: 'confirmed',
};

function getMonthPrefix(offsetMonths = 0): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  return d.toISOString().slice(0, 7);
}

export const OrdersReportsView: React.FC<OrdersReportsViewProps> = ({
  mode,
  role,
  currentUserName,
  states,
  users,
  assignments,
  computedZones,
  orders,
  onSaveOrder,
  onUpdateOrderStatus,
  onDeleteOrder,
  onJumpToZoneOnMap,
  onOpenDistributorModal,
}) => {
  const canEdit = role === 'super_admin' || role === 'admin';
  const isTelecaller = role === 'telecaller';
  const today = todayISO();
  const thisMonth = getMonthPrefix(0);
  const lastMonth = getMonthPrefix(-1);

  // Shared Date / Period & Entity Filters
  const [periodMode, setPeriodMode] = useState<'all' | 'this_month' | 'last_month' | 'month' | 'custom'>('all');
  const [selectedMonth, setSelectedMonth] = useState(thisMonth);
  const [fromDate, setFromDate] = useState(`${thisMonth}-01`);
  const [toDate, setToDate] = useState(today);
  const [stateFilter, setStateFilter] = useState('');
  const [telecallerFilter, setTelecallerFilter] = useState(isTelecaller ? currentUserName : '');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Expiry Report filter
  const [expiryTab, setExpiryTab] = useState<'all' | 'current' | 'expired'>('all');

  // Telecaller Payroll / Salary Rate Estimator (Admin/Super Admin)
  const [baseSalary, setBaseSalary] = useState<number>(15000);
  const [ratePerNewZone, setRatePerNewZone] = useState<number>(1000);
  const [ratePerRenewal, setRatePerRenewal] = useState<number>(500);
  const [ratePer1kPkts, setRatePer1kPkts] = useState<number>(200);
  const [expandedOpenZonesTc, setExpandedOpenZonesTc] = useState<string | null>(
    isTelecaller ? currentUserName : null
  );

  // Add / Edit Order Modal State
  const [orderFormOpen, setOrderFormOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [formZoneId, setFormZoneId] = useState<string>(computedZones[0]?.zone.id || '');
  const [formDistName, setFormDistName] = useState('');
  const [formOwnerName, setFormOwnerName] = useState('');
  const [formPan, setFormPan] = useState('');
  const [formPackets, setFormPackets] = useState<number>(6000);
  const [formValidityDays, setFormValidityDays] = useState<number>(90);
  const [formStartDate, setFormStartDate] = useState<string>(today);
  const [formEndDate, setFormEndDate] = useState<string>(addDaysISO(today, 90));
  const [formManagedBy, setFormManagedBy] = useState<string>(
    users.find((u) => u.role === 'telecaller')?.name || 'Unassigned'
  );
  const [formOrderType, setFormOrderType] = useState<'new' | 'renewal'>('renewal');
  const [formStatus, setFormStatus] = useState<OrderDispatchStatus>('confirmed');
  const [formDispatchRef, setFormDispatchRef] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formSyncActiveZone, setFormSyncActiveZone] = useState(true);

  const telecallers = useMemo(() => users.filter((u) => u.role === 'telecaller'), [users]);
  const zoneMap = useMemo(() => {
    const m = new Map<string, ZoneComputed>();
    computedZones.forEach((cz) => m.set(cz.zone.id, cz));
    return m;
  }, [computedZones]);

  const effectiveTelecaller = isTelecaller ? currentUserName : telecallerFilter;

  const matchesPeriod = (dateStr: string): boolean => {
    const d = (dateStr || '').slice(0, 10);
    if (!d || periodMode === 'all') return true;
    if (periodMode === 'this_month') return d.startsWith(thisMonth);
    if (periodMode === 'last_month') return d.startsWith(lastMonth);
    if (periodMode === 'month') return selectedMonth ? d.startsWith(selectedMonth) : true;
    if (periodMode === 'custom') {
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    }
    return true;
  };

  // ==================== 1. FILTERED ORDERS ====================
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders
      .filter((o) => {
        const z = zoneMap.get(o.zoneId)?.zone;
        const stId = o.stateId || z?.stateId || '';
        const tcName = o.managedBy || z?.managedBy || '';
        if (stateFilter && stId !== stateFilter) return false;
        if (effectiveTelecaller && tcName.toLowerCase() !== effectiveTelecaller.toLowerCase()) return false;
        const st = o.status || 'confirmed';
        if (statusFilter !== 'all' && st !== statusFilter) return false;
        if (!matchesPeriod(o.startDate || o.createdAt)) return false;
        if (!q) return true;
        return (
          o.id.toLowerCase().includes(q) ||
          o.distributorName.toLowerCase().includes(q) ||
          o.zoneId.toLowerCase().includes(q) ||
          (o.zoneName || z?.name || '').toLowerCase().includes(q) ||
          (o.districtName || z?.districtName || '').toLowerCase().includes(q) ||
          (o.panNumber || '').toLowerCase().includes(q) ||
          (o.dispatchRef || '').toLowerCase().includes(q) ||
          tcName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.startDate || b.createdAt).localeCompare(a.startDate || a.createdAt));
  }, [orders, zoneMap, stateFilter, effectiveTelecaller, statusFilter, searchQuery, periodMode, selectedMonth, fromDate, toDate]);

  const orderSummary = useMemo(() => {
    let totalOrders = 0;
    let totalPackets = 0;
    let newOrders = 0;
    let newPackets = 0;
    let renewalOrders = 0;
    let renewalPackets = 0;
    let deliveredCount = 0;

    filteredOrders.forEach((o) => {
      const st = o.status || 'confirmed';
      if (st === 'cancelled') return;
      totalOrders++;
      totalPackets += o.packets;
      if (o.orderType === 'renewal') {
        renewalOrders++;
        renewalPackets += o.packets;
      } else {
        newOrders++;
        newPackets += o.packets;
      }
      if (st === 'delivered') deliveredCount++;
    });

    return { totalOrders, totalPackets, newOrders, newPackets, renewalOrders, renewalPackets, deliveredCount };
  }, [filteredOrders]);

  // ==================== 2. TELECALLER PERFORMANCE & SALARY ====================
  const telecallerScorecards = useMemo(() => {
    const visibleTcs = isTelecaller
      ? telecallers.filter((t) => t.name.toLowerCase() === currentUserName.toLowerCase())
      : effectiveTelecaller
        ? telecallers.filter((t) => t.name.toLowerCase() === effectiveTelecaller.toLowerCase())
        : telecallers;

    const list =
      visibleTcs.length > 0
        ? visibleTcs
        : isTelecaller
          ? [{ id: 'SELF', name: currentUserName, username: '', role: 'telecaller' as const, phone: '', active: true }]
          : [];

    return list.map((tc) => {
      const tcLower = tc.name.toLowerCase();
      const tcAssignments = assignments.filter(
        (a) => a.telecallerId === tc.id || a.telecallerName.toLowerCase() === tcLower
      );
      const tcZones = computedZones.filter((cz) => cz.zone.managedBy.toLowerCase() === tcLower);
      const activeZones = tcZones.filter((cz) => cz.zone.distributor && cz.daysLeft > 0);
      const greenZones = activeZones.filter((cz) => cz.status === 'green');
      const orangeZones = activeZones.filter((cz) => cz.status === 'orange');
      const redZones = activeZones.filter((cz) => cz.status === 'red');
      const emptyZones = tcZones.filter((cz) => !cz.zone.distributor || cz.daysLeft <= 0);
      const lapsedOrExpiredCount = tcZones.reduce(
        (sum, cz) =>
          sum +
          (cz.zone.activeOrder && cz.daysLeft <= 0 ? 1 : 0) +
          cz.zone.history.filter((h) => h.outcome === 'lapsed' || h.outcome === 'removed').length,
        0
      );

      // Orders in selected month/date range
      const tcPeriodOrders = orders.filter((o) => {
        const zOwner = zoneMap.get(o.zoneId)?.zone.managedBy || '';
        const owner = o.managedBy || zOwner;
        return owner.toLowerCase() === tcLower && (o.status || 'confirmed') !== 'cancelled' && matchesPeriod(o.startDate || o.createdAt);
      });

      const newAppointments = tcPeriodOrders.filter((o) => o.orderType !== 'renewal').length;
      const renewals = tcPeriodOrders.filter((o) => o.orderType === 'renewal').length;
      const packetsSold = tcPeriodOrders.reduce((s, o) => s + o.packets, 0);
      const totalOrders = tcPeriodOrders.length;

      const newZoneBonus = newAppointments * ratePerNewZone;
      const repeatBonus = renewals * ratePerRenewal;
      const packetCommission = Math.round((packetsSold / 1000) * ratePer1kPkts);
      const incentiveEarned = newZoneBonus + repeatBonus + packetCommission;
      const estimatedPayout = baseSalary + incentiveEarned;

      return {
        telecaller: tc,
        districts: tcAssignments,
        totalZones: tcZones.length,
        activeCount: activeZones.length,
        greenCount: greenZones.length,
        orangeCount: orangeZones.length,
        redCount: redZones.length,
        emptyZones,
        lapsedOrExpiredCount,
        newAppointments,
        renewals,
        totalOrders,
        packetsSold,
        fixedBaseSalary: baseSalary,
        newZoneBonus,
        repeatBonus,
        packetCommission,
        incentiveEarned,
        estimatedPayout,
        periodOrders: tcPeriodOrders,
      };
    });
  }, [
    telecallers,
    isTelecaller,
    currentUserName,
    effectiveTelecaller,
    assignments,
    computedZones,
    orders,
    zoneMap,
    periodMode,
    selectedMonth,
    fromDate,
    toDate,
    baseSalary,
    ratePerNewZone,
    ratePerRenewal,
    ratePer1kPkts,
  ]);

  // ==================== 3. CURRENT vs EXPIRED DISTRIBUTORS ====================
  interface DistStatusRow {
    key: string;
    recordType: 'current' | 'expired';
    statusBadge: string;
    badgeClass: string;
    firmName: string;
    ownerName?: string;
    panNumber?: string;
    gstNumber?: string;
    phone?: string;
    zoneId: string;
    zoneName: string;
    districtName: string;
    stateId: string;
    stateName: string;
    packets: number;
    startDate: string;
    endDate: string;
    daysDelta: number; // >0 = days left, <=0 = overdue days
    managedBy: string;
    reasonNote: string;
    zoneComputed?: ZoneComputed;
  }

  const distributorRows = useMemo(() => {
    const out: DistStatusRow[] = [];
    const seenKeys = new Set<string>();

    computedZones.forEach((cz) => {
      const z = cz.zone;
      if (stateFilter && z.stateId !== stateFilter) return;
      if (effectiveTelecaller && z.managedBy.toLowerCase() !== effectiveTelecaller.toLowerCase()) return;

      // Active / Current distributor
      if (z.distributor && z.activeOrder && cz.daysLeft > 0) {
        const meta = STATUS_COLORS[cz.status];
        const rowKey = `CUR-${z.id}-${z.activeOrder.id}`;
        seenKeys.add(rowKey);
        if (matchesPeriod(z.activeOrder.startDate)) {
          out.push({
            key: rowKey,
            recordType: 'current',
            statusBadge: `${meta.short.toUpperCase()} · ${cz.daysLeft}d left`,
            badgeClass: meta.badgeClass,
            firmName: z.distributor.firmName,
            ownerName: z.distributor.ownerName,
            panNumber: z.distributor.panNumber,
            gstNumber: z.distributor.gstNumber,
            phone: z.distributor.phone,
            zoneId: z.id,
            zoneName: z.name,
            districtName: z.districtName,
            stateId: z.stateId,
            stateName: z.stateName,
            packets: z.activeOrder.packets,
            startDate: z.activeOrder.startDate,
            endDate: z.activeOrder.endDate,
            daysDelta: cz.daysLeft,
            managedBy: z.managedBy,
            reasonNote: `Active validity (${cz.remainingPct}% left)`,
            zoneComputed: cz,
          });
        }
      } else if (z.distributor && z.activeOrder && cz.daysLeft <= 0) {
        // Past endDate (auto-expired!)
        const overdue = Math.abs(diffDays(z.activeOrder.endDate, today));
        const rowKey = `EXP-ORD-${z.id}-${z.activeOrder.id}`;
        seenKeys.add(rowKey);
        if (matchesPeriod(z.activeOrder.endDate)) {
          out.push({
            key: rowKey,
            recordType: 'expired',
            statusBadge: `EXPIRED (${overdue}d ago)`,
            badgeClass: 'bg-red-500 text-white',
            firmName: z.distributor.firmName,
            ownerName: z.distributor.ownerName,
            panNumber: z.distributor.panNumber,
            gstNumber: z.distributor.gstNumber,
            phone: z.distributor.phone,
            zoneId: z.id,
            zoneName: z.name,
            districtName: z.districtName,
            stateId: z.stateId,
            stateName: z.stateName,
            packets: z.activeOrder.packets,
            startDate: z.activeOrder.startDate,
            endDate: z.activeOrder.endDate,
            daysDelta: -overdue,
            managedBy: z.managedBy,
            reasonNote: 'Order period ended without repeat order',
            zoneComputed: cz,
          });
        }
      }

      // Lapsed / Removed / Past History cycles
      (z.history || []).forEach((h) => {
        const isPast = h.outcome === 'lapsed' || h.outcome === 'removed' || h.endDate < today;
        if (!isPast) return;
        // Skip if identical to the current activeOrder already emitted
        if (z.activeOrder && z.activeOrder.distributorName === h.distributorName && z.activeOrder.endDate === h.endDate) {
          return;
        }
        const rowKey = `HIST-${z.id}-${h.id}`;
        if (seenKeys.has(rowKey)) return;
        seenKeys.add(rowKey);
        const overdue = Math.max(0, diffDays(h.endDate, today));
        if (matchesPeriod(h.endDate)) {
          out.push({
            key: rowKey,
            recordType: 'expired',
            statusBadge: h.outcome === 'removed' ? 'REMOVED' : 'LAPSED / EXPIRED',
            badgeClass: 'bg-slate-600 text-white',
            firmName: h.distributorName,
            panNumber: h.panNumber,
            phone: h.phone,
            zoneId: z.id,
            zoneName: z.name,
            districtName: z.districtName,
            stateId: z.stateId,
            stateName: z.stateName,
            packets: h.totalPackets,
            startDate: h.startDate,
            endDate: h.endDate,
            daysDelta: -overdue,
            managedBy: z.managedBy,
            reasonNote: h.note || 'Past cycle ended',
            zoneComputed: cz,
          });
        }
      });
    });

    const q = searchQuery.trim().toLowerCase();
    return out.filter((r) => {
      if (expiryTab !== 'all' && r.recordType !== expiryTab) return false;
      if (!q) return true;
      return (
        r.firmName.toLowerCase().includes(q) ||
        (r.ownerName || '').toLowerCase().includes(q) ||
        (r.panNumber || '').toLowerCase().includes(q) ||
        (r.gstNumber || '').toLowerCase().includes(q) ||
        r.zoneId.toLowerCase().includes(q) ||
        r.zoneName.toLowerCase().includes(q) ||
        r.districtName.toLowerCase().includes(q) ||
        r.managedBy.toLowerCase().includes(q)
      );
    });
  }, [computedZones, stateFilter, effectiveTelecaller, expiryTab, searchQuery, periodMode, selectedMonth, fromDate, toDate, today]);

  const currentDistCount = distributorRows.filter((r) => r.recordType === 'current').length;
  const expiredDistCount = distributorRows.filter((r) => r.recordType === 'expired').length;

  // ==================== ORDER FORM HANDLERS ====================
  const openNewOrderForm = () => {
    const firstZone = computedZones[0]?.zone;
    setEditingOrderId(null);
    setFormZoneId(firstZone?.id || '');
    setFormDistName(firstZone?.distributor?.firmName || '');
    setFormOwnerName(firstZone?.distributor?.ownerName || '');
    setFormPan(firstZone?.distributor?.panNumber || '');
    setFormPackets(firstZone?.targetPackets || 6000);
    const vDays = firstZone?.defaultValidityDays || 90;
    setFormValidityDays(vDays);
    setFormStartDate(today);
    setFormEndDate(addDaysISO(today, vDays));
    setFormManagedBy(firstZone?.managedBy || telecallers[0]?.name || 'Unassigned');
    setFormOrderType(firstZone?.distributor ? 'renewal' : 'new');
    setFormStatus('confirmed');
    setFormDispatchRef('');
    setFormNotes('');
    setFormSyncActiveZone(true);
    setOrderFormOpen(true);
  };

  const openEditOrderForm = (ord: OrderRecord) => {
    setEditingOrderId(ord.id);
    setFormZoneId(ord.zoneId);
    setFormDistName(ord.distributorName);
    setFormOwnerName(ord.ownerName || '');
    setFormPan(ord.panNumber || '');
    setFormPackets(ord.packets);
    setFormValidityDays(ord.validityDays);
    setFormStartDate(ord.startDate);
    setFormEndDate(ord.endDate);
    setFormManagedBy(ord.managedBy || 'Unassigned');
    setFormOrderType(ord.orderType || 'renewal');
    setFormStatus(ord.status || 'confirmed');
    setFormDispatchRef(ord.dispatchRef || '');
    setFormNotes(ord.notes || '');
    setFormSyncActiveZone(true);
    setOrderFormOpen(true);
  };

  const handleSubmitOrderForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cz = zoneMap.get(formZoneId);
    const z = cz?.zone;
    const orderPayload: OrderRecord = {
      id: editingOrderId || `ORD-${Date.now().toString().slice(-6)}`,
      zoneId: formZoneId,
      zoneName: z?.name,
      districtId: z?.districtId,
      districtName: z?.districtName,
      stateId: z?.stateId,
      stateName: z?.stateName,
      distributorName: formDistName.trim(),
      ownerName: formOwnerName.trim() || z?.distributor?.ownerName,
      panNumber: formPan.trim().toUpperCase() || undefined,
      gstNumber: z?.distributor?.gstNumber,
      packets: Math.max(100, Number(formPackets) || 1000),
      validityDays: Math.max(1, Number(formValidityDays) || 90),
      startDate: formStartDate,
      endDate: formEndDate,
      managedBy: formManagedBy || 'Unassigned',
      createdAt: formStartDate,
      orderType: formOrderType,
      status: formStatus,
      dispatchRef: formDispatchRef.trim() || undefined,
      notes: formNotes.trim() || undefined,
    };
    await onSaveOrder(orderPayload, formSyncActiveZone);
    setOrderFormOpen(false);
  };

  // ==================== SHARED FILTER BAR ====================
  const renderFilterBar = (showSearch = true) => (
    <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-400 mr-1 flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5 text-emerald-400" /> Period:
        </span>
        {[
          { key: 'all' as const, label: 'All Time' },
          { key: 'this_month' as const, label: `This Month (${thisMonth})` },
          { key: 'last_month' as const, label: `Last Month (${lastMonth})` },
          { key: 'month' as const, label: 'Pick Month' },
          { key: 'custom' as const, label: 'Date Range' },
        ].map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriodMode(p.key)}
            className={`px-2.5 py-1.5 rounded-xl font-bold cursor-pointer transition ${
              periodMode === p.key ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {p.label}
          </button>
        ))}

        {periodMode === 'month' && (
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl bg-slate-950 border border-emerald-400/40 px-2.5 py-1 text-white font-mono"
          />
        )}

        {periodMode === 'custom' && (
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl bg-slate-950 border border-white/15 px-2 py-1 text-white"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-xl bg-slate-950 border border-white/15 px-2 py-1 text-white"
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        {showSearch && (
          <div className="relative sm:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Firm, Order ID, Zone ID, PAN, District, Dispatch Ref..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-white"
            />
          </div>
        )}
        {mode !== 'performance' && (
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
          >
            <option value="">All States</option>
            {states.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
        {!isTelecaller && (
          <select
            value={telecallerFilter}
            onChange={(e) => setTelecallerFilter(e.target.value)}
            className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
          >
            <option value="">All Telecallers</option>
            {telecallers.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>
        )}
        {mode === 'orders' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-white"
          >
            <option value="all">All Order Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="dispatched">Dispatched</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        )}
      </div>
    </div>
  );

  // ==================== VIEW A: ORDERS MANAGEMENT & REPORTS ====================
  if (mode === 'orders') {
    return (
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white">Complete Orders Ledger & Dispatch Management</h2>
            <p className="text-slate-400">
              {isTelecaller
                ? `Showing orders & packets managed by ${currentUserName}`
                : 'Track New & Repeat Orders, Update Dispatch Status, and Export Monthly Order Reports.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={openNewOrderForm}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Log / Add Order
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const headers = [
                  'Order ID',
                  'Date',
                  'End Date',
                  'Order Type',
                  'Status',
                  'Zone ID',
                  'Zone Name',
                  'District',
                  'State',
                  'Distributor',
                  'PAN Card',
                  'Packets',
                  'Validity Days',
                  'Telecaller',
                  'Dispatch Ref',
                  'Notes',
                ];
                const rows: Array<Array<string | number>> = filteredOrders.map((o) => {
                  const z = zoneMap.get(o.zoneId)?.zone;
                  return [
                    o.id,
                    o.startDate,
                    o.endDate,
                    (o.orderType || 'new').toUpperCase(),
                    (o.status || 'confirmed').toUpperCase(),
                    o.zoneId,
                    o.zoneName || z?.name || '',
                    o.districtName || z?.districtName || '',
                    o.stateName || z?.stateName || '',
                    o.distributorName,
                    o.panNumber || z?.distributor?.panNumber || '',
                    o.packets,
                    o.validityDays,
                    o.managedBy || z?.managedBy || '',
                    o.dispatchRef || '',
                    o.notes || '',
                  ];
                });
                downloadFormattedExcel({
                  title: 'GAZI WELLNESS PVT LTD — ORDERS LEDGER & DISPATCH REPORT',
                  subtitle: `Period: ${periodMode === 'month' ? selectedMonth : periodMode === 'custom' ? `${fromDate} to ${toDate}` : 'All Time'} · Total Orders: ${rows.length}`,
                  sheetName: 'Orders Ledger',
                  headers,
                  rows,
                  filename: `gazi-wellness-orders-${periodMode === 'month' ? selectedMonth : today}.xlsx`,
                  sumColumnIndices: [11],
                });
              }}
              className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-sky-300" /> Export Orders Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCSVFile(
                  [
                    'Order ID',
                    'Date',
                    'End Date',
                    'Order Type',
                    'Status',
                    'Zone ID',
                    'Zone Name',
                    'District',
                    'State',
                    'Distributor',
                    'PAN',
                    'Packets',
                    'Validity Days',
                    'Telecaller',
                    'Dispatch Ref',
                    'Notes',
                  ],
                  filteredOrders.map((o) => {
                    const z = zoneMap.get(o.zoneId)?.zone;
                    return [
                      o.id,
                      o.startDate,
                      o.endDate,
                      (o.orderType || 'new').toUpperCase(),
                      (o.status || 'confirmed').toUpperCase(),
                      o.zoneId,
                      o.zoneName || z?.name || '',
                      o.districtName || z?.districtName || '',
                      o.stateName || z?.stateName || '',
                      o.distributorName,
                      o.panNumber || z?.distributor?.panNumber || '',
                      o.packets,
                      o.validityDays,
                      o.managedBy || z?.managedBy || '',
                      o.dispatchRef || '',
                      o.notes || '',
                    ];
                  }),
                  `gazi-wellness-orders-${periodMode === 'month' ? selectedMonth : today}.csv`
                )
              }
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-300" /> CSV
            </button>
          </div>
        </div>

        {/* Order KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-2xl bg-slate-900 border border-white/10">
            <div className="text-[10.5px] text-slate-400">Total Active Orders</div>
            <div className="text-xl font-black text-white mt-0.5">{orderSummary.totalOrders}</div>
            <div className="text-[10.5px] text-emerald-300 font-semibold">{orderSummary.deliveredCount} Delivered</div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900 border border-emerald-500/30">
            <div className="text-[10.5px] text-slate-400">Total Packets</div>
            <div className="text-xl font-black text-emerald-300 mt-0.5">{formatIN(orderSummary.totalPackets)}</div>
            <div className="text-[10.5px] text-slate-400">In selected period</div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900 border border-sky-500/30">
            <div className="text-[10.5px] text-slate-400">New Appointments</div>
            <div className="text-xl font-black text-sky-300 mt-0.5">{orderSummary.newOrders}</div>
            <div className="text-[10.5px] text-slate-400">{formatIN(orderSummary.newPackets)} pkts</div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900 border border-amber-500/30">
            <div className="text-[10.5px] text-slate-400">Repeat / Renewals</div>
            <div className="text-xl font-black text-amber-300 mt-0.5">{orderSummary.renewalOrders}</div>
            <div className="text-[10.5px] text-slate-400">{formatIN(orderSummary.renewalPackets)} pkts</div>
          </div>
        </div>

        {renderFilterBar(true)}

        {/* Inline Add/Edit Order Drawer */}
        {orderFormOpen && canEdit && (
          <form onSubmit={handleSubmitOrderForm} className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/40 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-emerald-300">
                {editingOrderId ? `Edit Order ${editingOrderId}` : 'Log New / Repeat Order'}
              </h3>
              <button type="button" onClick={() => setOrderFormOpen(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-slate-300 mb-1">Zone *</label>
                <select
                  value={formZoneId}
                  onChange={(e) => {
                    const zId = e.target.value;
                    setFormZoneId(zId);
                    const z = zoneMap.get(zId)?.zone;
                    if (z) {
                      if (z.distributor) {
                        setFormDistName(z.distributor.firmName);
                        setFormOwnerName(z.distributor.ownerName);
                        setFormPan(z.distributor.panNumber || '');
                      }
                      setFormManagedBy(z.managedBy || 'Unassigned');
                      setFormPackets(z.targetPackets || 6000);
                    }
                  }}
                  required
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white"
                >
                  {computedZones.map((cz) => (
                    <option key={cz.zone.id} value={cz.zone.id}>
                      {cz.zone.id} · {cz.zone.name} ({cz.zone.districtName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Firm / Distributor Name *</label>
                <input value={formDistName} onChange={(e) => setFormDistName(e.target.value)} required className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">PAN Card (Optional)</label>
                <input value={formPan} onChange={(e) => setFormPan(e.target.value.toUpperCase())} maxLength={10} placeholder="ABCDE1234F" className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white font-mono uppercase" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Packets *</label>
                <input type="number" min={100} value={formPackets} onChange={(e) => setFormPackets(Number(e.target.value))} required className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white font-bold" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Start Date *</label>
                <input
                  type="date"
                  value={formStartDate}
                  onChange={(e) => {
                    setFormStartDate(e.target.value);
                    setFormEndDate(addDaysISO(e.target.value, formValidityDays));
                  }}
                  required
                  className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Validity Days & End Date *</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={formValidityDays}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      setFormValidityDays(d);
                      setFormEndDate(addDaysISO(formStartDate, d));
                    }}
                    className="w-20 rounded-xl bg-slate-950 border border-white/15 px-2 py-2 text-white font-bold"
                  />
                  <input type="date" value={formEndDate} onChange={(e) => setFormEndDate(e.target.value)} required className="flex-1 rounded-xl bg-slate-950 border border-white/15 px-2 py-2 text-white" />
                </div>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Order Type</label>
                <select value={formOrderType} onChange={(e) => setFormOrderType(e.target.value as 'new' | 'renewal')} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white">
                  <option value="new">New Appointment</option>
                  <option value="renewal">Repeat Order / Renewal</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Dispatch Status</label>
                <select value={formStatus} onChange={(e) => setFormStatus(e.target.value as OrderDispatchStatus)} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white">
                  <option value="confirmed">Confirmed</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Telecaller (Managed By)</label>
                <select value={formManagedBy} onChange={(e) => setFormManagedBy(e.target.value)} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white">
                  {telecallers.map((t) => (
                    <option key={t.id} value={t.name}>{t.name}</option>
                  ))}
                  <option value="Unassigned">Unassigned</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Invoice / LR / Dispatch Ref</label>
                <input value={formDispatchRef} onChange={(e) => setFormDispatchRef(e.target.value)} placeholder="e.g. INV-2026-041 / VRL" className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-300 mb-1">Notes</label>
                <input value={formNotes} onChange={(e) => setFormNotes(e.target.value)} placeholder="Payment mode, transport remarks..." className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-2 text-white" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input type="checkbox" checked={formSyncActiveZone} onChange={(e) => setFormSyncActiveZone(e.target.checked)} className="accent-emerald-500" />
              <span>Update Zone active validity & distributor map status using this order</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOrderFormOpen(false)} className="px-4 py-2 rounded-xl bg-white/10 text-slate-200 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold cursor-pointer">
                {editingOrderId ? 'Update Order' : 'Save Order'}
              </button>
            </div>
          </form>
        )}

        {/* Orders Table */}
        <div className="rounded-2xl bg-slate-900/80 border border-white/10 overflow-hidden">
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-slate-950/60 text-[10.5px] text-slate-400 uppercase">
                  <th className="py-2.5 px-3">Order & Date</th>
                  <th className="py-2.5 px-3">Distributor & Zone</th>
                  <th className="py-2.5 px-3">Packets / Cycle</th>
                  <th className="py-2.5 px-3">Telecaller</th>
                  <th className="py-2.5 px-3">Status & Dispatch Ref</th>
                  {canEdit && <th className="py-2.5 px-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 6 : 5} className="py-8 text-center text-slate-400">
                      No orders matched the selected month/filters.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => {
                    const cz = zoneMap.get(ord.zoneId);
                    const st = ord.status || 'confirmed';
                    return (
                      <tr key={ord.id} className="hover:bg-white/5">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-bold text-emerald-400">{ord.id}</div>
                          <div className="text-[10.5px] text-slate-300">{ord.startDate} → {ord.endDate}</div>
                          <span className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9.5px] font-bold uppercase ${
                            ord.orderType === 'renewal' ? 'bg-amber-500/15 text-amber-300' : 'bg-sky-500/15 text-sky-300'
                          }`}>
                            {ord.orderType === 'renewal' ? 'Repeat Renewal' : 'New Appoint'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-white">{ord.distributorName}</div>
                          <div className="text-[10.5px] text-slate-400">
                            {ord.zoneId} · {ord.districtName || cz?.zone.districtName}
                            {ord.panNumber ? ` · PAN: ${ord.panNumber}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-extrabold text-emerald-300">{formatIN(ord.packets)} pkts</div>
                          <div className="text-[10.5px] text-slate-400">{ord.validityDays} days cycle</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-200 font-semibold">
                          {ord.managedBy || cz?.zone.managedBy || 'Unassigned'}
                        </td>
                        <td className="py-2.5 px-3">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(ord.id, NEXT_STATUS[st])}
                              title="Click to cycle Confirmed -> Dispatched -> Delivered"
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase cursor-pointer ${ORDER_STATUS_STYLE[st]}`}
                            >
                              {st} ↻
                            </button>
                          ) : (
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase ${ORDER_STATUS_STYLE[st]}`}>
                              {st}
                            </span>
                          )}
                          {ord.dispatchRef && <div className="text-[10px] text-slate-300 mt-0.5 font-mono">{ord.dispatchRef}</div>}
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditOrderForm(ord)}
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-sky-300 cursor-pointer"
                                title="Edit Order"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteOrder(ord.id)}
                                className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                                title="Delete Order"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW B: TELECALLER PERFORMANCE, SALARY & EMPTY ZONES ====================
  if (mode === 'performance') {
    return (
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              {isTelecaller
                ? `My Performance, Empty Zones & Monthly Targets (${currentUserName})`
                : 'Telecaller Monthly Performance, Salary Calculator & Empty Zones'}
            </h2>
            <p className="text-slate-400">
              {isTelecaller
                ? 'Track your monthly orders, repeat renewals, active zones, and open/empty zones ready to pitch.'
                : 'Filter any month or custom range to review appointments, repeat packets, empty territories, and calculate payroll.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const headers = [
                  'Emp ID',
                  'Employee Name',
                  'Username',
                  'Mobile / Phone',
                  'Role',
                  'Account Status',
                  'Period',
                  'Districts Count',
                  'Assigned Districts',
                  'Total Zones',
                  'New Appoints',
                  'Repeat Renewals',
                  'Total Orders',
                  'Packets Sold',
                  'Active Zones',
                  'Red Alert Zones',
                  'Empty / Open Zones',
                  'Lapsed / Expired',
                  'Base Salary (INR)',
                  'New Zone Bonus (INR)',
                  'Repeat Bonus (INR)',
                  'Packet Commission (INR)',
                  'Total Incentive (INR)',
                  'Est. Total Payout (INR)',
                ];
                const periodLabel =
                  periodMode === 'month' ? selectedMonth : periodMode === 'custom' ? `${fromDate} to ${toDate}` : 'All Time';
                const rows: Array<Array<string | number>> = telecallerScorecards.map((s) => [
                  s.telecaller.id,
                  s.telecaller.name,
                  s.telecaller.username,
                  s.telecaller.phone || '-',
                  s.telecaller.role.replace('_', ' ').toUpperCase(),
                  s.telecaller.active ? 'ACTIVE' : 'DISABLED',
                  periodLabel,
                  s.districts.length,
                  s.districts.map((d) => `${d.districtName} (${d.stateId})`).join(' | ') || '-',
                  s.totalZones,
                  s.newAppointments,
                  s.renewals,
                  s.totalOrders,
                  s.packetsSold,
                  s.activeCount,
                  s.redCount,
                  s.emptyZones.length,
                  s.lapsedOrExpiredCount,
                  s.fixedBaseSalary,
                  s.newZoneBonus,
                  s.repeatBonus,
                  s.packetCommission,
                  s.incentiveEarned,
                  s.estimatedPayout,
                ]);
                downloadFormattedExcel({
                  title: 'GAZI WELLNESS PVT LTD — EMPLOYEE PERFORMANCE & PAYROLL SHEET',
                  subtitle: `Period: ${periodLabel} · Employees Included: ${rows.length} · Generated on ${today}`,
                  sheetName: 'Employee Salary Report',
                  headers,
                  rows,
                  filename: `gazi-wellness-employee-salary-${periodMode === 'month' ? selectedMonth : today}.xlsx`,
                  sumColumnIndices: [7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
                });
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Export Employee Salary Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCSVFile(
                  [
                    'Emp ID',
                    'Employee Name',
                    'Username',
                    'Mobile / Phone',
                    'Role',
                    'Account Status',
                    'Period',
                    'Assigned Districts',
                    'Total Zones',
                    'New Appointments',
                    'Repeat Renewals',
                    'Total Orders',
                    'Packets Sold',
                    'Active Zones',
                    'Red Alert Zones',
                    'Empty / Open Zones',
                    'Lapsed / Expired Count',
                    'Base Salary INR',
                    'New Zone Bonus INR',
                    'Repeat Bonus INR',
                    'Packet Commission INR',
                    'Total Incentive INR',
                    'Est. Total Payout INR',
                  ],
                  telecallerScorecards.map((s) => [
                    s.telecaller.id,
                    s.telecaller.name,
                    s.telecaller.username,
                    s.telecaller.phone || '-',
                    s.telecaller.role.replace('_', ' ').toUpperCase(),
                    s.telecaller.active ? 'ACTIVE' : 'DISABLED',
                    periodMode === 'month' ? selectedMonth : periodMode,
                    s.districts.map((d) => d.districtName).join(' | '),
                    s.totalZones,
                    s.newAppointments,
                    s.renewals,
                    s.totalOrders,
                    s.packetsSold,
                    s.activeCount,
                    s.redCount,
                    s.emptyZones.length,
                    s.lapsedOrExpiredCount,
                    s.fixedBaseSalary,
                    s.newZoneBonus,
                    s.repeatBonus,
                    s.packetCommission,
                    s.incentiveEarned,
                    s.estimatedPayout,
                  ]),
                  `gazi-wellness-employee-salary-${periodMode === 'month' ? selectedMonth : today}.csv`
                )
              }
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-300" /> CSV
            </button>
          </div>
        </div>

        {renderFilterBar(false)}

        {/* Salary / Commission Formula Config (visible to Admin/Super Admin, read-only summary or configurable) */}
        {canEdit && (
          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-amber-400/25 space-y-2">
            <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" /> Monthly Salary & Incentive Formula (Derived Live from Orders Data)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[10.5px] text-slate-400">Fixed Base Salary (₹)</label>
                <input type="number" min={0} step={500} value={baseSalary} onChange={(e) => setBaseSalary(Number(e.target.value))} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-1.5 text-white font-bold" />
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400">Bonus / New Zone (₹)</label>
                <input type="number" min={0} step={100} value={ratePerNewZone} onChange={(e) => setRatePerNewZone(Number(e.target.value))} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-1.5 text-white font-bold" />
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400">Bonus / Repeat Order (₹)</label>
                <input type="number" min={0} step={100} value={ratePerRenewal} onChange={(e) => setRatePerRenewal(Number(e.target.value))} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-1.5 text-white font-bold" />
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400">Per 1,000 Packets (₹)</label>
                <input type="number" min={0} step={50} value={ratePer1kPkts} onChange={(e) => setRatePer1kPkts(Number(e.target.value))} className="w-full rounded-xl bg-slate-950 border border-white/15 px-2.5 py-1.5 text-white font-bold" />
              </div>
            </div>
          </div>
        )}

        {/* Scorecard Cards */}
        <div className="space-y-3">
          {telecallerScorecards.map((card) => {
            const isOpenEmpty = expandedOpenZonesTc === card.telecaller.name;
            return (
              <div key={card.telecaller.id} className="p-4 rounded-2xl bg-slate-900/85 border border-white/15 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-emerald-400" />
                      <span className="text-base font-extrabold text-white">{card.telecaller.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-bold">
                        {card.districts.length} Districts · {card.totalZones} Zones
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Districts: {card.districts.map((d) => d.districtName).join(', ') || 'None assigned'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10.5px] text-slate-400">Est. Monthly Payout (Salary + Incentive)</div>
                    <div className="text-lg font-black text-amber-300">
                      ₹{formatIN(card.estimatedPayout)}{' '}
                      <span className="text-[11px] font-semibold text-emerald-300">
                        (+₹{formatIN(card.incentiveEarned)} bonus)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-white/10">
                    <div className="text-[10px] text-slate-400">Orders (Period)</div>
                    <div className="text-base font-black text-white">{card.totalOrders}</div>
                    <div className="text-[10px] text-sky-300">{card.newAppointments} New · {card.renewals} Repeat</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-emerald-500/25">
                    <div className="text-[10px] text-slate-400">Packets Sold</div>
                    <div className="text-base font-black text-emerald-300">{formatIN(card.packetsSold)}</div>
                    <div className="text-[10px] text-slate-400">Target Period</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-white/10">
                    <div className="text-[10px] text-slate-400">Active Zones</div>
                    <div className="text-base font-black text-emerald-400">{card.activeCount}</div>
                    <div className="text-[10px] text-slate-400">{card.greenCount}G / {card.orangeCount}O</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-red-500/25">
                    <div className="text-[10px] text-slate-400">Red Alert (≤15d)</div>
                    <div className="text-base font-black text-red-400">{card.redCount}</div>
                    <div className="text-[10px] text-slate-400">Needs follow-up</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-white/10">
                    <div className="text-[10px] text-slate-400">Expired / Lapsed</div>
                    <div className="text-base font-black text-slate-300">{card.lapsedOrExpiredCount}</div>
                    <div className="text-[10px] text-slate-400">Historical churn</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedOpenZonesTc(isOpenEmpty ? null : card.telecaller.name)}
                    className="p-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-left cursor-pointer transition"
                  >
                    <div className="text-[10px] text-sky-200 font-bold">Empty / Open Zones ▾</div>
                    <div className="text-base font-black text-sky-300">{card.emptyZones.length}</div>
                    <div className="text-[10px] text-sky-200/80">Tap to view & pitch</div>
                  </button>
                </div>

                {/* Expandable Empty Zones List */}
                {isOpenEmpty && (
                  <div className="p-3 rounded-xl bg-slate-950 border border-sky-400/30 space-y-2">
                    <div className="font-bold text-sky-300">
                      Vacant / Empty Zones Assigned to {card.telecaller.name} ({card.emptyZones.length}):
                    </div>
                    {card.emptyZones.length === 0 ? (
                      <div className="text-emerald-300">All zones assigned to {card.telecaller.name} currently have active distributors!</div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {card.emptyZones.map((ez) => (
                          <div key={ez.zone.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                <span className="font-mono text-sky-300 mr-1">{ez.zone.id}</span> · {ez.zone.name}
                              </div>
                              <div className="text-[10.5px] text-slate-400 truncate">
                                {ez.zone.districtName} · {formatLakhs(ez.zone.population)} · MOQ {formatIN(ez.zone.targetPackets)} pkts
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onJumpToZoneOnMap(ez)}
                                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer flex items-center gap-1"
                              >
                                <MapPin className="w-3 h-3 text-emerald-400" /> Map
                              </button>
                              <a
                                href={buildWhatsAppPitchUrl(ez.zone)}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold flex items-center gap-1"
                              >
                                <MessageCircle className="w-3 h-3" /> Pitch
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== VIEW C: CURRENT vs EXPIRED DISTRIBUTORS REPORT ====================
  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-white">Current vs Expired / Lapsed Distributors Report</h2>
          <p className="text-slate-400">
            Track active ongoing partnerships separately from expired, lapsed, or removed distributors across India.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const headers = [
                'Record Type',
                'Status',
                'Distributor Firm',
                'Owner',
                'PAN Card',
                'GST Number',
                'Zone ID',
                'Zone Name',
                'District',
                'State',
                'Packets',
                'Start Date',
                'End Date',
                'Days Remaining / Overdue',
                'Managed By (Telecaller)',
                'Reason / Note',
              ];
              const rows: Array<Array<string | number>> = distributorRows.map((r) => [
                r.recordType.toUpperCase(),
                r.statusBadge,
                r.firmName,
                r.ownerName || '',
                r.panNumber || '',
                r.gstNumber || '',
                r.zoneId,
                r.zoneName,
                r.districtName,
                r.stateName,
                r.packets,
                r.startDate,
                r.endDate,
                r.daysDelta,
                r.managedBy,
                r.reasonNote,
              ]);
              downloadFormattedExcel({
                title: `GAZI WELLNESS PVT LTD — DISTRIBUTORS (${expiryTab.toUpperCase()}) REPORT`,
                subtitle: `Generated on ${today} · Active: ${currentDistCount} · Expired / Lapsed: ${expiredDistCount}`,
                sheetName: 'Distributors Report',
                headers,
                rows,
                filename: `gazi-wellness-distributors-${expiryTab}-${today}.xlsx`,
                sumColumnIndices: [10],
              });
            }}
            className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-sky-300" /> Export {expiryTab.toUpperCase()} Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCSVFile(
                [
                  'Record Type',
                  'Status',
                  'Distributor Firm',
                  'Owner',
                  'PAN Card',
                  'GST Number',
                  'Zone ID',
                  'Zone Name',
                  'District',
                  'State',
                  'Packets',
                  'Start Date',
                  'End Date',
                  'Days Remaining / Overdue',
                  'Telecaller',
                  'Reason / Note',
                ],
                distributorRows.map((r) => [
                  r.recordType.toUpperCase(),
                  r.statusBadge,
                  r.firmName,
                  r.ownerName || '',
                  r.panNumber || '',
                  r.gstNumber || '',
                  r.zoneId,
                  r.zoneName,
                  r.districtName,
                  r.stateName,
                  r.packets,
                  r.startDate,
                  r.endDate,
                  r.daysDelta,
                  r.managedBy,
                  r.reasonNote,
                ]),
                `gazi-wellness-distributors-${expiryTab}-${today}.csv`
              )
            }
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-300" /> CSV
          </button>
        </div>
      </div>

      {/* Current vs Expired Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all' as const, label: `All Records (${currentDistCount + expiredDistCount})`, cls: 'bg-white/15 text-white' },
          { key: 'current' as const, label: `Current Active (${currentDistCount})`, cls: 'bg-emerald-500 text-slate-950' },
          { key: 'expired' as const, label: `Expired / Lapsed (${expiredDistCount})`, cls: 'bg-red-500 text-white' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setExpiryTab(t.key)}
            className={`px-3.5 py-2 rounded-xl font-extrabold cursor-pointer transition ${
              expiryTab === t.key ? t.cls : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {renderFilterBar(true)}

      <div className="rounded-2xl bg-slate-900/80 border border-white/10 overflow-hidden">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-slate-950/60 text-[10.5px] text-slate-400 uppercase">
                <th className="py-2.5 px-3">Type / Status</th>
                <th className="py-2.5 px-3">Distributor Firm & ID</th>
                <th className="py-2.5 px-3">Zone & District</th>
                <th className="py-2.5 px-3">Order Window & Pkts</th>
                <th className="py-2.5 px-3">Telecaller</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {distributorRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No distributors matched your filter.
                  </td>
                </tr>
              ) : (
                distributorRows.map((row) => (
                  <tr key={row.key} className="hover:bg-white/5">
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${row.badgeClass}`}>
                        {row.recordType === 'current' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {row.statusBadge}
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5">{row.reasonNote}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-white">{row.firmName}</div>
                      <div className="text-[10.5px] text-slate-400">
                        {row.ownerName ? `${row.ownerName} · ` : ''}
                        {row.panNumber ? `PAN: ${row.panNumber} ` : ''}
                        {row.gstNumber ? `GST: ${row.gstNumber}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-sky-300">{row.zoneId}</div>
                      <div className="text-[10.5px] text-slate-300">{row.zoneName}</div>
                      <div className="text-[10px] text-slate-400">{row.districtName}, {row.stateName}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-emerald-300 flex items-center gap-1">
                        <Package className="w-3 h-3" /> {formatIN(row.packets)} pkts
                      </div>
                      <div className="text-[10.5px] text-slate-300">{row.startDate} → {row.endDate}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-200 font-semibold">{row.managedBy}</td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {row.zoneComputed && (
                          <button
                            type="button"
                            onClick={() => onJumpToZoneOnMap(row.zoneComputed!)}
                            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                          >
                            Map
                          </button>
                        )}
                        {canEdit && row.zoneComputed && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenDistributorModal(
                                row.zoneComputed!,
                                row.recordType === 'current' ? 'reorder' : 'appoint'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                              row.recordType === 'current'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {row.recordType === 'current' ? 'Renew' : 'Re-Appoint'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
