import * as THREE from 'three';
import { WorldData, demAt, landAt } from './data';
import { RoadNet, CHUNK, WX0, WZ0, chunkKey, MASK_RES, maskTri } from './roads';
import { GBuf } from './buf';
import { triangulate } from './buildings';

const PLAZA_TYPES = /Playground|Plaza|Waterfront|Buildings|Courts|Managed|Historic/;

export function buildTerrain(w: WorldData, net: RoadNet, cx: number, cz: number, near: boolean): { geo: THREE.BufferGeometry | null; ctrl: THREE.CanvasTexture } {
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const step = near ? 8 : 16, N = CHUNK / step;
  const drop = near ? 0 : -1.0;
  const pos = new Float32Array((N + 1) * (N + 1) * 3), nrm = new Float32Array((N + 1) * (N + 1) * 3);
  const land = new Uint8Array((N + 1) * (N + 1));
  let any = false;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    const L = landAt(w, x, z);
    const h = demAt(w, x, z);
    const o = j * (N + 1) + i;
    land[o] = L ? 1 : 0;
    if (L) any = true;
    pos[o * 3] = x; pos[o * 3 + 2] = z;
    pos[o * 3 + 1] = L ? h + 0.15 + drop : -4.0;
    const hx = demAt(w, x + 4, z) - demAt(w, x - 4, z), hz = demAt(w, x, z + 4) - demAt(w, x, z - 4);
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
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  return { geo, ctrl };
}

export function makeRoadMaskTexture(data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data as any, MASK_RES, MASK_RES, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** inland water (lakes / ponds / reservoir), piers and docks */
export function buildWaterAndPiers(w: WorldData, cx: number, cz: number, near: boolean, mask: Uint8Array | null): { lakes: GBuf; piers: GBuf } {
  const x0 = WX0 + cx * CHUNK, z0 = WZ0 + cz * CHUNK;
  const lakes = new GBuf(), piers = new GBuf();
  for (const wb of w.water) {
    if (wb.kind !== 0) continue;
    const cxm = (wb.bb[0] + wb.bb[2]) / 2, czm = (wb.bb[1] + wb.bb[3]) / 2;
    if (cxm < x0 || cxm >= x0 + CHUNK || czm < z0 || czm >= z0 + CHUNK) continue;
    const outer = wb.rings[0];
    const n = outer.length / 2;
    if (n < 3) continue;
    let minH = 1e9;
    for (let i = 0; i < n; i++) minH = Math.min(minH, demAt(w, outer[i * 2], outer[i * 2 + 1]));
    const y = near ? minH - 0.15 : minH - 0.7;
    const contour = Array.from({ length: n }, (_, i) => new THREE.Vector2(outer[i * 2], outer[i * 2 + 1]));
    const holes = wb.rings.slice(1).map((r) => Array.from({ length: r.length / 2 }, (_, i) => new THREE.Vector2(r[i * 2], r[i * 2 + 1])));
    const tris = THREE.ShapeUtils.triangulateShape(contour, holes) as number[][];
    const all = [...contour, ...holes.flat()];
    const base = lakes.n;
    for (const p of all) lakes.vert(p.x, y, p.y, 0, 1, 0, 0.02, 0.07, 0.09);
    for (const t of tris) {
      lakes.tri(base + t[0], base + t[2], base + t[1]);
      if (mask) maskTri(mask, x0, z0, all[t[0]].x, all[t[0]].y, all[t[1]].x, all[t[1]].y, all[t[2]].x, all[t[2]].y);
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
