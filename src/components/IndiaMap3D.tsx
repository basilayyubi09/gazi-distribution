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
import { formatIN, formatLakhs, STATUS_COLORS } from '../utils/zoneLogic';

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
  onSelectState: (stateId: string) => void;
  onSelectDistrict: (districtId: string) => void;
  onSelectZone: (zoneId: string) => void;
  onSelectCity: (cityId: string) => void;
  onSelectPincode: (code: string) => void;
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
        attribution:
          theme === 'satellite'
            ? 'Esri World Imagery'
            : theme === 'dark'
              ? 'CARTO Dark'
              : 'OpenStreetMap',
      },
    },
    layers: [
      {
        id: 'basemap-layer',
        type: 'raster',
        source: 'basemap',
        paint: {
          'raster-brightness-max': theme === 'satellite' ? 0.92 : 1,
          'raster-contrast': theme === 'satellite' ? 0.08 : 0,
        },
      },
    ],
  };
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
  const [hoverInfo, setHoverInfo] = useState<{
    title: string;
    subtitle: string;
    extra?: string;
    color?: string;
    x: number;
    y: number;
  } | null>(null);

  // Latest callbacks in refs so MapLibre event listeners never go stale
  const callbacksRef = useRef({
    onSelectState,
    onSelectDistrict,
    onSelectZone,
    onSelectCity,
    onSelectPincode,
  });
  callbacksRef.current = {
    onSelectState,
    onSelectDistrict,
    onSelectZone,
    onSelectCity,
    onSelectPincode,
  };

  // Compute live status per district & per state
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
      if (!set || set.size === 0) {
        sStatus.set(s.id, 'plain');
      } else if (filterStatus !== 'all') {
        sStatus.set(s.id, set.has(filterStatus) ? filterStatus : 'plain');
      } else if (set.has('red')) {
        sStatus.set(s.id, 'red');
      } else if (set.has('orange')) {
        sStatus.set(s.id, 'orange');
      } else if (set.has('green')) {
        sStatus.set(s.id, 'green');
      } else {
        sStatus.set(s.id, 'available');
      }
    });

    return { districtStatusMap: dStatus, stateStatusMap: sStatus, assignedMap: aMap };
  }, [computedZones, districts, states, assignments, filterStatus, myAssignedOnly, currentUserName]);

  // Helper: clear DOM markers
  const clearMarkers = () => {
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
  };

  // Initialize MapLibre GL JS 3D Map
  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getRasterStyle(theme),
      center: [79.0, 22.3],
      zoom: 3.7,
      pitch: 24,
      bearing: 0,
      maxPitch: 70,
      dragRotate: true,
      touchPitch: true,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('load', async () => {
      try {
        (map as any).setProjection({ type: 'globe' });
      } catch {
        // Fallback if projection unsupported
      }

      // Load India Overview GeoJSON once
      if (!overviewGeoRef.current) {
        try {
          const res = await fetch('./data/geo/india_overview.geojson');
          overviewGeoRef.current = await res.json();
        } catch (err) {
          console.error('Failed to load india_overview.geojson', err);
        }
      }

      // Register layer event listeners once to prevent duplicate handlers on drill-down
      map.on('mousemove', 'india-fill', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const p = e.features?.[0]?.properties;
        if (p) {
          setHoverInfo({
            title: `${p.st_nm} (${p.district})`,
            subtitle: `State Pop: ${formatLakhs(Number(p.population))} · Area: ${formatIN(Number(p.areaKm2))} km²`,
            extra: `${p.districtsCount} Districts · Click to fly into ${p.st_nm}`,
            color: p.fillColor,
            x: e.point.x,
            y: e.point.y,
          });
        }
      });
      map.on('mouseleave', 'india-fill', () => {
        map.getCanvas().style.cursor = '';
        setHoverInfo(null);
      });
      map.on('click', 'india-fill', (e) => {
        const stId = e.features?.[0]?.properties?.stateId;
        if (stId) callbacksRef.current.onSelectState(String(stId));
      });

      map.on('mousemove', 'dist-extrusion', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const p = e.features?.[0]?.properties;
        if (p) {
          setHoverInfo({
            title: `${p.districtName} District`,
            subtitle: `Pop: ${formatIN(Number(p.population))} · Area: ${formatIN(Number(p.areaKm2))} km²`,
            extra: `Cities: ${p.citiesCount} · Pincodes: ${p.pincodesCount} · By: ${p.managedBy}`,
            color: p.fillColor,
            x: e.point.x,
            y: e.point.y,
          });
        }
      });
      map.on('mouseleave', 'dist-extrusion', () => {
        map.getCanvas().style.cursor = '';
        setHoverInfo(null);
      });
      map.on('click', 'dist-extrusion', (e) => {
        const dId = e.features?.[0]?.properties?.districtId;
        if (dId) callbacksRef.current.onSelectDistrict(String(dId));
      });

      map.on('click', 'zone-extrusion', (e) => {
        const zId = e.features?.[0]?.properties?.zoneId;
        if (zId) callbacksRef.current.onSelectZone(String(zId));
      });
      map.on('mousemove', 'zone-extrusion', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'zone-extrusion', () => {
        map.getCanvas().style.cursor = '';
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      clearMarkers();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Theme switch (updates basemap tiles without destroying state)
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
      map.once('styledata', () => {
        try {
          (map as any).setProjection({ type: 'globe' });
        } catch {
          // ignore
        }
      });
    }
  }, [theme, mapReady]);

  // Render active map layers & camera flight whenever drill-down level or data updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    let cancelled = false;

    const renderLayers = async () => {
      clearMarkers();

      // Remove existing overlay layers/sources cleanly
      const layerIds = [
        'india-fill',
        'india-line',
        'state-labels-layer',
        'dist-extrusion',
        'dist-line',
        'dist-labels-layer',
        'zone-extrusion',
        'zone-line',
      ];
      layerIds.forEach((id) => {
        if (map.getLayer(id)) map.removeLayer(id);
      });
      ['india-src', 'state-labels-src', 'dist-src', 'dist-labels-src', 'zone-src'].forEach((id) => {
        if (map.getSource(id)) map.removeSource(id);
      });

      // ================= LEVEL 1: ALL-INDIA 3D GLOBE =================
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

          const status: ZoneStatus = stObj ? stateStatusMap.get(stObj.id) || 'plain' : 'plain';
          const isHighPopWhitespace =
            whitespaceMode && dtObj && status === 'plain' && dtObj.population >= 1500000;
          const color = isHighPopWhitespace ? '#eab308' : STATUS_COLORS[status].hex;
          const opacity =
            filterStatus !== 'all'
              ? status === filterStatus
                ? 0.78
                : 0.14
              : status === 'plain'
                ? isHighPopWhitespace
                  ? 0.62
                  : 0.25
                : 0.68;

          return {
            ...f,
            properties: {
              ...f.properties,
              stateId: stObj?.id || '',
              areaKm2: stObj?.areaKm2 || 0,
              population: stObj?.population || 0,
              districtsCount: stObj?.districtsCount || 0,
              fillColor: color,
              fillOpacity: opacity,
              status,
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

        map.addLayer({
          id: 'india-line',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': 'rgba(255,255,255,0.38)',
            'line-width': 0.8,
          },
        });

        // Clean State Labels directly on the 3D globe
        const stateLabelFeatures = states.map((s) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: s.center },
          properties: {
            stateId: s.id,
            label: `${s.name}\n${formatLakhs(s.population)}`,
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
            'text-halo-color': 'rgba(6, 17, 14, 0.9)',
            'text-halo-width': 1.6,
          },
        });

        setHoverInfo(null);
        map.flyTo({ center: [79.0, 22.3], zoom: 3.85, pitch: 26, bearing: 0, duration: 1200 });
        return;
      }

      // ================= LEVEL 2+: STATE GEOJSON (DISTRICTS) =================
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

        const distFeatures = stateGeo.features.map((f: any) => {
          const dName = String(f.properties.district || f.properties.dt_nm || '');
          const dObj = byGeoName.get(dName.toLowerCase());
          const status: ZoneStatus = dObj ? districtStatusMap.get(dObj.id) || 'plain' : 'plain';
          const isWhitespace = whitespaceMode && dObj && status === 'plain' && dObj.population >= 1500000;
          const color = isWhitespace ? '#eab308' : STATUS_COLORS[status].hex;
          const isFocusedDist = selectedDistrict && dObj?.id === selectedDistrict.id;
          const height =
            level === 'state'
              ? status === 'plain'
                ? isWhitespace
                  ? 9000
                  : 2200
                : status === 'red'
                  ? 22000
                  : 14000
              : isFocusedDist
                ? 800
                : 200;

          return {
            ...f,
            properties: {
              ...f.properties,
              districtId: dObj?.id || '',
              districtName: dObj?.name || dName,
              population: dObj?.population || 0,
              areaKm2: dObj?.areaKm2 || 0,
              citiesCount: dObj?.citiesCount || 0,
              pincodesCount: dObj?.pincodesCount || 0,
              villagesCount: dObj?.villagesCount || 0,
              managedBy: (dObj && assignedMap.get(dObj.id)) || dObj?.managedBy || 'Unassigned',
              fillColor: color,
              height,
              status,
              opacity:
                level === 'state'
                  ? filterStatus !== 'all'
                    ? status === filterStatus
                      ? 0.85
                      : 0.2
                    : 0.78
                  : isFocusedDist
                    ? 0.28
                    : 0.12,
            },
          };
        });

        map.addSource('dist-src', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: distFeatures },
        });

        map.addLayer({
          id: 'dist-extrusion',
          type: 'fill-extrusion',
          source: 'dist-src',
          paint: {
            'fill-extrusion-color': ['get', 'fillColor'],
            'fill-extrusion-height': ['get', 'height'],
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': ['get', 'opacity'],
          },
        });

        map.addLayer({
          id: 'dist-line',
          type: 'line',
          source: 'dist-src',
          paint: {
            'line-color': '#ffffff',
            'line-width': level === 'state' ? 1.4 : 2.2,
            'line-opacity': level === 'state' ? 0.65 : 0.9,
          },
        });

        if (level === 'state') {
          const distLabels = stateDistricts.map((d) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: d.center },
            properties: {
              label: `${d.name}\n${formatLakhs(d.population)}`,
            },
          }));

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
              'text-padding': 3,
            },
            paint: {
              'text-color': '#f8fafc',
              'text-halo-color': 'rgba(6, 17, 14, 0.92)',
              'text-halo-width': 1.5,
            },
          });

          setHoverInfo(null);
          map.flyTo({
            center: selectedState.center,
            zoom: selectedState.zoom,
            pitch: 46,
            bearing: -8,
            duration: 1200,
          });
          return;
        }
      }

      // ================= LEVEL 3+: DISTRICT ZONES (3D EXTRUDED TERRITORIES) =================
      if (selectedDistrict) {
        const distZones = computedZones.filter(
          (cz) =>
            cz.zone.districtId === selectedDistrict.id &&
            (!myAssignedOnly || cz.zone.managedBy.toLowerCase() === currentUserName.toLowerCase())
        );

        const zoneFeatures = distZones
          .filter((cz) => cz.zone.polygon && cz.zone.polygon.length >= 4)
          .map((cz) => {
            const isSelected = selectedZone?.zone.id === cz.zone.id;
            const visible = filterStatus === 'all' || cz.status === filterStatus;
            const baseHeight = cz.status === 'red' ? 9500 : cz.status === 'orange' ? 7000 : cz.status === 'green' ? 6000 : 3500;
            return {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [cz.zone.polygon!] },
              properties: {
                zoneId: cz.zone.id,
                name: cz.zone.name,
                status: cz.status,
                fillColor: STATUS_COLORS[cz.status].hex,
                height: isSelected ? baseHeight + 3500 : baseHeight,
                opacity: visible ? (isSelected ? 0.88 : 0.72) : 0.15,
              },
            };
          });

        if (zoneFeatures.length > 0) {
          map.addSource('zone-src', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: zoneFeatures as any },
          });

          map.addLayer({
            id: 'zone-extrusion',
            type: 'fill-extrusion',
            source: 'zone-src',
            paint: {
              'fill-extrusion-color': ['get', 'fillColor'],
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-base': 400,
              'fill-extrusion-opacity': ['get', 'opacity'],
            },
          });

          map.addLayer({
            id: 'zone-line',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': '#ffffff',
              'line-width': 2.2,
            },
          });
        }

        // Render Floating 3D Zone Badges directly over each Zone on the Map!
        distZones.forEach((cz) => {
          if (filterStatus !== 'all' && cz.status !== filterStatus) return;
          const el = document.createElement('button');
          const m = STATUS_COLORS[cz.status];
          const isSel = selectedZone?.zone.id === cz.zone.id;
          el.className = `text-left rounded-xl px-2.5 py-1.5 shadow-xl border transition-transform hover:scale-105 cursor-pointer ${
            isSel ? 'ring-2 ring-white scale-105' : ''
          } ${cz.status === 'red' ? 'pulse-red-dot' : ''}`;
          el.style.background = 'rgba(8, 14, 18, 0.88)';
          el.style.backdropFilter = 'blur(10px)';
          el.style.borderColor = m.hex;
          el.style.minWidth = '155px';
          el.style.maxWidth = '200px';
          el.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px;">
              <span style="font-family:monospace;font-size:10px;font-weight:800;color:#fff;">${cz.zone.id}</span>
              <span style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;background:${m.hex};color:${cz.status==='red'?'#fff':'#06110e'};">
                ${cz.zone.distributor ? `${cz.daysLeft}d left` : 'AVAILABLE'}
              </span>
            </div>
            <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${cz.zone.distributor ? cz.zone.distributor.firmName : cz.zone.name}
            </div>
            <div style="font-size:10px;color:#94a3b8;display:flex;justify-content:space-between;gap:6px;margin-top:2px;">
              <span>${formatLakhs(cz.zone.population)}</span>
              <span style="color:#cbd5e1;font-weight:600;">By ${cz.zone.managedBy.split(' ')[0]}</span>
            </div>
          `;
          el.onclick = (ev) => {
            ev.stopPropagation();
            callbacksRef.current.onSelectZone(cz.zone.id);
          };
          const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat(cz.zone.center)
            .addTo(map);
          markersRef.current.push(marker);
        });

        // ================= LEVEL 4+: CITIES, PINCODES & VILLAGES ON MAP =================
        if (selectedZone && (level === 'zone' || level === 'city' || level === 'pincode')) {
          selectedZone.zone.cities.forEach((city) => {
            const cEl = document.createElement('button');
            const isCitySel = selectedCity?.id === city.id;
            cEl.className = `px-2.5 py-1 rounded-full text-xs font-bold shadow-lg border cursor-pointer transition ${
              isCitySel
                ? 'bg-emerald-500 text-slate-950 border-white scale-110'
                : 'bg-slate-900/90 text-emerald-300 border-emerald-400/60 hover:bg-emerald-500/20'
            }`;
            cEl.textContent = `${city.name} (${city.areaKm2} km²)`;
            cEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectCity(city.id);
            };
            const m = new maplibregl.Marker({ element: cEl, anchor: 'bottom' })
              .setLngLat([city.lng, city.lat])
              .addTo(map);
            markersRef.current.push(m);
          });
        }

        if (selectedCity && (level === 'city' || level === 'pincode')) {
          selectedCity.pincodes.forEach((pin) => {
            const pEl = document.createElement('button');
            const isPinSel = selectedPincode?.code === pin.code;
            pEl.className = `px-2 py-0.5 rounded-lg font-mono text-xs font-bold shadow-lg border cursor-pointer transition ${
              isPinSel
                ? 'bg-sky-400 text-slate-950 border-white scale-110'
                : 'bg-slate-950/90 text-sky-300 border-sky-400/60 hover:bg-sky-500/20'
            }`;
            pEl.textContent = `PIN ${pin.code}`;
            pEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectPincode(pin.code);
            };
            const m = new maplibregl.Marker({ element: pEl, anchor: 'top' })
              .setLngLat([pin.lng, pin.lat])
              .addTo(map);
            markersRef.current.push(m);
          });
        }

        if (selectedPincode && level === 'pincode') {
          selectedPincode.villages.forEach((vName, idx) => {
            const angle = (idx / Math.max(1, selectedPincode.villages.length)) * Math.PI * 2;
            const vLng = selectedPincode.lng + Math.cos(angle) * 0.018;
            const vLat = selectedPincode.lat + Math.sin(angle) * 0.015;
            const vEl = document.createElement('div');
            vEl.className =
              'px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-400/95 text-slate-950 shadow-md border border-white/60';
            vEl.textContent = vName;
            const m = new maplibregl.Marker({ element: vEl, anchor: 'center' })
              .setLngLat([vLng, vLat])
              .addTo(map);
            markersRef.current.push(m);
          });
        }

        // Camera Fly-To target
        if (selectedPincode && level === 'pincode') {
          map.flyTo({ center: [selectedPincode.lng, selectedPincode.lat], zoom: 12.6, pitch: 58, bearing: 18, duration: 1100 });
        } else if (selectedCity && level === 'city') {
          map.flyTo({ center: [selectedCity.lng, selectedCity.lat], zoom: 11.2, pitch: 55, bearing: 12, duration: 1100 });
        } else if (selectedZone && level === 'zone') {
          map.flyTo({ center: selectedZone.zone.center, zoom: 10.1, pitch: 52, bearing: 6, duration: 1100 });
        } else {
          const bbox = selectedDistrict.bbox;
          if (bbox) {
            map.fitBounds(
              [
                [bbox[0], bbox[1]],
                [bbox[2], bbox[3]],
              ],
              { padding: 70, pitch: 50, bearing: -6, duration: 1200, maxZoom: 11.3 }
            );
          } else {
            map.flyTo({ center: selectedDistrict.center, zoom: 9.2, pitch: 50, duration: 1200 });
          }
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
  ]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Crisp Floating Hover Tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none fixed z-30 hud-glass rounded-xl px-3 py-2 text-xs max-w-[260px]"
          style={{ left: Math.min(window.innerWidth - 275, hoverInfo.x + 16), top: Math.max(70, hoverInfo.y - 16) }}
        >
          <div className="flex items-center gap-2">
            {hoverInfo.color && (
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: hoverInfo.color }} />
            )}
            <span className="font-bold text-white truncate">{hoverInfo.title}</span>
          </div>
          <div className="text-slate-300 mt-0.5">{hoverInfo.subtitle}</div>
          {hoverInfo.extra && <div className="text-emerald-300 mt-0.5 font-medium">{hoverInfo.extra}</div>}
        </div>
      )}
    </div>
  );
};
