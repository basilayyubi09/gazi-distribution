import { useEffect, useState } from 'react';
import { CityGeo } from '../types';
import { baseCityId, computePolygonCentroid, partitionPolygonVoronoi, splitRingAmongParts } from './zoneLogic';

/**
 * Real Taluka boundaries for every screen that draws zones: map, poster, certificate and Zone Studio.
 * Keep all of them on this file, so that a zone has the same shape everywhere.
 */
type Ring = [number, number][];
type Geometry = { type: 'Polygon' | 'MultiPolygon'; coordinates: any };

const cache = new Map<string, Promise<any[]>>();

export function loadTalukaFeatures(stateSlug: string): Promise<any[]> {
  const cached = cache.get(stateSlug);
  if (cached) return cached;
  const load = fetch(`./data/geo/subdistricts/${stateSlug}.geojson`)
    .then((r) => {
      if (!r.ok) throw new Error(`Taluka map ${r.status}`);
      return r.json();
    })
    .then((geo) => (geo.features || []) as any[]);
  cache.set(stateSlug, load);
  load.catch((err) => {
    cache.delete(stateSlug); // try again next time
    console.error('Failed to load real subdistrict GeoJSON', err);
  });
  return load;
}

/** undefined while loading, [] when the file could not be loaded */
export function useTalukaFeatures(stateSlug: string | undefined): any[] | undefined {
  const [state, setState] = useState<{ slug?: string; features?: any[] }>({});
  useEffect(() => {
    let cancelled = false;
    if (!stateSlug) return;
    loadTalukaFeatures(stateSlug)
      .catch(() => [])
      .then((features) => {
        if (!cancelled) setState({ slug: stateSlug, features });
      });
    return () => {
      cancelled = true;
    };
  }, [stateSlug]);
  return state.slug === stateSlug ? state.features : undefined;
}

export function getOuterRing(geom: Geometry | null | undefined): Ring | null {
  if (!geom) return null;
  if (geom.type === 'Polygon') return geom.coordinates[0] || null;
  let best: Ring | null = null;
  for (const poly of geom.coordinates || []) {
    if (poly[0] && (!best || poly[0].length > best.length)) best = poly[0];
  }
  return best;
}

const normGeoName = (s: string) =>
  String(s || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');

export interface TalukaShapes {
  geomById: Map<string, Geometry>;
  ringById: Map<string, Ring>;
  hasReal: boolean;
}

/** The boundary of each Taluka; parts of one split Taluka each get their own piece of it */
export function shapeTalukas(cities: CityGeo[], features: any[], districtName: string, fallbackRing: Ring): TalukaShapes {
  const byArea = new Map<string, any>();
  const byLgd = new Map<number, any>();
  const byCensus = new Map<string, any>();
  const byDistrictAndName = new Map<string, any>();
  const byName = new Map<string, any>();
  features.forEach((f) => {
    const p = f.properties || {};
    if (p.areaId) {
      byArea.set(String(p.areaId), f);
      return;
    }
    if (p.subdtLgd) byLgd.set(Number(p.subdtLgd), f);
    if (p.sdtcode11 && !byCensus.has(String(p.sdtcode11))) byCensus.set(String(p.sdtcode11), f);
    const dn = normGeoName(p.dtname);
    const sn = normGeoName(p.sdtname);
    if (dn && sn) byDistrictAndName.set(`${dn}::${sn}`, f);
    if (sn && !byName.has(sn)) byName.set(sn, f);
  });
  const find = (c: CityGeo) => {
    // A part of an area is cut from that area
    const area = byArea.get(c.id) || byArea.get(c.id.replace(/-S\d+$/, ''));
    if (area) return area;
    const name = normGeoName(c.name);
    return (
      (c.subdtLgd && byLgd.get(Number(c.subdtLgd))) ||
      (c.sdtcode11 && byCensus.get(String(c.sdtcode11))) ||
      byDistrictAndName.get(`${normGeoName(districtName)}::${name}`) ||
      byName.get(name) ||
      null
    );
  };

  const geomById = new Map<string, Geometry>();
  const ringById = new Map<string, Ring>();
  const partsByGeom = new Map<Geometry, CityGeo[]>();
  cities.forEach((c) => {
    const geom: Geometry | undefined = find(c)?.geometry;
    if (!geom) return;
    geomById.set(c.id, geom);
    const ring = getOuterRing(geom);
    if (ring && ring.length >= 4) ringById.set(c.id, ring);
    if (baseCityId(c.id) !== c.id && !byArea.has(c.id)) partsByGeom.set(geom, [...(partsByGeom.get(geom) || []), c]);
  });
  const hasReal = geomById.size > 0;

  partsByGeom.forEach((parts, geom) => {
    const ring = getOuterRing(geom);
    if (parts.length < 2 || !ring || ring.length < 4) return;
    const pieces = splitRingAmongParts(ring, parts);
    parts.forEach((c, idx) => {
      ringById.set(c.id, pieces[idx]);
      geomById.set(c.id, { type: 'Polygon', coordinates: [pieces[idx]] });
    });
  });

  // Drawn shapes only when the map file has none of these Talukas
  if (!hasReal && cities.length > 0) {
    partitionPolygonVoronoi(
      fallbackRing,
      cities.map((c) => [c.lng, c.lat])
    ).forEach((ring, idx) => {
      if (!ring || ring.length < 4) return;
      ringById.set(cities[idx].id, ring);
      geomById.set(cities[idx].id, { type: 'Polygon', coordinates: [ring] });
    });
  }
  return { geomById, ringById, hasReal };
}

const ringArea = (ring: Ring) =>
  Math.abs(ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0) / 2);

/** Where to write a zone's name: the middle of its largest Taluka nearest to the zone's own middle */
export function zoneLabelPoint(cities: CityGeo[], ringById: Map<string, Ring>): [number, number] | null {
  const shapes = cities
    .map((c) => ringById.get(c.id))
    .filter((r): r is Ring => Boolean(r))
    .map((ring) => ({ area: ringArea(ring), at: computePolygonCentroid(ring) }));
  if (shapes.length === 0) return null;
  const total = shapes.reduce((s, x) => s + x.area, 0) || 1;
  const mid = [0, 1].map((k) => shapes.reduce((s, x) => s + x.at[k] * x.area, 0) / total);
  const distance = (x: { at: [number, number] }) => Math.hypot(x.at[0] - mid[0], x.at[1] - mid[1]);
  return [...shapes].sort((a, b) => distance(a) - distance(b))[0].at;
}
