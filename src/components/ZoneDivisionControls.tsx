import React, { useState } from 'react';
import type { DistrictRecord } from '../types';
import {
  formatIN,
  formatLakhs,
  getZoneCountForTargetPop,
  MAX_ZONES_PER_DISTRICT,
  DEFAULT_ZONE_TARGET_POP,
  districtPopLabel,
  isJoinedDistrict,
} from '../utils/zoneLogic';

interface ZoneDivisionControlsProps {
  district: DistrictRecord;
  zoneCount: number;
  onChangeZoneCount: (next: number) => void;
  onGenerate: (targetPopPerZone: number, zoneCount: number) => void;
  hasExistingZones?: boolean;
  compact?: boolean;
  primaryLabel?: string;
  primaryClassName?: string;
}

const POP_PRESETS = [
  { label: '10k', value: 10000 },
  { label: '50k', value: 50000 },
  { label: '1L', value: 100000 },
  { label: '3L', value: 300000 },
  { label: '5L', value: 500000 },
  { label: '10L', value: 1000000 },
];

export const ZoneDivisionControls: React.FC<ZoneDivisionControlsProps> = ({
  district,
  zoneCount,
  onChangeZoneCount,
  onGenerate,
  hasExistingZones = false,
  compact = false,
  primaryLabel,
  primaryClassName,
}) => {
  const [customTargetPop, setCustomTargetPop] = useState<string>(String(DEFAULT_ZONE_TARGET_POP));
  const approxPopPerZone = Math.round(district.population / Math.max(1, zoneCount));
  const rawFromCustom = Math.round(district.population / Math.max(5000, Number(customTargetPop) || DEFAULT_ZONE_TARGET_POP));
  const isMicroSplit = district.cities.length > 0 && zoneCount > district.cities.length;
  const isCappedNotice = rawFromCustom > MAX_ZONES_PER_DISTRICT && zoneCount === MAX_ZONES_PER_DISTRICT;

  const applyTargetPop = (popVal: number) => {
    const safePop = Math.max(5000, popVal);
    setCustomTargetPop(String(safePop));
    onChangeZoneCount(getZoneCountForTargetPop(district, safePop));
  };

  if (isJoinedDistrict(district)) {
    return (
      <p className="p-2.5 rounded-md bg-soon-tint border border-soon-line text-xs text-soon">
        {district.name} has too few people for its own zone. {districtPopLabel(district)}: change it there.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {/* Target Population Slabs (10k to 10L+) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted font-semibold">Target Pop / Zone (10k–10L+):</span>
          <span className="text-brand tabular-nums font-semibold">
            ~{approxPopPerZone >= 100000 ? formatLakhs(approxPopPerZone) : formatIN(approxPopPerZone)} / Zone
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {POP_PRESETS.map((p) => {
            const presetCount = getZoneCountForTargetPop(district, p.value);
            const active = zoneCount === presetCount && Number(customTargetPop) === p.value;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => applyTargetPop(p.value)}
                className={`px-2 py-1 rounded-md text-xs font-semibold border cursor-pointer transition ${
                  active
                    ? 'bg-brand text-white border-brand'
                    : 'bg-white text-ink border-line hover:bg-ground'
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <input
            type="number"
            min={5000}
            step={5000}
            value={customTargetPop}
            onChange={(e) => {
              setCustomTargetPop(e.target.value);
              const n = Number(e.target.value);
              if (n >= 5000) {
                onChangeZoneCount(getZoneCountForTargetPop(district, n));
              }
            }}
            title="Custom population per zone"
            placeholder="Custom pop"
            className="w-20 rounded-md bg-white border border-control px-2 py-1 text-xs text-ink tabular-nums"
          />
        </div>
      </div>

      {/* Editable Zone Count (- / number / +) + Action Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-white rounded-md p-1 border border-line">
          <button
            type="button"
            onClick={() => onChangeZoneCount(Math.max(1, zoneCount - 1))}
            className={`${compact ? 'w-7 h-7 text-sm' : 'w-8 h-8 text-sm'} rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer`}
          >
            -
          </button>
          <input
            type="number"
            min={1}
            max={MAX_ZONES_PER_DISTRICT}
            value={zoneCount}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isNaN(v)) {
                onChangeZoneCount(Math.max(1, Math.min(MAX_ZONES_PER_DISTRICT, Math.round(v))));
              }
            }}
            className="w-12 text-center bg-transparent text-ink font-semibold text-xs focus:outline-none"
          />
          <span className="text-xs text-muted pr-1">Z</span>
          <button
            type="button"
            onClick={() => onChangeZoneCount(Math.min(MAX_ZONES_PER_DISTRICT, zoneCount + 1))}
            className={`${compact ? 'w-7 h-7 text-sm' : 'w-8 h-8 text-sm'} rounded-md bg-white hover:bg-ground text-ink font-semibold cursor-pointer`}
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={() => onGenerate(Math.max(5000, Number(customTargetPop) || approxPopPerZone), zoneCount)}
          className={
            primaryClassName ||
            'flex-1 py-2.5 px-3 rounded-md bg-brand text-white font-semibold hover:bg-brand-dark transition cursor-pointer'
          }
        >
          {primaryLabel || (hasExistingZones ? `Regroup (${zoneCount}Z)` : `Create ${zoneCount} Zones`)}
        </button>
      </div>

      {/* Mode Hint */}
      <div className="text-xs leading-snug text-muted">
        {isMicroSplit ? (
          <span className="text-ink font-semibold">
            Small zones: Talukas are divided along their pincodes and villages into {zoneCount} Zones.
            {isCappedNotice ? ` (Max ${MAX_ZONES_PER_DISTRICT} zones/district for smooth map performance)` : ''}
          </span>
        ) : (
          <span>
            Joins neighbouring towns, villages and pincodes into compact Zones of 4–7 lakh people where possible. A Zone never crosses the district.
          </span>
        )}
      </div>
    </div>
  );
};
