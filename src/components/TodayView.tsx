import React, { useMemo, useState } from 'react';
import { MessageCircle, Phone, Plus } from 'lucide-react';
import type { OrderDispatchStatus, OrderRecord, UserRole, ZoneComputed } from '../types';
import {
  buildWhatsAppRenewalUrl,
  formatDay,
  formatIN,
  normalizePhone,
  todayISO,
  validityLabel,
} from '../utils/zoneLogic';

const SHORT_LIST = 10;
const SHORT_ORDERS = 6;

/** One distributor to call. A distributor can hold many zones, but gets one call. */
export interface CallRow {
  key: string;
  /** Zones that need a renewal, the most urgent first */
  zones: ZoneComputed[];
  expired: boolean;
  mine: boolean;
}

/** Expired first (longest ago on top, no order at all last), then the ones that end soonest. */
const urgency = (cz: ZoneComputed): string => {
  if (cz.status !== 'expired') return `2${cz.zone.activeOrder?.endDate || ''}`;
  return cz.zone.activeOrder?.endDate ? `0${cz.zone.activeOrder.endDate}` : '1';
};

export function buildCallList(zones: ZoneComputed[], userName: string): CallRow[] {
  const me = userName.trim().toLowerCase();
  const groups = new Map<string, ZoneComputed[]>();
  for (const cz of zones) {
    const dist = cz.zone.distributor;
    if (!dist || (cz.status !== 'expired' && cz.status !== 'red')) continue;
    const key = normalizePhone(dist.phone || '') || dist.firmName.trim().toLowerCase() || cz.zone.id;
    const list = groups.get(key);
    if (list) list.push(cz);
    else groups.set(key, [cz]);
  }
  return [...groups]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => urgency(a).localeCompare(urgency(b)));
      return {
        key,
        zones: sorted,
        expired: sorted[0].status === 'expired',
        mine: list.some((c) => (c.zone.managedBy || '').trim().toLowerCase() === me),
      };
    })
    .sort((a, b) => urgency(a.zones[0]).localeCompare(urgency(b.zones[0])));
}

/** Confirmed orders that are still running. Old orders carry no status, so the ones that have ended are left out. */
export function buildDispatchList(orders: OrderRecord[], today: string): OrderRecord[] {
  return orders
    .filter((o) => (o.status || 'confirmed') === 'confirmed' && (o.endDate || '').slice(0, 10) >= today)
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
}

interface TodayViewProps {
  role: UserRole;
  currentUserName: string;
  computedZones: ZoneComputed[];
  orders: OrderRecord[];
  onNewOrder: () => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'reorder' | 'profile') => void;
  onOpenZone: (zone: ZoneComputed) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderDispatchStatus) => void;
  onOpenOrders: () => void;
  onOpenDistributors: () => void;
}

const plural = (n: number, one: string, many: string) => `${formatIN(n)} ${n === 1 ? one : many}`;

export const TodayView: React.FC<TodayViewProps> = ({
  role,
  currentUserName,
  computedZones,
  orders,
  onNewOrder,
  onOpenDistributorModal,
  onOpenZone,
  onUpdateOrderStatus,
  onOpenOrders,
  onOpenDistributors,
}) => {
  const canEdit = role !== 'telecaller';
  const today = todayISO();
  const [allOrders, setAllOrders] = useState(false);

  const calls = useMemo(() => buildCallList(computedZones, currentUserName), [computedZones, currentUserName]);
  const own = canEdit ? calls : calls.filter((c) => c.mine);
  const others = canEdit ? [] : calls.filter((c) => !c.mine);
  const noDistributors = useMemo(() => !computedZones.some((c) => c.zone.distributor), [computedZones]);
  const openZones = useMemo(() => {
    const me = currentUserName.trim().toLowerCase();
    return computedZones.filter(
      (c) => c.status === 'available' && (canEdit || (c.zone.managedBy || '').trim().toLowerCase() === me)
    ).length;
  }, [computedZones, canEdit, currentUserName]);
  const expired = own.filter((c) => c.expired).length;
  const ending = own.length - expired;

  const zoneById = useMemo(() => new Map(computedZones.map((c) => [c.zone.id, c.zone])), [computedZones]);
  const ownOrders = useMemo(() => {
    if (canEdit) return orders;
    const me = currentUserName.trim().toLowerCase();
    return orders.filter((o) => (o.managedBy || zoneById.get(o.zoneId)?.managedBy || '').trim().toLowerCase() === me);
  }, [orders, zoneById, canEdit, currentUserName]);
  const dispatch = useMemo(() => buildDispatchList(ownOrders, today), [ownOrders, today]);
  const month = useMemo(() => {
    const list = ownOrders.filter(
      (o) => (o.startDate || '').slice(0, 7) === today.slice(0, 7) && o.status !== 'cancelled'
    );
    return { count: list.length, packets: list.reduce((s, o) => s + (Number(o.packets) || 0), 0) };
  }, [ownOrders, today]);

  const now = new Date(`${today}T12:00:00`);
  const dateText = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const monthName = now.toLocaleDateString('en-IN', { month: 'long' });
  const summary = [
    expired > 0 && `${formatIN(expired)} ${expired === 1 ? 'has' : 'have'} expired`,
    ending > 0 && `${formatIN(ending)} ${ending === 1 ? 'ends' : 'end'} soon`,
  ]
    .filter(Boolean)
    .join(' and ');

  return (
    <div className="w-full h-full overflow-y-auto thin-scroll bg-ground pt-20 pb-10 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">
              {own.length > 0
                ? plural(own.length, 'distributor to call', 'distributors to call')
                : noDistributors
                  ? 'No distributors yet'
                  : canEdit
                  ? 'Nobody to call today'
                  : 'Nobody to call in your zones'}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {dateText}.{summary && ` ${summary}.`}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onNewOrder}
              className="px-5 py-3 rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New order
            </button>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_20rem] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            {noDistributors ? (
              <div className="rounded-md bg-white border border-line px-4 sm:px-5 py-6">
                <p className="text-sm text-ink">
                  {plural(openZones, 'zone is', 'zones are')} open{canEdit ? '' : ' in your name'}. When a distributor’s order
                  is about to end, the call shows up here.
                </p>
                <button
                  type="button"
                  onClick={onOpenDistributors}
                  className="mt-4 min-h-11 px-4 rounded-md border border-control bg-white hover:bg-ground text-ink text-xs font-semibold cursor-pointer"
                >
                  See open zones
                </button>
              </div>
            ) : (
            <CallList
              rows={own}
              canEdit={canEdit}
              emptyText={
                canEdit
                  ? 'No distributor has expired or is about to end.'
                  : 'No distributor in your zones has expired or is about to end.'
              }
              onOpenDistributorModal={onOpenDistributorModal}
              onOpenZone={onOpenZone}
            />
            )}
            {others.length > 0 && (
              <section aria-label="Zones of other telecallers">
                <h2 className="mb-3 text-base font-semibold text-ink">
                  Other telecallers’ zones <span className="font-normal text-muted">· {formatIN(others.length)}</span>
                </h2>
                <CallList
                  rows={others}
                  canEdit={canEdit}
                  emptyText=""
                  onOpenDistributorModal={onOpenDistributorModal}
                  onOpenZone={onOpenZone}
                />
              </section>
            )}
          </div>

          <div className="space-y-6">
            <section className="rounded-md bg-white border border-line">
              <h2 className="px-4 sm:px-5 py-4 text-base font-semibold text-ink border-b border-line">
                {dispatch.length > 0 ? plural(dispatch.length, 'order to dispatch', 'orders to dispatch') : 'No order to dispatch'}
              </h2>
              {dispatch.length > 0 && (
                <ul className="divide-y divide-line">
                  {(allOrders ? dispatch : dispatch.slice(0, SHORT_ORDERS)).map((o) => (
                    <li key={o.id} className="px-4 sm:px-5 py-4">
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-sm font-semibold text-ink break-words min-w-0">{o.distributorName}</span>
                        <span className="text-sm text-ink tabular-nums whitespace-nowrap">{formatIN(o.packets)} packets</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-4 text-xs text-muted">
                        <span>
                          {[o.districtName || zoneById.get(o.zoneId)?.districtName, `ordered ${formatDay(o.startDate)}`].filter(Boolean).join(' · ')}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onUpdateOrderStatus(o.id, 'dispatched')}
                            className="py-2 -my-2 text-brand font-semibold whitespace-nowrap hover:underline cursor-pointer"
                          >
                            Mark sent
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className={`flex items-center gap-5 px-4 sm:px-5 text-xs ${dispatch.length > 0 ? 'border-t border-line' : ''}`}>
                {dispatch.length > SHORT_ORDERS && (
                  <button
                    type="button"
                    aria-expanded={allOrders}
                    onClick={() => setAllOrders((v) => !v)}
                    className="py-3.5 text-brand font-semibold hover:underline cursor-pointer"
                  >
                    {allOrders ? 'Show less' : `Show all ${formatIN(dispatch.length)}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="py-3.5 text-brand font-semibold hover:underline cursor-pointer"
                >
                  Open orders
                </button>
              </div>
            </section>

            <section className="rounded-md bg-tint border border-tint-line px-4 sm:px-5 py-5">
              <h2 className="text-sm text-ink">{canEdit ? `${monthName} so far` : `Your ${monthName} so far`}</h2>
              <div className="mt-1 text-2xl font-semibold text-ink tabular-nums">{formatIN(month.packets)}</div>
              <div className="text-xs text-muted">packets in {plural(month.count, 'order', 'orders')}</div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

const CallList: React.FC<{
  rows: CallRow[];
  canEdit: boolean;
  emptyText: string;
  onOpenDistributorModal: TodayViewProps['onOpenDistributorModal'];
  onOpenZone: TodayViewProps['onOpenZone'];
}> = ({ rows, canEdit, emptyText, onOpenDistributorModal, onOpenZone }) => {
  const [all, setAll] = useState(false);
  if (rows.length === 0) {
    return <p className="rounded-md bg-white border border-line px-4 sm:px-5 py-6 text-sm text-muted">{emptyText}</p>;
  }
  return (
    <div className="rounded-md bg-white border border-line overflow-hidden">
      <ul className="divide-y divide-line">
        {(all ? rows : rows.slice(0, SHORT_LIST)).map((row) => {
          const cz = row.zones[0];
          const dist = cz.zone.distributor!;
          const phone = normalizePhone(dist.phone || '');
          const end = cz.zone.activeOrder?.endDate;
          return (
            <li
              key={row.key}
              data-call={row.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_17.5rem] gap-x-5 gap-y-3 px-4 sm:px-5 py-4 md:items-center"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink break-words">{dist.firmName}</div>
                <button
                  type="button"
                  onClick={() => onOpenZone(cz)}
                  title="Open this zone on the map"
                  className="mt-0.5 text-left text-xs text-muted hover:text-ink hover:underline cursor-pointer"
                >
                  {cz.zone.name}, {cz.zone.districtName}
                </button>
                {row.zones.length > 1 && (
                  <div className="mt-0.5 text-xs text-ink">
                    and {plural(row.zones.length - 1, 'more zone', 'more zones')} to renew
                  </div>
                )}
              </div>
              <div className="col-start-1 md:col-start-auto min-w-0 text-xs">
                <div className={`text-sm font-semibold ${row.expired ? 'text-expired' : 'text-soon'}`}>{validityLabel(cz)}</div>
                <div className="mt-0.5 text-muted">
                  {[
                    end && formatDay(end),
                    cz.zone.activeOrder && `${formatIN(cz.zone.activeOrder.packets)} packets`,
                    canEdit && (cz.zone.managedBy === 'Unassigned' ? 'no telecaller' : cz.zone.managedBy),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <div className="col-start-2 row-start-1 row-span-2 md:col-start-3 md:row-span-1 grid grid-cols-[auto_1fr] md:flex md:flex-row-reverse gap-2 content-start text-xs">
                {phone ? (
                  <a
                    href={`tel:${phone.length === 10 ? `+91${phone}` : phone}`}
                    aria-label={`Call ${dist.firmName}`}
                    className="col-span-2 min-h-11 px-4 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold flex items-center justify-center gap-2 tabular-nums whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="md:hidden">Call</span>
                    <span className="hidden md:inline">{phone.length === 10 ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone}</span>
                  </a>
                ) : canEdit ? (
                  <button
                    type="button"
                    onClick={() => onOpenDistributorModal(cz, 'profile')}
                    className="col-span-2 min-h-11 px-3 rounded-md border border-control bg-white hover:bg-ground text-ink font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Add number
                  </button>
                ) : (
                  <span className="col-span-2 self-center text-muted">No number</span>
                )}
                {phone && (
                  <a
                    href={buildWhatsAppRenewalUrl(cz.zone, cz.daysLeft)}
                    target="_blank"
                    rel="noreferrer"
                    title="WhatsApp"
                    aria-label={`WhatsApp ${dist.firmName}`}
                    className={`min-h-11 min-w-11 rounded-md border border-control bg-white hover:bg-ground flex items-center justify-center ${canEdit ? '' : 'col-span-2'}`}
                  >
                    <MessageCircle className="w-5 h-5 text-brand" />
                  </a>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onOpenDistributorModal(cz, 'reorder')}
                    className={`min-h-11 px-3 rounded-md border border-control bg-white hover:bg-ground text-ink font-semibold cursor-pointer ${phone ? '' : 'col-span-2'}`}
                  >
                    Renew
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > SHORT_LIST && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((v) => !v)}
          className="w-full py-4 border-t border-line text-xs text-brand font-semibold hover:bg-ground cursor-pointer"
        >
          {all ? 'Show less' : `Show all ${formatIN(rows.length)}`}
        </button>
      )}
    </div>
  );
};
