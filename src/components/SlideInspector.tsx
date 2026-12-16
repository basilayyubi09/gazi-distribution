import React from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  History,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  CityGeo,
  DistrictRecord,
  MapLevel,
  PincodeGeo,
  StateRecord,
  UserRole,
  ZoneComputed,
} from '../types';
import {
  buildWhatsAppPitchUrl,
  buildWhatsAppRenewalUrl,
  formatIN,
  formatLakhs,
  STATUS_COLORS,
  ZONE_VISUAL_PALETTE,
} from '../utils/zoneLogic';

interface SlideInspectorProps {
  open: boolean;
  level: MapLevel;
  role: UserRole;
  selectedState: StateRecord | null;
  selectedDistrict: DistrictRecord | null;
  selectedZone: ZoneComputed | null;
  selectedCity: CityGeo | null;
  selectedPincode: PincodeGeo | null;
  stateDistricts: DistrictRecord[];
  districtZones: ZoneComputed[];
  assignedTelecaller: string;
  onClose: () => void;
  onSelectDistrict: (id: string) => void;
  onSelectZone: (id: string) => void;
  onSelectCity: (id: string) => void;
  onSelectPincode: (code: string) => void;
  onAutoSuggestZones: (district: DistrictRecord, targetPop: number, overrideCount?: number) => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'appoint' | 'reorder') => void;
  onRemoveDistributor: (zoneId: string) => void;
  onOpenPoster: (district: DistrictRecord) => void;
}

export const SlideInspector: React.FC<SlideInspectorProps> = ({
  open,
  level,
  role,
  selectedState,
  selectedDistrict,
  selectedZone,
  selectedCity,
  selectedPincode,
  stateDistricts,
  districtZones,
  assignedTelecaller,
  onClose,
  onSelectDistrict,
  onSelectZone,
  onSelectCity,
  onSelectPincode,
  onAutoSuggestZones,
  onOpenDistributorModal,
  onRemoveDistributor,
  onOpenPoster,
}) => {
  const [zoneCount, setZoneCount] = React.useState(5);
  React.useEffect(() => {
    if (selectedDistrict) {
      setZoneCount(Math.max(1, Math.min(20, Math.round(selectedDistrict.population / 600000))));
    }
  }, [selectedDistrict?.id]);
  if (!open) return null;

  const canEdit = role === 'super_admin' || role === 'admin';

  return (
    <aside
      aria-label="Territory Inspector"
      className="fixed z-30 right-0 left-0 bottom-0 md:left-auto md:right-3 md:top-20 md:bottom-6 md:w-[390px] hud-glass rounded-t-3xl md:rounded-2xl flex flex-col max-h-[70vh] md:max-h-none overflow-hidden transition-all"
    >
      {/* Mobile Drag Handle */}
      <div className="md:hidden flex justify-center pt-2 pb-0.5">
        <span className="w-10 h-1 rounded-full bg-white/25" />
      </div>
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          {selectedZone && (level === 'zone' || level === 'city' || level === 'pincode') ? (
            <>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-emerald-400">{selectedZone.zone.id}</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${STATUS_COLORS[selectedZone.status].badgeClass}`}>
                  {STATUS_COLORS[selectedZone.status].short}
                </span>
              </div>
              <h2 className="text-sm font-bold text-white truncate mt-0.5">{selectedZone.zone.name}</h2>
              <p className="text-xs text-slate-400">
                {selectedZone.zone.districtName}, {selectedZone.zone.stateName}
              </p>
            </>
          ) : selectedDistrict && level === 'district' ? (
            <>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {selectedDistrict.stateName} · District View
              </span>
              <h2 className="text-base font-bold text-white truncate">{selectedDistrict.name} District</h2>
              <p className="text-xs text-slate-400">
                Managed By: <span className="text-slate-200 font-semibold">{assignedTelecaller}</span>
              </p>
            </>
          ) : selectedState ? (
            <>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {selectedState.type} Overview
              </span>
              <h2 className="text-base font-bold text-white truncate">{selectedState.name}</h2>
              <p className="text-xs text-slate-400">
                {selectedState.districtsCount} Districts · {formatIN(selectedState.areaKm2)} km²
              </p>
            </>
          ) : null}
        </div>

        <button
          onClick={onClose}
          aria-label="Close inspector"
          className="p-2 rounded-xl hover:bg-white/10 text-slate-300 transition shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-4 overflow-y-auto thin-scroll space-y-4 flex-1 text-xs">
        {/* ================= STATE LEVEL ================= */}
        {level === 'state' && selectedState && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Population</div>
                <div className="text-sm font-bold text-white mt-0.5">{formatIN(selectedState.population)}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Total Area</div>
                <div className="text-sm font-bold text-white mt-0.5">{formatIN(selectedState.areaKm2)} km²</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-slate-300 font-semibold flex items-center justify-between">
                <span>Districts in {selectedState.name} ({stateDistricts.length})</span>
                <span className="text-[11px] text-slate-400">Tap to fly in 3D</span>
              </div>
              <div className="space-y-1.5">
                {stateDistricts.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => onSelectDistrict(d.id)}
                    className="w-full text-left p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between gap-2 transition"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{d.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatLakhs(d.population)} · {formatIN(d.areaKm2)} km² · {d.pincodesCount} pins
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= DISTRICT LEVEL (Mysuru / Hyderabad Style Summary Table) ================= */}
        {level === 'district' && selectedDistrict && (
          <>
            {/* Top 2 Summary KPI Cards matching Mysuru/Hyderabad Poster */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30">
                <div className="text-[10px] uppercase tracking-wide text-emerald-300 font-semibold">
                  Total Population ({selectedDistrict.name})
                </div>
                <div className="text-sm font-black text-white mt-0.5">
                  {formatIN(selectedDistrict.population)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-sky-950/50 border border-sky-500/30">
                <div className="text-[10px] uppercase tracking-wide text-sky-300 font-semibold">
                  Avg per Distributor
                </div>
                <div className="text-sm font-black text-white mt-0.5">
                  {formatIN(
                    Math.round(
                      selectedDistrict.population /
                        Math.max(1, districtZones.length || Math.round(selectedDistrict.population / 600000))
                    )
                  )}
                </div>
              </div>
            </div>

            {districtZones.length > 0 && (
              <button
                onClick={() => onOpenPoster(selectedDistrict)}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-300" />
                Open Mysuru-Style Map Poster (PNG)
              </button>
            )}

            {/* Simple - / + Zone Builder */}
            {canEdit && (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300">Divide District into Zones</span>
                  <span className="text-[11px] text-slate-300">
                    ~{formatLakhs(Math.round(selectedDistrict.population / Math.max(1, zoneCount)))} / zone
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-900 rounded-xl p-1 border border-white/15">
                    <button
                      type="button"
                      onClick={() => setZoneCount((c) => Math.max(1, c - 1))}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-sm cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-3 font-bold text-white">{zoneCount} Zones</span>
                    <button
                      type="button"
                      onClick={() => setZoneCount((c) => Math.min(20, c + 1))}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-sm cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <button
                    onClick={() => onAutoSuggestZones(selectedDistrict, 600000, zoneCount)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 text-slate-950 font-extrabold hover:bg-emerald-400 transition cursor-pointer"
                  >
                    {districtZones.length > 0 ? 'Update Zones' : 'Create Zones'}
                  </button>
                </div>
              </div>
            )}

            {/* Zone Table: Zone | City/Taluka & Pop | Zone Total */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                <span>Zone</span>
                <span>Cities & Population</span>
                <span>Zone Total</span>
              </div>

              {districtZones.length === 0 ? (
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-slate-400 text-center">
                  Plain District — No zones created yet. {canEdit ? 'Tap Create Zones above or Tap Cities → Zone on map.' : ''}
                </div>
              ) : (
                <div className="space-y-2">
                  {districtZones.map((cz, zIdx) => {
                    const m = STATUS_COLORS[cz.status];
                    const zonePillColor = ZONE_VISUAL_PALETTE[zIdx % ZONE_VISUAL_PALETTE.length];
                    return (
                      <div
                        key={cz.zone.id}
                        className="rounded-xl bg-white/5 border border-white/10 overflow-hidden"
                      >
                        <div className="p-2.5 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onSelectZone(cz.zone.id)}
                                className="px-2 py-0.5 rounded-md text-[10.5px] font-black text-white shadow cursor-pointer hover:opacity-90"
                                style={{ background: zonePillColor }}
                              >
                                ZONE {zIdx + 1}
                              </button>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${m.badgeClass}`}>
                                {cz.zone.distributor ? `${cz.daysLeft}d` : 'AVAILABLE'}
                              </span>
                            </div>

                            {/* Individual Cities & their Population (clickable to open City -> Pincodes!) */}
                            <div className="space-y-0.5">
                              {cz.zone.cities.map((ct) => (
                                <button
                                  type="button"
                                  key={ct.id}
                                  onClick={() => onSelectCity(ct.id)}
                                  className="w-full flex items-center justify-between gap-2 text-left py-0.5 px-1 rounded hover:bg-white/10 transition cursor-pointer"
                                >
                                  <span className="text-[11px] font-semibold text-slate-100 truncate underline decoration-white/25">
                                    {ct.name}
                                  </span>
                                  <span className="text-[11px] font-mono text-slate-300 shrink-0">
                                    {formatIN(ct.population)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Right Zone Total + Distributor */}
                          <button
                            type="button"
                            onClick={() => onSelectZone(cz.zone.id)}
                            className="text-right shrink-0 pl-2 border-l border-white/10 min-w-[82px] cursor-pointer hover:opacity-90"
                          >
                            <div className="text-xs font-black text-white">{formatIN(cz.zone.population)}</div>
                            <div className="text-[10px] font-bold text-emerald-400">{cz.populationSharePct}%</div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[90px] mt-0.5">
                              {cz.zone.distributor ? cz.zone.distributor.firmName : 'Tap Zone'}
                            </div>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Zone-wise Population Share Strip */}
              {districtZones.length > 0 && (
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-300">Zone-wise Population Share</div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {districtZones.map((cz, idx) => (
                      <button
                        type="button"
                        key={cz.zone.id}
                        onClick={() => onSelectZone(cz.zone.id)}
                        className="rounded-lg p-1.5 text-center border border-white/10 bg-slate-900/80 hover:bg-slate-800 cursor-pointer"
                      >
                        <div
                          className="text-[9.5px] font-black text-white rounded px-1 py-0.5"
                          style={{ background: ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length] }}
                        >
                          Z{idx + 1}
                        </div>
                        <div className="text-[11px] font-extrabold text-white mt-0.5">
                          {cz.populationSharePct}%
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ================= ZONE / CITY / PINCODE LEVEL ================= */}
        {(level === 'zone' || level === 'city' || level === 'pincode') && selectedZone && (
          <>
            {/* Key Zone Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Area</div>
                <div className="font-bold text-white mt-0.5">{formatIN(selectedZone.zone.areaKm2)} km²</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Population</div>
                <div className="font-bold text-white mt-0.5">
                  {formatLakhs(selectedZone.zone.population)} ({selectedZone.populationSharePct}%)
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Target MOQ</div>
                <div className="font-bold text-white mt-0.5">{formatIN(selectedZone.zone.targetPackets)} pkts</div>
              </div>
            </div>

            {/* Distributor & Validity Card */}
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  {selectedZone.zone.distributor ? selectedZone.zone.distributor.firmName : 'Zone Available (Vacant)'}
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {selectedZone.zone.managedBy}
                </span>
              </div>

              {selectedZone.zone.distributor && selectedZone.zone.activeOrder ? (
                <>
                  <div className="text-slate-300 flex items-center justify-between">
                    <span>Owner: <b>{selectedZone.zone.distributor.ownerName}</b></span>
                    <a
                      href={`tel:${selectedZone.zone.distributor.phone}`}
                      className="text-emerald-400 hover:underline flex items-center gap-1 font-mono"
                    >
                      <Phone className="w-3 h-3" /> {selectedZone.zone.distributor.phone}
                    </a>
                  </div>

                  {/* Validity Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Package className="w-3.5 h-3.5" /> {formatIN(selectedZone.zone.activeOrder.packets)} packets ordered
                      </span>
                      <span className={`font-bold ${STATUS_COLORS[selectedZone.status].textClass}`}>
                        {selectedZone.daysLeft} / {selectedZone.totalDays} days left
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${selectedZone.remainingPct}%`,
                          background: STATUS_COLORS[selectedZone.status].hex,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Start: {selectedZone.zone.activeOrder.startDate}
                      </span>
                      <span>End: {selectedZone.zone.activeOrder.endDate}</span>
                    </div>
                  </div>

                  {/* 1-Tap WhatsApp Renewal */}
                  <a
                    href={buildWhatsAppRenewalUrl(selectedZone.zone, selectedZone.daysLeft)}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold flex items-center justify-center gap-2 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send WhatsApp Renewal Reminder
                  </a>
                </>
              ) : (
                <a
                  href={buildWhatsAppPitchUrl(selectedZone.zone)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-semibold flex items-center justify-center gap-2 transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  Share Zone Pitch Card on WhatsApp
                </a>
              )}

              {/* Admin / Super Admin CRUD Controls (Hidden for Telecaller!) */}
              {canEdit ? (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() =>
                      onOpenDistributorModal(
                        selectedZone,
                        selectedZone.zone.distributor ? 'reorder' : 'appoint'
                      )
                    }
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    <Plus className="w-4 h-4" />
                    {selectedZone.zone.distributor ? 'Log Reorder / Edit' : 'Appoint Distributor'}
                  </button>
                  {selectedZone.zone.distributor && (
                    <button
                      onClick={() => onRemoveDistributor(selectedZone.zone.id)}
                      aria-label="Remove distributor"
                      className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 bg-white/5 rounded-lg px-2.5 py-1.5 border border-white/10">
                  Telecaller View-Only Mode — Contact Admin to appoint or edit distributors.
                </div>
              )}
            </div>

            {/* Step-by-Step Geography Drill-Down Inside Map */}
            <div className="space-y-2">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                Cities → Pincodes → Villages (Click to Fly on 3D Map)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedZone.zone.cities.map((c) => {
                  const active = selectedCity?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => onSelectCity(c.id)}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                        active
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {c.name} ({c.areaKm2} km²)
                    </button>
                  );
                })}
              </div>

              {selectedCity && (
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{selectedCity.name}</span>
                    <span className="text-slate-400">Pop: {formatIN(selectedCity.population)}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCity.pincodes.map((p) => {
                      const active = selectedPincode?.code === p.code;
                      return (
                        <button
                          key={p.code}
                          onClick={() => onSelectPincode(p.code)}
                          className={`px-2.5 py-1 rounded-lg font-mono font-bold border transition ${
                            active
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900 text-sky-300 border-sky-500/30 hover:bg-sky-500/20'
                          }`}
                        >
                          PIN {p.code} ({p.villageCount || p.villages.length} villages)
                        </button>
                      );
                    })}
                  </div>

                  {selectedPincode && (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="text-slate-400">
                        Key Villages / Areas in <b className="text-white">{selectedPincode.code}</b> (Total ~{selectedPincode.villageCount || selectedPincode.villages.length}):
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedPincode.villages.map((v) => (
                          <span key={v} className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-200 border border-amber-500/30">
                            {v}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Distributor History / Reliability Guard */}
            {selectedZone.zone.history.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-bold text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-amber-400" />
                  Distributor History & Reliability Log
                </div>
                {selectedZone.zone.history.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{h.distributorName}</span>
                      <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                        h.outcome === 'lapsed' ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'
                      }`}>
                        {h.outcome}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {h.startDate} → {h.endDate} · {formatIN(h.totalPackets)} pkts
                    </div>
                    <div className="text-[11px] text-slate-300 flex items-center gap-1">
                      {h.outcome === 'lapsed' ? <AlertTriangle className="w-3 h-3 text-amber-400" /> : <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                      {h.note}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
