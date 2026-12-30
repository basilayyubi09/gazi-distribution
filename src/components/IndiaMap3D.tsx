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
  getDistrictNear,
  getUncoveredCities,
  isCityDuplicateOrCovered,
  MAP_STATUS_COLORS,
  pickDistrictShades,
  pickZoneShades,
  ZONE_SHADE_COUNT,
  zoneFillShade,
  districtPopLabel,
  homeDistrictId,
  isNaturalArea,
  isJoinedDistrict,
} from '../utils/zoneLogic';
import { boundsOfDistricts } from '../utils/telecallerScope';
import { ownTile, setOwnShapes } from '../utils/ownTiles';
import { loadTalukaFeatures, shapeTalukas, zoneLabelPoint } from '../utils/talukaShapes';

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
  /** For a telecaller: the lists hold only their own districts, and the map shows nothing else */
  ownOnly?: boolean;
  showPlaceLabels?: boolean;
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

const PICKED = '#10b981';
const OUTLINE = '#020617';
const LABEL_HALO = 'rgba(2, 6, 23, 0.95)';
const CITY_LABEL = '#ffffff';
const PIN_LABEL = '#7dd3fc';
const PIN_DOT = '#38bdf8';
const VILLAGE_LABEL = '#fef08a';
const VILLAGE_DOT = '#fde047';

/** Fills are see-through over the photo and stronger on the plain map, where nothing lies below them */
const FILL_LAYERS: Record<string, string> = {
  'india-fill': 'fillOpacity',
  'dist-fill': 'opacity',
  'city-poly-fill': 'opacity',
  'zone-fill': 'opacity',
};
const fillOpacity = (prop: string, theme: MapTheme): any =>
  theme === 'plain' ? ['min', 1, ['*', ['get', prop], 1.4]] : ['get', prop];

/** With `ownShape` the pictures are cut to a telecaller's own districts. */
function getRasterStyle(theme: MapTheme, showPlaceLabels = true, ownShape = 0): maplibregl.StyleSpecification {
  const cut = (addresses: string[]) => (ownShape > 0 ? addresses.map((a) => ownTile(ownShape, a)) : addresses);
  const tiles: Record<MapTheme, string[]> = {
    satellite: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    ],
    plain: [],
    terrain: [
      'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
      'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
    ],
  };

  return {
    version: 8,
    name: `gazi-${theme}`,
    // No glyphs address: the browser draws the names itself, so they never wait for another website
    sources: {
      basemap: {
        type: 'raster',
        // The plain map hides this layer, but the source needs an address
        tiles: cut(theme === 'plain' ? tiles.satellite : tiles[theme]),
        tileSize: 256,
      },
      hybridLabels: {
        type: 'raster',
        tiles: cut([
          'https://mt0.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
          'https://mt1.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
          'https://mt2.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
          'https://mt3.google.com/vt/lyrs=h&hl=en&x={x}&y={y}&z={z}',
        ]),
        tileSize: 256,
      },
    },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': '#F6F8F8' } },
      {
        id: 'basemap-layer',
        type: 'raster',
        source: 'basemap',
        layout: { visibility: theme === 'plain' ? 'none' : 'visible' },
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
          visibility: showPlaceLabels && theme !== 'plain' ? 'visible' : 'none',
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
    : { top: 124, bottom: 84, left: 48, right: 48 };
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
  ownOnly = false,
  showPlaceLabels = true,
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
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const overviewGeoRef = useRef<any>(null);
  const stateGeoCacheRef = useRef<Record<string, any>>({});
  const shownPlaceRef = useRef('');
  const [mapReady, setMapReady] = useState(false);

  const cityBuilderModeRef = useRef(cityBuilderMode);
  cityBuilderModeRef.current = cityBuilderMode;

  const loadStateGeo = async (slug: string) => {
    if (!stateGeoCacheRef.current[slug]) {
      try {
        const res = await fetch(`./data/geo/states/${slug}.geojson`);
        stateGeoCacheRef.current[slug] = await res.json();
      } catch (err) {
        console.error('Failed to load state GeoJSON', err);
      }
    }
    return stateGeoCacheRef.current[slug];
  };

  /** The outlines of a telecaller's districts, from the state files, which hold every district */
  const loadOwnFeatures = async (): Promise<any[]> => {
    const slugs = Array.from(new Set(districts.map((d) => (d as any).stateSlug as string)));
    const files = await Promise.all(slugs.map(loadStateGeo));
    return files.flatMap((geo, i) => {
      const own = new Map(districts.filter((d) => (d as any).stateSlug === slugs[i]).map((d) => [d.name.toLowerCase(), d]));
      return (geo?.features || []).flatMap((f: any) => {
        const d = own.get(String(f.properties.district || f.properties.dt_nm || '').toLowerCase());
        return d ? [{ ...f, properties: { ...f.properties, st_nm: d.stateName, district: d.name } }] : [];
      });
    });
  };

  const ownKey = ownOnly ? districts.map((d) => d.id).join() : '';
  const ownShape = useMemo(
    () => (ownOnly ? setOwnShapes(loadOwnFeatures().then((list) => list.map((f) => f.geometry))) : 0),
    [ownOnly, ownKey]
  );
  const homeBox = useMemo(() => (ownOnly ? boundsOfDistricts(districts) : null), [ownOnly, ownKey]);
  const homeBounds: [[number, number], [number, number]] = homeBox
    ? [[homeBox[0], homeBox[1]], [homeBox[2], homeBox[3]]]
    : INDIA_FIT_BOUNDS;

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
      const arr = dZones.get(cz.zone.districtId) || [];
      arr.push(cz);
      dZones.set(cz.zone.districtId, arr);
      // A zone shared with a small neighbour colours that district too
      new Set(cz.zone.cities.map((c) => homeDistrictId(c.id))).forEach((home) => {
        if (home !== cz.zone.districtId) dZones.set(home, [...(dZones.get(home) || []), cz]);
      });
    });

    const dStatus = new Map<string, ZoneStatus>();
    const sBuckets = new Map<string, Set<ZoneStatus>>();

    districts.forEach((d) => {
      const list = dZones.get(d.id) || [];
      let status: ZoneStatus = 'plain';
      if (list.length > 0) {
        if (filterStatus !== 'all') {
          status = list.some((z) => z.status === filterStatus) ? filterStatus : 'plain';
        } else if (list.some((z) => z.status === 'expired')) {
          status = 'expired';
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
      else if (set.has('expired')) sStatus.set(s.id, 'expired');
      else if (set.has('red')) sStatus.set(s.id, 'red');
      else if (set.has('orange')) sStatus.set(s.id, 'orange');
      else if (set.has('green')) sStatus.set(s.id, 'green');
      else sStatus.set(s.id, 'available');
    });

    return { districtStatusMap: dStatus, stateStatusMap: sStatus, assignedMap: aMap };
  }, [computedZones, districts, states, assignments, filterStatus]);

  const clearMarkers = () => {
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getRasterStyle(theme, showPlaceLabels, ownShape),
      bounds: homeBounds,
      fitBoundsOptions: { padding: getResponsivePadding() },
      minZoom: 1.5,
      maxZoom: 16,
      pitch: 0,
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
        'zone-labels-layer',
        'pincode-dots',
        'pincode-labels-layer',
        'city-dots',
        'city-labels-layer',
        'city-poly-fill',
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
          // While towns are being picked, a zone's name must not take the tap
          if (layerId === 'zone-labels-layer' && cityBuilderModeRef.current) continue;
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
    const nextStyle = getRasterStyle(theme, showPlaceLabels, ownShape);
    const nextTiles = (nextStyle.sources.basemap as any).tiles;
    const basemap = nextStyle.layers.find((l) => l.id === 'basemap-layer') as any;
    if (src && typeof (src as any).setTiles === 'function') {
      (src as any).setTiles(nextTiles);
      if (ownOnly) (map.getSource('hybridLabels') as any)?.setTiles((nextStyle.sources.hybridLabels as any).tiles);
      map.setLayoutProperty('basemap-layer', 'visibility', basemap.layout.visibility);
      Object.entries(basemap.paint).forEach(([key, value]) => map.setPaintProperty('basemap-layer', key as any, value as any));
      Object.entries(FILL_LAYERS).forEach(([id, prop]) => {
        if (map.getLayer(id)) map.setPaintProperty(id, 'fill-opacity', fillOpacity(prop, theme));
      });
      if (map.getLayer('basemap-hybrid-labels')) {
        map.setLayoutProperty('basemap-hybrid-labels', 'visibility', showPlaceLabels && theme !== 'plain' ? 'visible' : 'none');
        map.setPaintProperty('basemap-hybrid-labels', 'raster-opacity', theme === 'satellite' ? 0.96 : 0.72);
      }
    } else {
      map.setStyle(nextStyle);
    }
  }, [theme, showPlaceLabels, mapReady, ownShape]);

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
      // Fresh data redraws the layers but leaves the camera where the user moved it
      const place = [level, level === 'india' ? ownKey : '', selectedState?.id, selectedDistrict?.id, selectedZone?.zone.id, selectedCity?.id, selectedPincode?.code].join('|');
      const moveCamera = (kind: 'fitBounds' | 'flyTo', ...args: any[]) => {
        if (shownPlaceRef.current === place) return;
        shownPlaceRef.current = place;
        (map as any)[kind](...args);
      };

      // ================= LEVEL 1: INDIA MAP (EACH STATE IN ITS OWN COLOUR) =================
      if (level === 'india' && overviewGeoRef.current) {
        const shownFeatures = ownOnly ? await loadOwnFeatures() : overviewGeoRef.current.features;
        if (cancelled) return;
        const stateLookupByName = new Map(states.map((s) => [s.name.toLowerCase(), s]));
        const distLookupByKey = new Map(
          districts.map((d) => [`${d.stateName.toLowerCase()}::${d.name.toLowerCase()}`, d])
        );

        const enrichedFeatures = shownFeatures.map((f: any) => {
          const stName = String(f.properties.st_nm || '');
          const dtName = String(f.properties.district || '');
          const stObj = stateLookupByName.get(stName.toLowerCase());
          const dtObj = distLookupByKey.get(`${stName.toLowerCase()}::${dtName.toLowerCase()}`);

          const dStatus: ZoneStatus = dtObj ? districtStatusMap.get(dtObj.id) || 'plain' : 'plain';
          const sStatus: ZoneStatus = stObj ? stateStatusMap.get(stObj.id) || 'plain' : 'plain';
          const isHighPopWhitespace =
            whitespaceMode && dtObj && dStatus === 'plain' && dtObj.population >= 1500000;

          // If filtering by a status (e.g. Red), highlight matching districts; otherwise each state has its own colour
          const fillColor =
            filterStatus !== 'all'
              ? dStatus === filterStatus
                ? MAP_STATUS_COLORS[filterStatus]
                : MAP_STATUS_COLORS.plain
              : isHighPopWhitespace
                ? '#facc15'
                : getDistinctStateColor(stObj?.id || stName);

          const opacity =
            filterStatus !== 'all'
              ? dStatus === filterStatus
                ? 0.85
                : 0.3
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
            'fill-opacity': fillOpacity('fillOpacity', themeRef.current),
          },
        });

        // Subtle inner lines + Crisp White State Borders (like the reference image)
        map.addLayer({
          id: 'india-state-border',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': '#ffffff',
            'line-width': 0.8,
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
            ownOnly
              ? ''
              : stTelecallers.length === 1
              ? `\n${stTelecallers[0]}`
              : stTelecallers.length === 2
                ? `\n${stTelecallers.join(', ')}`
                : stTelecallers.length > 2
                  ? `\n${stTelecallers.length} Telecallers`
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
            'text-color': CITY_LABEL,
            'text-halo-color': LABEL_HALO,
            'text-halo-width': 1.8,
          },
        });

        moveCamera('fitBounds', homeBounds, { padding: pad, pitch: 0, bearing: 0, duration: 900 });
        return;
      }

      let selectedDistrictRing: [number, number][] | undefined;

      // ================= LEVEL 2: STATE MAP (DISTRICTS COLORED BY STATUS + WHITE BORDERS) =================
      if (selectedState) {
        const slug = (selectedState as any).slug;
        const wholeState = await loadStateGeo(slug);
        if (cancelled || !wholeState) return;

        const stateDistricts = districts.filter((d) => d.stateId === selectedState.id);
        const byGeoName = new Map(stateDistricts.map((d) => [d.name.toLowerCase(), d]));
        const stateGeo = ownOnly
          ? {
              features: wholeState.features.filter((f: any) =>
                byGeoName.has(String(f.properties.district || f.properties.dt_nm || '').toLowerCase())
              ),
            }
          : wholeState;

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

        const geoName = (f: any) => String(f.properties.district || f.properties.dt_nm || '');
        const statusOf = (f: any): ZoneStatus => {
          const d = byGeoName.get(geoName(f).toLowerCase());
          return (d && districtStatusMap.get(d.id)) || 'plain';
        };
        const shadesFor = (features: any[], spread: boolean) =>
          pickDistrictShades(features.map((f) => ({ id: geoName(f), geometry: f.geometry })), ZONE_SHADE_COUNT, spread);
        const openShades = level === 'state' ? shadesFor(stateGeo.features, true) : null;
        // Active districts are few, so they stay plain green unless two of them touch
        const activeShades =
          level === 'state' ? shadesFor(stateGeo.features.filter((f: any) => statusOf(f) === 'green'), false) : null;

        const distFeatures = featuresToShow.map((f: any) => {
          const dName = geoName(f);
          const dObj = byGeoName.get(dName.toLowerCase());
          const status = statusOf(f);
          const isWhitespace = whitespaceMode && dObj && status === 'plain' && dObj.population >= 1500000;

          // The hue is the status; touching districts of one status differ in how light or dark it is
          const shades = status === 'green' ? activeShades : openShades;
          const shade = shades && status !== 'plain' ? zoneFillShade(status, shades.get(dName)) : null;
          const fillColor = isWhitespace ? '#facc15' : shade?.color || MAP_STATUS_COLORS[status];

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
                      ? Math.max(0.82, shade?.opacity || 0)
                      : 0.2
                    : status === 'plain'
                      ? isWhitespace
                        ? 0.55
                        : 0.36
                      : Math.max(0.72, shade?.opacity || 0)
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
            'fill-opacity': fillOpacity('opacity', themeRef.current),
          },
        });

        // White borders between districts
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
            // On a telecaller's own map the name would only repeat
            const isAssigned = !ownOnly && mgr && mgr !== 'Unassigned';
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: d.center },
              properties: {
                districtId: d.id,
                sortKey: isAssigned ? 0 : 10,
                label: `${d.name}\n${isJoinedDistrict(d) ? districtPopLabel(d) : `${formatLakhs(d.population)} · ${formatIN(d.areaKm2)} km²`}${isAssigned ? `\n${mgr}` : ''}`,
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
              'text-color': CITY_LABEL,
              'text-halo-color': LABEL_HALO,
              'text-halo-width': 1.9,
            },
          });

          const sb = (selectedState as any).bbox;
          if (sb) {
            moveCamera('fitBounds', [[sb[0], sb[1]], [sb[2], sb[3]]], { padding: pad, pitch: 0, bearing: 0, duration: 900 });
          } else {
            moveCamera('flyTo', { center: selectedState.center, zoom: selectedState.zoom, pitch: 0, duration: 900 });
          }
          return;
        }
      }

      // ================= LEVEL 3+: DISTRICT ZONES -> CITIES -> PINCODES -> VILLAGES =================
      if (selectedDistrict) {
        const slug = (selectedState as any)?.slug || (selectedDistrict as any)?.stateSlug || '';
        const talukaFeatures: any[] = slug ? await loadTalukaFeatures(slug).catch(() => []) : [];
        if (cancelled) return;

        const distZones = computedZones.filter(
          (cz) =>
            cz.zone.districtId === selectedDistrict.id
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
        getUncoveredCities(selectedDistrict, zonedCitiesList).forEach((c) => allCitiesMap.set(c.id, c));
        const allDistrictCities = Array.from(allCitiesMap.values());

        // Real LGD sub-district boundaries, the same as in the poster, certificate and Zone Studio
        const {
          geomById: cityGeomById,
          ringById: cityPolyById,
          hasReal: hasAnyRealCityGeom,
        } = shapeTalukas(allDistrictCities, talukaFeatures, selectedDistrict.name, districtParentRing);

        const cityToZoneId = new Map<string, string>();
        allDistrictCities.forEach((city) => {
          const zList = cityZoneMap.get(city.id) || [];
          if (zList[0]) cityToZoneId.set(city.id, zList[0].zone.id);
        });
        const zoneShades = pickZoneShades(
          distZones.map((cz) => cz.zone.id),
          allDistrictCities,
          cityPolyById,
          cityToZoneId,
          getDistrictNear(selectedDistrict),
          ZONE_SHADE_COUNT
        );
        const zoneShade = (cz: ZoneComputed) => zoneFillShade(cz.status, zoneShades.get(cz.zone.id));
        const zoneFill = (cz: ZoneComputed) => zoneShade(cz).color;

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
            const parts = cz.zone.cities.map((c) => cityGeomById.get(c.id)).filter(Boolean) as any[];
            const poly = voronoiPolyById.get(cz.zone.id) || cz.zone.polygon;
            if (parts.length === 0 && (!poly || poly.length < 4)) return null;
            return {
              type: 'Feature',
              geometry:
                parts.length > 0
                  ? {
                      type: 'MultiPolygon',
                      coordinates: parts.flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)),
                    }
                  : { type: 'Polygon', coordinates: [poly] },
              properties: {
                zoneId: cz.zone.id,
                fillColor: zoneFill(cz),
                opacity: level === 'district' ? (visible ? 0.3 : 0.1) : 0.28,
              },
              _centroid: zoneLabelPoint(cz.zone.cities, cityPolyById) || computePolygonCentroid(poly!),
              _cz: cz,
            };
          })
          .filter(Boolean) as Array<any>;

        // Render bordered City Polygons & City-Aligned Zone Outer Borders at District level (ZERO random cuts through Cities!)
        if (level === 'district' && allDistrictCities.length > 0) {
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
                ? PICKED
                : primaryZone
                  ? zoneFill(primaryZone)
                  : getDistinctStateColor(city.id);
              return {
                type: 'Feature',
                geometry: geom || { type: 'Polygon', coordinates: [poly] },
                properties: {
                  cityId: city.id,
                  fillColor,
                  opacity: isPicked ? 0.78 : visible ? (primaryZone ? zoneShade(primaryZone).opacity : 0.48) : 0.14,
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
              'fill-opacity': fillOpacity('opacity', themeRef.current),
            },
          });

          // Faint lines between Talukas, a thick white one around each Zone
          const { zoneOuterEdges, internalCityEdges } = buildCityGroupedZoneEdges(
            allDistrictCities,
            cityPolyById,
            cityToZoneId
          );
          if (hasAnyRealCityGeom) {
            map.addLayer({
              id: 'city-poly-line',
              type: 'line',
              source: 'city-poly-src',
              paint: { 'line-color': 'rgba(255,255,255,0.5)', 'line-width': 0.8 },
            });
          }
          {
            if (!hasAnyRealCityGeom && internalCityEdges.length > 0) {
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
                  'line-color': '#ffffff',
                  'line-width': 1.4,
                  'line-dasharray': [2.5, 2],
                },
              });
            }

            if (distZones.length > 0 && zoneOuterEdges.length > 0) {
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
                  fillColor: pZone ? zoneFill(pZone) : getDistinctStateColor(selectedCity.id),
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
                  fillColor: zoneFill(selectedZone),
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
              'fill-opacity': fillOpacity('opacity', themeRef.current),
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

          // One label per zone with the people of the WHOLE zone; its Talukas and areas only show their own name and people
          const zoneTotals: any[] = zoneFeatures.map((f) => {
            const { zone, status, daysLeft } = f._cz as ZoneComputed;
            const num = Number(zone.id.match(/Z(\d+)$/i)?.[1] || 1);
            const state = !zone.distributor ? 'OPEN' : status === 'expired' ? 'expired' : `${daysLeft}d`;
            const who = zone.managedBy && zone.managedBy !== 'Unassigned' ? ` · ${zone.managedBy}` : '';
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: f._centroid },
              properties: {
                zoneId: zone.id,
                label: `ZONE ${num} · ${state}\n${formatLakhs(zone.population)} people\n${formatIN(zone.areaKm2)} km²${who}`,
                shortLabel: `ZONE ${num}\n${formatLakhs(zone.population)}\n${formatIN(zone.areaKm2)} km²`,
              },
            };
          });

          allDistrictCities.forEach((city) => {
            const zonesForCity = cityZoneMap.get(city.id) || [];
            const primaryZone = zonesForCity[0];
            const isPicked = selectedBuilderCityIds.includes(city.id);
            const dotColor = isPicked
              ? PICKED
              : primaryZone
                ? MAP_STATUS_COLORS[primaryZone.status]
                : '#ffffff';
            const poly = cityPolyById.get(city.id);
            const [labelLng, labelLat] = poly ? computePolygonCentroid(poly) : [city.lng, city.lat];
            const zNum = primaryZone?.zone.id.match(/Z(\d+)$/i)?.[1];
            const distOwner = assignedMap.get(selectedDistrict.id) || 'Unassigned';
            const zoneMgr =
              primaryZone && primaryZone.zone.managedBy && primaryZone.zone.managedBy !== 'Unassigned'
                ? primaryZone.zone.managedBy
                : distOwner;
            const tcShort = zoneMgr !== 'Unassigned' ? ` · ${zoneMgr}` : '';
            const zBadge = primaryZone
              ? ` · Z${Number(zNum || 1)}`
              : '';
            const isWholeZone = primaryZone?.zone.cities.length === 1;

            cityPointFeatures.push({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [labelLng, labelLat] },
              properties: {
                cityId: city.id,
                dotColor,
                strokeColor: isPicked ? '#a7f3d0' : OUTLINE,
                radius: isPicked ? 7 : 4.5,
                label: `${isPicked ? '✓ ' : ''}${city.name}${zBadge}${
                  // The zone's own label already gives these figures when the zone is this one place
                  isWholeZone ? '' : `\n${formatLakhs(city.population)}${primaryZone ? '' : ` · ${formatIN(city.areaKm2)} km²${tcShort}`}`
                }`,
              },
            });

            // An area carries its pincode in its own name
            if (isNaturalArea(city.id)) return;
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
                'text-color': CITY_LABEL,
                'text-halo-color': LABEL_HALO,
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
                'circle-color': PIN_DOT,
                'circle-stroke-color': OUTLINE,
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
                'text-color': PIN_LABEL,
                'text-halo-color': LABEL_HALO,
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

          // The zone names lie on top, so they are placed first and smaller names give way
          if (zoneTotals.length > 0) {
            map.addSource('zone-labels-src', {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: zoneTotals },
            });
            map.addLayer({
              id: 'zone-labels-layer',
              type: 'symbol',
              source: 'zone-labels-src',
              layout: {
                // Many zones or a phone: the short text, so that every zone's people fit; zooming in gives the rest
                'text-field': (zoneTotals.length > 8 || window.innerWidth < 700
                  ? ['step', ['zoom'], ['get', 'shortLabel'], 12, ['get', 'label']]
                  : ['get', 'label']) as any,
                'text-size': zoneTotals.length > 8 ? 11 : 12,
                'text-font': ['Open Sans Semibold'],
                'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'],
                'text-radial-offset': 0.4,
                'text-line-height': 1.05,
                'text-padding': 0,
              },
              paint: {
                'text-color': VILLAGE_LABEL,
                'text-halo-color': LABEL_HALO,
                'text-halo-width': 2.2,
              },
            });
          }

          const bbox = selectedDistrict.bbox;
          if (bbox) {
            moveCamera('fitBounds', [[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: pad, pitch: 0, duration: 900, maxZoom: 11.4 });
          } else {
            moveCamera('flyTo', { center: selectedDistrict.center, zoom: 9.2, pitch: 0, duration: 900 });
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
                dotColor: MAP_STATUS_COLORS[selectedZone.status],
                strokeColor: OUTLINE,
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
              'text-color': CITY_LABEL,
              'text-halo-color': LABEL_HALO,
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
                'circle-color': VILLAGE_DOT,
                'circle-stroke-color': OUTLINE,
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
                'text-color': VILLAGE_LABEL,
                'text-halo-color': LABEL_HALO,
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

          moveCamera('flyTo', { center: selectedZone.zone.center, zoom: 10.1, pitch: 0, duration: 900 });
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
                      fillColor: cityZones[0] ? zoneFill(cityZones[0]) : MAP_STATUS_COLORS.available,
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
                'fill-opacity': fillOpacity('opacity', themeRef.current),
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
                dotColor: cityZones[0] ? MAP_STATUS_COLORS[cityZones[0].status] : PIN_DOT,
                strokeColor: OUTLINE,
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
              'text-color': CITY_LABEL,
              'text-halo-color': LABEL_HALO,
              'text-halo-width': 2.2,
            },
          });

          if (cityZones.length > 0) {
            const zLabels = cityZones.map((cz, idx) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [cCenterLng, cCenterLat + 0.032 + idx * 0.024] },
              properties: {
                zoneId: cz.zone.id,
                label: `${cz.zone.name} (${cz.zone.distributor ? `${cz.zone.distributor.firmName} · ${cz.status === 'expired' ? 'expired' : `${cz.daysLeft}d`}` : 'AVAILABLE'})\nBy ${cz.zone.managedBy} · ${formatLakhs(cz.zone.population)} · ${formatIN(cz.zone.areaKm2)} km²`,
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
                'text-color': VILLAGE_LABEL,
                'text-halo-color': LABEL_HALO,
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
                'circle-color': PIN_DOT,
                'circle-stroke-color': OUTLINE,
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
                'text-color': PIN_LABEL,
                'text-halo-color': LABEL_HALO,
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
                'circle-color': VILLAGE_DOT,
                'circle-stroke-color': OUTLINE,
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
                'text-color': VILLAGE_LABEL,
                'text-halo-color': LABEL_HALO,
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

          moveCamera('flyTo', { center: [cCenterLng, cCenterLat], zoom: 11.1, pitch: 0, duration: 900 });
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
              'circle-color': PIN_DOT,
              'circle-stroke-color': OUTLINE,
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
              'text-color': PIN_LABEL,
              'text-halo-color': LABEL_HALO,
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
                'circle-color': VILLAGE_DOT,
                'circle-stroke-color': OUTLINE,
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
                'text-color': VILLAGE_LABEL,
                'text-halo-color': LABEL_HALO,
                'text-halo-width': 1.8,
              },
            });
          }

          moveCamera('flyTo', { center: [selectedPincode.lng, selectedPincode.lat], zoom: 12.6, pitch: 0, duration: 900 });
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
    ownOnly,
    cityBuilderMode,
    selectedBuilderCityIds,
  ]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
