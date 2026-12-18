import React from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  FileText,
  History,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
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
  UserAccount,
  UserRole,
  ZoneComputed,
} from '../types';
import {
  buildWhatsAppPitchUrl,
  buildWhatsAppRenewalUrl,
  formatIN,
  formatLakhs,
  getRecommendedZoneCount,
  isCityDuplicateOrCovered,
  STATUS_COLORS,
  ZONE_VISUAL_PALETTE,
} from '../utils/zoneLogic';
import { ZoneDivisionControls } from './ZoneDivisionControls';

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
  telecallers?: UserAccount[];
  onAssignDistrictTelecaller?: (districtId: string, telecaller: UserAccount | null) => void;
  onClose: () => void;
  onSelectDistrict: (id: string) => void;
  onSelectZone: (id: string) => void;
  onSelectCity: (id: string) => void;
  onSelectPincode: (code: string) => void;
  onAutoSuggestZones: (district: DistrictRecord, targetPop: number, overrideCount?: number) => void;
  onCreateZoneFromCities?: (district: DistrictRecord, cities: CityGeo[]) => void;
  onAddCityToZone?: (zoneId: string, city: CityGeo) => void;
  onRemoveCityFromZone?: (zoneId: string, cityId: string) => void;
  onMoveCityBetweenZones?: (city: CityGeo, fromZoneId: string, toZoneId: string) => void;
  onDeleteZone?: (zoneId: string) => void;
  onRenameZone?: (zoneId: string, newName: string) => void;
  onOpenDistributorModal: (zone: ZoneComputed, mode: 'appoint' | 'reorder') => void;
  onRemoveDistributor: (zoneId: string) => void;
  onOpenPoster: (district: DistrictRecord) => void;
  onOpenZoneTerritory?: (zone: ZoneComputed) => void;
  onOpenZoneStudio?: (district: DistrictRecord) => void;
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
  telecallers = [],
  onAssignDistrictTelecaller,
  onClose,
  onSelectDistrict,
  onSelectZone,
  onSelectCity,
  onSelectPincode,
  onAutoSuggestZones,
  onCreateZoneFromCities,
  onAddCityToZone,
  onRemoveCityFromZone,
  onMoveCityBetweenZones,
  onDeleteZone,
  onRenameZone,
  onOpenDistributorModal,
  onRemoveDistributor,
  onOpenPoster,
  onOpenZoneTerritory,
  onOpenZoneStudio,
}) => {
  const [zoneCount, setZoneCount] = React.useState(5);
  const [pickedFreeCityIds, setPickedFreeCityIds] = React.useState<string[]>([]);
  const [editingZoneId, setEditingZoneId] = React.useState<string | null>(null);
  const [draftZoneName, setDraftZoneName] = React.useState('');
  React.useEffect(() => {
    if (selectedDistrict) {
      setZoneCount(getRecommendedZoneCount(selectedDistrict));
      setPickedFreeCityIds([]);
      setEditingZoneId(null);
    }
  }, [selectedDistrict?.id]);
  if (!open) return null;

  const activeZone: ZoneComputed | null =
    selectedZone ||
    (selectedCity
      ? districtZones.find(
          (cz) =>
            cz.zone.cityIds.includes(selectedCity.id) ||
            isCityDuplicateOrCovered(selectedCity, cz.zone.cities)
        ) || null
      : null);

  const canEdit = role === 'super_admin' || role === 'admin';
  const zonedCitiesList = districtZones.flatMap((cz) => cz.zone.cities);
  const freeCities = selectedDistrict
    ? selectedDistrict.cities.filter((c) => !isCityDuplicateOrCovered(c, zonedCitiesList))
    : [];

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
              {editingZoneId === selectedZone.zone.id && onRenameZone ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <input
                    value={draftZoneName}
                    onChange={(e) => setDraftZoneName(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-emerald-400/50 px-2 py-1 text-xs text-white font-bold"
                    placeholder="Zone Name"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onRenameZone(selectedZone.zone.id, draftZoneName);
                      setEditingZoneId(null);
                    }}
                    className="px-2 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingZoneId(null)}
                    className="px-1.5 py-1 rounded-lg bg-white/10 text-slate-300 text-[11px] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <h2 className="text-sm font-bold text-white truncate">{selectedZone.zone.name}</h2>
                  {canEdit && onRenameZone && (
                    <button
                      type="button"
                      title="Rename Zone"
                      onClick={() => {
                        setEditingZoneId(selectedZone.zone.id);
                        setDraftZoneName(selectedZone.zone.name);
                      }}
                      className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-emerald-300 cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              <p className="text-xs text-slate-400">
                {selectedZone.zone.districtName}, {selectedZone.zone.stateName}
              </p>
            </>
          ) : (level === 'city' || level === 'pincode') && selectedCity && !activeZone ? (
            <>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                Open Taluka · Not Zoned Yet
              </span>
              <h2 className="text-base font-bold text-white truncate">{selectedCity.name}</h2>
              <p className="text-xs text-slate-400">
                {selectedDistrict?.name}, {selectedDistrict?.stateName} · {selectedCity.pincodes.length} Pincodes
              </p>
            </>
          ) : selectedDistrict && level === 'district' ? (
            <>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {selectedDistrict.stateName} · District View
              </span>
              <h2 className="text-base font-bold text-white truncate">{selectedDistrict.name} District</h2>
              <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                <span>District Telecaller:</span>
                {canEdit && onAssignDistrictTelecaller && telecallers.length > 0 ? (
                  <select
                    value={assignedTelecaller}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'Unassigned') onAssignDistrictTelecaller(selectedDistrict.id, null);
                      else {
                        const match = telecallers.find((t) => t.name === val) || null;
                        onAssignDistrictTelecaller(selectedDistrict.id, match);
                      }
                    }}
                    className="rounded-lg bg-slate-900 border border-emerald-400/40 px-2 py-0.5 text-[11px] font-bold text-emerald-300 cursor-pointer"
                  >
                    <option value="Unassigned">Unassigned</option>
                    {telecallers.map((t) => (
                      <option key={t.id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-emerald-300 font-bold">{assignedTelecaller}</span>
                )}
              </div>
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
                        {formatLakhs(d.population)} · {formatIN(d.areaKm2)} km² · {d.cities.length} Talukas · {d.pincodesCount} pins
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= DISTRICT LEVEL (Mysuru / Hyderabad Style Summary Table + Precision Zone Manager) ================= */}
        {level === 'district' && selectedDistrict && (
          <>
            {/* Top 3 Summary KPI Cards matching Mysuru/Hyderabad Poster + Area */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="p-2 rounded-xl bg-emerald-950/60 border border-emerald-500/30">
                <div className="text-[9.5px] uppercase tracking-wide text-emerald-300 font-semibold">
                  Pop (2026 Est.)
                </div>
                <div className="text-xs font-black text-white mt-0.5">
                  {formatIN(selectedDistrict.population)}
                </div>
                {selectedDistrict.census2011Population && (
                  <div className="text-[9px] text-emerald-200/80 mt-0.5">
                    C2011: {formatIN(selectedDistrict.census2011Population)}
                  </div>
                )}
              </div>
              <div className="p-2 rounded-xl bg-sky-950/50 border border-sky-500/30">
                <div className="text-[9.5px] uppercase tracking-wide text-sky-300 font-semibold">
                  Area (km²)
                </div>
                <div className="text-xs font-black text-white mt-0.5">
                  {formatIN(selectedDistrict.areaKm2)} km²
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white/5 border border-white/15">
                <div className="text-[9.5px] uppercase tracking-wide text-slate-300 font-semibold">
                  Avg / Zone
                </div>
                <div className="text-xs font-black text-white mt-0.5">
                  {formatLakhs(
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

            {/* Flexible Whole-Taluka OR Target-Population Micro-Zone Builder */}
            {canEdit && (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300">Divide District into Zones</span>
                  <span className="text-[11px] text-slate-300">
                    {selectedDistrict.cities.length} Talukas
                  </span>
                </div>
                <ZoneDivisionControls
                  district={selectedDistrict}
                  zoneCount={zoneCount}
                  onChangeZoneCount={setZoneCount}
                  onGenerate={(targetPop, count) => onAutoSuggestZones(selectedDistrict, targetPop, count)}
                  hasExistingZones={districtZones.length > 0}
                  primaryLabel={districtZones.length > 0 ? `Regroup (${zoneCount}Z)` : `Create ${zoneCount} Zones`}
                />
                {onOpenZoneStudio && (
                  <button
                    type="button"
                    onClick={() => onOpenZoneStudio(selectedDistrict)}
                    className="w-full py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Open Advanced Zone Studio (MOQ, Merge & Custom Cities)
                  </button>
                )}
              </div>
            )}

            {/* All Talukas under this District (Always Visible & Clickable) */}
            {selectedDistrict.cities.length > 0 && (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white text-xs">
                    All Talukas in {selectedDistrict.name} ({selectedDistrict.cities.length})
                  </span>
                  <span className="text-[10px] text-slate-400">Tap any Taluka</span>
                </div>
                <div className="grid grid-cols-1 gap-1 max-h-48 overflow-y-auto thin-scroll">
                  {selectedDistrict.cities.map((taluka) => {
                    const covering = districtZones.find((cz) =>
                      isCityDuplicateOrCovered(taluka, cz.zone.cities)
                    );
                    return (
                      <button
                        type="button"
                        key={taluka.id}
                        onClick={() => onSelectCity(taluka.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-white/10 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-semibold text-white truncate">
                            {taluka.name}
                          </div>
                          <div className="text-[9.5px] text-slate-400 truncate">
                            {formatIN(taluka.population)} pop
                            {taluka.census2011Population ? ` (C11: ${formatLakhs(taluka.census2011Population)})` : ''}
                            {` · ${taluka.areaKm2} km² · ${taluka.pincodes.length} Pins`}
                          </div>
                        </div>
                        {covering ? (
                          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold shrink-0 ${STATUS_COLORS[covering.status].badgeClass}`}>
                            {covering.zone.id.split('-').pop()}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-700 text-slate-200 shrink-0">
                            Open
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Zone Table: Zone | Taluka & Pop | Zone Total */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                <span>Zone</span>
                <span>Talukas & Population</span>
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
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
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
                              <div className="flex items-center gap-0.5 shrink-0">
                                {onOpenZoneTerritory && (
                                  <button
                                    type="button"
                                    title="Allotted Area & Certificate"
                                    onClick={() => onOpenZoneTerritory(cz)}
                                    className="p-1 rounded hover:bg-white/10 text-sky-300 hover:text-sky-200 cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canEdit && onRenameZone && (
                                  <button
                                    type="button"
                                    title="Rename Zone"
                                    onClick={() => {
                                      setEditingZoneId(cz.zone.id);
                                      setDraftZoneName(cz.zone.name);
                                    }}
                                    className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-emerald-300 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                                {canEdit && onDeleteZone && (
                                  <button
                                    type="button"
                                    title="Delete Zone"
                                    onClick={() => onDeleteZone(cz.zone.id)}
                                    className="p-1 rounded hover:bg-red-500/20 text-red-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {editingZoneId === cz.zone.id && onRenameZone ? (
                              <div className="flex items-center gap-1">
                                <input
                                  value={draftZoneName}
                                  onChange={(e) => setDraftZoneName(e.target.value)}
                                  className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-emerald-400/50 px-2 py-1 text-[11px] text-white font-semibold"
                                  placeholder="Enter new Zone Name"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRenameZone(cz.zone.id, draftZoneName);
                                    setEditingZoneId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[10px] cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingZoneId(null)}
                                  className="px-1.5 py-1 rounded-lg bg-white/10 text-slate-300 text-[10px] cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="text-[11px] font-bold text-slate-200 truncate">
                                {cz.zone.name}
                              </div>
                            )}

                            {/* Individual Cities, Pincodes, Area & Population */}
                            <div className="space-y-1">
                              {cz.zone.cities.map((ct) => (
                                <div key={ct.id} className="flex items-center justify-between gap-1.5 py-0.5 px-1 rounded hover:bg-white/10">
                                  <button
                                    type="button"
                                    onClick={() => onSelectCity(ct.id)}
                                    className="flex-1 text-left min-w-0 cursor-pointer"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-semibold text-slate-100 truncate underline decoration-white/25">
                                        {ct.name}
                                      </span>
                                      <span className="text-[10.5px] font-mono text-slate-300 shrink-0">
                                        {formatIN(ct.population)}
                                      </span>
                                    </div>
                                    <div className="text-[9.5px] text-sky-300/85 truncate">
                                      {ct.areaKm2} km² · PIN: {ct.pincodes.map((p) => p.code).join(', ')}
                                    </div>
                                  </button>
                                  {canEdit && onMoveCityBetweenZones && districtZones.length > 1 && cz.zone.cities.length > 1 && (
                                    <select
                                      value=""
                                      title="Move city directly to another zone"
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          onMoveCityBetweenZones(ct, cz.zone.id, e.target.value);
                                        }
                                      }}
                                      className="rounded bg-slate-900 border border-sky-400/35 text-sky-300 text-[9.5px] font-bold px-1 py-0.5 cursor-pointer shrink-0 max-w-[74px]"
                                    >
                                      <option value="">Move ▾</option>
                                      {districtZones
                                        .filter((oz) => oz.zone.id !== cz.zone.id)
                                        .map((oz, oIdx) => (
                                          <option key={oz.zone.id} value={oz.zone.id}>
                                            → {oz.zone.id.split('-').pop() || `Z${oIdx + 1}`}
                                          </option>
                                        ))}
                                    </select>
                                  )}
                                  {canEdit && onRemoveCityFromZone && cz.zone.cities.length > 1 && (
                                    <button
                                      type="button"
                                      title="Remove city from this zone"
                                      onClick={() => onRemoveCityFromZone(cz.zone.id, ct.id)}
                                      className="p-0.5 text-slate-400 hover:text-red-400 cursor-pointer shrink-0"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* Quick + Add Free City to this Zone */}
                            {canEdit && onAddCityToZone && freeCities.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  const city = freeCities.find((x) => x.id === e.target.value);
                                  if (city) onAddCityToZone(cz.zone.id, city);
                                }}
                                className="w-full rounded-lg bg-slate-900/90 border border-white/15 px-2 py-1 text-[10px] text-emerald-300 font-semibold cursor-pointer"
                              >
                                <option value="">+ Add unzoned city to Zone {zIdx + 1}...</option>
                                {freeCities.map((fc) => (
                                  <option key={fc.id} value={fc.id}>
                                    {fc.name} ({formatLakhs(fc.population)} · {fc.areaKm2} km²)
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          {/* Right Zone Total + Area + Distributor */}
                          <button
                            type="button"
                            onClick={() => onSelectZone(cz.zone.id)}
                            className="text-right shrink-0 pl-2 border-l border-white/10 min-w-[82px] cursor-pointer hover:opacity-90"
                          >
                            <div className="text-xs font-black text-white">{formatIN(cz.zone.population)}</div>
                            <div className="text-[10px] font-bold text-emerald-400">{cz.populationSharePct}%</div>
                            <div className="text-[9.5px] text-slate-300">{formatIN(cz.zone.areaKm2)} km²</div>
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

              {/* Free / Unzoned Cities List (Precision Manual Zone Builder!) */}
              {freeCities.length > 0 && (
                <div className="p-3 rounded-xl bg-sky-950/35 border border-sky-400/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sky-300">
                      Unzoned Cities ({freeCities.length})
                    </span>
                    {canEdit && onCreateZoneFromCities && pickedFreeCityIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const chosen = freeCities.filter((c) => pickedFreeCityIds.includes(c.id));
                          if (chosen.length > 0) {
                            onCreateZoneFromCities(selectedDistrict, chosen);
                            setPickedFreeCityIds([]);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[10.5px] cursor-pointer"
                      >
                        + Group {pickedFreeCityIds.length} → New Zone
                      </button>
                    )}
                  </div>
                  <div className="space-y-1 max-h-48 overflow-y-auto thin-scroll">
                    {freeCities.map((fc) => {
                      const checked = pickedFreeCityIds.includes(fc.id);
                      return (
                        <div key={fc.id} className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-900/80 border border-white/10">
                          {canEdit && onCreateZoneFromCities && (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setPickedFreeCityIds((prev) =>
                                  prev.includes(fc.id) ? prev.filter((x) => x !== fc.id) : [...prev, fc.id]
                                )
                              }
                              className="accent-emerald-500 cursor-pointer shrink-0"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectCity(fc.id)}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-white truncate">{fc.name}</span>
                              <span className="font-mono text-slate-300 shrink-0">{formatIN(fc.population)}</span>
                            </div>
                            <div className="text-[9.5px] text-sky-300/85 truncate">
                              {fc.areaKm2} km² · PIN: {fc.pincodes.map((p) => p.code).join(', ')}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ================= OPEN / UNZONED TALUKA LEVEL ================= */}
        {(level === 'city' || level === 'pincode') && selectedCity && !activeZone && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Population (2026 Est.)</div>
                <div className="font-bold text-emerald-300 mt-0.5">{formatIN(selectedCity.population)}</div>
                {selectedCity.census2011Population && (
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Census 2011: {formatIN(selectedCity.census2011Population)}
                  </div>
                )}
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Area</div>
                <div className="font-bold text-white mt-0.5">{formatIN(selectedCity.areaKm2)} km²</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-400/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sky-300">Pincodes & Villages ({selectedCity.pincodes.length})</span>
                <span className="text-[10px] text-slate-400">Tap PIN to zoom</span>
              </div>
              {selectedCity.pincodes.length === 0 ? (
                <div className="text-[11px] text-slate-400">No pincodes mapped yet for this Taluka.</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedCity.pincodes.map((p) => {
                    const active = selectedPincode?.code === p.code;
                    return (
                      <button
                        key={p.code}
                        onClick={() => onSelectPincode(p.code)}
                        className={`px-2.5 py-1 rounded-lg font-mono font-bold border transition cursor-pointer ${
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
              )}

              {selectedPincode && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="text-slate-400">
                    Key Villages / Areas in <b className="text-white">{selectedPincode.code}</b>:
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

            {canEdit && selectedDistrict && onOpenZoneStudio && (
              <button
                type="button"
                onClick={() => onOpenZoneStudio(selectedDistrict)}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Include {selectedCity.name} in a Zone (Zone Studio)
              </button>
            )}
          </div>
        )}

        {/* ================= ZONE / CITY / PINCODE LEVEL ================= */}
        {(level === 'zone' || level === 'city' || level === 'pincode') && activeZone && (
          <>
            {/* Zone Call-Desk Script: Tell caller ALL cities, pincodes, villages & pop handled in this Zone */}
            <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">
                  Allotted Area ({activeZone.zone.cities.length} Cities · {formatIN(activeZone.zone.areaKm2)} km²)
                </div>
                {onOpenZoneTerritory && (
                  <button
                    type="button"
                    onClick={() => onOpenZoneTerritory(activeZone)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[10.5px] flex items-center gap-1 cursor-pointer hover:bg-emerald-400"
                  >
                    <FileText className="w-3 h-3" /> Area Certificate
                  </button>
                )}
              </div>
              <div className="text-xs font-bold text-white leading-snug">
                {selectedCity ? `${selectedCity.name} falls in ` : ''}
                {activeZone.zone.name} ({activeZone.zone.id})
              </div>
              <div className="space-y-1 pt-1 border-t border-white/10">
                {activeZone.zone.cities.map((c) => (
                  <div key={c.id} className="text-[10.5px] text-slate-200 flex items-center justify-between gap-2">
                    <span className="truncate">
                      <b>{c.name}</b> · PIN {c.pincodes.map((p) => p.code).join(', ')}
                    </span>
                    <span className="text-emerald-300 font-mono shrink-0">{formatIN(c.population)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Key Zone Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Area</div>
                <div className="font-bold text-white mt-0.5">{formatIN(activeZone.zone.areaKm2)} km²</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Population</div>
                <div className="font-bold text-white mt-0.5">
                  {formatLakhs(activeZone.zone.population)} ({activeZone.populationSharePct}%)
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Target MOQ</div>
                <div className="font-bold text-white mt-0.5">{formatIN(activeZone.zone.targetPackets)} pkts</div>
              </div>
            </div>

            {/* Distributor & Validity Card */}
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  {activeZone.zone.distributor ? activeZone.zone.distributor.firmName : 'Zone Available (Vacant)'}
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {activeZone.zone.managedBy}
                </span>
              </div>

              {activeZone.zone.distributor && activeZone.zone.activeOrder ? (
                <>
                  <div className="text-slate-300 flex flex-wrap items-center justify-between gap-2">
                    <span>Owner: <b>{activeZone.zone.distributor.ownerName}</b></span>
                    <div className="flex items-center gap-2 font-mono text-[10.5px]">
                      {activeZone.zone.distributor.panNumber && (
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-sky-300">
                          PAN: {activeZone.zone.distributor.panNumber}
                        </span>
                      )}
                      {activeZone.zone.distributor.phone && (
                        <a
                          href={`tel:${activeZone.zone.distributor.phone}`}
                          className="text-emerald-400 hover:underline flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" /> {activeZone.zone.distributor.phone}
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Validity Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Package className="w-3.5 h-3.5" /> {formatIN(activeZone.zone.activeOrder.packets)} packets ordered
                      </span>
                      <span className={`font-bold ${STATUS_COLORS[activeZone.status].textClass}`}>
                        {activeZone.daysLeft} / {activeZone.totalDays} days left
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${activeZone.remainingPct}%`,
                          background: STATUS_COLORS[activeZone.status].hex,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Start: {activeZone.zone.activeOrder.startDate}
                      </span>
                      <span>End: {activeZone.zone.activeOrder.endDate}</span>
                    </div>
                  </div>

                  {/* 1-Tap WhatsApp Renewal */}
                  <a
                    href={buildWhatsAppRenewalUrl(activeZone.zone, activeZone.daysLeft)}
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
                  href={buildWhatsAppPitchUrl(activeZone.zone)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-semibold flex items-center justify-center gap-2 transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  Share Complete Territory on WhatsApp
                </a>
              )}

              {/* Admin / Super Admin CRUD Controls (Hidden for Telecaller!) */}
              {canEdit ? (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() =>
                      onOpenDistributorModal(
                        activeZone,
                        activeZone.zone.distributor ? 'reorder' : 'appoint'
                      )
                    }
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    <Plus className="w-4 h-4" />
                    {activeZone.zone.distributor ? 'Log Reorder / Edit' : 'Appoint Distributor'}
                  </button>
                  {activeZone.zone.distributor && (
                    <button
                      onClick={() => onRemoveDistributor(activeZone.zone.id)}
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
                {activeZone.zone.cities.map((c) => {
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
                      {c.name} ({formatLakhs(c.population)} · {c.areaKm2} km²)
                    </button>
                  );
                })}
              </div>

              {selectedCity && (
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{selectedCity.name}</span>
                    <span className="text-slate-400">
                      Pop: {formatIN(selectedCity.population)}
                      {selectedCity.census2011Population ? ` (C11: ${formatIN(selectedCity.census2011Population)})` : ''}
                    </span>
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
            {activeZone.zone.history.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-bold text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-amber-400" />
                  Distributor History & Reliability Log
                </div>
                {activeZone.zone.history.map((h) => (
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
