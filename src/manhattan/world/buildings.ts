import * as THREE from 'three';
import { WorldData, hash2, demAt, landAt } from './data';
import { BldgBuf } from './buf';
import { hoodAt, HoodKind } from './hoods';
import { SIDEWALK } from './roads';

export interface Override { col?: [number, number, number]; type?: number; fh?: number; bw?: number; store?: boolean; h?: number; hidden?: boolean; roof?: [number, number, number]; noProps?: boolean }

export interface Style { type: number; fh: number; bw: number; col: [number, number, number]; store: boolean; roof: [number, number, number]; seed: number; hood: HoodKind }

const PAL = {
  brickRed: [132, 66, 50], brickBrown: [110, 72, 54], brickBuff: [172, 146, 104], brickOrange: [156, 90, 58], limestone: [190, 178, 154],
  stoneGray: [152, 148, 140], brownstone: [112, 74, 56], concrete: [142, 140, 134], glassBlue: [104, 136, 160], glassDark: [74, 88, 102],
  glassGreen: [96, 132, 124], glassBlack: [44, 48, 54], white: [204, 204, 198], terra: [176, 130, 100], castCream: [190, 180, 156], castGrey: [124, 132, 126],
  castGreen: [88, 106, 96], dkBrick: [92, 56, 46], sand: [196, 176, 138],
} as const;
type C3 = [number, number, number];
const pick = <T,>(arr: T[], r: number): T => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
const vary = (c: readonly number[], r: number, amt = 0.1): C3 => {
  const k = 1 + (r - 0.5) * amt * 2;
  return [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * (0.98 + (r * 7.3) % 0.04) * k)), Math.min(255, Math.round(c[2] * k))];
};

const ROOFS: C3[] = [[64, 64, 62], [74, 72, 68], [96, 94, 90], [58, 60, 62], [112, 108, 100], [70, 84, 66], [128, 70, 56]];

export function pickStyle(w: WorldData, i: number, ov?: Override): Style {
  const h = ov?.h ?? w.bH[i], yr = w.bYear[i], use = w.bUse[i], cls = w.bCls[i];
  const cx = (w.bBB[i * 4] + w.bBB[i * 4 + 2]) / 2, cz = (w.bBB[i * 4 + 1] + w.bBB[i * 4 + 3]) / 2;
  const hood = hoodAt(cx, cz).kind;
  const r1 = hash2(i, 11), r2 = hash2(i, 23), r3 = hash2(i, 37), r4 = hash2(i, 51);
  const old = yr > 0 && yr < 1945, mid = yr >= 1945 && yr < 1990, modern = yr >= 1990;
  let t = 1, pal: readonly number[] = PAL.brickRed, store = false;
  const brickSet = [PAL.brickRed, PAL.brickBrown, PAL.brickBuff, PAL.brickOrange, PAL.dkBrick, PAL.brickRed];
  const curtainSet = [PAL.glassBlue, PAL.glassDark, PAL.glassGreen, PAL.glassBlack, PAL.glassBlue, PAL.white];
  switch (use) {
    case 1: t = h > 14 ? 1 : 6; pal = hood === 'harlem' || hood === 'ues' || hood === 'village' ? pick([PAL.brownstone, PAL.brownstone, PAL.limestone, PAL.brickBrown, PAL.brickRed], r1) : pick(brickSet, r1); break;
    case 2: t = h > 22 ? 1 : 0; pal = pick(brickSet, r1); store = r2 < (hood === 'lowereast' || hood === 'chinatown' || hood === 'village' ? 0.45 : 0.15); break;
    case 3:
      if (old || yr === 0) { t = 1; pal = hood === 'ues' || hood === 'uws' ? pick([PAL.limestone, PAL.brickBuff, PAL.brickBuff, PAL.stoneGray, PAL.brickOrange], r1) : pick(brickSet, r1); }
      else if (modern && h > 60) { t = r2 < 0.2 ? 8 : 3; pal = pick(curtainSet, r1); }
      else { t = r2 < 0.65 ? 4 : 1; pal = pick([PAL.brickBuff, PAL.white, PAL.concrete, PAL.brickOrange, PAL.sand], r1); }
      break;
    case 4:
      store = true;
      if (old || yr === 0) { t = h > 30 ? 1 : 0; pal = pick(brickSet, r1); }
      else { t = h > 50 && modern ? 3 : 4; pal = h > 50 && modern ? pick(curtainSet, r1) : pick([PAL.brickBuff, PAL.concrete, PAL.white, PAL.brickOrange], r1); }
      break;
    case 5:
      if (h < 22) { t = 5; store = r2 < 0.7; pal = pick([PAL.brickBuff, PAL.brickRed, PAL.concrete, PAL.limestone, PAL.brickBrown], r1); }
      else if (yr > 0 && yr < 1942) { t = 2; pal = pick([PAL.limestone, PAL.limestone, PAL.stoneGray, PAL.brickBuff, PAL.terra, PAL.sand], r1); store = r2 < 0.6; }
      else if (mid || yr === 0) { t = r2 < 0.6 ? 4 : 3; pal = pick([PAL.glassDark, PAL.concrete, PAL.stoneGray, PAL.glassBlue, PAL.white, PAL.glassBlack], r1); }
      else { t = 3; pal = pick(curtainSet, r1); }
      if (h > 80 && hood === 'midtown' && modern) { t = r3 < 0.15 ? 9 : 3; }
      break;
    case 6: t = 5; pal = pick([PAL.brickRed, PAL.brickBrown, PAL.concrete, PAL.brickBuff, PAL.dkBrick], r1); break;
    case 7: t = h > 12 ? 4 : 7; pal = pick([PAL.concrete, PAL.concrete, PAL.stoneGray, PAL.brickBuff], r1); break;
    case 8:
      if (cls === 23) { t = 1; pal = pick([PAL.brickBuff, PAL.brickRed, PAL.limestone], r1); }
      else if (cls === 9) { t = 4; pal = pick([PAL.white, PAL.brickBuff, PAL.concrete], r1); }
      else if (cls === 13) { t = 10; pal = pick([PAL.stoneGray, PAL.brownstone, PAL.limestone], r1); }
      else if (cls === 25) { t = 2; pal = PAL.limestone; }
      else { t = old ? 1 : 4; pal = pick([PAL.brickBuff, PAL.limestone, PAL.concrete, PAL.brickRed], r1); }
      break;
    case 9: case 10: case 11: t = 7; pal = PAL.concrete; break;
    default: t = h > 60 ? 3 : h > 25 ? 4 : 5; pal = h > 60 ? pick(curtainSet, r1) : pick([PAL.concrete, PAL.brickBuff, PAL.brickRed], r1); store = r2 < 0.4;
  }
  if (cls === 8 /* H hotel */) { t = old ? 2 : 3; pal = old ? PAL.limestone : pick(curtainSet, r1); store = true; }
  if (cls === 7 /* G garage */ || w.bKind[i] === 1) { t = 7; pal = PAL.concrete; store = false; }
  if (cls === 6 /* F factory */ || cls === 12 /* L loft */) { t = 5; pal = pick(brickSet, r1); }
  if (cls === 10 /* J theatre */) { t = 2; pal = PAL.terra; store = true; }
  if (cls === 11 /* K store */) { t = 5; store = true; }
  if (cls === 19 /* S mixed */) { store = true; if (!old) t = Math.max(t, 4); }
  if (cls === 13 /* M church */) { t = 10; pal = pick([PAL.stoneGray, PAL.brownstone, PAL.limestone], r1); store = false; }
  // neighbourhood character
  if ((hood === 'soho' || hood === 'tribeca') && h < 45 && (use === 4 || use === 5 || use === 6 || use === 2) && (old || yr === 0)) {
    t = 5; store = true; pal = pick([PAL.castCream, PAL.castGrey, PAL.castGreen, PAL.castCream, PAL.brickBuff, PAL.brickRed], r1);
  }
  if (hood === 'tribeca' && use === 6) { t = 5; pal = pick([PAL.brickRed, PAL.brickBuff, PAL.brickBrown], r1); }
  if (hood === 'campus' && h < 60 && (use === 8 || use === 3)) { t = 1; pal = pick([PAL.brickRed, PAL.brickBuff, PAL.limestone], r1); }
  if (hood === 'fidi' && old && h > 40 && use !== 3) { t = 2; pal = pick([PAL.limestone, PAL.stoneGray, PAL.limestone, PAL.terra], r1); }
  if (hood === 'harlem' && use === 3 && old) pal = pick([PAL.brickBuff, PAL.brickRed, PAL.brownstone, PAL.limestone], r1);
  if (hood === 'bpc' && !old) { t = h > 40 ? 3 : 4; pal = pick([PAL.brickBuff, PAL.glassBlue, PAL.limestone, PAL.sand], r1); }
  if (hood === 'gramercy' && yr >= 1945 && yr < 1955 && use === 3) { t = 0; pal = PAL.brickOrange; }
  if (ov?.type !== undefined) t = ov.type;
  if (ov?.col) pal = ov.col;
  if (ov?.store !== undefined) store = ov.store;
  if (h < 5.5) store = false;
  const FH = [3.0, 3.35, 4.1, 4.0, 3.9, 4.6, 3.5, 3.1, 4.1, 3.9, 6.5];
  const BW = [2.8, 3.0, 3.5, 3.0, 3.2, 3.4, 3.1, 5.0, 3.9, 3.0, 6.0];
  const fh = ov?.fh ?? FH[t] * (0.96 + r3 * 0.08);
  const bw = ov?.bw ?? BW[t] * (0.95 + r4 * 0.1);
  const col = vary(pal, r2, t === 3 || t === 9 ? 0.07 : 0.12);
  const roof = ov?.roof ?? ROOFS[Math.floor(hash2(i, 91) * ROOFS.length)];
  return { type: t, fh, bw, col, store, roof, seed: Math.floor(hash2(i, 5) * 255), hood };
}

// ------------------------------------------------------------------ geometry helpers
export function simplifyRing(pts: number[], tol: number): number[] {
  const n = pts.length / 2;
  if (n <= 4) return pts;
  const keep = new Uint8Array(n);
  // split ring at two far apart points for DP on closed loop
  let far = 0, fd = 0;
  for (let i = 1; i < n; i++) { const d = (pts[i * 2] - pts[0]) ** 2 + (pts[i * 2 + 1] - pts[1]) ** 2; if (d > fd) { fd = d; far = i; } }
  keep[0] = 1; keep[far] = 1;
  const run = (a: number, b: number) => {
    const st: [number, number][] = [[a, b]];
    while (st.length) {
      const [s, e] = st.pop()!;
      const ax = pts[(s % n) * 2], az = pts[(s % n) * 2 + 1], bx = pts[(e % n) * 2], bz = pts[(e % n) * 2 + 1];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      let md = 0, mi = -1;
      for (let k = s + 1; k < e; k++) {
        const px = pts[(k % n) * 2], pz = pts[(k % n) * 2 + 1];
        let t = L2 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(px - ax - t * dx, pz - az - t * dz);
        if (d > md) { md = d; mi = k; }
      }
      if (md > tol && mi >= 0) { keep[mi % n] = 1; st.push([s, mi], [mi, e]); }
    }
  };
  run(0, far); run(far, n);
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out.length >= 6 ? out : pts;
}

const _v2: THREE.Vector2[] = [];
export function triangulate(ring: ArrayLike<number>, n: number): number[] {
  _v2.length = 0;
  for (let i = 0; i < n; i++) _v2.push(new THREE.Vector2(ring[i * 2], ring[i * 2 + 1]));
  return (THREE.ShapeUtils.triangulateShape(_v2, []) as number[][]).flat();
}

export function pointInPoly(x: number, z: number, r: ArrayLike<number>, n: number): boolean {
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/**
 * True for a footprint that is materially over water, rather than merely touching
 * a coarse coastline-mask cell at one corner. Large footprints are sampled on the
 * same 4 m lattice as the land mask; tiny footprints use their interior centroid.
 */
export function footprintHasWaterOverlap(w: WorldData, i: number): boolean {
  const n = w.bN[i], s = w.bStart[i];
  if (n < 3) return false;
  const ring = w.bPts.subarray(s * 2, (s + n) * 2);
  let twiceArea = 0, cxSum = 0, czSum = 0, meanX = 0, meanZ = 0;
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const x = ring[k * 2], z = ring[k * 2 + 1], nx = ring[j * 2], nz = ring[j * 2 + 1];
    const cross = x * nz - nx * z;
    twiceArea += cross;
    cxSum += (x + nx) * cross;
    czSum += (z + nz) * cross;
    meanX += x; meanZ += z;
  }
  meanX /= n; meanZ /= n;
  let cx = meanX, cz = meanZ;
  if (Math.abs(twiceArea) > 1e-4) {
    const px = cxSum / (3 * twiceArea), pz = czSum / (3 * twiceArea);
    if (pointInPoly(px, pz, ring, n)) { cx = px; cz = pz; }
  }
  const centroidInside = pointInPoly(cx, cz, ring, n);
  if (centroidInside && !landAt(w, cx, cz)) return true;

  const x0 = w.bBB[i * 4], z0 = w.bBB[i * 4 + 1], x1 = w.bBB[i * 4 + 2], z1 = w.bBB[i * 4 + 3];
  const step = 4;
  const firstX = Math.floor(x0 / step) * step + step * 0.5;
  const firstZ = Math.floor(z0 / step) * step + step * 0.5;
  let samples = 0, water = 0;
  for (let z = firstZ; z < z1; z += step) for (let x = firstX; x < x1; x += step) {
    if (!pointInPoly(x, z, ring, n)) continue;
    samples++;
    if (!landAt(w, x, z)) water++;
  }
  // A single coarse cell is not enough evidence for a small, coast-adjacent footprint.
  // For broader footprints, remove those with a clear water overlap instead of letting
  // their full height, roof props, or collision proxy float beyond the shoreline.
  return samples >= 12 && water / samples > 0.05;
}

export interface RoofProps { box: number[]; tank: number[]; mast: number[]; dish: number[] }
export const newProps = (): RoofProps => ({ box: [], tank: [], mast: [], dish: [] });

export function baseElevation(w: WorldData, ring: ArrayLike<number>, n: number): number {
  let m = 1e9, cx = 0, cz = 0;
  for (let k = 0; k < n; k++) { const x = ring[k * 2], z = ring[k * 2 + 1]; cx += x; cz += z; m = Math.min(m, demAt(w, x, z)); }
  m = Math.min(m, demAt(w, cx / n, cz / n));
  return m + SIDEWALK - 0.12;
}

function addWalls(B: BldgBuf, ring: ArrayLike<number>, n: number, yb: number, yt: number, base: number, st: Style, sty4: number[], col: number[], alpha: number) {
  let u = 0;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const ax = ring[k * 2], az = ring[k * 2 + 1], bx = ring[k2 * 2], bz = ring[k2 * 2 + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 0.04) continue;
    const nx = dz / L, nz = -dx / L;
    const vb = yb - base, vt = yt - base;
    const a = B.vert(ax, yb, az, nx, 0, nz, col, alpha, u, vb, sty4);
    const b = B.vert(bx, yb, bz, nx, 0, nz, col, alpha, u + L, vb, sty4);
    const c = B.vert(bx, yt, bz, nx, 0, nz, col, alpha, u + L, vt, sty4);
    const d = B.vert(ax, yt, az, nx, 0, nz, col, alpha, u, vt, sty4);
    B.tri(a, c, b); B.tri(a, d, c);
    u += L;
  }
  void st;
}

function addRoof(B: BldgBuf, ring: ArrayLike<number>, n: number, y: number, roofCol: number[], sty4: number[]) {
  const tris = triangulate(ring, n);
  const ids: number[] = [];
  for (let k = 0; k < n; k++) ids.push(B.vert(ring[k * 2], y, ring[k * 2 + 1], 0, 1, 0, roofCol, 0, ring[k * 2], ring[k * 2 + 1], sty4));
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const cr = (ring[b * 2] - ring[a * 2]) * (ring[c * 2 + 1] - ring[a * 2 + 1]) - (ring[c * 2] - ring[a * 2]) * (ring[b * 2 + 1] - ring[a * 2 + 1]);
    if (cr > 0) B.tri(ids[a], ids[c], ids[b]); else B.tri(ids[a], ids[b], ids[c]);
  }
}

/** Detailed (near) building: facade walls, parapet, roof and rooftop equipment. */
export function buildNear(w: WorldData, i: number, B: BldgBuf, props: RoofProps, ov?: Override, styleOverride?: Style): { base: number; top: number } {
  if (ov?.hidden) return { base: 0, top: 0 };
  const n = w.bN[i], s = w.bStart[i];
  const ring = w.bPts.subarray(s * 2, (s + n) * 2);
  const st = styleOverride ?? pickStyle(w, i, ov);
  const H = ov?.h ?? w.bH[i];
  const base = baseElevation(w, ring, n);
  const top = base + H;
  const sty4 = [st.type, Math.round(st.fh * 10), Math.round(st.bw * 10), st.seed];
  const parapet = H > 7 ? 0.9 : 0.0;
  addWalls(B, ring, n, base - 3.2, top, base, st, sty4, st.col, st.store ? 255 : 0);
  addRoof(B, ring, n, top - parapet, st.roof, sty4);
  if (parapet > 0) {
    // inner parapet faces (inward-facing, flagged roof-like so the facade shader leaves them plain)
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      const ax = ring[k * 2], az = ring[k * 2 + 1], bx = ring[k2 * 2], bz = ring[k2 * 2 + 1];
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const nx = -dz / L * 0.76, nz = dx / L * 0.76;
      const rc = st.roof.map((c) => Math.min(255, c * 1.25));
      const a = B.vert(ax, top - parapet, az, nx, 0.65, nz, rc, 0, 0, 0, sty4);
      const b = B.vert(bx, top - parapet, bz, nx, 0.65, nz, rc, 0, 0, 0, sty4);
      const c = B.vert(bx, top, bz, nx, 0.65, nz, rc, 0, 0, 0, sty4);
      const d = B.vert(ax, top, az, nx, 0.65, nz, rc, 0, 0, 0, sty4);
      B.tri(a, b, c); B.tri(a, c, d);
      // coping on top: tiny upward strip
      const e = B.vert(ax, top + 0.001, az, 0, 1, 0, rc, 0, 0, 0, sty4), f = B.vert(bx, top + 0.001, bz, 0, 1, 0, rc, 0, 0, 0, sty4);
      const ox = dz / L * 0.35, oz = -dx / L * 0.35;
      const g = B.vert(bx - ox, top + 0.001, bz - oz, 0, 1, 0, rc, 0, 0, 0, sty4), hh = B.vert(ax - ox, top + 0.001, az - oz, 0, 1, 0, rc, 0, 0, 0, sty4);
      B.tri(e, g, f); B.tri(e, hh, g);
    }
  }
  if (!ov?.noProps && H > 6) genRoofProps(w, i, ring, n, top - parapet, H, st, props);
  return { base, top };
}

function genRoofProps(w: WorldData, i: number, ring: ArrayLike<number>, n: number, y: number, H: number, st: Style, P: RoofProps) {
  const bb = w.bBB;
  const minx = bb[i * 4], minz = bb[i * 4 + 1], maxx = bb[i * 4 + 2], maxz = bb[i * 4 + 3];
  const area = (maxx - minx) * (maxz - minz) * 0.6;
  if (area < 40) return;
  // dominant edge direction
  let bl = 0, ang = 0;
  for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; const dx = ring[k2 * 2] - ring[k * 2], dz = ring[k2 * 2 + 1] - ring[k * 2 + 1]; const L = dx * dx + dz * dz; if (L > bl) { bl = L; ang = Math.atan2(-dz, dx); } }
  let rs = i * 7919 + 13;
  const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) | 0; return ((rs >>> 0) % 100000) / 100000; };
  const inside = (): [number, number] | null => {
    for (let t = 0; t < 14; t++) {
      const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz);
      if (!pointInPoly(x, z, ring, n)) continue;
      // keep clear of the edge
      let ok = true;
      for (let k = 0; k < n && ok; k++) { const k2 = (k + 1) % n; const ax = ring[k * 2], az = ring[k * 2 + 1], dx = ring[k2 * 2] - ax, dz = ring[k2 * 2 + 1] - az; const L2 = dx * dx + dz * dz || 1; let tt = ((x - ax) * dx + (z - az) * dz) / L2; tt = Math.max(0, Math.min(1, tt)); if (Math.hypot(x - ax - tt * dx, z - az - tt * dz) < 1.8) ok = false; }
      if (ok) return [x, z];
    }
    return null;
  };
  const nb = Math.min(8, 1 + Math.floor(area / 140));
  for (let k = 0; k < nb; k++) {
    const p = inside(); if (!p) continue;
    const big = k === 0 && H > 20;
    const sx = big ? 3.2 + rnd() * 2.5 : 1.2 + rnd() * 3.2, sz = big ? 3 + rnd() * 2.5 : 1.0 + rnd() * 2.6, sy = big ? 2.8 + rnd() * 1.2 : 0.8 + rnd() * 1.6;
    const shade = big ? 0.78 : 0.5 + rnd() * 0.5;
    P.box.push(p[0], y, p[1], sx, sy, sz, ang + (rnd() < 0.2 ? 0.4 : 0), shade);
  }
  if (H > 12 && H < 95 && st.type !== 3 && st.type !== 9 && st.type !== 7 && rnd() < 0.62 && area > 90) {
    const p = inside(); if (p) P.tank.push(p[0], y, p[1], 1, 1, 1, rnd() * 6, 0.45 + rnd() * 0.25);
  }
  if (H > 70) { const p = inside(); if (p) P.mast.push(p[0], y, p[1], 1, H > 200 ? 28 + rnd() * 20 : 6 + rnd() * 14, 1, 0, 0.6); }
  if (rnd() < 0.18) { const p = inside(); if (p) P.dish.push(p[0], y, p[1], 1, 1, 1, rnd() * 6, 0.85); }
}

/** Far-LOD building: simplified footprint, same facade attributes so the shader fades smoothly between LODs. */
export function buildFar(w: WorldData, i: number, B: BldgBuf, ov?: Override, styleOverride?: Style) {
  if (ov?.hidden) return;
  const n0 = w.bN[i], s = w.bStart[i];
  const raw = w.bPts.subarray(s * 2, (s + n0) * 2);
  const H = ov?.h ?? w.bH[i];
  const tol = H > 150 ? 0.6 : H > 40 ? 1.2 : 2.2;
  const ring = n0 > 5 ? simplifyRing(Array.from(raw), tol) : Array.from(raw);
  const n = ring.length / 2;
  if (n < 3) return;
  const st = styleOverride ?? pickStyle(w, i, ov);
  const base = baseElevation(w, ring, n);
  const top = base + H;
  const sty4 = [st.type, Math.round(st.fh * 10), Math.round(st.bw * 10), st.seed];
  addWalls(B, ring, n, base - 2.0, top, base, st, sty4, st.col, st.store ? 255 : 0);
  addRoof(B, ring, n, top - (H > 7 ? 0.9 : 0), st.roof, sty4);
}
