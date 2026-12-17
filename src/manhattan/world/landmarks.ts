import * as THREE from 'three';
import { WorldData, lonLatToXZ, demAt, signedCoast, landAt } from './data';
import { GBuf, BldgBuf } from './buf';
import { Override, baseElevation, pointInPoly } from './buildings';
import { RoadNet, SIDEWALK } from './roads';
import { Collision } from './collision';
import { makeBuildingMaterial, makeVertexColorMaterial } from './materials';

type C3 = [number, number, number];
const srgb = (r: number, g: number, b: number): C3 => { const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
const STONE = srgb(196, 188, 170), LIME = srgb(214, 206, 186), COPPER = srgb(98, 150, 126), STEEL = srgb(150, 154, 160), MARBLE = srgb(232, 230, 222), ROSE = srgb(176, 92, 66);

interface LM { id: string; name: string; lat: number; lon: number; ov?: Override; ex?: string; r?: number; desc?: string }
export const LANDMARK_DEFS: LM[] = [
  { id: 'esb', name: 'Empire State Building', lat: 40.74844, lon: -73.98566, ov: { col: [196, 190, 172], type: 2, store: false }, ex: 'esb', desc: '381 m · Art Deco · 1931' },
  { id: 'wtc', name: 'One World Trade Center', lat: 40.71270, lon: -74.01334, ex: 'wtc', r: 60, desc: '541 m with spire · 2014' },
  { id: 'chrysler', name: 'Chrysler Building', lat: 40.75162, lon: -73.97534, ov: { col: [200, 200, 204], type: 2, h: 282, store: false }, ex: 'chrysler', desc: '319 m · Art Deco · 1930' },
  { id: 'flatiron', name: 'Flatiron Building', lat: 40.74106, lon: -73.98970, ov: { col: [214, 204, 184], type: 1, store: true, roof: [110, 108, 100] }, desc: '87 m · Beaux-Arts · 1902' },
  { id: '30rock', name: '30 Rockefeller Plaza', lat: 40.75875, lon: -73.97936, ov: { col: [186, 176, 156], type: 2, store: false }, r: 70, desc: '260 m · Art Deco · 1933' },
  { id: 'gct', name: 'Grand Central Terminal', lat: 40.75272, lon: -73.97722, ov: { col: [208, 194, 170], type: 10, roof: [96, 134, 112], fh: 9 }, r: 40, desc: 'Beaux-Arts · 1913' },
  { id: 'msg', name: 'Madison Square Garden', lat: 40.75054, lon: -73.99350, ov: { col: [170, 168, 160], type: 4 }, ex: 'msg', r: 60, desc: 'Arena above Penn Station' },
  { id: 'vessel', name: 'The Vessel', lat: 40.75373, lon: -74.00219, ov: { hidden: true }, ex: 'vessel', r: 40, desc: 'Hudson Yards · 46 m' },
  { id: 'woolworth', name: 'Woolworth Building', lat: 40.71241, lon: -74.00800, ov: { col: [208, 198, 172], type: 2, h: 208 }, ex: 'woolworth', desc: '241 m · Neo-Gothic · 1913' },
  { id: '432', name: '432 Park Avenue', lat: 40.76152, lon: -73.97189, ov: { col: [214, 212, 204], type: 8, fh: 40, bw: 39 }, desc: '426 m · 2015' },
  { id: '111w57', name: '111 West 57th Street', lat: 40.76476, lon: -73.97759, ov: { col: [204, 194, 176], type: 2, fh: 41, bw: 34 }, desc: '435 m · supertall' },
  { id: '53w53', name: '53W53', lat: 40.76132, lon: -73.97748, ov: { col: [176, 184, 190], type: 9 }, desc: '320 m · diagrid' },
  { id: 'metlife', name: 'MetLife Building', lat: 40.75339, lon: -73.97688, ov: { col: [196, 196, 190], type: 4 }, r: 40, desc: '246 m · 1963' },
  { id: 'nyse', name: 'New York Stock Exchange', lat: 40.70688, lon: -74.01126, ov: { col: [220, 215, 204], type: 2, store: false }, ex: 'nyse', desc: '11 Wall Street · 1903' },
  { id: 'fedhall', name: 'Federal Hall', lat: 40.70713, lon: -74.01022, ov: { col: [204, 200, 186], type: 2, store: false }, ex: 'fedhall', r: 45, desc: 'Greek Revival · 1842' },
  { id: 'trinity', name: 'Trinity Church', lat: 40.70813, lon: -74.01215, ov: { col: [134, 98, 80], type: 10, h: 26, roof: [70, 74, 74] }, ex: 'trinity', desc: 'Gothic Revival · 1846' },
  { id: 'stpats', name: "St. Patrick's Cathedral", lat: 40.75848, lon: -73.97598, ov: { col: [236, 232, 222], type: 10, h: 34, roof: [90, 94, 96] }, ex: 'stpats', desc: 'Gothic Revival · 1878' },
  { id: 'dakota', name: 'The Dakota', lat: 40.77761, lon: -73.97613, ov: { col: [198, 170, 112], type: 1 }, ex: 'dakota', r: 60, desc: 'Luxury apartments · 1884' },
  { id: 'apollo', name: 'Apollo Theater', lat: 40.80998, lon: -73.95013, ov: { col: [196, 148, 118], type: 2, store: true }, ex: 'apollo', desc: 'Harlem · 125th Street' },
  { id: 'riverside', name: 'Riverside Church', lat: 40.81196, lon: -73.96312, ov: { col: [190, 186, 170], type: 10 }, desc: '120 m bell tower · 1930' },
  { id: 'grant', name: "Grant's Tomb", lat: 40.81337, lon: -73.96295, ov: { col: [226, 222, 210], type: 2, store: false }, ex: 'grant', desc: 'Riverside Park · 1897' },
  { id: 'columbia', name: 'Columbia University — Low Library', lat: 40.80811, lon: -73.96259, ov: { col: [214, 206, 188], type: 2, store: false }, ex: 'low', r: 60, desc: 'Morningside Heights' },
  { id: 'arch', name: 'Washington Square Arch', lat: 40.73122, lon: -73.99705, ex: 'arch', desc: 'Washington Square Park · 1892' },
  { id: 'cpt', name: 'Central Park Tower', lat: 40.7655, lon: -73.9810, ov: { col: [170, 190, 205], type: 3 }, r: 50, desc: '472 m' },
  { id: 'hearst', name: 'Hearst Tower', lat: 40.76705, lon: -73.98265, ov: { col: [150, 160, 170], type: 9 }, r: 50, desc: 'Foster + Partners · 2006' },
  { id: 'bofa', name: 'Bank of America Tower', lat: 40.7556, lon: -73.9847, ov: { col: [120, 160, 170], type: 3 }, r: 50, desc: '366 m · One Bryant Park' },
  { id: 'nyt', name: 'New York Times Building', lat: 40.7557, lon: -73.9900, ov: { col: [190, 196, 200], type: 3 }, r: 50, desc: 'Renzo Piano · 2007' },
  { id: 'un', name: 'United Nations Secretariat', lat: 40.7489, lon: -73.9680, ov: { col: [120, 160, 170], type: 3 }, r: 60, desc: 'East River · 1952' },
  { id: 'citicorp', name: 'Citigroup Center', lat: 40.7585, lon: -73.9704, ov: { col: [196, 198, 200], type: 4 }, r: 50, desc: 'Slanted crown' },
  { id: 'carnegie', name: 'Carnegie Hall', lat: 40.7651, lon: -73.9799, ov: { col: [176, 120, 90], type: 2 }, r: 40, desc: '57th Street' },
  { id: 'lincoln', name: 'Lincoln Center', lat: 40.7725, lon: -73.9835, ov: { col: [222, 218, 206], type: 10 }, r: 60, desc: 'Performing arts' },
  { id: 'met', name: 'The Metropolitan Museum of Art', lat: 40.7794, lon: -73.9632, ov: { col: [212, 204, 186], type: 10 }, r: 70, desc: 'Fifth Avenue' },
  { id: 'guggenheim', name: 'Guggenheim Museum', lat: 40.7830, lon: -73.9590, ov: { col: [222, 220, 212], type: 4 }, r: 50, desc: 'Frank Lloyd Wright · 1959' },
  { id: 'amnh', name: 'American Museum of Natural History', lat: 40.7813, lon: -73.9740, ov: { col: [176, 120, 96], type: 10 }, r: 70, desc: 'Central Park West' },
  { id: 'cathedral', name: 'Cathedral of St. John the Divine', lat: 40.8036, lon: -73.9619, ov: { col: [196, 188, 170], type: 10 }, r: 70, desc: 'Largest cathedral in the US' },
];

export interface LandmarkInfo { id: string; name: string; x: number; z: number; y: number; desc: string; bld: number }

function findBuilding(w: WorldData, x: number, z: number, r: number): number {
  let best = -1, bh = -1;
  for (let i = 0; i < w.nB; i++) {
    if (x < w.bBB[i * 4] - 1 || x > w.bBB[i * 4 + 2] + 1 || z < w.bBB[i * 4 + 1] - 1 || z > w.bBB[i * 4 + 3] + 1) continue;
    const n = w.bN[i], s = w.bStart[i];
    if (pointInPoly(x, z, w.bPts.subarray(s * 2, (s + n) * 2), n) && w.bH[i] > bh) { bh = w.bH[i]; best = i; }
  }
  if (best >= 0) return best;
  let bs = 1e9;
  for (let i = 0; i < w.nB; i++) {
    const cx = (w.bBB[i * 4] + w.bBB[i * 4 + 2]) / 2, cz = (w.bBB[i * 4 + 1] + w.bBB[i * 4 + 3]) / 2;
    const d = Math.hypot(cx - x, cz - z);
    if (d > r) continue;
    const sc = d - w.bH[i] * 0.25;
    if (sc < bs && w.bH[i] > 8) { bs = sc; best = i; }
  }
  return best;
}

export function resolveLandmarks(w: WorldData) {
  const overrides = new Map<number, Override>();
  const list: LandmarkInfo[] = [];
  const resolved: { def: LM; bld: number; x: number; z: number }[] = [];
  for (const d of LANDMARK_DEFS) {
    const [x, z] = lonLatToXZ(d.lon, d.lat);
    const b = findBuilding(w, x, z, d.r ?? 30);
    if (b >= 0 && d.ov && !overrides.has(b)) overrides.set(b, { ...d.ov });
    else if (b >= 0 && d.ov && overrides.has(b)) { /* shared footprint: keep first */ }
    const cx = b >= 0 ? (w.bBB[b * 4] + w.bBB[b * 4 + 2]) / 2 : x, cz = b >= 0 ? (w.bBB[b * 4 + 1] + w.bBB[b * 4 + 3]) / 2 : z;
    resolved.push({ def: d, bld: b, x: cx, z: cz });
    list.push({ id: d.id, name: d.name, x: cx, z: cz, y: demAt(w, cx, cz), desc: d.desc ?? '', bld: b });
  }
  return { overrides, list, resolved };
}

// ---------------------------------------------------------------- geometry helpers
function bar(G: GBuf, a: [number, number, number], b: [number, number, number], t: number, c: C3, glow = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  if (L < 0.01) return;
  const d = [dx / L, dy / L, dz / L];
  const ref = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  let u = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]];
  const ul = Math.hypot(u[0], u[1], u[2]); u = u.map((q) => q / ul);
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const h = t / 2;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const P = (p: number[], k: number): [number, number, number] => [p[0] + (u[0] * corners[k][0] + v[0] * corners[k][1]) * h, p[1] + (u[1] * corners[k][0] + v[1] * corners[k][1]) * h, p[2] + (u[2] * corners[k][0] + v[2] * corners[k][1]) * h];
  for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) % 4;
    const nx = (u[0] * (corners[k][0] + corners[k2][0]) + v[0] * (corners[k][1] + corners[k2][1])) / 2, ny = (u[1] * (corners[k][0] + corners[k2][0]) + v[1] * (corners[k][1] + corners[k2][1])) / 2, nz = (u[2] * (corners[k][0] + corners[k2][0]) + v[2] * (corners[k][1] + corners[k2][1])) / 2;
    const nl = Math.hypot(nx, ny, nz) || 1;
    const p0 = P(a, k), p1 = P(a, k2), p2 = P(b, k2), p3 = P(b, k);
    const i0 = G.vert(p0[0], p0[1], p0[2], nx / nl, ny / nl, nz / nl, c[0], c[1], c[2], 0, 0, glow), i1 = G.vert(p1[0], p1[1], p1[2], nx / nl, ny / nl, nz / nl, c[0], c[1], c[2], 0, 0, glow);
    const i2 = G.vert(p2[0], p2[1], p2[2], nx / nl, ny / nl, nz / nl, c[0], c[1], c[2], 0, 0, glow), i3 = G.vert(p3[0], p3[1], p3[2], nx / nl, ny / nl, nz / nl, c[0], c[1], c[2], 0, 0, glow);
    G.tri(i0, i1, i2); G.tri(i0, i2, i3); G.tri(i0, i2, i1); G.tri(i0, i3, i2);
  }
}

interface Edge { ax: number; az: number; bx: number; bz: number; mx: number; mz: number; dx: number; dz: number; nx: number; nz: number; L: number }
function frontEdge(w: WorldData, i: number, _net: RoadNet, re: RegExp): Edge {
  const n = w.bN[i], s = w.bStart[i], p = w.bPts;
  const cx = (w.bBB[i * 4] + w.bBB[i * 4 + 2]) / 2, cz = (w.bBB[i * 4 + 1] + w.bBB[i * 4 + 3]) / 2;
  const segs: number[] = [];
  for (let r = 0; r < w.nR; r++) {
    if (!w.rName[r] || !re.test(w.names[w.rName[r] - 1]) || w.rCls[r] > 7) continue;
    const q = w.rStart[r];
    for (let k = 0; k + 1 < w.rN[r]; k++) {
      const x = w.rPts[(q + k) * 2], z = w.rPts[(q + k) * 2 + 1];
      if (Math.abs(x - cx) < 200 && Math.abs(z - cz) < 200) segs.push(x, z, w.rPts[(q + k + 1) * 2], w.rPts[(q + k + 1) * 2 + 1]);
    }
  }
  let best: Edge | null = null, bd = 1e9;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    const ax = p[(s + k) * 2], az = p[(s + k) * 2 + 1], bx = p[(s + k2) * 2], bz = p[(s + k2) * 2 + 1];
    const L = Math.hypot(bx - ax, bz - az); if (L < 4) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    let d = 1e9;
    for (let q = 0; q < segs.length; q += 4) {
      const ex = segs[q + 2] - segs[q], ez = segs[q + 3] - segs[q + 1], L2 = ex * ex + ez * ez || 1;
      let t = ((mx - segs[q]) * ex + (mz - segs[q + 1]) * ez) / L2; t = Math.max(0, Math.min(1, t));
      d = Math.min(d, Math.hypot(mx - segs[q] - t * ex, mz - segs[q + 1] - t * ez));
    }
    if (!segs.length) d = -L; // fallback: longest edge
    if (d < bd) { bd = d; best = { ax, az, bx, bz, mx, mz, dx: (bx - ax) / L, dz: (bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L, L }; }
  }
  return best ?? { ax: cx, az: cz, bx: cx + 1, bz: cz, mx: cx, mz: cz, dx: 1, dz: 0, nx: 0, nz: -1, L: 1 };
}

function columns(G: GBuf, e: Edge, count: number, r: number, y0: number, h: number, c: C3, inset = 0) {
  const ang = Math.atan2(-e.dz, e.dx);
  const span = e.L * 0.72;
  for (let k = 0; k < count; k++) {
    const t = count === 1 ? 0.5 : k / (count - 1);
    const px = e.mx + e.dx * (t - 0.5) * span + e.nx * (1.6 + inset), pz = e.mz + e.dz * (t - 0.5) * span + e.nz * (1.6 + inset);
    G.cyl(px, y0, pz, r, r * 0.88, h, 12, c, true);
    G.box(px, y0, pz, r * 2.8, 0.5, r * 2.8, ang, c);
  }
  G.box(e.mx + e.nx * (1.6 + inset), y0 + h, e.mz + e.nz * (1.6 + inset), span + r * 3, 2.6, 3.0, ang, c);
  // pediment
  const mxp = e.mx + e.nx * (1.6 + inset), mzp = e.mz + e.nz * (1.6 + inset);
  G.box(mxp, y0 + h + 2.6, mzp, span + r * 3, 0.5, 2.6, ang, c);
}

function rectPts(cx: number, cz: number, w: number, d: number, ang: number): number[] {
  const co = Math.cos(ang), si = Math.sin(ang), out: number[] = [];
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) out.push(cx + x * co + z * si, cz - x * si + z * co);
  // ensure CCW (x,z)
  let a = 0; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; a += out[i * 2] * out[j * 2 + 1] - out[j * 2] * out[i * 2 + 1]; }
  if (a < 0) { const r: number[] = []; for (let i = 3; i >= 0; i--) r.push(out[i * 2], out[i * 2 + 1]); return r; }
  return out;
}

export interface LandmarkMeshes { group: THREE.Group }

export function buildLandmarkMeshes(w: WorldData, net: RoadNet, resolved: ReturnType<typeof resolveLandmarks>['resolved'], col: Collision): LandmarkMeshes {
  const group = new THREE.Group();
  const gS = new GBuf(), gM = new GBuf(), gC = new GBuf();
  const B = new BldgBuf();
  for (const R of resolved) {
    const d = R.def;
    if (!d.ex) continue;
    const i = R.bld;
    let cx = R.x, cz = R.z, W = 30, D = 30, ang = 0, base = demAt(w, cx, cz), top = base + 40;
    if (i >= 0) {
      const n = w.bN[i], s = w.bStart[i];
      const ring = w.bPts.subarray(s * 2, (s + n) * 2);
      W = w.bBB[i * 4 + 2] - w.bBB[i * 4]; D = w.bBB[i * 4 + 3] - w.bBB[i * 4 + 1];
      let mx = 0, mz = 0; for (let k = 0; k < n; k++) { mx += ring[k * 2]; mz += ring[k * 2 + 1]; } cx = mx / n; cz = mz / n;
      let bl = 0; for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; const dx = ring[k2 * 2] - ring[k * 2], dz = ring[k2 * 2 + 1] - ring[k * 2 + 1]; if (dx * dx + dz * dz > bl) { bl = dx * dx + dz * dz; ang = Math.atan2(-dz, dx); } }
      base = baseElevation(w, ring, n);
      top = base + (d.ov?.h ?? w.bH[i]);
    }
    const mn = Math.min(W, D);
    switch (d.ex) {
      case 'esb': {
        gS.box(cx, top, cz, W * 0.62, 9, D * 0.62, ang, LIME); gS.box(cx, top + 9, cz, W * 0.42, 8, D * 0.42, ang, LIME, 0.5);
        gS.cyl(cx, top + 17, cz, mn * 0.17, mn * 0.12, 12, 12, STEEL, true, 0.6);
        gM.cyl(cx, top + 29, cz, 1.7, 0.35, 48, 6, STEEL, true);
        gM.sphere(cx, top + 77, cz, 0.7, 0.7, 0.7, 6, [1, 0.2, 0.2], 1);
        break;
      }
      case 'chrysler': {
        const R0 = mn * 0.36;
        for (let t = 0; t < 6; t++) { const r0 = R0 * (1 - t * 0.13), r1 = R0 * (1 - (t + 1) * 0.13); gM.pyramid(cx, top + t * 4.1, cz, r0, r1, 4.1, 8, 0.39, STEEL, 0.5); gM.pyramid(cx, top + t * 4.1 + 0.2, cz, r0 * 1.02, r0 * 0.9, 3.0, 8, 0.0, srgb(210, 214, 218), 0.35); }
        gM.cyl(cx, top + 24.6, cz, 1.4, 0.15, 16, 6, STEEL, true, 0.9);
        break;
      }
      case 'msg': gC.cyl(cx, top, cz, mn * 0.46, mn * 0.44, 9, 36, srgb(190, 188, 182), true, 0.15); gC.cyl(cx, top + 9, cz, mn * 0.44, mn * 0.3, 2.5, 36, srgb(120, 122, 124), true); break;
      case 'vessel': {
        const N = 16, levels = 16; // honeycomb of copper-clad stairs
        const ringAt = (k: number, j: number): [number, number, number] => {
          const f = k / levels, y = base + 0.5 + f * 45, r = 7.5 + f * 15.5, a = (j / N) * Math.PI * 2 + (k % 2) * (Math.PI / N);
          return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
        };
        for (let k = 0; k < levels; k++) for (let j = 0; j < N; j++) {
          const a = ringAt(k, j), b = ringAt(k + 1, j), b2 = ringAt(k + 1, (j + 1) % N), a2 = ringAt(k, (j + 1) % N);
          bar(gC, a, b, 0.35, ROSE); bar(gC, a, b2, 0.35, ROSE); bar(gC, a, a2, 0.25, srgb(120, 80, 70));
        }
        for (let j = 0; j < N; j++) bar(gC, ringAt(levels, j), ringAt(levels, (j + 1) % N), 0.5, ROSE);
        col.addSolid(rectPts(cx, cz, 18, 18, 0.4), base - 1, base + 46);
        break;
      }
      case 'woolworth': {
        gS.pyramid(cx, top, cz, mn * 0.36, 0.5, 30, 4, Math.PI / 4 + ang, COPPER);
        gS.pyramid(cx, top + 30, cz, 0.7, 0.05, 6, 4, 0.0, COPPER);
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const tx = cx + sx * mn * 0.34, tz = cz + sz * mn * 0.34; gS.box(tx, top - 12, tz, 4, 12, 4, ang, LIME); gS.pyramid(tx, top, tz, 3.2, 0.2, 12, 4, Math.PI / 4 + ang, COPPER); }
        break;
      }
      case 'wtc': {
        // custom lofted tower (replaces the dataset prism)
        const side = 61, Rr = side / Math.SQRT2, y0 = base, yP = base + 69, yT = base + 417;
        const st = [3, 40, 30, 90], col2 = [112, 146, 168];
        const ringAt = (s: number): [number, number][] => Array.from({ length: 8 }, (_, j) => { const even = j % 2 === 0; const r = even ? Rr * (0.7071 + 0.2929 * s) : Rr * (1 - 0.2929 * s); const a = (j * Math.PI) / 4 + ang * 0; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
        const levels: { y: number; ring: [number, number][] }[] = [{ y: y0 - 3, ring: ringAt(0) }, { y: yP, ring: ringAt(0) }];
        const steps = 26; for (let k = 1; k <= steps; k++) levels.push({ y: yP + ((yT - yP) * k) / steps, ring: ringAt(k / steps) });
        for (let k = 0; k + 1 < levels.length; k++) {
          const A = levels[k], Bv = levels[k + 1]; let u = 0;
          for (let j = 0; j < 8; j++) {
            const j2 = (j + 1) % 8;
            const a = A.ring[j], b = A.ring[j2], c = Bv.ring[j2], dd = Bv.ring[j];
            const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const ex = [b[0] - a[0], 0, b[1] - a[1]], ey = [dd[0] - a[0], Bv.y - A.y, dd[1] - a[1]];
            let nx = ey[1] * ex[2] - ey[2] * ex[1], ny = ey[2] * ex[0] - ey[0] * ex[2], nz = ey[0] * ex[1] - ey[1] * ex[0]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
            const uu = u + (k * 0) , v0 = A.y - base, v1 = Bv.y - base;
            const i0 = B.vert(a[0], A.y, a[1], nx, ny, nz, col2, 0, uu, v0, st), i1 = B.vert(b[0], A.y, b[1], nx, ny, nz, col2, 0, uu + L, v0, st);
            const i2 = B.vert(c[0], Bv.y, c[1], nx, ny, nz, col2, 0, uu + L, v1, st), i3 = B.vert(dd[0], Bv.y, dd[1], nx, ny, nz, col2, 0, uu, v1, st);
            B.tri(i0, i2, i1); B.tri(i0, i3, i2);
            u += L;
          }
        }
        const rr = levels[levels.length - 1].ring;
        const roofIds = rr.map((p) => B.vert(p[0], yT, p[1], 0, 1, 0, [60, 62, 64], 0, p[0], p[1], st));
        for (let k = 1; k + 1 < 8; k++) B.tri(roofIds[0], roofIds[k + 1], roofIds[k]);
        gM.pyramid(cx, yT, cz, 2.2, 0.15, 124, 8, 0.4, STEEL, 0.15);
        gM.cyl(cx, yT, cz, 8, 8, 1.5, 16, STEEL, true, 0.4);
        gM.sphere(cx, yT + 124, cz, 1.0, 1.0, 1.0, 6, [1, 0.3, 0.2], 1);
        col.addSolid(rectPts(cx, cz, 58, 58, 0.0), base - 1, yT);
        break;
      }
      case 'nyse': case 'fedhall': {
        const e = frontEdge(w, i, net, d.ex === 'nyse' ? /^Broad Street$/ : /^Wall Street$/);
        columns(gS, e, d.ex === 'nyse' ? 6 : 8, d.ex === 'nyse' ? 1.1 : 0.9, base + 0.8, d.ex === 'nyse' ? 15 : 11, LIME);
        break;
      }
      case 'trinity': {
        const e = frontEdge(w, i, net, /^Broadway$/);
        const tx = e.mx - e.nx * 6, tz = e.mz - e.nz * 6;
        gS.box(tx, base, tz, 13, 52, 13, Math.atan2(-e.dz, e.dx), srgb(126, 92, 76));
        gS.box(tx, base + 52, tz, 11, 4, 11, Math.atan2(-e.dz, e.dx), srgb(126, 92, 76));
        gS.pyramid(tx, base + 56, tz, 6.8, 0.25, 32, 8, 0.39, srgb(112, 90, 80));
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) gS.pyramid(tx + sx * 5.2, base + 52, tz + sz * 5.2, 1.4, 0.1, 6, 4, 0.7, srgb(112, 90, 80));
        col.addSolid(rectPts(tx, tz, 13, 13, Math.atan2(-e.dz, e.dx)), base - 1, base + 56);
        break;
      }
      case 'stpats': {
        const e = frontEdge(w, i, net, /^(5th|Fifth) Avenue$/);
        const a = Math.atan2(-e.dz, e.dx);
        for (const t of [-0.28, 0.28]) {
          const tx = e.mx + e.dx * e.L * t - e.nx * 7, tz = e.mz + e.dz * e.L * t - e.nz * 7;
          gS.box(tx, base, tz, 12, 52, 12, a, MARBLE); gS.pyramid(tx, base + 52, tz, 7.2, 0.2, 48, 8, a + 0.39, MARBLE);
          for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) gS.pyramid(tx + sx * 4.6, base + 52, tz + sz * 4.6, 1.2, 0.1, 7, 4, a, MARBLE);
          col.addSolid(rectPts(tx, tz, 12, 12, a), base - 1, base + 100);
        }
        break;
      }
      case 'dakota': {
        const n = w.bN[i], s = w.bStart[i];
        for (let k = 0; k < n; k += 2) { const x = w.bPts[(s + k) * 2], z = w.bPts[(s + k) * 2 + 1]; gS.pyramid(x + (cx - x) * 0.06, top, z + (cz - z) * 0.06, 2.8, 0.2, 7, 4, 0.78, COPPER); gS.box(x + (cx - x) * 0.06 - 1, top, z + (cz - z) * 0.06 - 1, 2, 3, 2, 0, STONE); }
        break;
      }
      case 'apollo': {
        const e = frontEdge(w, i, net, /^West 125th Street$/);
        const a = Math.atan2(-e.dz, e.dx);
        gC.box(e.mx + e.nx * 0.9, top - 12, e.mz + e.nz * 0.9, 0.5, 14, 1.8, a + Math.PI / 2, srgb(210, 20, 30), 1);
        gC.box(e.mx + e.nx * 0.9, top - 13, e.mz + e.nz * 0.9, 0.6, 1, 8, a + Math.PI / 2, srgb(240, 240, 240), 0.8);
        break;
      }
      case 'grant': {
        const e = frontEdge(w, i, net, /^Riverside Drive$/);
        columns(gS, e, 6, 0.8, base + 1.2, 11, MARBLE);
        gS.box(cx, top, cz, mn * 0.55, 4, mn * 0.55, ang, MARBLE); gS.pyramid(cx, top + 4, cz, mn * 0.36, 0.5, 9, 4, ang + Math.PI / 4, srgb(190, 190, 184));
        break;
      }
      case 'low': {
        const e = frontEdge(w, i, net, /^(College Walk|West 116th Street)$/);
        columns(gS, e, 8, 0.85, base + 4, 12, LIME);
        gC.cyl(cx, top, cz, 11, 11, 7, 24, LIME, true);
        gC.sphere(cx, top + 7, cz, 12, 11, 12, 24, srgb(150, 168, 160), 0, true);
        gM.cyl(cx, top + 18, cz, 0.6, 0.1, 5, 6, STEEL, true);
        break;
      }
      case 'arch': {
        const y0 = net.groundRoadY(cx, cz) + SIDEWALK, a = 0.0;
        gS.box(cx - 5.6, y0, cz, 5.4, 22, 9, a, MARBLE); gS.box(cx + 5.6, y0, cz, 5.4, 22, 9, a, MARBLE);
        gS.box(cx, y0 + 15, cz, 6, 7, 9, a, MARBLE); gS.box(cx, y0 + 22, cz, 17.5, 2.6, 9.8, a, MARBLE);
        gS.box(cx, y0 + 12.5, cz, 6, 2.6, 8, a, MARBLE);
        col.addSolid(rectPts(cx - 5.6, cz, 5.4, 9, 0), y0 - 1, y0 + 24); col.addSolid(rectPts(cx + 5.6, cz, 5.4, 9, 0), y0 - 1, y0 + 24);
        break;
      }
    }
  }
  // wtc lofted geometry uses the facade shader
  const bg = B.toGeometry();
  if (bg) { const m = new THREE.Mesh(bg, makeBuildingMaterial()); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  const add = (g: GBuf, mat: THREE.Material) => { const geo = g.toGeometry(true); if (geo) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = true; group.add(m); } };
  add(gS, makeVertexColorMaterial({ roughness: 0.75, metalness: 0.05, emissiveNight: true }));
  add(gC, makeVertexColorMaterial({ roughness: 0.55, metalness: 0.15, emissiveNight: true }));
  add(gM, makeVertexColorMaterial({ roughness: 0.28, metalness: 0.85, emissiveNight: true }));
  return { group };
}

// ======================================================================================= BRIDGES
interface BridgeSpec { name: RegExp; label: string; kind: 'stone' | 'steel' | 'gwb' | 'truss'; main: number; towerH: number; deckW: number; side: number; bigIdx: number }
const BRIDGES: BridgeSpec[] = [
  { name: /^Brooklyn Bridge$/, label: 'Brooklyn Bridge', kind: 'stone', main: 486, towerH: 84, deckW: 24, side: 0.58, bigIdx: 0 },
  { name: /^Manhattan Bridge$/, label: 'Manhattan Bridge', kind: 'steel', main: 448, towerH: 103, deckW: 34, side: 0.42, bigIdx: 1 },
  { name: /^Williamsburg Bridge$/, label: 'Williamsburg Bridge', kind: 'steel', main: 488, towerH: 100, deckW: 34, side: 0.38, bigIdx: 2 },
  { name: /^George Washington Bridge/, label: 'George Washington Bridge', kind: 'gwb', main: 1067, towerH: 184, deckW: 36, side: 0.3, bigIdx: 4 },
  { name: /Queensboro Bridge/, label: 'Queensboro Bridge', kind: 'truss', main: 0, towerH: 0, deckW: 28, side: 0, bigIdx: 3 },
];

export function buildBridgeStructures(w: WorldData, net: RoadNet, col: Collision): THREE.Group {
  const group = new THREE.Group();
  const gSt = new GBuf(), gSteel = new GBuf(), gCable = new GBuf();
  const stone = srgb(150, 138, 118), steel = srgb(92, 100, 108), gwbCol = srgb(120, 126, 130), cableCol = srgb(40, 40, 44);
  for (const spec of BRIDGES) {
    const P: [number, number][] = [];
    const roads: number[] = [];
    for (let r = 0; r < w.nR; r++) {
      if (!(w.rFlags[r] & 4) || w.rCls[r] > 4 || !w.rName[r] || !spec.name.test(w.names[w.rName[r] - 1])) continue;
      roads.push(r);
      for (let k = 0; k < w.rN[r]; k++) P.push([w.rPts[(w.rStart[r] + k) * 2], w.rPts[(w.rStart[r] + k) * 2 + 1]]);
    }
    if (P.length < 4) continue;
    // Beams and hangers follow the same engineered deck as driving and road rendering.
    const deckY = (_bi: number, x: number, z: number) => {
      let distance = Infinity, y = 0;
      for (const r of roads) {
        const start = w.rStart[r];
        for (let k = 0; k + 1 < w.rN[r]; k++) {
          const p = start + k, ax = w.rPts[p * 2], az = w.rPts[p * 2 + 1];
          const dx = w.rPts[(p + 1) * 2] - ax, dz = w.rPts[(p + 1) * 2 + 1] - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const d = (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
          if (d < distance) { distance = d; y = net.deckAt(r, k, t, x, z); }
        }
      }
      return y;
    };
    let mx = 0, mz = 0; for (const p of P) { mx += p[0]; mz += p[1]; } mx /= P.length; mz /= P.length;
    let sxx = 0, sxz = 0, szz = 0; for (const p of P) { const dx = p[0] - mx, dz = p[1] - mz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
    const th = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    const ux = Math.cos(th), uz = Math.sin(th), nx = -uz, nz = ux;
    let smin = 1e9, smax = -1e9; for (const p of P) { const s = (p[0] - mx) * ux + (p[1] - mz) * uz; smin = Math.min(smin, s); smax = Math.max(smax, s); }
    // water intervals along the axis
    const intervals: [number, number][] = []; let cur: number | null = null;
    for (let s = smin - 200; s <= smax + 200; s += 6) {
      const wet = signedCoast(w, mx + ux * s, mz + uz * s, 400) > 8;
      if (wet && cur === null) cur = s; if (!wet && cur !== null) { if (s - cur > 60) intervals.push([cur, s]); cur = null; }
    }
    if (cur !== null) intervals.push([cur, smax]);
    if (!intervals.length) continue;
    const P3 = (s: number, lat: number, y?: number): [number, number, number] => { const x = mx + ux * s + nx * lat, z = mz + uz * s + nz * lat; return [x, y ?? deckY(spec.bigIdx, x, z), z]; };
    const [w0, w1] = [intervals[0][0], intervals[intervals.length - 1][1]];
    if (spec.kind === 'truss') {
      for (const [a, b] of intervals) {
        const len = b - a; const panels = Math.max(2, Math.round(len / 12));
        for (const lat of [-spec.deckW / 2 - 0.5, spec.deckW / 2 + 0.5]) {
          let prevTop: [number, number, number] | null = null, prevBot: [number, number, number] | null = null;
          for (let k = 0; k <= panels; k++) {
            const f = k / panels, s = a + len * f;
            const hT = 6 + 24 * Math.pow(Math.sin(Math.PI * Math.min(1, f)), 1.6);
            const bot = P3(s, lat), top: [number, number, number] = [bot[0], bot[1] + hT, bot[2]];
            bar(gSteel, bot, top, 0.7, steel);
            if (prevTop && prevBot) { bar(gSteel, prevTop, top, 1.0, steel); bar(gSteel, prevBot, bot, 0.8, steel); bar(gSteel, (k % 2 ? prevBot : prevTop), (k % 2 ? top : bot), 0.5, steel); }
            prevTop = top; prevBot = bot;
          }
        }
        for (let k = 0; k <= panels; k += 2) { const s = a + (len * k) / panels, hT = 6 + 24 * Math.pow(Math.sin(Math.PI * k / panels), 1.6); bar(gSteel, P3(s, -spec.deckW / 2, undefined).map((v, i) => (i === 1 ? v + hT : v)) as any, P3(s, spec.deckW / 2).map((v, i) => (i === 1 ? v + hT : v)) as any, 0.5, steel); }
      }
      continue;
    }
    const sm = (w0 + w1) / 2, s0 = sm - spec.main / 2, s1 = sm + spec.main / 2;
    const yT = spec.towerH + 0.0;
    const legOff = spec.deckW / 2 + (spec.kind === 'stone' ? 4.5 : 3.5);
    const legW = spec.kind === 'stone' ? 7.5 : spec.kind === 'gwb' ? 7 : 5.5, legD = spec.kind === 'stone' ? 10 : spec.kind === 'gwb' ? 9 : 6.5;
    const tcol = spec.kind === 'stone' ? stone : spec.kind === 'gwb' ? gwbCol : steel;
    const Gt = spec.kind === 'stone' ? gSt : gSteel;
    const ang = Math.atan2(-uz, ux);
    for (const sT of [s0, s1]) {
      const c = P3(sT, 0); const baseY = -4;
      for (const sg of [-1, 1]) {
        const lx = c[0] + nx * legOff * sg, lz = c[2] + nz * legOff * sg;
        if (spec.kind === 'stone') { Gt.box(lx, baseY, lz, legD, yT - baseY - 8, legW, ang, tcol); Gt.box(lx, yT - 8, lz, legD * 0.84, 8, legW * 0.84, ang, tcol); Gt.pyramid(lx, yT, lz, legW * 0.52, 0.3, 7, 4, Math.PI / 4 + ang, tcol); }
        else { Gt.box(lx, baseY, lz, legD, yT - baseY, legW, ang, tcol); }
        col.addSolid(rectPts(lx, lz, legD, legW, ang), baseY, yT);
      }
      const nStruts = spec.kind === 'stone' ? 2 : spec.kind === 'gwb' ? 9 : 5;
      for (let k = 1; k <= nStruts; k++) {
        const yy = spec.kind === 'stone' ? (k === 1 ? yT - 6 : c[1] + 20) : c[1] + 8 + ((yT - c[1] - 14) * (k - 1)) / Math.max(1, nStruts - 1);
        Gt.box(c[0], yy, c[2], legD * 0.75, spec.kind === 'stone' ? 6 : 3, legOff * 2 - legW * 0.8, ang, tcol);
        if (spec.kind !== 'stone' && k < nStruts) {
          const yn = c[1] + 8 + ((yT - c[1] - 14) * k) / Math.max(1, nStruts - 1);
          bar(gSteel, [c[0] - nx * legOff, yy, c[2] - nz * legOff], [c[0] + nx * legOff, yn, c[2] + nz * legOff], 1.0, tcol);
          bar(gSteel, [c[0] + nx * legOff, yy, c[2] + nz * legOff], [c[0] - nx * legOff, yn, c[2] - nz * legOff], 1.0, tcol);
        }
      }
      if (spec.kind === 'stone') { // gothic pointed arches (portals)
        for (let k = 0; k < 2; k++) { const px = c[0], pz = c[2]; void px; void pz; }
        gSt.pyramid(c[0], yT - 6, c[2], 3.4, 0.2, 5, 4, ang, stone);
      }
    }
    // cables, hangers, suspension
    const side = spec.main * spec.side;
    const cableLat = spec.deckW / 2 + 0.5 + (spec.kind === 'gwb' ? 0 : 0);
    const cw = spec.kind === 'gwb' ? 1.5 : 0.9;
    const yMid = deckY(spec.bigIdx, ...(P3(sm, 0).filter((_, i) => i !== 1) as [number, number])) + 3.5;
    for (const sg of [-1, 1]) {
      const lat = legOff * sg * 0 + (cableLat) * sg;
      const topY = yT - 1.5;
      const pts: [number, number, number][] = [];
      // side span west
      const sa = s0 - side, sb = s1 + side;
      const cabY = (s: number): number => {
        if (s < s0) { const f = (s - sa) / (s0 - sa); const anc = deckY(spec.bigIdx, ...(P3(sa, 0).filter((_, i) => i !== 1) as [number, number])) + 6; return anc + (topY - anc) * f - Math.sin(Math.PI * f) * 3; }
        if (s > s1) { const f = (sb - s) / (sb - s1); const anc = deckY(spec.bigIdx, ...(P3(sb, 0).filter((_, i) => i !== 1) as [number, number])) + 6; return anc + (topY - anc) * f - Math.sin(Math.PI * f) * 3; }
        const q = (s - sm) / (spec.main / 2); return yMid + (topY - yMid) * q * q;
      };
      for (let s = sa; s <= sb + 0.1; s += 10) { const p = P3(s, lat, cabY(s)); pts.push(p); }
      for (let k = 0; k + 1 < pts.length; k++) bar(gCable, pts[k], pts[k + 1], cw, cableCol);
      for (let s = sa + 14; s < sb; s += spec.kind === 'gwb' ? 18 : 14) {
        if (Math.abs(s - s0) < 6 || Math.abs(s - s1) < 6) continue;
        const cy = cabY(s), dy = deckY(spec.bigIdx, ...(P3(s, lat).filter((_, i) => i !== 1) as [number, number]));
        bar(gCable, P3(s, lat, cy), P3(s, lat, dy + 0.9), 0.22, cableCol);
      }
      if (spec.kind === 'stone') { // diagonal stays
        for (const sT of [s0, s1]) for (let k = 1; k <= 14; k++) for (const dir of [-1, 1]) {
          const s = sT + dir * k * 15; if (s < sa || s > sb) continue;
          bar(gCable, P3(sT, lat, topY - 1), P3(s, lat * 0.9, deckY(spec.bigIdx, ...(P3(s, lat).filter((_, i) => i !== 1) as [number, number])) + 1), 0.1, cableCol);
        }
      }
    }
    // stiffening trusses along both sides of the deck
    if (spec.kind !== 'stone' || true) {
      const hT = spec.kind === 'gwb' ? 9 : spec.kind === 'stone' ? 4.5 : 7;
      const sa = s0 - side, sb = s1 + side;
      for (const sg of [-1, 1]) {
        let pt: [number, number, number] | null = null, pb: [number, number, number] | null = null;
        let k = 0;
        for (let s = sa; s <= sb + 0.1; s += 9, k++) {
          const b = P3(s, spec.deckW / 2 * sg), t2: [number, number, number] = [b[0], b[1] + (spec.kind === 'stone' ? 3.2 : hT * 0.5), b[2]], bt: [number, number, number] = [b[0], b[1] - hT * 0.55, b[2]];
          bar(gSteel, bt, t2, 0.4, steel);
          if (pt && pb) { bar(gSteel, pt, t2, 0.5, steel); bar(gSteel, pb, bt, 0.6, steel); bar(gSteel, k % 2 ? pb : pt, k % 2 ? t2 : bt, 0.35, steel); }
          pt = t2; pb = bt;
        }
      }
    }
  }
  const add = (g: GBuf, mat: THREE.Material) => { const geo = g.toGeometry(true); if (geo) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); } };
  add(gSt, makeVertexColorMaterial({ roughness: 0.9, metalness: 0, emissiveNight: true }));
  add(gSteel, makeVertexColorMaterial({ roughness: 0.55, metalness: 0.6, emissiveNight: true }));
  add(gCable, makeVertexColorMaterial({ roughness: 0.5, metalness: 0.5, emissiveNight: true }));
  void landAt;
  return group;
}
