import { WorldData, demAt, signedCoast, landAt, pointInRing } from './data';
import { GBuf } from './buf';

export const CHUNK = 512, WX0 = -5632, WZ0 = -14336, CNX = 27, CNZ = 45;
export const chunkKey = (cx: number, cz: number) => cz * 64 + cx;
export const chunkCoord = (x: number, z: number): [number, number] => [Math.floor((x - WX0) / CHUNK), Math.floor((z - WZ0) / CHUNK)];

export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nkey = (x: number, z: number) => (Math.round(x * 10) + 100000) * 400000 + (Math.round(z * 10) + 200000);
export const SIDEWALK = 0.22;
const SIDEWALK_BORDER_W = 1.65;
const MASK_SIDEWALK_PAD = 0.78;
const SIDEWALK_SURFACE_LIFT = 0.03;
const isRealTunnel = (w: WorldData, r: number): boolean =>
  (w.rFlags[r] & 8) !== 0 && (w.rLayer[r] < 0 || w.rCls[r] <= 1);

export interface JEnd { way: number; k: number; dir: number; dx: number; dz: number; half: number; ang: number; trimPos: number; trimNeg: number }
export interface JFillet { poly: number[]; arc: number[]; cx: number; cz: number; r: number; noFurn: boolean; aWay: number; bWay: number }
export interface Junction { x: number; z: number; y: number; ends: JEnd[]; fillets: JFillet[]; radius: number; cross: number; minCls: number; isMerge: boolean }

export const BIG: { re: RegExp; C: number; ramp: number; susp: boolean; zMax?: number }[] = [
  { re: /^(Brooklyn–Battery Tunnel|Holland Tunnel|Queens–Midtown Tunnel)$/, C: 14, ramp: 210, susp: false },
  { re: /^Brooklyn Bridge$/, C: 41, ramp: 330, susp: true },
  { re: /^Manhattan Bridge$/, C: 41, ramp: 330, susp: true },
  { re: /^Williamsburg Bridge$/, C: 41, ramp: 330, susp: true },
  { re: /Queensboro Bridge/, C: 38, ramp: 300, susp: false },
  { re: /^George Washington Bridge/, C: 66, ramp: 360, susp: true },
  { re: /Robert F\. Kennedy Bridge/, C: 30, ramp: 240, susp: false },
  { re: /^Washington Bridge$/, C: 40, ramp: 150, susp: false },
  { re: /^Alexander Hamilton Bridge$/, C: 46, ramp: 160, susp: false },
  { re: /^High Bridge$/, C: 42, ramp: 150, susp: false },
  { re: /Henry Hudson Parkway/, C: 36, ramp: 140, susp: false, zMax: -12800 },
  { re: /Willis Avenue Bridge|Third Avenue Bridge|3rd Avenue Bridge|Madison Avenue Bridge|Macombs Dam Bridge|145th Street Bridge|University Heights Bridge|Roosevelt Island Bridge|Broadway/, C: 11, ramp: 110, susp: false },
];

export function carriageWidth(cls: number, flags: number, lanes: number, wtag: number): number {
  const oneway = (flags & 1) !== 0;
  if (wtag >= 4 && wtag <= 34 && cls <= 8) return wtag;
  let w = 8;
  switch (cls) {
    case 0: case 2: w = (lanes || (oneway ? 3 : 6)) * 3.3 + 1.4; if (!oneway && lanes === 0) w = 15; break;
    case 1: w = (lanes || 1) * 3.4 + 1.2; break;
    case 3: w = oneway ? (lanes ? lanes * 3.2 + 2.8 : 13.5) : (lanes ? Math.max(lanes, 2) * 3.1 + 4 : 15.5); break;
    case 4: w = oneway ? (lanes ? lanes * 3.1 + 2.4 : 11.5) : (lanes ? Math.max(lanes, 2) * 3.0 + 4 : 13.5); break;
    case 5: w = lanes ? Math.max(oneway ? 1 : 2, lanes) * 3.1 + 2.4 : oneway ? 10 : 12.5; break;
    case 6: w = lanes ? Math.max(oneway ? 1 : 2, lanes) * 3.1 + 2.4 : oneway ? 8.8 : 10.4; break;
    case 7: w = 5.4; break;
    case 8: w = 4.8; break;
    case 9: w = 2.8; break;
    case 10: w = 2.4; break;
    default: w = 2;
  }
  return Math.max(3.2, Math.min(27, w));
}

/** Lane tags describe travel lanes, not parking bays or shoulders. */
export function laneLayout(cls: number, flags: number, lanes: number, width: number) {
  const oneway = (flags & 1) !== 0;
  const margin = cls <= 2 ? 1.6 : 0.8;
  const parkingStreet = cls >= 3 && cls <= 6 && (flags & 12) === 0;
  const inferredParking = parkingStreet && width >= 8.5;
  const usable = width - (inferredParking ? 4.8 : margin);
  const count = Math.max(oneway ? 1 : 2, Math.min(lanes || Math.round(usable / 3.2), Math.floor((width - margin) / 2.8)));
  const parking = parkingStreet && width - count * 3 >= 4.8;
  return { count, parking, travel: width - (parking ? 4.8 : margin) };
}

export interface SegRef { way: number; i: number }

const splitWorlds = new WeakSet<WorldData>();
const waterfrontName = /^(FDR Drive|West Street|South Street|West Side Highway|Henry Hudson Parkway|Harlem River Drive|Riverside Drive)$/;

/** Collapse source upper/lower carriageways onto one connected bridge deck. */
function flattenBridgeLevels(w: WorldData) {
  const pts = w.rPts, moved = new Map<number, [number, number]>();
  const inserts = new Map<number, { t: number; x: number; z: number }[]>();
  for (const [name, level, twoWay] of [[/^George Washington Bridge/, 2, false], [/^Queensboro Bridge$/, 2, false], [/^Henry Hudson Parkway$/, 2, true]] as const) {
    const roads = Array.from({ length: w.nR }, (_, r) => r).filter(r =>
      w.rCls[r] <= 7 && (w.rFlags[r] & 4) && name.test(w.names[w.rName[r] - 1] || '') &&
      (!twoWay || pts[w.rStart[r] * 2 + 1] < -12800));
    const retained = roads.filter(r => w.rLayer[r] === level);
    const anchors = new Map<number, [number, number]>();
    for (const r of retained) for (let k = 0; k < w.rN[r]; k++) {
      const p = w.rStart[r] + k, x = pts[p * 2], z = pts[p * 2 + 1];
      anchors.set(nkey(x, z), [x, z]);
    }
    if (name.test('George Washington Bridge')) {
      for (let r = 0; r < w.nR; r++) if (w.rCls[r] === 1 && (w.rFlags[r] & 4) && w.rLayer[r] === 1 && !w.rName[r]) roads.push(r);
    }
    for (const r of roads) {
      if (w.rLayer[r] === level) continue;
      const s = w.rStart[r], n = w.rN[r], matches: { r: number; i: number; t: number; x: number; z: number }[] = [];
      for (let k = 0; k < n; k++) {
        const x = pts[(s + k) * 2], z = pts[(s + k) * 2 + 1];
        let distance = Infinity, match: typeof matches[number] | undefined;
        for (const other of retained) {
          const os = w.rStart[other], end = os + w.rN[other] - 1;
          // One-way duplicates follow the same direction; opposing traffic keeps its own lane.
          if (!twoWay && (w.rFlags[r] & 1) && (pts[(s + n - 1) * 2] - pts[s * 2]) * (pts[end * 2] - pts[os * 2])
              + (pts[(s + n - 1) * 2 + 1] - pts[s * 2 + 1]) * (pts[end * 2 + 1] - pts[os * 2 + 1]) <= 0) continue;
          for (let p = os; p < end; p++) {
            const ax = pts[p * 2], az = pts[p * 2 + 1], dx = pts[(p + 1) * 2] - ax, dz = pts[(p + 1) * 2 + 1] - az;
            const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
            const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz);
            if (d < distance) { distance = d; match = { r: other, i: p - os, t, x: qx, z: qz }; }
          }
        }
        if (!match || distance > 18) break;
        matches.push(match);
      }
      if (matches.length !== n) continue;
      for (let k = 0; k < n; k++) {
        const m = matches[k];
        const node = nkey(pts[(s + k) * 2], pts[(s + k) * 2 + 1]);
        const point = anchors.get(node) || moved.get(node) || [m.x, m.z];
        m.x = point[0]; m.z = point[1];
        moved.set(node, point);
        const key = m.r * 65536 + m.i;
        let list = inserts.get(key); if (!list) inserts.set(key, (list = [])); list.push(m);
      }
      w.rCls[r] = 11;
    }
    if (twoWay && roads.some(r => w.rCls[r] === 11)) for (const r of retained) {
      w.rFlags[r] &= ~1; w.rLanes[r] = 6; w.rWidthTag[r] = 0;
    }
  }
  if (!moved.size) return;
  const out: number[] = [], starts = new Uint32Array(w.nR), counts = new Uint16Array(w.nR);
  for (let r = 0; r < w.nR; r++) {
    starts[r] = out.length / 2;
    const s = w.rStart[r];
    for (let k = 0; k < w.rN[r]; k++) {
      const x = pts[(s + k) * 2], z = pts[(s + k) * 2 + 1];
      const point = moved.get(nkey(x, z)) || [x, z];
      out.push(...point);
      for (const m of (inserts.get(r * 65536 + k) || []).sort((a, b) => a.t - b.t)) {
        if (m.t > 0.001 && m.t < 0.999 && Math.hypot(out[out.length - 2] - m.x, out[out.length - 1] - m.z) > 0.1) out.push(m.x, m.z);
      }
    }
    counts[r] = out.length / 2 - starts[r];
  }
  w.rStart = starts; w.rN = counts; w.rPts = new Float32Array(out);
}

/** Keep isolated drop-off loops from rendering as extra branches of a waterfront road. */
function cleanWaterfrontLoops(w: WorldData) {
  const uses = new Map<number, number>(), waterfrontNodes = new Map<number, number[]>();
  for (let r = 0; r < w.nR; r++) {
    if (w.rCls[r] > 7) continue;
    const waterfront = w.rCls[r] <= 6 && w.rLayer[r] === 0 && !(w.rFlags[r] & 12) && waterfrontName.test(w.names[w.rName[r] - 1] || '');
    for (let k = 0; k < w.rN[r]; k++) {
      const p = w.rStart[r] + k, key = nkey(w.rPts[p * 2], w.rPts[p * 2 + 1]);
      uses.set(key, (uses.get(key) || 0) + 1);
      if (waterfront) {
        let list = waterfrontNodes.get(key); if (!list) waterfrontNodes.set(key, (list = [])); list.push(r);
      }
    }
  }
  for (let r = 0; r < w.nR; r++) {
    if (w.rCls[r] !== 7 || w.rName[r] || w.rLanes[r] > 1 || w.rLayer[r] !== 0 || (w.rFlags[r] & 12)) continue;
    const s = w.rStart[r], end = s + w.rN[r] - 1;
    const parents = waterfrontNodes.get(nkey(w.rPts[s * 2], w.rPts[s * 2 + 1])) || [];
    const otherEnd = waterfrontNodes.get(nkey(w.rPts[end * 2], w.rPts[end * 2 + 1])) || [];
    if (!parents.some(parent => otherEnd.includes(parent))) continue;
    let length = 0, access = false;
    for (let p = s + 1; p <= end; p++) {
      length += Math.hypot(w.rPts[p * 2] - w.rPts[(p - 1) * 2], w.rPts[p * 2 + 1] - w.rPts[(p - 1) * 2 + 1]);
      if (p < end && (uses.get(nkey(w.rPts[p * 2], w.rPts[p * 2 + 1])) || 0) > 1) access = true;
    }
    if (!access && length < 120) w.rCls[r] = 10;
  }
}

/** Drop free interior points that make an offset ribbon fold; shared junctions and endpoints stay fixed. */
function pruneFoldedFreeVertices(w: WorldData) {
  const nodeKey = (x: number, z: number) => (Math.round(x * 10) + 100000) * 400000 + (Math.round(z * 10) + 200000);
  const baseHalf = new Float32Array(w.nR);
  const ribbon = (r: number) => w.rCls[r] < 11 && (w.rCls[r] <= 7 || (w.rFlags[r] & 4) !== 0);
  for (let r = 0; r < w.nR; r++) baseHalf[r] = carriageWidth(w.rCls[r], w.rFlags[r], w.rLanes[r], w.rWidthTag[r]) / 2;
  for (let pass = 0; pass < 6; pass++) {
    const uses = new Map<number, number>();
      const endsAt = new Map<number, { r: number; dx: number; dz: number; flags: number; dir: number }[]>();
    const carvedEnds = new Map<number, number>();
    for (let r = 0; r < w.nR; r++) {
      if (!ribbon(r) || w.rN[r] < 2) continue;
      const s = w.rStart[r], n = w.rN[r];
      const carved = w.rCls[r] <= 7 && (w.rFlags[r] & 4) === 0;
      for (let k = 0; k < n; k++) {
        const key = nodeKey(w.rPts[(s + k) * 2], w.rPts[(s + k) * 2 + 1]);
        uses.set(key, (uses.get(key) ?? 0) + 1);
        if (carved) carvedEnds.set(key, (carvedEnds.get(key) ?? 0) + (k === 0 || k === n - 1 ? 1 : 2));
        if (w.rCls[r] > 7 || (k !== 0 && k !== n - 1)) continue;
        const q = k === 0 ? s + 1 : s + n - 2, p = s + k;
        const dx = w.rPts[q * 2] - w.rPts[p * 2], dz = w.rPts[q * 2 + 1] - w.rPts[p * 2 + 1], L = Math.hypot(dx, dz) || 1;
        let list = endsAt.get(key); if (!list) endsAt.set(key, (list = []));
        list.push({ r, dx: dx / L, dz: dz / L, flags: w.rFlags[r], dir: k === 0 ? 1 : -1 });
      }
    }
    const paired = (list: { r: number; flags: number; dir: number; dx: number; dz: number }[] | undefined, r: number) => {
      if (!list || list.length !== 2 || list[0].r === list[1].r) return null;
      if ((list[0].flags & 1) !== (list[1].flags & 1)) return null;
      if ((list[0].flags & 1) && list[0].dir === list[1].dir) return null;
      if (list[0].dx * list[1].dx + list[0].dz * list[1].dz > -0.7) return null;
      return list[0].r === r ? list[1] : list[0];
    };
    const removed = new Map<number, Set<number>>();
    for (let r = 0; r < w.nR; r++) {
      if (!ribbon(r) || w.rN[r] < 3) continue;
      const s = w.rStart[r], n = w.rN[r], half = baseHalf[r];
      const free = (k: number) => k > 0 && k < n - 1 && uses.get(nodeKey(w.rPts[(s + k) * 2], w.rPts[(s + k) * 2 + 1])) === 1;
      const endpointHalf = (k: number): number => {
        const key = nodeKey(w.rPts[(s + k) * 2], w.rPts[(s + k) * 2 + 1]);
        const other = paired(endsAt.get(key), r);
        return other ? (half + baseHalf[other.r]) / 2 : half;
      };
      const total = (() => { let a = 0; for (let k = 1; k < n; k++) a += Math.hypot(w.rPts[(s + k) * 2] - w.rPts[(s + k - 1) * 2], w.rPts[(s + k) * 2 + 1] - w.rPts[(s + k - 1) * 2 + 1]); return a; })();
      const taper = Math.min(45, total / 2);
      const startHalf = endpointHalf(0), endHalf = endpointHalf(n - 1);
      const effHalf = (k: number): number => {
        let a = 0; for (let j = 1; j <= k; j++) a += Math.hypot(w.rPts[(s + j) * 2] - w.rPts[(s + j - 1) * 2], w.rPts[(s + j) * 2 + 1] - w.rPts[(s + j - 1) * 2 + 1]);
        const fa = taper > 0 ? 1 - smooth(0, taper, a) : 0, fb = taper > 0 ? 1 - smooth(0, taper, total - a) : 0;
        return half + (startHalf - half) * fa + (endHalf - half) * fb;
      };
      const mitre = (k: number, fwd: boolean, dx: number, dz: number, L: number): [number, number] => {
        const nx = -dz / L, nz = dx / L;
        const key = nodeKey(w.rPts[(s + k) * 2], w.rPts[(s + k) * 2 + 1]);
        if ((carvedEnds.get(key) ?? 0) >= 3) return [nx, nz];
        let odx = 0, odz = 0, haveOther = false;
        if (k > 0 && k < n - 1) {
          const j2 = fwd ? k + 1 : k - 1;
          const cx = w.rPts[(s + k) * 2], cz = w.rPts[(s + k) * 2 + 1];
          const ox = w.rPts[(s + j2) * 2] - cx, oz = w.rPts[(s + j2) * 2 + 1] - cz, ol = Math.hypot(ox, oz) || 1;
          odx = ox / ol; odz = oz / ol; haveOther = true;
        } else {
          const other = paired(endsAt.get(key), r);
          if (other) { odx = other.dx; odz = other.dz; haveOther = true; }
        }
        if (!haveOther) return [nx, nz];
        const ex = fwd ? odx : -odx, ez = fwd ? odz : -odz;
        let mx = nx - ez, mz = nz + ex;
        const ml = Math.hypot(mx, mz);
        if (ml < 0.3) return [nx, nz];
        mx /= ml; mz /= ml;
        const sc = 1 / Math.max(0.55, mx * nx + mz * nz);
        return [mx * sc, mz * sc];
      };
      for (let i = 0; i + 1 < n; i++) {
        const p0 = s + i, p1 = p0 + 1;
        const ax = w.rPts[p0 * 2], az = w.rPts[p0 * 2 + 1], dx = w.rPts[p1 * 2] - ax, dz = w.rPts[p1 * 2 + 1] - az, L = Math.hypot(dx, dz);
        if (L < 0.05) continue;
        const mS = mitre(i, false, dx, dz, L), mE = mitre(i + 1, true, dx, dz, L);
        const h0 = effHalf(i), h1 = effHalf(i + 1);
        const A: [number, number] = [ax - mS[0] * h0, az - mS[1] * h0], B: [number, number] = [ax + mS[0] * h0, az + mS[1] * h0];
        const C: [number, number] = [w.rPts[p1 * 2] + mE[0] * h1, w.rPts[p1 * 2 + 1] + mE[1] * h1], D: [number, number] = [w.rPts[p1 * 2] - mE[0] * h1, w.rPts[p1 * 2 + 1] - mE[1] * h1];
        const cr = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        const cs = [cr(A, B, C), cr(B, C, D), cr(C, D, A), cr(D, A, B)];
        if (cs.every(v => v < 0) || cs.every(v => v > 0)) continue;
        let set = removed.get(r); if (!set) removed.set(r, (set = new Set()));
        if (free(i)) set.add(i);
        if (free(i + 1)) set.add(i + 1);
      }
      // Do not leave a hairpin behind where a fold cluster was simplified away.
      for (let k = 1; k + 1 < n; k++) {
        if (!free(k)) continue;
        const p = s + k;
        const ux = w.rPts[p * 2] - w.rPts[(p - 1) * 2], uz = w.rPts[p * 2 + 1] - w.rPts[(p - 1) * 2 + 1];
        const vx = w.rPts[(p + 1) * 2] - w.rPts[p * 2], vz = w.rPts[(p + 1) * 2 + 1] - w.rPts[p * 2 + 1];
        const len = Math.hypot(ux, uz) * Math.hypot(vx, vz);
        if (len > 1e-6 && (ux * vx + uz * vz) / len < -0.5) {
          let set = removed.get(r); if (!set) removed.set(r, (set = new Set()));
          set.add(k);
        }
      }
    }
    let changed = false;
    for (const drop of removed.values()) if (drop.size) changed = true;
    if (!changed) break;
    const pts: number[] = [], starts = new Uint32Array(w.nR), counts = new Uint16Array(w.nR);
    for (let r = 0; r < w.nR; r++) {
      starts[r] = pts.length / 2;
      const s = w.rStart[r], drop = removed.get(r);
      for (let k = 0; k < w.rN[r]; k++) {
        if (!drop?.has(k)) pts.push(w.rPts[(s + k) * 2], w.rPts[(s + k) * 2 + 1]);
      }
      counts[r] = pts.length / 2 - starts[r];
    }
    w.rStart = starts; w.rN = counts; w.rPts = new Float32Array(pts);
  }
}

/**
 * Restore shared junction vertices where two at-grade surface streets cross or meet
 * without a shared node due to per-way polyline simplification in `manhattan.bin`.
 * Splits crossings on all surface vehicle classes, then normalizes tunnel and bridge ways.
 */
function splitMissingCrossings(w: WorldData) {
  if (splitWorlds.has(w)) return;
  splitWorlds.add(w);
  // The driving world has no underground roads. Water crossings become single-deck bridges.
  for (let r = 0; r < w.nR; r++) {
    if (w.rCls[r] > 7) continue;
    const name = w.names[w.rName[r] - 1] || '';
    if (name === 'Park Avenue Tunnel') { w.rCls[r] = 11; w.rFlags[r] &= ~12; continue; }
    if (name === 'Park Avenue' && (w.rFlags[r] & 12)) {
      w.rFlags[r] &= ~12;
      w.rLayer[r] = 0;
    }
    if (!(w.rFlags[r] & 8) && w.rLayer[r] >= 0) continue;
    const s = w.rStart[r], n = w.rN[r];
    let waterCrossing = /^(Brooklyn–Battery Tunnel|Holland Tunnel|Queens–Midtown Tunnel)$/.test(name);
    for (let i = 0; i + 1 < n && !waterCrossing; i++) {
      const p = s + i, ax = w.rPts[p * 2], az = w.rPts[p * 2 + 1];
      const dx = w.rPts[p * 2 + 2] - ax, dz = w.rPts[p * 2 + 3] - az;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 8));
      for (let k = 0; k <= steps; k++) if (!landAt(w, ax + dx * k / steps, az + dz * k / steps)) { waterCrossing = true; break; }
    }
    w.rFlags[r] = (w.rFlags[r] & ~8) | (waterCrossing ? 4 : 0);
    w.rLayer[r] = waterCrossing ? 1 : 0;
  }
  flattenBridgeLevels(w);
  // The narrow 12th Avenue carriageway near West 56th is the other half of the divided boulevard.
  for (let r = 0; r < w.nR; r++) {
    if (w.rCls[r] === 1 && (w.rFlags[r] & 1) && w.rLayer[r] === 0 && !w.rName[r] && w.rLanes[r] === 2) {
      const s = w.rStart[r], end = s + w.rN[r] - 1;
      const x = (w.rPts[s * 2] + w.rPts[end * 2]) / 2, z = (w.rPts[s * 2 + 1] + w.rPts[end * 2 + 1]) / 2;
      if (x > -820 && x < -790 && z > -1340 && z < -1280) w.rLanes[r] = 1;
    }
    if (w.rCls[r] !== 3 || w.rLayer[r] !== 0 || (w.rFlags[r] & 12) || w.names[w.rName[r] - 1] !== '12th Avenue') continue;
    const s = w.rStart[r], end = s + w.rN[r] - 1;
    const x = (w.rPts[s * 2] + w.rPts[end * 2]) / 2, z = (w.rPts[s * 2 + 1] + w.rPts[end * 2 + 1]) / 2;
    if (x < -760 || x > -675 || z < -1490 || z > -1300) continue;
    w.rCls[r] = 2; w.rLanes[r] = 4;
  }

  // Closed service-area outlines are polygons, not centerlines for lanes and curbs.
  for (let r = 0; r < w.nR; r++) {
    if (w.rCls[r] !== 7 || w.rName[r] || (w.rFlags[r] & 13)) continue;
    const s = w.rStart[r], n = w.rN[r], end = s + n - 1;
    if (n < 4 || Math.hypot(w.rPts[s * 2] - w.rPts[end * 2], w.rPts[s * 2 + 1] - w.rPts[end * 2 + 1]) > 0.2) continue;
    let area = 0, perimeter = 0;
    for (let k = s + 1; k <= end; k++) {
      const ax = w.rPts[(k - 1) * 2], az = w.rPts[(k - 1) * 2 + 1], bx = w.rPts[k * 2], bz = w.rPts[k * 2 + 1];
      area += ax * bz - bx * az; perimeter += Math.hypot(bx - ax, bz - az);
    }
    if (Math.abs(area) / Math.max(1, perimeter) < 8) w.rCls[r] = 8;
  }

  // Duplicate bridge ways sharing both ends otherwise create overlapping decks and conflicting rails.
  const bridgeWays = new Map<string, number>();
  const surfaceWays = new Set<string>();
  const wayEnds = (r: number) => {
    const s = w.rStart[r], end = s + w.rN[r] - 1;
    return `${w.rLayer[r]}:${nkey(w.rPts[s * 2], w.rPts[s * 2 + 1])}:${nkey(w.rPts[end * 2], w.rPts[end * 2 + 1])}`;
  };
  for (let r = 0; r < w.nR; r++) if (w.rCls[r] <= 6 && (w.rFlags[r] & 12) === 0) surfaceWays.add(wayEnds(r));
  for (let r = 0; r < w.nR; r++) {
    // A redundant bicycle spur beside the same through street is a path, not a second car lane.
    if (w.rCls[r] === 7 && (w.rFlags[r] & 16) && !w.rLanes[r] && !w.rName[r] && surfaceWays.has(wayEnds(r))) w.rCls[r] = 10;
    if (!(w.rFlags[r] & 4) || w.rCls[r] > 7 || !w.rName[r]) continue;
    const s = w.rStart[r], end = s + w.rN[r] - 1;
    const key = `${w.rName[r]}:${w.rLayer[r]}:${nkey(w.rPts[s * 2], w.rPts[s * 2 + 1])}:${nkey(w.rPts[end * 2], w.rPts[end * 2 + 1])}`;
    const other = bridgeWays.get(key);
    if (other === undefined) { bridgeWays.set(key, r); continue; }
    if ((w.rFlags[r] & 1) !== (w.rFlags[other] & 1)) continue;
    const os = w.rStart[other], on = w.rN[other];
    let parallel = true;
    for (let k = 0; k < w.rN[r] && parallel; k++) {
      const x = w.rPts[(s + k) * 2], z = w.rPts[(s + k) * 2 + 1];
      let distance = Infinity;
      for (let j = 0; j + 1 < on; j++) {
        const ax = w.rPts[(os + j) * 2], az = w.rPts[(os + j) * 2 + 1];
        const dx = w.rPts[(os + j + 1) * 2] - ax, dz = w.rPts[(os + j + 1) * 2 + 1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        distance = Math.min(distance, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      parallel = distance < 14;
    }
    if (!parallel) continue;
    const keep = w.rN[r] > w.rN[other] ? r : other, hide = keep === r ? other : r;
    w.rLanes[keep] = Math.min(6, (w.rLanes[keep] || 1) + (w.rLanes[hide] || 1));
    w.rWidthTag[keep] = 0;
    w.rCls[hide] = 11;
    bridgeWays.set(key, keep);
  }

  // Sparse source ways need interior samples for portal ramps and lane-width tapers.
  const uses = new Map<number, number>();
  for (let r = 0; r < w.nR; r++) if (w.rCls[r] <= 7) for (let k = 0; k < w.rN[r]; k++) {
    const p = w.rStart[r] + k, key = nkey(w.rPts[p * 2], w.rPts[p * 2 + 1]);
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  for (let r = 0; r < w.nR; r++) {
    const s = w.rStart[r], n = w.rN[r], end = s + n - 1;
    if (n < 2 || w.rLayer[r] !== 0 || (w.rFlags[r] & 12)) continue;
    const ax = w.rPts[s * 2], az = w.rPts[s * 2 + 1];
    const dx = w.rPts[end * 2] - ax, dz = w.rPts[end * 2 + 1] - az, len = Math.hypot(dx, dz);
    // Parking-space stubs are not full-width intersections. Keep the access aisles.
    if (w.rCls[r] === 7 && !w.rName[r] && !w.rLanes[r] && n === 2 && len < 8 &&
        (uses.get(nkey(ax, az)) === 1 || uses.get(nkey(ax + dx, az + dz)) === 1)) {
      w.rCls[r] = 11;
      continue;
    }
    const name = w.names[w.rName[r] - 1] || '';
    if (w.rCls[r] < 3 || w.rCls[r] > 6 || !/^(?:(?:East|West) \d+(?:st|nd|rd|th) Street|\d+(?:st|nd|rd|th) Avenue)$/.test(name) || len < 20) continue;
    // Straighten survey wiggles only between existing junctions; shared nodes stay put.
    for (let k = s + 1; k < end; k++) {
      const x = w.rPts[k * 2], z = w.rPts[k * 2 + 1];
      if (uses.get(nkey(x, z)) !== 1) continue;
      const t = ((x - ax) * dx + (z - az) * dz) / (len * len);
      if (t <= 0 || t >= 1 || Math.abs((x - ax) * dz - (z - az) * dx) / len > 1.5) continue;
      w.rPts[k * 2] = ax + t * dx; w.rPts[k * 2 + 1] = az + t * dz;
    }
  }
  const sampled: number[] = [], starts = new Uint32Array(w.nR), counts = new Uint16Array(w.nR);
  for (let r = 0; r < w.nR; r++) {
    const s = w.rStart[r], n = w.rN[r];
    starts[r] = sampled.length / 2;
    for (let k = 0; k < n; k++) {
      const ax = w.rPts[(s + k) * 2], az = w.rPts[(s + k) * 2 + 1];
      if (k > 0 && k + 1 < n && w.rCls[r] <= 7 && uses.get(nkey(ax, az)) === 1) {
        const ux = ax - w.rPts[(s + k - 1) * 2], uz = az - w.rPts[(s + k - 1) * 2 + 1];
        const vx = w.rPts[(s + k + 1) * 2] - ax, vz = w.rPts[(s + k + 1) * 2 + 1] - az;
        const ul = Math.hypot(ux, uz), vl = Math.hypot(vx, vz);
        const waterfront = waterfrontName.test(w.names[w.rName[r] - 1] || '');
        if (ul > 0.1 && vl > 0.1 && (ux * vx + uz * vz) / (ul * vl) < (waterfront ? 0.7 : -0.5)) {
          // Round isolated hairpins instead of extruding a full-width sideways miter spike.
          const trim = Math.min(8, ul * 0.4, vl * 0.4);
          const bx = ax - ux / ul * trim, bz = az - uz / ul * trim;
          const cx = ax + vx / vl * trim, cz = az + vz / vl * trim;
          for (let j = 0; j <= 8; j++) {
            const t = j / 8, u = 1 - t;
            sampled.push(u * u * bx + 2 * u * t * ax + t * t * cx, u * u * bz + 2 * u * t * az + t * t * cz);
          }
          continue;
        }
      }
      sampled.push(ax, az);
      if (k + 1 >= n || w.rCls[r] > 7 && !(w.rCls[r] === 10 && (w.rFlags[r] & 4)) || (w.rCls[r] > 1 && (w.rFlags[r] & 12) === 0)) continue;
      const dx = w.rPts[(s + k + 1) * 2] - ax, dz = w.rPts[(s + k + 1) * 2 + 1] - az;
      const steps = Math.ceil(Math.hypot(dx, dz) / 16);
      for (let j = 1; j < steps; j++) sampled.push(ax + dx * j / steps, az + dz * j / steps);
    }
    counts[r] = sampled.length / 2 - starts[r];
  }
  w.rStart = starts; w.rN = counts; w.rPts = new Float32Array(sampled);

  const eligible = (r: number) => {
    const cls = w.rCls[r], fl = w.rFlags[r];
    return cls <= 7 && (fl & 12) === 0 && w.rLayer[r] === 0 && w.rN[r] >= 2;
  };

  const pts = w.rPts;
  const CELL = 32;
  const grid = new Map<number, number[]>();
  const gKey = (gx: number, gz: number) => (gx + 2048) * 8192 + (gz + 2048);

  for (let r = 0; r < w.nR; r++) {
    if (!eligible(r)) continue;
    const s = w.rStart[r], n = w.rN[r];
    for (let i = 0; i + 1 < n; i++) {
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
      const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
      const x0 = Math.floor((Math.min(ax, bx) - 2) / CELL), x1 = Math.floor((Math.max(ax, bx) + 2) / CELL);
      const z0 = Math.floor((Math.min(az, bz) - 2) / CELL), z1 = Math.floor((Math.max(az, bz) + 2) / CELL);
      const pk = r * 65536 + i;
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const k = gKey(gx, gz);
        let b = grid.get(k); if (!b) grid.set(k, (b = []));
        b.push(pk);
      }
    }
  }

  // Group coincident surface vertices by nkey so snapping keeps multi-way nodes unified
  const byNode = new Map<number, number[]>();
  for (let r = 0; r < w.nR; r++) {
    if ((w.rFlags[r] & 12) !== 0 || w.rLayer[r] !== 0) continue;
    const s = w.rStart[r], n = w.rN[r];
    for (let k = 0; k < n; k++) {
      const idx = s + k;
      const nk = nkey(pts[idx * 2], pts[idx * 2 + 1]);
      let a = byNode.get(nk); if (!a) byNode.set(nk, (a = []));
      a.push(idx);
    }
  }

  const splits = new Map<number, { t: number; x: number; z: number; node?: number }[]>();
  const addSplit = (pk: number, t: number, x: number, z: number, node?: number) => {
    let a = splits.get(pk); if (!a) splits.set(pk, (a = []));
    a.push({ t, x, z, node });
  };

  // Pass 1: proper interior segment-segment X-crossings
  const seenPair = new Set<number>();
  for (let rA = 0; rA < w.nR; rA++) {
    if (!eligible(rA)) continue;
    const sA = w.rStart[rA], nA = w.rN[rA];
    for (let iA = 0; iA + 1 < nA; iA++) {
      const pkA = rA * 65536 + iA;
      const a0x = pts[(sA + iA) * 2], a0z = pts[(sA + iA) * 2 + 1];
      const a1x = pts[(sA + iA + 1) * 2], a1z = pts[(sA + iA + 1) * 2 + 1];
      const dax = a1x - a0x, daz = a1z - a0z, LA = Math.hypot(dax, daz);
      if (LA < 0.8) continue;
      const x0 = Math.floor(Math.min(a0x, a1x) / CELL), x1 = Math.floor(Math.max(a0x, a1x) / CELL);
      const z0 = Math.floor(Math.min(a0z, a1z) / CELL), z1 = Math.floor(Math.max(a0z, a1z) / CELL);
      seenPair.clear();
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const bucket = grid.get(gKey(gx, gz));
        if (!bucket) continue;
        for (const pkB of bucket) {
          const rB = Math.floor(pkB / 65536);
          if (rB <= rA || seenPair.has(pkB)) continue;
          seenPair.add(pkB);
          const iB = pkB % 65536, sB = w.rStart[rB];
          const b0x = pts[(sB + iB) * 2], b0z = pts[(sB + iB) * 2 + 1];
          const b1x = pts[(sB + iB + 1) * 2], b1z = pts[(sB + iB + 1) * 2 + 1];
          const dbx = b1x - b0x, dbz = b1z - b0z, LB = Math.hypot(dbx, dbz);
          if (LB < 0.8) continue;
          const denom = dax * dbz - daz * dbx;
          if (Math.abs(denom) <= 0.01 * LA * LB) continue;
          const u = ((b0x - a0x) * dbz - (b0z - a0z) * dbx) / denom;
          const v = ((b0x - a0x) * daz - (b0z - a0z) * dax) / denom;
          if (u <= 0.001 || u >= 0.999 || v <= 0.001 || v >= 0.999) continue;
          let ix = a0x + u * dax, iz = a0z + u * daz;
          const splitA = u * LA > 0.65 && (1 - u) * LA > 0.65;
          const splitB = v * LB > 0.65 && (1 - v) * LB > 0.65;
          if (!splitA && !splitB) continue;
          if (!splitA) { ix = u < 0.5 ? a0x : a1x; iz = u < 0.5 ? a0z : a1z; }
          else if (!splitB) { ix = v < 0.5 ? b0x : b1x; iz = v < 0.5 ? b0z : b1z; }
          if (splitA) addSplit(pkA, u, ix, iz, splitB ? undefined : sB + iB + (v < 0.5 ? 0 : 1));
          if (splitB) addSplit(pkB, v, ix, iz, splitA ? undefined : sA + iA + (u < 0.5 ? 0 : 1));
        }
      }
    }
  }

  // Pass 2: vertex touching interior of a crossing street segment (collinear simplified node or T-junction)
  const snappedNodes = new Set<number>();
  for (let rA = 0; rA < w.nR; rA++) {
    if (!eligible(rA)) continue;
    const sA = w.rStart[rA], nA = w.rN[rA];
    for (let k = 0; k < nA; k++) {
      const px = pts[(sA + k) * 2], pz = pts[(sA + k) * 2 + 1];
      const nk = nkey(px, pz);
      const kPrev = Math.max(0, k - 1), kNext = Math.min(nA - 1, k + 1);
      let tx = pts[(sA + kNext) * 2] - pts[(sA + kPrev) * 2];
      let tz = pts[(sA + kNext) * 2 + 1] - pts[(sA + kPrev) * 2 + 1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;

      const bucket = grid.get(gKey(Math.floor(px / CELL), Math.floor(pz / CELL)));
      if (!bucket) continue;
      for (const pkB of bucket) {
        const rB = Math.floor(pkB / 65536);
        if (rB === rA) continue;
        const iB = pkB % 65536, sB = w.rStart[rB];
        const b0x = pts[(sB + iB) * 2], b0z = pts[(sB + iB) * 2 + 1];
        const b1x = pts[(sB + iB + 1) * 2], b1z = pts[(sB + iB + 1) * 2 + 1];
        const dbx = b1x - b0x, dbz = b1z - b0z, LB = Math.hypot(dbx, dbz);
        if (LB < 2.4) continue;
        if (Math.abs(tx * dbz - tz * dbx) <= 0.14 * LB) continue;
        const t = ((px - b0x) * dbx + (pz - b0z) * dbz) / (LB * LB);
        const ex = t < 0.5 ? b0x : b1x, ez = t < 0.5 ? b0z : b1z;
        const endDistance = Math.hypot(px - ex, pz - ez);
        if (endDistance > 0.05 && endDistance < (w.rCls[rA] <= 1 || w.rCls[rB] <= 1 ? 0.35 : 0.75) && !snappedNodes.has(nk)) {
          snappedNodes.add(nk);
          for (const idx of byNode.get(nk) || []) { pts[idx * 2] = ex; pts[idx * 2 + 1] = ez; }
          break;
        }
        if (t * LB <= 1.1 || (1 - t) * LB <= 1.1) continue;
        const qx = b0x + t * dbx, qz = b0z + t * dbz;
        const dist = Math.hypot(px - qx, pz - qz);
        if (dist > (w.rCls[rA] <= 1 || w.rCls[rB] <= 1 ? 0.35 : 1.65)) continue;
        // A bend beside its existing merge is not a second junction on the same segment.
        if (dist > 0.35 && [kPrev, kNext].some(j => {
          const x = pts[(sA + j) * 2], z = pts[(sA + j) * 2 + 1];
          return nkey(x, z) === nkey(b0x, b0z) || nkey(x, z) === nkey(b1x, b1z);
        })) continue;
        if (dist <= 0.35) {
          addSplit(pkB, t, px, pz, sA + k);
        } else if (!snappedNodes.has(nk)) {
          snappedNodes.add(nk);
          for (const vIdx of byNode.get(nk) || []) {
            pts[vIdx * 2] = qx;
            pts[vIdx * 2 + 1] = qz;
          }
          addSplit(pkB, t, qx, qz, sA + k);
          break;
        }
      }
    }
  }

  if (splits.size === 0) { pruneFoldedFreeVertices(w); cleanWaterfrontLoops(w); return; }

  // Close split candidates must share one node, not silently drop one street's connection.
  const merged = new Map<number, { x: number; z: number }>();
  const resolve = (x: number, z: number): { x: number; z: number } => {
    const next = merged.get(nkey(x, z));
    return next ? resolve(next.x, next.z) : { x, z };
  };
  for (const [pk, list] of splits) {
    const r = Math.floor(pk / 65536), p = w.rStart[r] + pk % 65536;
    let previous = resolve(pts[p * 2], pts[p * 2 + 1]);
    const end = resolve(pts[(p + 1) * 2], pts[(p + 1) * 2 + 1]);
    list.sort((a, b) => a.t - b.t);
    for (const split of list) {
      const point = resolve(split.node === undefined ? split.x : pts[split.node * 2], split.node === undefined ? split.z : pts[split.node * 2 + 1]);
      const candidate = Math.hypot(point.x - end.x, point.z - end.z) < 0.45 ? end : previous;
      const target = resolve(candidate.x, candidate.z);
      if (Math.hypot(point.x - target.x, point.z - target.z) < 0.45 && nkey(point.x, point.z) !== nkey(target.x, target.z)) {
        merged.set(nkey(point.x, point.z), target);
      } else previous = point;
    }
  }
  const newPts: number[] = [];
  const newStart = new Uint32Array(w.nR);
  const newN = new Uint16Array(w.nR);
  for (let r = 0; r < w.nR; r++) {
    const s = w.rStart[r], n = w.rN[r];
    newStart[r] = newPts.length >> 1;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const { x: ax, z: az } = resolve(pts[(s + i) * 2], pts[(s + i) * 2 + 1]);
      newPts.push(ax, az);
      count++;
      if (i + 1 < n) {
        const sp = splits.get(r * 65536 + i);
        if (sp && sp.length > 0) {
          sp.sort((a, b) => a.t - b.t);
          const { x: bx, z: bz } = resolve(pts[(s + i + 1) * 2], pts[(s + i + 1) * 2 + 1]);
          let lx = ax, lz = az;
          for (const p of sp) {
            // A touching street may have snapped after this split was scheduled.
            const { x, z } = resolve(p.node === undefined ? p.x : pts[p.node * 2], p.node === undefined ? p.z : pts[p.node * 2 + 1]);
            if (Math.hypot(x - lx, z - lz) < 0.45 || Math.hypot(x - bx, z - bz) < 0.45) continue;
            newPts.push(x, z);
            lx = x; lz = z;
            count++;
          }
        }
      }
    }
    newN[r] = count;
  }
  w.rStart = newStart;
  w.rN = newN;
  w.rPts = new Float32Array(newPts);
  pruneFoldedFreeVertices(w);
  cleanWaterfrontLoops(w);
}

export class RoadNet {
  w: WorldData;
  width: Float32Array; half: Float32Array;
  y: Float32Array;       // per point road surface height
  arc: Float32Array;     // per point arc length from way start
  bridgeBig: Int8Array;  // index into BIG or -1
  junctions = new Map<number, Junction>();
  junctionsByChunk = new Map<number, number[]>();
  twoWayNode = new Map<number, [number, number, number, number, number, number]>();
  segsByChunk = new Map<number, number[]>(); // packed way*65536+i
  qGrid = new Map<number, number[]>();
  carved: Uint8Array;    // 1 if way is carved into terrain (at-grade vehicle road or tunnel)
  tunnelDepth: Float32Array; // per point
  lidWays: Uint8Array;
  pointHalf: Float32Array;
  pointLanes: Float32Array;
  pointTravel: Float32Array;
  grade: Float32Array;
  markArc: Float32Array;
  trimStartPos: Float32Array;
  trimStartNeg: Float32Array;
  trimEndPos: Float32Array;
  trimEndNeg: Float32Array;

  constructor(w: WorldData) {
    splitMissingCrossings(w);
    this.w = w;
    const nR = w.nR;
    this.width = new Float32Array(nR); this.half = new Float32Array(nR);
    this.y = new Float32Array(w.rPts.length / 2); this.arc = new Float32Array(w.rPts.length / 2);
    this.bridgeBig = new Int8Array(nR).fill(-1);
    this.carved = new Uint8Array(nR); this.tunnelDepth = new Float32Array(w.rPts.length / 2); this.lidWays = new Uint8Array(nR);
    this.pointHalf = new Float32Array(this.y.length); this.pointLanes = new Float32Array(this.y.length);
    this.pointTravel = new Float32Array(this.y.length); this.grade = new Float32Array(this.y.length);
    this.markArc = new Float32Array(this.y.length);
    this.trimStartPos = new Float32Array(this.y.length); this.trimStartNeg = new Float32Array(this.y.length);
    this.trimEndPos = new Float32Array(this.y.length); this.trimEndNeg = new Float32Array(this.y.length);
    const present = new Map<number, number>();
    const pts = w.rPts;
    const bridgeAdj = new Map<number, { nk: number; len: number }[]>();
    for (let r = 0; r < nR; r++) {
      const cls = w.rCls[r], fl = w.rFlags[r];
      const width = carriageWidth(cls, fl, w.rLanes[r], w.rWidthTag[r]);
      this.width[r] = width; this.half[r] = width / 2;
      const s = w.rStart[r], n = w.rN[r];
      let a = 0;
      for (let k = 0; k < n; k++) { if (k > 0) a += Math.hypot(pts[(s + k) * 2] - pts[(s + k - 1) * 2], pts[(s + k) * 2 + 1] - pts[(s + k - 1) * 2 + 1]); this.arc[s + k] = a; }
      const bridge = (fl & 4) !== 0, tunnel = isRealTunnel(w, r);
      const flag = bridge ? 2 : tunnel ? 4 : 1;
      if (cls <= 8 || bridge) {
        for (let k = 0; k < n; k++) {
          if (k === 0 || k === n - 1 || !bridge) {
            const key = nkey(pts[(s + k) * 2], pts[(s + k) * 2 + 1]);
            present.set(key, (present.get(key) || 0) | flag);
          }
        }
      }
      if (bridge && cls <= 8 && n >= 2) {
        for (let i = 0; i + 1 < n; i++) {
          const kA = nkey(pts[(s + i) * 2], pts[(s + i) * 2 + 1]);
          const kB = nkey(pts[(s + i + 1) * 2], pts[(s + i + 1) * 2 + 1]);
          const segL = this.arc[s + i + 1] - this.arc[s + i];
          let aL = bridgeAdj.get(kA); if (!aL) bridgeAdj.set(kA, (aL = [])); aL.push({ nk: kB, len: segL });
          let bL = bridgeAdj.get(kB); if (!bL) bridgeAdj.set(kB, (bL = [])); bL.push({ nk: kA, len: segL });
        }
      }
      if (!bridge && cls <= 7) this.carved[r] = 1;
      if (cls >= 8 && !bridge) this.carved[r] = 0;
    }
    const distToGrade = new Map<number, number>();
    const queue: number[] = [];
    bridgeAdj.forEach((_edges, nk) => {
      if ((present.get(nk) || 0) & 1) { distToGrade.set(nk, 0); queue.push(nk); }
    });
    for (let qi = 0; qi < queue.length; qi++) {
      const u = queue[qi], du = distToGrade.get(u)!;
      for (const e of bridgeAdj.get(u) || []) {
        const nd = du + e.len;
        if (nd < (distToGrade.get(e.nk) ?? 1e9)) { distToGrade.set(e.nk, nd); queue.push(e.nk); }
      }
    }
    // heights
    for (let r = 0; r < nR; r++) {
      const s = w.rStart[r], n = w.rN[r], fl = w.rFlags[r], cls = w.rCls[r];
      const bridge = (fl & 4) !== 0, tunnel = isRealTunnel(w, r);
      if (cls === 11) continue;
      const nm = w.rName[r] ? w.names[w.rName[r] - 1] : '';
      const midZ = pts[(s + (n >> 1)) * 2 + 1];
      const bigIdx = bridge ? BIG.findIndex((b) => b.re.test(nm) && (b.zMax === undefined || midZ < b.zMax)) : -1;
      this.bridgeBig[r] = bigIdx;
      const total = this.arc[s + n - 1];
      const e0 = present.get(nkey(pts[s * 2], pts[s * 2 + 1])) || 0, e1 = present.get(nkey(pts[(s + n - 1) * 2], pts[(s + n - 1) * 2 + 1])) || 0;
      for (let k = 0; k < n; k++) {
        const x = pts[(s + k) * 2], z = pts[(s + k) * 2 + 1];
        const H = demAt(w, x, z);
        if (bridge) {
          let lift = 0;
          const sd = signedCoast(w, x, z, 1400);
          if (bigIdx >= 0) {
            const B = BIG[bigIdx];
            const sm = smooth(-B.ramp, B.ramp * 0.8, sd);
            lift = Math.max(0, (B.C - H) * sm);
          } else {
            let L0 = cls <= 1 ? 7.5 : cls <= 3 ? 6.2 : cls <= 7 ? 5.4 : 3.2;
            if (/High Line/.test(nm)) L0 = 9;
            if (/Park Avenue/.test(nm)) L0 = 8;
            if (/FDR|West Side Highway|Henry Hudson Parkway|Harlem River Drive|Brooklyn–Queens/.test(nm)) L0 = 8.5;
            const C = cls >= 8 ? 3.2 : 10;
            lift = L0 + (C - L0) * smooth(0, 60, sd);
          }
          // Smooth ramp across connected bridge chains where they meet at-grade roads
          const rampLen = Math.max(24, Math.min(260, lift * 15));
          const dg = distToGrade.get(nkey(x, z));
          const f = dg !== undefined ? smooth(0, rampLen, dg) : 1;
          this.y[s + k] = H + lift * f;
          if (sd > 0 && cls >= 8) this.y[s + k] = Math.max(this.y[s + k], 1.8);
        } else if (tunnel && cls <= 7) {
          const depth = 6.2;
          let f = 1;
          const rl = 55;
          if (e0 & 1) f = Math.min(f, smooth(0, rl, this.arc[s + k]));
          if (e1 & 1) f = Math.min(f, smooth(0, rl, total - this.arc[s + k]));
          this.tunnelDepth[s + k] = depth * f;
          this.y[s + k] = H - depth * f;
        } else this.y[s + k] = H;
      }
      if (tunnel && cls <= 7) { this.carved[r] = 1; this.lidWays[r] = 1; }
    }
    this.hideRedundantRoads();
    // Reconcile shared bridge/ramp endpoint elevations on the same layer so merges have zero vertical step
    for (let pass = 0; pass < 2; pass++) {
      const nodeY = new Map<string, { y: number; prio: number }>();
      for (let r = 0; r < nR; r++) {
        if (!(w.rFlags[r] & 4) || w.rCls[r] > 7) continue;
        const s = w.rStart[r], n = w.rN[r], lay = Math.max(1, w.rLayer[r]);
        const prio = (this.bridgeBig[r] >= 0 ? 100 : 0) + (10 - w.rCls[r]);
        for (let k = 0; k < n; k++) {
          const nk = nkey(pts[(s + k) * 2], pts[(s + k) * 2 + 1]);
          if ((present.get(nk) || 0) & 1) continue;
          const lk = `${nk}:${lay}`;
          const cur = nodeY.get(lk);
          if (!cur || prio > cur.prio || (prio === cur.prio && this.y[s + k] > cur.y)) nodeY.set(lk, { y: this.y[s + k], prio });
        }
      }
      for (let r = 0; r < nR; r++) {
        if (!(w.rFlags[r] & 4) || w.rCls[r] > 7) continue;
        const s = w.rStart[r], n = w.rN[r], tot = this.arc[s + n - 1], lay = Math.max(1, w.rLayer[r]);
        if (n < 2 || tot < 0.1) continue;
        const nk0 = nkey(pts[s * 2], pts[s * 2 + 1]), nk1 = nkey(pts[(s + n - 1) * 2], pts[(s + n - 1) * 2 + 1]);
        const t0 = !((present.get(nk0) || 0) & 1) ? nodeY.get(`${nk0}:${lay}`) : undefined;
        const t1 = !((present.get(nk1) || 0) & 1) ? nodeY.get(`${nk1}:${lay}`) : undefined;
        const dangling0 = !((present.get(nk0) || 0) & 1) && (bridgeAdj.get(nk0)?.length || 0) === 1;
        const dangling1 = !((present.get(nk1) || 0) & 1) && (bridgeAdj.get(nk1)?.length || 0) === 1;
        const level = t0 && t0.prio >= 100 && dangling1 ? t0.y : t1 && t1.prio >= 100 && dangling0 ? t1.y : null;
        // Cropped bridge stubs stay with their parent deck instead of diving toward the generic ramp height.
        if (this.bridgeBig[r] < 0 && level !== null) {
          for (let k = 0; k < n; k++) this.y[s + k] = level;
          continue;
        }
        const dy0 = t0 ? t0.y - this.y[s] : 0, dy1 = t1 ? t1.y - this.y[s + n - 1] : 0;
        if (Math.abs(dy0) < 0.02 && Math.abs(dy1) < 0.02) continue;
        const bL = Math.max(30, Math.min(120, tot));
        for (let k = 0; k < n; k++) {
          const ak = this.arc[s + k];
          this.y[s + k] += dy0 * (1 - smooth(0, bL, ak)) + dy1 * (1 - smooth(0, bL, tot - ak));
        }
      }
    }
    this.limitBridgeGrades(present);
    this.smoothSurfaceConnections();
    this.buildContinuations();
    this.buildJunctions();
    this.buildJunctionTrims();
    this.buildGrades();
    this.alignBridgeWalkways();
    this.indexSegments();
  }

  /** Side paths on a road bridge share its deck instead of following the riverbed. */
  private alignBridgeWalkways() {
    const w = this.w, pts = w.rPts;
    const roads = Array.from({ length: w.nR }, (_, r) => r).filter(r => w.rCls[r] <= 7 && this.bridgeBig[r] >= 0);
    for (let r = 0; r < w.nR; r++) {
      if (w.rCls[r] < 8 || w.rCls[r] > 10 || !(w.rFlags[r] & 4)) continue;
      const start = w.rStart[r], n = w.rN[r];
      for (let k = 0; k < n; k++) {
        const p = start + k, x = pts[p * 2], z = pts[p * 2 + 1];
        const a = start + Math.max(0, k - 1), b = start + Math.min(n - 1, k + 1);
        const ux = pts[b * 2] - pts[a * 2], uz = pts[b * 2 + 1] - pts[a * 2 + 1];
        let distance = Infinity, height = this.y[p], blend = 0;
        for (const road of roads) for (let i = 0; i + 1 < w.rN[road]; i++) {
          const s = w.rStart[road] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
          const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
          if (Math.abs(ux * dx + uz * dz) < 0.8 * Math.hypot(ux, uz) * Math.hypot(dx, dz)) continue;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(x - ax - t * dx, z - az - t * dz), edge = this.halfAt(road, i, t);
          if (d >= distance || d > edge + 12) continue;
          distance = d; height = this.deckAt(road, i, t, x, z) + SIDEWALK;
          blend = 1 - smooth(edge + 3, edge + 12, d);
        }
        this.y[p] += (height - this.y[p]) * blend;
      }
    }
    this.buildGrades();
  }

  halfAt(r: number, i: number, t: number): number {
    const s = this.w.rStart[r] + i;
    return this.pointHalf[s] + (this.pointHalf[s + 1] - this.pointHalf[s]) * t;
  }

  private buildContinuations() {
    const w = this.w, pts = w.rPts;
    this.twoWayNode.clear();
    const nodes = new Map<number, { r: number; k: number; dir: number }[]>();
    for (let r = 0; r < w.nR; r++) {
      if (w.rCls[r] > 7) continue;
      const s = w.rStart[r], n = w.rN[r];
      for (let k = 0; k < n; k++) {
        const key = nkey(pts[(s + k) * 2], pts[(s + k) * 2 + 1]);
        let list = nodes.get(key); if (!list) nodes.set(key, (list = []));
        if (k > 0) list.push({ r, k, dir: -1 });
        if (k < n - 1) list.push({ r, k, dir: 1 });
      }
    }
    nodes.forEach((ends, key) => {
      if (ends.length !== 2) return;
      const [a, b] = ends;
      if (a.r === b.r || (w.rFlags[a.r] & 1) !== (w.rFlags[b.r] & 1)) return;
      if ((w.rFlags[a.r] & 1) && a.dir === b.dir) return;
      const sa = w.rStart[a.r], sb = w.rStart[b.r];
      if (Math.abs(this.y[sa + a.k] - this.y[sb + b.k]) > 0.3) return;
      const direction = (e: typeof a, s: number) => {
        const dx = pts[(s + e.k + e.dir) * 2] - pts[(s + e.k) * 2];
        const dz = pts[(s + e.k + e.dir) * 2 + 1] - pts[(s + e.k) * 2 + 1];
        const l = Math.hypot(dx, dz) || 1;
        return [dx / l, dz / l];
      };
      const da = direction(a, sa), db = direction(b, sb);
      if (da[0] * db[0] + da[1] * db[1] > -0.7) return;
      this.twoWayNode.set(key, [a.r, da[0], da[1], b.r, db[0], db[1]]);
    });
    for (let r = 0; r < w.nR; r++) {
      const s = w.rStart[r], n = w.rN[r];
      if (n < 2) continue;
      const lanes = laneLayout(w.rCls[r], w.rFlags[r], w.rLanes[r], this.width[r]).count;
      const travel = laneLayout(w.rCls[r], w.rFlags[r], w.rLanes[r], this.width[r]).travel;
      const endpoint = (k: number) => {
        const tw = this.twoWayNode.get(nkey(pts[(s + k) * 2], pts[(s + k) * 2 + 1]));
        const other = tw ? (tw[0] === r ? tw[3] : tw[0]) : r;
        return {
          half: (this.half[r] + this.half[other]) / 2,
          lanes: Math.min(lanes, laneLayout(w.rCls[other], w.rFlags[other], w.rLanes[other], this.width[other]).count),
          travel: (travel + laneLayout(w.rCls[other], w.rFlags[other], w.rLanes[other], this.width[other]).travel) / 2,
        };
      };
      const start = endpoint(0), end = endpoint(n - 1);
      const total = this.arc[s + n - 1], taper = Math.min(45, total / 2);
      for (let k = 0; k < n; k++) {
        const a = taper > 0 ? 1 - smooth(0, taper, this.arc[s + k]) : 0;
        const b = taper > 0 ? 1 - smooth(0, taper, total - this.arc[s + k]) : 0;
        this.pointHalf[s + k] = this.half[r] + (start.half - this.half[r]) * a + (end.half - this.half[r]) * b;
        this.pointLanes[s + k] = lanes + (start.lanes - lanes) * a + (end.lanes - lanes) * b;
        this.pointTravel[s + k] = travel + (start.travel - travel) * a + (end.travel - travel) * b;
      }
    }
    // Carry dash phase across source-way boundaries, including surface-to-bridge joins.
    const offsets = new Map<number, number>();
    const links = new Map<number, { other: number; delta: number }[]>();
    for (const [key, tw] of this.twoWayNode) {
      const [a, , , b] = tw, sa = w.rStart[a], sb = w.rStart[b];
      const ka = nkey(pts[sa * 2], pts[sa * 2 + 1]) === key ? 0 : w.rN[a] - 1;
      const kb = nkey(pts[sb * 2], pts[sb * 2 + 1]) === key ? 0 : w.rN[b] - 1;
      for (const [from, other, delta] of [[a, b, this.arc[sa + ka] - this.arc[sb + kb]], [b, a, this.arc[sb + kb] - this.arc[sa + ka]]]) {
        let list = links.get(from); if (!list) links.set(from, (list = []));
        list.push({ other, delta });
      }
    }
    for (let r = 0; r < w.nR; r++) {
      if (offsets.has(r)) continue;
      offsets.set(r, 0);
      const queue = [r];
      for (let j = 0; j < queue.length; j++) for (const link of links.get(queue[j]) ?? []) {
        if (offsets.has(link.other)) continue;
        offsets.set(link.other, offsets.get(queue[j])! + link.delta); queue.push(link.other);
      }
    }
    for (let r = 0; r < w.nR; r++) for (let k = 0; k < w.rN[r]; k++) {
      const p = w.rStart[r] + k;
      this.markArc[p] = this.arc[p] + (offsets.get(r) ?? 0);
    }
  }

  /** Nearest deck height on one way, used to match fillet aprons to the roads they join. */
  deckNear(way: number, x: number, z: number): number {
    const w = this.w, pts = w.rPts, s = w.rStart[way], n = w.rN[way];
    let best = Infinity, y = n ? this.y[s] : 0;
    for (let i = 0; i + 1 < n; i++) {
      const p = s + i, ax = pts[p * 2], az = pts[p * 2 + 1], dx = pts[p * 2 + 2] - ax, dz = pts[p * 2 + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (d < best) { best = d; y = this.deckAt(way, i, t, x, z); }
    }
    return y;
  }

  /** Visible/effective deck height, interpolated along a bridge segment. */
  deckAt(r: number, i: number, t: number, x: number, z: number): number {
    const s = this.w.rStart[r];
    void x; void z;
    const a = s + i, b = a + 1, length = this.arc[b] - this.arc[a];
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * this.y[a] + (t3 - 2 * t2 + t) * length * this.grade[a]
      + (-2 * t3 + 3 * t2) * this.y[b] + (t3 - t2) * length * this.grade[b];
  }

  private buildGrades() {
    const w = this.w;
    const mean = (a: number, b: number) => a * b > 0 ? 2 * a * b / (a + b) : 0;
    for (let r = 0; r < w.nR; r++) {
      const s = w.rStart[r], n = w.rN[r];
      for (let k = 0; k < n; k++) {
        const p = s + k;
        const a = k > 0 ? (this.y[p] - this.y[p - 1]) / (this.arc[p] - this.arc[p - 1] || 1) : null;
        const b = k + 1 < n ? (this.y[p + 1] - this.y[p]) / (this.arc[p + 1] - this.arc[p] || 1) : null;
        this.grade[p] = a === null ? b ?? 0 : b === null ? a : mean(a, b);
      }
    }
    for (const [key, tw] of this.twoWayNode) {
      const [a, , , b] = tw, sa = w.rStart[a], sb = w.rStart[b];
      const ka = nkey(w.rPts[sa * 2], w.rPts[sa * 2 + 1]) === key ? 0 : w.rN[a] - 1;
      const kb = nkey(w.rPts[sb * 2], w.rPts[sb * 2 + 1]) === key ? 0 : w.rN[b] - 1;
      const sign = (ka === 0) === (kb === 0) ? -1 : 1;
      const grade = mean(this.grade[sa + ka], this.grade[sb + kb] * sign);
      this.grade[sa + ka] = grade; this.grade[sb + kb] = grade * sign;
    }
  }

  /**
   * Ground height under sidewalks, terrain, junction plates and fixtures. Blend road-grade terrain
   * back to DEM beyond the walking area; roads stay excluded when tagged as bridges, positive-layer
   * ways, or bored tunnels.
   */
  groundRoadY(x: number, z: number): number {
    const w = this.w, pts = w.rPts;
    const q = this.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + Math.floor(z / 24) + 1000);
    const dem = demAt(w, x, z);
    if (!q || q.length === 0) return dem;
    let wSum = 0, ySum = 0, coverageSum = 0;
    let lastRoad = -1, roadCoverage = 0;
    for (let qi = 0; qi < q.length; qi++) {
      const pk = q[qi];
      const r = Math.floor(pk / 65536), i = pk % 65536;
      if (r !== lastRoad) {
        if (lastRoad >= 0) coverageSum += roadCoverage;
        lastRoad = r;
        roadCoverage = 0;
      }
      if (w.rCls[r] > 7 || (w.rFlags[r] & 4) || w.rLayer[r] > 0 || isRealTunnel(w, r)) continue;
      const s = w.rStart[r] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
      const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
      let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ox = x - ax - dx * t, oz = z - az - dz * t;
      const d = Math.sqrt(ox * ox + oz * oz);
      const half = this.halfAt(r, i, t);
      if (d > half + 14) continue;
      const deck = this.deckAt(r, i, t, x, z);
      const falloff = 1 - smooth(half + 6, half + 14, d);
      const heightFit = 1 - smooth(5.5, 12, Math.max(0, deck - dem));
      const vote = falloff * heightFit;
      if (vote <= 0) continue;
      wSum += vote;
      ySum += vote * deck;
      roadCoverage = Math.max(roadCoverage, vote);
    }
    if (lastRoad >= 0) coverageSum += roadCoverage;
    if (wSum <= 1e-6) return dem;
    const coverage = Math.min(1, coverageSum);
    return (ySum / wSum) * coverage + dem * (1 - coverage);
  }

  /** Height on the 4 m near-terrain mesh, using its same triangle split for ground physics. */
  terrainMeshY(x: number, z: number): number {
    const step = 4;
    const x0 = WX0 + Math.floor((x - WX0) / step) * step;
    const z0 = WZ0 + Math.floor((z - WZ0) / step) * step;
    const fx = (x - x0) / step, fz = (z - z0) / step;
    const h = (i: number, j: number) => {
      const gx = x0 + i * step, gz = z0 + j * step;
      return landAt(this.w, gx, gz) ? this.groundRoadY(gx, gz) + SIDEWALK : -4;
    };
    const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1);
    return fx + fz <= 1
      ? (1 - fx - fz) * a + fx * b + fz * c
      : (1 - fz) * b + (1 - fx) * c + (fx + fz - 1) * d;
  }

  /** Surface streets share smoothed junction heights with bridge approaches. */
  private smoothSurfaceConnections() {
    const w = this.w, pts = w.rPts;
    const groundNodes = new Set<number>();
    const bridgeEnds = new Set<number>();
    for (let r = 0; r < w.nR; r++) if (w.rCls[r] <= 7 && (w.rFlags[r] & 4)) {
      for (const p of [w.rStart[r], w.rStart[r] + w.rN[r] - 1]) bridgeEnds.add(nkey(pts[p * 2], pts[p * 2 + 1]));
    }
    for (let r = 0; r < w.nR; r++) if (w.rCls[r] <= 7 && !(w.rFlags[r] & 4) && !isRealTunnel(w, r)) {
      for (let k = 0; k < w.rN[r]; k++) {
        const p = w.rStart[r] + k; groundNodes.add(nkey(pts[p * 2], pts[p * 2 + 1]));
      }
    }
    const ids = new Map<string, number>(), heights: number[] = [], targets: number[] = [], weights: number[] = [];
    const clearance: number[] = [];
    const buildings = new Map<number, number[]>();
    for (let b = 0; b < w.nB; b++) {
      if (w.bH[b] > 18) continue;
      for (let gx = Math.floor(w.bBB[b * 4] / 48); gx <= Math.floor(w.bBB[b * 4 + 2] / 48); gx++) {
        for (let gz = Math.floor(w.bBB[b * 4 + 1] / 48); gz <= Math.floor(w.bBB[b * 4 + 3] / 48); gz++) {
          const key = (gx + 1000) * 4096 + gz + 1000;
          let list = buildings.get(key); if (!list) buildings.set(key, (list = [])); list.push(b);
        }
      }
    }
    const refs: number[][] = [], edges: { a: number; b: number; len: number; grade: number }[] = [];
    for (let r = 0; r < w.nR; r++) {
      if (w.rCls[r] > 7) continue;
      const s = w.rStart[r], n = w.rN[r], bridge = !!(w.rFlags[r] & 4), tunnel = isRealTunnel(w, r);
      let previous = -1;
      for (let k = 0; k < n; k++) {
        const p = s + k, nk = nkey(pts[p * 2], pts[p * 2 + 1]);
        const atGrade = (!bridge && !tunnel) || (k === 0 || k === n - 1) && groundNodes.has(nk);
        // Layer tags change along real ramps; a shared endpoint is a connection, not an overpass.
        const key = `${nk}:${atGrade ? 0 : k === 0 || k === n - 1 || bridge && bridgeEnds.has(nk) ? 'end' : tunnel ? `tunnel${w.rLayer[r]}` : Math.max(1, w.rLayer[r])}`;
        let id = ids.get(key);
        if (id === undefined) {
          id = heights.length; ids.set(key, id); heights.push(this.y[p]); targets.push(this.y[p]);
          weights.push(atGrade ? 0.008 : 0.001); refs.push([]);
          clearance.push(-Infinity);
        }
        refs[id].push(p);
        if (bridge) {
          const x = pts[p * 2], z = pts[p * 2 + 1];
          const list = buildings.get((Math.floor(x / 48) + 1000) * 4096 + Math.floor(z / 48) + 1000) ?? [];
          for (const b of list) {
            if (x < w.bBB[b * 4] - this.half[r] || x > w.bBB[b * 4 + 2] + this.half[r] || z < w.bBB[b * 4 + 1] - this.half[r] || z > w.bBB[b * 4 + 3] + this.half[r]) continue;
            const bs = w.bStart[b], bn = w.bN[b], ring = w.bPts.subarray(bs * 2, (bs + bn) * 2);
            let distance = pointInRing(x, z, ring) ? 0 : Infinity;
            for (let j = 0; j < bn; j++) {
              const next = (j + 1) % bn, ax = ring[j * 2], az = ring[j * 2 + 1];
              const dx = ring[next * 2] - ax, dz = ring[next * 2 + 1] - az;
              const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
              distance = Math.min(distance, Math.hypot(x - ax - t * dx, z - az - t * dz));
            }
            if (distance > this.half[r] + 1.5) continue;
            let base = Infinity;
            for (let j = 0; j < bn; j++) base = Math.min(base, demAt(w, ring[j * 2], ring[j * 2 + 1]));
            // Keep viaducts above low buildings imported beneath their road corridor.
            clearance[id] = Math.max(clearance[id], base + w.bH[b] + 3);
          }
        }
        if (previous >= 0 && previous !== id) edges.push({ a: previous, b: id, len: Math.max(0.1, this.arc[p] - this.arc[p - 1]), grade: bridge || tunnel ? 0.10 : 0.12 });
        previous = id;
      }
    }
    const sums = new Float64Array(heights.length), totals = new Float64Array(heights.length);
    for (let pass = 0; pass < 120; pass++) {
      for (let i = 0; i < heights.length; i++) { sums[i] = targets[i] * weights[i]; totals[i] = weights[i]; }
      for (const e of edges) {
        const weight = 1 / e.len;
        sums[e.a] += heights[e.b] * weight; totals[e.a] += weight;
        sums[e.b] += heights[e.a] * weight; totals[e.b] += weight;
      }
      for (let i = 0; i < heights.length; i++) heights[i] = Math.max(clearance[i], sums[i] / totals[i]);
    }
    // Soft anchors let short approach ramps settle instead of preserving impossible fixed-end grades.
    for (let pass = 0; pass < 1000; pass++) {
      let excessMax = 0;
      for (const e of edges) {
        const diff = heights[e.b] - heights[e.a], excess = Math.abs(diff) - e.grade * e.len;
        if (excess <= 0.00001) continue;
        const correction = Math.sign(diff) * excess / 2;
        heights[e.a] = Math.max(clearance[e.a], heights[e.a] + correction);
        heights[e.b] = Math.max(clearance[e.b], heights[e.b] - correction);
        excessMax = Math.max(excessMax, excess);
      }
      if (excessMax < 0.0001) break;
    }
    for (let i = 0; i < refs.length; i++) for (const p of refs[i]) this.y[p] = heights[i];
  }

  /** Hide surface tunnel approaches and duplicate unnamed paths that lie inside an existing road. */
  private hideRedundantRoads() {
    const w = this.w, pts = w.rPts, nR = w.nR;
    const G = 24, grid = new Map<number, number[]>();
    const cellKey = (gx: number, gz: number) => (gx + 2000) * 4096 + gz + 2000;
    const lengths = new Float32Array(nR);
    for (let r = 0; r < nR; r++) {
      if (w.rCls[r] > 7 || w.rN[r] < 2) continue;
      const s = w.rStart[r], n = w.rN[r];
      let len = 0;
      for (let i = 0; i + 1 < n; i++) {
        const p = s + i, ax = pts[p * 2], az = pts[p * 2 + 1], bx = pts[p * 2 + 2], bz = pts[p * 2 + 3];
        len += Math.hypot(bx - ax, bz - az);
        const pk = r * 65536 + i;
        const x0 = Math.floor(Math.min(ax, bx) / G), x1 = Math.floor(Math.max(ax, bx) / G);
        const z0 = Math.floor(Math.min(az, bz) / G), z1 = Math.floor(Math.max(az, bz) / G);
        for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
          const k = cellKey(gx, gz);
          let list = grid.get(k); if (!list) grid.set(k, (list = []));
          list.push(pk);
        }
      }
      lengths[r] = len;
    }
    const nameOf = (r: number) => w.names[w.rName[r] - 1] || '';
    for (let r = 0; r < nR; r++) {
      if (w.rCls[r] > 7 || w.rN[r] < 2 || lengths[r] < 8) continue;
      const s = w.rStart[r], n = w.rN[r], nm = nameOf(r);
      const tunnel = w.rLayer[r] === 0 && /Tunnel$/.test(nm) && !/Approach|Exit/.test(nm);
      const duplicatePath = w.rCls[r] <= 7;
      if (!tunnel && !duplicatePath) continue;
      const dxr = pts[(s + n - 1) * 2] - pts[s * 2], dzr = pts[(s + n - 1) * 2 + 1] - pts[s * 2 + 1];
      const lr = Math.hypot(dxr, dzr) || 1;
      let samples = 0, covered = 0;
      for (let i = 0; i + 1 < n; i++) {
        const p = s + i, ax = pts[p * 2], az = pts[p * 2 + 1], dx = pts[p * 2 + 2] - ax, dz = pts[p * 2 + 3] - az, L = Math.hypot(dx, dz);
        if (L < 0.5) continue;
        const yA = this.y[p], yB = this.y[p + 1];
        const steps = Math.max(1, Math.ceil(L / 4));
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps, x = ax + dx * t, z = az + dz * t, y = yA + (yB - yA) * t;
          samples++;
          let hit = false;
          const gx = Math.floor(x / G), gz = Math.floor(z / G);
          for (let ox = -1; ox <= 1 && !hit; ox++) for (let oz = -1; oz <= 1 && !hit; oz++) {
            for (const pk of grid.get(cellKey(gx + ox, gz + oz)) ?? []) {
              const r2 = Math.floor(pk / 65536), i2 = pk % 65536;
              if (r2 === r || w.rCls[r2] > 7 || w.rLayer[r2] !== w.rLayer[r]) continue;
              const nm2 = nameOf(r2);
              if (!tunnel) {
                if (w.rCls[r2] !== w.rCls[r] || w.rName[r2] !== w.rName[r]) continue;
                if (lengths[r2] < lengths[r] * 0.9) continue;
                if ((w.rFlags[r] & 1) !== (w.rFlags[r2] & 1)) continue;
                if (w.rFlags[r] & 1) {
                  const dx2 = pts[(w.rStart[r2] + w.rN[r2] - 1) * 2] - pts[w.rStart[r2] * 2];
                  const dz2 = pts[(w.rStart[r2] + w.rN[r2] - 1) * 2 + 1] - pts[w.rStart[r2] * 2 + 1];
                  if ((dxr * dx2 + dzr * dz2) / (lr * (Math.hypot(dx2, dz2) || 1)) < 0.7) continue;
                }
              } else if (/Tunnel/.test(nm2)) continue;
              const s2 = w.rStart[r2], ax2 = pts[(s2 + i2) * 2], az2 = pts[(s2 + i2) * 2 + 1];
              const dx2 = pts[(s2 + i2 + 1) * 2] - ax2, dz2 = pts[(s2 + i2 + 1) * 2 + 1] - az2, L2 = dx2 * dx2 + dz2 * dz2 || 1;
              const raw = ((x - ax2) * dx2 + (z - az2) * dz2) / L2;
              if (raw < 0.02 || raw > 0.98) continue;
              const tt = Math.max(0, Math.min(1, raw));
              if (Math.hypot(x - ax2 - dx2 * tt, z - az2 - dz2 * tt) >= this.half[r2] - 0.35) continue;
              const y2 = this.y[s2 + i2] + (this.y[s2 + i2 + 1] - this.y[s2 + i2]) * tt;
              if (Math.abs(y2 - y) > (tunnel ? 3.0 : 1.2)) continue;
              hit = true; break;
            }
          }
          if (hit) covered++;
        }
      }
      if (samples > 0 && covered / samples > (tunnel ? 0.25 : 0.85)) { w.rCls[r] = 11; this.carved[r] = 0; }
    }
  }

  /**
   * Cap grade on linked bridge decks. At-grade junction nodes stay fixed; bridge
   * nodes relax toward their neighbors; fixed source endpoints can still force steep ramps.
   */
  private limitBridgeGrades(present: Map<number, number>) {
    const w = this.w, pts = w.rPts;
    const nodes = new Map<number, { y: number; fixed: boolean; pts: number[] }>();
    const edges: { a: number; b: number; len: number }[] = [];
    const keyOf = (r: number, k: number) => {
      const nk = nkey(pts[(w.rStart[r] + k) * 2], pts[(w.rStart[r] + k) * 2 + 1]);
      return nk * 8 + Math.max(1, w.rLayer[r]);
    };
    for (let r = 0; r < w.nR; r++) {
      if (!(w.rFlags[r] & 4) || w.rCls[r] > 7) continue;
      const s = w.rStart[r], n = w.rN[r];
      for (let k = 0; k < n; k++) {
        const key = keyOf(r, k), idx = s + k;
        let node = nodes.get(key);
        if (!node) nodes.set(key, (node = { y: this.y[idx], fixed: false, pts: [] }));
        node.pts.push(idx);
        if ((k === 0 || k === n - 1) && (present.get(nkey(pts[idx * 2], pts[idx * 2 + 1])) || 0) & 1) {
          node.fixed = true;
          node.y = demAt(w, pts[idx * 2], pts[idx * 2 + 1]);
        }
      }
      for (let i = 0; i + 1 < n; i++) {
        const a = keyOf(r, i), b = keyOf(r, i + 1);
        edges.push({ a, b, len: this.arc[s + i + 1] - this.arc[s + i] });
      }
    }
    // Relax DEM noise before limiting grades; bridge decks are engineered profiles, not terrain ribbons.
    const targets = new Map<number, number>();
    nodes.forEach((node, key) => targets.set(key, node.y));
    const neighbors = new Map<number, { key: number; len: number }[]>();
    for (const e of edges) {
      for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) {
        let list = neighbors.get(a); if (!list) neighbors.set(a, (list = []));
        list.push({ key: b, len: Math.max(1, e.len) });
      }
    }
    for (let pass = 0; pass < 160; pass++) {
      const next = new Map<number, number>();
      nodes.forEach((node, key) => {
        if (node.fixed) return;
        const list = neighbors.get(key) ?? [];
        let sum = targets.get(key)! * 0.001, weight = 0.001;
        for (const e of list) { sum += nodes.get(e.key)!.y / e.len; weight += 1 / e.len; }
        next.set(key, sum / weight);
      });
      next.forEach((y, key) => { nodes.get(key)!.y = y; });
    }
    const MAX_GRADE = 0.10;
    for (let iter = 0; iter < 300; iter++) {
      let changed = false;
      for (const e of edges) {
        const a = nodes.get(e.a)!, b = nodes.get(e.b)!;
        if (a.y > b.y + MAX_GRADE * e.len) {
          const excess = a.y - b.y - MAX_GRADE * e.len;
          if (a.fixed && b.fixed) continue;
          if (a.fixed) b.y += excess;
          else if (b.fixed) a.y -= excess;
          else { a.y -= excess / 2; b.y += excess / 2; }
          changed = true;
        } else if (b.y > a.y + MAX_GRADE * e.len) {
          const excess = b.y - a.y - MAX_GRADE * e.len;
          if (a.fixed && b.fixed) continue;
          if (b.fixed) a.y += excess;
          else if (a.fixed) b.y -= excess;
          else { b.y -= excess / 2; a.y += excess / 2; }
          changed = true;
        }
      }
      if (!changed) break;
    }
    nodes.forEach((node) => {
      for (const idx of node.pts) {
        this.y[idx] = node.y;
      }
    });
  }

  isDrawn(r: number): boolean {
    const w = this.w, cls = w.rCls[r], fl = w.rFlags[r];
    if (cls === 11) return false;
    if (fl & 8) return cls <= 7;
    return true;
  }

  private buildJunctions() {
    const w = this.w, pts = w.rPts;
    const acc = new Map<number, number[]>();
    for (let r = 0; r < w.nR; r++) {
      if (!this.carved[r] || isRealTunnel(w, r)) continue;
      const s = w.rStart[r], n = w.rN[r];
      for (let k = 0; k < n; k++) {
        const key = nkey(pts[(s + k) * 2], pts[(s + k) * 2 + 1]);
        let a = acc.get(key);
        if (!a) acc.set(key, (a = []));
        if (k > 0) a.push(r * 65536 + k, -1);
        if (k < n - 1) a.push(r * 65536 + k, 1);
      }
    }
    acc.forEach((list, key) => {
      if (list.length < 6) return; // < 3 ends
      const first = list[0];
      const r0 = Math.floor(first / 65536), k0 = first % 65536;
      const x = pts[(w.rStart[r0] + k0) * 2], z = pts[(w.rStart[r0] + k0) * 2 + 1];
      const ends: JEnd[] = [];
      let maxHalf = 0, minCls = 10;
      for (let i = 0; i < list.length; i += 2) {
        const r = Math.floor(list[i] / 65536), k = list[i] % 65536, dir = list[i + 1];
        const s = w.rStart[r];
        const nx = pts[(s + k + dir) * 2], nz = pts[(s + k + dir) * 2 + 1];
        const dx = nx - x, dz = nz - z, L = Math.hypot(dx, dz);
        if (L < 0.05) continue;
        ends.push({ way: r, k, dir, dx: dx / L, dz: dz / L, half: this.pointHalf[s + k], ang: Math.atan2(dz, dx), trimPos: 0, trimNeg: 0 });
        maxHalf = Math.max(maxHalf, this.pointHalf[s + k]);
        minCls = Math.min(minCls, w.rCls[r]);
      }
      if (ends.length < 3) return;
      ends.sort((a, b) => a.ang - b.ang);
      const m = ends.length;
      let maxCrossSin = 0;
      for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
        maxCrossSin = Math.max(maxCrossSin, Math.abs(ends[i].dx * ends[j].dz - ends[i].dz * ends[j].dx));
      }
      const isMerge = maxCrossSin < 0.65 || minCls <= 1;
      const fillets: Junction['fillets'] = [];
      let cross = 0;
      const armLenOf = (e: JEnd) => {
        const s = w.rStart[e.way], n = w.rN[e.way];
        return e.dir === 1 ? e.k + 1 < n ? this.arc[s + e.k + 1] - this.arc[s + e.k] : 0 : e.k > 0 ? this.arc[s + e.k] - this.arc[s + e.k - 1] : 0;
      };
      const halfAlong = (e: JEnd, dist: number, len: number) => {
        const s = w.rStart[e.way], p = s + e.k, q = p + e.dir;
        return this.pointHalf[p] + (this.pointHalf[q] - this.pointHalf[p]) * Math.max(0, Math.min(1, dist / (len || 1)));
      };
      for (let i = 0; i < m; i++) {
        const A = ends[i], B = ends[(i + 1) % m];
        let D = B.ang - A.ang; if (D <= 0) D += Math.PI * 2;
        if (D >= 2.88 || D < 0.1) continue;
        const nAx = -A.dz, nAz = A.dx, nBx = -B.dz, nBz = B.dx;
        const det = -(A.dx * B.dz - A.dz * B.dx);
        if (Math.abs(det) < 0.08) continue;
        const lenA = armLenOf(A), lenB = armLenOf(B);
        if (lenA < 0.1 || lenB < 0.1) continue;
        const solveOffsets = (hA: number, hB: number) => {
          const rx = -(nAx * hA + nBx * hB), rz = -(nAz * hA + nBz * hB);
          return { rawSA: (rx * -B.dz - -B.dx * rz) / det, rawSB: (A.dx * rz - A.dz * rx) / det };
        };
        let hA = A.half, hB = B.half;
        let solved = solveOffsets(hA, hB);
        if (solved.rawSA < -0.05 || solved.rawSB < -0.05) continue;
        let sA = Math.max(0, Math.min(45, solved.rawSA)), sB = Math.max(0, Math.min(45, solved.rawSB));
        let tA = Math.min(sA, Math.max(0, lenA - 0.05)), tB = Math.min(sB, Math.max(0, lenB - 0.05));
        let keepTrim = true;
        const limitA = lenA - Math.max(0.05, lenA * 0.25), limitB = lenB - Math.max(0.05, lenB * 0.25);
        const noFurn = isMerge || w.rCls[A.way] <= 1 || w.rCls[B.way] <= 1;
        if (D >= 0.45 && D <= 2.70) {
          let r = Math.min(5.6, 3.2 + 0.1 * Math.max(hA, hB), 9.0 * Math.tan(D / 2));
          let t = r / Math.tan(D / 2);
          let valid = true;
          // Follow the actual tapered road edge at the tangent point so the corner meets the curb.
          for (let pass = 0; pass < 3; pass++) {
            solved = solveOffsets(hA, hB);
            if (solved.rawSA < -0.05 || solved.rawSB < -0.05) { valid = false; break; }
            const sAt = Math.max(0, Math.min(45, solved.rawSA)), sBt = Math.max(0, Math.min(45, solved.rawSB));
            if (sAt > limitA || sBt > limitB) { valid = false; break; }
            const maxT = Math.min(limitA - sAt, limitB - sBt) - 0.05;
            if (maxT < 0.25) { valid = false; break; }
            const rEst = Math.min(5.6, 3.2 + 0.1 * Math.max(hA, hB), 9.0 * Math.tan(D / 2));
            const tEst = Math.min(rEst / Math.tan(D / 2), maxT);
            const nextA = halfAlong(A, sAt + tEst, lenA), nextB = halfAlong(B, sBt + tEst, lenB);
            if (Math.abs(nextA - hA) < 0.005 && Math.abs(nextB - hB) < 0.005) break;
            hA = nextA; hB = nextB;
          }
          if (valid) {
            solved = solveOffsets(hA, hB);
            if (solved.rawSA < -0.05 || solved.rawSB < -0.05) valid = false;
            else {
              sA = Math.max(0, Math.min(45, solved.rawSA)); sB = Math.max(0, Math.min(45, solved.rawSB));
              if (sA > limitA || sB > limitB) valid = false;
            }
          }
          if (valid) {
            r = Math.min(5.6, 3.2 + 0.1 * Math.max(hA, hB), 9.0 * Math.tan(D / 2));
            t = r / Math.tan(D / 2);
            const maxT = Math.min(limitA - sA, limitB - sB) - 0.05;
            if (maxT < 0.25) valid = false;
            else if (t > maxT) { t = maxT; r = t * Math.tan(D / 2); }
          }
          if (!valid || r < 0.8) {
            keepTrim = false;
          } else {
            tA = sA + t; tB = sB + t;
            const Px = x + A.dx * sA + nAx * hA, Pz = z + A.dz * sA + nAz * hA;
            const T1x = Px + A.dx * t, T1z = Pz + A.dz * t, T2x = Px + B.dx * t, T2z = Pz + B.dz * t;
            let bx = A.dx + B.dx, bz = A.dz + B.dz; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
            const cd = r / Math.sin(D / 2);
            const Cx = Px + bx * cd, Cz = Pz + bz * cd;
            let a1 = Math.atan2(T1z - Cz, T1x - Cx), a2 = Math.atan2(T2z - Cz, T2x - Cx);
            let da = a2 - a1; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
            const arc: number[] = [];
            const seg = 10;
            for (let s = 0; s <= seg; s++) { const a = a1 + (da * s) / seg; arc.push(Cx + Math.cos(a) * r, Cz + Math.sin(a) * r); }
            fillets.push({ poly: [Px, Pz, ...arc], arc, cx: Cx, cz: Cz, r, noFurn, aWay: A.way, bWay: B.way });
          }
        }
        if (keepTrim) { A.trimPos = Math.max(A.trimPos, tA); B.trimNeg = Math.max(B.trimNeg, tB); }
      }
      for (const e of ends) cross = Math.max(cross, e.half);
      const J: Junction = { x, z, y: this.y[w.rStart[r0] + k0], ends, fillets, radius: maxHalf, cross, minCls, isMerge };
      this.junctions.set(key, J);
      const ck = chunkKey(...chunkCoord(x, z));
      let cl = this.junctionsByChunk.get(ck);
      if (!cl) this.junctionsByChunk.set(ck, (cl = []));
      cl.push(key);
    });
  }

  /** Carry each junction curb trim along the full trimmed arc length, even across short segments. */
  private buildJunctionTrims() {
    const w = this.w;
    const events = new Map<number, { k: number; dir: number; pos: number; neg: number }[]>();
    for (const J of this.junctions.values()) for (const e of J.ends) {
      let list = events.get(e.way); if (!list) events.set(e.way, (list = []));
      list.push({ k: e.k, dir: e.dir, pos: e.trimPos, neg: e.trimNeg });
    }
    for (const [r, list] of events) {
      const s = w.rStart[r], n = w.rN[r];
      if (n < 2) continue;
      const byNode = new Map<number, { p: number; n: number }>();
      let rp = 0, rn = 0;
      for (const e of list) if (e.dir === 1) {
        const cur = byNode.get(e.k) ?? { p: 0, n: 0 };
        cur.p = Math.max(cur.p, e.pos); cur.n = Math.max(cur.n, e.neg);
        byNode.set(e.k, cur);
      }
      for (let k = 0; k < n; k++) {
        if (k > 0) { const d = this.arc[s + k] - this.arc[s + k - 1]; rp = Math.max(0, rp - d); rn = Math.max(0, rn - d); }
        const e = byNode.get(k);
        if (e) { rp = Math.max(rp, e.p); rn = Math.max(rn, e.n); }
        this.trimStartPos[s + k] = rp; this.trimStartNeg[s + k] = rn;
      }
      byNode.clear(); rp = 0; rn = 0;
      for (const e of list) if (e.dir === -1) {
        const cur = byNode.get(e.k) ?? { p: 0, n: 0 };
        cur.p = Math.max(cur.p, e.neg); cur.n = Math.max(cur.n, e.pos);
        byNode.set(e.k, cur);
      }
      for (let k = n - 1; k >= 0; k--) {
        if (k < n - 1) { const d = this.arc[s + k + 1] - this.arc[s + k]; rp = Math.max(0, rp - d); rn = Math.max(0, rn - d); }
        const e = byNode.get(k);
        if (e) { rp = Math.max(rp, e.p); rn = Math.max(rn, e.n); }
        this.trimEndPos[s + k] = rp; this.trimEndNeg[s + k] = rn;
      }
    }
  }

  private indexSegments() {
    const w = this.w, pts = w.rPts;
    for (let r = 0; r < w.nR; r++) {
      if (!this.isDrawn(r)) continue;
      const s = w.rStart[r], n = w.rN[r];
      for (let i = 0; i + 1 < n; i++) {
        const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const ck = chunkKey(...chunkCoord(mx, mz));
        let l = this.segsByChunk.get(ck);
        if (!l) this.segsByChunk.set(ck, (l = []));
        l.push(r * 65536 + i);
        if (w.rCls[r] <= 8 || (w.rFlags[r] & 4)) {
          // spatial grid (24 m) for ground & prop sidewalk queries (includes cls=8 pedestrian streets + diagonal cells)
          const L = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(L / 10));
          const seen = new Set<number>();
          for (let k = 0; k <= steps; k++) {
            const x = ax + ((bx - ax) * k) / steps, z = az + ((bz - az) * k) / steps;
            for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
              const gx = Math.floor(x / 24) + ox, gz = Math.floor(z / 24) + oz;
              const ck2 = (gx + 1000) * 4096 + (gz + 1000);
              if (seen.has(ck2)) continue; seen.add(ck2);
              let q = this.qGrid.get(ck2);
              if (!q) this.qGrid.set(ck2, (q = []));
              q.push(r * 65536 + i);
            }
          }
        }
      }
    }
  }

  /** Surface query for vehicles: returns road/terrain surface height at (x,z) given the vehicle's current y. */
  surface(x: number, z: number, py: number, above = 2.2): { y: number; road: number; seg: number } {
    const w = this.w, pts = w.rPts;
    const q = this.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + (Math.floor(z / 24) + 1000));
    const candidates: { y: number; road: number; seg: number; lateral: number; vertical: number }[] = [];
    if (q) {
      for (const p of q) {
        const r = Math.floor(p / 65536), i = p % 65536;
        if (w.rCls[r] > 7 && !(w.rFlags[r] & 4)) continue;
        const s = w.rStart[r];
        const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
        if (d > this.halfAt(r, i, t) + 0.08) continue;
        const y = this.deckAt(r, i, t, x, z) + 0.022;
        const distance = Math.abs(y - py);
        if (y <= py + above) candidates.push({ y, road: r, seg: i, lateral: d, vertical: distance });
      }
    }
    if (candidates.length) {
      // At-grade intersections overlap several wide ribbons. Stay on the nearest
      // centerline; only compare height when projected decks occupy the same lane.
      const nearest = Math.min(...candidates.map((c) => c.lateral));
      const lateral = candidates.filter((c) => c.lateral <= nearest + 0.75);
      lateral.sort((a, b) => a.vertical - b.vertical || b.y - a.y);
      const best = lateral[0];
      return { y: best.y, road: best.road, seg: best.seg };
    }
    {
      let best = -1e9, bestRoad = -1, bestSeg = -1;
      const [cx, cz] = chunkCoord(x, z);
      const jl = this.junctionsByChunk.get(chunkKey(cx, cz));
      if (jl) {
        for (const jk of jl) {
          const J = this.junctions.get(jk);
          if (!J || Math.hypot(x - J.x, z - J.z) > J.radius + 1.2) continue;
          const y = this.groundRoadY(x, z) + 0.022;
          if (y <= py + above && y > best) {
            best = y;
            bestRoad = J.ends[0]?.way ?? 0;
            bestSeg = 0;
          }
        }
      }
      if (best > -1e8) return { y: best, road: bestRoad, seg: bestSeg };
    }
    // Off-road: match the rendered sidewalk/terrain plane (groundRoadY + SIDEWALK), not raw DEM,
    // so the car rides flush on sidewalks instead of stepping onto the block-interior height.
    return { y: landAt(w, x, z) ? this.terrainMeshY(x, z) : -0.4, road: -1, seg: -1 };
  }

  /** Signed clearance from the nearest carriageway edge (negative = inside the road, positive = sidewalk). */
  roadClearance(x: number, z: number): number {
    const w = this.w, pts = w.rPts;
    const q = this.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + (Math.floor(z / 24) + 1000));
    let best = 1e9;
    if (q) for (const p of q) {
      const r = Math.floor(p / 65536), i = p % 65536;
      if (w.rCls[r] > 7 && !(w.rFlags[r] & 4)) continue;
      const s = w.rStart[r];
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
      const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - ax - t * dx, z - az - t * dz) - this.halfAt(r, i, t);
      if (d < best) best = d;
    }
    return best;
  }

  nearestRoadName(x: number, z: number): string {
    const w = this.w, pts = w.rPts;
    const q = this.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + (Math.floor(z / 24) + 1000));
    let bd = 30, name = 0;
    if (q) for (const p of q) {
      const r = Math.floor(p / 65536), i = p % 65536;
      if (!w.rName[r]) continue;
      const s = w.rStart[r];
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (d < bd) { bd = d; name = w.rName[r]; }
    }
    return name ? w.names[name - 1] : '';
  }
}

// ----------------------------------------------------------------------------------------------------
export interface RoadChunkOut {
  road: GBuf; marks: GBuf; curbs: GBuf; struct: GBuf;
  mask: Uint8Array | null; maskRes: number;
  manholes: number[]; // x,y,z
  lamps: number[];    // x,y,z,rot  (street lights placed along sidewalks)
  signalSites: number[];
  barriers: number[]; // ax,az,ay,ayt,bx,bz,by,byt,nxw,nzw (10 floats per roadside/bridge barrier segment)
  segCount: number;
}

export const MASK_RES = 1024;

export function maskTri(mask: Uint8Array, x0: number, z0: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number) {
  const k = MASK_RES / CHUNK;
  const A0 = (ax - x0) * k, A1 = (az - z0) * k;
  const B0 = (bx - x0) * k, B1 = (bz - z0) * k;
  const C0 = (cx - x0) * k, C1 = (cz - z0) * k;
  const minx = Math.max(0, Math.floor(Math.min(A0, B0, C0))), maxx = Math.min(MASK_RES - 1, Math.ceil(Math.max(A0, B0, C0)));
  const minz = Math.max(0, Math.floor(Math.min(A1, B1, C1))), maxz = Math.min(MASK_RES - 1, Math.ceil(Math.max(A1, B1, C1)));
  const area = (B0 - A0) * (C1 - A1) - (C0 - A0) * (B1 - A1);
  if (Math.abs(area) < 1e-6) return;
  const sgn = area > 0 ? 1 : -1;
  const tol0 = -0.05 * (Math.hypot(C0 - B0, C1 - B1) || 1);
  const tol1 = -0.05 * (Math.hypot(A0 - C0, A1 - C1) || 1);
  const tol2 = -0.05 * (Math.hypot(B0 - A0, B1 - A1) || 1);
  for (let j = minz; j <= maxz; j++) for (let i = minx; i <= maxx; i++) {
    const px = i + 0.5, pz = j + 0.5;
    const e0 = ((B0 - px) * (C1 - pz) - (C0 - px) * (B1 - pz)) * sgn;
    if (e0 < tol0) continue;
    const e1 = ((C0 - px) * (A1 - pz) - (A0 - px) * (C1 - pz)) * sgn;
    if (e1 < tol1) continue;
    const e2 = ((A0 - px) * (B1 - pz) - (B0 - px) * (A1 - pz)) * sgn;
    if (e2 >= tol2) mask[j * MASK_RES + i] = 255;
  }
}

const ASPH: Record<number, number> = { 0: 0.075, 1: 0.09, 2: 0.08, 3: 0.105, 4: 0.115, 5: 0.12, 6: 0.125, 7: 0.14, 8: 0.32, 9: 0.28, 10: 0.07 };
const WHITE: [number, number, number] = [0.72, 0.72, 0.69], YELLOW: [number, number, number] = [0.82, 0.52, 0.02];

/** quad strip along a straight segment piece at lateral offset (right-hand positive), sampling exact surface height at all 4 corners */
function strip(
  G: GBuf,
  ax: number,
  az: number,
  dx: number,
  dz: number,
  s0: number,
  s1: number,
  off: number,
  wid: number,
  yyFn: (sPos: number, px: number, pz: number) => number,
  c: [number, number, number],
  point?: (sPos: number, off: number) => [number, number],
) {
  const nx = -dz, nz = dx, hw = wid / 2;
  const at = point ?? ((sPos: number, lateral: number): [number, number] => [ax + dx * sPos + nx * lateral, az + dz * sPos + nz * lateral]);
  const [ax0, az0] = at(s0, off - hw), [bx0, bz0] = at(s0, off + hw);
  const [cx1, cz1] = at(s1, off + hw), [dx1, dz1] = at(s1, off - hw);
  const a = G.vert(ax0, yyFn(s0, ax0, az0), az0, 0, 1, 0, c[0], c[1], c[2]);
  const b = G.vert(bx0, yyFn(s0, bx0, bz0), bz0, 0, 1, 0, c[0], c[1], c[2]);
  const cc = G.vert(cx1, yyFn(s1, cx1, cz1), cz1, 0, 1, 0, c[0], c[1], c[2]);
  const d = G.vert(dx1, yyFn(s1, dx1, dz1), dz1, 0, 1, 0, c[0], c[1], c[2]);
  G.tri(a, b, cc); G.tri(a, cc, d);
}

export function* buildRoadChunk(net: RoadNet, cx: number, cz: number, near: boolean): Generator<void, RoadChunkOut, void> {
  const w = net.w, pts = w.rPts;
  const road = new GBuf(), marks = new GBuf(), curbs = new GBuf(), struct = new GBuf();
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const mask = near ? new Uint8Array(MASK_RES * MASK_RES) : null;
  const out: RoadChunkOut = { road, marks, curbs, struct, mask, maskRes: MASK_RES, manholes: [], lamps: [], signalSites: [], barriers: [], segCount: 0 };
  const key = chunkKey(cx, cz);
  const list = net.segsByChunk.get(key) || [];
  const FAR_DROP = near ? 0 : -0.04; // far roads sit cleanly above far terrain (-0.22) without deep horizon seams
  let counter = 0;

  const groundY = (x: number, z: number) => net.groundRoadY(x, z);
  const terrainInfo = (px: number, pz: number): { minY: number; landSurfY: number } => {
    const st = 8;
    const fx = (px - WX0) / st, fz = (pz - WZ0) / st;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const gx0 = WX0 + ix * st, gz0 = WZ0 + iz * st;
    // Same height function as the rendered terrain mesh (groundRoadY, not raw DEM) so portal
    // retaining-wall tops meet the ground plane without a step.
    const h00 = groundY(gx0, gz0) + SIDEWALK, h10 = groundY(gx0 + st, gz0) + SIDEWALK;
    const h01 = groundY(gx0, gz0 + st) + SIDEWALK, h11 = groundY(gx0 + st, gz0 + st) + SIDEWALK;
    const l00 = landAt(w, gx0, gz0), l10 = landAt(w, gx0 + st, gz0);
    const l01 = landAt(w, gx0, gz0 + st), l11 = landAt(w, gx0 + st, gz0 + st);
    const y00 = l00 ? h00 : -4.0, y10 = l10 ? h10 : -4.0;
    const y01 = l01 ? h01 : -4.0, y11 = l11 ? h11 : -4.0;
    const bilin = (y00 * (1 - tx) + y10 * tx) * (1 - tz) + (y01 * (1 - tx) + y11 * tx) * tz;
    const landBilin = (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
    return { minY: Math.min(bilin, y00, y10, y01, y11), landSurfY: (l00 && l10 && l01 && l11) ? bilin : landBilin };
  };
  const overlapsOtherRoad = (px: number, pz: number, py: number, selfWay: number, pad = 0.08, selfSeg = -1, marking = false): boolean => {
    const gx0 = Math.floor(px / 24), gz0 = Math.floor(pz / 24);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
      if (!q) continue;
      for (const pk of q) {
        const r2 = Math.floor(pk / 65536), i2 = pk % 65536;
        if ((r2 === selfWay && (marking || selfSeg < 0 || Math.abs(i2 - selfSeg) <= 1)) || w.rCls[r2] > 7) continue;
        const s2 = w.rStart[r2];
        const tun2 = isRealTunnel(w, r2);
        if (tun2 && (net.tunnelDepth[s2 + i2] + net.tunnelDepth[s2 + i2 + 1]) * 0.5 >= 4.2) continue;
        const ax2 = pts[(s2 + i2) * 2], az2 = pts[(s2 + i2) * 2 + 1];
        const dx2 = pts[(s2 + i2 + 1) * 2] - ax2, dz2 = pts[(s2 + i2 + 1) * 2 + 1] - az2;
        const L2 = dx2 * dx2 + dz2 * dz2 || 1;
        const rawT = ((px - ax2) * dx2 + (pz - az2) * dz2) / L2;
        const t2 = Math.max(0, Math.min(1, rawT));
        const qx = ax2 + t2 * dx2, qz = az2 + t2 * dz2;
        if (Math.hypot(px - qx, pz - qz) >= net.halfAt(r2, i2, t2) - pad) continue;
        const y2 = net.deckAt(r2, i2, t2, qx, qz);
        if (Math.abs(py - y2) < 2.2) return true;
      }
    }
    return false;
  };

  /**
   * True when a pier base would stand in another roadway that runs at roughly the same
   * level: that punches a concrete wall through the middle of a surface street. Spans
   * over cross streets simply become longer instead.
   */
  const baseInRoadway = (px: number, pz: number, gy: number, selfWay: number): boolean => {
    const gx0 = Math.floor(px / 24), gz0 = Math.floor(pz / 24);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
      if (!q) continue;
      for (const pk of q) {
        const r2 = Math.floor(pk / 65536), i2 = pk % 65536;
        if (r2 === selfWay || w.rCls[r2] > 7) continue;
        const s2 = w.rStart[r2];
        const ax2 = pts[(s2 + i2) * 2], az2 = pts[(s2 + i2) * 2 + 1];
        const dx2 = pts[(s2 + i2 + 1) * 2] - ax2, dz2 = pts[(s2 + i2 + 1) * 2 + 1] - az2;
        const L2 = dx2 * dx2 + dz2 * dz2 || 1;
        let t2 = ((px - ax2) * dx2 + (pz - az2) * dz2) / L2;
        t2 = Math.max(0, Math.min(1, t2));
        if (Math.hypot(px - ax2 - t2 * dx2, pz - az2 - t2 * dz2) >= net.halfAt(r2, i2, t2) + 0.9) continue;
        const elevated = (w.rFlags[r2] & 4) !== 0 || isRealTunnel(w, r2);
        const y2 = (w.rFlags[r2] & 4) !== 0
          ? net.deckAt(r2, i2, t2, ax2 + t2 * dx2, az2 + t2 * dz2)
          : elevated
            ? net.y[s2 + i2] + (net.y[s2 + i2 + 1] - net.y[s2 + i2]) * t2
            : groundY(ax2 + t2 * dx2, az2 + t2 * dz2);
        if (Math.abs(y2 - gy) < 3.0) return true;
      }
    }
    return false;
  };

  // A sidewalk slab stops at another carriageway's edge instead of burying its lanes.
  const slabLimit = (px: number, pz: number, py: number, ox: number, oz: number, selfWay: number, selfSeg: number, limit: number): number => {
    if (limit <= 0.05) return 0;
    const hit = (w: number) => overlapsOtherRoad(px + ox * w, pz + oz * w, py, selfWay, -0.12, selfSeg);
    if (!hit(limit) && !hit(limit * 0.5)) return limit;
    if (hit(0.03)) return 0;
    let lo = 0, hi = limit;
    for (let k = 0; k < 4; k++) { const mid = (lo + hi) * 0.5; if (hit(mid)) hi = mid; else lo = mid; }
    return Math.max(0, lo - 0.04);
  };

  for (const p of list) {
    if (++counter % 160 === 0) yield;
    const r = Math.floor(p / 65536), i = p % 65536;
    const cls = w.rCls[r], fl = w.rFlags[r];
    const s = w.rStart[r], n = w.rN[r];
    const bridge = (fl & 4) !== 0, tunnel = isRealTunnel(w, r);
    const half = net.half[r];
    const halfAt = (t: number) => net.halfAt(r, i, t);
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    if (cls >= 8 && !bridge) continue; // paths / plazas are painted into the ground control texture
    const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
    out.segCount++;
    // mitre offsets at both ends (plain interior nodes AND 2-way OSM split continuations)
    const mitre = (k: number, fwd: boolean): [number, number] => {
      const kk = s + k;
      const kn = nkey(pts[kk * 2], pts[kk * 2 + 1]);
      if (net.junctions.has(kn)) return [nx, nz];
      const j2 = fwd ? k + 1 : k - 1;
      let odx = 0, odz = 0;
      if (j2 >= 0 && j2 < n) {
        const ox = pts[(s + j2) * 2] - pts[kk * 2], oz = pts[(s + j2) * 2 + 1] - pts[kk * 2 + 1], ol = Math.hypot(ox, oz) || 1;
        odx = ox / ol; odz = oz / ol;
      } else {
        const tw = net.twoWayNode.get(kn);
        if (!tw) return [nx, nz];
        odx = tw[0] === r ? tw[4] : tw[1];
        odz = tw[0] === r ? tw[5] : tw[2];
      }
      const ex = fwd ? odx : -odx, ez = fwd ? odz : -odz; // direction of the other segment (travel direction)
      const n2x = -ez, n2z = ex;
      let mx = nx + n2x, mz = nz + n2z; const ml = Math.hypot(mx, mz);
      if (ml < 0.3) return [nx, nz];
      mx /= ml; mz /= ml;
      const sc = 1 / Math.max(0.55, mx * nx + mz * nz);
      return [mx * sc, mz * sc];
    };
    const mS = mitre(i, false), mE = mitre(i + 1, true);
    const yA = net.y[s + i], yB = net.y[s + i + 1];
    const steps = Math.max(1, Math.ceil(L / (near ? 2 : 16)));
    const baseCol = ASPH[cls] ?? 0.12;
    const drop = bridge ? 0 : FAR_DROP;
    const bump = near ? (8 - Math.min(cls, 8)) * 0.0008 : 0;
    const yAtPt = (t: number, px: number, pz: number) => net.deckAt(r, i, t, px, pz) + drop + bump;
    const isBridgeDeck = bridge;
    const asphaltCol: [number, number, number] = cls >= 8 ? [baseCol, baseCol * 0.97, baseCol * 0.92] : [baseCol, baseCol, baseCol * 1.03];
    // ----- 3-column cross-sloped ribbon (evaluates exact hill height at left, center, and right so crossing streets have 0.000m step!)
    let prevL = -1, prevC = -1, prevR = -1;
    const rowPts: { lx: number; lz: number; rx: number; rz: number; y: number; yL: number; yR: number; x: number; z: number; ox: number; oz: number }[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const ox = mS[0] + (mE[0] - mS[0]) * t, oz = mS[1] + (mE[1] - mS[1]) * t;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const h = halfAt(t);
      const lx = x - ox * h, lz = z - oz * h, rx = x + ox * h, rz = z + oz * h;
      const y = yAtPt(t, x, z);
      const yL = yAtPt(t, lx, lz);
      const yR = yAtPt(t, rx, rz);
      rowPts.push({ lx, lz, rx, rz, y, yL, yR, x, z, ox, oz });
      if (near && !bridge && !tunnel) {
        const lv = road.vert(lx, yL, lz, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
        const cv = road.vert(x, y, z, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
        const rv = road.vert(rx, yR, rz, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
        if (k > 0) {
          road.tri(prevL, prevC, cv); road.tri(prevL, cv, lv);
          road.tri(prevC, prevR, rv); road.tri(prevC, rv, cv);
        }
        prevL = lv; prevC = cv; prevR = rv;
      } else {
        const lv = road.vert(lx, yL, lz, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
        const rv = road.vert(rx, yR, rz, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
        if (k > 0) { road.tri(prevL, prevR, rv); road.tri(prevL, rv, lv); }
        prevL = lv; prevR = rv;
      }
    }
    if (mask && (net.carved[r] || bridge)) {
      // Mask terrain out to `half + MASK_SIDEWALK_PAD` (tucked completely beneath the 1.65m geometric sidewalk prism!)
      const d0 = tunnel ? net.tunnelDepth[s + i] : 0, d1 = tunnel ? net.tunnelDepth[s + i + 1] : 0;
      for (let k = 0; k < steps; k++) {
        if (tunnel) {
          const da = d0 + (d1 - d0) * (k / steps), db = d0 + (d1 - d0) * ((k + 1) / steps);
          if ((da + db) * 0.5 >= 4.2) continue; // deep bored tunnel has intact surface streets/parks above
        }
        const a = rowPts[k], b = rowPts[k + 1];
        const ha = halfAt(k / steps) + (tunnel ? 0 : MASK_SIDEWALK_PAD), hb = halfAt((k + 1) / steps) + (tunnel ? 0 : MASK_SIDEWALK_PAD);
        const alx = a.x - a.ox * ha, alz = a.z - a.oz * ha, arx = a.x + a.ox * ha, arz = a.z + a.oz * ha;
        const blx = b.x - b.ox * hb, blz = b.z - b.oz * hb, brx = b.x + b.ox * hb, brz = b.z + b.oz * hb;
        maskTri(mask, x0, z0, alx, alz, arx, arz, brx, brz);
        maskTri(mask, x0, z0, alx, alz, brx, brz, blx, blz);
      }
    }
    if (!near) {
      if (isBridgeDeck && cls <= 7) { // simple slab under far deck
        for (let k = 0; k < steps; k++) {
          const a = rowPts[k], b = rowPts[k + 1];
          const c: [number, number, number] = [0.1, 0.1, 0.11];
          const v0 = struct.vert(a.lx, a.y - 0.05, a.lz, 0, -1, 0, c[0], c[1], c[2]), v1 = struct.vert(a.rx, a.y - 0.05, a.rz, 0, -1, 0, c[0], c[1], c[2]);
          const v2 = struct.vert(b.rx, b.y - 0.05, b.rz, 0, -1, 0, c[0], c[1], c[2]), v3 = struct.vert(b.lx, b.y - 0.05, b.lz, 0, -1, 0, c[0], c[1], c[2]);
          struct.tri(v0, v2, v1); struct.tri(v0, v3, v2);
          // fascia
          const f0 = struct.vert(a.lx, a.y - 1.4, a.lz, -nx, 0, -nz, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6), f1 = struct.vert(b.lx, b.y - 1.4, b.lz, -nx, 0, -nz, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6);
          const f2 = struct.vert(b.lx, b.y, b.lz, -nx, 0, -nz, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6), f3 = struct.vert(a.lx, a.y, a.lz, -nx, 0, -nz, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6);
          struct.tri(f0, f2, f1); struct.tri(f0, f3, f2);
        }
      }
      continue;
    }
    // =============== near-LOD detail ===============
    // curb / barrier trims at junctions (propagated along the full trim distance)
    let trimRS = net.trimStartPos[s + i], trimLS = net.trimStartNeg[s + i];
    let trimRE = net.trimEndPos[s + i + 1], trimLE = net.trimEndNeg[s + i + 1];
    let crossS = 0, crossE = 0, hasCrossS = false, hasCrossE = false;
    if (!bridge && cls <= 7) {
      const jS = net.junctions.get(nkey(ax, az)), jE = net.junctions.get(nkey(bx, bz));
      if (jS) { const e = jS.ends.find((q) => q.way === r && q.k === i && q.dir === 1); if (e) { crossS = Math.max(e.trimPos, e.trimNeg) + 0.8; hasCrossS = !jS.isMerge && cls >= 2; } }
      if (jE) { const e = jE.ends.find((q) => q.way === r && q.k === i + 1 && q.dir === -1); if (e) { crossE = Math.max(e.trimPos, e.trimNeg) + 0.8; hasCrossE = !jE.isMerge && cls >= 2; } }
    }
    const barrierH = bridge ? 0.85 : 0;
    // --- Precision 3D elevated sidewalk curbs / barriers along both edges
    const wallSide = (sgn: number, tA: number, tB: number) => {
      // Honor full junction fillet trims (never clamp to 0.45*L on short connector segments!)
      const sA = Math.min(tA, L), sB = Math.min(tB, L);
      const len = L - sA - sB;
      if (len < 0.2) return;
      const m = Math.max(1, Math.ceil(len / 2));
      let pa: number[] | null = null;
      for (let k = 0; k <= m; k++) {
        const t = (sA + (len * k) / m) / L;
        if (tunnel && net.tunnelDepth[s + i] + (net.tunnelDepth[s + i + 1] - net.tunnelDepth[s + i]) * t >= 4.2) {
          pa = null;
          continue;
        }
        const o0 = mS[0] + (mE[0] - mS[0]) * t, o1 = mS[1] + (mE[1] - mS[1]) * t;
        const cxPt = ax + (bx - ax) * t, czPt = az + (bz - az) * t;
        const x = cxPt + o0 * halfAt(t) * sgn, z = czPt + o1 * halfAt(t) * sgn;
        const yr = net.deckAt(r, i, t, x, z);
        const yBot = bridge ? yr - 0.08 : yr - 1.4;
        const yt = bridge
          ? yr + barrierH
          : tunnel
            ? Math.max(yr + SIDEWALK, groundY(x, z) + SIDEWALK)
            : yr + SIDEWALK + barrierH;
        const outx = o0 * sgn, outz = o1 * sgn;
        const ol = Math.hypot(outx, outz) || 1;
        const nxOut = outx / ol, nzOut = outz / ol;
        const maxSlab = bridge ? 0.45 : SIDEWALK_BORDER_W;
        const twLocal = slabLimit(x, z, yr, nxOut, nzOut, r, i, maxSlab);
        const cur = [x, z, yBot, yt, nxOut, nzOut, yr, twLocal];
        if (
          pa &&
          !overlapsOtherRoad((pa[0] + cur[0]) * 0.5, (pa[1] + cur[1]) * 0.5, (pa[6] + cur[6]) * 0.5, r, 0.04, i) &&
          !overlapsOtherRoad(pa[0] * 0.75 + cur[0] * 0.25, pa[1] * 0.75 + cur[1] * 0.25, pa[6] * 0.75 + cur[6] * 0.25, r, 0.02, i) &&
          !overlapsOtherRoad(pa[0] * 0.25 + cur[0] * 0.75, pa[1] * 0.25 + cur[1] * 0.75, pa[6] * 0.25 + cur[6] * 0.75, r, 0.02, i) &&
          pa[7] > 0.02 && cur[7] > 0.02
        ) {
           const isBarrier = bridge;
          const riserCol: [number, number, number] = isBarrier ? [0.43, 0.43, 0.62] : [0.39, 0.385, 0.37];
          const nxw = -cur[4], nzw = -cur[5]; // vertical curb riser facing the roadway
          if (near && barrierH > 0) {
            out.barriers.push(pa[0], pa[1], pa[6], pa[3], cur[0], cur[1], cur[6], cur[3], nxw, nzw);
          }
          const v0 = curbs.vert(pa[0], pa[2], pa[1], nxw, 0, nzw, riserCol[0], riserCol[1], riserCol[2]);
          const v1 = curbs.vert(cur[0], cur[2], cur[1], nxw, 0, nzw, riserCol[0], riserCol[1], riserCol[2]);
          const v2 = curbs.vert(cur[0], cur[3] + SIDEWALK_SURFACE_LIFT, cur[1], nxw, 0, nzw, riserCol[0], riserCol[1], riserCol[2]);
          const v3 = curbs.vert(pa[0], pa[3] + SIDEWALK_SURFACE_LIFT, pa[1], nxw, 0, nzw, riserCol[0], riserCol[1], riserCol[2]);
          if (sgn > 0) { curbs.tri(v0, v2, v1); curbs.tri(v0, v3, v2); } else { curbs.tri(v0, v1, v2); curbs.tri(v0, v2, v3); }

          // Razor-straight 1.65m elevated sidewalk border slab (completely covers the uRoad terrain discard boundary).
          // Outer top follows the owning segment's curb height exactly: the walking surface must
          // stay flush with its own street instead of re-querying whichever road happens to be
          // nearest out here (viaduct ramps and cut roads used to yank it 5-12 m sideways).
          let w0 = pa[7], w1 = cur[7];
          if (!bridge) {
            const yMid = (pa[6] + cur[6]) * 0.5;
            for (let fit = 0; fit < 10; fit++) {
              const ox0 = pa[0] + pa[4] * w0, oz0 = pa[1] + pa[5] * w0;
              const ox1 = cur[0] + cur[4] * w1, oz1 = cur[1] + cur[5] * w1;
              const c1x = (pa[0] + ox0 + ox1) / 3, c1z = (pa[1] + oz0 + oz1) / 3;
              const c2x = (pa[0] + cur[0] + ox1) / 3, c2z = (pa[1] + cur[1] + oz1) / 3;
              if (!overlapsOtherRoad(c1x, c1z, yMid, -1, 0.02, -1) && !overlapsOtherRoad(c2x, c2z, yMid, -1, 0.02, -1)) break;
              w0 = Math.max(0, w0 - 0.2); w1 = Math.max(0, w1 - 0.2);
            }
            if (w0 <= 0.02 || w1 <= 0.02) { pa = cur; continue; }
          }
          const ox0 = pa[0] + pa[4] * w0, oz0 = pa[1] + pa[5] * w0;
          const ox1 = cur[0] + cur[4] * w1, oz1 = cur[1] + cur[5] * w1;
          const oy0 = pa[3] + SIDEWALK_SURFACE_LIFT;
          const oy1 = cur[3] + SIDEWALK_SURFACE_LIFT;
          const innerCol: [number, number, number] = isBarrier ? [0.46, 0.46, 0.62] : [0.50, 0.62, 0.47];
          const outerCol: [number, number, number] = isBarrier ? [0.46, 0.46, 0.62] : [0.50, 0.49, 0.47];
          const t0 = curbs.vert(pa[0], pa[3] + SIDEWALK_SURFACE_LIFT, pa[1], 0, 1, 0, innerCol[0], innerCol[1], innerCol[2]);
          const t1 = curbs.vert(cur[0], cur[3] + SIDEWALK_SURFACE_LIFT, cur[1], 0, 1, 0, innerCol[0], innerCol[1], innerCol[2]);
          const t2 = curbs.vert(ox1, oy1, oz1, 0, 1, 0, outerCol[0], outerCol[1], outerCol[2]);
          const t3 = curbs.vert(ox0, oy0, oz0, 0, 1, 0, outerCol[0], outerCol[1], outerCol[2]);
          if (sgn > 0) { curbs.tri(t0, t3, t2); curbs.tri(t0, t2, t1); } else { curbs.tri(t0, t1, t2); curbs.tri(t0, t2, t3); }
          if (!bridge) {
            // Outer wall reaches down to the terrain beside it so a cut/cliff never leaves the
            // sidewalk prism floating above lower ground.
            const wy0 = Math.min(pa[2], groundY(ox0, oz0)), wy1 = Math.min(cur[2], groundY(ox1, oz1));
            const w0 = curbs.vert(ox0, wy0, oz0, cur[4], 0, cur[5], riserCol[0], riserCol[1], riserCol[2]);
            const w1 = curbs.vert(ox1, wy1, oz1, cur[4], 0, cur[5], riserCol[0], riserCol[1], riserCol[2]);
            const w2 = curbs.vert(ox1, oy1, oz1, cur[4], 0, cur[5], riserCol[0], riserCol[1], riserCol[2]);
            const w3 = curbs.vert(ox0, oy0, oz0, cur[4], 0, cur[5], riserCol[0], riserCol[1], riserCol[2]);
            curbs.tri(w0, w1, w2); curbs.tri(w0, w2, w3);
          }
        }
        pa = cur;
      }
    };
    if (bridge || cls >= 2 && cls <= 7) {
      wallSide(1, trimRS, trimRE);
      wallSide(-1, trimLS, trimLE);
    }
    // --- bridge deck structure
    if (bridge && cls <= 10) {
      for (let k = 0; k < steps; k++) {
        const a = rowPts[k], b = rowPts[k + 1];
        const c: [number, number, number] = cls >= 8 ? [0.2, 0.2, 0.2] : [0.1, 0.1, 0.11];
        const th = cls >= 8 ? 0.5 : 1.5, ex = 0.5;
        const v0 = struct.vert(a.lx - nx * ex, a.y - 0.05, a.lz - nz * ex, 0, -1, 0, c[0], c[1], c[2]), v1 = struct.vert(a.rx + nx * ex, a.y - 0.05, a.rz + nz * ex, 0, -1, 0, c[0], c[1], c[2]);
        const v2 = struct.vert(b.rx + nx * ex, b.y - 0.05, b.rz + nz * ex, 0, -1, 0, c[0], c[1], c[2]), v3 = struct.vert(b.lx - nx * ex, b.y - 0.05, b.lz - nz * ex, 0, -1, 0, c[0], c[1], c[2]);
        struct.tri(v0, v2, v1); struct.tri(v0, v3, v2);
        for (const sg of [1, -1]) {
          const axf = (sg > 0 ? a.rx : a.lx) + nx * sg * ex, azf = (sg > 0 ? a.rz : a.lz) + nz * sg * ex;
          const bxf = (sg > 0 ? b.rx : b.lx) + nx * sg * ex, bzf = (sg > 0 ? b.rz : b.lz) + nz * sg * ex;
          const qa = struct.vert(axf, a.y - th, azf, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5), qb = struct.vert(bxf, b.y - th, bzf, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5);
          const qc = struct.vert(bxf, b.y, bzf, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5), qd = struct.vert(axf, a.y, azf, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5);
          if (sg > 0) { struct.tri(qa, qc, qb); struct.tri(qa, qd, qc); } else { struct.tri(qa, qb, qc); struct.tri(qa, qc, qd); }
        }
      }
      // piers
      const big = net.bridgeBig[r] >= 0 ? BIG[net.bridgeBig[r]] : null;
      const a0 = net.arc[s + i], a1 = a0 + L;
      const spacing = cls <= 7 ? 30 : 18;
      const kk = Math.ceil(a0 / spacing);
      if (kk * spacing <= a1 && cls <= 10) {
        const t = (kk * spacing - a0) / L;
        const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, py = yA + (yB - yA) * t;
        const onLand = landAt(w, px, pz);
        const gy = onLand ? groundY(px, pz) : -4;
        const susp = big?.susp && !onLand && signedCoast(w, px, pz, 200) > 60;
        if (py - gy > 3.2 && !susp && (big === null || cls >= 8 || py - gy < 30 || !big.susp)) {
          const dp = cls <= 7 ? 2.2 : 1.0;
          const rotY = Math.atan2(-nz, nx);
          if (cls <= 7) {
            // Two square columns at the deck edges with a transverse cap beam, instead of
            // one 2.2x9.4m slab standing on the roadway centreline below.
            const colOff = Math.max(1.5, half - 1.5);
            const colH = py - gy - 1.4 + 0.5;
            let any = false;
            for (const sgn of [1, -1]) {
              const cxp = px + nx * colOff * sgn, czp = pz + nz * colOff * sgn;
              if (baseInRoadway(cxp, czp, gy, r)) continue;
              struct.box(cxp, gy - 0.5, czp, 1.5, colH, 1.5, rotY, [0.2, 0.2, 0.21]);
              any = true;
            }
            // No cap beam over a full cross-street opening (both columns skipped).
            if (any) struct.box(px, py - 1.9, pz, half * 1.9, 0.55, 2.0, rotY, [0.16, 0.16, 0.17]);
          } else {
            const wd = Math.max(1.3, half * 0.55);
            if (!baseInRoadway(px, pz, gy, r)) {
              struct.box(px, gy - 0.5, pz, dp, py - gy - 1.4 + 0.5, wd * 2, rotY, [0.2, 0.2, 0.21]);
            }
          }
        }
      }
    }
    // --- tunnel lid, portal retaining walls, and tunnel bore walls
    if (tunnel) {
      const d0 = net.tunnelDepth[s + i], d1 = net.tunnelDepth[s + i + 1];
      for (let k = 0; k < steps; k++) {
        const a = rowPts[k], b = rowPts[k + 1];
        const da = d0 + (d1 - d0) * (k / steps), db = d0 + (d1 - d0) * ((k + 1) / steps);
        const deepBore = Boolean(net.lidWays[r]) && (da + db) / 2 >= 4.2;
        if (deepBore) {
          const ceil: [number, number, number] = [0.3, 0.3, 0.3];
          // The intact terrain covers bored tunnels; an extra surface lid would cover streets above.
          const cy1 = Math.min(a.y + 4.2, groundY(a.x, a.z) - 0.45), cy2 = Math.min(b.y + 4.2, groundY(b.x, b.z) - 0.45);
          const c0 = struct.vert(a.lx, cy1, a.lz, 0, -1, 0, ceil[0], ceil[1], ceil[2]), c1 = struct.vert(a.rx, cy1, a.rz, 0, -1, 0, ceil[0], ceil[1], ceil[2]);
          const c2 = struct.vert(b.rx, cy2, b.rz, 0, -1, 0, ceil[0], ceil[1], ceil[2]), c3 = struct.vert(b.lx, cy2, b.lz, 0, -1, 0, ceil[0], ceil[1], ceil[2]);
          struct.tri(c0, c2, c1); struct.tri(c0, c3, c2);
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (cy1 + cy2) / 2 - 0.05;
          struct.box(mx, my - 0.1, mz, 0.4, 0.1, half * 1.3, Math.atan2(-nz, nx) + Math.PI / 2, [1, 0.95, 0.8], 1);
          for (const sg of [1, -1]) {
            const px0 = sg > 0 ? a.rx : a.lx, pz0 = sg > 0 ? a.rz : a.lz;
            const px1 = sg > 0 ? b.rx : b.lx, pz1 = sg > 0 ? b.rz : b.lz;
            const wc: [number, number, number] = [0.5, 0.5, 0.48];
            const q0 = struct.vert(px0, a.y - 0.8, pz0, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]), q1 = struct.vert(px1, b.y - 0.8, pz1, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
            const q2 = struct.vert(px1, cy2, pz1, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]), q3 = struct.vert(px0, cy1, pz0, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
            if (sg > 0) { struct.tri(q0, q2, q1); struct.tri(q0, q3, q2); } else { struct.tri(q0, q1, q2); struct.tri(q0, q2, q3); }
          }
        } else if (da > 0.02 || db > 0.02) {
          // Open tunnel portal ramp retaining walls (seals sunken portal cuts completely)
          for (const sg of [1, -1]) {
            const px0 = sg > 0 ? a.rx : a.lx, pz0 = sg > 0 ? a.rz : a.lz;
            const px1 = sg > 0 ? b.rx : b.lx, pz1 = sg > 0 ? b.rz : b.lz;
            const yaTop = Math.max(groundY(px0, pz0) + SIDEWALK, terrainInfo(px0, pz0).landSurfY) + 0.02;
            const ybTop = Math.max(groundY(px1, pz1) + SIDEWALK, terrainInfo(px1, pz1).landSurfY) + 0.02;
            const wc: [number, number, number] = [0.44, 0.44, 0.42];
            const q0 = struct.vert(px0, a.y - 1.4, pz0, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
            const q1 = struct.vert(px1, b.y - 1.4, pz1, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
            const q2 = struct.vert(px1, ybTop, pz1, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
            const q3 = struct.vert(px0, yaTop, pz0, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
            if (sg > 0) { struct.tri(q0, q2, q1); struct.tri(q0, q3, q2); } else { struct.tri(q0, q1, q2); struct.tri(q0, q2, q3); }
          }
        }
      }
    }
    if (cls > 7) continue;
    // ============ markings ============
    const oneway = (fl & 1) !== 0;
    const roadW = net.width[r];
    const layout = laneLayout(cls, fl, w.rLanes[r], roadW);
    const hasParking = layout.parking, travelW = layout.travel;
    const yy = (s0: number, x: number, z: number) => yAtPt(s0 / L, x, z) + 0.022;
    const markPoint = (sPos: number, off: number): [number, number] => {
      const t = sPos / L, lateral = off * halfAt(t) / half;
      return [ax + dx * sPos + (mS[0] + (mE[0] - mS[0]) * t) * lateral,
        az + dz * sPos + (mS[1] + (mE[1] - mS[1]) * t) * lateral];
    };
    const zoneS = Math.max(crossS, 0) + (crossS > 0 ? 5.6 : 0), zoneE = Math.max(crossE, 0) + (crossE > 0 ? 5.6 : 0);
    const m0 = Math.min(zoneS, L * 0.5), m1 = L - Math.min(zoneE, L * 0.5);
    const line = (off: number, wid: number, c: [number, number, number], dash?: [number, number], lane = 0) => {
      if (m1 - m0 < 0.8) return;
      const point = (sPos: number, lateral: number): [number, number] => {
        const t = sPos / L;
        const travel = net.pointTravel[s + i] + (net.pointTravel[s + i + 1] - net.pointTravel[s + i]) * t;
        const count = net.pointLanes[s + i] + (net.pointLanes[s + i + 1] - net.pointLanes[s + i]) * t;
        const target = lane ? -travel / 2 + travel * Math.min(lane / count, 1)
          : off / travelW * travel;
        const lateralAt = target + lateral - off;
        const ox = mS[0] + (mE[0] - mS[0]) * t, oz = mS[1] + (mE[1] - mS[1]) * t;
        return [ax + dx * sPos + ox * lateralAt, az + dz * sPos + oz * lateralAt];
      };
      const paint = (s0: number, s1: number) => {
        const count = Math.max(1, Math.ceil((s1 - s0) / 2));
        for (let k = 0; k < count; k++) {
          const a = s0 + (s1 - s0) * k / count, b = s0 + (s1 - s0) * (k + 1) / count;
          const mid = point((a + b) / 2, off);
          if (overlapsOtherRoad(mid[0], mid[1], yy((a + b) / 2, mid[0], mid[1]), r, 0.25, i, true)) continue;
          strip(marks, ax, az, dx, dz, a, b, off, wid, yy, c, point);
        }
      };
      if (!dash) {
        paint(m0, m1);
      } else {
        const per = dash[0] + dash[1];
        const phase = ((net.markArc[s + i] % per) + per) % per;
        for (let q = -phase; q < m1; q += per) {
          const s0 = Math.max(m0, q), s1 = Math.min(m1, q + dash[0]);
          if (s1 - s0 < 0.4) continue;
          paint(s0, s1);
        }
      }
    };
    if (cls <= 6) {
      if (!oneway && roadW >= 6.5) { line(-0.17, 0.12, YELLOW); line(0.17, 0.12, YELLOW); }
      const lanesPerDir = oneway ? layout.count : Math.max(1, Math.floor(layout.count / 2));
      if (cls <= 6) {
        if (oneway && lanesPerDir >= 2) {
          const lw = travelW / lanesPerDir;
          for (let k = 1; k < lanesPerDir; k++) line(-travelW / 2 + k * lw, 0.12, WHITE, [3, 9], k);
        } else if (!oneway && lanesPerDir >= 2) {
          const lw = travelW / 2 / lanesPerDir;
          for (let k = 1; k < lanesPerDir; k++) { line(k * lw, 0.12, WHITE, [3, 9]); line(-k * lw, 0.12, WHITE, [3, 9]); }
        }
      }
      if (hasParking) { line(travelW / 2, 0.11, WHITE); line(-travelW / 2, 0.11, WHITE); }
      if (cls <= 2 || bridge) { line(roadW / 2 - 0.45, 0.14, WHITE); line(-roadW / 2 + 0.45, 0.14, YELLOW); }
      // bike lane / bus lane
      if ((fl & 16) && cls >= 3 && !bridge && !tunnel) line(roadW / 2 - 1.0 - 0.75, 1.5, [0.02, 0.27, 0.1]);
      if (fl & 32) { line(roadW / 2 - 1.5 - 0.2, 3.0, [0.52, 0.06, 0.05]); }
      // arrows
      if (oneway && cls >= 3 && !tunnel && L > 38 && L * 0.5 - 2 > m0 && L * 0.5 + 2 < m1 && lanesPerDir <= 6) {
        const sA = L * 0.5;
        const lw = travelW / lanesPerDir;
        for (let k = 0; k < lanesPerDir; k++) {
          const off = -travelW / 2 + lw * (k + 0.5);
          const [ex, ez] = markPoint(sA, off);
          if (overlapsOtherRoad(ex, ez, yy(sA, ex, ez), r, 0.25)) continue;
          const ay = yy(sA, ex, ez);
          // shaft
          strip(marks, ax, az, dx, dz, sA - 1.6, sA + 0.6, off, 0.26, yy, WHITE, markPoint);
          // head
          const [hx0, hz0] = markPoint(sA + 0.6, off), [hx1, hz1] = markPoint(sA + 2.0, off);
          const a0 = marks.vert(hx0 - nx * 0.6, ay, hz0 - nz * 0.6, 0, 1, 0, WHITE[0], WHITE[1], WHITE[2]);
          const a1 = marks.vert(hx0 + nx * 0.6, ay, hz0 + nz * 0.6, 0, 1, 0, WHITE[0], WHITE[1], WHITE[2]);
          const a2 = marks.vert(hx1, ay, hz1, 0, 1, 0, WHITE[0], WHITE[1], WHITE[2]);
          marks.tri(a0, a1, a2);
        }
      }
    }
    // crosswalks, stop lines, tactile paving at junction mouths
    const mouth = (sPos: number, dirSign: number, nearNode: boolean) => {
      if (!nearNode || tunnel || bridge || cls < 2 || cls > 7 || sPos + 5.2 >= L) return;
      // zebra bars across the road
      const sc = dirSign > 0 ? sPos + 1.2 : L - sPos - 1.2;
      const bars = Math.floor(roadW / 1.0);
      const startOff = -((bars - 1) * 1.0) / 2;
      const s0 = dirSign > 0 ? sPos + 0.3 : L - sPos - 3.0, s1 = s0 + 2.7;
      for (let b = 0; b < bars; b++) {
        const off = startOff + b * 1.0;
        strip(marks, ax, az, dx, dz, s0, s1, off, 0.5, yy, WHITE, markPoint);
      }
      // stop line on the approach lane side
      if (cls <= 6) {
        const sl = dirSign > 0 ? sPos + 4.4 : L - sPos - 4.4 - 0.5;
        const offc = oneway ? 0 : (dirSign > 0 ? -1 : 1) * roadW * 0.25;
        const wdt = oneway ? travelW : roadW / 2 - 0.4;
        if (!oneway || dirSign < 0) strip(marks, ax, az, dx, dz, sl, sl + 0.5, oneway ? 0 : offc, wdt, yy, WHITE, markPoint);
      }
      // tactile paving pads (curb ramps) on the sidewalks at each end of the crosswalk
      for (const sg of [1, -1]) {
        const along = s0 + 1.35, off = sg * (halfAt(along / L) + 0.70);
        const corners = [[along - 0.6, off - 0.30], [along - 0.6, off + 0.30],
          [along + 0.6, off + 0.30], [along + 0.6, off - 0.30]];
        const points = corners.map(([at, lateral]) => [ax + dx * at + nx * lateral, az + dz * at + nz * lateral]);
        if (points.some(([x, z]) => overlapsOtherRoad(x, z, yAtPt(along / L, x, z), r, -0.05, i))) continue;
        const start = marks.n;
        for (let k = 0; k < points.length; k++) {
          const [x, z] = points[k];
          marks.vert(x, yAtPt(corners[k][0] / L, x, z) + SIDEWALK + SIDEWALK_SURFACE_LIFT + 0.012,
            z, 0, 1, 0, 0.96, 0.74, 0.02, k < 2 ? 0 : 1.2, k === 1 || k === 2 ? 0.6 : 0);
        }
        marks.quad(start, start + 1, start + 2, start + 3);
      }
      void sc;
    };
    if (hasCrossS && crossS + 5.2 < L) mouth(crossS, 1, true);
    if (hasCrossE && crossE + 5.2 < L) mouth(crossE, -1, true);
    // manhole covers & drain grates
    if (L > 14 && cls >= 3) {
      const hsh = Math.abs(Math.sin((ax * 12.9898 + az * 78.233) * 1.7)) * 43758.5453; const fr = hsh - Math.floor(hsh);
      if (fr < 0.7) {
        const sA = L * (0.3 + 0.4 * fr), off = (fr - 0.35) * roadW * 0.4;
        const mhx = ax + dx * sA + nx * off, mhz = az + dz * sA + nz * off;
        out.manholes.push(mhx, yy(sA, mhx, mhz) + 0.01, mhz);
      }
      // storm drains at curb
      if (!bridge && L > 20) {
        for (const sg of [1, -1]) {
          const sA = L * 0.62, off = sg * (roadW / 2 - 0.35);
          const gx = ax + dx * sA + nx * off, gz = az + dz * sA + nz * off;
          marks.box(gx, yy(sA, gx, gz) - 0.004, gz, 0.9, 0.012, 0.45, Math.atan2(-dz, dx), [0.1, 0.1, 0.1]);
        }
      }
    }
    // street lamps along the sidewalks
    if (cls >= 3 && cls <= 6 && L > 16 && !bridge && !tunnel) {
      const nl = Math.floor(L / 34);
      for (let k = 0; k < nl; k++) {
        const sg = (k + i) % 2 === 0 ? 1 : -1;
        const sA = (k + 0.5) * (L / Math.max(1, nl)) + 2;
        if (sA > L - (crossE + 3.5) || sA < crossS + 3.5) continue;
        const off = sg * (roadW / 2 + 2.35);
        const lx = ax + dx * sA + nx * off, lz = az + dz * sA + nz * off;
        out.lamps.push(lx, groundY(lx, lz) + SIDEWALK, lz, Math.atan2(-nz * sg, nx * sg));
      }
    }
  }
  yield;
  // ----- junction patches, fillets, curb arcs
  const jl = net.junctionsByChunk.get(key) || [];
  for (const jk of jl) {
    const J = net.junctions.get(jk)!;
    const JB = near ? 0.008 : 0;
    const y = J.y + FAR_DROP;
    const col = ASPH[J.minCls] ?? 0.12;
    if (near || J.radius > 6) {
      const R = J.radius, N = 20;
      const mR = Math.max(0.5, R);
      const c0 = road.vert(J.x, y, J.z, 0, 1, 0, col, col, col * 1.03);
      const ring: number[] = [];
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2;
        const px = J.x + Math.cos(a) * R, pz = J.z + Math.sin(a) * R;
        const py = groundY(px, pz) + FAR_DROP;
        ring.push(road.vert(px, py, pz, 0, 1, 0, col, col, col * 1.03));
      }
      for (let k = 0; k < N; k++) {
        road.tri(c0, ring[(k + 1) % N], ring[k]);
        if (mask) {
          const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
          maskTri(mask, x0, z0, J.x, J.z, J.x + Math.cos(a0) * mR, J.z + Math.sin(a0) * mR, J.x + Math.cos(a1) * mR, J.z + Math.sin(a1) * mR);
        }
      }
    }
    if (!near) continue;
    for (const F of J.fillets) {
      const P = F.poly, A = F.arc;
      const arcN = A.length >> 1;
      const h1 = net.deckNear(F.aWay, A[0], A[1]);
      const h2 = net.deckNear(F.bWay, A[A.length - 2], A[A.length - 1]);
      const hAt = (i: number) => h1 + (h2 - h1) * (arcN > 1 ? i / (arcN - 1) : 0);
      const base = road.n;
      for (let k = 0; k < P.length; k += 2) {
        const py = k === 0
          ? (net.deckNear(F.aWay, P[0], P[1]) + net.deckNear(F.bWay, P[0], P[1])) * 0.5
          : hAt((k - 2) >> 1);
        road.vert(P[k], py + JB, P[k + 1], 0, 1, 0, col, col, col * 1.03);
      }
      for (let k = 1; k + 1 < P.length / 2; k++) { road.tri(base, base + k + 1, base + k); if (mask) maskTri(mask, x0, z0, P[0], P[1], P[k * 2], P[k * 2 + 1], P[k * 2 + 2], P[k * 2 + 3]); }
      // Smooth curved 3D elevated sidewalk border along the corner arc (strictly local hill height — never floats!)
      const riserCol: [number, number, number] = [0.39, 0.385, 0.37];
      const innerCol: [number, number, number] = [0.50, 0.62, 0.47];
      const outerCol: [number, number, number] = [0.50, 0.49, 0.47];
      for (let k = 0; k + 2 < A.length; k += 2) {
        const ax2 = A[k], az2 = A[k + 1], bx2 = A[k + 2], bz2 = A[k + 3];
        const ya = hAt(k >> 1), yb = hAt((k >> 1) + 1);
        const ex = bx2 - ax2, ez = bz2 - az2, el = Math.hypot(ex, ez) || 1;
        const nxw = ez / el, nzw = -ex / el;
        const sgn = ((P[0] - ax2) * nxw + (P[1] - az2) * nzw) > 0 ? -1 : 1;
        const dxo = sgn * nxw, dzo = sgn * nzw;
        if (mask) {
          const mxA = ax2 + dxo * MASK_SIDEWALK_PAD, mzA = az2 + dzo * MASK_SIDEWALK_PAD;
          const mxB = bx2 + dxo * MASK_SIDEWALK_PAD, mzB = bz2 + dzo * MASK_SIDEWALK_PAD;
          maskTri(mask, x0, z0, ax2, az2, bx2, bz2, mxB, mzB);
          maskTri(mask, x0, z0, ax2, az2, mxB, mzB, mxA, mzA);
        }
        let wA = slabLimit(ax2, az2, ya, dxo, dzo, -1, -1, SIDEWALK_BORDER_W);
        let wB = slabLimit(bx2, bz2, yb, dxo, dzo, -1, -1, SIDEWALK_BORDER_W);
        if (wA <= 0.02 || wB <= 0.02) continue;
        let oxA = ax2 + dxo * wA, ozA = az2 + dzo * wA;
        let oxB = bx2 + dxo * wB, ozB = bz2 + dzo * wB;
        let fitArc = true;
        for (let fit = 0; fit < 10; fit++) {
          const yMid = (ya + yb) * 0.5;
          const c1x = (ax2 + oxA + oxB) / 3, c1z = (az2 + ozA + ozB) / 3;
          const c2x = (ax2 + bx2 + oxB) / 3, c2z = (az2 + bz2 + ozB) / 3;
          if (!overlapsOtherRoad(c1x, c1z, yMid, -1, 0.02, -1) && !overlapsOtherRoad(c2x, c2z, yMid, -1, 0.02, -1)) break;
          wA = Math.max(0, wA - 0.2); wB = Math.max(0, wB - 0.2);
          oxA = ax2 + dxo * wA; ozA = az2 + dzo * wA;
          oxB = bx2 + dxo * wB; ozB = bz2 + dzo * wB;
          if (wA <= 0.02 || wB <= 0.02) { fitArc = false; break; }
        }
        if (!fitArc) continue;
        const yBotA = ya - 1.4, yBotB = yb - 1.4;
        const yTopA = ya + SIDEWALK + SIDEWALK_SURFACE_LIFT;
        const yTopB = yb + SIDEWALK + SIDEWALK_SURFACE_LIFT;
        const v0 = curbs.vert(ax2, yBotA, az2, -dxo, 0, -dzo, riserCol[0], riserCol[1], riserCol[2]);
        const v1 = curbs.vert(bx2, yBotB, bz2, -dxo, 0, -dzo, riserCol[0], riserCol[1], riserCol[2]);
        const v2 = curbs.vert(bx2, yTopB, bz2, -dxo, 0, -dzo, riserCol[0], riserCol[1], riserCol[2]);
        const v3 = curbs.vert(ax2, yTopA, az2, -dxo, 0, -dzo, riserCol[0], riserCol[1], riserCol[2]);
        curbs.tri(v0, v1, v2); curbs.tri(v0, v2, v3);
        const t0 = curbs.vert(ax2, yTopA, az2, 0, 1, 0, innerCol[0], innerCol[1], innerCol[2]);
        const t1 = curbs.vert(bx2, yTopB, bz2, 0, 1, 0, innerCol[0], innerCol[1], innerCol[2]);
        const t2 = curbs.vert(oxB, yTopB, ozB, 0, 1, 0, outerCol[0], outerCol[1], outerCol[2]);
        const t3 = curbs.vert(oxA, yTopA, ozA, 0, 1, 0, outerCol[0], outerCol[1], outerCol[2]);
        curbs.tri(t0, t2, t1); curbs.tri(t0, t3, t2);
        const wyA = Math.min(yBotA, groundY(oxA, ozA)), wyB = Math.min(yBotB, groundY(oxB, ozB));
        const w0 = curbs.vert(oxA, wyA, ozA, dxo, 0, dzo, riserCol[0], riserCol[1], riserCol[2]);
        const w1 = curbs.vert(oxB, wyB, ozB, dxo, 0, dzo, riserCol[0], riserCol[1], riserCol[2]);
        const w2 = curbs.vert(oxB, yTopB, ozB, dxo, 0, dzo, riserCol[0], riserCol[1], riserCol[2]);
        const w3 = curbs.vert(oxA, yTopA, ozA, dxo, 0, dzo, riserCol[0], riserCol[1], riserCol[2]);
        curbs.tri(w0, w1, w2); curbs.tri(w0, w2, w3);
      }
    }
  }
  yield;
  if (mask) {
    // roads and junctions owned by neighbouring chunks may spill into this chunk's mask
    const lo = x0 - 28, hi = x0 + CHUNK + 28, loz = z0 - 28, hiz = z0 + CHUNK + 28;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue;
      const nk = chunkKey(cx + a, cz + b);
      for (const p of net.segsByChunk.get(nk) || []) {
        const r = Math.floor(p / 65536), i = p % 65536;
        if (!net.carved[r] && !(w.rFlags[r] & 4)) continue;
        const s = w.rStart[r], n = w.rN[r];
        const tun = isRealTunnel(w, r);
        if (tun && (net.tunnelDepth[s + i] + net.tunnelDepth[s + i + 1]) * 0.5 >= 4.2) continue;
        const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
        if (Math.max(ax, bx) < lo || Math.min(ax, bx) > hi || Math.max(az, bz) < loz || Math.min(az, bz) > hiz) continue;
        const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const nx = -(bz - az) / L, nz = (bx - ax) / L;
        const mitreN = (k: number, fwd: boolean): [number, number] => {
          const kk = s + k;
          const kn = nkey(pts[kk * 2], pts[kk * 2 + 1]);
          if (net.junctions.has(kn)) return [nx, nz];
          const j2 = fwd ? k + 1 : k - 1;
          let odx = 0, odz = 0;
          if (j2 >= 0 && j2 < n) {
            const ox = pts[(s + j2) * 2] - pts[kk * 2], oz = pts[(s + j2) * 2 + 1] - pts[kk * 2 + 1], ol = Math.hypot(ox, oz) || 1;
            odx = ox / ol; odz = oz / ol;
          } else {
            const tw = net.twoWayNode.get(kn);
            if (!tw) return [nx, nz];
            odx = tw[0] === r ? tw[4] : tw[1];
            odz = tw[0] === r ? tw[5] : tw[2];
          }
          const ex = fwd ? odx : -odx, ez = fwd ? odz : -odz;
          const n2x = -ez, n2z = ex;
          let mx = nx + n2x, mz = nz + n2z; const ml = Math.hypot(mx, mz);
          if (ml < 0.3) return [nx, nz];
          mx /= ml; mz /= ml;
          const sc = 1 / Math.max(0.55, mx * nx + mz * nz);
          return [mx * sc, mz * sc];
        };
        const mS = mitreN(i, false), mE = mitreN(i + 1, true);
        const ha = net.pointHalf[s + i] + (tun ? 0 : MASK_SIDEWALK_PAD), hb = net.pointHalf[s + i + 1] + (tun ? 0 : MASK_SIDEWALK_PAD);
        maskTri(mask, x0, z0, ax - mS[0] * ha, az - mS[1] * ha, ax + mS[0] * ha, az + mS[1] * ha, bx + mE[0] * hb, bz + mE[1] * hb);
        maskTri(mask, x0, z0, ax - mS[0] * ha, az - mS[1] * ha, bx + mE[0] * hb, bz + mE[1] * hb, bx - mE[0] * hb, bz - mE[1] * hb);
      }
      for (const jk of net.junctionsByChunk.get(nk) || []) {
        const J = net.junctions.get(jk)!;
        if (J.x < lo - 20 || J.x > hi + 20 || J.z < loz - 20 || J.z > hiz + 20) continue;
        const R = Math.max(0.5, J.radius), N = 20;
        for (let k = 0; k < N; k++) { const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2; maskTri(mask, x0, z0, J.x, J.z, J.x + Math.cos(a0) * R, J.z + Math.sin(a0) * R, J.x + Math.cos(a1) * R, J.z + Math.sin(a1) * R); }
        for (const F of J.fillets) {
          const P = F.poly;
          for (let k = 1; k + 1 < P.length / 2; k++) maskTri(mask, x0, z0, P[0], P[1], P[k * 2], P[k * 2 + 1], P[k * 2 + 2], P[k * 2 + 3]);
          const A = F.arc;
          for (let k = 0; k + 2 < A.length; k += 2) {
            const ax2 = A[k], az2 = A[k + 1], bx2 = A[k + 2], bz2 = A[k + 3];
            const ex = bx2 - ax2, ez = bz2 - az2, el = Math.hypot(ex, ez) || 1;
            const nxw = ez / el, nzw = -ex / el;
            const sgn = ((P[0] - ax2) * nxw + (P[1] - az2) * nzw) > 0 ? -1 : 1;
            const dxo = sgn * nxw, dzo = sgn * nzw;
            maskTri(mask, x0, z0, ax2, az2, bx2, bz2, bx2 + dxo * MASK_SIDEWALK_PAD, bz2 + dzo * MASK_SIDEWALK_PAD);
            maskTri(mask, x0, z0, ax2, az2, bx2 + dxo * MASK_SIDEWALK_PAD, bz2 + dzo * MASK_SIDEWALK_PAD, ax2 + dxo * MASK_SIDEWALK_PAD, az2 + dzo * MASK_SIDEWALK_PAD);
          }
        }
      }
    }
  }
  yield;
  return out;
}

function parkAt(w: WorldData, x: number, z: number): boolean {
  for (const p of w.parks) {
    if (x < p.bb[0] || x > p.bb[2] || z < p.bb[1] || z > p.bb[3]) continue;
    if (pointInRing(x, z, p.rings[0])) return true;
  }
  return false;
}
export { parkAt };
