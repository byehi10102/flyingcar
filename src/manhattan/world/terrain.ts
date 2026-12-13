import * as THREE from 'three';
import { WorldData, WaterBody, demAt, landAt, pointInRing } from './data';
import { RoadNet, CHUNK, WX0, WZ0, chunkKey, MASK_RES, maskTri, SIDEWALK } from './roads';
import { GBuf } from './buf';
import { triangulate } from './buildings';

const PLAZA_TYPES = /Playground|Plaza|Waterfront|Buildings|Courts|Managed|Historic/;

interface NaturalLake {
  wb: WaterBody;
  cxm: number;
  czm: number;
  minH: number;
  all: THREE.Vector2[];
  tris: number[][];
}

const naturalLakeCache = new WeakMap<WorldData, NaturalLake[]>();

function polyAreaAbs(ring: Float32Array): number {
  let a = 0;
  const n = ring.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    a += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
  }
  return Math.abs(a) * 0.5;
}

function overlapsAnyBuilding(w: WorldData, wb: WaterBody): boolean {
  const [x0, z0, x1, z1] = wb.bb;
  const outer = wb.rings[0];
  for (let i = 0; i < w.nB; i++) {
    const bx0 = w.bBB[i * 4], bz0 = w.bBB[i * 4 + 1], bx1 = w.bBB[i * 4 + 2], bz1 = w.bBB[i * 4 + 3];
    if (bx1 < x0 + 0.5 || bx0 > x1 - 0.5 || bz1 < z0 + 0.5 || bz0 > z1 - 0.5) continue;
    const s = w.bStart[i], n = w.bN[i];
    for (let k = 0; k < n; k++) {
      const px = w.bPts[(s + k) * 2], pz = w.bPts[(s + k) * 2 + 1];
      if (px >= x0 && px <= x1 && pz >= z0 && pz <= z1 && pointInRing(px, pz, outer)) return true;
    }
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    if (cx >= bx0 && cx <= bx1 && cz >= bz0 && cz <= bz1) {
      const bRing = w.bPts.subarray(s * 2, (s + n) * 2);
      if (pointInRing(cx, cz, bRing)) return true;
    }
  }
  return false;
}

/**
 * Filters `w.water` to genuine natural park lakes/ponds/reservoirs (excluding corporate sidewalk
 * fountains on Midtown 6th Ave / Park Ave, plaza reflecting pools, rooftop pools, and treatment tanks).
 */
function getNaturalParkLakes(w: WorldData): NaturalLake[] {
  let cached = naturalLakeCache.get(w);
  if (cached) return cached;
  cached = [];
  for (const wb of w.water) {
    if (wb.kind !== 0) continue;
    const outer = wb.rings[0];
    const n = outer.length >> 1;
    if (n < 3) continue;
    const area = polyAreaAbs(outer);
    if (area < 400) continue;
    const cxm = (wb.bb[0] + wb.bb[2]) * 0.5, czm = (wb.bb[1] + wb.bb[3]) * 0.5;
    let inNaturalPark = false;
    for (const p of w.parks) {
      if (PLAZA_TYPES.test(p.type)) continue;
      if (cxm < p.bb[0] - 2 || cxm > p.bb[2] + 2 || czm < p.bb[1] - 2 || czm > p.bb[3] + 2) continue;
      const pr = p.rings[0];
      if (!pr || polyAreaAbs(pr) < 12000) continue;
      if (pointInRing(cxm, czm, pr) || pointInRing(outer[0], outer[1], pr)) {
        inNaturalPark = true;
        break;
      }
    }
    if (!inNaturalPark || overlapsAnyBuilding(w, wb)) continue;
    let minH = 1e9;
    for (let i = 0; i < n; i++) minH = Math.min(minH, demAt(w, outer[i * 2], outer[i * 2 + 1]));
    const contour = Array.from({ length: n }, (_, i) => new THREE.Vector2(outer[i * 2], outer[i * 2 + 1]));
    const holes = wb.rings.slice(1).map((r) => Array.from({ length: r.length >> 1 }, (_, i) => new THREE.Vector2(r[i * 2], r[i * 2 + 1])));
    const tris = THREE.ShapeUtils.triangulateShape(contour, holes) as number[][];
    const all = [...contour, ...holes.flat()];
    cached.push({ wb, cxm, czm, minH, all, tris });
  }
  naturalLakeCache.set(w, cached);
  return cached;
}

export function buildTerrain(w: WorldData, net: RoadNet, cx: number, cz: number, near: boolean): { geo: THREE.BufferGeometry | null; ctrl: THREE.CanvasTexture } {
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const step = near ? 4 : 16, N = CHUNK / step;
  const drop = near ? 0 : -0.22;
  const gridVerts = (N + 1) * (N + 1);
  const skirtVerts = 4 * (N + 1);
  const pos = new Float32Array((gridVerts + skirtVerts) * 3), nrm = new Float32Array((gridVerts + skirtVerts) * 3);
  const land = new Uint8Array(gridVerts);
  let any = false;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    const L = landAt(w, x, z);
    const h = net.groundRoadY(x, z);
    const o = j * (N + 1) + i;
    land[o] = L ? 1 : 0;
    if (L) any = true;
    pos[o * 3] = x; pos[o * 3 + 2] = z;
    pos[o * 3 + 1] = L ? h + SIDEWALK + drop : -4.0;
    // Lighting normals must come from the same height function as the vertices (groundRoadY):
    // DEM-gradient normals made a geometrically flat sidewalk shade like rolling terrain.
    const hx = net.groundRoadY(x + 4, z) - net.groundRoadY(x - 4, z), hz = net.groundRoadY(x, z + 4) - net.groundRoadY(x, z - 4);
    const nl = Math.hypot(hx / 8, 1, hz / 8);
    nrm[o * 3] = -hx / 8 / nl; nrm[o * 3 + 1] = 1 / nl; nrm[o * 3 + 2] = -hz / 8 / nl;
  }
  // control texture: R grass, G path, B plaza
  const res = near ? 512 : 128;
  const cv = document.createElement('canvas'); cv.width = cv.height = res;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, res, res);
  const k = res / CHUNK;
  const X = (x: number) => (x - x0) * k, Z = (z: number) => (z - z0) * k;
  if (any) {
    for (const p of w.parks) {
      if (p.bb[2] < x0 - 4 || p.bb[0] > x0 + CHUNK + 4 || p.bb[3] < z0 - 4 || p.bb[1] > z0 + CHUNK + 4) continue;
      g.fillStyle = PLAZA_TYPES.test(p.type) ? '#0000ff' : '#ff0000';
      g.beginPath();
      for (const r of p.rings) { for (let q = 0; q < r.length; q += 2) { if (q === 0) g.moveTo(X(r[q]), Z(r[q + 1])); else g.lineTo(X(r[q]), Z(r[q + 1])); } g.closePath(); }
      g.fill('evenodd');
    }
    // paths, plazas (pedestrian ways) from the road network
    const drawSegs = (cls0: number, cls1: number, col: string, wd: number) => {
      g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const list = net.segsByChunk.get(chunkKey(cx + a, cz + b));
        if (!list) continue;
        for (const pk of list) {
          const r = Math.floor(pk / 65536), i = pk % 65536;
          const cls = w.rCls[r];
          if (cls < cls0 || cls > cls1 || (w.rFlags[r] & 4)) continue;
          const s = w.rStart[r];
          const ax = w.rPts[(s + i) * 2], az = w.rPts[(s + i) * 2 + 1], bx = w.rPts[(s + i + 1) * 2], bz = w.rPts[(s + i + 1) * 2 + 1];
          if (Math.max(ax, bx) < x0 - 6 || Math.min(ax, bx) > x0 + CHUNK + 6 || Math.max(az, bz) < z0 - 6 || Math.min(az, bz) > z0 + CHUNK + 6) continue;
          g.lineWidth = Math.max(1, (cls === 8 ? net.width[r] : wd) * k);
          g.beginPath(); g.moveTo(X(ax), Z(az)); g.lineTo(X(bx), Z(bz)); g.stroke();
        }
      }
    };
    drawSegs(8, 8, '#0000ff', 4.8);
    drawSegs(9, 10, '#00ff00', 2.7);
  }
  const ctrl = new THREE.CanvasTexture(cv);
  ctrl.flipY = false; ctrl.colorSpace = THREE.NoColorSpace; ctrl.generateMipmaps = false;
  ctrl.minFilter = THREE.LinearFilter; ctrl.magFilter = THREE.LinearFilter;
  if (!any) return { geo: null, ctrl };
  const idx: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + (N + 1), d = c + 1;
    if (!(land[a] || land[b] || land[c] || land[d])) continue;
    idx.push(a, c, b, b, c, d);
  }
  // Vertical chunk-border skirts along all 4 perimeter edges to seal near/far chunk boundaries
  let sv = gridVerts;
  const addBorderSkirt = (getIdx: (k: number) => number, flip: boolean) => {
    const start = sv;
    for (let k = 0; k <= N; k++) {
      const src = getIdx(k);
      pos[sv * 3] = pos[src * 3];
      pos[sv * 3 + 1] = pos[src * 3 + 1] - 2.6;
      pos[sv * 3 + 2] = pos[src * 3 + 2];
      nrm[sv * 3] = 0; nrm[sv * 3 + 1] = 1; nrm[sv * 3 + 2] = 0;
      sv++;
    }
    for (let k = 0; k < N; k++) {
      const t0 = getIdx(k), t1 = getIdx(k + 1);
      if (!(land[t0] || land[t1])) continue;
      const b0 = start + k, b1 = start + k + 1;
      if (flip) idx.push(t0, b1, t1, t0, b0, b1);
      else idx.push(t0, t1, b1, t0, b1, b0);
    }
  };
  addBorderSkirt((i) => i, false);
  addBorderSkirt((i) => N * (N + 1) + i, true);
  addBorderSkirt((j) => j * (N + 1), true);
  addBorderSkirt((j) => j * (N + 1) + N, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  return { geo, ctrl };
}

/**
 * Uncut Manhattan bedrock/subgrade shield beneath inland land cells.
 * Never uses alpha discard, stays safely below tunnels, prevents any micro-seam from ever showing
 * ocean underneath Manhattan, and provides hardware Early-Z occlusion over the global water plane.
 */
export function buildSubgrade(w: WorldData, net: RoadNet, cx: number, cz: number): THREE.BufferGeometry | null {
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const step = 32, N = CHUNK / step;
  const tunnelSegs: number[] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const pk of net.segsByChunk.get(chunkKey(cx + a, cz + b)) || []) {
      const r = Math.floor(pk / 65536);
      if (w.rCls[r] <= 7) tunnelSegs.push(pk);
    }
  }
  const chunkLakes = getNaturalParkLakes(w).filter(
    (lk) => lk.wb.bb[2] >= x0 - 40 && lk.wb.bb[0] <= x0 + CHUNK + 40 && lk.wb.bb[3] >= z0 - 40 && lk.wb.bb[1] <= z0 + CHUNK + 40
  );
  const G = new GBuf();
  const vid = new Int32Array((N + 1) * (N + 1)).fill(-1);
  const onLand = new Uint8Array((N + 1) * (N + 1));
  let landCount = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    const o = j * (N + 1) + i;
    if (!landAt(w, x, z)) continue;
    onLand[o] = 1;
    landCount++;
    let y = demAt(w, x, z) - 1.65;
    for (let q = 0; q < tunnelSegs.length; q++) {
      const pk = tunnelSegs[q], r = Math.floor(pk / 65536), seg = pk % 65536, s = w.rStart[r];
      const ax = w.rPts[(s + seg) * 2], az = w.rPts[(s + seg) * 2 + 1];
      const bx = w.rPts[(s + seg + 1) * 2], bz = w.rPts[(s + seg + 1) * 2 + 1];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
      if (Math.hypot(x - (ax + t * dx), z - (az + t * dz)) < net.halfAt(r, seg, t) + 46) {
        const ty = Math.min(net.y[s + seg], net.y[s + seg + 1], net.deckAt(r, seg, t, x, z));
        y = Math.min(y, ty - 1.85);
      }
    }
    for (let q = 0; q < chunkLakes.length; q++) {
      const lk = chunkLakes[q], bb = lk.wb.bb;
      if (x >= bb[0] - 36 && x <= bb[2] + 36 && z >= bb[1] - 36 && z <= bb[3] + 36) {
        y = Math.min(y, lk.minH - 1.85);
      }
    }
    vid[o] = G.vert(x, y, z, 0, 1, 0, 0.16, 0.16, 0.155);
  }
  if (landCount < 4) return null;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + (N + 1), d = c + 1;
    if (!(onLand[a] && onLand[b] && onLand[c] && onLand[d])) continue;
    G.tri(vid[a], vid[c], vid[b]);
    G.tri(vid[b], vid[c], vid[d]);
  }
  return G.toGeometry();
}

export function makeRoadMaskTexture(data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data as any, MASK_RES, MASK_RES, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** inland water (genuine park lakes / ponds / reservoir), piers and docks */
export function buildWaterAndPiers(w: WorldData, cx: number, cz: number, near: boolean, mask: Uint8Array | null): { lakes: GBuf; piers: GBuf } {
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const lakes = new GBuf(), piers = new GBuf();
  for (const lk of getNaturalParkLakes(w)) {
    const { wb, cxm, czm, minH, all, tris } = lk;
    const overlapsChunk = wb.bb[2] >= x0 - 2 && wb.bb[0] <= x0 + CHUNK + 2 && wb.bb[3] >= z0 - 2 && wb.bb[1] <= z0 + CHUNK + 2;
    if (!overlapsChunk) continue;
    if (mask) {
      for (const t of tris) {
        maskTri(mask, x0, z0, all[t[0]].x, all[t[0]].y, all[t[1]].x, all[t[1]].y, all[t[2]].x, all[t[2]].y);
      }
    }
    if (cxm < x0 || cxm >= x0 + CHUNK || czm < z0 || czm >= z0 + CHUNK) continue;
    const y = near ? minH - 0.15 : minH - 0.35;
    const base = lakes.n;
    for (const p of all) lakes.vert(p.x, y, p.y, 0, 1, 0, 0.02, 0.07, 0.09);
    for (const t of tris) {
      lakes.tri(base + t[0], base + t[2], base + t[1]);
    }
    if (near) {
      // Watertight stone/earth shoreline bank + coping lip around lake rings
      for (let ri = 0; ri < wb.rings.length; ri++) {
        const ring = wb.rings[ri];
        const rn = ring.length >> 1;
        for (let k = 0; k < rn; k++) {
          const k2 = (k + 1) % rn;
          const ax = ring[k * 2], az = ring[k * 2 + 1], bx = ring[k2 * 2], bz = ring[k2 * 2 + 1];
          const ex = bx - ax, ez = bz - az, el = Math.hypot(ex, ez) || 1;
          const nx = ez / el, nz = -ex / el;
          const cw = 1.45;
          const oxA = ax + nx * cw, ozA = az + nz * cw, oxB = bx + nx * cw, ozB = bz + nz * cw;
          const hPlus = demAt(w, oxA, ozA) + demAt(w, oxB, ozB);
          const hMinus = demAt(w, ax - nx * cw, az - nz * cw) + demAt(w, bx - nx * cw, bz - nz * cw);
          const sgn = hPlus >= hMinus ? 1 : -1;
          const bx0 = ax + nx * sgn * cw, bz0 = az + nz * sgn * cw;
          const bx1 = bx + nx * sgn * cw, bz1 = bz + nz * sgn * cw;
          const wx0 = ax - nx * sgn * 0.35, wz0 = az - nz * sgn * 0.35;
          const wx1 = bx - nx * sgn * 0.35, wz1 = bz - nz * sgn * 0.35;
          const yaTop = Math.max(y + 0.18, demAt(w, ax, az) + 0.30);
          const ybTop = Math.max(y + 0.18, demAt(w, bx, bz) + 0.30);
          const oyA = Math.max(yaTop, demAt(w, bx0, bz0) + 0.30);
          const oyB = Math.max(ybTop, demAt(w, bx1, bz1) + 0.30);
          const yBot = y - 1.6;
          const v0 = piers.vert(wx0, yBot, wz0, -nx * sgn, 0, -nz * sgn, 0.22, 0.21, 0.19);
          const v1 = piers.vert(wx1, yBot, wz1, -nx * sgn, 0, -nz * sgn, 0.22, 0.21, 0.19);
          const v2 = piers.vert(wx1, ybTop, wz1, -nx * sgn, 0, -nz * sgn, 0.28, 0.27, 0.24);
          const v3 = piers.vert(wx0, yaTop, wz0, -nx * sgn, 0, -nz * sgn, 0.28, 0.27, 0.24);
          piers.tri(v0, v1, v2); piers.tri(v0, v2, v3);
          const c0 = piers.vert(wx0, yaTop, wz0, 0, 1, 0, 0.27, 0.26, 0.23);
          const c1 = piers.vert(wx1, ybTop, wz1, 0, 1, 0, 0.27, 0.26, 0.23);
          const c2 = piers.vert(bx1, oyB, bz1, 0, 1, 0, 0.27, 0.26, 0.23);
          const c3 = piers.vert(bx0, oyA, bz0, 0, 1, 0, 0.27, 0.26, 0.23);
          piers.tri(c0, c1, c2); piers.tri(c0, c2, c3);
          const w0 = piers.vert(bx0, yBot, bz0, nx * sgn, 0, nz * sgn, 0.21, 0.20, 0.18);
          const w1 = piers.vert(bx1, yBot, bz1, nx * sgn, 0, nz * sgn, 0.21, 0.20, 0.18);
          const w2 = piers.vert(bx1, oyB, bz1, nx * sgn, 0, nz * sgn, 0.21, 0.20, 0.18);
          const w3 = piers.vert(bx0, oyA, bz0, nx * sgn, 0, nz * sgn, 0.21, 0.20, 0.18);
          piers.tri(w0, w1, w2); piers.tri(w0, w2, w3);
        }
      }
    }
  }
  // piers & docks
  for (const pr of w.piers) {
    if (pr.kind === 1) continue;
    const p = pr.pts, n = p.length / 2;
    const mx = p[0], mz = p[1];
    if (mx < x0 || mx >= x0 + CHUNK || mz < z0 || mz >= z0 + CHUNK) continue;
    const top = 1.75;
    const wood: [number, number, number] = pr.kind === 0 ? [0.2, 0.16, 0.12] : [0.14, 0.14, 0.14];
    if (pr.closed && n >= 4) {
      const ring = Array.from(p.subarray(0, (n - 1) * 2));
      const m = ring.length / 2;
      const tris = triangulate(ring, m);
      const base = piers.n;
      for (let i = 0; i < m; i++) piers.vert(ring[i * 2], top, ring[i * 2 + 1], 0, 1, 0, wood[0], wood[1], wood[2]);
      for (let t = 0; t < tris.length; t += 3) { piers.tri(base + tris[t], base + tris[t + 2], base + tris[t + 1]); piers.tri(base + tris[t], base + tris[t + 1], base + tris[t + 2]); }
      for (let i = 0; i < m; i += 2) piers.cyl(ring[i * 2], -3, ring[i * 2 + 1], 0.25, 0.25, top + 3, 6, [0.1, 0.08, 0.06], false);
      continue;
    }
    const wd = pr.width > 0 ? pr.width : pr.kind === 0 ? 9 : 5;
    for (let i = 0; i + 1 < n; i++) {
      const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2], bz = p[i * 2 + 3];
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * wd / 2, nz = dx * wd / 2;
      const a = piers.vert(ax - nx, top, az - nz, 0, 1, 0, wood[0], wood[1], wood[2]), b = piers.vert(ax + nx, top, az + nz, 0, 1, 0, wood[0], wood[1], wood[2]);
      const c = piers.vert(bx + nx, top, bz + nz, 0, 1, 0, wood[0], wood[1], wood[2]), d = piers.vert(bx - nx, top, bz - nz, 0, 1, 0, wood[0], wood[1], wood[2]);
      piers.tri(a, b, c); piers.tri(a, c, d); piers.tri(a, c, b); piers.tri(a, d, c);
      // fascia beams
      for (const sg of [1, -1]) {
        const e = piers.vert(ax + nx * sg, top - 0.7, az + nz * sg, nx * sg, 0, nz * sg, 0.1, 0.09, 0.08), f = piers.vert(bx + nx * sg, top - 0.7, bz + nz * sg, nx * sg, 0, nz * sg, 0.1, 0.09, 0.08);
        const g2 = piers.vert(bx + nx * sg, top, bz + nz * sg, nx * sg, 0, nz * sg, 0.1, 0.09, 0.08), h = piers.vert(ax + nx * sg, top, az + nz * sg, nx * sg, 0, nz * sg, 0.1, 0.09, 0.08);
        piers.tri(e, f, g2); piers.tri(e, g2, h); piers.tri(e, g2, f); piers.tri(e, h, g2);
      }
      if (near) for (let s = 0; s < L; s += 7) for (const sg of [1, -1]) piers.cyl(ax + dx * s + nx * sg * 0.9, -3.2, az + dz * s + nz * sg * 0.9, 0.22, 0.22, top + 3.2, 6, [0.08, 0.07, 0.06], false);
    }
  }
  return { lakes, piers };
}

/**
 * Builds the global ocean plane at y = 0 (positioned at -0.05 in World) with inland Manhattan cells
 * (> 32m inside dry land) omitted so sub-sea-level tunnels never flood and inland micro-seams can
 * never expose ocean water underneath the island.
 */
export function buildOceanGeometry(w: WorldData): THREE.BufferGeometry {
  const cell = 64;
  const xMin = w.mx0, zMin = w.mz0;
  const xMax = w.mx0 + w.mnx * w.mcell, zMax = w.mz0 + w.mnz * w.mcell;
  const nx = Math.ceil((xMax - xMin) / cell), nz = Math.ceil((zMax - zMin) / cell);
  const pad = 36;
  const pos: number[] = [];
  const idx: number[] = [];
  const addQuad = (ax: number, az: number, bx: number, bz: number) => {
    const base = pos.length / 3;
    pos.push(ax, 0, az, bx, 0, az, bx, 0, bz, ax, 0, bz);
    idx.push(base, base + 3, base + 2, base, base + 2, base + 1);
  };

  for (let j = 0; j < nz; j++) {
    const z0 = zMin + j * cell, z1 = Math.min(zMax, z0 + cell);
    const mj0 = Math.max(0, Math.floor((z0 - pad - w.mz0) / w.mcell));
    const mj1 = Math.min(w.mnz - 1, Math.ceil((z1 + pad - w.mz0) / w.mcell));
    for (let i = 0; i < nx; i++) {
      const x0 = xMin + i * cell, x1 = Math.min(xMax, x0 + cell);
      const mi0 = Math.max(0, Math.floor((x0 - pad - w.mx0) / w.mcell));
      const mi1 = Math.min(w.mnx - 1, Math.ceil((x1 + pad - w.mx0) / w.mcell));
      let hasWater = false;
      for (let mj = mj0; mj <= mj1 && !hasWater; mj += 2) {
        const row = mj * w.mnx;
        for (let mi = mi0; mi <= mi1; mi += 2) {
          if (w.mask[row + mi] === 0) { hasWater = true; break; }
        }
      }
      if (hasWater) addQuad(x0, z0, x1, z1);
    }
  }

  // 4 outer ocean horizon skirts extending out to ±22,000m around the land-mask bounds
  const R = 22000;
  addQuad(-R, -R, R, zMin);
  addQuad(-R, zMax, R, R);
  addQuad(-R, zMin, xMin, zMax);
  addQuad(xMax, zMin, R, zMax);

  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
