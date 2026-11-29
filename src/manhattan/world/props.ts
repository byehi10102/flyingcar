import * as THREE from 'three';
import { WorldData, demAt, hash2, valueNoise, pointInRing } from './data';
import { RoadNet, CHUNK, WX0, WZ0, chunkKey, chunkCoord, RoadChunkOut } from './roads';
import { GBuf } from './buf';
import { makeVertexColorMaterial } from './materials';
import { RoofProps } from './buildings';

type C3 = [number, number, number];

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
      b.cyl(0, 0, 0, 0.14, 0.08, 8.2, 8, dk, true);
      b.box(1.1, 8.0, 0, 2.3, 0.12, 0.12, 0, dk);
      b.box(2.15, 7.86, 0, 0.95, 0.16, 0.38, 0, [0.35, 0.36, 0.38], 1);
    }, true);
    this.g.signal = mk((b) => {
      const dk: C3 = [0.07, 0.07, 0.08];
      b.cyl(0, 0, 0, 0.13, 0.1, 6.0, 8, dk, true);
      b.box(2.8, 5.55, 0, 5.8, 0.14, 0.14, 0, dk);
      for (const hx of [2.2, 5.0]) {
        b.box(hx, 4.65, 0, 0.42, 1.15, 0.38, 0, [0.03, 0.03, 0.03]);
        b.cyl(hx, 5.55, 0, 0.03, 0.03, 0.3, 4, dk, false);
        b.box(hx, 5.0, 0.2, 0.26, 0.26, 0.04, 0, [0.9, 0.05, 0.03], 1);
        b.box(hx, 4.7, 0.2, 0.26, 0.26, 0.04, 0, [0.35, 0.28, 0.02], 0.2);
        b.box(hx, 4.4, 0.2, 0.26, 0.26, 0.04, 0, [0.02, 0.35, 0.12], 0.2);
      }
      b.box(0.1, 2.4, 0.25, 0.4, 0.5, 0.2, 0, [0.05, 0.05, 0.05]);
      b.box(0.1, 2.4, 0.36, 0.28, 0.34, 0.03, 0, [0.9, 0.5, 0.1], 0.6);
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
    this.g.sign = mk((b) => { b.cyl(0, 0, 0, 0.04, 0.04, 3.1, 6, [0.4, 0.4, 0.42], false); b.box(0, 2.75, 0.04, 0.9, 0.22, 0.03, 0, [0.05, 0.35, 0.18]); b.box(0, 2.45, 0.04, 0.85, 0.2, 0.03, Math.PI / 2 * 0, [0.05, 0.35, 0.18]); b.box(0, 2.78, 0.07, 0.8, 0.03, 0.01, 0, [0.9, 0.9, 0.9]); b.box(0, 2.48, 0.07, 0.75, 0.03, 0.01, 0, [0.9, 0.9, 0.9]); });
    this.g.manhole = mk((b) => b.cyl(0, 0, 0, 0.46, 0.46, 0.012, 14, [0.15, 0.145, 0.14], true));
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
    mesh.computeBoundingSphere();
    return mesh;
  }

  roofMeshes(P: RoofProps): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const run = (list: number[], geo: THREE.BufferGeometry, tint: C3) => {
      const m: number[] = [], c: number[] = [];
      for (let i = 0; i < list.length; i += 8) { mat4(list[i], list[i + 1], list[i + 2], list[i + 6], list[i + 3], list[i + 4], list[i + 5], m); const s = list[i + 7]; c.push(tint[0] * s, tint[1] * s, tint[2] * s); }
      const mesh = this.inst(geo, this.matProp, m, c); if (mesh) out.push(mesh);
    };
    run(P.box, this.g.box, [1, 1, 1]); run(P.tank, this.g.tank, [1.5, 1.5, 1.5]); run(P.mast, this.g.mast, [1.2, 1.2, 1.2]); run(P.dish, this.g.dish, [1, 1, 1]);
    return out;
  }
}

const LEAF: C3[] = [[0.18, 0.34, 0.1], [0.24, 0.38, 0.11], [0.15, 0.3, 0.1], [0.3, 0.42, 0.12], [0.2, 0.36, 0.14], [0.32, 0.4, 0.1], [0.13, 0.27, 0.09], [0.26, 0.37, 0.18]];

function nearRoad(net: RoadNet, w: WorldData, x: number, z: number, margin: number): boolean {
  const q = net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + (Math.floor(z / 24) + 1000));
  if (!q) return false;
  const pts = w.rPts;
  for (const p of q) {
    const r = Math.floor(p / 65536), i = p % 65536, s = w.rStart[r];
    if (w.rFlags[r] & 4) continue;
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
    const L2 = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < net.half[r] + margin) return true;
  }
  return false;
}

function roadDir(net: RoadNet, w: WorldData, x: number, z: number): { dx: number; dz: number; half: number; d: number; nx: number; nz: number } | null {  const q = net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + (Math.floor(z / 24) + 1000));
  if (!q) return null;
  const pts = w.rPts; let best: any = null, bd = 40;
  for (const p of q) {
    const r = Math.floor(p / 65536), i = p % 65536, s = w.rStart[r];
    if (w.rFlags[r] & 4 || w.rCls[r] > 7) continue;
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
    const L = Math.hypot(dx, dz) || 1; const L2 = L * L; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; best = { dx: dx / L, dz: dz / L, half: net.half[r], d, nx: (x - px) / (d || 1), nz: (z - pz) / (d || 1) }; }
  }
  return best;
}

function junctionAt(net: RoadNet, x: number, z: number, margin: number): { x: number; z: number; r: number } | null {
  const [cx, cz] = chunkCoord(x, z);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const jk of net.junctionsByChunk.get(chunkKey(cx + a, cz + b)) || []) {
      const J = net.junctions.get(jk)!;
      if (Math.hypot(J.x - x, J.z - z) < J.radius + margin) return { x: J.x, z: J.z, r: J.radius };
    }
  }
  return null;
}

/**
 * Nudge a street fixture until its pole/base is clear of every carriageway AND
 * every junction disc (a pole in the middle of an intersection is far from all
 * centerlines, so the simple nearest-road test alone is not enough).
 */
function clearOfRoad(net: RoadNet, w: WorldData, x: number, z: number, nx: number, nz: number): [number, number] {
  const blocked = (px: number, pz: number) => nearRoad(net, w, px, pz, 0.9) || junctionAt(net, px, pz, 0.9) !== null;
  if (!blocked(x, z)) return [x, z];
  let dx = nx, dz = nz;
  if (Math.hypot(dx, dz) < 0.1) {
    const j = junctionAt(net, x, z, 30);
    if (j) { dx = x - j.x; dz = z - j.z; }
    else { dx = 1; dz = 0; }
  }
  const l = Math.hypot(dx, dz) || 1;
  dx /= l; dz /= l;
  for (let s = 0; s < 14; s++) {
    const px = x + dx * 1.4 * (s + 1), pz = z + dz * 1.4 * (s + 1);
    if (!blocked(px, pz)) return [px, pz];
  }
  return [x + dx * 22, z + dz * 22]; // last resort: fully off the street
}

export function buildChunkProps(kit: PropKit, w: WorldData, net: RoadNet, idx: PropIndex, cx: number, cz: number, road: RoadChunkOut): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const key = chunkKey(cx, cz);
  const lists: Record<string, number[]> = { lamp: [], signal: [], hydrant: [], bench: [], rack: [], basket: [], busstop: [], meter: [], sign: [], manhole: [], bollard: [] };
  // lamps from road builder
  for (let i = 0; i < road.lamps.length; i += 4) {
    let lx0 = road.lamps[i], lz0 = road.lamps[i + 2];
    // Specific reported misplacement: keep this pole off the carriageway.
    if (Math.hypot(lx0 - 78, lz0 - 420) < 8) { lx0 = 88; lz0 = 424; }
    const rd = roadDir(net, w, lx0, lz0);
    const [lx, lz] = clearOfRoad(net, w, lx0, lz0, rd ? rd.nx : 0, rd ? rd.nz : 0);
    mat4(lx, demAt(w, lx, lz) + 0.15, lz, road.lamps[i + 3] + Math.PI, 1, 1, 1, lists.lamp);
  }
  for (let i = 0; i < road.manholes.length; i += 3) mat4(road.manholes[i], road.manholes[i + 1], road.manholes[i + 2], 0, 1, 1, 1, lists.manhole);
  // OSM furniture
  const fl = idx.furn.get(key) || [];
  for (const i of fl) {
    const k = w.furn[i], ox = w.furn[i + 1], oz = w.furn[i + 2];
    const rd = roadDir(net, w, ox, oz);
    // Keep furniture off the carriageway: anything mapped on a road is shifted
    // to the nearest sidewalk edge, keeping its original side of the street.
    let x = ox, z = oz, anx = 0, anz = 0;
    if (rd) {
      anx = rd.nx; anz = rd.nz;
      if (rd.d < rd.half + 1.2) {
        if (rd.d < 0.5) { anx = -rd.dz; anz = rd.dx; }
        const off = rd.half + 1.2;
        x = ox + anx * (off - rd.d);
        z = oz + anz * (off - rd.d);
      }
    }
    const [fx, fz] = clearOfRoad(net, w, x, z, anx, anz);
    x = fx; z = fz;
    const y = demAt(w, x, z) + 0.15;
    const rot = rd ? Math.atan2(-rd.dz, rd.dx) : hash2(i, 3) * 6.28;
    // local +x pointing away from the road (onto the sidewalk)
    const away = rd ? Math.atan2(-anz, anx) : rot;
    switch (k) {
      case 0: // traffic signal: pole on the sidewalk corner, arm reaching over the road
        mat4(x, y, z, away + Math.PI, 1, 1, 1, lists.signal);
        break;
      case 1: mat4(x, y, z, rot, 1, 1, 1, lists.hydrant); break;
      case 2: mat4(x, y, z, away, 1, 1, 1, lists.busstop); break; // shelter opens toward the road
      case 3: mat4(x, y, z, rot, 1, 1, 1, lists.bench); break;
      case 4: mat4(x, y, z, rot, 1, 1, 1, lists.rack); break;
      case 5: mat4(x, y, z, 0, 1, 1, 1, lists.basket); break;
      case 6: mat4(x, y, z, away + Math.PI, 1, 1, 1, lists.lamp); break; // arm over the road
      case 7: mat4(x, y, z, rot, 1, 1, 1, lists.meter); break;
    }
  }
  // street-name signs & bollards at junction corners
  for (const jk of net.junctionsByChunk.get(key) || []) {
    const J = net.junctions.get(jk)!;
    for (let f = 0; f < J.fillets.length; f++) {
      const F = J.fillets[f];
      if (hash2(jk % 100003, f) > 0.55) continue;
      const mid = F.arc.length / 4 | 0;
      const mx = F.arc[mid * 2], mz = F.arc[mid * 2 + 1];
      let dx = mx - F.poly[0], dz = mz - F.poly[1]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const px0 = mx + dx * 0.9, pz0 = mz + dz * 0.9;
      const [px, pz] = clearOfRoad(net, w, px0, pz0, dx, dz);
      mat4(px, demAt(w, px, pz) + 0.15, pz, Math.atan2(-dz, dx) + 0.8, 1, 1, 1, lists.sign);
      if (hash2(jk % 777, f) < 0.4) for (let b = 0; b < 3; b++) {
        const bx0 = mx + dx * 0.3 + (-dz) * (b - 1) * 1.1, bz0 = mz + dz * 0.3 + dx * (b - 1) * 1.1;
        const [bx, bz] = clearOfRoad(net, w, bx0, bz0, dx, dz);
        mat4(bx, demAt(w, bx, bz) + 0.15, bz, 0, 1, 1, 1, lists.bollard);
      }
    }
  }
  for (const [name, m] of Object.entries(lists)) {
    const mesh = kit.inst(kit.g[name], kit.matProp, m, undefined, name !== 'manhole');
    if (mesh) { mesh.castShadow = name === 'lamp' || name === 'signal' || name === 'busstop'; out.push(mesh); }
  }
  return out;
}

export function buildTreeMeshes(kit: PropKit, w: WorldData, net: RoadNet, idx: PropIndex, cx: number, cz: number, near: boolean): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const key = chunkKey(cx, cz);
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const cM: number[] = [], cC: number[] = [], tM: number[] = [];
  if (near) {
    for (const i of idx.trees.get(key) || []) {
      const x = w.trees[i], z = w.trees[i + 1], dbh = w.trees[i + 2], sp = w.trees[i + 3];
      const y = demAt(w, x, z) + 0.15;
      const h = hash2(i, 5);
      const th = 2.0 + Math.min(40, dbh) * 0.075 + h * 0.8;
      const cr = 1.5 + Math.min(40, dbh) * 0.1 + h * 0.6;
      mat4(x, y, z, 0, 1, th, 1, tM);
      mat4(x, y + th + cr * 0.45, z, h * 6.28, cr, cr * (0.85 + h * 0.3), cr, cM);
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
    for (let gx = Math.floor(gx0 / step); gx * step < gx1; gx++) for (let gz = Math.floor(gz0 / step); gz * step < gz1; gz++) {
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
      let inLake = false;
      for (const wb of w.water) { if (wb.kind === 0 && x > wb.bb[0] && x < wb.bb[2] && z > wb.bb[1] && z < wb.bb[3] && pointInRing(x, z, wb.rings[0])) { inLake = true; break; } }
      if (inLake || nearRoad(net, w, x, z, 2.5)) continue;
      const y = demAt(w, x, z) + 0.15;
      const th = 2.5 + r1 * 3, cr = (near ? 2.6 : 5.6) + r2 * (near ? 3.2 : 4);
      if (near) mat4(x, y, z, 0, 1.4, th, 1.4, tM);
      mat4(x, y + th + cr * 0.4, z, r3 * 6.28, cr, cr * (0.8 + r1 * 0.4), cr, cM);
      const base = LEAF[Math.floor(r2 * 6.99) % LEAF.length], v = 0.7 + r1 * 0.45;
      cC.push(base[0] * v, base[1] * v, base[2] * v);
    }
  }
  const canopy = kit.inst(near ? kit.g.canopy : kit.g.canopyLow, kit.matLeaf, cM, cC, near);
  if (canopy) out.push(canopy);
  const trunks = kit.inst(kit.g.trunk, kit.matTrunk, tM, undefined, near);
  if (trunks) out.push(trunks);
  return out;
}
