import * as THREE from 'three';
import { CityBuildingData } from './cityModel';
import { BldgBuf } from './buf';
import { RoofProps, simplifyRing } from './buildings';

const TYPE_BY_STYLE = [4, 5, 5, 0, 6, 6, 1, 4, 2, 4, 3, 10, 10, 5, 4, 4, 4, 2];
const BW = [2.8, 3.0, 3.5, 3.0, 3.2, 3.4, 3.1, 5.0, 3.9, 3.0, 6.0];
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const hashId = (id: number) => {
  let h = Math.imul(id >>> 0, 2654435761) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return h >>> 0;
};

interface PolyRef { s: number; n: number; a2: number; area: number; minx: number; maxx: number; minz: number; maxz: number; isHole: boolean }
interface PolySet { polys: PolyRef[]; outer: PolyRef; holes: PolyRef[]; extras: PolyRef[] }

function pipData(d: CityBuildingData, s: number, n: number, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = d.pts[(s + i) * 2], zi = d.pts[(s + i) * 2 + 1];
    const xj = d.pts[(s + j) * 2], zj = d.pts[(s + j) * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function getPolys(d: CityBuildingData, i: number): PolySet | null {
  const p0 = d.bPolyStart[i], p1 = d.bPolyStart[i + 1];
  const polys: PolyRef[] = [];
  for (let p = p0; p < p1; p++) {
    const s = d.polyStart[p], e = d.polyStart[p + 1], n = e - s;
    if (n < 3) continue;
    let a2 = 0, minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const x = d.pts[(s + k) * 2], z = d.pts[(s + k) * 2 + 1];
      const xj = d.pts[(s + j) * 2], zj = d.pts[(s + j) * 2 + 1];
      a2 += x * zj - xj * z;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (z < minz) minz = z; if (z > maxz) maxz = z;
    }
    const area = Math.abs(a2 / 2);
    if (area < 0.05) continue;
    polys.push({ s, n, a2, area, minx, maxx, minz, maxz, isHole: false });
  }
  if (!polys.length) return null;
  let oi = 0;
  for (let k = 1; k < polys.length; k++) if (polys[k].area > polys[oi].area) oi = k;
  const outer = polys[oi];
  const holes: PolyRef[] = [], extras: PolyRef[] = [];
  for (let k = 0; k < polys.length; k++) {
    if (k === oi) continue;
    const p = polys[k];
    const hole = pipData(d, outer.s, outer.n, d.pts[p.s * 2], d.pts[p.s * 2 + 1]);
    p.isHole = hole;
    if (hole) holes.push(p); else extras.push(p);
  }
  return { polys, outer, holes, extras };
}

interface SiteStyle { type: number; fh: number; bw: number; seed: number; storeStreet: boolean; wall: [number, number, number]; roof: [number, number, number] }

function styleOf(d: CityBuildingData, i: number): SiteStyle {
  const off = i * 6;
  const style = d.info[off], wall = d.info[off + 1], floors = d.info[off + 4], use = d.info[off + 5];
  let type = TYPE_BY_STYLE[style] ?? 4;
  if (wall === 14 || style === 10) type = 3;
  else if (style === 11 || style === 12 || use === 7 || use === 8) type = 10;
  else if (wall === 15 || wall === 16) type = (type === 10 || type === 3) ? type : 8;
  else if (wall === 12 && (type === 0 || type === 1 || type === 6)) type = 4;
  else if ((wall === 7 || wall === 9 || wall === 10 || wall === 11) && (type === 0 || type === 1)) type = 2;
  else if (wall === 8) type = 6;
  else if (style === 16) type = 4;
  const height = Math.max(2.5, d.yTop[i] - d.yBase[i]);
  const fl = Math.max(1, floors);
  const gh = d.groundH[i] / 100;
  let fh = fl > 1 ? (height - Math.min(gh, height * 0.35)) / (fl - 1) : height;
  fh = clamp(fh, 2.7, 4.4);
  const h = hashId(d.bId[i]);
  let bw = BW[type] * (0.94 + (((h >>> 8) & 255) / 255) * 0.12);
  if (type === 3) bw = 2.15 + (((h >>> 8) & 255) / 255) * 0.55;
  let seed = h & 255;
  if (d.flags[i] & 16) seed = Math.max(seed, 118); // site FireEscape flag
  return {
    type, fh, bw, seed,
    storeStreet: use === 2 || use === 4,
    wall: [d.wallRGB[i * 3], d.wallRGB[i * 3 + 1], d.wallRGB[i * 3 + 2]],
    roof: [d.roofRGB[i * 3], d.roofRGB[i * 3 + 1], d.roofRGB[i * 3 + 2]],
  };
}

function addWallsRef(B: BldgBuf, d: CityBuildingData, ref: PolyRef, yb: number, yt: number, baseY: number, col: number[], sty4: number[], storeStreet: boolean) {
  const n = ref.n, s = ref.s;
  const outSign = (ref.a2 > 0 ? 1 : -1) * (ref.isHole ? -1 : 1);
  let u = 0;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const ax = d.pts[(s + k) * 2], az = d.pts[(s + k) * 2 + 1];
    const bx = d.pts[(s + k2) * 2], bz = d.pts[(s + k2) * 2 + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.04) continue;
    const nx = outSign * dz / L, nz = -outSign * dx / L;
    const ef = ref.isHole ? 0 : d.edgeFlags[s + k];
    const alpha = (ef & 1) || (storeStreet && (ef & 2)) ? 255 : 0;
    const vb = yb - baseY, vt = yt - baseY;
    const a = B.vert(ax, yb, az, nx, 0, nz, col, alpha, u, vb, sty4);
    const b = B.vert(bx, yb, bz, nx, 0, nz, col, alpha, u + L, vb, sty4);
    const c = B.vert(bx, yt, bz, nx, 0, nz, col, alpha, u + L, vt, sty4);
    const dd = B.vert(ax, yt, az, nx, 0, nz, col, alpha, u, vt, sty4);
    if (outSign > 0) { B.tri(a, c, b); B.tri(a, dd, c); }
    else { B.tri(a, b, c); B.tri(a, c, dd); }
    u += L;
  }
}

function addRoofVert(B: BldgBuf, x: number, y: number, z: number, nx: number, ny: number, nz: number, col: number[], sty4: number[]) {
  // Roof faces are classified in the facade shader by normal.y; lift steep spire faces into the roof branch.
  if (ny < 0.65) ny = 0.65;
  return B.vert(x, y, z, nx, ny, nz, col, 0, 0, 0, sty4);
}

function addRoofTri(B: BldgBuf, a: number[], b: number[], c: number[], col: number[], sty4: number[], cx: number, cz: number) {
  let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const L = Math.hypot(nx, ny, nz);
  if (L < 1e-8) return;
  nx /= L; ny /= L; nz /= L;
  if (ny < -1e-4) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
  else if (Math.abs(ny) <= 1e-4) {
    const fx = (a[0] + b[0] + c[0]) / 3 - cx, fz = (a[2] + b[2] + c[2]) / 3 - cz;
    if (nx * fx + nz * fz < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
  }
  const i0 = addRoofVert(B, a[0], a[1], a[2], nx, ny, nz, col, sty4);
  const i1 = addRoofVert(B, b[0], b[1], b[2], nx, ny, nz, col, sty4);
  const i2 = addRoofVert(B, c[0], c[1], c[2], nx, ny, nz, col, sty4);
  B.tri(i0, i1, i2);
}

function addQuad(B: BldgBuf, a: number[], b: number[], c: number[], d: number[], col: number[], sty4: number[], cx: number, cz: number) {
  addRoofTri(B, a, b, c, col, sty4, cx, cz);
  addRoofTri(B, a, c, d, col, sty4, cx, cz);
}

function addFlatCapWithHoles(B: BldgBuf, d: CityBuildingData, outer: PolyRef, holes: PolyRef[], y: number, col: number[], sty4: number[]) {
  const flat: number[] = [];
  const contour: THREE.Vector2[] = [];
  for (let k = 0; k < outer.n; k++) {
    const x = d.pts[(outer.s + k) * 2], z = d.pts[(outer.s + k) * 2 + 1];
    flat.push(x, z); contour.push(new THREE.Vector2(x, z));
  }
  const holeV: THREE.Vector2[][] = [];
  for (const h of holes) {
    const hv: THREE.Vector2[] = [];
    for (let k = 0; k < h.n; k++) {
      const x = d.pts[(h.s + k) * 2], z = d.pts[(h.s + k) * 2 + 1];
      flat.push(x, z); hv.push(new THREE.Vector2(x, z));
    }
    holeV.push(hv);
  }
  let faces: number[][];
  try { faces = THREE.ShapeUtils.triangulateShape(contour, holeV); } catch { faces = []; }
  if (!faces.length) return;
  const ids: number[] = [];
  for (let k = 0; k < flat.length / 2; k++) {
    ids.push(B.vert(flat[k * 2], y, flat[k * 2 + 1], 0, 1, 0, col, 0, flat[k * 2], flat[k * 2 + 1], sty4));
  }
  for (const f of faces) {
    const a = f[0], b = f[1], c = f[2];
    const cr = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[c * 2] - flat[a * 2]) * (flat[b * 2 + 1] - flat[a * 2 + 1]);
    if (cr > 0) B.tri(ids[a], ids[c], ids[b]); else B.tri(ids[a], ids[b], ids[c]);
  }
}

function addFlatCapSimple(B: BldgBuf, d: CityBuildingData, ref: PolyRef, y: number, col: number[], sty4: number[]) {
  const flat: number[] = [];
  for (let k = 0; k < ref.n; k++) flat.push(d.pts[(ref.s + k) * 2], d.pts[(ref.s + k) * 2 + 1]);
  let faces: number[][];
  try {
    const contour = [];
    for (let k = 0; k < ref.n; k++) contour.push(new THREE.Vector2(flat[k * 2], flat[k * 2 + 1]));
    faces = THREE.ShapeUtils.triangulateShape(contour, []);
  } catch { return; }
  if (!faces.length) return;
  const ids: number[] = [];
  for (let k = 0; k < ref.n; k++) ids.push(B.vert(flat[k * 2], y, flat[k * 2 + 1], 0, 1, 0, col, 0, flat[k * 2], flat[k * 2 + 1], sty4));
  for (const f of faces) {
    const a = f[0], b = f[1], c = f[2];
    const cr = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[c * 2] - flat[a * 2]) * (flat[b * 2 + 1] - flat[a * 2 + 1]);
    if (cr > 0) B.tri(ids[a], ids[c], ids[b]); else B.tri(ids[a], ids[b], ids[c]);
  }
}

function addParapet(B: BldgBuf, d: CityBuildingData, outer: PolyRef, yRoof: number, yTop: number, col: number[], sty4: number[]) {
  const n = outer.n, s = outer.s;
  const outSign = outer.a2 > 0 ? 1 : -1;
  const rc = [Math.min(255, Math.round(col[0] * 1.25)), Math.min(255, Math.round(col[1] * 1.25)), Math.min(255, Math.round(col[2] * 1.25))];
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const ax = d.pts[(s + k) * 2], az = d.pts[(s + k) * 2 + 1];
    const bx = d.pts[(s + k2) * 2], bz = d.pts[(s + k2) * 2 + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.05) continue;
    const ox = outSign * dz / L, oz = -outSign * dx / L;
    const nx = -ox, nz = -oz;
    const a = B.vert(ax, yRoof, az, nx, 0.65, nz, rc, 0, 0, 0, sty4);
    const b = B.vert(bx, yRoof, bz, nx, 0.65, nz, rc, 0, 0, 0, sty4);
    const c = B.vert(bx, yTop, bz, nx, 0.65, nz, rc, 0, 0, 0, sty4);
    const dd = B.vert(ax, yTop, az, nx, 0.65, nz, rc, 0, 0, 0, sty4);
    if (outSign > 0) { B.tri(a, b, c); B.tri(a, c, dd); } else { B.tri(a, c, b); B.tri(a, dd, c); }
    // coping strip
    const ix = -ox * 0.35, iz = -oz * 0.35;
    const e = B.vert(ax, yTop + 0.001, az, 0, 1, 0, rc, 0, 0, 0, sty4);
    const f = B.vert(bx, yTop + 0.001, bz, 0, 1, 0, rc, 0, 0, 0, sty4);
    const g = B.vert(bx + ix, yTop + 0.001, bz + iz, 0, 1, 0, rc, 0, 0, 0, sty4);
    const hh = B.vert(ax + ix, yTop + 0.001, az + iz, 0, 1, 0, rc, 0, 0, 0, sty4);
    if (outSign > 0) { B.tri(e, g, f); B.tri(e, hh, g); } else { B.tri(e, f, g); B.tri(e, g, hh); }
  }
}

function addPitchedRoof(B: BldgBuf, d: CityBuildingData, outer: PolyRef, shape: number, roofH: number, roofDir: number, yTop: number, col: number[], sty4: number[]) {
  const n = outer.n, s = outer.s;
  const xs: number[] = [], zs: number[] = [];
  let cx = 0, cz = 0, minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (let k = 0; k < n; k++) {
    const x = d.pts[(s + k) * 2], z = d.pts[(s + k) * 2 + 1];
    xs.push(x); zs.push(z); cx += x; cz += z;
    if (x < minx) minx = x; if (x > maxx) maxx = x; if (z < minz) minz = z; if (z > maxz) maxz = z;
  }
  cx /= n; cz /= n;
  const span = Math.hypot(maxx - minx, maxz - minz);
  const apex = [cx, yTop + roofH, cz];
  const base = (k: number): number[] => [xs[k], yTop, zs[k]];

  // Very tall rises on small rings are spires / needle crowns.
  if (roofH > span * 2.2) {
    for (let k = 0; k < n; k++) addRoofTri(B, base(k), base((k + 1) % n), apex, col, sty4, cx, cz);
    return;
  }
  if (shape === 3) { // Pyramid
    for (let k = 0; k < n; k++) addRoofTri(B, base(k), base((k + 1) % n), apex, col, sty4, cx, cz);
    return;
  }
  if (shape === 1 || shape === 2) { // Gabled / Hipped
    let bi = 0, bd = -1;
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n, dx = xs[k2] - xs[k], dz = zs[k2] - zs[k], L = dx * dx + dz * dz;
      if (L > bd) { bd = L; bi = k; }
    }
    const k2 = (bi + 1) % n;
    let ux = xs[k2] - xs[bi], uz = zs[k2] - zs[bi];
    const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const vx = -uz, vz = ux;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let k = 0; k < n; k++) {
      const px = xs[k] - cx, pz = zs[k] - cz;
      const pu = px * ux + pz * uz, pv = px * vx + pz * vz;
      if (pu < u0) u0 = pu; if (pu > u1) u1 = pu;
      if (pv < v0) v0 = pv; if (pv > v1) v1 = pv;
    }
    const vmid = (v0 + v1) / 2;
    const P = (u: number, v: number, y: number) => [cx + u * ux + v * vx, y, cz + u * uz + v * vz];
    const inset = shape === 2 ? Math.min((u1 - u0) * 0.26, (v1 - v0) * 0.55) : 0;
    const c00 = P(u0, v0, yTop), c10 = P(u1, v0, yTop), c11 = P(u1, v1, yTop), c01 = P(u0, v1, yTop);
    const r0 = P(u0 + inset, vmid, yTop + roofH), r1 = P(u1 - inset, vmid, yTop + roofH);
    addQuad(B, c00, c10, r1, r0, col, sty4, cx, cz);
    addQuad(B, c11, c01, r0, r1, col, sty4, cx, cz);
    addRoofTri(B, c01, c00, r0, col, sty4, cx, cz);
    addRoofTri(B, c10, c11, r1, col, sty4, cx, cz);
    return;
  }
  if (shape === 4) { // Dome
    const levels = [0, 0.34, 0.66, 0.88];
    const scales = [1, 0.86, 0.62, 0.3];
    const rings: number[][][] = levels.map((lv, li) => {
      const sc = scales[li], y = yTop + roofH * lv;
      const ring: number[][] = [];
      for (let k = 0; k < n; k++) ring.push([cx + (xs[k] - cx) * sc, y, cz + (zs[k] - cz) * sc]);
      return ring;
    });
    for (let li = 0; li + 1 < rings.length; li++) {
      for (let k = 0; k < n; k++) {
        const k2 = (k + 1) % n;
        addQuad(B, rings[li][k], rings[li][k2], rings[li + 1][k2], rings[li + 1][k], col, sty4, cx, cz);
      }
    }
    const last = rings[rings.length - 1];
    for (let k = 0; k < n; k++) addRoofTri(B, last[k], last[(k + 1) % n], apex, col, sty4, cx, cz);
    return;
  }
  if (shape === 5) { // Mansard
    const sc = 0.8, yR = yTop + roofH;
    const inner: number[][] = [];
    for (let k = 0; k < n; k++) inner.push([cx + (xs[k] - cx) * sc, yR, cz + (zs[k] - cz) * sc]);
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      addQuad(B, base(k), base(k2), inner[k2], inner[k], col, sty4, cx, cz);
    }
    for (let k = 1; k + 1 < n; k++) addRoofTri(B, inner[0], inner[k], inner[k + 1], col, sty4, cx, cz);
    return;
  }
  // Skillion / Round / fallback
  let dx = 0, dz = 0;
  if (shape === 6) {
    const ang = (roofDir ? roofDir - 1 : 0) / 255 * Math.PI * 2;
    dx = Math.sin(ang); dz = -Math.cos(ang);
  } else { dx = 1; dz = 0; }
  let pmin = 1e9, pmax = -1e9;
  for (let k = 0; k < n; k++) { const t = xs[k] * dx + zs[k] * dz; if (t < pmin) pmin = t; if (t > pmax) pmax = t; }
  const inv = 1 / Math.max(0.01, pmax - pmin);
  const contour: THREE.Vector2[] = [];
  for (let k = 0; k < n; k++) contour.push(new THREE.Vector2(xs[k], zs[k]));
  let faces: number[][] = [];
  try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch { faces = []; }
  if (shape === 7) {
    // Round roof: shrink top ring toward a short apex ring.
    const sc = 0.22, yR = yTop + roofH;
    const inner: number[][] = [];
    for (let k = 0; k < n; k++) inner.push([cx + (xs[k] - cx) * sc, yR, cz + (zs[k] - cz) * sc]);
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      addQuad(B, base(k), base(k2), inner[k2], inner[k], col, sty4, cx, cz);
    }
    for (let k = 1; k + 1 < n; k++) addRoofTri(B, inner[0], inner[k], inner[k + 1], col, sty4, cx, cz);
    return;
  }
  for (const f of faces) {
    const pts = f.map((idx) => [xs[idx], yTop + roofH * ((xs[idx] * dx + zs[idx] * dz - pmin) * inv), zs[idx]]);
    addRoofTri(B, pts[0], pts[1], pts[2], col, sty4, cx, cz);
  }
}

function genSiteRoofProps(d: CityBuildingData, i: number, outer: PolyRef, yRoof: number, height: number, type: number, P: RoofProps) {
  const minx = outer.minx, maxx = outer.maxx, minz = outer.minz, maxz = outer.maxz;
  const area = (maxx - minx) * (maxz - minz) * 0.6;
  if (area < 24) return;
  let rs = (d.bId[i] * 7919 + 13) | 0;
  const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) | 0; return ((rs >>> 0) % 100000) / 100000; };
  let bl = 0, ang = 0;
  for (let k = 0; k < outer.n; k++) {
    const k2 = (k + 1) % outer.n;
    const ax = d.pts[(outer.s + k) * 2], az = d.pts[(outer.s + k) * 2 + 1];
    const bx = d.pts[(outer.s + k2) * 2], bz = d.pts[(outer.s + k2) * 2 + 1];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    if (L > bl) { bl = L; ang = Math.atan2(-dz, dx); }
  }
  const inside = (): [number, number] | null => {
    for (let t = 0; t < 16; t++) {
      const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz);
      if (!pipData(d, outer.s, outer.n, x, z)) continue;
      let ok = true;
      for (let k = 0; k < outer.n && ok; k++) {
        const k2 = (k + 1) % outer.n;
        const ax = d.pts[(outer.s + k) * 2], az = d.pts[(outer.s + k) * 2 + 1];
        const bx = d.pts[(outer.s + k2) * 2], bz = d.pts[(outer.s + k2) * 2 + 1];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        let tt = ((x - ax) * dx + (z - az) * dz) / L2; tt = Math.max(0, Math.min(1, tt));
        if (Math.hypot(x - ax - tt * dx, z - az - tt * dz) < 1.5) ok = false;
      }
      if (ok) return [x, z];
    }
    return null;
  };
  const nb = Math.min(8, 1 + Math.floor(area / 130));
  for (let k = 0; k < nb; k++) {
    const p = inside(); if (!p) continue;
    const big = k === 0 && height > 18;
    const sx = big ? 3.2 + rnd() * 2.5 : 1.2 + rnd() * 3.2;
    const sz = big ? 3 + rnd() * 2.5 : 1.0 + rnd() * 2.6;
    const sy = big ? 2.8 + rnd() * 1.2 : 0.8 + rnd() * 1.6;
    const shade = big ? 0.78 : 0.5 + rnd() * 0.5;
    P.box.push(p[0], yRoof, p[1], sx, sy, sz, ang + (rnd() < 0.2 ? 0.4 : 0), shade);
  }
  const tower = d.flags[i] & 32;
  if ((tower || (height > 12 && height < 95 && type !== 3 && type !== 9 && type !== 7 && rnd() < 0.55 && area > 80)) && type !== 3) {
    const p = inside(); if (p) P.tank.push(p[0], yRoof, p[1], 1, 1, 1, rnd() * 6, 0.45 + rnd() * 0.25);
  }
  if (height > 70) {
    const p = inside();
    if (p) P.mast.push(p[0], yRoof, p[1], 1, height > 200 ? 28 + rnd() * 20 : 6 + rnd() * 14, 1, 0, 0.6);
  }
  if (rnd() < 0.16) { const p = inside(); if (p) P.dish.push(p[0], yRoof, p[1], 1, 1, 1, rnd() * 6, 0.85); }
}

export function buildBikeNear(d: CityBuildingData, i: number, B: BldgBuf, props: RoofProps) {
  const ps = getPolys(d, i);
  if (!ps) return;
  const st = styleOf(d, i);
  const sty4 = [st.type, Math.round(st.fh * 10), Math.round(st.bw * 10), st.seed];
  const baseY = d.yBase[i], yTop = d.yTop[i];
  const yb = baseY - 3.2;
  for (const ref of ps.polys) {
    addWallsRef(B, d, ref, yb, yTop, baseY, st.wall, sty4, st.storeStreet);
  }
  const roofShape = d.info[i * 6 + 2], roofDir = d.info[i * 6 + 3], rise = d.roofH[i];
  const wallH = Math.max(2.5, yTop - baseY);
  if (roofShape === 0 || rise <= 0.05) {
    const parapet = wallH > 7 ? 0.9 : 0;
    const yRoof = yTop - parapet;
    addFlatCapWithHoles(B, d, ps.outer, ps.holes, yRoof, st.roof, sty4);
    for (const ex of ps.extras) addFlatCapSimple(B, d, ex, yRoof, st.roof, sty4);
    if (parapet > 0) addParapet(B, d, ps.outer, yRoof, yTop, st.roof, sty4);
    genSiteRoofProps(d, i, ps.outer, yRoof, wallH, st.type, props);
  } else {
    addPitchedRoof(B, d, ps.outer, roofShape, rise, roofDir, yTop, st.roof, sty4);
    for (const ex of ps.extras) addFlatCapSimple(B, d, ex, yTop, st.roof, sty4);
  }
}

export function buildBikeFar(d: CityBuildingData, i: number, B: BldgBuf) {
  const ps = getPolys(d, i);
  if (!ps) return;
  const st = styleOf(d, i);
  const sty4 = [st.type, Math.round(st.fh * 10), Math.round(st.bw * 10), st.seed];
  const baseY = d.yBase[i], yTop = d.yTop[i];
  const yb = baseY - 2.0;
  const outer = ps.outer;
  const tol = (yTop - baseY) > 150 ? 0.6 : (yTop - baseY) > 40 ? 1.2 : 2.2;
  const flat: number[] = [];
  for (let k = 0; k < outer.n; k++) flat.push(d.pts[(outer.s + k) * 2], d.pts[(outer.s + k) * 2 + 1]);
  const simp = outer.n > 5 ? simplifyRing(flat, tol) : flat;
  const n = simp.length / 2;
  if (n < 3) return;
  // walls
  let a2 = 0;
  for (let k = 0; k < n; k++) { const j = (k + 1) % n; a2 += simp[k * 2] * simp[j * 2 + 1] - simp[j * 2] * simp[k * 2 + 1]; }
  const outSign = a2 > 0 ? 1 : -1;
  let u = 0;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const ax = simp[k * 2], az = simp[k * 2 + 1], bx = simp[k2 * 2], bz = simp[k2 * 2 + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.04) continue;
    const nx = outSign * dz / L, nz = -outSign * dx / L;
    const vb = yb - baseY, vt = yTop - baseY;
    const a = B.vert(ax, yb, az, nx, 0, nz, st.wall, 0, u, vb, sty4);
    const b = B.vert(bx, yb, bz, nx, 0, nz, st.wall, 0, u + L, vb, sty4);
    const c = B.vert(bx, yTop, bz, nx, 0, nz, st.wall, 0, u + L, vt, sty4);
    const dd = B.vert(ax, yTop, az, nx, 0, nz, st.wall, 0, u, vt, sty4);
    if (outSign > 0) { B.tri(a, c, b); B.tri(a, dd, c); } else { B.tri(a, b, c); B.tri(a, c, dd); }
    u += L;
  }
  // roof
  const roofShape = d.info[i * 6 + 2], roofDir = d.info[i * 6 + 3], rise = d.roofH[i];
  if (roofShape === 0 || rise <= 0.05) {
    // simple flat cap
    const contour: THREE.Vector2[] = [];
    for (let k = 0; k < n; k++) contour.push(new THREE.Vector2(simp[k * 2], simp[k * 2 + 1]));
    let faces: number[][] = [];
    try { faces = THREE.ShapeUtils.triangulateShape(contour, []); } catch { faces = []; }
    if (faces.length) {
      const ids: number[] = [];
      for (let k = 0; k < n; k++) ids.push(B.vert(simp[k * 2], yTop, simp[k * 2 + 1], 0, 1, 0, st.roof, 0, simp[k * 2], simp[k * 2 + 1], sty4));
      for (const f of faces) {
        const a = f[0], b = f[1], c = f[2];
        const cr = (simp[b * 2] - simp[a * 2]) * (simp[c * 2 + 1] - simp[a * 2 + 1]) - (simp[c * 2] - simp[a * 2]) * (simp[b * 2 + 1] - simp[a * 2 + 1]);
        if (cr > 0) B.tri(ids[a], ids[c], ids[b]); else B.tri(ids[a], ids[b], ids[c]);
      }
    }
  } else {
    addPitchedRoof(B, d, outer, roofShape, rise, roofDir, yTop, st.roof, sty4);
  }
}
