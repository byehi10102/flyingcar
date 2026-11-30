import { WorldData, demAt, signedCoast, landAt, pointInRing } from './data';
import { GBuf } from './buf';

export const CHUNK = 512, WX0 = -5632, WZ0 = -14336, CNX = 27, CNZ = 45;
export const chunkKey = (cx: number, cz: number) => cz * 64 + cx;
export const chunkCoord = (x: number, z: number): [number, number] => [Math.floor((x - WX0) / CHUNK), Math.floor((z - WZ0) / CHUNK)];

export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nkey = (x: number, z: number) => (Math.round(x * 10) + 100000) * 400000 + (Math.round(z * 10) + 200000);
const SIDEWALK = 0.15;

export interface JEnd { way: number; k: number; dir: number; dx: number; dz: number; half: number; ang: number; trimPos: number; trimNeg: number }
export interface JFillet { poly: number[]; arc: number[]; cx: number; cz: number; r: number; noFurn: boolean }
export interface Junction { x: number; z: number; ends: JEnd[]; fillets: JFillet[]; radius: number; cross: number; minCls: number; isMerge: boolean }

export const BIG: { re: RegExp; C: number; ramp: number; susp: boolean; zMax?: number }[] = [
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
    case 0: case 2: w = (lanes || (oneway ? 3 : 6)) * 3.6 + 2.6; if (!oneway && lanes === 0) w = 15; break;
    case 1: w = lanes > 1 ? lanes * 3.4 + 2 : 6.6; break;
    case 3: w = oneway ? (lanes ? lanes * 3.2 + 2.8 : 13.5) : (lanes ? Math.max(lanes, 2) * 3.1 + 4 : 15.5); break;
    case 4: w = oneway ? (lanes ? lanes * 3.1 + 2.4 : 11.5) : (lanes ? Math.max(lanes, 2) * 3.0 + 4 : 13.5); break;
    case 5: w = oneway ? 10 : 12.5; break;
    case 6: w = oneway ? 8.8 : 10.4; break;
    case 7: w = 5.4; break;
    case 8: w = 4.8; break;
    case 9: w = 2.8; break;
    case 10: w = 2.4; break;
    default: w = 2;
  }
  return Math.max(3.2, Math.min(27, w));
}

export interface SegRef { way: number; i: number }

const splitWorlds = new WeakSet<WorldData>();

/**
 * Restore shared junction vertices where two at-grade surface streets cross or meet
 * without a shared node due to per-way polyline simplification in `manhattan.bin`.
 * Touches only surface vehicular ways (cls 2..7, layer 0, non-bridge, non-tunnel).
 */
function splitMissingCrossings(w: WorldData) {
  if (splitWorlds.has(w)) return;
  splitWorlds.add(w);

  const eligible = (r: number) => {
    const cls = w.rCls[r], fl = w.rFlags[r];
    return cls >= 2 && cls <= 7 && (fl & 12) === 0 && w.rLayer[r] === 0 && w.rN[r] >= 2;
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

  const splits = new Map<number, { t: number; x: number; z: number }[]>();
  const addSplit = (pk: number, t: number, x: number, z: number) => {
    let a = splits.get(pk); if (!a) splits.set(pk, (a = []));
    a.push({ t, x, z });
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
          if (Math.abs(denom) <= 0.14 * LA * LB) continue;
          const u = ((b0x - a0x) * dbz - (b0z - a0z) * dbx) / denom;
          const v = ((b0x - a0x) * daz - (b0z - a0z) * dax) / denom;
          if (u <= 0.001 || u >= 0.999 || v <= 0.001 || v >= 0.999) continue;
          let ix = a0x + u * dax, iz = a0z + u * daz;
          const splitA = u * LA > 0.65 && (1 - u) * LA > 0.65;
          const splitB = v * LB > 0.65 && (1 - v) * LB > 0.65;
          if (!splitA && !splitB) continue;
          if (!splitA) { ix = u < 0.5 ? a0x : a1x; iz = u < 0.5 ? a0z : a1z; }
          else if (!splitB) { ix = v < 0.5 ? b0x : b1x; iz = v < 0.5 ? b0z : b1z; }
          if (splitA) addSplit(pkA, u, ix, iz);
          if (splitB) addSplit(pkB, v, ix, iz);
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
        if (t * LB <= 1.1 || (1 - t) * LB <= 1.1) continue;
        const qx = b0x + t * dbx, qz = b0z + t * dbz;
        const dist = Math.hypot(px - qx, pz - qz);
        if (dist > 1.65) continue;
        if (dist <= 0.35) {
          addSplit(pkB, t, px, pz);
        } else if (!snappedNodes.has(nk)) {
          snappedNodes.add(nk);
          for (const vIdx of byNode.get(nk) || []) {
            pts[vIdx * 2] = qx;
            pts[vIdx * 2 + 1] = qz;
          }
          addSplit(pkB, t, qx, qz);
        }
      }
    }
  }

  if (splits.size === 0) return;

  const newPts: number[] = [];
  const newStart = new Uint32Array(w.nR);
  const newN = new Uint16Array(w.nR);
  for (let r = 0; r < w.nR; r++) {
    const s = w.rStart[r], n = w.rN[r];
    newStart[r] = newPts.length >> 1;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
      newPts.push(ax, az);
      count++;
      if (i + 1 < n) {
        const sp = splits.get(r * 65536 + i);
        if (sp && sp.length > 0) {
          sp.sort((a, b) => a.t - b.t);
          const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
          let lx = ax, lz = az;
          for (const p of sp) {
            if (Math.hypot(p.x - lx, p.z - lz) < 0.45 || Math.hypot(p.x - bx, p.z - bz) < 0.45) continue;
            newPts.push(p.x, p.z);
            lx = p.x; lz = p.z;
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

  constructor(w: WorldData) {
    splitMissingCrossings(w);
    this.w = w;
    const nR = w.nR;
    this.width = new Float32Array(nR); this.half = new Float32Array(nR);
    this.y = new Float32Array(w.rPts.length / 2); this.arc = new Float32Array(w.rPts.length / 2);
    this.bridgeBig = new Int8Array(nR).fill(-1);
    this.carved = new Uint8Array(nR); this.tunnelDepth = new Float32Array(w.rPts.length / 2); this.lidWays = new Uint8Array(nR);
    const present = new Map<number, number>();
    const pts = w.rPts;
    const bridgeAdj = new Map<number, { nk: number; len: number }[]>();
    for (let r = 0; r < nR; r++) {
      const cls = w.rCls[r], fl = w.rFlags[r];
      this.width[r] = carriageWidth(cls, fl, w.rLanes[r], w.rWidthTag[r]); this.half[r] = this.width[r] / 2;
      const s = w.rStart[r], n = w.rN[r];
      let a = 0;
      for (let k = 0; k < n; k++) { if (k > 0) a += Math.hypot(pts[(s + k) * 2] - pts[(s + k - 1) * 2], pts[(s + k) * 2 + 1] - pts[(s + k - 1) * 2 + 1]); this.arc[s + k] = a; }
      const bridge = (fl & 4) !== 0, tunnel = (fl & 8) !== 0;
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
      const bridge = (fl & 4) !== 0, tunnel = (fl & 8) !== 0;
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
          const depth = 5.0;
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
        const dy0 = t0 ? t0.y - this.y[s] : 0, dy1 = t1 ? t1.y - this.y[s + n - 1] : 0;
        if (Math.abs(dy0) < 0.02 && Math.abs(dy1) < 0.02) continue;
        const bL = Math.max(30, Math.min(120, tot));
        for (let k = 0; k < n; k++) {
          const ak = this.arc[s + k];
          this.y[s + k] += dy0 * (1 - smooth(0, bL, ak)) + dy1 * (1 - smooth(0, bL, tot - ak));
        }
      }
    }
    this.buildJunctions();
    this.indexSegments();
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
      if (!this.carved[r] || (w.rFlags[r] & 8)) continue;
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
      if (list.length === 4) {
        const r0 = Math.floor(list[0] / 65536), k0 = list[0] % 65536, d0 = list[1];
        const r1 = Math.floor(list[2] / 65536), k1 = list[2] % 65536, d1 = list[3];
        if (r0 !== r1 && this.carved[r0] && this.carved[r1] && Math.abs(this.half[r0] - this.half[r1]) < 0.35) {
          const x = pts[(w.rStart[r0] + k0) * 2], z = pts[(w.rStart[r0] + k0) * 2 + 1];
          const nx0 = pts[(w.rStart[r0] + k0 + d0) * 2] - x, nz0 = pts[(w.rStart[r0] + k0 + d0) * 2 + 1] - z;
          const nx1 = pts[(w.rStart[r1] + k1 + d1) * 2] - x, nz1 = pts[(w.rStart[r1] + k1 + d1) * 2 + 1] - z;
          const L0 = Math.hypot(nx0, nz0), L1 = Math.hypot(nx1, nz1);
          if (L0 > 0.05 && L1 > 0.05 && (nx0 * nx1 + nz0 * nz1) / (L0 * L1) < -0.7) {
            this.twoWayNode.set(key, [r0, nx0 / L0, nz0 / L0, r1, nx1 / L1, nz1 / L1]);
          }
        }
        return;
      }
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
        ends.push({ way: r, k, dir, dx: dx / L, dz: dz / L, half: this.half[r], ang: Math.atan2(dz, dx), trimPos: 0, trimNeg: 0 });
        maxHalf = Math.max(maxHalf, this.half[r]);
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
      for (let i = 0; i < m; i++) {
        const A = ends[i], B = ends[(i + 1) % m];
        let D = B.ang - A.ang; if (D <= 0) D += Math.PI * 2;
        if (D >= 2.88 || D < 0.1) continue;
        const nAx = -A.dz, nAz = A.dx, nBx = -B.dz, nBz = B.dx;
        const rx = -(nAx * A.half + nBx * B.half), rz = -(nAz * A.half + nBz * B.half);
        const det = -(A.dx * B.dz - A.dz * B.dx);
        if (Math.abs(det) < 0.08) continue;
        let sA = (rx * -B.dz - -B.dx * rz) / det, sB = (A.dx * rz - A.dz * rx) / det;
        sA = Math.max(0, Math.min(45, sA)); sB = Math.max(0, Math.min(45, sB));
        let tA = sA, tB = sB;
        const noFurn = isMerge || w.rCls[A.way] <= 1 || w.rCls[B.way] <= 1;
        if (D >= 0.96 && D <= 2.18) {
          const r = Math.min(6, 3.4 + 0.1 * Math.max(A.half, B.half));
          const t = r / Math.tan(D / 2);
          tA = sA + t; tB = sB + t;
          const Px = x + A.dx * sA + nAx * A.half, Pz = z + A.dz * sA + nAz * A.half;
          const T1x = Px + A.dx * t, T1z = Pz + A.dz * t, T2x = Px + B.dx * t, T2z = Pz + B.dz * t;
          let bx = A.dx + B.dx, bz = A.dz + B.dz; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
          const cd = r / Math.sin(D / 2);
          const Cx = Px + bx * cd, Cz = Pz + bz * cd;
          let a1 = Math.atan2(T1z - Cz, T1x - Cx), a2 = Math.atan2(T2z - Cz, T2x - Cx);
          let da = a2 - a1; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          const arc: number[] = [];
          const seg = 7;
          for (let s = 0; s <= seg; s++) { const a = a1 + (da * s) / seg; arc.push(Cx + Math.cos(a) * r, Cz + Math.sin(a) * r); }
          fillets.push({ poly: [Px, Pz, ...arc], arc, cx: Cx, cz: Cz, r, noFurn });
        }
        A.trimPos = Math.max(A.trimPos, tA); B.trimNeg = Math.max(B.trimNeg, tB);
      }
      for (const e of ends) cross = Math.max(cross, e.half);
      const J: Junction = { x, z, ends, fillets, radius: maxHalf, cross, minCls, isMerge };
      this.junctions.set(key, J);
      const ck = chunkKey(...chunkCoord(x, z));
      let cl = this.junctionsByChunk.get(ck);
      if (!cl) this.junctionsByChunk.set(ck, (cl = []));
      cl.push(key);
    });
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
    let best = -1e9, bestRoad = -1, bestSeg = -1;
    const terrain = demAt(w, x, z);
    if (q) {
      for (const p of q) {
        const r = Math.floor(p / 65536), i = p % 65536;
        if (w.rCls[r] > 7 && !(w.rFlags[r] & 4)) continue;
        const s = w.rStart[r];
        const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
        if (d > this.half[r] + 0.35) continue;
        const fl = w.rFlags[r];
        const y = (fl & 12) ? this.y[s + i] + (this.y[s + i + 1] - this.y[s + i]) * t + 0.02 : terrain + 0.022;
        if (y <= py + above && y > best) { best = y; bestRoad = r; bestSeg = i; }
      }
    }
    if (best <= -1e8) {
      const [cx, cz] = chunkCoord(x, z);
      const jl = this.junctionsByChunk.get(chunkKey(cx, cz));
      if (jl) {
        for (const jk of jl) {
          const J = this.junctions.get(jk);
          if (!J || Math.hypot(x - J.x, z - J.z) > J.radius + 1.2) continue;
          const y = terrain + 0.022;
          if (y <= py + above && y > best) {
            best = y;
            bestRoad = J.ends[0]?.way ?? 0;
            bestSeg = 0;
          }
        }
      }
    }
    if (best > -1e8) return { y: best, road: bestRoad, seg: bestSeg };
    return { y: landAt(w, x, z) ? terrain + SIDEWALK : -0.4, road: -1, seg: -1 };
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
const CONC: [number, number, number] = [0.36, 0.355, 0.34];

/** quad strip along a straight segment piece at lateral offset (right-hand positive) */
function strip(G: GBuf, ax: number, az: number, dx: number, dz: number, s0: number, s1: number, off: number, wid: number, y0: number, y1: number, c: [number, number, number]) {
  const nx = -dz, nz = dx, hw = wid / 2;
  const x0 = ax + dx * s0 + nx * off, z0 = az + dz * s0 + nz * off, x1 = ax + dx * s1 + nx * off, z1 = az + dz * s1 + nz * off;
  const a = G.vert(x0 - nx * hw, y0, z0 - nz * hw, 0, 1, 0, c[0], c[1], c[2]);
  const b = G.vert(x0 + nx * hw, y0, z0 + nz * hw, 0, 1, 0, c[0], c[1], c[2]);
  const cc = G.vert(x1 + nx * hw, y1, z1 + nz * hw, 0, 1, 0, c[0], c[1], c[2]);
  const d = G.vert(x1 - nx * hw, y1, z1 - nz * hw, 0, 1, 0, c[0], c[1], c[2]);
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

  const groundY = (x: number, z: number) => demAt(w, x, z);
  const terrainInfo = (px: number, pz: number): { minY: number; landSurfY: number } => {
    const st = 8;
    const fx = (px - WX0) / st, fz = (pz - WZ0) / st;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const gx0 = WX0 + ix * st, gz0 = WZ0 + iz * st;
    const h00 = demAt(w, gx0, gz0) + SIDEWALK, h10 = demAt(w, gx0 + st, gz0) + SIDEWALK;
    const h01 = demAt(w, gx0, gz0 + st) + SIDEWALK, h11 = demAt(w, gx0 + st, gz0 + st) + SIDEWALK;
    const l00 = landAt(w, gx0, gz0), l10 = landAt(w, gx0 + st, gz0);
    const l01 = landAt(w, gx0, gz0 + st), l11 = landAt(w, gx0 + st, gz0 + st);
    const y00 = l00 ? h00 : -4.0, y10 = l10 ? h10 : -4.0;
    const y01 = l01 ? h01 : -4.0, y11 = l11 ? h11 : -4.0;
    const bilin = (y00 * (1 - tx) + y10 * tx) * (1 - tz) + (y01 * (1 - tx) + y11 * tx) * tz;
    const landBilin = (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
    return { minY: Math.min(bilin, y00, y10, y01, y11), landSurfY: (l00 && l10 && l01 && l11) ? bilin : landBilin };
  };
  const overlapsOtherRoad = (px: number, pz: number, py: number, selfWay: number, pad = 0.08): boolean => {
    const gx0 = Math.floor(px / 24), gz0 = Math.floor(pz / 24);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
      if (!q) continue;
      for (const pk of q) {
        const r2 = Math.floor(pk / 65536), i2 = pk % 65536;
        if (r2 === selfWay || w.rCls[r2] > 7) continue;
        const fl2 = w.rFlags[r2], s2 = w.rStart[r2], n2 = w.rN[r2];
        if ((fl2 & 8) && (net.tunnelDepth[s2 + i2] + net.tunnelDepth[s2 + i2 + 1]) * 0.5 >= 4.2) continue;
        const ax2 = pts[(s2 + i2) * 2], az2 = pts[(s2 + i2) * 2 + 1];
        const dx2 = pts[(s2 + i2 + 1) * 2] - ax2, dz2 = pts[(s2 + i2 + 1) * 2 + 1] - az2;
        const L2 = dx2 * dx2 + dz2 * dz2 || 1;
        const rawT = ((px - ax2) * dx2 + (pz - az2) * dz2) / L2;
        if (rawT < 0 && i2 === 0 && net.twoWayNode.has(nkey(ax2, az2)) && -rawT * Math.sqrt(L2) > 0.35) continue;
        if (rawT > 1 && i2 === n2 - 2 && net.twoWayNode.has(nkey(ax2 + dx2, az2 + dz2)) && (rawT - 1) * Math.sqrt(L2) > 0.35) continue;
        const t2 = Math.max(0, Math.min(1, rawT));
        const qx = ax2 + t2 * dx2, qz = az2 + t2 * dz2;
        if (Math.hypot(px - qx, pz - qz) >= net.half[r2] - pad) continue;
        const y2 = (fl2 & 12) ? net.y[s2 + i2] + (net.y[s2 + i2 + 1] - net.y[s2 + i2]) * t2 : groundY(qx, qz);
        if (Math.abs(py - y2) < 2.2) return true;
      }
    }
    return false;
  };

  for (const p of list) {
    if (++counter % 160 === 0) yield;
    const r = Math.floor(p / 65536), i = p % 65536;
    const cls = w.rCls[r], fl = w.rFlags[r];
    const s = w.rStart[r], n = w.rN[r];
    const bridge = (fl & 4) !== 0, tunnel = (fl & 8) !== 0;
    const half = net.half[r];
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
    const steps = Math.max(1, Math.ceil(L / (near ? 9 : 40)));
    const baseCol = ASPH[cls] ?? 0.12;
    const drop = bridge ? 0 : FAR_DROP;
    const bump = near ? (8 - Math.min(cls, 8)) * 0.0012 : 0;
    const yAt = (t: number, x: number, z: number) => (bridge || tunnel ? yA + (yB - yA) * t : groundY(x, z)) + drop + bump;
    const isBridgeDeck = bridge;
    const asphaltCol: [number, number, number] = cls >= 8 ? [baseCol, baseCol * 0.97, baseCol * 0.92] : [baseCol, baseCol, baseCol * 1.03];
    // ----- ribbon
    let prevL = -1, prevR = -1;
    const rowPts: { lx: number; lz: number; rx: number; rz: number; y: number; x: number; z: number; ox: number; oz: number }[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const ox = mS[0] + (mE[0] - mS[0]) * t, oz = mS[1] + (mE[1] - mS[1]) * t;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const y = yAt(t, x, z);
      const lx = x - ox * half, lz = z - oz * half, rx = x + ox * half, rz = z + oz * half;
      rowPts.push({ lx, lz, rx, rz, y, x, z, ox, oz });
      const lv = road.vert(lx, y, lz, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
      const rv = road.vert(rx, y, rz, 0, 1, 0, asphaltCol[0], asphaltCol[1], asphaltCol[2]);
      if (k > 0) { road.tri(prevL, prevR, rv); road.tri(prevL, rv, lv); }
      prevL = lv; prevR = rv;
    }
    if (mask && net.carved[r]) {
      const mHalf = tunnel ? half : Math.max(0.5, half - 0.12);
      for (let k = 0; k < steps; k++) {
        const a = rowPts[k], b = rowPts[k + 1];
        const alx = a.x - a.ox * mHalf, alz = a.z - a.oz * mHalf, arx = a.x + a.ox * mHalf, arz = a.z + a.oz * mHalf;
        const blx = b.x - b.ox * mHalf, blz = b.z - b.oz * mHalf, brx = b.x + b.ox * mHalf, brz = b.z + b.oz * mHalf;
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
    // Watertight edge foundation skirt + curb-cut/sidewalk seal along every carved non-bridge road
    if (!bridge && net.carved[r]) {
      const APRON = 0.85;
      for (const sgn of [1, -1]) {
        for (let k = 0; k < steps; k++) {
          const a = rowPts[k], b = rowPts[k + 1];
          const axE = sgn > 0 ? a.rx : a.lx, azE = sgn > 0 ? a.rz : a.lz;
          const bxE = sgn > 0 ? b.rx : b.lx, bzE = sgn > 0 ? b.rz : b.lz;
          const al = Math.hypot(a.ox, a.oz) || 1, bl = Math.hypot(b.ox, b.oz) || 1;
          const aox = (a.ox * sgn) / al, aoz = (a.oz * sgn) / al;
          const box = (b.ox * sgn) / bl, boz = (b.oz * sgn) / bl;
          const axO = axE + aox * APRON, azO = azE + aoz * APRON;
          const bxO = bxE + box * APRON, bzO = bzE + boz * APRON;
          const tAInf = terrainInfo(axE, azE), tBInf = terrainInfo(bxE, bzE);
          const yBotA = Math.min(a.y, tAInf.minY) - 1.5, yBotB = Math.min(b.y, tBInf.minY) - 1.5;
          // Vertical foundation skirt under road edge (seals any terrain/curb offset)
          const s0 = curbs.vert(axE, yBotA, azE, -aox, 0, -aoz, CONC[0] * 0.78, CONC[1] * 0.78, CONC[2] * 0.78);
          const s1 = curbs.vert(bxE, yBotB, bzE, -box, 0, -boz, CONC[0] * 0.78, CONC[1] * 0.78, CONC[2] * 0.78);
          const s2 = curbs.vert(bxE, b.y + 0.002, bzE, -box, 0, -boz, CONC[0] * 0.85, CONC[1] * 0.85, CONC[2] * 0.85);
          const s3 = curbs.vert(axE, a.y + 0.002, azE, -aox, 0, -aoz, CONC[0] * 0.85, CONC[1] * 0.85, CONC[2] * 0.85);
          curbs.tri(s0, s2, s1); curbs.tri(s0, s3, s2);
          if (!tunnel) {
            const mx = (axO + bxO) * 0.5, mz = (azO + bzO) * 0.5, my = (a.y + b.y) * 0.5;
            const inInter = overlapsOtherRoad(mx, mz, my, r, 0.05);
            const yaO = inInter ? Math.min(a.y, groundY(axO, azO)) - 0.015 : terrainInfo(axO, azO).landSurfY - 0.002;
            const ybO = inInter ? Math.min(b.y, groundY(bxO, bzO)) - 0.015 : terrainInfo(bxO, bzO).landSurfY - 0.002;
            const ac: [number, number, number] = inInter ? asphaltCol : [CONC[0] * 0.95, CONC[1] * 0.95, CONC[2] * 0.95];
            const p0 = curbs.vert(axE, a.y - 0.005, azE, 0, 1, 0, ac[0], ac[1], ac[2]);
            const p1 = curbs.vert(bxE, b.y - 0.005, bzE, 0, 1, 0, ac[0], ac[1], ac[2]);
            const p2 = curbs.vert(bxO, ybO, bzO, 0, 1, 0, ac[0], ac[1], ac[2]);
            const p3 = curbs.vert(axO, yaO, azO, 0, 1, 0, ac[0], ac[1], ac[2]);
            curbs.tri(p0, p2, p1); curbs.tri(p0, p3, p2);
          }
        }
      }
    }
    // curb / barrier trims at junctions
    let trimRS = 0, trimLS = 0, trimRE = 0, trimLE = 0;
    let crossS = 0, crossE = 0, hasCrossS = false, hasCrossE = false;
    if (!bridge && cls <= 7) {
      const jS = net.junctions.get(nkey(ax, az)), jE = net.junctions.get(nkey(bx, bz));
      if (jS) { const e = jS.ends.find((q) => q.way === r && q.k === i && q.dir === 1); if (e) { trimRS = e.trimPos; trimLS = e.trimNeg; crossS = Math.max(e.trimPos, e.trimNeg) + 0.8; hasCrossS = !jS.isMerge && cls >= 2; } }
      if (jE) { const e = jE.ends.find((q) => q.way === r && q.k === i + 1 && q.dir === -1); if (e) { trimRE = e.trimNeg; trimLE = e.trimPos; crossE = Math.max(e.trimPos, e.trimNeg) + 0.8; hasCrossE = !jE.isMerge && cls >= 2; } }
    }
    const barrierH = cls <= 2 || bridge ? 0.85 : 0;
    // --- curbs / barriers along both edges (suppressed where merging into an overlapping carriageway)
    const wallSide = (sgn: number, tA: number, tB: number) => {
      const sA = Math.min(tA, L * 0.45), sB = Math.min(tB, L * 0.45);
      const len = L - sA - sB;
      if (len < 0.3) return;
      const m = Math.max(1, Math.ceil(len / 4));
      let pa: number[] | null = null;
      for (let k = 0; k <= m; k++) {
        const t = (sA + (len * k) / m) / L;
        const o0 = mS[0] + (mE[0] - mS[0]) * t, o1 = mS[1] + (mE[1] - mS[1]) * t;
        const cxPt = ax + (bx - ax) * t, czPt = az + (bz - az) * t;
        const x = cxPt + o0 * half * sgn, z = czPt + o1 * half * sgn;
        const yRoad = bridge || tunnel ? yA + (yB - yA) * t : groundY(cxPt, czPt);
        const yr = bridge || tunnel ? yRoad : groundY(x, z);
        const tInf = bridge ? null : terrainInfo(x, z);
        const yBot = bridge ? yr - 0.08 : Math.min(yRoad, yr, tInf!.minY) - 1.5;
        const yt = bridge
          ? yr + barrierH
          : tunnel
            ? Math.max(yr + SIDEWALK, tInf!.landSurfY)
            : Math.max(yRoad + SIDEWALK, yr + SIDEWALK, tInf!.landSurfY) + barrierH;
        const outx = o0 * sgn, outz = o1 * sgn;
        const ol = Math.hypot(outx, outz) || 1;
        const cur = [x, z, yBot, yt, outx / ol, outz / ol, yr];
        if (pa && !overlapsOtherRoad((pa[0] + cur[0]) * 0.5, (pa[1] + cur[1]) * 0.5, (pa[6] + cur[6]) * 0.5, r, 0.12)) {
          const col: [number, number, number] = bridge || cls <= 2 ? [0.4, 0.4, 0.39] : CONC;
          const nxw = -cur[4], nzw = -cur[5]; // wall faces the road
          if (near && barrierH > 0) {
            out.barriers.push(pa[0], pa[1], pa[6], pa[3], cur[0], cur[1], cur[6], cur[3], nxw, nzw);
          }
          const v0 = curbs.vert(pa[0], pa[2], pa[1], nxw, 0, nzw, col[0] * 0.9, col[1] * 0.9, col[2] * 0.9);
          const v1 = curbs.vert(cur[0], cur[2], cur[1], nxw, 0, nzw, col[0] * 0.9, col[1] * 0.9, col[2] * 0.9);
          const v2 = curbs.vert(cur[0], cur[3], cur[1], nxw, 0, nzw, col[0] * 0.9, col[1] * 0.9, col[2] * 0.9);
          const v3 = curbs.vert(pa[0], pa[3], pa[1], nxw, 0, nzw, col[0] * 0.9, col[1] * 0.9, col[2] * 0.9);
          if (sgn > 0) { curbs.tri(v0, v2, v1); curbs.tri(v0, v3, v2); } else { curbs.tri(v0, v1, v2); curbs.tri(v0, v2, v3); }
          // top strip (overlaps road mask edge completely) + outer retaining skirt
          const tw = bridge || cls <= 2 ? 0.45 : 0.95;
          const inOff = -0.03;
          const ox0 = pa[0] + pa[4] * tw, oz0 = pa[1] + pa[5] * tw;
          const ox1 = cur[0] + cur[4] * tw, oz1 = cur[1] + cur[5] * tw;
          const oy0 = bridge ? pa[3] + 0.005 : Math.max(pa[3], terrainInfo(ox0, oz0).landSurfY) + 0.008;
          const oy1 = bridge ? cur[3] + 0.005 : Math.max(cur[3], terrainInfo(ox1, oz1).landSurfY) + 0.008;
          const t0 = curbs.vert(pa[0] + pa[4] * inOff, pa[3] + 0.005, pa[1] + pa[5] * inOff, 0, 1, 0, col[0] * 1.15, col[1] * 1.15, col[2] * 1.15);
          const t1 = curbs.vert(cur[0] + cur[4] * inOff, cur[3] + 0.005, cur[1] + cur[5] * inOff, 0, 1, 0, col[0] * 1.15, col[1] * 1.15, col[2] * 1.15);
          const t2 = curbs.vert(ox1, oy1, oz1, 0, 1, 0, col[0] * 1.15, col[1] * 1.15, col[2] * 1.15);
          const t3 = curbs.vert(ox0, oy0, oz0, 0, 1, 0, col[0] * 1.15, col[1] * 1.15, col[2] * 1.15);
          if (sgn > 0) { curbs.tri(t0, t3, t2); curbs.tri(t0, t2, t1); } else { curbs.tri(t0, t1, t2); curbs.tri(t0, t2, t3); }
          if (!bridge) {
            const w0 = curbs.vert(ox0, pa[2], oz0, cur[4], 0, cur[5], col[0] * 0.88, col[1] * 0.88, col[2] * 0.88);
            const w1 = curbs.vert(ox1, cur[2], oz1, cur[4], 0, cur[5], col[0] * 0.88, col[1] * 0.88, col[2] * 0.88);
            const w2 = curbs.vert(ox1, oy1, oz1, cur[4], 0, cur[5], col[0] * 0.88, col[1] * 0.88, col[2] * 0.88);
            const w3 = curbs.vert(ox0, oy0, oz0, cur[4], 0, cur[5], col[0] * 0.88, col[1] * 0.88, col[2] * 0.88);
            curbs.tri(w0, w1, w2); curbs.tri(w0, w2, w3);
          }
        }
        pa = cur;
      }
    };
    if (cls <= 7 || bridge) {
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
          const ox = nx * sg * (half + ex), oz = nz * sg * (half + ex);
          const qa = struct.vert(a.x + ox, a.y - th, a.z + oz, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5), qb = struct.vert(b.x + ox, b.y - th, b.z + oz, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5);
          const qc = struct.vert(b.x + ox, b.y, b.z + oz, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5), qd = struct.vert(a.x + ox, a.y, a.z + oz, nx * sg, 0, nz * sg, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5);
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
          const wd = Math.max(1.3, half * 0.55), dp = cls <= 7 ? 2.2 : 1.0;
          struct.box(px, gy - 0.5, pz, dp, py - gy - 1.4 + 0.5, wd * 2, Math.atan2(-nz, nx) + Math.PI / 2 * 0, [0.2, 0.2, 0.21]);
          if (cls <= 7) struct.box(px, py - 1.9, pz, dp + 0.8, 0.5, half * 2 * 0.8, Math.atan2(-nz, nx), [0.16, 0.16, 0.17]);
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
          const ya = groundY(a.x, a.z) + SIDEWALK + 0.03, yb2 = groundY(b.x, b.z) + SIDEWALK + 0.03;
          const wd = 0.8;
          const park = parkAt(w, a.x, a.z);
          const top: [number, number, number] = park ? [0.09, 0.17, 0.05] : [0.36, 0.35, 0.33];
          const ceil: [number, number, number] = [0.3, 0.3, 0.3];
          const t0 = struct.vert(a.lx - nx * wd, ya, a.lz - nz * wd, 0, 1, 0, top[0], top[1], top[2]), t1 = struct.vert(a.rx + nx * wd, ya, a.rz + nz * wd, 0, 1, 0, top[0], top[1], top[2]);
          const t2 = struct.vert(b.rx + nx * wd, yb2, b.rz + nz * wd, 0, 1, 0, top[0], top[1], top[2]), t3 = struct.vert(b.lx - nx * wd, yb2, b.lz - nz * wd, 0, 1, 0, top[0], top[1], top[2]);
          struct.tri(t0, t1, t2); struct.tri(t0, t2, t3);
          const cy1 = a.y + 5.0, cy2 = b.y + 5.0;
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
            const q2 = struct.vert(px1, Math.max(cy2, yb2), pz1, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]), q3 = struct.vert(px0, Math.max(cy1, ya), pz0, -nx * sg, 0, -nz * sg, wc[0], wc[1], wc[2]);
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
    const lanesTag = w.rLanes[r];
    const roadW = net.width[r];
    const mY = (t: number) => (bridge || tunnel ? yA + (yB - yA) * t : 0);
    const yy = (s0: number, x: number, z: number) => (bridge || tunnel ? mY(s0 / L) : groundY(x, z)) + 0.022;
    const zoneS = Math.max(crossS, 0) + (crossS > 0 ? 5.6 : 0), zoneE = Math.max(crossE, 0) + (crossE > 0 ? 5.6 : 0);
    const m0 = Math.min(zoneS, L * 0.5), m1 = L - Math.min(zoneE, L * 0.5);
    const line = (off: number, wid: number, c: [number, number, number], dash?: [number, number]) => {
      if (m1 - m0 < 0.8) return;
      if (!dash) {
        const m = Math.max(1, Math.ceil((m1 - m0) / 10));
        for (let k = 0; k < m; k++) {
          const s0 = m0 + ((m1 - m0) * k) / m, s1 = m0 + ((m1 - m0) * (k + 1)) / m;
          strip(marks, ax, az, dx, dz, s0, s1, off, wid, yy(s0, ax + dx * s0, az + dz * s0), yy(s1, ax + dx * s1, az + dz * s1), c);
        }
      } else {
        const per = dash[0] + dash[1];
        const phase = (net.arc[s + i] % per);
        for (let q = -phase; q < m1; q += per) {
          const s0 = Math.max(m0, q), s1 = Math.min(m1, q + dash[0]);
          if (s1 - s0 < 0.4) continue;
          strip(marks, ax, az, dx, dz, s0, s1, off, wid, yy(s0, ax + dx * s0, az + dz * s0), yy(s1, ax + dx * s1, az + dz * s1), c);
        }
      }
    };
    const hasParking = roadW > 8.5 && cls >= 3 && cls <= 6 && !bridge;
    const travelW = hasParking ? roadW - 4.8 : roadW - (cls <= 2 ? 1.6 : 0.8);
    if (cls <= 6) {
      if (!oneway && roadW >= 6.5) { line(-0.17, 0.12, YELLOW); line(0.17, 0.12, YELLOW); }
      const lanesPerDir = oneway ? (lanesTag > 0 ? lanesTag : Math.max(1, Math.round(travelW / 3.3))) : Math.max(1, Math.round(travelW / 6.6));
      if (cls <= 5) {
        if (oneway && lanesPerDir >= 2) {
          const lw = travelW / lanesPerDir;
          for (let k = 1; k < lanesPerDir; k++) line(-travelW / 2 + k * lw, 0.12, WHITE, [3, 9]);
        } else if (!oneway && lanesPerDir >= 2) {
          const lw = travelW / 2 / lanesPerDir;
          for (let k = 1; k < lanesPerDir; k++) { line(k * lw, 0.12, WHITE, [3, 9]); line(-k * lw, 0.12, WHITE, [3, 9]); }
        }
      }
      if (hasParking && cls <= 5) { line(travelW / 2, 0.11, WHITE); line(-travelW / 2, 0.11, WHITE); }
      if (cls <= 2 || (cls === 1)) { line(roadW / 2 - 0.45, 0.14, WHITE); line(-roadW / 2 + 0.45, 0.14, oneway ? WHITE : YELLOW); }
      // bike lane / bus lane
      if (fl & 16) line(roadW / 2 - 1.0 - 0.75, 1.5, [0.02, 0.27, 0.1]);
      if (fl & 32) { line(roadW / 2 - 1.5 - 0.2, 3.0, [0.52, 0.06, 0.05]); }
      // arrows
      if (oneway && cls >= 3 && L > 38 && lanesPerDir <= 6) {
        const sA = L * 0.5;
        const lw = travelW / lanesPerDir;
        for (let k = 0; k < lanesPerDir; k++) {
          const off = -travelW / 2 + lw * (k + 0.5);
          const ex = ax + dx * sA + nx * off, ez = az + dz * sA + nz * off;
          const ay = yy(sA, ex, ez);
          // shaft
          strip(marks, ax, az, dx, dz, sA - 1.6, sA + 0.6, off, 0.26, ay, ay, WHITE);
          // head
          const hx0 = ax + dx * (sA + 0.6) + nx * off, hz0 = az + dz * (sA + 0.6) + nz * off;
          const hx1 = ax + dx * (sA + 2.0) + nx * off, hz1 = az + dz * (sA + 2.0) + nz * off;
          const a0 = marks.vert(hx0 - nx * 0.6, ay, hz0 - nz * 0.6, 0, 1, 0, WHITE[0], WHITE[1], WHITE[2]);
          const a1 = marks.vert(hx0 + nx * 0.6, ay, hz0 + nz * 0.6, 0, 1, 0, WHITE[0], WHITE[1], WHITE[2]);
          const a2 = marks.vert(hx1, ay, hz1, 0, 1, 0, WHITE[0], WHITE[1], WHITE[2]);
          marks.tri(a0, a1, a2);
        }
      }
    }
    // crosswalks, stop lines, tactile paving at junction mouths
    const mouth = (sPos: number, dirSign: number, nearNode: boolean) => {
      if (!nearNode || L < 14) return;
      // zebra bars across the road
      const sc = dirSign > 0 ? sPos + 1.2 : L - sPos - 1.2;
      const bars = Math.floor(roadW / 1.0);
      const startOff = -((bars - 1) * 1.0) / 2;
      const s0 = dirSign > 0 ? sPos + 0.3 : L - sPos - 3.0, s1 = s0 + 2.7;
      for (let b = 0; b < bars; b++) {
        const off = startOff + b * 1.0;
        strip(marks, ax, az, dx, dz, s0, s1, off, 0.5, yy(s0, ax + dx * s0, az + dz * s0), yy(s1, ax + dx * s1, az + dz * s1), WHITE);
      }
      // stop line on the approach lane side
      if (cls <= 6) {
        const sl = dirSign > 0 ? sPos + 4.4 : L - sPos - 4.4 - 0.5;
        const offc = oneway ? 0 : (dirSign > 0 ? -1 : 1) * roadW * 0.25;
        const wdt = oneway ? travelW : roadW / 2 - 0.4;
        if (oneway || true) strip(marks, ax, az, dx, dz, sl, sl + 0.5, oneway ? 0 : offc, wdt, yy(sl, ax + dx * sl, az + dz * sl), yy(sl, ax + dx * sl, az + dz * sl), WHITE);
      }
      // tactile paving pads (curb ramps) on the sidewalks at each end of the crosswalk
      for (const sg of [1, -1]) {
        const off = sg * (roadW / 2 + 0.55);
        const sx = ax + dx * (s0 + 1.35) + nx * off, sz = az + dz * (s0 + 1.35) + nz * off;
        const yv = groundY(sx, sz) + SIDEWALK + 0.012;
        marks.box(sx, yv - 0.005, sz, 1.0, 0.012, 1.2, Math.atan2(-dz, dx), [0.72, 0.52, 0.02]);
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
        out.manholes.push(ax + dx * sA + nx * off, yy(sA, ax + dx * sA, az + dz * sA) + 0.01, az + dz * sA + nz * off);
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
    const JB = near ? 0.014 : 0;
    const y = groundY(J.x, J.z) + FAR_DROP + JB;
    const col = ASPH[4] ?? 0.12;
    if (near || J.radius > 6) {
      const R = J.radius, N = 16;
      const mR = Math.max(0.5, R - 0.12);
      const c0 = road.vert(J.x, y, J.z, 0, 1, 0, col, col, col * 1.03);
      const ring: number[] = [];
      const ringXYZ: [number, number, number][] = [];
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2;
        const px = J.x + Math.cos(a) * R, pz = J.z + Math.sin(a) * R;
        const py = groundY(px, pz) + FAR_DROP + JB;
        ringXYZ.push([px, py, pz]);
        ring.push(road.vert(px, py, pz, 0, 1, 0, col, col, col * 1.03));
      }
      for (let k = 0; k < N; k++) {
        road.tri(c0, ring[(k + 1) % N], ring[k]);
        if (mask) {
          const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
          maskTri(mask, x0, z0, J.x, J.z, J.x + Math.cos(a0) * mR, J.z + Math.sin(a0) * mR, J.x + Math.cos(a1) * mR, J.z + Math.sin(a1) * mR);
        }
        if (near) {
          // Perimeter vertical foundation skirt around junction disc
          const pA = ringXYZ[k], pB = ringXYZ[(k + 1) % N];
          const s0 = curbs.vert(pA[0], Math.min(pA[1], y) - 1.5, pA[2], 0, 1, 0, CONC[0] * 0.78, CONC[1] * 0.78, CONC[2] * 0.78);
          const s1 = curbs.vert(pB[0], Math.min(pB[1], y) - 1.5, pB[2], 0, 1, 0, CONC[0] * 0.78, CONC[1] * 0.78, CONC[2] * 0.78);
          const s2 = curbs.vert(pB[0], pB[1], pB[2], 0, 1, 0, CONC[0] * 0.85, CONC[1] * 0.85, CONC[2] * 0.85);
          const s3 = curbs.vert(pA[0], pA[1], pA[2], 0, 1, 0, CONC[0] * 0.85, CONC[1] * 0.85, CONC[2] * 0.85);
          curbs.tri(s0, s2, s1); curbs.tri(s0, s3, s2);
        }
      }
    }
    if (!near) continue;
    for (const F of J.fillets) {
      const P = F.poly;
      const base = road.n;
      for (let k = 0; k < P.length; k += 2) road.vert(P[k], groundY(P[k], P[k + 1]) + JB, P[k + 1], 0, 1, 0, col, col, col * 1.03);
      for (let k = 1; k + 1 < P.length / 2; k++) { road.tri(base, base + k + 1, base + k); if (mask) maskTri(mask, x0, z0, P[0], P[1], P[k * 2], P[k * 2 + 1], P[k * 2 + 2], P[k * 2 + 3]); }
      // Perimeter skirt on fillet polygon edges
      const np = P.length / 2;
      for (let k = 0; k < np; k++) {
        const k2 = (k + 1) % np;
        const axF = P[k * 2], azF = P[k * 2 + 1], bxF = P[k2 * 2], bzF = P[k2 * 2 + 1];
        const yaF = groundY(axF, azF) + JB, ybF = groundY(bxF, bzF) + JB;
        const s0 = curbs.vert(axF, Math.min(yaF, y) - 1.5, azF, 0, 1, 0, CONC[0] * 0.78, CONC[1] * 0.78, CONC[2] * 0.78);
        const s1 = curbs.vert(bxF, Math.min(ybF, y) - 1.5, bzF, 0, 1, 0, CONC[0] * 0.78, CONC[1] * 0.78, CONC[2] * 0.78);
        const s2 = curbs.vert(bxF, ybF, bzF, 0, 1, 0, CONC[0] * 0.85, CONC[1] * 0.85, CONC[2] * 0.85);
        const s3 = curbs.vert(axF, yaF, azF, 0, 1, 0, CONC[0] * 0.85, CONC[1] * 0.85, CONC[2] * 0.85);
        curbs.tri(s0, s2, s1); curbs.tri(s0, s3, s2);
      }
      // curb along the arc (watertight vertical base + wide cap + outer retaining wall)
      const A = F.arc;
      for (let k = 0; k + 2 < A.length; k += 2) {
        const ax2 = A[k], az2 = A[k + 1], bx2 = A[k + 2], bz2 = A[k + 3];
        const ya = groundY(ax2, az2), yb = groundY(bx2, bz2);
        if (overlapsOtherRoad((ax2 + bx2) * 0.5, (az2 + bz2) * 0.5, (ya + yb) * 0.5, -1, 0.12)) continue;
        const ex = bx2 - ax2, ez = bz2 - az2, el = Math.hypot(ex, ez) || 1;
        const nxw = ez / el, nzw = -ex / el;
        // outward normal of the fillet wall points towards the sidewalk (away from P): decide by sign vs polygon centre
        const sgn = ((P[0] - ax2) * nxw + (P[1] - az2) * nzw) > 0 ? -1 : 1;
        const tAInf = terrainInfo(ax2, az2), tBInf = terrainInfo(bx2, bz2);
        const yBotA = Math.min(ya, y, tAInf.minY) - 1.5, yBotB = Math.min(yb, y, tBInf.minY) - 1.5;
        const yTopA = Math.max(ya + SIDEWALK, y + SIDEWALK, tAInf.landSurfY);
        const yTopB = Math.max(yb + SIDEWALK, y + SIDEWALK, tBInf.landSurfY);
        const v0 = curbs.vert(ax2, yBotA, az2, nxw * sgn * -1, 0, nzw * sgn * -1, 0.33, 0.33, 0.32), v1 = curbs.vert(bx2, yBotB, bz2, nxw * sgn * -1, 0, nzw * sgn * -1, 0.33, 0.33, 0.32);
        const v2 = curbs.vert(bx2, yTopB, bz2, nxw * sgn * -1, 0, nzw * sgn * -1, 0.33, 0.33, 0.32), v3 = curbs.vert(ax2, yTopA, az2, nxw * sgn * -1, 0, nzw * sgn * -1, 0.33, 0.33, 0.32);
        curbs.tri(v0, v1, v2); curbs.tri(v0, v2, v3);
        const tw = 0.95, inOff = -0.03;
        const dxo = sgn * nxw, dzo = sgn * nzw;
        const oxA = ax2 + dxo * tw, ozA = az2 + dzo * tw;
        const oxB = bx2 + dxo * tw, ozB = bz2 + dzo * tw;
        const oyA = Math.max(yTopA, terrainInfo(oxA, ozA).landSurfY) + 0.008;
        const oyB = Math.max(yTopB, terrainInfo(oxB, ozB).landSurfY) + 0.008;
        const t0 = curbs.vert(ax2 + dxo * inOff, yTopA + 0.005, az2 + dzo * inOff, 0, 1, 0, 0.4, 0.4, 0.39), t1 = curbs.vert(bx2 + dxo * inOff, yTopB + 0.005, bz2 + dzo * inOff, 0, 1, 0, 0.4, 0.4, 0.39);
        const t2 = curbs.vert(oxB, oyB, ozB, 0, 1, 0, 0.4, 0.4, 0.39), t3 = curbs.vert(oxA, oyA, ozA, 0, 1, 0, 0.4, 0.4, 0.39);
        curbs.tri(t0, t2, t1); curbs.tri(t0, t3, t2);
        const w0 = curbs.vert(oxA, yBotA, ozA, dxo, 0, dzo, 0.32, 0.32, 0.31);
        const w1 = curbs.vert(oxB, yBotB, ozB, dxo, 0, dzo, 0.32, 0.32, 0.31);
        const w2 = curbs.vert(oxB, oyB, ozB, dxo, 0, dzo, 0.32, 0.32, 0.31);
        const w3 = curbs.vert(oxA, oyA, ozA, dxo, 0, dzo, 0.32, 0.32, 0.31);
        curbs.tri(w0, w1, w2); curbs.tri(w0, w2, w3);
      }
    }
  }
  yield;
  if (mask) {
    // roads and junctions owned by neighbouring chunks may spill into this chunk's mask
    const lo = x0 - 24, hi = x0 + CHUNK + 24, loz = z0 - 24, hiz = z0 + CHUNK + 24;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue;
      const nk = chunkKey(cx + a, cz + b);
      for (const p of net.segsByChunk.get(nk) || []) {
        const r = Math.floor(p / 65536), i = p % 65536;
        if (!net.carved[r]) continue;
        const s = w.rStart[r], n = w.rN[r];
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
        const h = (w.rFlags[r] & 8) ? net.half[r] : Math.max(0.5, net.half[r] - 0.12);
        maskTri(mask, x0, z0, ax - mS[0] * h, az - mS[1] * h, ax + mS[0] * h, az + mS[1] * h, bx + mE[0] * h, bz + mE[1] * h);
        maskTri(mask, x0, z0, ax - mS[0] * h, az - mS[1] * h, bx + mE[0] * h, bz + mE[1] * h, bx - mE[0] * h, bz - mE[1] * h);
      }
      for (const jk of net.junctionsByChunk.get(nk) || []) {
        const J = net.junctions.get(jk)!;
        if (J.x < lo - 20 || J.x > hi + 20 || J.z < loz - 20 || J.z > hiz + 20) continue;
        const R = Math.max(0.5, J.radius - 0.12), N = 16;
        for (let k = 0; k < N; k++) { const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2; maskTri(mask, x0, z0, J.x, J.z, J.x + Math.cos(a0) * R, J.z + Math.sin(a0) * R, J.x + Math.cos(a1) * R, J.z + Math.sin(a1) * R); }
        for (const F of J.fillets) { const P = F.poly; for (let k = 1; k + 1 < P.length / 2; k++) maskTri(mask, x0, z0, P[0], P[1], P[k * 2], P[k * 2 + 1], P[k * 2 + 2], P[k * 2 + 3]); }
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
