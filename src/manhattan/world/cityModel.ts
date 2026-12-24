import { ColliderData } from './collision';

export interface CityBuildingData {
  nB: number;
  nPolys: number;
  bPolyStart: Uint32Array;
  polyStart: Uint32Array;
  pts: Float32Array;
  edgeFlags: Uint8Array;
  bId: Uint32Array;
  yBase: Float32Array;
  yTop: Float32Array;
  roofH: Float32Array;
  groundH: Uint16Array;
  year: Uint16Array;
  flags: Uint16Array;
  info: Uint8Array; // style, wall, roofShape, roofDir, floors, use
  wallRGB: Uint8Array;
  roofRGB: Uint8Array;
}

export interface CityModel {
  data: CityBuildingData;
  colliders: ColliderData;
  bounds: { x0: number; z0: number; x1: number; z1: number };
}

const align4 = (n: number) => (n + 3) & ~3;

/** Reversible switch: `?legacyCity=1` or VITE_CITY_MODEL=legacy restores the bundled procedural city. */
export function legacyCityRequested(): boolean {
  if (import.meta.env.VITE_CITY_MODEL === 'legacy') return true;
  if (typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search);
    return q.get('legacyCity') === '1' || q.get('cityModel') === 'legacy';
  }
  return false;
}

function parseBuildingData(buf: ArrayBuffer): CityBuildingData {
  const dv = new DataView(buf);
  if (buf.byteLength < 16 || dv.getUint32(0, true) !== 0x594e4b42 || dv.getUint32(4, true) !== 1) {
    throw new Error('Invalid bikenyc city asset');
  }
  const nB = dv.getUint32(8, true), nPolys = dv.getUint32(12, true);
  let off = 16;
  const bPolyStart = new Uint32Array(buf, off, nB + 1); off = align4(off + (nB + 1) * 4);
  const polyStart = new Uint32Array(buf, off, nPolys + 1); off = align4(off + (nPolys + 1) * 4);
  const nPts = polyStart[nPolys];
  const pts = new Float32Array(buf, off, nPts * 2); off = align4(off + nPts * 8);
  const edgeFlags = new Uint8Array(buf, off, nPts); off = align4(off + nPts);
  const bId = new Uint32Array(buf, off, nB); off = align4(off + nB * 4);
  const yBase = new Float32Array(buf, off, nB); off = align4(off + nB * 4);
  const yTop = new Float32Array(buf, off, nB); off = align4(off + nB * 4);
  const roofH = new Float32Array(buf, off, nB); off = align4(off + nB * 4);
  const groundH = new Uint16Array(buf, off, nB); off = align4(off + nB * 2);
  const year = new Uint16Array(buf, off, nB); off = align4(off + nB * 2);
  const flags = new Uint16Array(buf, off, nB); off = align4(off + nB * 2);
  const info = new Uint8Array(buf, off, nB * 6); off = align4(off + nB * 6);
  const wallRGB = new Uint8Array(buf, off, nB * 3); off = align4(off + nB * 3);
  const roofRGB = new Uint8Array(buf, off, nB * 3); off += nB * 3;
  if (off > buf.byteLength) throw new Error('Truncated bikenyc city asset');
  return {
    nB, nPolys, bPolyStart, polyStart, pts, edgeFlags, bId, yBase, yTop, roofH,
    groundH, year, flags, info, wallRGB, roofRGB,
  };
}

function buildColliders(d: CityBuildingData): ColliderData {
  const n = d.nB;
  const nPts = new Uint16Array(n);
  const base = new Float32Array(n);
  const top = new Float32Array(n);
  const out = new Float32Array(d.pts.length);
  let count = 0, used = 0;
  for (let i = 0; i < n; i++) {
    const p0 = d.bPolyStart[i], p1 = d.bPolyStart[i + 1];
    let best = -1, bestArea = 0;
    for (let p = p0; p < p1; p++) {
      const s = d.polyStart[p], e = d.polyStart[p + 1], m = e - s;
      if (m < 3) continue;
      let a = 0;
      for (let k = 0; k < m; k++) {
        const j = (k + 1) % m;
        a += d.pts[(s + k) * 2] * d.pts[(s + j) * 2 + 1] - d.pts[(s + j) * 2] * d.pts[(s + k) * 2 + 1];
      }
      if (Math.abs(a) > bestArea) { bestArea = Math.abs(a); best = p; }
    }
    if (best < 0) continue;
    const s = d.polyStart[best], e = d.polyStart[best + 1], m = e - s;
    let a = 0;
    for (let k = 0; k < m; k++) {
      const j = (k + 1) % m;
      a += d.pts[(s + k) * 2] * d.pts[(s + j) * 2 + 1] - d.pts[(s + j) * 2] * d.pts[(s + k) * 2 + 1];
    }
    nPts[count] = m;
    base[count] = d.yBase[i] - 3;
    top[count] = d.yTop[i] + d.roofH[i];
    const rev = a < 0;
    for (let k = 0; k < m; k++) {
      const src = rev ? (m - 1 - k) : k;
      out[used * 2] = d.pts[(s + src) * 2];
      out[used * 2 + 1] = d.pts[(s + src) * 2 + 1];
      used++;
    }
    count++;
  }
  return {
    nPts: nPts.subarray(0, count),
    base: base.subarray(0, count),
    top: top.subarray(0, count),
    pts: out.subarray(0, used * 2),
  };
}

/** Loads exact bikenyc building/roof/storefront data extracted from the site's world packs. */
export async function loadCityModel(progress: (s: string, f: number) => void): Promise<CityModel> {
  const base = import.meta.env.BASE_URL || '/';
  progress('Loading bikenyc city buildings', 0.32);
  const res = await fetch(`${base}models/bikenyc-city.bin`);
  if (!res.ok) throw new Error(`City model asset failed (${res.status})`);
  const buf = await res.arrayBuffer();
  progress('Building city facade, roof & storefront data', 0.38);
  const data = parseBuildingData(buf);
  const colliders = buildColliders(data);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < data.pts.length; i += 2) {
    const x = data.pts[i], z = data.pts[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return { data, colliders, bounds: { x0, z0, x1, z1 } };
}
