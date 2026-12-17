import React, { useState } from 'react';
import type { DistrictRecord } from '../types';
import {
  formatIN,
  formatLakhs,
  getZoneCountForTargetPop,
  MAX_ZONES_PER_DISTRICT,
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
  const [customTargetPop, setCustomTargetPop] = useState<string>('600000');
  const approxPopPerZone = Math.round(district.population / Math.max(1, zoneCount));
  const rawFromCustom = Math.round(district.population / Math.max(5000, Number(customTargetPop) || 600000));
  const isMicroSplit = district.cities.length > 0 && zoneCount > district.cities.length;
  const isCappedNotice = rawFromCustom > MAX_ZONES_PER_DISTRICT && zoneCount === MAX_ZONES_PER_DISTRICT;

  const applyTargetPop = (popVal: number) => {
    const safePop = Math.max(5000, popVal);
    setCustomTargetPop(String(safePop));
    onChangeZoneCount(getZoneCountForTargetPop(district, safePop));
  };

  return (
    <div className="space-y-2">
      {/* Target Population Slabs (10k to 10L+) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="text-slate-300 font-semibold">Target Pop / Zone (10k–10L+):</span>
          <span className="text-emerald-300 font-mono font-bold">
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
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-900/90 text-slate-200 border-white/15 hover:bg-white/10'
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
            className="w-20 rounded-lg bg-slate-950 border border-white/20 px-2 py-1 text-[10.5px] text-white font-mono"
          />
        </div>
      </div>

      {/* Editable Zone Count (- / number / +) + Action Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-950 rounded-xl p-1 border border-white/15">
          <button
            type="button"
            onClick={() => onChangeZoneCount(Math.max(1, zoneCount - 1))}
            className={`${compact ? 'w-7 h-7 text-sm' : 'w-8 h-8 text-sm'} rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer`}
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
            className="w-12 text-center bg-transparent text-white font-extrabold text-xs focus:outline-none"
          />
          <span className="text-[10.5px] text-slate-400 pr-1">Z</span>
          <button
            type="button"
            onClick={() => onChangeZoneCount(Math.min(MAX_ZONES_PER_DISTRICT, zoneCount + 1))}
            className={`${compact ? 'w-7 h-7 text-sm' : 'w-8 h-8 text-sm'} rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer`}
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={() => onGenerate(Math.max(5000, Number(customTargetPop) || approxPopPerZone), zoneCount)}
          className={
            primaryClassName ||
            'flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 text-slate-950 font-extrabold hover:bg-emerald-400 transition cursor-pointer'
          }
        >
          {primaryLabel || (hasExistingZones ? `Regroup (${zoneCount}Z)` : `Create ${zoneCount} Zones`)}
        </button>
      </div>

      {/* Mode Hint */}
      <div className="text-[10px] leading-snug text-slate-400">
        {isMicroSplit ? (
          <span className="text-sky-300 font-semibold">
            Micro-Split Mode: Large Talukas auto-divide by Pincodes &amp; Villages into {zoneCount} Zones.
            {isCappedNotice ? ` (Max ${MAX_ZONES_PER_DISTRICT} zones/district for smooth map performance)` : ''}
          </span>
        ) : (
          <span>
            Taluka Mode: Keeps all {district.cities.length} Talukas whole. Go above {district.cities.length}Z (or pick 10k–3L) to split into Pincodes/Villages.
          </span>
        )}
      </div>
    </div>
  );
};
