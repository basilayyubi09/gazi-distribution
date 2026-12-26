/**
 * Joins neighbouring areas (pincodes, towns, whole Talukas) into sales zones the way a field team works them:
 * every zone is one connected block around a centre, holds a similar number of people, and keeps a town with the
 * villages next to it. Areas are never cut here. The caller passes the areas of one district only.
 */
export interface GroupUnit {
  id: string;
  /** Areas of one Taluka share this; a Taluka is kept together when that costs nothing else */
  parent: string;
  pop: number;
  lng: number;
  lat: number;
  areaKm2: number;
  near: string[];
}

/** Repeatable random numbers: the same district always gets the same zones */
function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TRIES = 10;
/** More starts for a district that still has a zone outside the wanted size */
const MORE_TRIES = 40;

export function groupUnitsIntoZones(units: GroupUnit[], count: number, min: number, max: number): number[] {
  const n = units.length;
  if (count <= 1 || n === 0) return units.map(() => 0);
  if (count >= n) return units.map((_, i) => i);

  const cos = Math.cos((units.reduce((s, u) => s + u.lat, 0) / n) * (Math.PI / 180));
  const xs = units.map((u) => u.lng * cos * 111);
  const ys = units.map((u) => u.lat * 111);
  const dist = (i: number, x: number, y: number) => Math.hypot(xs[i] - x, ys[i] - y);

  // ---- who touches whom ----
  const indexOf = new Map(units.map((u, i) => [u.id, i]));
  const near: Set<number>[] = units.map(() => new Set());
  const link = (a: number, b: number) => {
    near[a].add(b);
    near[b].add(a);
  };
  units.forEach((u, i) => u.near.forEach((id) => indexOf.has(id) && indexOf.get(id) !== i && link(i, indexOf.get(id)!)));
  // Islands and areas without a known neighbour join the closest other block
  for (;;) {
    const seen = new Set<number>([0]);
    const stack = [0];
    while (stack.length) near[stack.pop()!].forEach((j) => !seen.has(j) && (seen.add(j), stack.push(j)));
    if (seen.size === n) break;
    let best: [number, number, number] = [Infinity, 0, 0];
    for (let i = 0; i < n; i++) {
      if (!seen.has(i)) continue;
      for (let j = 0; j < n; j++) if (!seen.has(j)) best = dist(i, xs[j], ys[j]) < best[0] ? [dist(i, xs[j], ys[j]), i, j] : best;
    }
    link(best[1], best[2]);
  }
  const nearList = near.map((s) => [...s]);

  const total = units.reduce((s, u) => s + u.pop, 0) || 1;
  const target = total / count;
  // A typical distance inside a zone, so that the cost does not depend on the size of the district
  const reach = Math.max(1, Math.sqrt(units.reduce((s, u) => s + u.areaKm2, 0) / count / Math.PI));
  const parents = [...new Set(units.map((u) => u.parent))];
  const parentOf = units.map((u) => parents.indexOf(u.parent));

  const outside = (pop: number) => (pop < min ? (min - pop) / target : pop > max ? (pop - max) / target : 0);
  /** Cost of one zone: size first, then roundness, then whole Talukas */
  const zoneCost = (members: number[]): number => {
    if (members.length === 0) return 1000;
    let pop = 0;
    let area = 0;
    let cx = 0;
    let cy = 0;
    members.forEach((i) => {
      pop += units[i].pop;
      const w = units[i].pop + 1;
      area += w;
      cx += xs[i] * w;
      cy += ys[i] * w;
    });
    cx /= area;
    cy /= area;
    let far = 0;
    let openSides = 0;
    let sides = 0;
    const inside = new Set(members);
    const seenParents = new Set<number>();
    members.forEach((i) => {
      // Half by people, half by land: a long empty tail also counts
      const share = 0.5 * (units[i].pop / Math.max(1, pop)) + 0.5 / members.length;
      far += share * (dist(i, cx, cy) / reach) ** 2;
      nearList[i].forEach((j) => {
        sides++;
        if (!inside.has(j)) openSides++;
      });
      seenParents.add(parentOf[i]);
    });
    const out = outside(pop);
    return (
      (out > 0 ? 1.5 + 40 * out + 400 * out * out : 0) +
      2 * ((pop - target) / target) ** 2 +
      1.6 * far +
      1.2 * (sides ? openSides / sides : 0) +
      0.12 * (seenParents.size - 1)
    );
  };

  const staysConnected = (members: Set<number>, without: number): boolean => {
    const around = nearList[without].filter((j) => members.has(j));
    if (around.length <= 1) return members.size > 1;
    const seen = new Set<number>([around[0]]);
    const stack = [around[0]];
    while (stack.length) {
      for (const j of nearList[stack.pop()!]) {
        if (j === without || seen.has(j) || !members.has(j)) continue;
        seen.add(j);
        stack.push(j);
      }
    }
    return around.every((j) => seen.has(j));
  };

  let bestZones: number[] = [];
  let bestCost = Infinity;
  const isDone = () => {
    const pops = new Array(count).fill(0);
    bestZones.forEach((z, i) => (pops[z] += units[i].pop));
    return pops.every((p) => outside(p) === 0);
  };
  for (let attempt = 0; attempt < (n > 250 ? 2 : TRIES) || (attempt < MORE_TRIES && n <= 200 && !isDone()); attempt++) {
    const random = makeRandom(7919 * (attempt + 1) + n * 31 + count);

    // ---- centres: far apart, in populated areas ----
    const seeds: number[] = [];
    const taken = new Uint8Array(n);
    const gap = units.map(() => Infinity);
    // With many zones the town needs more centres than the empty land: measure the gap in zone widths of that place
    const spread = (i: number) =>
      count > 25 ? Math.min(4, (gap[i] ** 2 * Math.PI * (units[i].pop + 1)) / (target * Math.max(0.1, units[i].areaKm2))) : gap[i] ** 2;
    while (seeds.length < count) {
      const weights = units.map((u, i) => (seeds.length ? spread(i) : 1) * (u.pop + 1) * (taken[i] ? 0 : 1));
      let r = random() * weights.reduce((s, w) => s + w, 0);
      let pick = weights.findIndex((w) => (r -= w) <= 0 && w > 0);
      if (pick < 0) pick = taken.indexOf(0);
      seeds.push(pick);
      taken[pick] = 1;
      units.forEach((_, i) => (gap[i] = Math.min(gap[i], dist(i, xs[pick], ys[pick]))));
    }

    // ---- growth: the zone with the fewest people takes its nearest free neighbour ----
    const zoneOf = units.map(() => -1);
    const members: Set<number>[] = seeds.map((s, z) => {
      zoneOf[s] = z;
      return new Set([s]);
    });
    const pops = seeds.map((s) => units[s].pop);
    const stuck = new Set<number>();
    for (let left = n - count; left > 0; ) {
      let z = -1;
      pops.forEach((p, k) => !stuck.has(k) && (z < 0 || p < pops[z]) && (z = k));
      if (z < 0) break;
      let pick = -1;
      let bestD = Infinity;
      members[z].forEach((i) =>
        nearList[i].forEach((j) => {
          if (zoneOf[j] >= 0) return;
          const d = dist(j, xs[seeds[z]], ys[seeds[z]]);
          if (d < bestD) [bestD, pick] = [d, j];
        })
      );
      if (pick < 0) {
        stuck.add(z);
        continue;
      }
      zoneOf[pick] = z;
      members[z].add(pick);
      pops[z] += units[pick].pop;
      left--;
    }

    // ---- improvement: areas at a border change sides while that lowers the cost ----
    const costs = members.map((m) => zoneCost([...m]));
    let cost = costs.reduce((s, c) => s + c, 0);
    let low = cost;
    let lowZones = [...zoneOf];
    const steps = 1500 + n * (n > 250 ? 220 : 130);
    for (let step = 0; step < steps; step++) {
      const heat = 0.6 * (1 - step / steps) ** 2 + 1e-4;
      const i = Math.floor(random() * n);
      const from = zoneOf[i];
      const others = [...new Set(nearList[i].map((j) => zoneOf[j]))].filter((z) => z !== from);
      if (others.length === 0 || members[from].size === 1) continue;
      const to = others[Math.floor(random() * others.length)];
      if (!staysConnected(members[from], i)) continue;
      const fromNext = zoneCost([...members[from]].filter((j) => j !== i));
      const toNext = zoneCost([...members[to], i]);
      const change = fromNext + toNext - costs[from] - costs[to];
      if (change > 0 && random() >= Math.exp(-change / heat)) continue;
      members[from].delete(i);
      members[to].add(i);
      zoneOf[i] = to;
      costs[from] = fromNext;
      costs[to] = toNext;
      cost += change;
      if (cost < low - 1e-9) {
        low = cost;
        lowZones = [...zoneOf];
      }
    }
    if (low < bestCost) {
      bestCost = low;
      bestZones = lowZones;
    }
  }
  return bestZones;
}
