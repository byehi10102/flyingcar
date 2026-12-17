// Decoding of the real-data bundle (NYC Open Data + OSM + DEM) into typed arrays in a single metric frame.
// Frame: x = east (m), z = south (m), y = up (m, above NAVD88 sea level). Origin: 40.758N, 73.9855W (Times Square area).
import blob from '../data/manhattan.b64?raw';

export const LAT0 = 40.758, LON0 = -73.9855, KX = 84422.7, KZ = 111050;
export const lonLatToXZ = (lon: number, lat: number): [number, number] => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
export const xzToLonLat = (x: number, z: number): [number, number] => [LON0 + x / KX, LAT0 - z / KZ];

export interface Park { name: string; type: string; rings: Float32Array[]; bb: [number, number, number, number]; acres: number }
export interface WaterBody { kind: number; rings: Float32Array[]; bb: [number, number, number, number] }
export interface Pier { kind: number; closed: boolean; width: number; pts: Float32Array }

export interface WorldData {
  land: { hole: boolean; pts: Float32Array }[];
  dem: { x0: number; z0: number; nx: number; nz: number; cell: number; h: Float32Array };
  // buildings (struct of arrays)
  nB: number; bStart: Uint32Array; bN: Uint8Array; bPts: Float32Array;
  bH: Float32Array; bYear: Uint16Array; bUse: Uint8Array; bCls: Uint8Array; bCn: Uint8Array; bKind: Uint8Array;
  bBB: Float32Array; // minx,minz,maxx,maxz
  bBase: Float32Array; // base elevation (min terrain under footprint)
  // roads
  nR: number; rStart: Uint32Array; rN: Uint16Array; rPts: Float32Array;
  rCls: Uint8Array; rFlags: Uint8Array; rLayer: Int8Array; rLanes: Uint8Array; rName: Uint16Array; rWidthTag: Float32Array;
  names: string[];
  parks: Park[]; water: WaterBody[]; piers: Pier[];
  trees: Float32Array; // x,z,dbh,species
  topSpc: string[];
  furn: Float32Array; // kind,x,z
  // land mask
  mask: Uint8Array; mx0: number; mz0: number; mnx: number; mnz: number; mcell: number;
  coastGrid: Map<number, Float32Array>;
}

function decodePoly(d: number[], ofs: number, n: number): Float32Array {
  const out = new Float32Array(n * 2);
  let px = 0, pz = 0;
  for (let i = 0; i < n; i++) { px += d[ofs + i * 2]; pz += d[ofs + i * 2 + 1]; out[i * 2] = px / 10; out[i * 2 + 1] = pz / 10; }
  return out;
}
function bbOf(r: Float32Array): [number, number, number, number] {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); }
  return [a, b, c, d];
}

async function gunzipB64(b64: string): Promise<string> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return await new Response(stream).text();
}

// The source data around this block contains tunnel approaches and many short,
// diagonal connector ways. Replace that one block with a small orthogonal district
// so the generated junction and signal systems have clean four-way crossings.
function retrofitMidtownDistrict(raw: any) {
  const cx = 1020, cz = 1360;
  const h = [0.878, 0.479];       // local east/west street axis
  const v = [0.479, -0.878];      // perpendicular avenue axis
  const half = 145;
  const toLocal = (x: number, z: number) => ({ q: (x - cx) * h[0] + (z - cz) * h[1], r: (x - cx) * v[0] + (z - cz) * v[1] });
  const crossesBlock = (a: { q: number; r: number }, b: { q: number; r: number }) => {
    const dx = b.q - a.q, dr = b.r - a.r;
    let t0 = 0, t1 = 1;
    for (const [p, d] of [[a.q + half, dx], [half - a.q, -dx], [a.r + half, dr], [half - a.r, -dr]] as [number, number][]) {
      if (Math.abs(d) < 1e-6) { if (p < 0) return false; continue; }
      const t = -p / d;
      if (d > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
    return true;
  };
  const rawRoadPoints = (r: number[]) => {
    const out: [number, number][] = [];
    let x = 0, z = 0;
    for (let i = 0; i < r[6]; i++) { x += r[7 + i * 2]; z += r[8 + i * 2]; out.push([x / 10, z / 10]); }
    return out;
  };

  // Keep highways, bridges, tunnels, and the surrounding network. Only surface
  // local streets are removed, which confines the retrofit to this district.
  raw.roads = raw.roads.filter((r: number[]) => {
    if (r[0] > 7 || (r[1] & 12) || r[2] !== 0) return true;
    const p = rawRoadPoints(r);
    for (let i = 0; i + 1 < p.length; i++) if (crossesBlock(toLocal(...p[i]), toLocal(...p[i + 1]))) return false;
    return true;
  });

  const nameIds = new Map<string, number>();
  const nameId = (name: string) => {
    const id = nameIds.get(name);
    if (id !== undefined) return id;
    const existing = raw.names.indexOf(name) + 1;
    if (existing) return nameIds.set(name, existing), existing;
    raw.names.push(name);
    const newId = raw.names.length;
    nameIds.set(name, newId);
    return newId;
  };
  const encodedLine = (points: [number, number][]) => {
    const out: number[] = [];
    let px = 0, pz = 0;
    for (const [x, z] of points) {
      const ix = Math.round(x * 10), iz = Math.round(z * 10);
      out.push(ix - px, iz - pz); px = ix; pz = iz;
    }
    return out;
  };
  const addRoad = (name: string, points: [number, number][]) => {
    const encoded = encodedLine(points);
    raw.roads.push([4, 0, 0, 2, nameId(name), 0, points.length, ...encoded]);
  };
  const worldPoint = (q: number, r: number): [number, number] => [cx + h[0] * q + v[0] * r, cz + h[1] * q + v[1] * r];
  const grid = [-125, -75, -25, 25, 75, 125];
  for (let i = 0; i < grid.length; i++) {
    const q = grid[i];
    addRoad(`Midtown Grid Avenue ${i + 1}`, [worldPoint(q, -180), worldPoint(q, 180)]);
    const r = grid[i];
    addRoad(`Midtown Grid Street ${i + 1}`, [worldPoint(-180, r), worldPoint(180, r)]);
  }

  // Clear old footprints in the same block before adding regular, road-fronting
  // buildings. The existing building renderer handles these raw records normally.
  raw.bld = raw.bld.filter((b: number[]) => {
    const p = rawBuildingPoints(b);
    const local = p.map(([x, z]) => toLocal(x, z));
    const q0 = Math.min(...local.map((a) => a.q)), q1 = Math.max(...local.map((a) => a.q));
    const r0 = Math.min(...local.map((a) => a.r)), r1 = Math.max(...local.map((a) => a.r));
    return q1 < -half - 18 || q0 > half + 18 || r1 < -half - 18 || r0 > half + 18;
  });
  const addBuilding = (q: number, r: number, w: number, d: number, height: number, use: number, cls: number) => {
    const corners = [[q - w / 2, r - d / 2], [q + w / 2, r - d / 2], [q + w / 2, r + d / 2], [q - w / 2, r + d / 2]] as [number, number][];
    const points = corners.map(([a, b]) => worldPoint(a, b));
    raw.bld.push([4, Math.round(height * 10), 0, 1980, use * 1000 + cls * 10, 0, 0, ...encodedLine(points)]);
  };
  const blockCenters = [-100, -50, 0, 50, 100];
  let seed = 0;
  for (const q of blockCenters) for (const r of blockCenters) {
    const tall = (seed++ % 7) === 0;
    addBuilding(q - 18, r + 17, 30, 32, tall ? 54 : 18 + (seed % 4) * 5, 3, 4);
    addBuilding(q + 20, r - 18, 27, 29, 14 + (seed % 5) * 4, 4, 19);
  }
}

function rawBuildingPoints(b: number[]): [number, number][] {
  const out: [number, number][] = [];
  let x = 0, z = 0;
  for (let i = 0; i < b[0]; i++) { x += b[7 + i * 2]; z += b[8 + i * 2]; out.push([x / 10, z / 10]); }
  return out;
}

export async function loadWorld(progress: (s: string, f: number) => void): Promise<WorldData> {
  progress('Decompressing real-world dataset', 0.02);
  const json = await gunzipB64(blob);
  await new Promise((r) => setTimeout(r, 0));
  progress('Parsing geometry', 0.08);
  const raw = JSON.parse(json);
  retrofitMidtownDistrict(raw);
  await new Promise((r) => setTimeout(r, 0));

  // land
  const land = raw.land.map((l: any) => ({ hole: !!l.hole, pts: decodePoly(l.p, 0, l.p.length / 2) }));

  // dem
  const D = raw.dem;
  const h = new Float32Array(D.nx * D.nz);
  let acc = 0;
  for (let i = 0; i < h.length; i++) { acc += D.d[i]; h[i] = acc / 10; }

  // buildings
  progress('Building footprints', 0.14);
  const nB = raw.bld.length;
  let totalPts = 0;
  for (const b of raw.bld) totalPts += b[0];
  const bStart = new Uint32Array(nB), bN = new Uint8Array(nB), bPts = new Float32Array(totalPts * 2);
  const bH = new Float32Array(nB), bYear = new Uint16Array(nB), bUse = new Uint8Array(nB), bCls = new Uint8Array(nB), bCn = new Uint8Array(nB), bKind = new Uint8Array(nB);
  const bBB = new Float32Array(nB * 4), bBase = new Float32Array(nB);
  let po = 0;
  for (let i = 0; i < nB; i++) {
    const b = raw.bld[i];
    const n = Math.min(255, b[0]);
    bStart[i] = po; bN[i] = n;
    bH[i] = b[1] / 10; bYear[i] = b[3]; bUse[i] = Math.floor(b[4] / 1000); bCls[i] = Math.floor((b[4] % 1000) / 10); bCn[i] = b[5]; bKind[i] = b[6];
    let px = 0, pz = 0, a = 1e9, bb = 1e9, c = -1e9, d = -1e9;
    for (let k = 0; k < n; k++) {
      px += b[7 + k * 2]; pz += b[8 + k * 2];
      const x = px / 10, z = pz / 10;
      bPts[(po + k) * 2] = x; bPts[(po + k) * 2 + 1] = z;
      if (x < a) a = x; if (x > c) c = x; if (z < bb) bb = z; if (z > d) d = z;
    }
    bBB[i * 4] = a; bBB[i * 4 + 1] = bb; bBB[i * 4 + 2] = c; bBB[i * 4 + 3] = d;
    po += n;
  }
  raw.bld.length = 0;

  // roads
  progress('Street network', 0.22);
  const nR = raw.roads.length;
  let rp = 0;
  for (const r of raw.roads) rp += r[6];
  const rStart = new Uint32Array(nR), rN = new Uint16Array(nR), rPts = new Float32Array(rp * 2);
  const rCls = new Uint8Array(nR), rFlags = new Uint8Array(nR), rLayer = new Int8Array(nR), rLanes = new Uint8Array(nR), rName = new Uint16Array(nR), rWidthTag = new Float32Array(nR);
  let ro = 0;
  for (let i = 0; i < nR; i++) {
    const r = raw.roads[i];
    rCls[i] = r[0]; rFlags[i] = r[1]; rLayer[i] = r[2]; rLanes[i] = r[3]; rName[i] = r[4]; rWidthTag[i] = r[5] / 10;
    rStart[i] = ro; rN[i] = r[6];
    const pts = decodePoly(r, 7, r[6]);
    // Gameplay override: Fifth Avenue between 53rd and 54th is bidirectional.
    if (raw.names[r[4] - 1] === '5th Avenue' && r[2] === 0 && !(r[1] & 12) &&
        Math.hypot(pts[0] - 854.3, pts[1] + 338.4) < 1 &&
        Math.hypot(pts[pts.length - 2] - 815.2, pts[pts.length - 1] + 267.5) < 1) {
      rFlags[i] &= ~1;
      rLanes[i] = 4;
    }
    rPts.set(pts, ro * 2);
    ro += r[6];
  }
  raw.roads.length = 0;

  const parks: Park[] = raw.parks.map((p: any) => {
    const rings = p.r.map((q: number[]) => decodePoly(q, 0, q.length / 2));
    return { name: p.n, type: p.t, rings, bb: bbOf(rings[0]), acres: p.a };
  });
  const water: WaterBody[] = raw.water.map((w: any) => { const rings = w.r.map((q: number[]) => decodePoly(q, 0, q.length / 2)); return { kind: w.k, rings, bb: bbOf(rings[0]) }; });
  const piers: Pier[] = raw.piers.map((p: any) => ({ kind: p.k, closed: !!p.c, width: p.w, pts: decodePoly(p.p, 0, p.p.length / 2) }));
  const trees = new Float32Array(raw.trees.length);
  for (let i = 0; i < trees.length; i += 4) { trees[i] = raw.trees[i] / 10; trees[i + 1] = raw.trees[i + 1] / 10; trees[i + 2] = raw.trees[i + 2]; trees[i + 3] = raw.trees[i + 3]; }
  const furn = new Float32Array(raw.furn.length);
  for (let i = 0; i < furn.length; i += 3) { furn[i] = raw.furn[i]; furn[i + 1] = raw.furn[i + 1] / 10; furn[i + 2] = raw.furn[i + 2] / 10; }

  // land mask raster (4 m) via scanline
  progress('Rasterising coastline', 0.3);
  await new Promise((r) => setTimeout(r, 0));
  const mcell = 4, mx0 = D.x0, mz0 = D.z0, mnx = Math.ceil((D.nx * D.cell) / mcell), mnz = Math.ceil((D.nz * D.cell) / mcell);
  const mask = new Uint8Array(mnx * mnz);
  const xs: number[] = [];
  for (let j = 0; j < mnz; j++) {
    const z = mz0 + (j + 0.5) * mcell;
    xs.length = 0;
    for (const L of land) {
      const p = L.pts, n = p.length / 2;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        const az = p[i * 2 + 1], bz = p[k * 2 + 1];
        if ((az > z) !== (bz > z)) xs.push(p[i * 2] + ((z - az) / (bz - az)) * (p[k * 2] - p[i * 2]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - mx0) / mcell - 0.5)), i1 = Math.min(mnx - 1, Math.floor((xs[k + 1] - mx0) / mcell - 0.5));
      for (let i = i0; i <= i1; i++) mask[j * mnx + i] = 1;
    }
  }
  // coast sample grid
  const coastGrid = new Map<number, Float32Array>();
  const tmp = new Map<number, number[]>();
  for (const L of land) {
    const p = L.pts, n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      const ax = p[i * 2], az = p[i * 2 + 1], bx = p[k * 2], bz = p[k * 2 + 1];
      const len = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(len / 15));
      for (let s = 0; s < m; s++) {
        const x = ax + ((bx - ax) * s) / m, z = az + ((bz - az) * s) / m;
        const key = Math.floor(x / 300) * 10000 + Math.floor(z / 300);
        let arr = tmp.get(key);
        if (!arr) tmp.set(key, (arr = []));
        arr.push(x, z);
      }
    }
  }
  tmp.forEach((v, k) => coastGrid.set(k, new Float32Array(v)));

  // Remove isolated elevated structures captured by the source DEM before using it as ground.
  // Keep the supplied elevations otherwise: the DEM is already a 20 m terrain model. The old
  // post-process amplified every inland height by 42% and layered several metre-scale sine/noise
  // waves over the whole city. Those invented waves were smooth at map scale but made blocks and
  // sidewalks visibly roll, especially where a road-grade sidewalk faded back into the DEM.
  const sourceH = h.slice();
  for (let j = 0; j < D.nz; j++) {
    const gz = D.z0 + (j + 0.5) * D.cell;
    const mj = Math.floor((gz - mz0) / mcell);
    for (let i = 0; i < D.nx; i++) {
      const idx = j * D.nx + i;
      const gx = D.x0 + (i + 0.5) * D.cell;
      const mi = Math.floor((gx - mx0) / mcell);
      const isLand = mi >= 0 && mj >= 0 && mi < mnx && mj < mnz && mask[mj * mnx + mi] === 1;
      if (!isLand || sourceH[idx] <= 7) continue;
      const neighbors: number[] = [];
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oz) continue;
        const nx = i + ox, nz = j + oz;
        if (nx < 0 || nz < 0 || nx >= D.nx || nz >= D.nz) continue;
        const mx = Math.floor((D.x0 + (nx + 0.5) * D.cell - mx0) / mcell);
        const mz = Math.floor((D.z0 + (nz + 0.5) * D.cell - mz0) / mcell);
        if (mx >= 0 && mz >= 0 && mx < mnx && mz < mnz && mask[mz * mnx + mx] === 1) neighbors.push(sourceH[nz * D.nx + nx]);
      }
      if (neighbors.length >= 6) {
        neighbors.sort((a, b) => a - b);
        const median = neighbors[neighbors.length >> 1];
        if (sourceH[idx] > median + 5) h[idx] = median;
      }
    }
  }

  return {
    land, dem: { x0: D.x0, z0: D.z0, nx: D.nx, nz: D.nz, cell: D.cell, h },
    nB, bStart, bN, bPts, bH, bYear, bUse, bCls, bCn, bKind, bBB, bBase,
    nR, rStart, rN, rPts, rCls, rFlags, rLayer, rLanes, rName, rWidthTag, names: raw.names,
    parks, water, piers, trees, topSpc: raw.topSpc, furn,
    mask, mx0, mz0, mnx, mnz, mcell, coastGrid,
  };
}

// ---------- queries ----------
export function landAt(w: WorldData, x: number, z: number): boolean {
  const i = Math.floor((x - w.mx0) / w.mcell), j = Math.floor((z - w.mz0) / w.mcell);
  return i >= 0 && j >= 0 && i < w.mnx && j < w.mnz && w.mask[j * w.mnx + i] === 1;
}

/** bilinear DEM (terrain / sidewalk base, metres) */
export function demAt(w: WorldData, x: number, z: number): number {
  const d = w.dem;
  const fx = (x - d.x0) / d.cell - 0.5, fz = (z - d.z0) / d.cell - 0.5;
  let i = Math.floor(fx), j = Math.floor(fz);
  const tx = fx - i, tz = fz - j;
  i = Math.max(0, Math.min(d.nx - 2, i)); j = Math.max(0, Math.min(d.nz - 2, j));
  const a = d.h[j * d.nx + i], b = d.h[j * d.nx + i + 1], c = d.h[(j + 1) * d.nx + i], e = d.h[(j + 1) * d.nx + i + 1];
  const t1 = Math.max(0, Math.min(1, tx)), t2 = Math.max(0, Math.min(1, tz));
  return a * (1 - t1) * (1 - t2) + b * t1 * (1 - t2) + c * (1 - t1) * t2 + e * t1 * t2;
}

export function coastDistance(w: WorldData, x: number, z: number, maxD = 900): number {
  let best = 1e9;
  const r = Math.ceil(maxD / 300);
  const cx = Math.floor(x / 300), cz = Math.floor(z / 300);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    const arr = w.coastGrid.get((cx + i) * 10000 + (cz + j));
    if (!arr) continue;
    for (let k = 0; k < arr.length; k += 2) { const dd = Math.hypot(arr[k] - x, arr[k + 1] - z); if (dd < best) best = dd; }
  }
  return best;
}
/** signed distance to coast: negative on land, positive over water */
export function signedCoast(w: WorldData, x: number, z: number, maxD = 900): number {
  const d = coastDistance(w, x, z, maxD);
  return landAt(w, x, z) ? -d : d;
}

export function pointInRing(x: number, z: number, r: Float32Array): boolean {
  let c = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** deterministic hash noise helpers */
export function hash2(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
