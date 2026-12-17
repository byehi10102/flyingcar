import * as THREE from 'three';
import { WorldData, demAt, landAt, hash2, valueNoise, pointInRing } from './data';
import { RoadNet, CHUNK, WX0, WZ0, chunkKey, chunkCoord, RoadChunkOut, Junction, JEnd, SIDEWALK } from './roads';
import { GBuf } from './buf';
import { makeVertexColorMaterial } from './materials';
import { RoofProps } from './buildings';
import { makeSignalPlan } from './signals';
import { makeSignalLensMaterial } from './signalMaterial';
import type { Collision } from './collision';

type C3 = [number, number, number];

const LAMP_ARM_TIP = 1.45;
const SIGNAL_ARM_LEN = 4.55;

export type PropColliderKind =
  | 'lamp'
  | 'signal'
  | 'tree'
  | 'busstop'
  | 'sign'
  | 'hydrant'
  | 'bollard'
  | 'bench'
  | 'rack'
  | 'basket'
  | 'meter';

export interface PropCollider {
  kind: PropColliderKind;
  x: number;
  y: number;
  z: number;
  rot: number;
  radius: number;
  height: number;
  /** Optional oriented box half-extents (local X along cos(rot),-sin(rot); local Z along sin(rot),cos(rot)) */
  hx?: number;
  hz?: number;
  broken: boolean;
  /** Linked sibling collider (e.g. bus-stop pole + shelter) so breaking one marks both broken */
  peer?: PropCollider;
  mesh: THREE.InstancedMesh | null;
  instanceId: number;
  origMatrix?: Float32Array;
  mesh2?: THREE.InstancedMesh | null;
  instanceId2?: number;
  origMatrix2?: Float32Array;
}

export class PropIndex {
  trees = new Map<number, number[]>();
  furn = new Map<number, number[]>();
  constructor(w: WorldData) {
    for (let i = 0; i < w.trees.length; i += 4) {
      const k = chunkKey(...chunkCoord(w.trees[i], w.trees[i + 1]));
      let a = this.trees.get(k); if (!a) this.trees.set(k, (a = [])); a.push(i);
    }
    for (let i = 0; i < w.furn.length; i += 3) {
      const k = chunkKey(...chunkCoord(w.furn[i + 1], w.furn[i + 2]));
      let a = this.furn.get(k); if (!a) this.furn.set(k, (a = [])); a.push(i);
    }
  }
}

function mat4(x: number, y: number, z: number, rot: number, sx: number, sy: number, sz: number, out: number[]) {
  const c = Math.cos(rot), s = Math.sin(rot);
  out.push(sx * c, 0, -sx * s, 0, 0, sy, 0, 0, sz * s, 0, sz * c, 0, x, y, z, 1);
}

export class PropKit {
  matProp = makeVertexColorMaterial({ roughness: 0.7, metalness: 0.2, emissiveNight: true });
  matSignalLens = makeSignalLensMaterial();
  matLeaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  matTrunk = new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 1 });
  g: Record<string, THREE.BufferGeometry> = {};
  constructor() {
    const mk = (f: (b: GBuf) => void, glow = false) => { const b = new GBuf(); f(b); return b.toGeometry(glow)!; };
    this.g.box = mk((b) => b.box(0, 0, 0, 1, 1, 1, 0, [0.62, 0.62, 0.6]));
    this.g.tank = mk((b) => {
      const wood: C3 = [0.3, 0.21, 0.14];
      for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) b.box(x, 0, z, 0.14, 2.6, 0.14, 0, [0.1, 0.1, 0.1]);
      b.cyl(0, 2.6, 0, 1.7, 1.7, 3.4, 12, wood, true);
      b.cyl(0, 6.0, 0, 1.8, 0.1, 1.3, 12, [0.2, 0.15, 0.1], false);
      for (const yy of [3.3, 4.6, 5.8]) b.cyl(0, yy, 0, 1.76, 1.76, 0.07, 12, [0.08, 0.08, 0.08], false);
    });
    this.g.mast = mk((b) => { b.cyl(0, 0, 0, 0.14, 0.04, 1, 5, [0.5, 0.5, 0.52], false); b.box(0, 0.7, 0, 1.6, 0.04, 0.04, 0, [0.5, 0.5, 0.5]); b.box(0, 0.85, 0, 0.9, 0.04, 0.04, 0.8, [0.5, 0.5, 0.5]); });
    this.g.dish = mk((b) => { b.cyl(0, 0, 0, 0.08, 0.08, 1.0, 5, [0.3, 0.3, 0.3], false); b.sphere(0.2, 1.1, 0, 0.9, 0.35, 0.9, 10, [0.85, 0.85, 0.85], 0, true); });
    this.g.lamp = mk((b) => {
      const dk: C3 = [0.06, 0.08, 0.07];
      b.cyl(0, 0, 0, 0.2, 0.16, 0.38, 8, dk, true);
      b.cyl(0, 0.35, 0, 0.13, 0.08, 7.85, 8, dk, true);
      b.box(0.62, 8.0, 0, 1.3, 0.11, 0.11, 0, dk);
      b.box(1.12, 7.86, 0, 0.76, 0.15, 0.36, 0, [0.35, 0.36, 0.38], 1);
    }, true);
    this.g.signal = mk((b) => {
      // Corner mast-arm traffic signal: vertical pole stands on the far-right sidewalk (0,0,0),
      // horizontal mast arm (+X) reaches out over the roadway lanes at y=5.65m, and signal
      // lenses face -Z directly toward oncoming traffic.
      const dk: C3 = [0.16, 0.17, 0.18];
      const hs: C3 = [0.03, 0.03, 0.035];
      b.cyl(0, 0, 0, 0.21, 0.17, 0.42, 8, dk, true);
      b.cyl(0, 0.38, 0, 0.145, 0.095, 5.75, 8, dk, true);
      // Horizontal mast arm (+X: 0 .. 4.55m at y=5.65m) + gusset brace
      b.box(SIGNAL_ARM_LEN * 0.5, 5.65, 0, SIGNAL_ARM_LEN, 0.13, 0.13, 0, dk);
      b.box(0.75, 5.32, 0, 1.45, 0.07, 0.07, 0, dk);
      for (const hx of [2.45, 4.15]) {
        b.box(hx, 4.62, 0, 0.40, 1.08, 0.32, 0, hs);
        b.cyl(hx, 5.45, 0, 0.035, 0.035, 0.25, 4, dk, false);
      }
      // Sidewalk-pole auxiliary signal head + pedestrian crosswalk box
      b.box(0.18, 3.55, 0, 0.32, 0.86, 0.28, 0, hs);
      b.box(0.08, 2.35, -0.20, 0.34, 0.44, 0.18, 0, [0.05, 0.05, 0.05]);
      b.box(0.08, 2.35, -0.30, 0.24, 0.30, 0.03, 0, [0.9, 0.5, 0.1], 0.6);
    }, true);
    this.g.signalLenses = mk((b) => {
      for (const hx of [2.45, 4.15]) {
        b.box(hx, 5.38, -0.17, 0.24, 0.24, 0.04, 0, [0.92, 0.06, 0.03], 0);
        b.box(hx, 5.08, -0.17, 0.24, 0.24, 0.04, 0, [0.42, 0.32, 0.02], 1);
        b.box(hx, 4.78, -0.17, 0.24, 0.24, 0.04, 0, [0.03, 0.72, 0.22], 2);
      }
      b.box(0.18, 4.16, -0.15, 0.19, 0.19, 0.03, 0, [0.92, 0.06, 0.03], 0);
      b.box(0.18, 3.92, -0.15, 0.19, 0.19, 0.03, 0, [0.42, 0.32, 0.02], 1);
      b.box(0.18, 3.68, -0.15, 0.19, 0.19, 0.03, 0, [0.03, 0.72, 0.22], 2);
    }, true);
    this.g.hydrant = mk((b) => { const r: C3 = [0.6, 0.06, 0.04]; b.cyl(0, 0, 0, 0.14, 0.12, 0.62, 8, r, true); b.cyl(0, 0.62, 0, 0.16, 0.0, 0.14, 8, r, false); b.box(0, 0.38, 0, 0.5, 0.1, 0.1, 0, r); b.box(0, 0.38, 0, 0.1, 0.1, 0.4, 0, r); });
    this.g.bench = mk((b) => { const w: C3 = [0.25, 0.14, 0.07], m: C3 = [0.04, 0.04, 0.04]; b.box(0, 0.44, 0, 1.7, 0.07, 0.5, 0, w); b.box(0, 0.7, -0.22, 1.7, 0.4, 0.06, 0, w); b.box(-0.75, 0, 0, 0.07, 0.44, 0.5, 0, m); b.box(0.75, 0, 0, 0.07, 0.44, 0.5, 0, m); });
    this.g.rack = mk((b) => { const m: C3 = [0.5, 0.5, 0.52]; for (let i = -1; i <= 1; i++) { b.box(i * 0.6, 0.0, 0, 0.04, 0.8, 0.04, 0, m); b.box(i * 0.6, 0.78, 0, 0.04, 0.04, 0.5, 0, m); b.box(i * 0.6, 0.0, 0.5, 0.04, 0.8, 0.04, 0, m); } });
    this.g.basket = mk((b) => { b.cyl(0, 0, 0, 0.3, 0.33, 0.9, 10, [0.1, 0.22, 0.12], false); b.cyl(0, 0.9, 0, 0.33, 0.28, 0.04, 10, [0.05, 0.05, 0.05], true); });
    this.g.busstop = mk((b) => {
      b.cyl(0, 0, 0, 0.05, 0.05, 3.0, 6, [0.4, 0.4, 0.42], false);
      b.box(0, 2.3, 0.04, 0.5, 0.65, 0.04, 0, [0.05, 0.25, 0.7], 0.2);
      // shelter
      b.box(2.4, 0, 0, 0.1, 2.6, 0.1, 0, [0.15, 0.15, 0.16]); b.box(5.2, 0, 0, 0.1, 2.6, 0.1, 0, [0.15, 0.15, 0.16]);
      b.box(3.8, 2.6, 0.2, 3.1, 0.1, 1.7, 0, [0.18, 0.18, 0.2]); b.box(3.8, 0.0, -0.58, 2.9, 2.6, 0.04, 0, [0.14, 0.2, 0.24]);
      b.box(3.8, 0.45, -0.3, 1.8, 0.06, 0.4, 0, [0.2, 0.2, 0.2]);
    });
    this.g.meter = mk((b) => { b.cyl(0, 0, 0, 0.04, 0.04, 1.2, 6, [0.4, 0.4, 0.4], false); b.box(0, 1.2, 0, 0.18, 0.28, 0.14, 0, [0.12, 0.28, 0.16]); });
    this.g.sign = mk((b) => { b.cyl(0, 0, 0, 0.04, 0.04, 3.1, 6, [0.4, 0.4, 0.42], false); b.box(0, 2.75, 0.04, 0.9, 0.22, 0.03, 0, [0.05, 0.35, 0.18]); b.box(0, 2.45, 0.04, 0.85, 0.2, 0.03, 0, [0.05, 0.35, 0.18]); b.box(0, 2.78, 0.07, 0.8, 0.03, 0.01, 0, [0.9, 0.9, 0.9]); b.box(0, 2.48, 0.07, 0.75, 0.03, 0.01, 0, [0.9, 0.9, 0.9]); });
    this.g.manhole = mk((b) => b.cyl(0, 0, 0, 0.46, 0.46, 0.012, 14, [0.15, 0.145, 0.14], true));
    this.g.plaza = mk((b) => {
      b.cyl(0, 0, 0, 1.35, 1.35, 0.12, 20, [0.48, 0.47, 0.43], true);
      b.cyl(0, 0.12, 0, 0.72, 0.72, 0.08, 16, [0.3, 0.46, 0.49], true);
      b.cyl(0, 0.20, 0, 0.10, 0.02, 0.58, 7, [0.54, 0.66, 0.68], false);
    });
    this.g.bollard = mk((b) => b.cyl(0, 0, 0, 0.1, 0.1, 0.9, 8, [0.12, 0.12, 0.13], true));
    // trees
    const canopy = new GBuf();
    canopy.sphere(0, 0, 0, 1, 0.82, 1, 8, [0.9, 0.95, 0.9]);
    canopy.sphere(0.55, -0.22, 0.25, 0.7, 0.6, 0.7, 7, [0.8, 0.88, 0.8]);
    canopy.sphere(-0.45, 0.22, -0.35, 0.72, 0.62, 0.72, 7, [1, 1, 1]);
    canopy.sphere(0.05, 0.12, 0.62, 0.6, 0.5, 0.6, 6, [0.85, 0.92, 0.85]);
    this.g.canopy = canopy.toGeometry()!;
    const canopyLow = new GBuf(); canopyLow.sphere(0, 0, 0, 1, 0.85, 1, 6, [0.9, 0.95, 0.9]); this.g.canopyLow = canopyLow.toGeometry()!;
    const trunk = new GBuf(); trunk.cyl(0, 0, 0, 0.17, 0.1, 1, 6, [1, 1, 1], false); this.g.trunk = trunk.toGeometry()!;
  }

  inst(geo: THREE.BufferGeometry, mat: THREE.Material, m: number[], colors?: number[], shadow = true): THREE.InstancedMesh | null {
    const n = m.length / 16;
    if (n === 0) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    (mesh.instanceMatrix.array as Float32Array).set(m);
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) { mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3); }
    mesh.castShadow = shadow; mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.computeBoundingSphere();
    return mesh;
  }

  roofMeshes(P: RoofProps): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const run = (list: number[], geo: THREE.BufferGeometry, tint: C3, shadow = false) => {
      const m: number[] = [], c: number[] = [];
      for (let i = 0; i < list.length; i += 8) { mat4(list[i], list[i + 1], list[i + 2], list[i + 6], list[i + 3], list[i + 4], list[i + 5], m); const s = list[i + 7]; c.push(tint[0] * s, tint[1] * s, tint[2] * s); }
      const mesh = this.inst(geo, this.matProp, m, c, shadow); if (mesh) out.push(mesh);
    };
    run(P.box, this.g.box, [1, 1, 1], false); run(P.tank, this.g.tank, [1.5, 1.5, 1.5], true); run(P.mast, this.g.mast, [1.2, 1.2, 1.2], false); run(P.dish, this.g.dish, [1, 1, 1], false);
    return out;
  }
}

const LEAF: C3[] = [[0.18, 0.34, 0.1], [0.24, 0.38, 0.11], [0.15, 0.3, 0.1], [0.3, 0.42, 0.12], [0.2, 0.36, 0.14], [0.32, 0.4, 0.1], [0.13, 0.27, 0.09], [0.26, 0.37, 0.18]];

function distToPoly(x: number, z: number, poly: number[]): number {
  let inside = false, bd = 1e9;
  const n = poly.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2], zi = poly[i * 2 + 1], xj = poly[j * 2], zj = poly[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    const dx = xj - xi, dz = zj - zi, L2 = dx * dx + dz * dz || 1;
    let t = ((x - xi) * dx + (z - zi) * dz) / L2; t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - xi - t * dx, z - zi - t * dz);
    if (d < bd) bd = d;
  }
  return inside ? 0 : bd;
}

function inInlandLake(w: WorldData, x: number, z: number): boolean {
  for (const wb of w.water) {
    if (wb.kind !== 0) continue;
    if (x < wb.bb[0] || x > wb.bb[2] || z < wb.bb[1] || z > wb.bb[3]) continue;
    if (pointInRing(x, z, wb.rings[0])) return true;
  }
  return false;
}

/**
 * Exact 0.5m-per-pixel rendered asphalt mask test against `road.mask` (rasterized from
 * all carved road ribbons, mitred bends, junction discs, fillets, and neighbor overhangs).
 */
function isMaskClear(road: RoadChunkOut | null, x0: number, z0: number, x: number, z: number, padMeters: number): boolean {
  if (!road || !road.mask) return true;
  const res = road.maskRes;
  const scale = res / CHUNK;
  const fx = (x - x0) * scale, fz = (z - z0) * scale;
  const rp = padMeters * scale;
  if (fx < rp || fx >= res - rp || fz < rp || fz >= res - rp) return true;
  const i0 = Math.max(0, Math.floor(fx - rp)), i1 = Math.min(res - 1, Math.ceil(fx + rp));
  const j0 = Math.max(0, Math.floor(fz - rp)), j1 = Math.min(res - 1, Math.ceil(fz + rp));
  const r2 = rp * rp;
  const mask = road.mask;
  for (let j = j0; j <= j1; j++) {
    const dz = j + 0.5 - fz;
    const row = j * res;
    for (let i = i0; i <= i1; i++) {
      const dx = i + 0.5 - fx;
      if (dx * dx + dz * dz <= r2 && mask[row + i] > 0) return false;
    }
  }
  return true;
}

interface NearSeg { r: number; cls: number; ax: number; az: number; dx: number; dz: number; L2: number; half: number; ux: number; uz: number; edgeDist: number }

/**
 * Reject center medians, dual-carriageway dividers, slip-lane strips, highway gores,
 * and intersection splitter islands: a valid outer sidewalk must have at least one
 * ~68-deg wide backing cone pointing into a real city block, building, park, or esplanade
 * without crossing any vehicular roadway (cls <= 7) within 16m.
 */
function hasOuterSidewalkBacking(
  w: WorldData, col: Collision | null | undefined,
  x: number, z: number, gy: number, nearSegs: NearSeg[],
): boolean {
  if (nearSegs.length === 0) return true;
  const STEPS = [2.6, 5.2, 8.0, 11.0, 13.8, 16.2];
  const CONE = [-0.60, 0, 0.60];

  for (let m = 0; m < 16; m++) {
    const baseA = (m * Math.PI) / 8;
    let coneOk = true;
    for (let c = 0; c < 3 && coneOk; c++) {
      const a = baseA + CONE[c];
      const ux = Math.cos(a), uz = Math.sin(a);
      for (let si = 0; si < STEPS.length; si++) {
        const s = STEPS[si];
        const sx = x + ux * s, sz = z + uz * s;
        // Reaching a real 3D building block behind the sidewalk confirms genuine outer sidewalk
        if (col && col.nearSolid(sx, sz, 0.25, gy + 2.5)) break;
        if (!landAt(w, sx, sz)) {
          if (si === 0) coneOk = false; // too close to water edge without land backing
          break; // open river/harbor behind a >= 2.6m waterfront promenade
        }
        let hitRoad = false;
        for (let k = 0; k < nearSegs.length; k++) {
          const sg = nearSegs[k];
          let t = ((sx - sg.ax) * sg.dx + (sz - sg.az) * sg.dz) / sg.L2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const ddx = sx - (sg.ax + t * sg.dx), ddz = sz - (sg.az + t * sg.dz);
          const lim = sg.half + 0.85;
          if (ddx * ddx + ddz * ddz < lim * lim) { hitRoad = true; break; }
        }
        if (hitRoad) { coneOk = false; break; }
      }
    }
    if (coneOk) return true;
  }
  return false;
}

/**
 * Exact check that a point (x,z) sits on a genuine outer sidewalk:
 * - on land (outside lakes) and clear of 3D buildings/bridge towers,
 * - clear of rendered asphalt in `road.mask`,
 * - clear of every vehicle road (cls <= 7), pedestrian plaza/park path (cls == 8),
 *   open tunnel portal, and low overhead bridge/ramp deck across a ±48m search window,
 * - clear of every junction disc and asphalt corner fillet (`F.poly`),
 * - when `outerOnly` is true, backed by a real city block/building/park rather than
 *   sandwiched inside a divided-road median, triangle island, or intersection middle.
 */
function isSidewalkClear(
  net: RoadNet, w: WorldData, col: Collision | null | undefined,
  road: RoadChunkOut | null, x0: number, z0: number,
  x: number, z: number, roadPad: number, solidPad = 0.5, propH = 3.5, outerOnly = true,
  allowPedPromenade = false,
): boolean {
  if (!landAt(w, x, z) || inInlandLake(w, x, z)) return false;
  if (!isMaskClear(road, x0, z0, x, z, Math.max(0.35, roadPad - 1.05))) return false;
  const gy = demAt(w, x, z);
  if (col && col.nearSolid(x, z, solidPad, gy + 1.0)) return false;

  const pts = w.rPts;
  const gx0 = Math.floor(x / 24), gz0 = Math.floor(z / 24);
  const nearSegs: NearSeg[] = [];
  const seenSeg = new Set<number>();

  for (let ox = -2; ox <= 2; ox++) for (let oz = -2; oz <= 2; oz++) {
    const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
    if (!q) continue;
    for (const p of q) {
      if (seenSeg.has(p)) continue;
      seenSeg.add(p);
      const r = Math.floor(p / 65536), i = p % 65536;
      const cls = w.rCls[r];
      if (cls > 8) continue;
      const fl = w.rFlags[r], s = w.rStart[r];
      if ((fl & 8) && (net.tunnelDepth[s + i] + net.tunnelDepth[s + i + 1]) * 0.5 >= 4.2) continue;
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
      const dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
      const L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
      const qx = ax + t * dx, qz = az + t * dz;
      const d = Math.hypot(x - qx, z - qz);
      const half = net.halfAt(r, i, t);
      const ux = d > 0.05 ? (qx - x) / d : 0, uz = d > 0.05 ? (qz - z) / d : 0;
      if (fl & 4) {
        const deckY = net.deckAt(r, i, t, qx, qz);
        if (deckY - gy < propH + 3.2) {
          if (d < half + Math.max(1.6, roadPad)) return false;
          if (outerOnly && cls <= 7 && d - half < 17.5) nearSegs.push({ r, cls, ax, az, dx, dz, L2, half, ux, uz, edgeDist: d - half });
        }
      } else {
        if (cls === 8 && allowPedPromenade) continue;
        const pad = cls === 8 ? Math.min(roadPad, 1.45) : roadPad;
        if (d < half + pad) return false;
        if (outerOnly && cls <= 7 && d - half < 17.5) nearSegs.push({ r, cls, ax, az, dx, dz, L2, half, ux, uz, edgeDist: d - half });
      }
    }
  }

  // Direct opposite-street median / splitter-island rejection: if two distinct vehicle streets (cls <= 6)
  // lie on opposite sides within 9.5m and no 3D building stands nearby, this is a median/gore/island.
  if (outerOnly && nearSegs.length >= 2 && !(col && col.nearSolid(x, z, 9.5, gy + 2.5))) {
    for (let a = 0; a < nearSegs.length; a++) {
      const A = nearSegs[a];
      if (A.cls > 6 || A.edgeDist > 9.5) continue;
      for (let b = a + 1; b < nearSegs.length; b++) {
        const B = nearSegs[b];
        if (B.r === A.r || B.cls > 6 || B.edgeDist > 9.5) continue;
        if (A.ux * B.ux + A.uz * B.uz < -0.45) return false;
      }
    }
  }

  const [cx, cz] = chunkCoord(x, z);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const jk of net.junctionsByChunk.get(chunkKey(cx + a, cz + b)) || []) {
      const J = net.junctions.get(jk)!;
      if (Math.hypot(x - J.x, z - J.z) > J.radius + 22 + roadPad) continue;
      if (Math.hypot(x - J.x, z - J.z) < J.radius + roadPad) return false;
      for (const F of J.fillets) {
        if (distToPoly(x, z, F.poly) < roadPad) return false;
      }
    }
  }

  if (outerOnly && !hasOuterSidewalkBacking(w, col, x, z, gy, nearSegs)) return false;
  return true;
}

function nearRoad(net: RoadNet, w: WorldData, x: number, z: number, margin: number): boolean {
  const pts = w.rPts;
  const gx0 = Math.floor(x / 24), gz0 = Math.floor(z / 24);
  for (let ox = -2; ox <= 2; ox++) for (let oz = -2; oz <= 2; oz++) {
    const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
    if (!q) continue;
    for (const p of q) {
      const r = Math.floor(p / 65536), i = p % 65536, s = w.rStart[r];
      if ((w.rFlags[r] & 4) || w.rCls[r] > 8) continue;
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
      const L2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
      if (Math.hypot(x - ax - t * dx, z - az - t * dz) < net.halfAt(r, i, t) + margin) return true;
    }
  }
  return false;
}

interface RoadInfo { dx: number; dz: number; half: number; d: number; nx: number; nz: number; px: number; pz: number; cls: number }

function roadDir(net: RoadNet, w: WorldData, x: number, z: number, preferPrimary = false): RoadInfo | null {
  const pts = w.rPts;
  let best: RoadInfo | null = null, bestScore = 1e9;
  const gx0 = Math.floor(x / 24), gz0 = Math.floor(z / 24);
  for (let ox = -2; ox <= 2; ox++) for (let oz = -2; oz <= 2; oz++) {
    const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
    if (!q) continue;
    for (const p of q) {
      const r = Math.floor(p / 65536), i = p % 65536, s = w.rStart[r];
      const cls = w.rCls[r], fl = w.rFlags[r];
      if ((fl & 4) || cls > 7) continue;
      if ((fl & 8) && (net.tunnelDepth[s + i] + net.tunnelDepth[s + i + 1]) * 0.5 >= 4.2) continue;
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
      const L = Math.hypot(dx, dz) || 1, L2 = L * L;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
      if (d > 42) continue;
      const half = net.halfAt(r, i, t);
      const edgeDist = Math.max(0, d - half);
      const score = preferPrimary ? edgeDist + cls * 0.85 : d;
      if (score < bestScore) {
        bestScore = score;
        best = {
          dx: dx / L, dz: dz / L, half, d, px, pz, cls,
          nx: d > 0.05 ? (x - px) / d : -dz / L,
          nz: d > 0.05 ? (z - pz) / d : dx / L,
        };
      }
    }
  }
  return best;
}

function tooCloseToPlaced(placed: number[], x: number, z: number, minDist: number): boolean {
  if (minDist <= 0) return false;
  const d2 = minDist * minDist;
  for (let i = 0; i < placed.length; i += 2) {
    const dx = placed[i] - x, dz = placed[i + 1] - z;
    if (dx * dx + dz * dz < d2) return true;
  }
  return false;
}

/**
 * Deterministic 2D outer-sidewalk solver: relocates any misplaced street fixture
 * (in an intersection, lane, median, splitter island, or plaza roadway) onto the
 * nearest genuine outer sidewalk backed by a city block, building, or park.
 */
function findSidewalkSpot(
  net: RoadNet, w: WorldData, col: Collision | null | undefined,
  road: RoadChunkOut | null, x0: number, z0: number,
  ox: number, oz: number, prefNx: number, prefNz: number,
  roadPad: number, solidPad: number, propH: number,
  placed: number[], minPoleDist: number,
  extraPlaced?: number[], extraMinDist = 0,
  extraPlaced2?: number[], extraMinDist2 = 0,
): [number, number] | null {
  const ok = (px: number, pz: number, stayInChunk: boolean) => {
    if (stayInChunk && (px < x0 + 2.8 || px > x0 + CHUNK - 2.8 || pz < z0 + 2.8 || pz > z0 + CHUNK - 2.8)) return false;
    if (tooCloseToPlaced(placed, px, pz, minPoleDist)) return false;
    if (extraPlaced && extraMinDist > 0 && tooCloseToPlaced(extraPlaced, px, pz, extraMinDist)) return false;
    if (extraPlaced2 && extraMinDist2 > 0 && tooCloseToPlaced(extraPlaced2, px, pz, extraMinDist2)) return false;
    return isSidewalkClear(net, w, col, road, x0, z0, px, pz, roadPad, solidPad, propH, true);
  };

  for (const stayInChunk of [true, false]) {
    if (ok(ox, oz, stayInChunk)) return [ox, oz];

    const pl = Math.hypot(prefNx, prefNz);
    if (pl > 0.1) {
      const ux = prefNx / pl, uz = prefNz / pl;
      for (let s = 1.0; s <= 32; s += 1.1) {
        if (ok(ox + ux * s, oz + uz * s, stayInChunk)) return [ox + ux * s, oz + uz * s];
      }
      for (let s = 2.0; s <= 32; s += 1.4) {
        if (ok(ox - ux * s, oz - uz * s, stayInChunk)) return [ox - ux * s, oz - uz * s];
      }
    }

    const baseAng = pl > 0.1 ? Math.atan2(prefNz, prefNx) : 0;
    for (let r = 1.8; r <= 42; r += 1.8) {
      const steps = r < 12 ? 16 : 24;
      for (let k = 0; k < steps; k++) {
        const idxAng = (k & 1) ? -((k + 1) >> 1) : (k >> 1);
        const a = baseAng + (idxAng / steps) * Math.PI * 2;
        const px = ox + Math.cos(a) * r, pz = oz + Math.sin(a) * r;
        if (ok(px, pz, stayInChunk)) return [px, pz];
      }
    }
  }
  return null;
}

/**
 * Orient a sidewalk streetlight luminaire (`lamp`, 8m high, 1.3m arm) cleanly toward the
 * nearest street curb while keeping the arm clear of buildings and adjacent crossing lanes.
 */
function orientLampOnSidewalk(
  net: RoadNet, w: WorldData, col: Collision | null | undefined,
  road: RoadChunkOut | null, x0: number, z0: number,
  px: number, pz: number,
): number | null {
  const rd = roadDir(net, w, px, pz, false);
  const tx = rd ? (rd.px - px) : 1, tz = rd ? (rd.pz - pz) : 0;
  const baseRot = Math.atan2(-tz, tx);
  const gy = demAt(w, px, pz);
  const deltas = [0, 0.25, -0.25, 0.5, -0.5, 0.85, -0.85, 1.4, -1.4, Math.PI];
  for (const d of deltas) {
    const rot = baseRot + d;
    const ux = Math.cos(rot), uz = -Math.sin(rot);
    const mx = px + ux * (LAMP_ARM_TIP * 0.55), mz = pz + uz * (LAMP_ARM_TIP * 0.55);
    const ex = px + ux * LAMP_ARM_TIP, ez = pz + uz * LAMP_ARM_TIP;
    if (col && (col.nearSolid(mx, mz, 0.35, gy + 7.8) || col.nearSolid(ex, ez, 0.35, gy + 7.8))) continue;
    if (isSidewalkClear(net, w, col, road, x0, z0, ex, ez, 0.65, 0.3, 8.4, false)) return rot;
  }
  return null;
}

/**
 * For each approaching street arm `A` of a surface intersection `J`, compute its canonical
 * mast-arm traffic signal placement on the OPPOSITE (far) side of the intersection and on
 * the RIGHT-HAND outer sidewalk corner, with the overhead mast arm extending leftward (-OR)
 * across that approach's roadway and lenses facing straight toward oncoming traffic (-OF).
 */
function placeApproachSignal(
  net: RoadNet, w: WorldData, col: Collision | null | undefined,
  J: Junction, A: JEnd, vehEnds: JEnd[],
): { x: number; z: number; rot: number } | null {
  // Incoming travel direction entering J along arm A
  const fx = -A.dx, fz = -A.dz;

  // Check if the road continues across the intersection (4-way / multi-way) vs T-intersection
  let outArm: JEnd | null = null, bestDot = 0.58;
  for (const E of vehEnds) {
    if (E === A) continue;
    const d = E.dx * fx + E.dz * fz;
    if (d > bestDot) { bestDot = d; outArm = E; }
  }

  let ofx = fx, ofz = fz;
  let outHalf = A.half;
  let baseAlong = J.radius + 2.6;
  // Ordered preferred-first: earlier candidates win, the tail is a wider fallback so a
  // corner blocked by a fillet/bus stop/building still gets its mast instead of none.
  const DF_LIST = outArm
    ? [0, 1.3, -0.9, 2.6, 4.0, 5.6, 7.4, 9.0, 10.6, 12.2, 13.8]
    : [0, 1.1, 2.3, 3.6, 5.0, 6.4, 7.8, 9.2, 10.6];
  const DR_LIST = outArm
    ? [2.45, 2.95, 3.50, 4.05, 4.6, 5.2, 5.8, 6.4, 7.4, 8.6, 9.8]
    : [0.8, 1.8, -0.2, 2.8, 4.0, 5.2, 6.4];

  if (outArm) {
    ofx = outArm.dx;
    ofz = outArm.dz;
    outHalf = outArm.half;
    // Place just past the far-right curb fillet / crosswalk tangent (`trimPos`)
    baseAlong = Math.max(J.radius + 1.3, Math.min(outArm.trimPos + 0.4, J.radius + 8.5));
  } else {
    // T-intersection: step across the perpendicular through-street onto its far sidewalk
    let crossHalf = J.radius;
    for (const E of vehEnds) {
      if (E !== A) crossHalf = Math.max(crossHalf, E.half);
    }
    baseAlong = crossHalf + 2.6;
  }

  // Right-hand sidewalk unit normal for travel direction OF = (ofx, ofz)
  const orx = -ofz, orz = ofx;
  // Overhead mast arm (+X) points along -OR = (+ofz, -ofx) -> rot = atan2(ofx, ofz)
  const rot = Math.atan2(ofx, ofz);

  // Strict clearance first for the whole grid (keeps every existing placement identical),
  // then narrower so a mast still fits a 1.65m sidewalk with a flush building.
  for (const [roadPad, solidPad] of [[2.35, 0.55], [1.7, 0.45], [1.15, 0.3]] as Array<[number, number]>) {
    for (const df of DF_LIST) {
      const along = baseAlong + df;
      for (const dr of DR_LIST) {
        const px = J.x + ofx * along + orx * (outHalf + dr);
        const pz = J.z + ofz * along + orz * (outHalf + dr);
        if (!isSidewalkClear(net, w, col, null, 0, 0, px, pz, roadPad, solidPad, 6.2, true, true)) continue;
        // Ensure overhead mast arm at y=5.65m does not clip any low building overhang
        const gy = demAt(w, px, pz);
        if (col && (
          col.nearSolid(px - orx * 2.2, pz - orz * 2.2, 0.35, gy + 5.7) ||
          col.nearSolid(px - orx * 4.3, pz - orz * 4.3, 0.35, gy + 5.7)
        )) continue;
        return { x: px, z: pz, rot };
      }
    }
  }
  return null;
}

function wideFixtureClear(
  net: RoadNet, w: WorldData, col: Collision | null | undefined,
  road: RoadChunkOut | null, x0: number, z0: number,
  px: number, pz: number, rot: number, samples: [number, number][], roadPad: number, propH: number,
): boolean {
  const c = Math.cos(rot), s = Math.sin(rot);
  for (const [lx, lz] of samples) {
    const wx = px + lx * c + lz * s, wz = pz - lx * s + lz * c;
    if (!isSidewalkClear(net, w, col, road, x0, z0, wx, wz, roadPad, 0.32, propH, false)) return false;
  }
  return true;
}

const BUSSTOP_SAMPLES: [number, number][] = [[0, 0], [1.8, 0], [3.8, -0.6], [3.8, 0.95], [5.35, -0.6], [5.35, 0.95]];
const BENCH_SAMPLES: [number, number][] = [[-0.85, 0], [0, 0], [0.85, 0]];
const RACK_SAMPLES: [number, number][] = [[-0.65, 0.25], [0.65, 0.25]];

export function* buildChunkProps(
  kit: PropKit, w: WorldData, net: RoadNet, idx: PropIndex,
  cx: number, cz: number, road: RoadChunkOut, col?: Collision | null,
  collidersOut?: PropCollider[],
): Generator<void, THREE.Object3D[], void> {
  const out: THREE.Object3D[] = [];
  const key = chunkKey(cx, cz);
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const lists: Record<string, number[]> = { lamp: [], signal: [], hydrant: [], bench: [], rack: [], basket: [], busstop: [], meter: [], sign: [], manhole: [], bollard: [], plaza: [] };
  const rawCols: Record<string, Array<{ x: number; y: number; z: number; rot: number }>> = {
    lamp: [], signal: [], hydrant: [], bench: [], rack: [], basket: [], busstop: [], meter: [], sign: [], bollard: [],
  };
  const signalTiming: number[] = [];
  const emitProp = (name: string, x: number, y: number, z: number, rot: number, signal?: [number, number]) => {
    mat4(x, y, z, rot, 1, 1, 1, lists[name]);
    if (name === 'signal' && signal) signalTiming.push(signal[0], signal[1]);
    if (collidersOut && rawCols[name]) rawCols[name].push({ x, y, z, rot });
  };
  const placedPoles: number[] = [];
  const placedSignals: number[] = [];
  const placedLamps: number[] = [];
  // Yields a few times per chunk: prop placement is ~50ms of work, and a single
  // synchronous step that long stutters the frame. The scheduler resumes us.
  let __y = 0;

  for (let i = 0; i < road.manholes.length; i += 3) {
    mat4(road.manholes[i], road.manholes[i + 1], road.manholes[i + 2], 0, 1, 1, 1, lists.manhole);
  }

  const step = 76;
  for (let gx = Math.ceil(x0 / step); gx * step < x0 + CHUNK; gx++) {
    for (let gz = Math.ceil(z0 / step); gz * step < z0 + CHUNK; gz++) {
      if (hash2(gx, gz) > 0.18) continue;
      const x = gx * step + 19, z = gz * step + 31;
      if (!landAt(w, x, z) || inInlandLake(w, x, z) || nearRoad(net, w, x, z, 7) ||
          col?.nearSolid(x, z, 3, demAt(w, x, z) + 2.5)) continue;
      mat4(x, net.groundRoadY(x, z) + SIDEWALK, z, hash2(gx, gz + 1) * Math.PI, 1, 1, 1, lists.plaza);
    }
  }

  // 1. Systematic 4-corner intersection mast-arm traffic signals:
  //    For every surface street intersection (including junctions just across chunk borders
  //    whose far-right sidewalk corner falls inside this chunk), place one mast-arm signal
  //    per street side on the OPPOSITE side and RIGHT-HAND sidewalk corner.
  const surfaceJunctions: Array<{ J: Junction; vehEnds: JEnd[] }> = [];
  for (let ja = -1; ja <= 1; ja++) {
    for (let jb = -1; jb <= 1; jb++) {
      for (const jk of net.junctionsByChunk.get(chunkKey(cx + ja, cz + jb)) || []) {
        const J = net.junctions.get(jk)!;
        if (J.isMerge || J.minCls <= 1) continue;
        if (J.x < x0 - 44 || J.x > x0 + CHUNK + 44 || J.z < z0 - 44 || J.z > z0 + CHUNK + 44) continue;
        const gyJ = demAt(w, J.x, J.z);
        const vehEnds: JEnd[] = [];
        for (const e of J.ends) {
          const cls = w.rCls[e.way], fl = w.rFlags[e.way];
          if (cls < 2 || cls > 6 || (fl & 8)) continue;
          const ay = net.y[w.rStart[e.way] + e.k];
          if (Math.abs(ay - gyJ) < 2.4) vehEnds.push(e);
        }
        if (vehEnds.length < 2) continue;
        let hasCross = false;
        for (let a = 0; a < vehEnds.length && !hasCross; a++) {
          for (let b = a + 1; b < vehEnds.length; b++) {
            if (Math.abs(vehEnds[a].dx * vehEnds[b].dz - vehEnds[a].dz * vehEnds[b].dx) > 0.30) { hasCross = true; break; }
          }
        }
        if (!hasCross) continue;
        surfaceJunctions.push({ J, vehEnds });
        const signalPlan = makeSignalPlan(J, vehEnds, (way) => w.rCls[way]);

        for (const A of vehEnds) {
          const sig = placeApproachSignal(net, w, col, J, A, vehEnds);
          if (!sig) continue;
          if (tooCloseToPlaced(placedSignals, sig.x, sig.z, 6.0)) continue;
          // Record across neighbor-chunk iterations too so chunk-boundary signals never double up
          const [scx, scz] = chunkCoord(sig.x, sig.z);
          if (scx !== cx || scz !== cz) {
            placedSignals.push(sig.x, sig.z);
            continue;
          }
          let sx = sig.x, sz = sig.z;
          if (!isMaskClear(road, x0, z0, sx, sz, 1.95)) {
            let fixed = false;
            for (const [roadPad, solidPad] of [[2.35, 0.55], [1.7, 0.45], [1.15, 0.3]] as Array<[number, number]>) {
              if (fixed) break;
              for (const extra of [0.8, 1.5, 2.4, 3.4]) {
                if (fixed) break;
                for (const sgn of [1, -1]) {
                  const tx2 = sig.x + (-Math.cos(sig.rot)) * extra * sgn;
                  const tz2 = sig.z + Math.sin(sig.rot) * extra * sgn;
                  if (chunkCoord(tx2, tz2)[0] === cx && chunkCoord(tx2, tz2)[1] === cz &&
                      !tooCloseToPlaced(placedSignals, tx2, tz2, 6.0) &&
                      isSidewalkClear(net, w, col, road, x0, z0, tx2, tz2, roadPad, solidPad, 6.2, true, true)) {
                    sx = tx2; sz = tz2; fixed = true; break;
                  }
                }
              }
            }
            if (!fixed) continue;
          }
          placedSignals.push(sx, sz);
          placedPoles.push(sx, sz);
          emitProp('signal', sx, net.groundRoadY(sx, sz) + SIDEWALK, sz, sig.rot, [signalPlan.groups.get(A) ?? -1, signalPlan.offset]);
        }
        if (++__y % 2 === 0) yield;
      }
    }
  }

  // 1b. Systematic right-corner sidewalk streetlights at every intersection:
  //     For every approaching street arm A of each surface intersection J, guarantee a
  //     streetlight (`lamp`) on the right-hand corner sidewalk (both approaching near-right
  //     corner and departing far-right corner), clear of roadways, crosswalks, and signals.
  for (const { J, vehEnds } of surfaceJunctions) {
    for (const A of vehEnds) {
      // Near-right sidewalk for driver approaching J on arm A: along (A.dx, A.dz), right = (A.dz, -A.dx)
      // Far-right sidewalk leaving J on arm A: along (A.dx, A.dz), right = (-A.dz, A.dx)
      for (const sideSign of [1, -1]) {
        if (++__y % 2 === 0) yield;
        const rx = sideSign > 0 ? A.dz : -A.dz;
        const rz = sideSign > 0 ? -A.dx : A.dx;
        const trim = sideSign > 0 ? A.trimNeg : A.trimPos;
        const baseAlong = Math.max(J.radius + 1.8, Math.min(trim + 2.2, J.radius + 9.2));
        let placedCorner = false;
        for (const df of [0, 1.8, 3.4, 5.2, -0.9, 7.0]) {
          if (placedCorner) break;
          const along = baseAlong + df;
          for (const dr of [2.35, 2.85, 3.40, 4.00]) {
            const px = J.x + A.dx * along + rx * (A.half + dr);
            const pz = J.z + A.dz * along + rz * (A.half + dr);
            if (tooCloseToPlaced(placedLamps, px, pz, 8.2)) { placedCorner = true; break; }
            if (tooCloseToPlaced(placedSignals, px, pz, 2.4)) continue;
            if (!isSidewalkClear(net, w, col, null, 0, 0, px, pz, 2.30, 0.5, 8.4, true, true)) continue;
            const [lcx, lcz] = chunkCoord(px, pz);
            if (lcx !== cx || lcz !== cz) {
              placedLamps.push(px, pz);
              placedCorner = true;
              break;
            }
            if (!isMaskClear(road, x0, z0, px, pz, 1.15)) continue;
            const armRot = orientLampOnSidewalk(net, w, col, road, x0, z0, px, pz);
            if (armRot === null) continue;
            placedLamps.push(px, pz);
            placedPoles.push(px, pz);
            emitProp('lamp', px, net.groundRoadY(px, pz) + SIDEWALK, pz, armRot);
            placedCorner = true;
            break;
          }
        }
      }
    }
  }

  // 2. OSM street furniture (raw k=0 centerline signals replaced by exact corner signals above)
  const fl = idx.furn.get(key) || [];
  for (const i of fl) {
    if (++__y % 3 === 0) yield;
    const k = w.furn[i];
    if (k === 0) continue;
    let ox = w.furn[i + 1], oz = w.furn[i + 2];

    const isBryantPole = Math.hypot(ox - 76.3, oz - 424.5) < 6.5;
    if (isBryantPole) { ox = 88.4; oz = 424.0; }

    const rd0 = roadDir(net, w, ox, oz, false);
    let anx = rd0 ? rd0.nx : 0, anz = rd0 ? rd0.nz : 0;
    let seedX = ox, seedZ = oz;
    if (rd0 && !isBryantPole) {
      if (rd0.d < 0.5) { anx = -rd0.dz; anz = rd0.dx; }
      const targetOff = k === 6 ? rd0.half + 2.55 : rd0.half + 1.85;
      if (rd0.d < targetOff) {
        seedX = ox + anx * (targetOff - rd0.d);
        seedZ = oz + anz * (targetOff - rd0.d);
      }
    }

    if (k === 6) {
      const spot = findSidewalkSpot(net, w, col, road, x0, z0, seedX, seedZ, anx, anz, 2.45, 0.5, 8.4, placedPoles, 2.6, placedLamps, 11.0, placedSignals, 2.6);
      if (!spot) continue;
      const [lx, lz] = spot;
      const armRot = orientLampOnSidewalk(net, w, col, road, x0, z0, lx, lz);
      if (armRot === null) continue;
      placedPoles.push(lx, lz);
      placedLamps.push(lx, lz);
      emitProp('lamp', lx, net.groundRoadY(lx, lz) + SIDEWALK, lz, armRot);
      continue;
    }

    const propH = k === 2 ? 3.1 : 1.5;
    const minPad = k === 2 ? 1.85 : 1.45;
    const spot = findSidewalkSpot(net, w, col, road, x0, z0, seedX, seedZ, anx, anz, minPad, 0.5, propH, placedPoles, 1.2);
    if (!spot) continue;
    const [x, z] = spot;
    const y = net.groundRoadY(x, z) + SIDEWALK;
    const rd = roadDir(net, w, x, z, false);
    const along = rd ? Math.atan2(-rd.dz, rd.dx) : hash2(i, 3) * 6.28;

    switch (k) {
      case 1:
        placedPoles.push(x, z);
        emitProp('hydrant', x, y, z, along);
        break;
      case 2: {
        let chosen: number | null = null;
        for (const cand of [along, along + Math.PI]) {
          if (wideFixtureClear(net, w, col, road, x0, z0, x, z, cand, BUSSTOP_SAMPLES, 1.0, 3.1)) { chosen = cand; break; }
        }
        if (chosen !== null) {
          placedPoles.push(x, z);
          emitProp('busstop', x, y, z, chosen);
        }
        break;
      }
      case 3:
        if (wideFixtureClear(net, w, col, road, x0, z0, x, z, along, BENCH_SAMPLES, 1.0, 1.2)) {
          placedPoles.push(x, z);
          emitProp('bench', x, y, z, along);
        }
        break;
      case 4:
        if (wideFixtureClear(net, w, col, road, x0, z0, x, z, along, RACK_SAMPLES, 1.0, 1.2)) {
          placedPoles.push(x, z);
          emitProp('rack', x, y, z, along);
        }
        break;
      case 5:
        placedPoles.push(x, z);
        emitProp('basket', x, y, z, 0);
        break;
      case 7:
        placedPoles.push(x, z);
        emitProp('meter', x, y, z, along);
        break;
    }
  }

  // 3. Procedural mid-block sidewalk streetlights — strictly on outer sidewalks, clear of corner signals
  for (let i = 0; i < road.lamps.length; i += 4) {
    if (++__y % 3 === 0) yield;
    const lx0 = road.lamps[i], lz0 = road.lamps[i + 2];
    const rd = roadDir(net, w, lx0, lz0, false);
    const spot = findSidewalkSpot(net, w, col, road, x0, z0, lx0, lz0, rd ? rd.nx : 0, rd ? rd.nz : 0, 2.45, 0.5, 8.4, placedPoles, 2.6, placedLamps, 11.0, placedSignals, 2.6);
    if (!spot) continue;
    const [lx, lz] = spot;
    const armRot = orientLampOnSidewalk(net, w, col, road, x0, z0, lx, lz);
    if (armRot === null) continue;
    placedPoles.push(lx, lz);
    placedLamps.push(lx, lz);
    emitProp('lamp', lx, net.groundRoadY(lx, lz) + SIDEWALK, lz, armRot);
  }

  // 4. Street-name signs & curved 3-bollard groups cleanly on outer sidewalk corners
  const sampleArc = (arc: number[], q: number): [number, number] => {
    const nPts = (arc.length >> 1) - 1;
    const cl = Math.max(0, Math.min(nPts, q));
    const i0 = Math.floor(cl), i1 = Math.min(nPts, i0 + 1), f = cl - i0;
    return [
      arc[i0 * 2] + (arc[i1 * 2] - arc[i0 * 2]) * f,
      arc[i0 * 2 + 1] + (arc[i1 * 2 + 1] - arc[i0 * 2 + 1]) * f,
    ];
  };

  for (const jk of net.junctionsByChunk.get(key) || []) {
    if (++__y % 2 === 0) yield;
    const J = net.junctions.get(jk)!;
    if (J.isMerge || J.minCls <= 1) continue;
    for (let f = 0; f < J.fillets.length; f++) {
      const F = J.fillets[f];
      if (F.noFurn || hash2(jk % 100003, f) > 0.55) continue;
      const segs = (F.arc.length >> 1) - 1;
      const [mx, mz] = sampleArc(F.arc, segs * 0.5);
      let dx = F.cx - mx, dz = F.cz - mz;
      let dl = Math.hypot(dx, dz);
      if (dl < 0.05) { dx = mx - F.poly[0]; dz = mz - F.poly[1]; dl = Math.hypot(dx, dz) || 1; }
      dx /= dl; dz /= dl;

      const signSeedX = mx + dx * 2.35, signSeedZ = mz + dz * 2.35;
      const signSpot = findSidewalkSpot(net, w, col, road, x0, z0, signSeedX, signSeedZ, dx, dz, 1.65, 0.5, 3.2, placedPoles, 1.4);
      if (signSpot) {
        const [px, pz] = signSpot;
        placedPoles.push(px, pz);
        emitProp('sign', px, net.groundRoadY(px, pz) + SIDEWALK, pz, Math.atan2(-dz, dx) + 0.8);
      }

      if (hash2(jk % 777, f) < 0.4) {
        for (const qFrac of [0.22, 0.5, 0.78]) {
          const [ax, az] = sampleArc(F.arc, segs * qFrac);
          let bdx = F.cx - ax, bdz = F.cz - az;
          const bdl = Math.hypot(bdx, bdz) || 1; bdx /= bdl; bdz /= bdl;
          const bx0 = ax + bdx * 1.85, bz0 = az + bdz * 1.85;
          const bSpot = findSidewalkSpot(net, w, col, road, x0, z0, bx0, bz0, bdx, bdz, 1.45, 0.4, 1.1, placedPoles, 0.75);
          if (!bSpot) continue;
          const [bx, bz] = bSpot;
          placedPoles.push(bx, bz);
          emitProp('bollard', bx, net.groundRoadY(bx, bz) + SIDEWALK, pzSafe(bz), 0);
        }
      }
    }
  }

  function pzSafe(v: number) { return v; }

  let signalLenses: THREE.InstancedMesh | null = null;
  for (const [name, m] of Object.entries(lists)) {
    const mesh = kit.inst(kit.g[name], kit.matProp, m, undefined, name !== 'manhole');
    if (mesh) {
      mesh.castShadow = name === 'lamp' || name === 'signal' || name === 'busstop';
      out.push(mesh);
      if (name === 'signal') {
        const geometry = kit.g.signalLenses.clone();
        geometry.setAttribute('aSignal', new THREE.InstancedBufferAttribute(new Float32Array(signalTiming), 2));
        signalLenses = kit.inst(geometry, kit.matSignalLens, m, undefined, false);
        if (signalLenses) {
          signalLenses.name = 'signal-lenses';
          out.push(signalLenses);
        }
      }
      if (collidersOut && rawCols[name]) {
        const entries = rawCols[name];
        const arr = mesh.instanceMatrix.array as Float32Array;
        for (let idxI = 0; idxI < entries.length; idxI++) {
          const p = entries[idxI];
          const orig = arr.slice(idxI * 16, idxI * 16 + 16);
          if (name === 'busstop') {
            const c = Math.cos(p.rot), s = Math.sin(p.rot);
            const sx = p.x + 3.8 * c + 0.2 * s;
            const sz = p.z - 3.8 * s + 0.2 * c;
            const poleCol: PropCollider = {
              kind: 'busstop', x: p.x, y: p.y, z: p.z, rot: p.rot,
              radius: 0.28, height: 3.0, broken: false, mesh, instanceId: idxI, origMatrix: orig,
            };
            const shelterCol: PropCollider = {
              kind: 'busstop', x: sx, y: p.y, z: sz, rot: p.rot,
              radius: 1.75, hx: 1.62, hz: 0.92, height: 2.75, broken: false,
              mesh, instanceId: idxI, origMatrix: orig, peer: poleCol,
            };
            poleCol.peer = shelterCol;
            collidersOut.push(poleCol, shelterCol);
          } else if (name === 'bench') {
            collidersOut.push({
              kind: 'bench', x: p.x, y: p.y, z: p.z, rot: p.rot,
              radius: 0.9, hx: 0.88, hz: 0.32, height: 0.95, broken: false,
              mesh, instanceId: idxI, origMatrix: orig,
            });
          } else if (name === 'rack') {
            const c = Math.cos(p.rot), s = Math.sin(p.rot);
            collidersOut.push({
              kind: 'rack', x: p.x + 0.25 * s, y: p.y, z: p.z + 0.25 * c, rot: p.rot,
              radius: 0.72, hx: 0.68, hz: 0.32, height: 0.9, broken: false,
              mesh, instanceId: idxI, origMatrix: orig,
            });
          } else {
            const rad =
              name === 'signal' ? 0.34 :
              name === 'lamp' ? 0.30 :
              name === 'basket' ? 0.36 :
              name === 'hydrant' ? 0.28 :
              name === 'bollard' ? 0.24 :
              name === 'sign' ? 0.22 : 0.20;
            const hgt =
              name === 'lamp' ? 8.2 :
              name === 'signal' ? 6.0 :
              name === 'sign' ? 3.2 :
              name === 'meter' ? 1.35 :
              name === 'basket' ? 1.05 : 0.95;
            collidersOut.push({
              kind: name as PropColliderKind,
              x: p.x, y: p.y, z: p.z, rot: p.rot,
              radius: rad, height: hgt, broken: false,
              mesh, instanceId: idxI, origMatrix: orig,
              ...(name === 'signal' && signalLenses ? { mesh2: signalLenses, instanceId2: idxI, origMatrix2: orig } : {}),
            });
          }
        }
      }
    }
  }
  return out;
}

export function* buildTreeMeshes(
  kit: PropKit, w: WorldData, net: RoadNet, idx: PropIndex,
  cx: number, cz: number, near: boolean, col?: Collision | null, road: RoadChunkOut | null = null,
  collidersOut?: PropCollider[],
): Generator<void, THREE.Object3D[], void> {
  const out: THREE.Object3D[] = [];
  const key = chunkKey(cx, cz);
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const cM: number[] = [], cC: number[] = [], tM: number[] = [];
  const treeSites: Array<{ x: number; y: number; z: number; r: number; h: number }> = [];
  let __y = 0;
  if (near) {
    const placedTrees: number[] = [];
    for (const i of idx.trees.get(key) || []) {
      if (++__y % 8 === 0) yield;
      const ox = w.trees[i], oz = w.trees[i + 1], dbh = w.trees[i + 2], sp = w.trees[i + 3];
      let x = ox, z = oz;
      if (!isSidewalkClear(net, w, col, road, x0, z0, ox, oz, 1.45, 0.5, 5.5, true)) {
        const rd = roadDir(net, w, ox, oz, false);
        const spot = rd
          ? findSidewalkSpot(net, w, col, road, x0, z0, ox + rd.nx * Math.max(0, rd.half + 1.75 - rd.d), oz + rd.nz * Math.max(0, rd.half + 1.75 - rd.d), rd.nx, rd.nz, 1.45, 0.5, 5.5, placedTrees, 1.8)
          : null;
        if (!spot) continue;
        x = spot[0]; z = spot[1];
      }
      placedTrees.push(x, z);
      const y = net.groundRoadY(x, z) + SIDEWALK;
      const h = hash2(i, 5);
      const th = 2.0 + Math.min(40, dbh) * 0.075 + h * 0.8;
      const cr = 1.5 + Math.min(40, dbh) * 0.1 + h * 0.6;
      mat4(x, y, z, 0, 1, th, 1, tM);
      mat4(x, y + th + cr * 0.45, z, h * 6.28, cr, cr * (0.85 + h * 0.3), cr, cM);
      treeSites.push({ x, y, z, r: 0.32 + Math.min(40, dbh) * 0.004, h: th + cr });
      const base = LEAF[(sp * 3 + 1) % LEAF.length], v = 0.85 + hash2(i, 9) * 0.3;
      cC.push(base[0] * v, base[1] * v, base[2] * v);
    }
  }
  // park woodland (procedural, restricted to real park polygons; clearings keep meadows open)
  const step = near ? 6.8 : 15;
  for (const p of w.parks) {
    if (!/Flagship|Neighborhood|Community|Nature|Historic|Jointly|Managed/.test(p.type) || p.acres < 0.4) continue;
    if (p.bb[2] < x0 || p.bb[0] > x0 + CHUNK || p.bb[3] < z0 || p.bb[1] > z0 + CHUNK) continue;
    const dens = /Flagship|Nature/.test(p.type) ? 0.62 : 0.42;
    const gx0 = Math.max(p.bb[0], x0), gx1 = Math.min(p.bb[2], x0 + CHUNK), gz0 = Math.max(p.bb[1], z0), gz1 = Math.min(p.bb[3], z0 + CHUNK);
    for (let gx = Math.floor(gx0 / step); gx * step < gx1; gx++) {
      if (++__y % 96 === 0) yield;
      for (let gz = Math.floor(gz0 / step); gz * step < gz1; gz++) {
      const r1 = hash2(gx, gz * 3 + 1), r2 = hash2(gx * 5 + 2, gz), r3 = hash2(gx + 9, gz + 4);
      const x = (gx + 0.5 + (r1 - 0.5) * 0.9) * step, z = (gz + 0.5 + (r2 - 0.5) * 0.9) * step;
      if (x < x0 || x >= x0 + CHUNK || z < z0 || z >= z0 + CHUNK) continue;
      const nz = valueNoise(x / 140 + 11, z / 140) * 0.7 + valueNoise(x / 45, z / 45) * 0.3;
      if (nz > 0.64 && /Flagship/.test(p.type)) continue; // meadows & lawns
      if (r3 > dens * (0.5 + nz)) continue;
      if (!pointInRing(x, z, p.rings[0])) continue;
      let inHole = false;
      for (let hI = 1; hI < p.rings.length && !inHole; hI++) if (pointInRing(x, z, p.rings[hI])) inHole = true;
      if (inHole) continue;
      if (inInlandLake(w, x, z) || nearRoad(net, w, x, z, 2.6) || !isSidewalkClear(net, w, col, road, x0, z0, x, z, 2.6, 0.8, 7.0, true)) continue;
      const y = net.groundRoadY(x, z) + SIDEWALK;
      const th = 2.5 + r1 * 3, cr = (near ? 2.6 : 5.6) + r2 * (near ? 3.2 : 4);
      if (near) {
        mat4(x, y, z, 0, 1.4, th, 1.4, tM);
        treeSites.push({ x, y, z, r: 0.44, h: th + cr });
      }
      mat4(x, y + th + cr * 0.4, z, r3 * 6.28, cr, cr * (0.8 + r1 * 0.4), cr, cM);
      const base = LEAF[Math.floor(r2 * 6.99) % LEAF.length], v = 0.7 + r1 * 0.45;
      cC.push(base[0] * v, base[1] * v, base[2] * v);
      }
    }
  }
  const canopy = kit.inst(near ? kit.g.canopy : kit.g.canopyLow, kit.matLeaf, cM, cC, near);
  if (canopy) out.push(canopy);
  const trunks = kit.inst(kit.g.trunk, kit.matTrunk, tM, undefined, near);
  if (trunks) out.push(trunks);
  if (near && collidersOut && trunks) {
    const tArr = trunks.instanceMatrix.array as Float32Array;
    const cArr = canopy ? (canopy.instanceMatrix.array as Float32Array) : null;
    for (let ti = 0; ti < treeSites.length; ti++) {
      const ts = treeSites[ti];
      collidersOut.push({
        kind: 'tree', x: ts.x, y: ts.y, z: ts.z, rot: 0,
        radius: ts.r, height: ts.h, broken: false,
        mesh: trunks, instanceId: ti, origMatrix: tArr.slice(ti * 16, ti * 16 + 16),
        mesh2: canopy, instanceId2: ti, origMatrix2: cArr ? cArr.slice(ti * 16, ti * 16 + 16) : undefined,
      });
    }
  }
  return out;
}
