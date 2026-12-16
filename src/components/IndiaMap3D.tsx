import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type {
  CityGeo,
  DistrictAssignment,
  DistrictRecord,
  MapLevel,
  MapTheme,
  PincodeGeo,
  StateRecord,
  ZoneComputed,
  ZoneStatus,
} from '../types';
import {
  computeDistrictVoronoiPolygons,
  computePolygonCentroid,
  formatIN,
  formatLakhs,
  STATUS_COLORS,
} from '../utils/zoneLogic';

interface IndiaMap3DProps {
  theme: MapTheme;
  level: MapLevel;
  states: StateRecord[];
  districts: DistrictRecord[];
  assignments: DistrictAssignment[];
  computedZones: ZoneComputed[];
  selectedState: StateRecord | null;
  selectedDistrict: DistrictRecord | null;
  selectedZone: ZoneComputed | null;
  selectedCity: CityGeo | null;
  selectedPincode: PincodeGeo | null;
  filterStatus: ZoneStatus | 'all';
  whitespaceMode: boolean;
  myAssignedOnly: boolean;
  currentUserName: string;
  cityBuilderMode: boolean;
  selectedBuilderCityIds: string[];
  onToggleBuilderCity: (cityId: string) => void;
  onSelectState: (stateId: string) => void;
  onSelectDistrict: (districtId: string) => void;
  onSelectZone: (zoneId: string) => void;
  onSelectCity: (cityId: string) => void;
  onSelectPincode: (code: string) => void;
}

// Distinct vibrant state fill colors (inspired by the Mysuru reference infographic!)
const STATE_FILL_PALETTE = [
  '#7c3aed', // Violet
  '#16a34a', // Emerald Green
  '#ea580c', // Vivid Orange
  '#0284c7', // Royal Blue
  '#ca8a04', // Golden Amber
  '#db2777', // Rose Pink
  '#0d9488', // Deep Teal
  '#4f46e5', // Indigo
  '#65a30d', // Lime Green
  '#dc2626', // Crimson
  '#9333ea', // Purple
  '#0891b2', // Cyan
];

function getDistinctStateColor(stateId: string): string {
  let hash = 0;
  for (let i = 0; i < stateId.length; i++) {
    hash = (hash * 37 + stateId.charCodeAt(i)) >>> 0;
  }
  return STATE_FILL_PALETTE[hash % STATE_FILL_PALETTE.length];
}

function getRasterStyle(theme: MapTheme): maplibregl.StyleSpecification {
  const tiles: Record<MapTheme, string[]> = {
    satellite: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    ],
    dark: [
      'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
      'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
    ],
    terrain: [
      'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
      'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
    ],
  };

  return {
    version: 8,
    name: `gazi-${theme}`,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      basemap: {
        type: 'raster',
        tiles: tiles[theme],
        tileSize: 256,
      },
    },
    layers: [
      {
        id: 'basemap-layer',
        type: 'raster',
        source: 'basemap',
        paint: {
          'raster-brightness-max': theme === 'satellite' ? 0.78 : 1,
          'raster-saturation': theme === 'satellite' ? -0.2 : 0,
          'raster-contrast': theme === 'satellite' ? 0.08 : 0,
        },
      },
    ],
  };
}

const INDIA_FIT_BOUNDS: [[number, number], [number, number]] = [
  [67.5, 6.2],
  [97.8, 37.5],
];

function getResponsivePadding(): { top: number; bottom: number; left: number; right: number } {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  return isMobile
    ? { top: 68, bottom: 72, left: 8, right: 8 }
    : { top: 96, bottom: 84, left: 48, right: 48 };
}

export const IndiaMap3D: React.FC<IndiaMap3DProps> = ({
  theme,
  level,
  states,
  districts,
  assignments,
  computedZones,
  selectedState,
  selectedDistrict,
  selectedZone,
  selectedCity,
  selectedPincode,
  filterStatus,
  whitespaceMode,
  myAssignedOnly,
  currentUserName,
  cityBuilderMode,
  selectedBuilderCityIds,
  onToggleBuilderCity,
  onSelectState,
  onSelectDistrict,
  onSelectZone,
  onSelectCity,
  onSelectPincode,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const overviewGeoRef = useRef<any>(null);
  const stateGeoCacheRef = useRef<Record<string, any>>({});
  const [mapReady, setMapReady] = useState(false);

  const callbacksRef = useRef({
    onSelectState,
    onSelectDistrict,
    onSelectZone,
    onSelectCity,
    onSelectPincode,
    onToggleBuilderCity,
  });
  callbacksRef.current = {
    onSelectState,
    onSelectDistrict,
    onSelectZone,
    onSelectCity,
    onSelectPincode,
    onToggleBuilderCity,
  };

  const { districtStatusMap, stateStatusMap, assignedMap } = useMemo(() => {
    const dZones = new Map<string, ZoneComputed[]>();
    computedZones.forEach((cz) => {
      if (myAssignedOnly && cz.zone.managedBy.toLowerCase() !== currentUserName.toLowerCase()) return;
      const arr = dZones.get(cz.zone.districtId) || [];
      arr.push(cz);
      dZones.set(cz.zone.districtId, arr);
    });

    const aMap = new Map<string, string>();
    assignments.forEach((a) => aMap.set(a.districtId, a.telecallerName));

    const dStatus = new Map<string, ZoneStatus>();
    const sBuckets = new Map<string, Set<ZoneStatus>>();

    districts.forEach((d) => {
      const list = dZones.get(d.id) || [];
      let status: ZoneStatus = 'plain';
      if (list.length > 0) {
        if (filterStatus !== 'all') {
          status = list.some((z) => z.status === filterStatus) ? filterStatus : 'plain';
        } else if (list.some((z) => z.status === 'red')) {
          status = 'red';
        } else if (list.some((z) => z.status === 'orange')) {
          status = 'orange';
        } else if (list.some((z) => z.status === 'green')) {
          status = 'green';
        } else {
          status = 'available';
        }
      }
      dStatus.set(d.id, status);
      if (!sBuckets.has(d.stateId)) sBuckets.set(d.stateId, new Set());
      if (status !== 'plain') sBuckets.get(d.stateId)!.add(status);
    });

    const sStatus = new Map<string, ZoneStatus>();
    states.forEach((s) => {
      const set = sBuckets.get(s.id);
      if (!set || set.size === 0) sStatus.set(s.id, 'plain');
      else if (set.has('red')) sStatus.set(s.id, 'red');
      else if (set.has('orange')) sStatus.set(s.id, 'orange');
      else if (set.has('green')) sStatus.set(s.id, 'green');
      else sStatus.set(s.id, 'available');
    });

    return { districtStatusMap: dStatus, stateStatusMap: sStatus, assignedMap: aMap };
  }, [computedZones, districts, states, assignments, filterStatus, myAssignedOnly, currentUserName]);

  const clearMarkers = () => {
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getRasterStyle(theme),
      bounds: INDIA_FIT_BOUNDS,
      fitBoundsOptions: { padding: getResponsivePadding() },
      minZoom: 1.5,
      maxZoom: 16,
      pitch: 14,
      bearing: 0,
      maxPitch: 68,
      dragPan: true,
      scrollZoom: true,
      doubleClickZoom: true,
      touchZoomRotate: true,
      dragRotate: true,
      touchPitch: true,
      attributionControl: false,
    });

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(containerRef.current);

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('load', async () => {
      if (!overviewGeoRef.current) {
        try {
          const res = await fetch('./data/geo/india_overview.geojson');
          overviewGeoRef.current = await res.json();
        } catch (err) {
          console.error('Failed to load india_overview.geojson', err);
        }
      }

      ['india-fill', 'state-labels-layer'].forEach((layer) => {
        map.on('mousemove', layer, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layer, () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('click', layer, (e) => {
          const stId = e.features?.[0]?.properties?.stateId;
          if (stId) callbacksRef.current.onSelectState(String(stId));
        });
      });

      ['dist-fill', 'dist-labels-layer'].forEach((layer) => {
        map.on('mousemove', layer, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layer, () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('click', layer, (e) => {
          const dId = e.features?.[0]?.properties?.districtId;
          if (dId) callbacksRef.current.onSelectDistrict(String(dId));
        });
      });

      map.on('click', 'zone-fill', (e) => {
        const zId = e.features?.[0]?.properties?.zoneId;
        if (zId) callbacksRef.current.onSelectZone(String(zId));
      });
      map.on('mousemove', 'zone-fill', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'zone-fill', () => {
        map.getCanvas().style.cursor = '';
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      ro.disconnect();
      clearMarkers();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('basemap') as maplibregl.RasterTileSource | undefined;
    const nextStyle = getRasterStyle(theme);
    const nextTiles = (nextStyle.sources.basemap as any).tiles;
    if (src && typeof (src as any).setTiles === 'function') {
      (src as any).setTiles(nextTiles);
    } else {
      map.setStyle(nextStyle);
    }
  }, [theme, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    let cancelled = false;

    const renderLayers = async () => {
      clearMarkers();

      const layerIds = [
        'india-fill',
        'india-district-line',
        'india-state-border',
        'state-labels-layer',
        'dist-fill',
        'dist-line',
        'dist-labels-layer',
        'zone-fill',
        'zone-line',
      ];
      layerIds.forEach((id) => {
        if (map.getLayer(id)) map.removeLayer(id);
      });
      ['india-src', 'state-labels-src', 'dist-src', 'dist-labels-src', 'zone-src'].forEach((id) => {
        if (map.getSource(id)) map.removeSource(id);
      });

      const pad = getResponsivePadding();

      // ================= LEVEL 1: INDIA MAP (EACH STATE IN DISTINCT VIBRANT COLOR + WHITE BORDERS) =================
      if (level === 'india' && overviewGeoRef.current) {
        const stateLookupByName = new Map(states.map((s) => [s.name.toLowerCase(), s]));
        const distLookupByKey = new Map(
          districts.map((d) => [`${d.stateName.toLowerCase()}::${d.name.toLowerCase()}`, d])
        );

        const enrichedFeatures = overviewGeoRef.current.features.map((f: any) => {
          const stName = String(f.properties.st_nm || '');
          const dtName = String(f.properties.district || '');
          const stObj = stateLookupByName.get(stName.toLowerCase());
          const dtObj = distLookupByKey.get(`${stName.toLowerCase()}::${dtName.toLowerCase()}`);

          const dStatus: ZoneStatus = dtObj ? districtStatusMap.get(dtObj.id) || 'plain' : 'plain';
          const sStatus: ZoneStatus = stObj ? stateStatusMap.get(stObj.id) || 'plain' : 'plain';
          const stateColor = getDistinctStateColor(stObj?.id || stName);
          const isHighPopWhitespace =
            whitespaceMode && dtObj && dStatus === 'plain' && dtObj.population >= 1500000;

          // If filtering by a status (e.g. Red), highlight matching districts; otherwise show vibrant State Colors!
          const fillColor =
            filterStatus !== 'all'
              ? dStatus === filterStatus
                ? STATUS_COLORS[filterStatus].hex
                : '#1e293b'
              : isHighPopWhitespace
                ? '#facc15'
                : stateColor;

          const opacity =
            filterStatus !== 'all'
              ? dStatus === filterStatus
                ? 0.85
                : 0.18
              : sStatus !== 'plain'
                ? 0.72
                : 0.56;

          return {
            ...f,
            properties: {
              ...f.properties,
              stateId: stObj?.id || '',
              fillColor,
              fillOpacity: opacity,
            },
          };
        });

        if (cancelled) return;

        map.addSource('india-src', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: enrichedFeatures },
        });

        map.addLayer({
          id: 'india-fill',
          type: 'fill',
          source: 'india-src',
          paint: {
            'fill-color': ['get', 'fillColor'],
            'fill-opacity': ['get', 'fillOpacity'],
          },
        });

        // Subtle inner lines + Crisp White State Borders (like the reference image)
        map.addLayer({
          id: 'india-state-border',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': 'rgba(255,255,255,0.6)',
            'line-width': 1.1,
          },
        });

        const stateLabelFeatures = states.map((s) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: s.center },
          properties: {
            stateId: s.id,
            label: `${s.name}\n${formatLakhs(s.population)} · ${formatIN(s.areaKm2)} km²`,
          },
        }));

        map.addSource('state-labels-src', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: stateLabelFeatures as any },
        });

        map.addLayer({
          id: 'state-labels-layer',
          type: 'symbol',
          source: 'state-labels-src',
          layout: {
            'text-field': ['get', 'label'],
            'text-size': 10.5,
            'text-font': ['Open Sans Semibold'],
            'text-allow-overlap': false,
            'text-padding': 4,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': 'rgba(2, 6, 23, 0.92)',
            'text-halo-width': 1.8,
          },
        });

        map.fitBounds(INDIA_FIT_BOUNDS, { padding: pad, pitch: 18, bearing: 0, duration: 900 });
        return;
      }

      let selectedDistrictRing: [number, number][] | undefined;

      // ================= LEVEL 2: STATE MAP (DISTRICTS COLORED BY STATUS + WHITE BORDERS) =================
      if (selectedState) {
        const slug = (selectedState as any).slug;
        let stateGeo = stateGeoCacheRef.current[slug];
        if (!stateGeo) {
          try {
            const res = await fetch(`./data/geo/states/${slug}.geojson`);
            stateGeo = await res.json();
            stateGeoCacheRef.current[slug] = stateGeo;
          } catch (err) {
            console.error('Failed to load state GeoJSON', err);
          }
        }
        if (cancelled || !stateGeo) return;

        const stateDistricts = districts.filter((d) => d.stateId === selectedState.id);
        const byGeoName = new Map(stateDistricts.map((d) => [d.name.toLowerCase(), d]));

        const featuresToShow =
          level === 'state'
            ? stateGeo.features
            : stateGeo.features.filter((f: any) => {
                const dName = String(f.properties.district || f.properties.dt_nm || '');
                const dObj = byGeoName.get(dName.toLowerCase());
                return selectedDistrict && dObj?.id === selectedDistrict.id;
              });

        if (level !== 'state' && featuresToShow[0]?.geometry) {
          const g = featuresToShow[0].geometry;
          if (g.type === 'Polygon') {
            selectedDistrictRing = g.coordinates[0];
          } else if (g.type === 'MultiPolygon') {
            selectedDistrictRing = g.coordinates.reduce(
              (best: any[], poly: any[]) => (poly[0].length > best.length ? poly[0] : best),
              g.coordinates[0][0]
            );
          }
        }

        const distFeatures = featuresToShow.map((f: any) => {
          const dName = String(f.properties.district || f.properties.dt_nm || '');
          const dObj = byGeoName.get(dName.toLowerCase());
          const status: ZoneStatus = dObj ? districtStatusMap.get(dObj.id) || 'plain' : 'plain';
          const isWhitespace = whitespaceMode && dObj && status === 'plain' && dObj.population >= 1500000;

          // District colors strictly represent status (Green / Orange / Red / Available Blue / Plain Slate)
          const fillColor = isWhitespace ? '#eab308' : STATUS_COLORS[status].hex;

          return {
            ...f,
            properties: {
              ...f.properties,
              districtId: dObj?.id || '',
              districtName: dObj?.name || dName,
              fillColor,
              opacity:
                level === 'state'
                  ? filterStatus !== 'all'
                    ? status === filterStatus
                      ? 0.82
                      : 0.14
                    : status === 'plain'
                      ? isWhitespace
                        ? 0.55
                        : 0.36
                      : 0.78
                  : level === 'district' && !(selectedDistrict && computedZones.some((cz) => cz.zone.districtId === selectedDistrict.id))
                    ? 0.36
                    : 0.14,
            },
          };
        });

        map.addSource('dist-src', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: distFeatures },
        });

        map.addLayer({
          id: 'dist-fill',
          type: 'fill',
          source: 'dist-src',
          paint: {
            'fill-color': ['get', 'fillColor'],
            'fill-opacity': ['get', 'opacity'],
          },
        });

        // Crisp white borders like the Mysuru reference map!
        map.addLayer({
          id: 'dist-line',
          type: 'line',
          source: 'dist-src',
          paint: {
            'line-color': '#ffffff',
            'line-width': level === 'state' ? 2.0 : 2.8,
            'line-opacity': 0.92,
          },
        });

        if (level === 'state') {
          const distLabels = stateDistricts.map((d) => {
            const mgr = assignedMap.get(d.id) || d.managedBy || 'Unassigned';
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: d.center },
              properties: {
                districtId: d.id,
                label: `${d.name}\n${formatLakhs(d.population)} · ${formatIN(d.areaKm2)} km²${mgr !== 'Unassigned' ? `\nBy ${mgr.split(' ')[0]}` : ''}`,
              },
            };
          });

          map.addSource('dist-labels-src', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: distLabels as any },
          });

          map.addLayer({
            id: 'dist-labels-layer',
            type: 'symbol',
            source: 'dist-labels-src',
            layout: {
              'text-field': ['get', 'label'],
              'text-size': 10,
              'text-font': ['Open Sans Semibold'],
              'text-allow-overlap': false,
              'text-padding': 4,
            },
            paint: {
              'text-color': '#ffffff',
              'text-halo-color': 'rgba(2, 6, 23, 0.95)',
              'text-halo-width': 1.8,
            },
          });

          const sb = (selectedState as any).bbox;
          if (sb) {
            map.fitBounds([[sb[0], sb[1]], [sb[2], sb[3]]], { padding: pad, pitch: 26, bearing: 0, duration: 900 });
          } else {
            map.flyTo({ center: selectedState.center, zoom: selectedState.zoom, pitch: 26, duration: 900 });
          }
          return;
        }
      }

      // ================= LEVEL 3+: DISTRICT ZONES -> CITIES -> PINCODES -> VILLAGES =================
      if (selectedDistrict) {
        const distZones = computedZones.filter(
          (cz) =>
            cz.zone.districtId === selectedDistrict.id &&
            (!myAssignedOnly || cz.zone.managedBy.toLowerCase() === currentUserName.toLowerCase())
        );

        const zonesToRender =
          level === 'district' ? distZones : selectedZone ? [selectedZone] : distZones;

        // Compute seamless organic Voronoi cells inside the real District GeoJSON ring
        const voronoiPolyById = new Map<string, [number, number][]>();
        if (selectedDistrictRing && selectedDistrictRing.length >= 4 && distZones.length > 0) {
          const voronoiCells = computeDistrictVoronoiPolygons(
            distZones.map((cz) => cz.zone),
            selectedDistrictRing
          );
          distZones.forEach((cz, idx) => {
            if (voronoiCells[idx] && voronoiCells[idx].length >= 4) {
              voronoiPolyById.set(cz.zone.id, voronoiCells[idx]);
            }
          });
        }

        const zoneFeatures = zonesToRender
          .map((cz) => {
            const visible = filterStatus === 'all' || cz.status === filterStatus;
            const poly = voronoiPolyById.get(cz.zone.id) || cz.zone.polygon;
            if (!poly || poly.length < 4) return null;
            return {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [poly] },
              properties: {
                zoneId: cz.zone.id,
                fillColor: STATUS_COLORS[cz.status].hex,
                opacity: level === 'district' ? (visible ? 0.76 : 0.14) : 0.36,
              },
              _centroid: computePolygonCentroid(poly),
              _cz: cz,
            };
          })
          .filter(Boolean) as Array<any>;

        if (zoneFeatures.length > 0) {
          map.addSource('zone-src', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: zoneFeatures.map(({ _centroid, _cz, ...f }) => f) as any,
            },
          });

          map.addLayer({
            id: 'zone-fill',
            type: 'fill',
            source: 'zone-src',
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': ['get', 'opacity'],
            },
          });

          // Crisp white borders separating Zones just like the Mysuru & Hyderabad maps!
          map.addLayer({
            id: 'zone-line',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': '#ffffff',
              'line-width': 3.0,
              'line-opacity': 0.96,
            },
          });
        }

        if (level === 'district') {
          // 0. Render clean Zone pill badge at each Zone polygon centroid (Name + Pop + Area km² + Days)
          zoneFeatures.forEach((zf, zIdx) => {
            const cz: ZoneComputed = zf._cz;
            const [cx, cy] = zf._centroid as [number, number];
            const zLabelEl = document.createElement('button');
            const zoneNumMatch = cz.zone.id.match(/Z(\d+)$/i);
            const zoneTitle = zoneNumMatch ? `ZONE ${Number(zoneNumMatch[1])}` : `ZONE ${zIdx + 1}`;
            const m = STATUS_COLORS[cz.status];
            zLabelEl.className = `rounded-full px-2.5 py-0.5 shadow-lg border border-white/80 transition-transform hover:scale-105 cursor-pointer flex items-center gap-1.5 ${
              cz.status === 'red' ? 'pulse-red-dot' : ''
            }`;
            zLabelEl.style.background = 'rgba(2, 6, 23, 0.9)';
            zLabelEl.style.backdropFilter = 'blur(4px)';
            zLabelEl.innerHTML = `
              <span style="width:7px;height:7px;border-radius:999px;background:${m.hex};flex-shrink:0;"></span>
              <span style="font-size:10px;font-weight:900;color:#ffffff;letter-spacing:0.03em;">${zoneTitle}</span>
              <span style="font-size:9.5px;font-weight:700;color:${cz.zone.distributor ? '#fde047' : '#7dd3fc'};">
                ${cz.zone.distributor ? `${cz.daysLeft}d · ` : ''}${formatLakhs(cz.zone.population)} · ${formatIN(cz.zone.areaKm2)}km²
              </span>
            `;
            zLabelEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectZone(cz.zone.id);
            };
            markersRef.current.push(
              new maplibregl.Marker({ element: zLabelEl, anchor: 'bottom' })
                .setLngLat([cx, cy])
                .addTo(map)
            );
          });

          // 1. Collect ALL unique Cities in this district (from both Zones & District catalog)
          const cityZoneMap = new Map<string, ZoneComputed[]>();
          const allCitiesMap = new Map<string, CityGeo>();
          selectedDistrict.cities.forEach((c) => allCitiesMap.set(c.id, c));
          distZones.forEach((cz) => {
            cz.zone.cities.forEach((c) => {
              if (!allCitiesMap.has(c.id)) allCitiesMap.set(c.id, c);
              const list = cityZoneMap.get(c.id) || [];
              list.push(cz);
              cityZoneMap.set(c.id, list);
            });
          });

          // 2. Render EVERY City (Name + Pop + Area km²) AND EVERY Pincode right on the District map!
          const seenPincodes = new Set<string>();
          Array.from(allCitiesMap.values()).forEach((city) => {
            const zonesForCity = cityZoneMap.get(city.id) || [];
            const primaryZone = zonesForCity[0];
            const isPicked = selectedBuilderCityIds.includes(city.id);
            const stColor = primaryZone ? STATUS_COLORS[primaryZone.status].hex : '#94a3b8';
            const el = document.createElement('button');

            el.className = `rounded-lg px-2 py-0.5 shadow-md border transition-transform hover:scale-105 cursor-pointer text-center ${
              isPicked ? 'ring-2 ring-emerald-300 scale-105' : ''
            }`;
            el.style.background = isPicked ? 'rgba(6, 78, 59, 0.94)' : 'rgba(2, 6, 23, 0.78)';
            el.style.borderColor = isPicked ? '#34d399' : 'rgba(255,255,255,0.45)';

            el.innerHTML = `
              <div style="display:flex;align-items:center;justify-content:center;gap:4px;">
                <span style="width:6px;height:6px;border-radius:999px;background:${stColor};flex-shrink:0;"></span>
                <span style="font-size:10.5px;font-weight:800;color:#ffffff;white-space:nowrap;">${isPicked ? '✓ ' : ''}${city.name}</span>
              </div>
              <div style="font-size:9px;font-weight:700;color:#e2e8f0;line-height:1.15;">
                ${formatIN(city.population)} · ${formatIN(city.areaKm2)} km²
              </div>
            `;

            el.onclick = (ev) => {
              ev.stopPropagation();
              if (cityBuilderMode) {
                callbacksRef.current.onToggleBuilderCity(city.id);
              } else {
                callbacksRef.current.onSelectCity(city.id);
              }
            };

            markersRef.current.push(
              new maplibregl.Marker({ element: el, anchor: 'bottom' })
                .setLngLat([city.lng, city.lat])
                .addTo(map)
            );

            // Plot every Pincode of this City on the District map as clickable PIN badges
            city.pincodes.forEach((pin, pIdx) => {
              if (seenPincodes.has(pin.code)) return;
              seenPincodes.add(pin.code);
              const needsOffset = Math.hypot(pin.lng - city.lng, pin.lat - city.lat) < 0.012;
              const angle = (pIdx / Math.max(1, city.pincodes.length)) * Math.PI * 2 + 0.4;
              const pLng = needsOffset ? city.lng + Math.cos(angle) * 0.024 : pin.lng;
              const pLat = needsOffset ? city.lat - 0.014 + Math.sin(angle) * 0.016 : pin.lat;

              const pinEl = document.createElement('button');
              pinEl.className = 'rounded-md px-1.5 py-0.5 shadow border border-sky-300/70 bg-sky-950/90 hover:bg-sky-500 hover:text-slate-950 text-sky-200 transition-transform hover:scale-105 cursor-pointer';
              pinEl.style.fontSize = '9px';
              pinEl.style.fontWeight = '800';
              pinEl.style.fontFamily = 'monospace';
              pinEl.textContent = `${pin.code}`;
              pinEl.title = `${city.name} · PIN ${pin.code} (~${pin.villageCount || pin.villages.length} villages)`;
              pinEl.onclick = (ev) => {
                ev.stopPropagation();
                callbacksRef.current.onSelectCity(city.id);
                setTimeout(() => callbacksRef.current.onSelectPincode(pin.code), 20);
              };
              markersRef.current.push(
                new maplibregl.Marker({ element: pinEl, anchor: 'top' })
                  .setLngLat([pLng, pLat])
                  .addTo(map)
              );
            });
          });

          const bbox = selectedDistrict.bbox;
          if (bbox) {
            map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: pad, pitch: 22, duration: 900, maxZoom: 11.4 });
          } else {
            map.flyTo({ center: selectedDistrict.center, zoom: 9.2, pitch: 22, duration: 900 });
          }
          return;
        }

        // LEVEL 4: ZONE -> SHOW ONLY CITIES IN THAT ZONE
        if (level === 'zone' && selectedZone) {
          selectedZone.zone.cities.forEach((city) => {
            const cEl = document.createElement('button');
            const totalVillages = city.pincodes.reduce((s, p) => s + (p.villageCount || p.villages.length), 0);
            cEl.className = 'text-left rounded-2xl px-3 py-2 shadow-2xl border-2 border-emerald-400 bg-slate-950/92 hover:scale-105 transition cursor-pointer';
            cEl.innerHTML = `
              <div style="font-size:12.5px;font-weight:800;color:#fff;">${city.name}</div>
              <div style="font-size:10.5px;color:#34d399;font-weight:700;margin-top:2px;">
                ${city.pincodes.length} Pincodes · ~${totalVillages} Villages
              </div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:1px;">
                Pop: ${formatLakhs(city.population)} · ${city.areaKm2} km²
              </div>
            `;
            cEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectCity(city.id);
            };
            markersRef.current.push(
              new maplibregl.Marker({ element: cEl, anchor: 'center' })
                .setLngLat([city.lng, city.lat])
                .addTo(map)
            );
          });

          map.flyTo({ center: selectedZone.zone.center, zoom: 10.1, pitch: 40, duration: 900 });
          return;
        }

        // LEVEL 5: CITY -> SHOW CITY'S ZONE(S) (DISTRIBUTOR + VALIDITY + COLORS) AND ITS PINCODES TOGETHER!
        if (level === 'city' && selectedCity) {
          const cityZones = distZones.filter(
            (cz) =>
              cz.zone.cityIds.includes(selectedCity.id) ||
              cz.zone.cities.some((c) => c.id === selectedCity.id || c.name.toLowerCase() === selectedCity.name.toLowerCase())
          );

          cityZones.forEach((cz, idx) => {
            const zEl = document.createElement('button');
            const m = STATUS_COLORS[cz.status];
            zEl.className = `rounded-2xl px-3 py-2 shadow-2xl border-2 text-left cursor-pointer hover:scale-105 transition ${
              cz.status === 'red' ? 'pulse-red-dot' : ''
            }`;
            zEl.style.background = 'rgba(2, 6, 23, 0.92)';
            zEl.style.borderColor = m.hex;
            zEl.innerHTML = `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-family:monospace;font-size:11px;font-weight:900;color:#fff;">${cz.zone.id}</span>
                <span style="font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;background:${m.hex};color:${cz.status==='red'?'#fff':'#06110e'};">
                  ${cz.zone.distributor ? `${cz.daysLeft}d left` : 'AVAILABLE'}
                </span>
              </div>
              <div style="font-size:11.5px;font-weight:800;color:#fff;margin-top:2px;">
                ${cz.zone.distributor ? cz.zone.distributor.firmName : cz.zone.name}
              </div>
              <div style="font-size:10px;color:#34d399;font-weight:700;margin-top:1px;">
                ${formatLakhs(cz.zone.population)} · ${formatIN(cz.zone.areaKm2)} km² · By ${cz.zone.managedBy}
              </div>
              <div style="font-size:9.5px;color:#cbd5e1;margin-top:1px;">
                ${cz.zone.distributor ? `${formatIN(cz.zone.activeOrder?.packets || 0)} pkts` : `Target ${formatIN(cz.zone.targetPackets)} pkts`}
              </div>
            `;
            zEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectZone(cz.zone.id);
            };
            const offsetLat = selectedCity.lat + 0.03 + idx * 0.025;
            markersRef.current.push(
              new maplibregl.Marker({ element: zEl, anchor: 'bottom' })
                .setLngLat([selectedCity.lng, offsetLat])
                .addTo(map)
            );
          });

          selectedCity.pincodes.forEach((pin, pIdx) => {
            const pEl = document.createElement('button');
            const vCount = pin.villageCount || pin.villages.length;
            const tooClose = selectedCity.pincodes.slice(0, pIdx).some((o) => Math.hypot(o.lng - pin.lng, o.lat - pin.lat) < 0.008);
            const pAngle = (pIdx / Math.max(1, selectedCity.pincodes.length)) * Math.PI * 2;
            const pLng = tooClose ? pin.lng + Math.cos(pAngle) * 0.022 : pin.lng;
            const pLat = tooClose ? pin.lat + Math.sin(pAngle) * 0.016 : pin.lat;

            pEl.className = 'text-left rounded-2xl px-3 py-2 shadow-2xl border-2 border-sky-400 bg-slate-950/92 hover:scale-105 transition cursor-pointer';
            pEl.innerHTML = `
              <div style="font-family:monospace;font-size:13px;font-weight:900;color:#38bdf8;">PIN ${pin.code}</div>
              <div style="font-size:10.5px;color:#fde047;font-weight:700;margin-top:1px;">~${vCount} Villages</div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:1px;">${pin.villages.slice(0, 2).join(', ')}</div>
            `;
            pEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectPincode(pin.code);
            };
            markersRef.current.push(
              new maplibregl.Marker({ element: pEl, anchor: 'top' })
                .setLngLat([pLng, pLat])
                .addTo(map)
            );
          });

          map.flyTo({ center: [selectedCity.lng, selectedCity.lat], zoom: 11.4, pitch: 44, duration: 900 });
          return;
        }

        // LEVEL 6: PINCODE -> SHOW ONLY THAT PINCODE & ITS VILLAGES
        if (level === 'pincode' && selectedPincode) {
          const centerEl = document.createElement('div');
          centerEl.className = 'rounded-2xl px-3 py-1.5 shadow-2xl border-2 border-sky-400 bg-slate-950/95 text-center';
          centerEl.innerHTML = `
            <div style="font-family:monospace;font-size:13px;font-weight:900;color:#38bdf8;">PIN ${selectedPincode.code}</div>
            <div style="font-size:10.5px;color:#fff;font-weight:700;">${selectedCity?.name || ''} · ${selectedPincode.villages.length} Villages</div>
          `;
          markersRef.current.push(
            new maplibregl.Marker({ element: centerEl, anchor: 'center' })
              .setLngLat([selectedPincode.lng, selectedPincode.lat])
              .addTo(map)
          );

          selectedPincode.villages.forEach((vName, idx) => {
            const angle = (idx / Math.max(1, selectedPincode.villages.length)) * Math.PI * 2;
            const vLng = selectedPincode.lng + Math.cos(angle) * 0.022;
            const vLat = selectedPincode.lat + Math.sin(angle) * 0.018;
            const vEl = document.createElement('div');
            vEl.className = 'px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-400 text-slate-950 shadow-xl border border-white';
            vEl.textContent = vName;
            markersRef.current.push(
              new maplibregl.Marker({ element: vEl, anchor: 'center' })
                .setLngLat([vLng, vLat])
                .addTo(map)
            );
          });

          map.flyTo({ center: [selectedPincode.lng, selectedPincode.lat], zoom: 12.6, pitch: 46, duration: 900 });
        }
      }
    };

    renderLayers();
    return () => {
      cancelled = true;
    };
  }, [
    mapReady,
    level,
    selectedState,
    selectedDistrict,
    selectedZone,
    selectedCity,
    selectedPincode,
    computedZones,
    districts,
    states,
    districtStatusMap,
    stateStatusMap,
    assignedMap,
    filterStatus,
    whitespaceMode,
    myAssignedOnly,
    currentUserName,
    cityBuilderMode,
    selectedBuilderCityIds,
  ]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
