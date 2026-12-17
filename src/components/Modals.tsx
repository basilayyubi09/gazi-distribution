import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Eye, EyeOff, Lock, MessageCircle, Printer, Search, ShieldAlert, X } from 'lucide-react';
import type {
  ApprovedDevice,
  DistrictRecord,
  StateRecord,
  UserAccount,
  ZoneComputed,
} from '../types';
import {
  addDaysISO,
  buildWhatsAppAllotmentUrl,
  buildZoneTerritoryReportText,
  computeDistrictVoronoiPolygons,
  computePolygonCentroid,
  formatIN,
  formatLakhs,
  getExcludedDistrictTalukas,
  getZoneTerritoryCounts,
  isCityDuplicateOrCovered,
  partitionPolygonVoronoi,
  STATUS_COLORS,
  todayISO,
  ZONE_VISUAL_PALETTE,
} from '../utils/zoneLogic';
import { getSheetsApiUrl, pushToGoogleSheets } from '../services/sheetsApi';

interface LoginGateProps {
  deviceId: string;
  deviceLabel: string;
  users: UserAccount[];
  devices: ApprovedDevice[];
  onLoginSuccess: (user: UserAccount) => void;
  onRegisterPendingDevice: (user: UserAccount) => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  deviceId,
  deviceLabel,
  users,
  devices,
  onLoginSuccess,
  onRegisterPendingDevice,
}) => {
  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('gazi@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pendingMsg, setPendingMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPendingMsg('');
    setLoading(true);

    const apiUrl = getSheetsApiUrl();
    if (apiUrl) {
      const res = await pushToGoogleSheets('login', '', deviceId, {
        username: username.trim(),
        password,
        deviceId,
        deviceLabel,
      });
      setLoading(false);
      if (res.ok && res.user) {
        onLoginSuccess(res.user);
        return;
      }
      if (res.code === 'DEVICE_PENDING') {
        const matchedUser = users.find((u) => u.username.toLowerCase() === username.trim().toLowerCase());
        if (matchedUser) onRegisterPendingDevice(matchedUser);
        setPendingMsg(
          `Device ${deviceId} is registered as Pending. Ask Super Admin to approve this Device ID in Command Center → Devices & Users.`
        );
        return;
      }
      if (res.code === 'DEVICE_REVOKED') {
        setError(`This device (${deviceId}) was revoked by Super Admin.`);
        return;
      }
      if (res.error) {
        setError(res.error);
        return;
      }
    }

    setLoading(false);
    const user = users.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.active
    );
    if (!user) {
      setError('Invalid username or account disabled.');
      return;
    }

    const expectedPass = user.password || (user.username === 'superadmin' ? 'gazi@2026' : `${user.username}@2026`);
    if (password !== expectedPass) {
      setError('Incorrect password.');
      return;
    }

    const matchDev = devices.find((d) => d.deviceId === deviceId && d.userId === user.id);
    if (matchDev && matchDev.status === 'approved') {
      onLoginSuccess(user);
      return;
    }

    if (matchDev && matchDev.status === 'revoked') {
      setError(`This device (${deviceId}) was revoked by Super Admin.`);
      return;
    }

    if (!matchDev) {
      onRegisterPendingDevice(user);
    }
    setPendingMsg(
      `Device ${deviceId} is not yet authorized for ${user.name}. Share this Device ID with Super Admin to approve access.`
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.22),transparent_55%)]" />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md hud-glass rounded-3xl p-6 space-y-5 border border-white/15"
      >
        <div className="flex items-center gap-3.5">
          <img src="./gazi-logo.jpg" alt="Gazi Logo" className="w-14 h-14 rounded-full object-cover border-2 border-emerald-500/40" />
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-tight">Gazi Talbina Pvt. Ltd.</h1>
            <p className="text-xs text-emerald-400 font-medium">3D All-India Distribution Command Center</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs flex items-center justify-between gap-2">
          <div>
            <div className="text-slate-400">This Device ID (Super Admin Whitelist)</div>
            <div className="font-mono font-bold text-white mt-0.5">{deviceId}</div>
            <div className="text-[11px] text-slate-400">{deviceLabel}</div>
          </div>
          <Lock className="w-5 h-5 text-emerald-400 shrink-0" />
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-white/15 pl-3.5 pr-10 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}
        {pendingMsg && (
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs">
            {pendingMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm transition cursor-pointer"
        >
          {loading ? 'Verifying Device & Sheet...' : 'Verify Device & Sign In'}
        </button>

        <div className="text-[11px] text-slate-400 text-center">
          Demo credentials: <span className="font-mono text-slate-200">superadmin / gazi@2026</span> ·{' '}
          <span className="font-mono text-slate-200">admin / admin@2026</span> ·{' '}
          <span className="font-mono text-slate-200">zaid / zaid@2026</span>
        </div>
      </form>
    </div>
  );
};

interface DistributorModalProps {
  zone: ZoneComputed | null;
  mode: 'appoint' | 'reorder' | 'profile';
  telecallers: UserAccount[];
  onClose: () => void;
  onSave: (data: {
    zoneId: string;
    firmName: string;
    ownerName: string;
    phone: string;
    city: string;
    gstNumber: string;
    packets: number;
    validityDays: number;
    startDate: string;
    endDate: string;
    managedBy: string;
    extendExisting: boolean;
    profileOnly?: boolean;
  }) => void;
}

export const DistributorModal: React.FC<DistributorModalProps> = ({
  zone,
  mode,
  telecallers,
  onClose,
  onSave,
}) => {
  if (!zone) return null;
  const today = todayISO();

  const [editTab, setEditTab] = useState<'order' | 'profile'>(mode === 'profile' ? 'profile' : 'order');
  const [firmName, setFirmName] = useState(zone.zone.distributor?.firmName || '');
  const [ownerName, setOwnerName] = useState(zone.zone.distributor?.ownerName || '');
  const [phone, setPhone] = useState(zone.zone.distributor?.phone || '');
  const [city, setCity] = useState(zone.zone.distributor?.city || zone.zone.cities[0]?.name || '');
  const [gstNumber, setGstNumber] = useState(zone.zone.distributor?.gstNumber || '');
  const [packets, setPackets] = useState(zone.zone.activeOrder?.packets || zone.zone.targetPackets || 6000);
  const [validityDays, setValidityDays] = useState(zone.zone.defaultValidityDays || 90);
  const [managedBy, setManagedBy] = useState(zone.zone.managedBy || telecallers[0]?.name || '');
  const [extendExisting, setExtendExisting] = useState(false);

  const startDate = today;
  const baseDate =
    extendExisting && zone.zone.activeOrder && zone.daysLeft > 0
      ? zone.zone.activeOrder.endDate
      : today;
  const endDate = addDaysISO(baseDate, validityDays);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            zoneId: zone.zone.id,
            firmName,
            ownerName,
            phone,
            city,
            gstNumber,
            packets,
            validityDays,
            startDate,
            endDate,
            managedBy,
            extendExisting,
            profileOnly: mode !== 'appoint' && editTab === 'profile',
          });
        }}
        className="w-full max-w-lg hud-glass rounded-2xl p-5 space-y-4 border border-white/15 text-xs"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-emerald-400 font-bold">{zone.zone.id} · {zone.zone.name}</div>
            <h3 className="text-base font-bold text-white">
              {mode === 'appoint'
                ? 'Appoint New Distributor'
                : editTab === 'profile'
                  ? 'Edit Distributor Profile'
                  : 'Log Repeat Order / Renewal'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode !== 'appoint' && zone.zone.distributor && (
          <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setEditTab('order')}
              className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                editTab === 'order' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Log New / Repeat Order
            </button>
            <button
              type="button"
              onClick={() => setEditTab('profile')}
              className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                editTab === 'profile' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              Edit Profile Only (Keep Dates)
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-300 mb-1">Firm / Agency Name *</label>
            <input value={firmName} onChange={(e) => setFirmName(e.target.value)} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Owner / Contact Name *</label>
            <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Mobile / WhatsApp *</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          {editTab === 'order' && (
            <>
              <div>
                <label className="block text-slate-300 mb-1">Total Talbina Packets *</label>
                <input type="number" min={100} value={packets} onChange={(e) => setPackets(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Validity Duration (Days) *</label>
                <input type="number" min={7} value={validityDays} onChange={(e) => setValidityDays(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
              </div>
            </>
          )}
          <div>
            <label className="block text-slate-300 mb-1">Managed By (Telecaller)</label>
            <select value={managedBy} onChange={(e) => setManagedBy(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white">
              {telecallers.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
              <option value="Unassigned">Unassigned</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">GST Number (Optional)</label>
            <input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
        </div>

        {editTab === 'order' && mode === 'reorder' && zone.daysLeft > 0 && (
          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <input type="checkbox" checked={extendExisting} onChange={(e) => setExtendExisting(e.target.checked)} className="accent-emerald-500" />
            <span className="text-slate-200">
              Extend from existing End Date ({zone.zone.activeOrder?.endDate}) instead of resetting from today
            </span>
          </label>
        )}

        {editTab === 'order' && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-emerald-300">
            <span>Validity Window: <b>{startDate}</b> → <b>{endDate}</b></span>
            <span className="font-bold">Zone turns GREEN</span>
          </div>
        )}

        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer">
          {editTab === 'profile' ? 'Update Distributor Profile' : 'Save Distributor & Activate Zone'}
        </button>
      </form>
    </div>
  );
};

interface PosterModalProps {
  district: DistrictRecord | null;
  stateSlug?: string;
  zones: ZoneComputed[];
  onClose: () => void;
}

export const PosterModal: React.FC<PosterModalProps> = ({ district, stateSlug, zones, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [districtRing, setDistrictRing] = useState<[number, number][] | undefined>(undefined);
  const [colorMode, setColorMode] = useState<'poster' | 'status'>('poster');

  useEffect(() => {
    let cancelled = false;
    if (!district || !stateSlug) return;
    fetch(`./data/geo/states/${stateSlug}.geojson`)
      .then((r) => r.json())
      .then((geo) => {
        if (cancelled) return;
        const feat = geo.features?.find(
          (f: any) =>
            String(f.properties?.district || f.properties?.dt_nm || '').toLowerCase() ===
            district.name.toLowerCase()
        );
        if (feat?.geometry?.type === 'Polygon') {
          setDistrictRing(feat.geometry.coordinates[0]);
        } else if (feat?.geometry?.type === 'MultiPolygon') {
          setDistrictRing(
            feat.geometry.coordinates.reduce(
              (best: any[], poly: any[]) => (poly[0].length > best.length ? poly[0] : best),
              feat.geometry.coordinates[0][0]
            )
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [district?.id, stateSlug]);

  const drawPoster = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !district) return;
    const W = 1600;
    const rowCount = Math.max(1, zones.length);
    const dynamicRowH = rowCount <= 5 ? 104 : Math.max(70, Math.floor(540 / rowCount));
    const tableHeight = 60 + rowCount * (dynamicRowH + 10) + 125;
    const H = Math.max(960, 210 + tableHeight + 64);

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const avgPop = zones.length ? Math.round(district.population / zones.length) : district.population;

    // 1. Sky-tinted crisp light poster background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#eaf4fb');
    bgGrad.addColorStop(0.55, '#f8fafc');
    bgGrad.addColorStop(1, '#e2eef8');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft sun halo behind map
    const mapGlow = ctx.createRadialGradient(410, 490, 40, 410, 490, 440);
    mapGlow.addColorStop(0, 'rgba(255,255,255,0.92)');
    mapGlow.addColorStop(1, 'rgba(234,244,251,0)');
    ctx.fillStyle = mapGlow;
    ctx.fillRect(0, 120, 820, H - 170);

    // 2. Top Rounded Banner (<DISTRICT> DISTRICT – <N> DISTRIBUTOR ZONES)
    ctx.fillStyle = '#062c22';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(48, 22, W - 96, 84, 42);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px sans-serif';
    ctx.textAlign = 'center';
    const titlePrefix = `${district.name.toUpperCase()} DISTRICT `;
    const titleRest = `– ${zones.length} DISTRIBUTOR ZONES`;
    const fullW = ctx.measureText(titlePrefix + titleRest).width;
    const startX = W / 2 - fullW / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#facc15';
    ctx.fillText(titlePrefix, startX, 78);
    const prefixW = ctx.measureText(titlePrefix).width;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(titleRest, startX + prefixW, 78);

    // 3. Sub-header KPIs (Left & Right above Map, Right above Table)
    const drawKpi = (x: number, y: number, w: number, label: string, val: string) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#062c22';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 66, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 20, y + 26);

      ctx.fillStyle = '#020617';
      ctx.font = '900 28px sans-serif';
      ctx.fillText(val, x + 20, y + 56);
    };

    drawKpi(48, 124, 360, `Total Population (${district.name})`, formatIN(district.population));
    drawKpi(424, 124, 360, 'Average per Distributor (Approx.)', formatIN(avgPop));

    // 4. LEFT HALF: REAL ORGANIC VORONOI MAP INSIDE DISTRICT GEOJSON
    const mapBox = { x: 48, y: 214, w: 740, h: H - 290 };
    const voronoiPolys =
      districtRing && districtRing.length >= 4 && zones.length > 0
        ? computeDistrictVoronoiPolygons(
            zones.map((cz) => cz.zone),
            districtRing
          )
        : zones.map((cz) => cz.zone.polygon || []);

    // Calculate bounding box across polygons (fallback to district.bbox)
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    const allPolys = voronoiPolys.filter((p) => p && p.length >= 3);
    allPolys.forEach((poly) =>
      poly.forEach(([lng, lat]) => {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
      })
    );
    if (!Number.isFinite(minLng) && district.bbox) {
      [minLng, minLat, maxLng, maxLat] = district.bbox;
    }

    const padX = 28;
    const padY = 28;
    const drawW = mapBox.w - padX * 2;
    const drawH = mapBox.h - padY * 2;
    const spanLng = Math.max(0.05, maxLng - minLng);
    const spanLat = Math.max(0.05, maxLat - minLat);
    const midLat = (minLat + maxLat) * 0.5;
    const cosLat = Math.cos((midLat * Math.PI) / 180);
    const scale = Math.min(drawW / (spanLng * cosLat), drawH / spanLat);
    const renderedW = spanLng * cosLat * scale;
    const renderedH = spanLat * scale;
    const offsetX = mapBox.x + padX + (drawW - renderedW) / 2;
    const offsetY = mapBox.y + padY + (drawH - renderedH) / 2;

    const project = ([lng, lat]: [number, number]): [number, number] => [
      offsetX + (lng - minLng) * cosLat * scale,
      offsetY + (maxLat - lat) * scale,
    ];

    // Drop shadow under whole district map
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;

    zones.forEach((cz, idx) => {
      const poly = voronoiPolys[idx] || cz.zone.polygon;
      if (!poly || poly.length < 3) return;
      const fillHex =
        colorMode === 'status'
          ? STATUS_COLORS[cz.status].hex
          : ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];

      ctx.beginPath();
      poly.forEach((pt, pIdx) => {
        const [px, py] = project(pt);
        if (pIdx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = fillHex;
      ctx.fill();
    });
    ctx.restore();

    // Crisp pure white borders separating every Zone polygon
    zones.forEach((cz, idx) => {
      const poly = voronoiPolys[idx] || cz.zone.polygon;
      if (!poly || poly.length < 3) return;
      ctx.beginPath();
      poly.forEach((pt, pIdx) => {
        const [px, py] = project(pt);
        if (pIdx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });

    // Zone Pill + City / Population labels directly INSIDE each Zone polygon!
    zones.forEach((cz, idx) => {
      const poly = voronoiPolys[idx] || cz.zone.polygon;
      const centroid = poly && poly.length >= 3 ? computePolygonCentroid(poly) : cz.zone.center;
      const [cx, cy] = project(centroid);

      // ZONE X Pill
      ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 50, cy - 34, 100, 26, 13);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ZONE ${idx + 1}`, cx, cy - 16);

      // Cities label + Population right inside polygon
      const citySummary = cz.zone.cities.map((c) => c.name).slice(0, 2).join(' & ');
      ctx.fillStyle = '#020617';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(citySummary.slice(0, 24), cx + 1, cy + 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(citySummary.slice(0, 24), cx, cy + 11);

      const popLine = cz.zone.distributor
        ? `${cz.zone.distributor.firmName.slice(0, 18)} (${cz.daysLeft}d)`
        : formatIN(cz.zone.population);
      ctx.fillStyle = '#020617';
      ctx.font = '900 17px sans-serif';
      ctx.fillText(popLine, cx + 1, cy + 34);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(popLine, cx, cy + 33);
    });

    // District title watermark under left map
    ctx.textAlign = 'right';
    ctx.fillStyle = '#062c22';
    ctx.font = 'italic 900 30px serif';
    ctx.fillText(`${district.name} District`, mapBox.x + mapBox.w - 18, mapBox.y + mapBox.h - 14);
    ctx.textAlign = 'left';

    // 5. RIGHT HALF: MYSURU/HYDERABAD ZONE TABLE + POPULATION SHARE BAR
    const tx = 816;
    const tw = W - tx - 48;
    const ty = 124;

    // Table Header
    ctx.fillStyle = '#062c22';
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Zone', tx + 34, ty + 31);
    ctx.fillText('Taluka / City', tx + 165, ty + 31);
    ctx.fillText('Population', tx + 430, ty + 31);
    ctx.fillText('Zone Total', tx + 585, ty + 31);

    let cursorY = ty + 58;
    zones.forEach((cz, idx) => {
      const hex =
        colorMode === 'status'
          ? STATUS_COLORS[cz.status].hex
          : ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx, cursorY, tw, dynamicRowH, 16);
      ctx.fill();
      ctx.stroke();

      // Colored ZONE badge on left
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(tx + 12, cursorY + 12, 130, dynamicRowH - 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ZONE ${idx + 1}`, tx + 77, cursorY + dynamicRowH / 2 + 2);
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        cz.zone.distributor ? `${cz.daysLeft}d left` : `${cz.zone.cities.length} Area(s)`,
        tx + 77,
        cursorY + dynamicRowH / 2 + 20
      );

      // Taluka / Cities & Individual Populations
      ctx.textAlign = 'left';
      const cityList = cz.zone.cities.slice(0, 4);
      const lineStep = Math.min(22, Math.floor((dynamicRowH - 18) / Math.max(1, cityList.length)));
      const textTop = cursorY + (dynamicRowH - cityList.length * lineStep) / 2 + 14;
      cityList.forEach((ct, cIdx) => {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(ct.name.slice(0, 22), tx + 160, textTop + cIdx * lineStep);

        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(formatIN(ct.population), tx + 430, textTop + cIdx * lineStep);
      });

      // Right tinted Zone Total Box
      ctx.fillStyle = `${hex}22`;
      ctx.strokeStyle = `${hex}66`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx + 566, cursorY + 10, tw - 578, dynamicRowH - 20, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 22px sans-serif';
      ctx.fillText(formatIN(cz.zone.population), tx + 566 + (tw - 578) / 2, cursorY + dynamicRowH / 2 + 2);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        cz.zone.distributor ? cz.zone.distributor.firmName.slice(0, 16) : 'AVAILABLE',
        tx + 566 + (tw - 578) / 2,
        cursorY + dynamicRowH / 2 + 22
      );
      ctx.textAlign = 'left';

      cursorY += dynamicRowH + 10;
    });

    // Zone-wise Population Share Bottom Box
    const shareY = cursorY + 8;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#062c22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(tx, shareY, tw, 114, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#062c22';
    ctx.beginPath();
    ctx.roundRect(tx + 10, shareY + 8, tw - 20, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Zone-wise Population Share', tx + tw / 2, shareY + 31);

    const pillW = Math.min(134, (tw - 28) / Math.max(1, zones.length));
    zones.forEach((cz, idx) => {
      const hex =
        colorMode === 'status'
          ? STATUS_COLORS[cz.status].hex
          : ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];
      const px = tx + 16 + idx * ((tw - 32) / Math.max(1, zones.length));
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(px, shareY + 50, pillW - 6, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Zone ${idx + 1}`, px + (pillW - 6) / 2, shareY + 68);

      ctx.fillStyle = '#020617';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(`${cz.populationSharePct}%`, px + (pillW - 6) / 2, shareY + 100);
    });
    ctx.textAlign = 'left';

    // 6. Footer Banner
    const fy = H - 44;
    ctx.fillStyle = '#062c22';
    ctx.fillRect(0, fy, W, 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px sans-serif';
    ctx.fillText(
      `ⓘ Gazi Talbina Private Limited · 2026 Commercial Distributor Planning (${district.name}, ${district.stateName}) · Managed By: ${zones[0]?.zone.managedBy || district.managedBy || 'Team'}`,
      48,
      fy + 28
    );
  }, [district, districtRing, zones, colorMode]);

  useEffect(() => {
    drawPoster();
  }, [drawPoster]);

  if (!district) return null;

  const downloadPng = () => {
    drawPoster();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `${district.name.toLowerCase()}-gazi-distributor-zones.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-slate-900 border border-white/15 rounded-3xl p-3.5 sm:p-5 space-y-3 text-xs my-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              {district.name} District — Distributor Zones Infographic
            </h3>
            <p className="text-[11px] text-slate-400">
              High-Res PNG matching Mysuru / Hyderabad commercial pitch layout
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-950 rounded-xl p-0.5 border border-white/15">
              <button
                type="button"
                onClick={() => setColorMode('poster')}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                  colorMode === 'poster' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Zone Colors
              </button>
              <button
                type="button"
                onClick={() => setColorMode('status')}
                className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                  colorMode === 'status' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Live Status Colors
              </button>
            </div>
            <button
              onClick={downloadPng}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PNG
            </button>
            <button
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live High-Res Canvas Poster Preview */}
        <div className="rounded-2xl overflow-hidden border border-white/20 bg-slate-100 shadow-2xl">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>
      </div>
    </div>
  );
};

interface ZoneTerritoryModalProps {
  computedZone: ZoneComputed | null;
  district: DistrictRecord | null;
  districtZones: ZoneComputed[];
  stateSlug?: string;
  onClose: () => void;
}

export const ZoneTerritoryModal: React.FC<ZoneTerritoryModalProps> = ({
  computedZone,
  district,
  districtZones,
  stateSlug,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [districtRing, setDistrictRing] = useState<[number, number][] | undefined>(undefined);
  const [viewTab, setViewTab] = useState<'details' | 'certificate'>('details');
  const [copied, setCopied] = useState(false);
  const [copiedPins, setCopiedPins] = useState(false);
  const [areaCheckQuery, setAreaCheckQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!district || !stateSlug) return;
    fetch(`./data/geo/states/${stateSlug}.geojson`)
      .then((r) => r.json())
      .then((geo) => {
        if (cancelled) return;
        const feat = geo.features?.find(
          (f: any) =>
            String(f.properties?.district || f.properties?.dt_nm || '').toLowerCase() ===
            district.name.toLowerCase()
        );
        if (feat?.geometry?.type === 'Polygon') {
          setDistrictRing(feat.geometry.coordinates[0]);
        } else if (feat?.geometry?.type === 'MultiPolygon') {
          setDistrictRing(
            feat.geometry.coordinates.reduce(
              (best: any[], poly: any[]) => (poly[0].length > best.length ? poly[0] : best),
              feat.geometry.coordinates[0][0]
            )
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [district?.id, stateSlug]);

  const drawCertificate = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !computedZone) return;
    const { zone, daysLeft, populationSharePct, status } = computedZone;
    const counts = getZoneTerritoryCounts(zone);
    const isAppointed = Boolean(zone.distributor && zone.activeOrder);

    const W = 1600;
    const citiesCount = Math.max(1, zone.cities.length);
    const rowH = citiesCount <= 4 ? 128 : Math.max(82, Math.floor(540 / citiesCount));
    const H = Math.max(1020, 320 + citiesCount * (rowH + 12) + 120);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Crisp cream-white certificate background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#f0fdf4');
    bgGrad.addColorStop(0.5, '#ffffff');
    bgGrad.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Outer subtle gold border
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    // 2. Top Forest Emerald Banner
    ctx.fillStyle = '#062c22';
    ctx.beginPath();
    ctx.roundRect(42, 34, W - 84, 96, 22);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.font = '900 18px sans-serif';
    ctx.fillText('GAZI TALBINA PRIVATE LIMITED', 70, 68);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.fillText(
      isAppointed
        ? `OFFICIAL ALLOTTED TERRITORY CERTIFICATE · ${zone.id}`
        : `DISTRIBUTOR TERRITORY COVERAGE SHEET · ${zone.id}`,
      70,
      108
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = isAppointed ? '#34d399' : '#38bdf8';
    ctx.font = '900 22px sans-serif';
    ctx.fillText(
      isAppointed ? `ACTIVE (${daysLeft}d LEFT)` : 'AVAILABLE ZONE',
      W - 70,
      82
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`${zone.districtName}, ${zone.stateName}`, W - 70, 110);
    ctx.textAlign = 'left';

    // 3. Distributor / Summary KPI Strip
    const infoCards = [
      {
        label: isAppointed ? 'ALLOTTED DISTRIBUTOR' : 'ZONE STATUS',
        val: isAppointed ? zone.distributor!.firmName.slice(0, 26) : 'OPEN FOR APPOINTMENT',
        sub: isAppointed
          ? `${zone.distributor!.ownerName} · ${zone.distributor!.phone}`
          : `Target MOQ: ${formatIN(zone.targetPackets)} pkts / ${zone.defaultValidityDays}d`,
      },
      {
        label: 'TOTAL ZONE POPULATION',
        val: `${formatIN(zone.population)} (${formatLakhs(zone.population)})`,
        sub: `${populationSharePct}% share of ${zone.districtName} District`,
      },
      {
        label: 'TOTAL COVERAGE AREA',
        val: `${formatIN(zone.areaKm2)} km² · ${counts.citiesCount} Cities`,
        sub: `${counts.pincodesCount} Pincodes · ~${formatIN(counts.villagesCount)} Villages`,
      },
      {
        label: isAppointed ? 'ORDER & VALIDITY' : 'ASSIGNED TELECALLER',
        val: isAppointed ? `${formatIN(zone.activeOrder!.packets)} Packets` : zone.managedBy,
        sub: isAppointed
          ? `${zone.activeOrder!.startDate} → ${zone.activeOrder!.endDate} · By ${zone.managedBy}`
          : 'Gazi Territory Desk',
      },
    ];
    infoCards.forEach((c, idx) => {
      const cw = (W - 84 - 36) / 4;
      const cx = 42 + idx * (cw + 12);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx, 148, cw, 92, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#047857';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(c.label, cx + 16, 174);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 20px sans-serif';
      ctx.fillText(c.val, cx + 16, 203);
      ctx.fillStyle = '#475569';
      ctx.font = '13px sans-serif';
      ctx.fillText(c.sub.slice(0, 40), cx + 16, 226);
    });

    // 4. LEFT SIDE: Highlighted Territory Map (THIS Zone bright, rest of District dimmed!)
    const mapBox = { x: 42, y: 260, w: 690, h: H - 332 };
    ctx.fillStyle = '#eaf4fb';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h, 20);
    ctx.fill();
    ctx.stroke();

    const fallbackBox = district?.bbox || [
      zone.center[0] - 0.35,
      zone.center[1] - 0.35,
      zone.center[0] + 0.35,
      zone.center[1] + 0.35,
    ];
    const parentRing: [number, number][] =
      districtRing && districtRing.length >= 4
        ? districtRing
        : [
            [fallbackBox[0], fallbackBox[1]],
            [fallbackBox[2], fallbackBox[1]],
            [fallbackBox[2], fallbackBox[3]],
            [fallbackBox[0], fallbackBox[3]],
            [fallbackBox[0], fallbackBox[1]],
          ];

    // Partition all district talukas cleanly without duplicating seeded/catalog names
    const allDistrictCitiesMap = new Map<string, typeof zone.cities[number]>();
    const zonedList: typeof zone.cities = [];
    zone.cities.forEach((c) => {
      zonedList.push(c);
      allDistrictCitiesMap.set(c.id, c);
    });
    districtZones.forEach((dz) =>
      dz.zone.cities.forEach((c) => {
        if (!isCityDuplicateOrCovered(c, zonedList) && !allDistrictCitiesMap.has(c.id)) {
          zonedList.push(c);
          allDistrictCitiesMap.set(c.id, c);
        }
      })
    );
    (district?.cities || []).forEach((c) => {
      if (!isCityDuplicateOrCovered(c, zonedList) && !allDistrictCitiesMap.has(c.id)) {
        allDistrictCitiesMap.set(c.id, c);
      }
    });
    const allCities = Array.from(allDistrictCitiesMap.values());
    const ownedCityIds = new Set(zone.cities.map((c) => c.id));
    const ownedCityNames = new Set(zone.cities.map((c) => c.name.toLowerCase()));

    const cityPolys =
      allCities.length > 0
        ? partitionPolygonVoronoi(
            parentRing,
            allCities.map((c) => [c.lng, c.lat])
          )
        : computeDistrictVoronoiPolygons(
            districtZones.map((dz) => dz.zone),
            parentRing
          );

    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    parentRing.forEach(([lng, lat]) => {
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
    });
    const spanLng = Math.max(0.05, maxLng - minLng);
    const spanLat = Math.max(0.05, maxLat - minLat);
    const cosLat = Math.cos((((minLat + maxLat) * 0.5) * Math.PI) / 180);
    const drawW = mapBox.w - 64;
    const drawH = mapBox.h - 100;
    const scale = Math.min(drawW / (spanLng * cosLat), drawH / spanLat);
    const offsetX = mapBox.x + 32 + (drawW - spanLng * cosLat * scale) / 2;
    const offsetY = mapBox.y + 56 + (drawH - spanLat * scale) / 2;

    const project = ([lng, lat]: [number, number]): [number, number] => [
      offsetX + (lng - minLng) * cosLat * scale,
      offsetY + (maxLat - lat) * scale,
    ];

    ctx.fillStyle = '#062c22';
    ctx.font = '900 18px sans-serif';
    ctx.fillText(`HIGHLIGHTED TERRITORY MAP (${zone.districtName.toUpperCase()})`, mapBox.x + 22, mapBox.y + 34);

    if (allCities.length > 0) {
      allCities.forEach((city, idx) => {
        const poly = cityPolys[idx];
        if (!poly || poly.length < 3) return;
        const isOwned = ownedCityIds.has(city.id) || ownedCityNames.has(city.name.toLowerCase());
        ctx.beginPath();
        poly.forEach((pt, pIdx) => {
          const [px, py] = project(pt);
          if (pIdx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = isOwned
          ? isAppointed
            ? STATUS_COLORS[status].hex
            : '#0284c7'
          : '#cbd5e1';
        ctx.fill();
        ctx.strokeStyle = isOwned ? '#ffffff' : '#94a3b8';
        ctx.lineWidth = isOwned ? 3.5 : 1.5;
        ctx.stroke();
      });

      // Labels on owned vs non-owned cities
      allCities.forEach((city, idx) => {
        const poly = cityPolys[idx];
        if (!poly || poly.length < 3) return;
        const isOwned = ownedCityIds.has(city.id) || ownedCityNames.has(city.name.toLowerCase());
        const [cx, cy] = project(computePolygonCentroid(poly));
        ctx.textAlign = 'center';
        if (isOwned) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
          ctx.beginPath();
          ctx.roundRect(cx - 72, cy - 22, 144, 44, 10);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText(city.name.slice(0, 18), cx, cy - 3);
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText(`${formatIN(city.population)}`, cx, cy + 15);
        } else {
          ctx.fillStyle = '#475569';
          ctx.font = '12px sans-serif';
          ctx.fillText(city.name.slice(0, 14), cx, cy + 4);
        }
      });
      ctx.textAlign = 'left';
    }

    // Map Legend
    ctx.fillStyle = isAppointed ? STATUS_COLORS[status].hex : '#0284c7';
    ctx.fillRect(mapBox.x + 22, mapBox.y + mapBox.h - 34, 18, 18);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('Your Allotted Cities / Zone', mapBox.x + 48, mapBox.y + mapBox.h - 20);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(mapBox.x + 275, mapBox.y + mapBox.h - 34, 18, 18);
    ctx.fillStyle = '#475569';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Other Areas in ${zone.districtName}`, mapBox.x + 301, mapBox.y + mapBox.h - 20);

    // 5. RIGHT SIDE: COMPLETE ALLOTTED AREA BREAKDOWN TABLE (Cities, Population, Area, Pincodes, Villages!)
    const rx = 752;
    const rw = W - rx - 42;
    const ry = 260;

    ctx.fillStyle = '#062c22';
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('ALLOTTED CITY / AREA', rx + 20, ry + 30);
    ctx.fillText('PINCODES & VILLAGES', rx + 290, ry + 30);
    ctx.fillText('POPULATION & AREA', rx + 595, ry + 30);

    let cursorY = ry + 60;
    zone.cities.forEach((ct, idx) => {
      const hex = ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length];
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(rx, cursorY, rw, rowH, 14);
      ctx.fill();
      ctx.stroke();

      // City pill
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(rx + 14, cursorY + 14, 240, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${idx + 1}. ${ct.name.slice(0, 21)}`, rx + 24, cursorY + 37);

      const cityVillages = ct.pincodes.reduce((s, p) => s + (p.villageCount || p.villages.length), 0);
      ctx.fillStyle = '#475569';
      ctx.font = '13px sans-serif';
      ctx.fillText(`${ct.pincodes.length} Pincodes · ~${cityVillages} Villages`, rx + 18, cursorY + 68);

      // Pincodes + sample villages
      const pinText = ct.pincodes.map((p) => p.code).join(', ');
      ctx.fillStyle = '#0369a1';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(`PIN: ${pinText.slice(0, 30)}`, rx + 290, cursorY + 34);

      const villagesList = ct.pincodes.flatMap((p) => p.villages).slice(0, 6).join(', ');
      ctx.fillStyle = '#334155';
      ctx.font = '13px sans-serif';
      ctx.fillText(villagesList.slice(0, 40), rx + 290, cursorY + 58);
      if (villagesList.length > 40) {
        ctx.fillText(villagesList.slice(40, 80), rx + 290, cursorY + 78);
      }

      // Population & Area
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 20px sans-serif';
      ctx.fillText(formatIN(ct.population), rx + 595, cursorY + 38);
      ctx.fillStyle = '#047857';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(`${formatIN(ct.areaKm2)} km²`, rx + 595, cursorY + 64);

      cursorY += rowH + 12;
    });

    // Bottom Total Summary Strip
    ctx.fillStyle = '#ecfdf5';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(rx, cursorY + 4, rw, 66, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#064e3b';
    ctx.font = '900 18px sans-serif';
    ctx.fillText(
      `TOTAL ALLOTTED COVERAGE: ${counts.citiesCount} Cities · ${counts.pincodesCount} Pincodes · ~${formatIN(counts.villagesCount)} Villages`,
      rx + 20,
      cursorY + 32
    );
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(
      `Combined Population: ${formatIN(zone.population)} (${formatLakhs(zone.population)}) · Total Area: ${formatIN(zone.areaKm2)} km²`,
      rx + 20,
      cursorY + 56
    );

    // 6. Footer
    ctx.fillStyle = '#062c22';
    ctx.fillRect(0, H - 44, W, 44);
    ctx.fillStyle = '#d1fae5';
    ctx.font = '14px sans-serif';
    ctx.fillText(
      `ⓘ Gazi Talbina Private Limited · Official Zone Boundary & Territory Record (${zone.id}) · Generated on ${todayISO()}`,
      42,
      H - 16
    );
  }, [computedZone, district, districtRing, districtZones]);

  useEffect(() => {
    if (viewTab === 'certificate') {
      drawCertificate();
    }
  }, [viewTab, drawCertificate]);

  if (!computedZone) return null;
  const { zone, daysLeft, populationSharePct, status } = computedZone;
  const counts = getZoneTerritoryCounts(zone);
  const excludedTalukas = getExcludedDistrictTalukas(zone, district?.cities);
  const fullText = buildZoneTerritoryReportText(computedZone, district?.cities);

  const areaCheckResult = React.useMemo(() => {
    const q = areaCheckQuery.trim().toLowerCase();
    if (!q) return null;

    const includedHits: string[] = [];
    for (const ct of zone.cities) {
      if (ct.name.toLowerCase().includes(q)) includedHits.push(`${ct.name} Taluka (All Pincodes)`);
      for (const pin of ct.pincodes) {
        if (pin.code.includes(q)) includedHits.push(`PIN ${pin.code} (${ct.name})`);
        for (const v of pin.villages) {
          if (v.toLowerCase().includes(q)) includedHits.push(`${v} — PIN ${pin.code} (${ct.name})`);
        }
      }
    }
    if (includedHits.length > 0) {
      return { included: true as const, matches: includedHits.slice(0, 5) };
    }

    const outsideHits: string[] = [];
    for (const ct of excludedTalukas) {
      const otherZone = districtZones.find((dz) => isCityDuplicateOrCovered(ct, dz.zone.cities));
      const locLabel = otherZone ? `${ct.name} (${otherZone.zone.id})` : `${ct.name} (Other/Unzoned)`;
      if (ct.name.toLowerCase().includes(q)) outsideHits.push(locLabel);
      for (const pin of ct.pincodes) {
        if (pin.code.includes(q)) outsideHits.push(`PIN ${pin.code} → ${locLabel}`);
        for (const v of pin.villages) {
          if (v.toLowerCase().includes(q)) outsideHits.push(`${v} (PIN ${pin.code}) → ${locLabel}`);
        }
      }
    }
    return { included: false as const, matches: outsideHits.slice(0, 4) };
  }, [areaCheckQuery, zone.cities, excludedTalukas, districtZones]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyPins = async () => {
    try {
      await navigator.clipboard.writeText(counts.allPincodes.join(', '));
      setCopiedPins(true);
      setTimeout(() => setCopiedPins(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const downloadPng = () => {
    drawCertificate();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `${zone.id.toLowerCase()}-allotted-territory.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-slate-900 border border-white/15 rounded-3xl p-4 sm:p-6 space-y-4 text-xs my-auto max-h-[94vh] overflow-y-auto thin-scroll">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-black text-emerald-400">{zone.id}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${STATUS_COLORS[status].badgeClass}`}>
                {zone.distributor ? `ACTIVE · ${daysLeft}d left` : 'AVAILABLE ZONE'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
              {zone.name} — Complete Allotted Area & Population
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied!' : 'Copy Full List'}</span>
            </button>
            <a
              href={buildWhatsAppAllotmentUrl(computedZone, district?.cities)}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" /> Send on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => {
                setViewTab('certificate');
                setTimeout(downloadPng, 60);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download PNG
            </button>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* View Toggle: Complete Area Breakdown vs Certificate Visual */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
          <button
            type="button"
            onClick={() => setViewTab('details')}
            className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
              viewTab === 'details' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
            }`}
          >
            1. Complete Area, Pincodes & Villages ({counts.citiesCount} Cities)
          </button>
          <button
            type="button"
            onClick={() => setViewTab('certificate')}
            className={`px-3.5 py-1.5 rounded-xl font-bold cursor-pointer ${
              viewTab === 'certificate' ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
            }`}
          >
            2. Territory Certificate Map (PNG Preview)
          </button>
        </div>

        {viewTab === 'details' ? (
          <div className="space-y-4">
            {/* Call-Desk Spoken Script Box */}
            <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-400/40 space-y-2">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">
                What to Tell {zone.distributor ? zone.distributor.firmName : 'Customer / Distributor'} on Call
              </div>
              <p className="text-slate-100 leading-relaxed">
                &ldquo;Under <b className="text-white">{zone.name}</b> ({zone.id}, {zone.districtName}), your exclusive allotted area covers{' '}
                <b className="text-emerald-300">{counts.citiesCount} Talukas/Cities ({zone.cities.map((c) => c.name).join(', ')})</b>,{' '}
                <b className="text-sky-300">{counts.pincodesCount} Pincodes ({counts.allPincodes.join(', ')})</b>, ~<b className="text-amber-300">{formatIN(counts.villagesCount)} Villages</b>,{' '}
                covering <b className="text-white">{formatIN(zone.areaKm2)} km²</b> with a total population of{' '}
                <b className="text-emerald-300">{formatIN(zone.population)} ({formatLakhs(zone.population)})</b>.&rdquo;
              </p>

              {/* Master Pincode Copy Bar + Quick Area Inclusion Checker */}
              <div className="pt-2 border-t border-emerald-400/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10.5px] font-bold text-sky-300 mr-1">Master Pincodes:</span>
                  {counts.allPincodes.map((pc) => (
                    <span key={pc} className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/30 font-mono font-bold text-sky-200 text-[10.5px]">
                      {pc}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCopyPins}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-[10.5px] cursor-pointer shrink-0"
                >
                  {copiedPins ? '✓ Pincodes Copied' : 'Copy Only Pincodes'}
                </button>
              </div>
            </div>

            {/* Instant Verification: Check if a Village / Pincode / Town falls inside this Zone */}
            <div className="p-3 rounded-2xl bg-slate-950/80 border border-white/15 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={areaCheckQuery}
                    onChange={(e) => setAreaCheckQuery(e.target.value)}
                    placeholder="Verify if a Village, Town, or Pincode falls in this Zone (e.g. Dabhadi, 423201, Deola)..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-white text-xs"
                  />
                </div>
                {areaCheckResult && (
                  <div
                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
                      areaCheckResult.included
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-red-500/20 border-red-400/50 text-red-300'
                    }`}
                  >
                    {areaCheckResult.included
                      ? `✓ YES, INCLUDED: ${areaCheckResult.matches.join(' · ')}`
                      : areaCheckResult.matches.length > 0
                        ? `✗ NOT IN THIS ZONE: Falls in ${areaCheckResult.matches.join(' · ')}`
                        : `✗ NOT FOUND in ${zone.name} (${zone.districtName})`}
                  </div>
                )}
              </div>

              {excludedTalukas.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-emerald-950/35 border border-emerald-500/25">
                    <span className="font-extrabold text-emerald-300">✓ INCLUDED TALUKAS ({zone.cities.length}): </span>
                    <span className="text-slate-200">{zone.cities.map((c) => c.name).join(', ')}</span>
                  </div>
                  <div className="p-2 rounded-xl bg-red-950/25 border border-red-500/25">
                    <span className="font-extrabold text-red-300">✗ EXCLUDED / NOT YOUR AREA ({excludedTalukas.length}): </span>
                    <span className="text-slate-300">{excludedTalukas.map((c) => c.name).join(', ')}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">{zone.distributor ? 'Allotted Distributor' : 'Status'}</div>
                <div className="font-bold text-white mt-0.5 truncate">
                  {zone.distributor ? zone.distributor.firmName : 'AVAILABLE (Open)'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {zone.distributor ? `${zone.distributor.ownerName} · ${zone.distributor.phone}` : `Target ${formatIN(zone.targetPackets)} pkts`}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Zone Population</div>
                <div className="font-black text-emerald-300 text-sm mt-0.5">{formatIN(zone.population)}</div>
                <div className="text-[11px] text-slate-400">{populationSharePct}% of {zone.districtName}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Total Territory Size</div>
                <div className="font-black text-white text-sm mt-0.5">{formatIN(zone.areaKm2)} km²</div>
                <div className="text-[11px] text-sky-300">{counts.citiesCount} Cities · {counts.pincodesCount} Pins</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400">Managed By</div>
                <div className="font-bold text-white mt-0.5">{zone.managedBy}</div>
                <div className="text-[11px] text-slate-400">
                  {zone.activeOrder ? `${zone.activeOrder.startDate} → ${zone.activeOrder.endDate}` : `${zone.defaultValidityDays}d cycle`}
                </div>
              </div>
            </div>

            {/* City -> Pincode -> Villages Complete Tree */}
            <div className="space-y-2.5">
              <div className="font-bold text-slate-200">
                Complete Breakdown of All {counts.citiesCount} Cities, {counts.pincodesCount} Pincodes & ~{formatIN(counts.villagesCount)} Villages:
              </div>
              {zone.cities.map((ct, idx) => (
                <div key={ct.id} className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2 py-0.5 rounded-md text-white font-black text-[11px]"
                        style={{ background: ZONE_VISUAL_PALETTE[idx % ZONE_VISUAL_PALETTE.length] }}
                      >
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-extrabold text-white">{ct.name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="text-emerald-300 font-bold">Pop: {formatIN(ct.population)} ({formatLakhs(ct.population)})</span>
                      <span className="text-slate-300 font-semibold">{formatIN(ct.areaKm2)} km²</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ct.pincodes.map((pin) => (
                      <div key={pin.code} className="p-2.5 rounded-xl bg-white/5 border border-sky-400/25 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-black text-sky-300">PIN {pin.code}</span>
                          <span className="text-[10.5px] text-amber-300 font-semibold">
                            ~{pin.villageCount || pin.villages.length} Villages
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {pin.villages.map((v) => (
                            <span key={v} className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 text-[10.5px]">
                              {v}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="rounded-2xl overflow-hidden border border-white/20 bg-slate-100 shadow-2xl">
              <canvas ref={canvasRef} className="w-full h-auto block" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={downloadPng}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Save High-Res Certificate PNG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface QuickAddModalProps {
  states: StateRecord[];
  districts: DistrictRecord[];
  zones: ZoneComputed[];
  telecallers: UserAccount[];
  onClose: () => void;
  onAutoCreateDistrictZones: (district: DistrictRecord) => void;
  onSave: (data: {
    zoneId: string;
    firmName: string;
    ownerName: string;
    phone: string;
    city: string;
    gstNumber: string;
    packets: number;
    validityDays: number;
    startDate: string;
    endDate: string;
    managedBy: string;
    extendExisting: boolean;
  }) => void;
}

export const QuickAddDistributorModal: React.FC<QuickAddModalProps> = ({
  states,
  districts,
  zones,
  telecallers,
  onClose,
  onAutoCreateDistrictZones,
  onSave,
}) => {
  const [citySearch, setCitySearch] = useState('');
  const [stateId, setStateId] = useState('MH');
  const stateDistricts = districts.filter((d) => d.stateId === stateId);
  const [districtId, setDistrictId] = useState('MH-NASH-07');
  const activeDistrict = stateDistricts.find((d) => d.id === districtId) || stateDistricts[0] || null;
  const distZones = zones.filter((z) => z.zone.districtId === activeDistrict?.id);

  const [zoneId, setZoneId] = useState(distZones[0]?.zone.id || '');
  const selectedZone = distZones.find((z) => z.zone.id === zoneId) || distZones[0] || null;

  const [firmName, setFirmName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [packets, setPackets] = useState(6000);
  const [validityDays, setValidityDays] = useState(90);
  const [managedBy, setManagedBy] = useState(selectedZone?.zone.managedBy || telecallers[0]?.name || 'Unassigned');

  const quickCityHits = React.useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ district: DistrictRecord; cityName: string; pincode?: string; zone?: ZoneComputed }> = [];
    for (const d of districts) {
      for (const ct of d.cities) {
        const pinMatch = ct.pincodes.find((p) => p.code.includes(q));
        if (ct.name.toLowerCase().includes(q) || pinMatch) {
          const zMatch = zones.find(
            (z) =>
              z.zone.districtId === d.id &&
              z.zone.cities.some((zc) => zc.id === ct.id || zc.name.toLowerCase() === ct.name.toLowerCase())
          );
          hits.push({ district: d, cityName: ct.name, pincode: pinMatch?.code, zone: zMatch });
          if (hits.length >= 6) return hits;
        }
      }
    }
    return hits;
  }, [citySearch, districts, zones]);

  const today = todayISO();
  const endDate = addDaysISO(today, validityDays);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedZone) return;
          onSave({
            zoneId: selectedZone.zone.id,
            firmName,
            ownerName,
            phone,
            city: city || selectedZone.zone.cities[0]?.name || activeDistrict?.name || '',
            gstNumber: '',
            packets,
            validityDays,
            startDate: today,
            endDate,
            managedBy,
            extendExisting: false,
          });
        }}
        className="w-full max-w-lg hud-glass rounded-2xl p-5 space-y-3.5 border border-white/15 text-xs my-auto"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-emerald-400 font-bold uppercase text-[11px]">City-First Fast Entry</div>
            <h3 className="text-base font-bold text-white">Appoint Distributor / Log Order</h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-slate-300 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fast City / Pincode Jump Search */}
        <div className="relative">
          <input
            value={citySearch}
            onChange={(e) => setCitySearch(e.target.value)}
            placeholder="Quick find by City or Pincode (e.g. Malegaon, 423203, Hunsur)..."
            className="w-full rounded-xl bg-slate-950 border border-emerald-500/40 px-3 py-2 text-white placeholder:text-slate-400"
          />
          {quickCityHits.length > 0 && (
            <div className="absolute left-0 right-0 top-10 bg-slate-950 border border-white/20 rounded-xl shadow-2xl z-20 max-h-44 overflow-y-auto">
              {quickCityHits.map((h, i) => (
                <button
                  type="button"
                  key={`${h.district.id}-${h.cityName}-${i}`}
                  onClick={() => {
                    setStateId(h.district.stateId);
                    setDistrictId(h.district.id);
                    if (h.zone) setZoneId(h.zone.zone.id);
                    setCity(h.cityName);
                    setCitySearch('');
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-white/10 border-b border-white/5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-white">
                      {h.cityName} {h.pincode ? `(${h.pincode})` : ''}
                    </div>
                    <div className="text-[10.5px] text-slate-400">{h.district.name}, {h.district.stateName}</div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${h.zone ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                    {h.zone ? h.zone.zone.id : 'No Zone Yet'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Step 1: Pick State -> District -> Zone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-slate-300 mb-1">State</label>
            <select
              value={stateId}
              onChange={(e) => {
                const sid = e.target.value;
                setStateId(sid);
                const firstD = districts.find((d) => d.stateId === sid);
                if (firstD) setDistrictId(firstD.id);
              }}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
            >
              {states.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">District</label>
            <select
              value={activeDistrict?.id || ''}
              onChange={(e) => setDistrictId(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
            >
              {stateDistricts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
        </div>

        {distZones.length === 0 && activeDistrict ? (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
            <span className="text-amber-200">
              <b>{activeDistrict.name}</b> has no zones yet. Create 5–7L zones in 1 click:
            </span>
            <button
              type="button"
              onClick={() => onAutoCreateDistrictZones(activeDistrict)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold shrink-0 cursor-pointer"
            >
              Create Zones
            </button>
          </div>
        ) : (
          <div>
            <label className="block text-slate-300 mb-1">Select Zone</label>
            <select
              value={selectedZone?.zone.id || ''}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
            >
              {distZones.map((z) => (
                <option key={z.zone.id} value={z.zone.id}>
                  {z.zone.id} · {z.zone.name} ({z.zone.distributor ? `Current: ${z.zone.distributor.firmName}` : 'AVAILABLE'})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Step 2: Distributor & Order */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-slate-300 mb-1">Firm Name *</label>
            <input value={firmName} onChange={(e) => setFirmName(e.target.value)} required placeholder="e.g. Al-Madina Traders" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Owner Name *</label>
            <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required placeholder="Contact person" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Mobile / WhatsApp *</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="10-digit number" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">City / Taluka</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Malegaon" className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Total Packets *</label>
            <input type="number" min={100} value={packets} onChange={(e) => setPackets(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Validity (Days) *</label>
            <input type="number" min={7} value={validityDays} onChange={(e) => setValidityDays(Number(e.target.value))} required className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-bold" />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 mb-1">Managed By (Telecaller)</label>
          <select value={managedBy} onChange={(e) => setManagedBy(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white">
            {telecallers.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
            <option value="Unassigned">Unassigned</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={!selectedZone}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm cursor-pointer"
        >
          Save Distributor & Activate Zone ({today} → {endDate})
        </button>
      </form>
    </div>
  );
};
