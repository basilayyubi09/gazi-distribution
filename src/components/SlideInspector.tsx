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
  Scissors,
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
  baseCityId,
  districtPopLabel,
  getRecommendedZoneCount,
  isJoinedDistrict,
  isCityDuplicateOrCovered,
  STATUS_COLORS,
  validityLabel,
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
  onSplitCityIntoZones?: (district: DistrictRecord, city: CityGeo, parts: number) => void;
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
  onSplitCityIntoZones,
}) => {
  const [zoneCount, setZoneCount] = React.useState(5);
  const [citySplitParts, setCitySplitParts] = React.useState(3);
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
      className="fixed z-30 right-0 left-0 bottom-0 md:left-auto md:right-3 md:top-[104px] md:bottom-6 md:w-[390px] panel rounded-t-md md:rounded-md flex flex-col max-h-[70vh] md:max-h-none overflow-hidden transition-all"
    >
      {/* Mobile Drag Handle */}
      <div className="md:hidden flex justify-center pt-2 pb-0.5">
        <span className="w-10 h-1 rounded-full bg-ground" />
      </div>
      {/* Header */}
      <div className="px-4 py-3 border-b border-line flex items-start justify-between gap-3">
        <div className="min-w-0">
          {selectedZone && (level === 'zone' || level === 'city' || level === 'pincode') ? (
            <>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-xs font-semibold text-brand">{selectedZone.zone.id}</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${STATUS_COLORS[selectedZone.status].badgeClass}`}>
                  {STATUS_COLORS[selectedZone.status].short}
                </span>
              </div>
              {editingZoneId === selectedZone.zone.id && onRenameZone ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <input
                    value={draftZoneName}
                    onChange={(e) => setDraftZoneName(e.target.value)}
                    className="flex-1 min-w-0 rounded-md bg-white border border-tint-line px-2 py-1 text-xs text-ink font-semibold"
                    placeholder="Zone Name"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onRenameZone(selectedZone.zone.id, draftZoneName);
                      setEditingZoneId(null);
                    }}
                    className="px-2 py-1 rounded-md bg-brand text-white font-semibold text-xs cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingZoneId(null)}
                    className="px-1.5 py-1 rounded-md bg-ground text-muted text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <h2 className="text-sm font-semibold text-ink truncate">{selectedZone.zone.name}</h2>
                  {canEdit && onRenameZone && (
                    <button
                      type="button"
                      title="Rename Zone"
                      onClick={() => {
                        setEditingZoneId(selectedZone.zone.id);
                        setDraftZoneName(selectedZone.zone.name);
                      }}
                      className="p-1 rounded hover:bg-ground text-muted hover:text-brand-dark cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              <p className="text-xs text-muted">
                {selectedZone.zone.districtName}, {selectedZone.zone.stateName}
              </p>
            </>
          ) : (level === 'city' || level === 'pincode') && selectedCity && !activeZone ? (
            <>
              <span className="text-xs font-semibold text-ink">
                Open Taluka · Not Zoned Yet
              </span>
              <h2 className="text-base font-semibold text-ink truncate">{selectedCity.name}</h2>
              <p className="text-xs text-muted">
                {selectedDistrict?.name}, {selectedDistrict?.stateName} · {selectedCity.pincodes.length} Pincodes
              </p>
            </>
          ) : selectedDistrict && level === 'district' ? (
            <>
              <span className="text-xs font-semibold text-brand">
                {selectedDistrict.stateName} · District View
              </span>
              <h2 className="text-base font-semibold text-ink truncate">{selectedDistrict.name} District</h2>
              <div className="text-xs text-muted flex items-center gap-1.5 flex-wrap">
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
                    className="rounded-md bg-white border border-tint-line px-2 py-0.5 text-xs font-semibold text-brand cursor-pointer"
                  >
                    <option value="Unassigned">Unassigned</option>
                    {telecallers.map((t) => (
                      <option key={t.id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-brand font-semibold">{assignedTelecaller}</span>
                )}
              </div>
            </>
          ) : selectedState ? (
            <>
              <span className="text-xs font-semibold text-brand">
                {selectedState.type} Overview
              </span>
              <h2 className="text-base font-semibold text-ink truncate">{selectedState.name}</h2>
              <p className="text-xs text-muted">
                {selectedState.districtsCount} Districts · {formatIN(selectedState.areaKm2)} km²
              </p>
            </>
          ) : null}
        </div>

        <button
          onClick={onClose}
          aria-label="Close inspector"
          className="p-2 rounded-md hover:bg-ground text-muted transition shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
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
              <div className="p-3 rounded-md bg-white border border-line">
                <div className="text-muted">Population</div>
                <div className="text-sm font-semibold text-ink mt-0.5">{formatIN(selectedState.population)}</div>
              </div>
              <div className="p-3 rounded-md bg-white border border-line">
                <div className="text-muted">Total Area</div>
                <div className="text-sm font-semibold text-ink mt-0.5">{formatIN(selectedState.areaKm2)} km²</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-muted font-semibold flex items-center justify-between">
                <span>Districts in {selectedState.name} ({stateDistricts.length})</span>
                <span className="text-xs text-muted">Tap to open</span>
              </div>
              <div className="space-y-1.5">
                {stateDistricts.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => onSelectDistrict(d.id)}
                    className="w-full text-left p-2.5 rounded-md bg-white hover:bg-ground border border-control flex items-center justify-between gap-2 transition"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">{d.name}</div>
                      <div className="text-xs text-muted">
                        {isJoinedDistrict(d)
                          ? districtPopLabel(d)
                          : `${formatLakhs(d.population)} · ${formatIN(d.areaKm2)} km² · ${d.cities.length} Talukas · ${d.pincodesCount} pins`}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-brand shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= DISTRICT LEVEL (Mysuru / Hyderabad Style Summary Table + Precision Zone Manager) ================= */}
        {level === 'district' && selectedDistrict?.sharedWith && (
          <div className="p-2.5 rounded-md bg-soon-tint border border-soon-line text-xs text-soon">
            {selectedDistrict.cities.length === 0
              ? `${selectedDistrict.name} has too few people for its own zone. All its Talukas are in the zones of:`
              : `Some Talukas of ${selectedDistrict.name} are in the zones of:`}
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {selectedDistrict.sharedWith.map((name) => {
                const host = stateDistricts.find((d) => d.name === name);
                return (
                  <button
                    key={name}
                    onClick={() => host && onSelectDistrict(host.id)}
                    className="px-2 py-1 rounded-md bg-ground border border-line font-semibold"
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {level === 'district' && selectedDistrict && !(selectedDistrict.sharedWith && selectedDistrict.cities.length === 0) && (
          <>
            {/* Top 3 Summary KPI Cards matching Mysuru/Hyderabad Poster + Area */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="p-2 rounded-md bg-tint border border-tint-line">
                <div className="text-xs text-brand font-semibold">
                  Pop (2026 Est.)
                </div>
                <div className="text-xs font-semibold text-ink mt-0.5">
                  {formatIN(selectedDistrict.population)}
                </div>
                {selectedDistrict.census2011Population && (
                  <div className="text-xs text-brand mt-0.5">
                    C2011: {formatIN(selectedDistrict.census2011Population)}
                  </div>
                )}
              </div>
              <div className="p-2 rounded-md bg-ground border border-line">
                <div className="text-xs text-ink font-semibold">
                  Area (km²)
                </div>
                <div className="text-xs font-semibold text-ink mt-0.5">
                  {formatIN(selectedDistrict.areaKm2)} km²
                </div>
              </div>
              <div className="p-2 rounded-md bg-white border border-line">
                <div className="text-xs text-muted font-semibold">
                  Avg / Zone
                </div>
                <div className="text-xs font-semibold text-ink mt-0.5">
                  {formatLakhs(
                    Math.round(
                      selectedDistrict.population /
                        Math.max(1, districtZones.length || getRecommendedZoneCount(selectedDistrict))
                    )
                  )}
                </div>
              </div>
            </div>

            {districtZones.length > 0 && (
              <button
                onClick={() => onOpenPoster(selectedDistrict)}
                className="w-full py-2.5 px-3 rounded-md bg-tint hover:bg-tint-line border border-tint-line text-brand font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                Open Mysuru-Style Map Poster (PNG)
              </button>
            )}

            {/* Flexible Whole-Taluka OR Target-Population Micro-Zone Builder */}
            {canEdit && (
              <div className="p-3 rounded-md bg-white border border-line space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-brand">Divide District into Zones</span>
                  <span className="text-xs text-muted">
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
                    className="w-full py-2 px-3 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    Open Advanced Zone Studio (MOQ, Merge & Custom Cities)
                  </button>
                )}
              </div>
            )}

            {/* All Talukas under this District (Always Visible & Clickable) */}
            {selectedDistrict.cities.length > 0 && (
              <div className="p-3 rounded-md bg-white border border-line space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink text-xs">
                    All Talukas in {selectedDistrict.name} ({selectedDistrict.cities.length})
                  </span>
                  <span className="text-xs text-muted">Tap any Taluka</span>
                </div>
                <div className="grid grid-cols-1 gap-1 max-h-48 overflow-y-auto thin-scroll">
                  {selectedDistrict.cities.map((taluka) => {
                    // A big Taluka can lie in more than one zone
                    const covers = districtZones.filter((cz) => isCityDuplicateOrCovered(taluka, cz.zone.cities));
                    const covering = covers[0];
                    return (
                      <button
                        type="button"
                        key={taluka.id}
                        onClick={() => onSelectCity(taluka.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-md bg-white hover:bg-ground border border-line flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">
                            {taluka.name}
                          </div>
                          <div className="text-xs text-muted truncate">
                            {formatIN(taluka.population)} pop
                            {taluka.census2011Population ? ` (C11: ${formatLakhs(taluka.census2011Population)})` : ''}
                            {` · ${taluka.areaKm2} km² · ${taluka.pincodes.length} Pins`}
                          </div>
                        </div>
                        {covering ? (
                          <span className={`px-1.5 py-0.5 rounded text-xs font-semibold shrink-0 ${STATUS_COLORS[covering.status].badgeClass}`}>
                            {covering.zone.id.split('-').pop()}
                            {covers.length > 1 ? ` +${covers.length - 1}` : ''}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-ground text-ink shrink-0">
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
              <div className="flex items-center justify-between text-xs font-semibold text-muted px-1">
                <span>Zone</span>
                <span>Talukas & Population</span>
                <span>Zone Total</span>
              </div>

              {districtZones.length === 0 ? (
                <div className="p-4 rounded-md bg-white border border-line text-muted text-center">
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
                        className="rounded-md bg-white border border-line overflow-hidden"
                      >
                        <div className="p-2.5 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onSelectZone(cz.zone.id)}
                                  className="px-2 py-0.5 rounded-md text-xs font-semibold text-ink cursor-pointer hover:opacity-90"
                                  style={{ background: zonePillColor }}
                                >
                                  ZONE {zIdx + 1}
                                </button>
                                <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${m.badgeClass}`}>
                                  {cz.zone.distributor ? validityLabel(cz) : 'AVAILABLE'}
                                </span>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {onOpenZoneTerritory && (
                                  <button
                                    type="button"
                                    title="Allotted Area & Certificate"
                                    onClick={() => onOpenZoneTerritory(cz)}
                                    className="p-1 rounded hover:bg-ground text-ink hover:text-ink cursor-pointer"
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
                                    className="p-1 rounded hover:bg-ground text-muted hover:text-brand-dark cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                                {canEdit && onDeleteZone && (
                                  <button
                                    type="button"
                                    title="Delete Zone"
                                    onClick={() => onDeleteZone(cz.zone.id)}
                                    className="p-1 rounded hover:bg-expired-tint text-expired cursor-pointer"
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
                                  className="flex-1 min-w-0 rounded-md bg-white border border-tint-line px-2 py-1 text-xs text-ink font-semibold"
                                  placeholder="Enter new Zone Name"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRenameZone(cz.zone.id, draftZoneName);
                                    setEditingZoneId(null);
                                  }}
                                  className="px-2 py-1 rounded-md bg-brand text-white font-semibold text-xs cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingZoneId(null)}
                                  className="px-1.5 py-1 rounded-md bg-ground text-muted text-xs cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="text-xs font-semibold text-ink truncate">
                                {cz.zone.name}
                              </div>
                            )}

                            {/* Individual Cities, Pincodes, Area & Population */}
                            <div className="space-y-1">
                              {cz.zone.cities.map((ct) => (
                                <div key={ct.id} className="flex items-center justify-between gap-1.5 py-0.5 px-1 rounded hover:bg-ground">
                                  <button
                                    type="button"
                                    onClick={() => onSelectCity(ct.id)}
                                    className="flex-1 text-left min-w-0 cursor-pointer"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-ink truncate underline decoration-white/25">
                                        {ct.name}
                                      </span>
                                      <span className="text-xs tabular-nums text-muted shrink-0">
                                        {formatIN(ct.population)}
                                      </span>
                                    </div>
                                    <div className="text-xs text-ink truncate">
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
                                      className="rounded bg-white border border-control text-ink text-xs font-semibold px-1 py-0.5 cursor-pointer shrink-0 max-w-[74px]"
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
                                      className="p-0.5 text-muted hover:text-expired cursor-pointer shrink-0"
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
                                className="w-full rounded-md bg-white border border-control px-2 py-1 text-xs text-brand font-semibold cursor-pointer"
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
                            className="text-right shrink-0 pl-2 border-l border-line min-w-[82px] cursor-pointer hover:opacity-90"
                          >
                            <div className="text-xs font-semibold text-ink">{formatIN(cz.zone.population)}</div>
                            <div className="text-xs font-semibold text-brand">{cz.populationSharePct}%</div>
                            <div className="text-xs text-muted">{formatIN(cz.zone.areaKm2)} km²</div>
                            <div className="text-xs text-muted truncate max-w-[90px] mt-0.5">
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
                <div className="p-2.5 rounded-md bg-white border border-line space-y-1.5">
                  <div className="text-xs font-semibold text-muted">Zone-wise Population Share</div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {districtZones.map((cz, idx) => (
                      <button
                        type="button"
                        key={cz.zone.id}
                        onClick={() => onSelectZone(cz.zone.id)}
                        className="rounded-md p-1.5 text-center border border-line bg-white hover:bg-ground cursor-pointer"
                      >
                        <div
                          className="text-xs font-semibold text-ink rounded px-1 py-0.5"
                          style={{ background: ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length] }}
                        >
                          Z{idx + 1}
                        </div>
                        <div className="text-xs font-semibold text-ink mt-0.5">
                          {cz.populationSharePct}%
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Free / Unzoned Cities List (Precision Manual Zone Builder!) */}
              {freeCities.length > 0 && (
                <div className="p-3 rounded-md bg-ground border border-line space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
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
                        className="px-2.5 py-1 rounded-md bg-brand text-white font-semibold text-xs cursor-pointer"
                      >
                        + Group {pickedFreeCityIds.length} → New Zone
                      </button>
                    )}
                  </div>
                  <div className="space-y-1 max-h-48 overflow-y-auto thin-scroll">
                    {freeCities.map((fc) => {
                      const checked = pickedFreeCityIds.includes(fc.id);
                      return (
                        <div key={fc.id} className="flex items-center justify-between gap-2 p-1.5 rounded-md bg-white border border-line">
                          {canEdit && onCreateZoneFromCities && (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setPickedFreeCityIds((prev) =>
                                  prev.includes(fc.id) ? prev.filter((x) => x !== fc.id) : [...prev, fc.id]
                                )
                              }
                              className="accent-brand cursor-pointer shrink-0"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectCity(fc.id)}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink truncate">{fc.name}</span>
                              <span className="tabular-nums text-muted shrink-0">{formatIN(fc.population)}</span>
                            </div>
                            <div className="text-xs text-ink truncate">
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
              <div className="p-2.5 rounded-md bg-white border border-line">
                <div className="text-muted">Population (2026 Est.)</div>
                <div className="font-semibold text-brand mt-0.5">{formatIN(selectedCity.population)}</div>
                {selectedCity.census2011Population && (
                  <div className="text-xs text-muted mt-0.5">
                    Census 2011: {formatIN(selectedCity.census2011Population)}
                  </div>
                )}
              </div>
              <div className="p-2.5 rounded-md bg-white border border-line">
                <div className="text-muted">Area</div>
                <div className="font-semibold text-ink mt-0.5">{formatIN(selectedCity.areaKm2)} km²</div>
              </div>
            </div>

            <div className="p-3 rounded-md bg-ground border border-line space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">Pincodes & Villages ({selectedCity.pincodes.length})</span>
                <span className="text-xs text-muted">Tap PIN to zoom</span>
              </div>
              {selectedCity.pincodes.length === 0 ? (
                <div className="text-xs text-muted">No pincodes mapped yet for this Taluka.</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedCity.pincodes.map((p) => {
                    const active = selectedPincode?.code === p.code;
                    return (
                      <button
                        key={p.code}
                        onClick={() => onSelectPincode(p.code)}
                        className={`px-2.5 py-1 rounded-md tabular-nums font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-brand text-white border-line'
                            : 'bg-white text-ink border-line hover:bg-ground'
                        }`}
                      >
                        PIN {p.code} ({p.villageCount || p.villages.length} villages)
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedPincode && (
                <div className="pt-2 border-t border-line space-y-1.5">
                  <div className="text-muted">
                    Key Villages / Areas in <b className="text-ink">{selectedPincode.code}</b>:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {selectedPincode.villages.map((v) => (
                      <span key={v} className="px-2 py-0.5 rounded-md bg-ground text-ink border border-line">
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {canEdit && selectedDistrict && onSplitCityIntoZones && (
              <div className="p-3 rounded-md bg-ground border border-line space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink text-xs flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5" /> Split {selectedCity.name} into Zones
                  </span>
                  <span className="text-xs text-ink tabular-nums">
                    {selectedCity.pincodes.length} Pins
                  </span>
                </div>
                <div className="text-xs text-muted">
                  Divide <b className="text-ink">{selectedCity.name}</b> ({formatLakhs(selectedCity.population)} · {formatIN(selectedCity.areaKm2)} km²) into multiple zones so separate distributors can cover each area.
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCitySplitParts(n)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer transition ${
                        citySplitParts === n
                          ? 'bg-brand text-white border-line'
                          : 'bg-white text-ink border-line hover:bg-ground'
                      }`}
                    >
                      {n}Z
                    </button>
                  ))}
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={citySplitParts}
                    onChange={(e) => setCitySplitParts(Math.max(2, Math.min(24, Number(e.target.value) || 2)))}
                    className="w-14 rounded-md bg-white border border-control px-2 py-1 text-xs font-semibold text-ink text-center"
                    aria-label="Custom zone count"
                  />
                </div>
                <div className="text-xs text-brand font-semibold">
                  Approx per zone: ~{formatLakhs(Math.round(selectedCity.population / citySplitParts))} pop · ~{formatIN(Math.max(1, Math.round(selectedCity.areaKm2 / citySplitParts)))} km²
                  {selectedCity.pincodes.length > 0 ? ` · ~${Math.max(1, Math.round(selectedCity.pincodes.length / citySplitParts))} PIN/zone` : ''}
                </div>
                <button
                  type="button"
                  onClick={() => onSplitCityIntoZones(selectedDistrict, selectedCity, citySplitParts)}
                  className="w-full py-2.5 px-3 rounded-md bg-white hover:bg-ground text-ink font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-control"
                >
                  <Scissors className="w-4 h-4" />
                  Split {selectedCity.name} into {citySplitParts} Zones
                </button>
              </div>
            )}

            {canEdit && selectedDistrict && onOpenZoneStudio && (
              <button
                type="button"
                onClick={() => onOpenZoneStudio(selectedDistrict)}
                className="w-full py-2.5 px-3 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Include {selectedCity.name} in a Zone (Zone Studio)
              </button>
            )}
          </div>
        )}

        {/* ================= ZONE / CITY / PINCODE LEVEL ================= */}
        {(level === 'zone' || level === 'city' || level === 'pincode') && activeZone && (
          <>
            {/* Zone Call-Desk Script: Tell caller ALL cities, pincodes, villages & pop handled in this Zone */}
            <div className="p-3 rounded-md bg-tint border border-tint-line space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-brand">
                  Allotted Area ({activeZone.zone.cities.length} Cities · {formatIN(activeZone.zone.areaKm2)} km²)
                </div>
                {onOpenZoneTerritory && (
                  <button
                    type="button"
                    onClick={() => onOpenZoneTerritory(activeZone)}
                    className="px-2.5 py-1 rounded-md bg-brand text-white font-semibold text-xs flex items-center gap-1 cursor-pointer hover:bg-brand-dark"
                  >
                    <FileText className="w-3 h-3" /> Area Certificate
                  </button>
                )}
              </div>
              <div className="text-xs font-semibold text-ink leading-snug">
                {selectedCity ? `${selectedCity.name} falls in ` : ''}
                {activeZone.zone.name} ({activeZone.zone.id})
              </div>
              <div className="space-y-1 pt-1 border-t border-line">
                {activeZone.zone.cities.map((c) => (
                  <div key={c.id} className="text-xs text-ink flex items-center justify-between gap-2">
                    <span className="truncate">
                      <b>{c.name}</b> · PIN {c.pincodes.map((p) => p.code).join(', ')}
                    </span>
                    <span className="text-brand tabular-nums shrink-0">{formatIN(c.population)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Key Zone Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-md bg-white border border-line">
                <div className="text-muted">Area</div>
                <div className="font-semibold text-ink mt-0.5">{formatIN(activeZone.zone.areaKm2)} km²</div>
              </div>
              <div className="p-2.5 rounded-md bg-white border border-line">
                <div className="text-muted">Population</div>
                <div className="font-semibold text-ink mt-0.5">
                  {formatLakhs(activeZone.zone.population)} ({activeZone.populationSharePct}%)
                </div>
              </div>
              <div className="p-2.5 rounded-md bg-white border border-line">
                <div className="text-muted">Target MOQ</div>
                <div className="font-semibold text-ink mt-0.5">{formatIN(activeZone.zone.targetPackets)} pkts</div>
              </div>
            </div>

            {/* Distributor & Validity Card */}
            <div className="p-3.5 rounded-md bg-white border border-line space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-brand" />
                  {activeZone.zone.distributor ? activeZone.zone.distributor.firmName : 'Zone Available (Vacant)'}
                </span>
                <span className="text-xs text-muted flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-brand" />
                  {activeZone.zone.managedBy}
                </span>
              </div>

              {activeZone.zone.distributor && activeZone.zone.activeOrder ? (
                <>
                  <div className="text-muted flex flex-wrap items-center justify-between gap-2">
                    <span>Owner: <b>{activeZone.zone.distributor.ownerName}</b></span>
                    <div className="flex items-center gap-2 tabular-nums text-xs">
                      {activeZone.zone.distributor.panNumber && (
                        <span className="px-1.5 py-0.5 rounded bg-ground text-ink">
                          PAN: {activeZone.zone.distributor.panNumber}
                        </span>
                      )}
                      {activeZone.zone.distributor.phone && (
                        <a
                          href={`tel:${activeZone.zone.distributor.phone}`}
                          className="text-brand hover:underline flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" /> {activeZone.zone.distributor.phone}
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Validity Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted flex items-center gap-1">
                        <Package className="w-3.5 h-3.5" /> {formatIN(activeZone.zone.activeOrder.packets)} packets ordered
                      </span>
                      <span className={`font-semibold ${STATUS_COLORS[activeZone.status].textClass}`}>
                        {activeZone.status === 'expired'
                          ? validityLabel(activeZone)
                          : `${activeZone.daysLeft} / ${activeZone.totalDays} days left`}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-ground overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${activeZone.remainingPct}%`,
                          background: STATUS_COLORS[activeZone.status].hex,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-muted">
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
                    className="w-full py-2 px-3 rounded-md bg-tint hover:bg-tint-line border border-tint-line text-brand font-semibold flex items-center justify-center gap-2 transition"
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
                  className="w-full py-2 px-3 rounded-md bg-white hover:bg-ground border border-control text-ink font-semibold flex items-center justify-center gap-2 transition"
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
                    className="flex-1 py-2 px-3 rounded-md bg-brand hover:bg-brand-dark text-white font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Plus className="w-4 h-4" />
                    {activeZone.zone.distributor ? 'Log Reorder / Edit' : 'Appoint Distributor'}
                  </button>
                  {activeZone.zone.distributor && (
                    <button
                      onClick={() => onRemoveDistributor(activeZone.zone.id)}
                      aria-label="Remove distributor"
                      className="p-2 rounded-md bg-expired-tint hover:bg-expired-tint border border-expired-line text-expired transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-xs text-muted bg-white rounded-md px-2.5 py-1.5 border border-line">
                  Telecaller View-Only Mode — Contact Admin to appoint or edit distributors.
                </div>
              )}
            </div>

            {/* Step-by-Step Geography Drill-Down Inside Map */}
            <div className="space-y-2">
              <div className="font-semibold text-ink flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-brand" />
                Cities → Pincodes → Villages (Click to Fly on the map)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeZone.zone.cities.map((c) => {
                  const active = selectedCity?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => onSelectCity(c.id)}
                      className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold transition ${
                        active
                          ? 'bg-brand text-white border-brand'
                          : 'bg-white text-ink border-control hover:bg-ground'
                      }`}
                    >
                      {c.name} ({formatLakhs(c.population)} · {c.areaKm2} km²)
                    </button>
                  );
                })}
              </div>

              {selectedCity && (
                <div className="p-3 rounded-md bg-white border border-line space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">{selectedCity.name}</span>
                    <span className="text-muted">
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
                          className={`px-2.5 py-1 rounded-md tabular-nums font-semibold border transition ${
                            active
                              ? 'bg-brand text-white border-line'
                              : 'bg-white text-ink border-line hover:bg-ground'
                          }`}
                        >
                          PIN {p.code} ({p.villageCount || p.villages.length} villages)
                        </button>
                      );
                    })}
                  </div>

                  {selectedPincode && (
                    <div className="pt-2 border-t border-line space-y-1.5">
                      <div className="text-muted">
                        Key Villages / Areas in <b className="text-ink">{selectedPincode.code}</b> (Total ~{selectedPincode.villageCount || selectedPincode.villages.length}):
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedPincode.villages.map((v) => (
                          <span key={v} className="px-2 py-0.5 rounded-md bg-ground text-ink border border-line">
                            {v}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {canEdit && selectedDistrict && onSplitCityIntoZones && baseCityId(selectedCity.id) === selectedCity.id && (
                    <div className="pt-2.5 border-t border-line space-y-2">
                      {activeZone.zone.distributor ? (
                        <div className="text-xs text-ink">
                          Active distributor ({activeZone.zone.distributor.firmName}) protects this zone. Remove distributor first if you want to split <b>{selectedCity.name}</b>.
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink flex items-center gap-1">
                              <Scissors className="w-3.5 h-3.5" /> Split {selectedCity.name} into Zones
                            </span>
                            <div className="flex items-center gap-1">
                              {[2, 3, 4, 5].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => setCitySplitParts(n)}
                                  className={`px-2 py-0.5 rounded-md text-xs font-semibold border cursor-pointer ${
                                    citySplitParts === n
                                      ? 'bg-brand text-white border-line'
                                      : 'bg-white text-muted border-line'
                                  }`}
                                >
                                  {n}Z
                                </button>
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSplitCityIntoZones(selectedDistrict, selectedCity, citySplitParts)}
                            className="w-full py-2 px-3 rounded-md bg-white hover:bg-ground text-ink font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-control"
                          >
                            <Scissors className="w-3.5 h-3.5" /> Split {selectedCity.name} into {citySplitParts} Sub-Zones
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Distributor History / Reliability Guard */}
            {activeZone.zone.history.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-muted flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-ink" />
                  Distributor History & Reliability Log
                </div>
                {activeZone.zone.history.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-md bg-white border border-line space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">{h.distributorName}</span>
                      <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                        h.outcome === 'lapsed' ? 'bg-expired-tint text-expired' : 'bg-tint text-brand'
                      }`}>
                        {h.outcome}
                      </span>
                    </div>
                    <div className="text-xs text-muted">
                      {h.startDate} → {h.endDate} · {formatIN(h.totalPackets)} pkts
                    </div>
                    <div className="text-xs text-muted flex items-center gap-1">
                      {h.outcome === 'lapsed' ? <AlertTriangle className="w-3 h-3 text-soon" /> : <CheckCircle2 className="w-3 h-3 text-brand" />}
                      {h.note}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {(level === 'state' || level === 'district') && (
          <p className="pt-3 border-t border-line text-xs leading-snug text-muted">
            Area lines inside big Talukas are estimates, except in Mumbai, Ahmedabad, Bengaluru, Chennai, Hyderabad and Kolkata,
            where they follow pincodes. Sources:{' '}
            <a className="underline" href="https://www.worldpop.org" target="_blank" rel="noreferrer">WorldPop</a> (CC BY 4.0),{' '}
            <a className="underline" href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a> (CC BY 4.0),{' '}
            <a className="underline" href="https://github.com/datameet" target="_blank" rel="noreferrer">DataMeet</a> pincode
            boundaries (CC BY-SA 2.5 IN), changed for this app.
          </p>
        )}
      </div>
    </aside>
  );
};
