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
import { clipPolygonToBox, computePolygonCentroid, formatIN, formatLakhs, STATUS_COLORS } from '../utils/zoneLogic';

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

const BORDER_PALETTE = [
  '#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185',
  '#2dd4bf', '#facc15', '#60a5fa', '#c084fc', '#4ade80', '#f97316',
];

function getDistinctColor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return BORDER_PALETTE[hash % BORDER_PALETTE.length];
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
          'raster-brightness-max': theme === 'satellite' ? 0.85 : 1,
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
      pitch: 26,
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

      // Clickable State fill + label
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

      // Clickable District fill + label (100% reliable!)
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

      // Clickable Zone fill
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

      // ================= LEVEL 1: INDIA-ONLY 3D MAP =================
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
          const borderColor = getDistinctColor(stObj?.id || stName);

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
            'line-color': 'rgba(255,255,255,0.18)',
            'line-width': 0.5,
          },
        });

        map.addLayer({
          id: 'india-state-glow',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': 4,
            'line-opacity': 0.3,
          },
        });

        map.addLayer({
          id: 'india-state-border',
          type: 'line',
          source: 'india-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': 2,
            'line-opacity': 0.95,
          },
        });

        const stateLabelFeatures = states.map((s) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: s.center },
          properties: {
            stateId: s.id,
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

        map.flyTo({ center: [79.0, 22.3], zoom: 4.15, pitch: 26, bearing: 0, duration: 900 });
        return;
      }

      let selectedDistrictRing: [number, number][] | undefined;

      // ================= LEVEL 2+: STATE GEOJSON (DISTINCT BORDER COLOR PER DISTRICT) =================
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

        // In district/zone/city/pincode focus mode, ONLY show the selected district!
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
            // Pick largest outer ring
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
          const fillColor = isWhitespace ? '#eab308' : STATUS_COLORS[status].hex;
          // Distinct vibrant border color for EVERY district!
          const borderColor = status === 'plain' ? getDistinctColor(dName) : fillColor;

          return {
            ...f,
            properties: {
              ...f.properties,
              districtId: dObj?.id || '',
              districtName: dObj?.name || dName,
              fillColor,
              borderColor,
              opacity:
                level === 'state'
                  ? filterStatus !== 'all'
                    ? status === filterStatus
                      ? 0.58
                      : 0.1
                    : status === 'plain'
                      ? isWhitespace
                        ? 0.42
                        : 0.2
                      : 0.54
                  : 0.12,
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
            'line-width': 4.5,
            'line-opacity': 0.32,
          },
        });

        map.addLayer({
          id: 'dist-line',
          type: 'line',
          source: 'dist-src',
          paint: {
            'line-color': ['get', 'borderColor'],
            'line-width': 2.0,
            'line-opacity': 0.95,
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
            pitch: 38,
            bearing: 0,
            duration: 900,
          });
          return;
        }
      }

      // ================= LEVEL 3: DISTRICT ZONES (FOCUS-ONLY DRILL-DOWN!) =================
      if (selectedDistrict) {
        const distZones = computedZones.filter(
          (cz) =>
            cz.zone.districtId === selectedDistrict.id &&
            (!myAssignedOnly || cz.zone.managedBy.toLowerCase() === currentUserName.toLowerCase())
        );

        // If drilled into a specific Zone / City / Pincode, show ONLY that Zone on screen!
        const zonesToRender =
          level === 'district'
            ? distZones
            : selectedZone
              ? [selectedZone]
              : distZones;

        const zoneFeatures = zonesToRender
          .filter((cz) => cz.zone.polygon && cz.zone.polygon.length >= 4)
          .map((cz, i) => {
            const visible = filterStatus === 'all' || cz.status === filterStatus;
            const zoneBorder = cz.status === 'available' ? getDistinctColor(cz.zone.id + i) : STATUS_COLORS[cz.status].hex;
            let poly = cz.zone.polygon!;
            // Automatically clip any rectangular zone polygon to the real District GeoJSON boundary!
            if (selectedDistrictRing && selectedDistrictRing.length >= 4 && poly.length <= 6) {
              const xs = poly.map((p) => p[0]);
              const ys = poly.map((p) => p[1]);
              const clipped = clipPolygonToBox(selectedDistrictRing, [
                Math.min(...xs),
                Math.min(...ys),
                Math.max(...xs),
                Math.max(...ys),
              ]);
              if (clipped.length >= 4) poly = clipped;
            }
            return {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [poly] },
              properties: {
                zoneId: cz.zone.id,
                fillColor: STATUS_COLORS[cz.status].hex,
                borderColor: zoneBorder,
                opacity: level === 'district' ? (visible ? 0.44 : 0.08) : 0.24,
              },
              _centroid: computePolygonCentroid(poly),
              _cz: cz,
              _border: zoneBorder,
            };
          });

        if (zoneFeatures.length > 0) {
          map.addSource('zone-src', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: zoneFeatures.map(({ _centroid, _cz, _border, ...f }) => f) as any,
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
            id: 'zone-glow',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': ['get', 'borderColor'],
              'line-width': 6,
              'line-opacity': 0.35,
            },
          });

          map.addLayer({
            id: 'zone-line',
            type: 'line',
            source: 'zone-src',
            paint: {
              'line-color': ['get', 'borderColor'],
              'line-width': 2.6,
              'line-opacity': 0.95,
            },
          });
        }

        // At District level: sleek compact Zone Pills so boundaries & colors stay 100% visible!
        if (level === 'district') {
          zoneFeatures.forEach((zf) => {
            const cz = zf._cz;
            if (filterStatus !== 'all' && cz.status !== filterStatus) return;
            const el = document.createElement('button');
            const m = STATUS_COLORS[cz.status];
            const shortId = cz.zone.id.split('-').pop() || cz.zone.id;
            el.className = `rounded-full px-2.5 py-1 shadow-lg border transition-transform hover:scale-110 cursor-pointer flex items-center gap-1.5 ${
              cz.status === 'red' ? 'pulse-red-dot' : ''
            }`;
            el.style.background = 'rgba(6, 12, 16, 0.88)';
            el.style.backdropFilter = 'blur(8px)';
            el.style.borderColor = zf._border;
            el.innerHTML = `
              <span style="width:7px;height:7px;border-radius:999px;background:${m.hex};flex-shrink:0;"></span>
              <span style="font-family:monospace;font-size:10.5px;font-weight:800;color:#fff;">${shortId}</span>
              <span style="font-size:10px;font-weight:700;color:${cz.zone.distributor ? m.hex : '#38bdf8'};">
                ${cz.zone.distributor ? `${cz.daysLeft}d` : `${cz.zone.cities.length}C`}
              </span>
            `;
            el.title = `${cz.zone.id} · ${cz.zone.distributor ? cz.zone.distributor.firmName : cz.zone.name} · By ${cz.zone.managedBy}`;
            el.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectZone(cz.zone.id);
            };
            const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
              .setLngLat(zf._centroid || cz.zone.center)
              .addTo(map);
            markersRef.current.push(marker);
          });

          const bbox = selectedDistrict.bbox;
          if (bbox) {
            map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { padding: 65, pitch: 44, duration: 950, maxZoom: 11.3 });
          } else {
            map.flyTo({ center: selectedDistrict.center, zoom: 9.2, pitch: 44, duration: 950 });
          }
          return;
        }

        // ================= LEVEL 4: ZONE LEVEL -> SHOW ONLY CITIES IN THAT ZONE =================
        if (level === 'zone' && selectedZone) {
          selectedZone.zone.cities.forEach((city) => {
            const cEl = document.createElement('button');
            const totalVillages = city.pincodes.reduce((s, p) => s + (p.villageCount || p.villages.length), 0);
            cEl.className = 'text-left rounded-2xl px-3.5 py-2.5 shadow-2xl border-2 border-emerald-400 bg-slate-950/92 hover:scale-105 transition cursor-pointer';
            cEl.innerHTML = `
              <div style="font-size:13px;font-weight:800;color:#fff;">${city.name}</div>
              <div style="font-size:11px;color:#34d399;font-weight:700;margin-top:2px;">
                ${city.pincodes.length} Pincodes · ~${totalVillages} Villages
              </div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">
                Pop: ${formatIN(city.population)} · Area: ${city.areaKm2} km²
              </div>
              <div style="font-size:10px;color:#38bdf8;font-weight:700;margin-top:3px;">Click to open Pincodes →</div>
            `;
            cEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectCity(city.id);
            };
            const m = new maplibregl.Marker({ element: cEl, anchor: 'center' })
              .setLngLat([city.lng, city.lat])
              .addTo(map);
            markersRef.current.push(m);
          });

          map.flyTo({ center: selectedZone.zone.center, zoom: 10.3, pitch: 46, duration: 950 });
          return;
        }

        // ================= LEVEL 5: CITY LEVEL -> SHOW ONLY THAT CITY & ITS PINCODES =================
        if (level === 'city' && selectedCity) {
          selectedCity.pincodes.forEach((pin) => {
            const pEl = document.createElement('button');
            const vCount = pin.villageCount || pin.villages.length;
            pEl.className = 'text-left rounded-2xl px-3.5 py-2.5 shadow-2xl border-2 border-sky-400 bg-slate-950/92 hover:scale-105 transition cursor-pointer';
            pEl.innerHTML = `
              <div style="font-family:monospace;font-size:14px;font-weight:900;color:#38bdf8;">PIN ${pin.code}</div>
              <div style="font-size:11px;color:#fde047;font-weight:700;margin-top:2px;">~${vCount} Villages</div>
              <div style="font-size:10px;color:#cbd5e1;margin-top:2px;">${pin.villages.slice(0, 3).join(', ')}...</div>
              <div style="font-size:10px;color:#34d399;font-weight:700;margin-top:3px;">Click to open Villages →</div>
            `;
            pEl.onclick = (ev) => {
              ev.stopPropagation();
              callbacksRef.current.onSelectPincode(pin.code);
            };
            const m = new maplibregl.Marker({ element: pEl, anchor: 'center' })
              .setLngLat([pin.lng, pin.lat])
              .addTo(map);
            markersRef.current.push(m);
          });

          map.flyTo({ center: [selectedCity.lng, selectedCity.lat], zoom: 11.4, pitch: 50, duration: 950 });
          return;
        }

        // ================= LEVEL 6: PINCODE LEVEL -> SHOW ONLY THAT PINCODE & ITS VILLAGES =================
        if (level === 'pincode' && selectedPincode) {
          // Center Pincode Anchor
          const centerEl = document.createElement('div');
          centerEl.className = 'rounded-2xl px-3.5 py-2 shadow-2xl border-2 border-sky-400 bg-slate-950/95 text-center';
          centerEl.innerHTML = `
            <div style="font-family:monospace;font-size:14px;font-weight:900;color:#38bdf8;">PIN ${selectedPincode.code}</div>
            <div style="font-size:11px;color:#fff;font-weight:700;">${selectedCity?.name || ''} · ${selectedPincode.villages.length} Listed Villages</div>
          `;
          markersRef.current.push(
            new maplibregl.Marker({ element: centerEl, anchor: 'center' })
              .setLngLat([selectedPincode.lng, selectedPincode.lat])
              .addTo(map)
          );

          // Spread Village Pins around the Pincode
          selectedPincode.villages.forEach((vName, idx) => {
            const angle = (idx / Math.max(1, selectedPincode.villages.length)) * Math.PI * 2;
            const vLng = selectedPincode.lng + Math.cos(angle) * 0.022;
            const vLat = selectedPincode.lat + Math.sin(angle) * 0.018;
            const vEl = document.createElement('div');
            vEl.className =
              'px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-400 text-slate-950 shadow-xl border-2 border-white';
            vEl.textContent = vName;
            markersRef.current.push(
              new maplibregl.Marker({ element: vEl, anchor: 'center' })
                .setLngLat([vLng, vLat])
                .addTo(map)
            );
          });

          map.flyTo({ center: [selectedPincode.lng, selectedPincode.lat], zoom: 12.6, pitch: 52, duration: 950 });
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
