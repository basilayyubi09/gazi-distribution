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
  buildCityGroupedZoneEdges,
  computeDistrictVoronoiPolygons,
  computePolygonCentroid,
  formatIN,
  formatLakhs,
  isCityDuplicateOrCovered,
  partitionPolygonVoronoi,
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
  showPlaceLabels?: boolean;
  currentUserName: string;
  cityBuilderMode: boolean;
  selectedBuilderCityIds: string[];
  onToggleBuilderCity: (cityId: string) => void;
  onSelectState: (stateId: string) => void;
  onSelectDistrict: (districtId: string) => void;
  onSelectZone: (zoneId: string) => void;
  onSelectCity: (cityId: string) => void;
  onSelectPincode: (code: string, parentCityId?: string) => void;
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

function getRasterStyle(theme: MapTheme, showPlaceLabels = true): maplibregl.StyleSpecification {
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
      hybridLabels: {
        type: 'raster',
        tiles: [
          'https://mt0.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
          'https://mt1.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
          'https://mt2.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
          'https://mt3.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
        ],
        tileSize: 256,
      },
    },
    layers: [
      {
        id: 'basemap-layer',
        type: 'raster',
        source: 'basemap',
        paint: {
          'raster-brightness-max': theme === 'satellite' ? 0.8 : 1,
          'raster-saturation': theme === 'satellite' ? -0.15 : 0,
          'raster-contrast': theme === 'satellite' ? 0.08 : 0,
        },
      },
      {
        id: 'basemap-hybrid-labels',
        type: 'raster',
        source: 'hybridLabels',
        minzoom: 7.5,
        layout: {
          visibility: showPlaceLabels ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': theme === 'satellite' ? 0.96 : 0.72,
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
  showPlaceLabels = true,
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
  const subdistGeoCacheRef = useRef<Record<string, any>>({});
  const [mapReady, setMapReady] = useState(false);

  const cityBuilderModeRef = useRef(cityBuilderMode);
  cityBuilderModeRef.current = cityBuilderMode;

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
    const aMap = new Map<string, string>();
    assignments.forEach((a) => {
      if (a.telecallerName) aMap.set(a.districtId, a.telecallerName);
    });
    // Also infer from zones if district assignment isn't explicitly set
    computedZones.forEach((cz) => {
      if (!aMap.has(cz.zone.districtId) && cz.zone.managedBy && cz.zone.managedBy !== 'Unassigned') {
        aMap.set(cz.zone.districtId, cz.zone.managedBy);
      }
    });

    const dZones = new Map<string, ZoneComputed[]>();
    computedZones.forEach((cz) => {
      const distOwner = aMap.get(cz.zone.districtId) || cz.zone.managedBy;
      if (
        myAssignedOnly &&
        cz.zone.managedBy.toLowerCase() !== currentUserName.toLowerCase() &&
        distOwner.toLowerCase() !== currentUserName.toLowerCase()
      ) {
        return;
      }
      const arr = dZones.get(cz.zone.districtId) || [];
      arr.push(cz);
      dZones.set(cz.zone.districtId, arr);
    });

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
      style: getRasterStyle(theme, showPlaceLabels),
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

      const clickableLayers = [
        'pincode-dots',
        'pincode-labels-layer',
        'city-dots',
        'city-labels-layer',
        'city-poly-fill',
        'zone-labels-layer',
        'zone-fill',
        'dist-labels-layer',
        'dist-fill',
        'state-labels-layer',
        'india-fill',
      ];

      map.on('mousemove', (e) => {
        const present = clickableLayers.filter((id) => Boolean(map.getLayer(id)));
        if (present.length === 0) {
          map.getCanvas().style.cursor = '';
          return;
        }
        const hits = map.queryRenderedFeatures(e.point, { layers: present });
        map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
      });

      map.on('click', (e) => {
        const present = clickableLayers.filter((id) => Boolean(map.getLayer(id)));
        if (present.length === 0) return;
        const hits = map.queryRenderedFeatures(e.point, { layers: present });
        if (hits.length === 0) return;

        // Pick highest-priority layer hit
        for (const layerId of clickableLayers) {
          const hit = hits.find((h) => h.layer.id === layerId);
          if (!hit) continue;
          const p = hit.properties || {};
          if (layerId === 'pincode-dots' || layerId === 'pincode-labels-layer') {
            if (p.pincode) callbacksRef.current.onSelectPincode(String(p.pincode), p.cityId ? String(p.cityId) : undefined);
            return;
          }
          if (layerId === 'city-dots' || layerId === 'city-labels-layer' || layerId === 'city-poly-fill') {
            if (p.cityId) {
              if (cityBuilderModeRef.current) {
                callbacksRef.current.onToggleBuilderCity(String(p.cityId));
              } else {
                callbacksRef.current.onSelectCity(String(p.cityId));
              }
            }
            return;
          }
          if (layerId === 'zone-labels-layer' || layerId === 'zone-fill') {
            if (p.zoneId) callbacksRef.current.onSelectZone(String(p.zoneId));
            return;
          }
          if (layerId === 'dist-labels-layer' || layerId === 'dist-fill') {
            if (p.districtId) callbacksRef.current.onSelectDistrict(String(p.districtId));
            return;
          }
          if (layerId === 'state-labels-layer' || layerId === 'india-fill') {
            if (p.stateId) callbacksRef.current.onSelectState(String(p.stateId));
            return;
          }
        }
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
    const nextStyle = getRasterStyle(theme, showPlaceLabels);
    const nextTiles = (nextStyle.sources.basemap as any).tiles;
    if (src && typeof (src as any).setTiles === 'function') {
      (src as any).setTiles(nextTiles);
      if (map.getLayer('basemap-hybrid-labels')) {
        map.setLayoutProperty('basemap-hybrid-labels', 'visibility', showPlaceLabels ? 'visible' : 'none');
        map.setPaintProperty('basemap-hybrid-labels', 'raster-opacity', theme === 'satellite' ? 0.96 : 0.72);
      }
    } else {
      map.setStyle(nextStyle);
    }
  }, [theme, showPlaceLabels, mapReady]);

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
        'zone-labels-layer',
        'city-poly-fill',
        'city-poly-line',
        'city-dots',
        'city-labels-layer',
        'pincode-dots',
        'pincode-labels-layer',
        'village-dots',
        'village-labels-layer',
      ];
      layerIds.forEach((id) => {
        if (map.getLayer(id)) map.removeLayer(id);
      });
      [
        'india-src',
        'state-labels-src',
        'dist-src',
        'dist-labels-src',
        'zone-src',
        'zone-labels-src',
        'city-poly-src',
        'city-internal-src',
        'city-src',
        'pincode-src',
        'village-src',
      ].forEach((id) => {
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

        const stateLabelFeatures = states.map((s) => {
          const stTelecallers = Array.from(
            new Set(
              districts
                .filter((d) => d.stateId === s.id)
                .map((d) => assignedMap.get(d.id))
                .filter((name): name is string => Boolean(name && name !== 'Unassigned'))
            )
          );
          const tcTag =
            stTelecallers.length === 1
              ? `\n👤 ${stTelecallers[0]}`
              : stTelecallers.length === 2
                ? `\n👤 ${stTelecallers.join(', ')}`
                : stTelecallers.length > 2
                  ? `\n👤 ${stTelecallers.length} Telecallers`
                  : '';
          return {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: s.center },
            properties: {
              stateId: s.id,
              label: `${s.name}\n${formatLakhs(s.population)} · ${formatIN(s.areaKm2)} km²${tcTag}`,
            },
          };
        });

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
            const isAssigned = mgr && mgr !== 'Unassigned';
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: d.center },
              properties: {
                districtId: d.id,
                sortKey: isAssigned ? 0 : 10,
                label: `${d.name}\n${formatLakhs(d.population)} · ${formatIN(d.areaKm2)} km²${isAssigned ? `\n👤 ${mgr}` : ''}`,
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
              'text-size': 10.5,
              'text-font': ['Open Sans Semibold'],
              'symbol-sort-key': ['get', 'sortKey'],
              'text-allow-overlap': false,
              'text-padding': 2,
            },
            paint: {
              'text-color': '#ffffff',
              'text-halo-color': 'rgba(2, 6, 23, 0.95)',
              'text-halo-width': 1.9,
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
        const slug = (selectedState as any)?.slug || (selectedDistrict as any)?.stateSlug || '';
        let subdistGeo = slug ? subdistGeoCacheRef.current[slug] : null;
        if (slug && !subdistGeo) {
          try {
            const res = await fetch(`./data/geo/subdistricts/${slug}.geojson`);
            if (res.ok) {
              subdistGeo = await res.json();
              subdistGeoCacheRef.current[slug] = subdistGeo;
            }
          } catch (err) {
            console.error('Failed to load real subdistrict GeoJSON', err);
          }
        }
        if (cancelled) return;

        const normGeoName = (s: string) =>
          String(s || '')
            .toLowerCase()
            .replace(/&/g, 'and')
            .replace(/[^a-z0-9]/g, '');

        const lgdById = new Map<number, any>();
        const lgdBySdt = new Map<string, any>();
        const lgdByDtAndName = new Map<string, any>();
        const lgdByName = new Map<string, any>();
        if (subdistGeo?.features) {
          for (const f of subdistGeo.features) {
            const p = f.properties || {};
            if (p.subdtLgd) lgdById.set(Number(p.subdtLgd), f);
            if (p.sdtcode11 && !lgdBySdt.has(String(p.sdtcode11))) {
              lgdBySdt.set(String(p.sdtcode11), f);
            }
            const dn = normGeoName(p.dtname);
            const sn = normGeoName(p.sdtname);
            if (dn && sn) lgdByDtAndName.set(`${dn}::${sn}`, f);
            if (sn && !lgdByName.has(sn)) lgdByName.set(sn, f);
          }
        }

        const findRealSubdistFeature = (city: CityGeo): any | null => {
          if (city.subdtLgd && lgdById.has(Number(city.subdtLgd))) {
            return lgdById.get(Number(city.subdtLgd));
          }
          if (city.sdtcode11 && lgdBySdt.has(String(city.sdtcode11))) {
            return lgdBySdt.get(String(city.sdtcode11));
          }
          const dn = normGeoName(selectedDistrict.name);
          const cn = normGeoName(city.name);
          return lgdByDtAndName.get(`${dn}::${cn}`) || lgdByName.get(cn) || null;
        };

        const getOuterRing = (geom: any): [number, number][] | null => {
          if (!geom) return null;
          if (geom.type === 'Polygon') return geom.coordinates[0] || null;
          if (geom.type === 'MultiPolygon') {
            let best: [number, number][] | null = null;
            for (const poly of geom.coordinates || []) {
              if (poly[0] && (!best || poly[0].length > best.length)) best = poly[0];
            }
            return best;
          }
          return null;
        };

        const distZones = computedZones.filter(
          (cz) =>
            cz.zone.districtId === selectedDistrict.id &&
            (!myAssignedOnly || cz.zone.managedBy.toLowerCase() === currentUserName.toLowerCase())
        );

        // Fallback ring only used if a user creates a custom city not found in real LGD boundaries
        const districtFallbackBox = selectedDistrict.bbox || [
          selectedDistrict.center[0] - 0.35,
          selectedDistrict.center[1] - 0.35,
          selectedDistrict.center[0] + 0.35,
          selectedDistrict.center[1] + 0.35,
        ];
        const districtParentRing: [number, number][] =
          selectedDistrictRing && selectedDistrictRing.length >= 4
            ? selectedDistrictRing
            : [
                [districtFallbackBox[0], districtFallbackBox[1]],
                [districtFallbackBox[2], districtFallbackBox[1]],
                [districtFallbackBox[2], districtFallbackBox[3]],
                [districtFallbackBox[0], districtFallbackBox[3]],
                [districtFallbackBox[0], districtFallbackBox[1]],
              ];

        const cityZoneMap = new Map<string, ZoneComputed[]>();
        const allCitiesMap = new Map<string, CityGeo>();
        const zonedCitiesList: CityGeo[] = [];
        distZones.forEach((cz) => {
          cz.zone.cities.forEach((c) => {
            zonedCitiesList.push(c);
            if (!allCitiesMap.has(c.id)) allCitiesMap.set(c.id, c);
            const list = cityZoneMap.get(c.id) || [];
            list.push(cz);
            cityZoneMap.set(c.id, list);
          });
        });
        selectedDistrict.cities.forEach((c) => {
          if (!isCityDuplicateOrCovered(c, zonedCitiesList)) {
            allCitiesMap.set(c.id, c);
          }
        });
        const allDistrictCities = Array.from(allCitiesMap.values());

        // Match REAL LGD sub-district polygons first; Voronoi fallback ONLY for unmatched custom entries
        const cityGeomById = new Map<string, any>();
        const cityPolyById = new Map<string, [number, number][]>();
        let hasAnyRealCityGeom = false;
        allDistrictCities.forEach((c) => {
          const realFeat = findRealSubdistFeature(c);
          if (realFeat?.geometry) {
            cityGeomById.set(c.id, realFeat.geometry);
            const ring = getOuterRing(realFeat.geometry);
            if (ring && ring.length >= 4) cityPolyById.set(c.id, ring);
            hasAnyRealCityGeom = true;
          }
        });

        const fallbackCities = allDistrictCities.filter((c) => !cityGeomById.has(c.id));
        if (fallbackCities.length > 0 && !hasAnyRealCityGeom) {
          const voronoiFallback = partitionPolygonVoronoi(
            districtParentRing,
            fallbackCities.map((c) => [c.lng, c.lat])
          );
          fallbackCities.forEach((c, idx) => {
            if (voronoiFallback[idx] && voronoiFallback[idx].length >= 4) {
              cityPolyById.set(c.id, voronoiFallback[idx]);
              cityGeomById.set(c.id, { type: 'Polygon', coordinates: [voronoiFallback[idx]] });
            }
          });
        }

        const activeCityZones =
          level === 'city' && selectedCity
            ? distZones.filter(
                (cz) =>
                  cz.zone.cityIds.includes(selectedCity.id) ||
                  isCityDuplicateOrCovered(selectedCity, cz.zone.cities)
              )
            : [];

        const zonesToRender =
          level === 'district'
            ? distZones
            : level === 'city'
              ? activeCityZones
              : selectedZone
                ? [selectedZone]
                : distZones;

        // Compute seamless organic Voronoi cells inside the real District GeoJSON ring
        const voronoiPolyById = new Map<string, [number, number][]>();
        if (distZones.length > 0) {
          const voronoiCells = computeDistrictVoronoiPolygons(
            distZones.map((cz) => cz.zone),
            districtParentRing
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
                opacity: level === 'district' ? (visible ? 0.3 : 0.1) : 0.28,
              },
              _centroid: computePolygonCentroid(poly),
              _cz: cz,
            };
          })
          .filter(Boolean) as Array<any>;

        // Render bordered City Polygons & City-Aligned Zone Outer Borders at District level (ZERO random cuts through Cities!)
        if (level === 'district' && allDistrictCities.length > 0) {
          const cityToZoneId = new Map<string, string>();
          allDistrictCities.forEach((city) => {
            const zList = cityZoneMap.get(city.id) || [];
            if (zList[0]) cityToZoneId.set(city.id, zList[0].zone.id);
          });

          const cityPolyFeats = allDistrictCities
            .map((city) => {
              const geom = cityGeomById.get(city.id);
              const poly = cityPolyById.get(city.id);
              if (!geom && (!poly || poly.length < 4)) return null;
              const zonesForCity = cityZoneMap.get(city.id) || [];
              const primaryZone = zonesForCity[0];
              const isPicked = selectedBuilderCityIds.includes(city.id);
              const visible =
                filterStatus === 'all' || (primaryZone ? primaryZone.status === filterStatus : filterStatus === 'plain');
              const fillColor = isPicked
                ? '#10b981'
                : primaryZone
                  ? STATUS_COLORS[primaryZone.status].hex
                  : getDistinctStateColor(city.id);
              return {
                type: 'Feature',
                geometry: geom || { type: 'Polygon', coordinates: [poly] },
                properties: {
                  cityId: city.id,
                  fillColor,
                  opacity: isPicked ? 0.78 : visible ? (primaryZone ? 0.62 : 0.48) : 0.14,
                  strokeWidth: primaryZone ? 2.6 : 1.4,
                  strokeColor: primaryZone ? '#ffffff' : 'rgba(255,255,255,0.82)',
                },
              };
            })
            .filter(Boolean);

          map.addSource('city-poly-src', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: cityPolyFeats as any },
          });
          map.addLayer({
            id: 'city-poly-fill',
            type: 'fill',
            source: 'city-poly-src',
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': ['get', 'opacity'],
            },
          });

          if (hasAnyRealCityGeom) {
            // Render exact 100% REAL LGD Taluka/Tehsil/Mandal borders directly!
            map.addLayer({
              id: 'city-poly-line',
              type: 'line',
              source: 'city-poly-src',
              paint: {
                'line-color': ['get', 'strokeColor'],
                'line-width': ['get', 'strokeWidth'],
                'line-opacity': 0.95,
              },
            });
          } else {
            // Voronoi fallback edge separation
            const { zoneOuterEdges, internalCityEdges } = buildCityGroupedZoneEdges(
              allDistrictCities,
              cityPolyById,
              cityToZoneId
            );

            if (internalCityEdges.length > 0) {
              map.addSource('city-internal-src', {
                type: 'geojson',
                data: {
                  type: 'FeatureCollection',
                  features: [
                    {
                      type: 'Feature',
                      geometry: { type: 'MultiLineString', coordinates: internalCityEdges },
                      properties: {},
                    },
                  ] as any,
                },
              });
              map.addLayer({
                id: 'city-poly-line',
                type: 'line',
                source: 'city-internal-src',
                paint: {
                  'line-color': 'rgba(255,255,255,0.75)',
                  'line-width': 1.4,
                  'line-dasharray': [2.5, 2],
                },
              });
            }

            if (zoneOuterEdges.length > 0) {
              map.addSource('zone-src', {
                type: 'geojson',
                data: {
                  type: 'FeatureCollection',
                  features: [
                    {
                      type: 'Feature',
                      geometry: { type: 'MultiLineString', coordinates: zoneOuterEdges },
                      properties: {},
                    },
                  ] as any,
                },
              });
              map.addLayer({
                id: 'zone-line',
                type: 'line',
                source: 'zone-src',
                paint: {
                  'line-color': '#ffffff',
                  'line-width': 3.2,
                  'line-opacity': 0.98,
                },
              });
            }
          }
        } else if (zoneFeatures.length > 0 || (level === 'city' && selectedCity && cityGeomById.has(selectedCity.id))) {
          // At Zone or City level, prefer REAL LGD taluka boundaries!
          let focusFeats: any[] = [];
          if (level === 'city' && selectedCity && cityGeomById.has(selectedCity.id)) {
            const pZone = (cityZoneMap.get(selectedCity.id) || [])[0];
            focusFeats = [
              {
                type: 'Feature',
                geometry: cityGeomById.get(selectedCity.id),
                properties: {
                  zoneId: pZone?.zone.id || '',
                  fillColor: pZone ? STATUS_COLORS[pZone.status].hex : getDistinctStateColor(selectedCity.id),
                  opacity: 0.34,
                },
              },
            ];
          } else if (level === 'zone' && selectedZone) {
            const realZoneGeoms = selectedZone.zone.cities
              .map((c) => cityGeomById.get(c.id))
              .filter(Boolean);
            if (realZoneGeoms.length > 0) {
              focusFeats = realZoneGeoms.map((g) => ({
                type: 'Feature',
                geometry: g,
                properties: {
                  zoneId: selectedZone.zone.id,
                  fillColor: STATUS_COLORS[selectedZone.status].hex,
                  opacity: 0.34,
                },
              }));
            }
          }

          if (focusFeats.length === 0) {
            focusFeats = zoneFeatures.map(({ _centroid, _cz, ...f }) => f);
          }

          map.addSource('zone-src', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: focusFeats as any,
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

          map.addLayer({
            id: 'zone-line',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': '#ffffff',
              'line-width': 3.2,
              'line-opacity': 0.98,
            },
          });
        }

        if (level === 'district') {
          // 1. Place EVERY City label FIRST & ALWAYS VISIBLE (City Name + Zone Tag + Pop + Area km²)!
          const cityPointFeatures: any[] = [];
          const pinPointFeatures: any[] = [];
          const seenPincodes = new Set<string>();

          allDistrictCities.forEach((city) => {
            const zonesForCity = cityZoneMap.get(city.id) || [];
            const primaryZone = zonesForCity[0];
            const isPicked = selectedBuilderCityIds.includes(city.id);
            const dotColor = isPicked
              ? '#10b981'
              : primaryZone
                ? STATUS_COLORS[primaryZone.status].hex
                : '#ffffff';
            const poly = cityPolyById.get(city.id);
            const [labelLng, labelLat] = poly ? computePolygonCentroid(poly) : [city.lng, city.lat];
            const zNum = primaryZone?.zone.id.match(/Z(\d+)$/i)?.[1];
            const distOwner = assignedMap.get(selectedDistrict.id) || 'Unassigned';
            const zoneMgr =
              primaryZone && primaryZone.zone.managedBy && primaryZone.zone.managedBy !== 'Unassigned'
                ? primaryZone.zone.managedBy
                : distOwner;
            const tcShort = zoneMgr !== 'Unassigned' ? ` · 👤 ${zoneMgr}` : '';
            const zBadge = primaryZone
              ? ` · Z${Number(zNum || 1)}${primaryZone.zone.distributor ? ` (${primaryZone.daysLeft}d)` : ' OPEN'}`
              : '';

            cityPointFeatures.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [labelLng, labelLat] },
              properties: {
                cityId: city.id,
                dotColor,
                strokeColor: isPicked ? '#a7f3d0' : '#020617',
                radius: isPicked ? 7 : 4.5,
                label: `${isPicked ? '✓ ' : ''}${city.name}${zBadge}\n${formatLakhs(city.population)} · ${formatIN(city.areaKm2)} km²${tcShort}`,
              },
            });

            city.pincodes.forEach((pin, pIdx) => {
              if (seenPincodes.has(pin.code)) return;
              seenPincodes.add(pin.code);
              const needsOffset = Math.hypot(pin.lng - labelLng, pin.lat - labelLat) < 0.015;
              const angle = (pIdx / Math.max(1, city.pincodes.length)) * Math.PI * 2 + 0.4;
              const pLng = needsOffset ? labelLng + Math.cos(angle) * 0.026 : pin.lng;
              const pLat = needsOffset ? labelLat - 0.015 + Math.sin(angle) * 0.018 : pin.lat;

              pinPointFeatures.push({
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [pLng, pLat] },
                properties: {
                  cityId: city.id,
                  pincode: pin.code,
                  label: `${pin.code}`,
                },
              });
            });
          });

          // 2. Native City Dots + Haloed Text Labels (matching State & District styling!)
          if (cityPointFeatures.length > 0) {
            map.addSource('city-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: cityPointFeatures },
            });
            map.addLayer({
              id: 'city-dots',
              type: 'circle',
              source: 'city-src',
              paint: {
                'circle-radius': ['get', 'radius'],
                'circle-color': ['get', 'dotColor'],
                'circle-stroke-color': ['get', 'strokeColor'],
                'circle-stroke-width': 2,
              },
            });
            map.addLayer({
              id: 'city-labels-layer',
              type: 'symbol',
              source: 'city-src',
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 9.5,
                'text-font': ['Open Sans Semibold'],
                'text-offset': [0, 1.1],
                'text-anchor': 'top',
                'text-allow-overlap': false,
                'text-padding': 2,
              },
              paint: {
                'text-color': '#ffffff',
                'text-halo-color': 'rgba(2, 6, 23, 0.95)',
                'text-halo-width': 2,
              },
            });
          }

          // 3. Native Pincode Dots + Haloed Labels (clickable straight into Pincode Villages!)
          if (pinPointFeatures.length > 0) {
            map.addSource('pincode-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: pinPointFeatures },
            });
            map.addLayer({
              id: 'pincode-dots',
              type: 'circle',
              source: 'pincode-src',
              paint: {
                'circle-radius': 3.5,
                'circle-color': '#38bdf8',
                'circle-stroke-color': '#020617',
                'circle-stroke-width': 1.2,
              },
            });
            map.addLayer({
              id: 'pincode-labels-layer',
              type: 'symbol',
              source: 'pincode-src',
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 9.5,
                'text-font': ['Open Sans Semibold'],
                'text-offset': [0, -1.0],
                'text-anchor': 'bottom',
                'text-allow-overlap': false,
                'text-padding': 2,
              },
              paint: {
                'text-color': '#7dd3fc',
                'text-halo-color': 'rgba(2, 6, 23, 0.95)',
                'text-halo-width': 1.6,
              },
            });
          }

          if (map.getLayer('basemap-hybrid-labels')) {
            const topVector = map.getLayer('city-dots')
              ? 'city-dots'
              : map.getLayer('pincode-dots')
                ? 'pincode-dots'
                : undefined;
            try {
              map.moveLayer('basemap-hybrid-labels', topVector);
            } catch {}
          }

          const bbox = selectedDistrict.bbox;
          if (bbox) {
            map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: pad, pitch: 20, duration: 900, maxZoom: 11.4 });
          } else {
            map.flyTo({ center: selectedDistrict.center, zoom: 9.2, pitch: 20, duration: 900 });
          }
          return;
        }

        // LEVEL 4: ZONE -> SHOW ONLY CITIES IN THAT ZONE (Native haloed style like State & District!)
        if (level === 'zone' && selectedZone) {
          const zCities = selectedZone.zone.cities.map((city) => {
            const totalVillages = city.pincodes.reduce((s, p) => s + (p.villageCount || p.villages.length), 0);
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [city.lng, city.lat] },
              properties: {
                cityId: city.id,
                dotColor: STATUS_COLORS[selectedZone.status].hex,
                strokeColor: '#ffffff',
                radius: 6.5,
                label: `${city.name}\n${formatLakhs(city.population)} · ${city.areaKm2} km²\n${city.pincodes.length} Pins · ~${totalVillages} Villages`,
              },
            };
          });
          map.addSource('city-src', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: zCities as any },
          });
          map.addLayer({
            id: 'city-dots',
            type: 'circle',
            source: 'city-src',
            paint: {
              'circle-radius': ['get', 'radius'],
              'circle-color': ['get', 'dotColor'],
              'circle-stroke-color': ['get', 'strokeColor'],
              'circle-stroke-width': 2,
            },
          });
          map.addLayer({
            id: 'city-labels-layer',
            type: 'symbol',
            source: 'city-src',
            layout: {
              'text-field': ['get', 'label'],
              'text-size': 11.5,
              'text-font': ['Open Sans Semibold'],
              'text-offset': [0, 1.4],
              'text-anchor': 'top',
              'text-allow-overlap': true,
              'text-padding': 4,
            },
            paint: {
              'text-color': '#ffffff',
              'text-halo-color': 'rgba(2, 6, 23, 0.96)',
              'text-halo-width': 2,
            },
          });

          // Zone-level key Towns/Villages + Google hybrid roads & villages above tinted fill
          const zVillagesFeats: any[] = [];
          const seenZVil = new Set<string>();
          selectedZone.zone.cities.forEach((city) => {
            city.pincodes.forEach((pin, pIdx) => {
              const pAngle = (pIdx / Math.max(1, city.pincodes.length)) * Math.PI * 2;
              const anchorLng =
                Math.hypot(pin.lng - city.lng, pin.lat - city.lat) < 0.35 && Math.hypot(pin.lng - city.lng, pin.lat - city.lat) > 0.005
                  ? pin.lng
                  : city.lng + Math.cos(pAngle) * 0.028;
              const anchorLat =
                Math.hypot(pin.lng - city.lng, pin.lat - city.lat) < 0.35 && Math.hypot(pin.lng - city.lng, pin.lat - city.lat) > 0.005
                  ? pin.lat
                  : city.lat + Math.sin(pAngle) * 0.022;
              pin.villages.slice(0, 4).forEach((vName, vIdx) => {
                const vk = vName.toLowerCase();
                if (seenZVil.has(vk)) return;
                seenZVil.add(vk);
                const va = (vIdx / 4) * Math.PI * 2 + pIdx * 0.6;
                zVillagesFeats.push({
                  type: 'Feature',
                  geometry: {
                    type: 'Point',
                    coordinates: [anchorLng + Math.cos(va) * 0.015, anchorLat + Math.sin(va) * 0.012],
                  },
                  properties: { label: vName },
                });
              });
            });
          });
          if (zVillagesFeats.length > 0) {
            map.addSource('village-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: zVillagesFeats },
            });
            map.addLayer({
              id: 'village-dots',
              type: 'circle',
              source: 'village-src',
              minzoom: 9.2,
              paint: {
                'circle-radius': 2.8,
                'circle-color': '#fde047',
                'circle-stroke-color': '#020617',
                'circle-stroke-width': 1,
              },
            });
            map.addLayer({
              id: 'village-labels-layer',
              type: 'symbol',
              source: 'village-src',
              minzoom: 9.6,
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 10,
                'text-font': ['Open Sans Semibold'],
                'text-offset': [0, 1.0],
                'text-anchor': 'top',
                'text-allow-overlap': false,
                'text-padding': 4,
              },
              paint: {
                'text-color': '#fef08a',
                'text-halo-color': 'rgba(2, 6, 23, 0.94)',
                'text-halo-width': 1.6,
              },
            });
          }

          if (map.getLayer('basemap-hybrid-labels')) {
            const topVector = map.getLayer('city-dots') ? 'city-dots' : undefined;
            try {
              map.moveLayer('basemap-hybrid-labels', topVector);
            } catch {}
          }

          map.flyTo({ center: selectedZone.zone.center, zoom: 10.1, pitch: 28, duration: 900 });
          return;
        }

        // LEVEL 5: CITY -> SHOW SELECTED CITY BORDERED POLYGON + COVERING ZONE(S) + ITS PINCODES
        if (level === 'city' && selectedCity) {
          const cityZones = distZones.filter(
            (cz) =>
              cz.zone.cityIds.includes(selectedCity.id) ||
              isCityDuplicateOrCovered(selectedCity, cz.zone.cities)
          );

          const matchedCityObj =
            cityPolyById.has(selectedCity.id)
              ? selectedCity
              : allDistrictCities.find((c) => isCityDuplicateOrCovered(selectedCity, [c])) || selectedCity;
          const selCityPoly = cityPolyById.get(matchedCityObj.id);
          if (selCityPoly && selCityPoly.length >= 4) {
            map.addSource('city-poly-src', {
              type: 'geojson',
              data: {
                type: 'FeatureCollection',
                features: [
                  {
                    type: 'Feature',
                    geometry: { type: 'Polygon', coordinates: [selCityPoly] },
                    properties: {
                      cityId: selectedCity.id,
                      fillColor: cityZones[0] ? STATUS_COLORS[cityZones[0].status].hex : '#0ea5e9',
                      opacity: 0.42,
                    },
                  },
                ] as any,
              },
            });
            map.addLayer({
              id: 'city-poly-fill',
              type: 'fill',
              source: 'city-poly-src',
              paint: {
                'fill-color': ['get', 'fillColor'],
                'fill-opacity': ['get', 'opacity'],
              },
            });
            map.addLayer({
              id: 'city-poly-line',
              type: 'line',
              source: 'city-poly-src',
              paint: {
                'line-color': '#ffffff',
                'line-width': 3.0,
                'line-opacity': 0.98,
              },
            });
          }

          const [cCenterLng, cCenterLat] =
            selCityPoly && selCityPoly.length >= 4
              ? computePolygonCentroid(selCityPoly)
              : [selectedCity.lng, selectedCity.lat];

          // City center label + covering Zone label
          const cityCenterFeats: any[] = [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [cCenterLng, cCenterLat] },
              properties: {
                cityId: selectedCity.id,
                dotColor: cityZones[0] ? STATUS_COLORS[cityZones[0].status].hex : '#38bdf8',
                strokeColor: '#ffffff',
                radius: 7.5,
                label: `${selectedCity.name}\n${formatIN(selectedCity.population)} · ${formatIN(selectedCity.areaKm2)} km²`,
              },
            },
          ];
          map.addSource('city-src', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: cityCenterFeats },
          });
          map.addLayer({
            id: 'city-dots',
            type: 'circle',
            source: 'city-src',
            paint: {
              'circle-radius': ['get', 'radius'],
              'circle-color': ['get', 'dotColor'],
              'circle-stroke-color': ['get', 'strokeColor'],
              'circle-stroke-width': 2.5,
            },
          });
          map.addLayer({
            id: 'city-labels-layer',
            type: 'symbol',
            source: 'city-src',
            layout: {
              'text-field': ['get', 'label'],
              'text-size': 12.5,
              'text-font': ['Open Sans Semibold'],
              'text-offset': [0, 1.4],
              'text-anchor': 'top',
              'text-allow-overlap': true,
            },
            paint: {
              'text-color': '#ffffff',
              'text-halo-color': 'rgba(2, 6, 23, 0.96)',
              'text-halo-width': 2.2,
            },
          });

          if (cityZones.length > 0) {
            const zLabels = cityZones.map((cz, idx) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [cCenterLng, cCenterLat + 0.032 + idx * 0.024] },
              properties: {
                zoneId: cz.zone.id,
                label: `${cz.zone.name} (${cz.zone.distributor ? `${cz.zone.distributor.firmName} · ${cz.daysLeft}d` : 'AVAILABLE'})\nBy ${cz.zone.managedBy} · ${formatLakhs(cz.zone.population)} · ${formatIN(cz.zone.areaKm2)} km²`,
              },
            }));
            map.addSource('zone-labels-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: zLabels as any },
            });
            map.addLayer({
              id: 'zone-labels-layer',
              type: 'symbol',
              source: 'zone-labels-src',
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 11,
                'text-font': ['Open Sans Semibold'],
                'text-allow-overlap': true,
              },
              paint: {
                'text-color': '#fef08a',
                'text-halo-color': 'rgba(2, 6, 23, 0.96)',
                'text-halo-width': 2,
              },
            });
          }

          const cityPinFeats = selectedCity.pincodes.map((pin, pIdx) => {
            const vCount = pin.villageCount || pin.villages.length;
            const pAngle = (pIdx / Math.max(1, selectedCity.pincodes.length)) * Math.PI * 2;
            const pLng = cCenterLng + Math.cos(pAngle) * 0.032;
            const pLat = cCenterLat - 0.008 + Math.sin(pAngle) * 0.024;
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [pLng, pLat] },
              properties: {
                cityId: selectedCity.id,
                pincode: pin.code,
                label: `PIN ${pin.code}\n~${vCount} Villages`,
              },
            };
          });
          if (cityPinFeats.length > 0) {
            map.addSource('pincode-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: cityPinFeats as any },
            });
            map.addLayer({
              id: 'pincode-dots',
              type: 'circle',
              source: 'pincode-src',
              paint: {
                'circle-radius': 5,
                'circle-color': '#38bdf8',
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 1.8,
              },
            });
            map.addLayer({
              id: 'pincode-labels-layer',
              type: 'symbol',
              source: 'pincode-src',
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 11,
                'text-font': ['Open Sans Semibold'],
                'text-offset': [0, 1.3],
                'text-anchor': 'top',
                'text-allow-overlap': true,
              },
              paint: {
                'text-color': '#7dd3fc',
                'text-halo-color': 'rgba(2, 6, 23, 0.95)',
                'text-halo-width': 1.8,
              },
            });
          }

          // Catalog Villages under this Taluka (plotted cleanly alongside Google hybrid road/village labels!)
          const cityVillagesFeats: any[] = [];
          const seenVillageLabels = new Set<string>();
          selectedCity.pincodes.forEach((pin, pIdx) => {
            const pAngle = (pIdx / Math.max(1, selectedCity.pincodes.length)) * Math.PI * 2;
            const anchorLng =
              Math.hypot(pin.lng - cCenterLng, pin.lat - cCenterLat) < 0.35 && Math.hypot(pin.lng - cCenterLng, pin.lat - cCenterLat) > 0.005
                ? pin.lng
                : cCenterLng + Math.cos(pAngle) * 0.032;
            const anchorLat =
              Math.hypot(pin.lng - cCenterLng, pin.lat - cCenterLat) < 0.35 && Math.hypot(pin.lng - cCenterLng, pin.lat - cCenterLat) > 0.005
                ? pin.lat
                : cCenterLat - 0.008 + Math.sin(pAngle) * 0.024;
            pin.villages.slice(0, 6).forEach((vName, vIdx) => {
              const vKey = vName.toLowerCase();
              if (seenVillageLabels.has(vKey)) return;
              seenVillageLabels.add(vKey);
              const vAngle = (vIdx / 6) * Math.PI * 2 + pIdx * 0.5;
              cityVillagesFeats.push({
                type: 'Feature',
                geometry: {
                  type: 'Point',
                  coordinates: [anchorLng + Math.cos(vAngle) * 0.015, anchorLat + Math.sin(vAngle) * 0.012],
                },
                properties: {
                  label: vName,
                },
              });
            });
          });
          if (cityVillagesFeats.length > 0) {
            map.addSource('village-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: cityVillagesFeats },
            });
            map.addLayer({
              id: 'village-dots',
              type: 'circle',
              source: 'village-src',
              minzoom: 9.2,
              paint: {
                'circle-radius': 3,
                'circle-color': '#fde047',
                'circle-stroke-color': '#020617',
                'circle-stroke-width': 1,
              },
            });
            map.addLayer({
              id: 'village-labels-layer',
              type: 'symbol',
              source: 'village-src',
              minzoom: 9.6,
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 10,
                'text-font': ['Open Sans Semibold'],
                'text-offset': [0, 1.0],
                'text-anchor': 'top',
                'text-allow-overlap': false,
                'text-padding': 4,
              },
              paint: {
                'text-color': '#fef08a',
                'text-halo-color': 'rgba(2, 6, 23, 0.94)',
                'text-halo-width': 1.6,
              },
            });
          }

          if (map.getLayer('basemap-hybrid-labels')) {
            const topVector = map.getLayer('city-dots') ? 'city-dots' : undefined;
            try {
              map.moveLayer('basemap-hybrid-labels', topVector);
            } catch {}
          }

          map.flyTo({ center: [cCenterLng, cCenterLat], zoom: 11.1, pitch: 30, duration: 900 });
          return;
        }

        // LEVEL 6: PINCODE -> SHOW ONLY THAT PINCODE & ITS VILLAGES (Native MapLibre style!)
        if (level === 'pincode' && selectedPincode) {
          map.addSource('pincode-src', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  geometry: { type: 'Point', coordinates: [selectedPincode.lng, selectedPincode.lat] },
                  properties: {
                    cityId: selectedCity?.id || '',
                    pincode: selectedPincode.code,
                    label: `PIN ${selectedPincode.code}\n${selectedCity?.name || ''} · ${selectedPincode.villages.length} Villages`,
                  },
                },
              ] as any,
            },
          });
          map.addLayer({
            id: 'pincode-dots',
            type: 'circle',
            source: 'pincode-src',
            paint: {
              'circle-radius': 7,
              'circle-color': '#38bdf8',
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 2.2,
            },
          });
          map.addLayer({
            id: 'pincode-labels-layer',
            type: 'symbol',
            source: 'pincode-src',
            layout: {
              'text-field': ['get', 'label'],
              'text-size': 12.5,
              'text-font': ['Open Sans Semibold'],
              'text-offset': [0, -1.4],
              'text-anchor': 'bottom',
              'text-allow-overlap': true,
            },
            paint: {
              'text-color': '#7dd3fc',
              'text-halo-color': 'rgba(2, 6, 23, 0.96)',
              'text-halo-width': 2,
            },
          });

          const vFeatures = selectedPincode.villages.map((vName, idx) => {
            const angle = (idx / Math.max(1, selectedPincode.villages.length)) * Math.PI * 2;
            const vLng = selectedPincode.lng + Math.cos(angle) * 0.022;
            const vLat = selectedPincode.lat + Math.sin(angle) * 0.018;
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [vLng, vLat] },
              properties: { label: vName },
            };
          });
          if (vFeatures.length > 0) {
            map.addSource('village-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: vFeatures as any },
            });
            map.addLayer({
              id: 'village-dots',
              type: 'circle',
              source: 'village-src',
              paint: {
                'circle-radius': 4.5,
                'circle-color': '#facc15',
                'circle-stroke-color': '#020617',
                'circle-stroke-width': 1.5,
              },
            });
            map.addLayer({
              id: 'village-labels-layer',
              type: 'symbol',
              source: 'village-src',
              layout: {
                'text-field': ['get', 'label'],
                'text-size': 11,
                'text-font': ['Open Sans Semibold'],
                'text-offset': [0, 1.2],
                'text-anchor': 'top',
                'text-allow-overlap': true,
              },
              paint: {
                'text-color': '#fef08a',
                'text-halo-color': 'rgba(2, 6, 23, 0.95)',
                'text-halo-width': 1.8,
              },
            });
          }

          map.flyTo({ center: [selectedPincode.lng, selectedPincode.lat], zoom: 12.6, pitch: 34, duration: 900 });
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
