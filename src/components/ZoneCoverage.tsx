import React, { useState } from 'react';
import type { CityGeo } from '../types';

const SHORT_ROWS = 3;
const SHORT_PINS = 5;

/** The places of a zone with their pincodes, one per line. Long lists open on demand. */
export const ZoneCoverage: React.FC<{ cities: CityGeo[] }> = ({ cities }) => {
  const [open, setOpen] = useState(false);
  const withPins = cities.filter((c) => c.pincodes.length > 0);
  const withoutPins = cities.filter((c) => c.pincodes.length === 0);
  const rows = open ? withPins : withPins.slice(0, SHORT_ROWS);
  const pinCount = new Set(cities.flatMap((c) => c.pincodes.map((p) => p.code))).size;
  const isLong = withPins.length > SHORT_ROWS || withPins.some((c) => c.pincodes.length > SHORT_PINS);
  return (
    <section className="px-4 sm:px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-semibold text-ink">
          {cities.length} {cities.length === 1 ? 'area' : 'areas'}
          <span className="font-normal text-muted"> · {pinCount} {pinCount === 1 ? 'pincode' : 'pincodes'}</span>
        </h4>
        {isLong && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="py-1 text-brand font-semibold whitespace-nowrap hover:underline cursor-pointer"
          >
            {open ? 'Show less' : 'Show all'}
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {rows.map((c) => (
            <li key={c.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-2.5">
              <span className="font-semibold text-ink break-words">{c.name}</span>
              <span className="text-muted tabular-nums">
                {(open ? c.pincodes : c.pincodes.slice(0, SHORT_PINS)).map((p) => p.code).join(', ')}
                {!open && c.pincodes.length > SHORT_PINS && ` +${c.pincodes.length - SHORT_PINS}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(open || rows.length < SHORT_ROWS || withPins.length <= SHORT_ROWS) && withoutPins.length > 0 && (
        <p className={`text-muted ${rows.length > 0 ? 'pt-2.5 border-t border-line' : 'mt-2'}`}>
          {rows.length > 0 && 'Also: '}
          {withoutPins.map((c) => c.name).join(', ')}
        </p>
      )}
    </section>
  );
};
