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

const STATE_BORDER_PALETTE = [
  '#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185',
  '#2dd4bf', '#facc15', '#60a5fa', '#c084fc', '#4ade80', '#f97316',
];

function getStateBorderColor(stateId: string): string {
  let hash = 0;
  for (let i = 0; i < stateId.length; i++) {
    hash = (hash * 31 + stateId.charCodeAt(i)) >>> 0;
  }
  return STATE_BORDER_PALETTE[hash % STATE_BORDER_PALETTE.length];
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
          'raster-brightness-max': theme === 'satellite' ? 0.86 : 1,
          'raster-saturation': theme === 'satellite' ? -0.15 : 0,
          'raster-contrast': theme === 'satellite' ? 0.1 : 0,
        },
      },
    ],
  };
}

const INDIA_BOUNDS: [[number, number], [number, number]] = [
  [65.5, 5.5],
  [99.5, 38.5],
];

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

  const { districtStatusMap, assignedMap } = useMemo(() => {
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
    });

    return { districtStatusMap: dStatus, assignedMap: aMap };
  }, [computedZones, districts, assignments, filterStatus, myAssignedOnly, currentUserName]);

  const clearMarkers = () => {
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getRasterStyle(theme),
      center: [79.0, 22.3],
      zoom: 4.1,
      minZoom: 3.7,
      maxBounds: INDIA_BOUNDS,
      pitch: 28,
      bearing: 0,
      maxPitch: 70,
      dragRotate: true,
      touchPitch: true,
      attributionControl: false,
    });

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

      map.on('mousemove', 'india-fill', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'india-fill', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', 'india-fill', (e) => {
        const stId = e.features?.[0]?.properties?.stateId;
        if (stId) callbacksRef.current.onSelectState(String(stId));
      });

      map.on('mousemove', 'dist-fill', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'dist-fill', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', 'dist-fill', (e) => {
        const dId = e.features?.[0]?.properties?.districtId;
        if (dId) callbacksRef.current.onSelectDistrict(String(dId));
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
        'india-state-glow',
        'india-state-border',
        'state-labels-layer',
        'dist-fill',
        'dist-glow',
        'dist-line',
        'dist-labels-layer',
        'zone-glow',
        'zone-fill',
        'zone-line',
      ];
      layerIds.forEach((id) => {
        if (map.getLayer(id)) map.removeLayer(id);
      });
      ['india-src', 'state-labels-src', 'dist-src', 'dist-labels-src', 'zone-src'].forEach((id) => {
        if (map.getSource(id)) map.removeSource(id);
      });

      // ================= LEVEL 1: INDIA-ONLY 3D MAP (DISTINCT STATE BOUNDARIES + ON-MAP DETAILS) =================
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

          const status: ZoneStatus = dtObj ? districtStatusMap.get(dtObj.id) || 'plain' : 'plain';
          const isHighPopWhitespace =
            whitespaceMode && dtObj && status === 'plain' && dtObj.population >= 1500000;
          const fillColor = isHighPopWhitespace ? '#eab308' : STATUS_COLORS[status].hex;
          const borderColor = getStateBorderColor(stObj?.id || stName);

          const opacity =
            filterStatus !== 'all'
              ? status === filterStatus
                ? 0.78
                : 0.08
              : status === 'plain'
                ? isHighPopWhitespace
                  ? 0.45
                  : 0.2
                : 0.75;

          return {
            ...f,
            properties: {
              ...f.properties,
              stateId: stObj?.id || '',
              fillColor,
              borderColor,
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
          id: 'india-district-line',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': 'rgba(255,255,255,0.2)',
            'line-width': 0.5,
          },
        });

        // Distinct vibrant boundary color per Indian State
        map.addLayer({
          id: 'india-state-glow',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': 3.5,
            'line-opacity': 0.28,
          },
        });

        map.addLayer({
          id: 'india-state-border',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': 1.8,
            'line-opacity': 0.92,
          },
        });

        // Rich On-Map State Details (Name, Population, Area, Districts) — NO hover popup needed!
        const stateLabelFeatures = states.map((s) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: s.center },
          properties: {
            stateId: s.id,
            borderColor: getStateBorderColor(s.id),
            label: `${s.name}\n${formatLakhs(s.population)} · ${formatIN(s.areaKm2)} km²\n${s.districtsCount} Dist`,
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
            'text-size': 10,
            'text-font': ['Open Sans Semibold'],
            'text-allow-overlap': false,
            'text-padding': 4,
          },
          paint: {
            'text-color': '#ffffff',
            'text-halo-color': 'rgba(4, 12, 10, 0.94)',
            'text-halo-width': 1.8,
          },
        });

        map.flyTo({ center: [79.0, 22.3], zoom: 4.15, pitch: 28, bearing: 0, duration: 1000 });
        return;
      }

      // ================= LEVEL 2+: STATE GEOJSON (DISTRICTS + ON-MAP DETAILS) =================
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
        const stateAccent = getStateBorderColor(selectedState.id);

        const distFeatures = stateGeo.features.map((f: any) => {
          const dName = String(f.properties.district || f.properties.dt_nm || '');
          const dObj = byGeoName.get(dName.toLowerCase());
          const status: ZoneStatus = dObj ? districtStatusMap.get(dObj.id) || 'plain' : 'plain';
          const isWhitespace = whitespaceMode && dObj && status === 'plain' && dObj.population >= 1500000;
          const color = isWhitespace ? '#eab308' : STATUS_COLORS[status].hex;
          const isFocusedDist = selectedDistrict && dObj?.id === selectedDistrict.id;

          return {
            ...f,
            properties: {
              ...f.properties,
              districtId: dObj?.id || '',
              districtName: dObj?.name || dName,
              fillColor: color,
              borderColor: status === 'plain' ? stateAccent : color,
              opacity:
                level === 'state'
                  ? filterStatus !== 'all'
                    ? status === filterStatus
                      ? 0.58
                      : 0.1
                    : status === 'plain'
                      ? isWhitespace
                        ? 0.42
                        : 0.18
                      : 0.54
                  : isFocusedDist
                    ? 0.14
                    : 0.05,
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

        map.addLayer({
          id: 'dist-glow',
          type: 'line',
          source: 'dist-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': level === 'state' ? 4 : 2.5,
            'line-opacity': level === 'state' ? 0.35 : 0.25,
          },
        });

        map.addLayer({
          id: 'dist-line',
          type: 'line',
          source: 'dist-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': level === 'state' ? 1.6 : 2.2,
            'line-opacity': 0.9,
          },
        });

        if (level === 'state') {
          // On-Map District Details (Name, Population, Area, Cities, Pincodes, Managed By)
          const distLabels = stateDistricts.map((d) => {
            const mgr = assignedMap.get(d.id) || d.managedBy || 'Unassigned';
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: d.center },
              properties: {
                label: `${d.name}\n${formatLakhs(d.population)} · ${formatIN(d.areaKm2)} km²\n${d.citiesCount} Cities · ${mgr === 'Unassigned' ? 'Open' : mgr.split(' ')[0]}`,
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
              'text-halo-color': 'rgba(4, 12, 10, 0.95)',
              'text-halo-width': 1.8,
            },
          });

          map.flyTo({
            center: selectedState.center,
            zoom: selectedState.zoom,
            pitch: 42,
            bearing: -6,
            duration: 1000,
          });
          return;
        }
      }

      // ================= LEVEL 3+: DISTRICT ZONES (ON-MAP DETAILS) =================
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
            return {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [cz.zone.polygon!] },
              properties: {
                zoneId: cz.zone.id,
                name: cz.zone.name,
                status: cz.status,
                fillColor: STATUS_COLORS[cz.status].hex,
                opacity: visible ? (isSelected ? 0.56 : 0.36) : 0.08,
                lineWidth: isSelected ? 3.2 : 2,
              },
            };
          });

        if (zoneFeatures.length > 0) {
          map.addSource('zone-src', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: zoneFeatures as any },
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
            id: 'zone-glow',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': ['get', 'fillColor'],
              'line-width': 7,
              'line-opacity': 0.32,
            },
          });

          map.addLayer({
            id: 'zone-line',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': '#ffffff',
              'line-width': ['get', 'lineWidth'],
              'line-opacity': 0.9,
            },
          });
        }

        // Rich On-Map Zone Cards (Distributor, Validity, Packets, Area, Pop, Managed By)
        distZones.forEach((cz) => {
          if (filterStatus !== 'all' && cz.status !== filterStatus) return;
          const el = document.createElement('button');
          const m = STATUS_COLORS[cz.status];
          const isSel = selectedZone?.zone.id === cz.zone.id;
          el.className = `text-left rounded-xl px-2.5 py-1.5 shadow-xl border transition-transform hover:scale-105 cursor-pointer ${
            isSel ? 'ring-2 ring-white scale-105' : ''
          } ${cz.status === 'red' ? 'pulse-red-dot' : ''}`;
          el.style.background = 'rgba(6, 12, 16, 0.9)';
          el.style.backdropFilter = 'blur(12px)';
          el.style.borderColor = m.hex;
          el.style.minWidth = '156px';
          el.style.maxWidth = '196px';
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
            <div style="font-size:10px;color:#cbd5e1;display:flex;justify-content:space-between;gap:6px;margin-top:2px;">
              <span>${formatLakhs(cz.zone.population)} · ${cz.zone.areaKm2} km²</span>
              <span style="color:#34d399;font-weight:700;">${cz.zone.activeOrder ? formatIN(cz.zone.activeOrder.packets)+'p' : 'Open'}</span>
            </div>
            <div style="font-size:10px;color:#94a3b8;margin-top:1px;">
              Managed By: <b style="color:#e2e8f0;">${cz.zone.managedBy}</b>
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

        // City / Pincode / Village Pins on Map
        if (selectedZone && (level === 'zone' || level === 'city' || level === 'pincode')) {
          selectedZone.zone.cities.forEach((city) => {
            const cEl = document.createElement('button');
            const isCitySel = selectedCity?.id === city.id;
            cEl.className = `px-2.5 py-1 rounded-full text-xs font-bold shadow-lg border cursor-pointer transition ${
              isCitySel
                ? 'bg-emerald-500 text-slate-950 border-white scale-110'
                : 'bg-slate-900/90 text-emerald-300 border-emerald-400/60 hover:bg-emerald-500/20'
            }`;
            cEl.textContent = `${city.name} (${city.areaKm2} km² · ${formatLakhs(city.population)})`;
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
            pEl.textContent = `PIN ${pin.code} (${pin.villageCount || pin.villages.length}v)`;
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

        if (selectedPincode && level === 'pincode') {
          map.flyTo({ center: [selectedPincode.lng, selectedPincode.lat], zoom: 12.6, pitch: 55, bearing: 16, duration: 1000 });
        } else if (selectedCity && level === 'city') {
          map.flyTo({ center: [selectedCity.lng, selectedCity.lat], zoom: 11.2, pitch: 52, bearing: 10, duration: 1000 });
        } else if (selectedZone && level === 'zone') {
          map.flyTo({ center: selectedZone.zone.center, zoom: 10.1, pitch: 48, bearing: 4, duration: 1000 });
        } else {
          const bbox = selectedDistrict.bbox;
          if (bbox) {
            map.fitBounds(
              [
                [bbox[0], bbox[1]],
                [bbox[2], bbox[3]],
              ],
              { padding: 70, pitch: 46, bearing: -4, duration: 1000, maxZoom: 11.3 }
            );
          } else {
            map.flyTo({ center: selectedDistrict.center, zoom: 9.2, pitch: 46, duration: 1000 });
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
    assignedMap,
    filterStatus,
    whitespaceMode,
    myAssignedOnly,
    currentUserName,
  ]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
