import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadWorld, Collision } from './road-network.mjs';

const assetPath = fileURLToPath(new URL('../public/models/bikenyc-city.bin', import.meta.url));
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const align4 = (n) => (n + 3) & ~3;

const buf = fs.readFileSync(assetPath);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const dv = new DataView(ab);
assert(dv.getUint32(0, true) === 0x594e4b42 && dv.getUint32(4, true) === 1, 'invalid bikenyc model asset header');
const nB = dv.getUint32(8, true), nPolys = dv.getUint32(12, true);
assert(nB > 55_000 && nB < 60_000, `unexpected building count ${nB}`);
let off = 16;
const bPolyStart = new Uint32Array(ab, off, nB + 1); off = align4(off + (nB + 1) * 4);
const polyStart = new Uint32Array(ab, off, nPolys + 1); off = align4(off + (nPolys + 1) * 4);
const nPts = polyStart[nPolys];
const pts = new Float32Array(ab, off, nPts * 2); off = align4(off + nPts * 8);
const edgeFlags = new Uint8Array(ab, off, nPts); off = align4(off + nPts);
const bId = new Uint32Array(ab, off, nB); off = align4(off + nB * 4);
const yBase = new Float32Array(ab, off, nB); off = align4(off + nB * 4);
const yTop = new Float32Array(ab, off, nB); off = align4(off + nB * 4);
const roofH = new Float32Array(ab, off, nB); off = align4(off + nB * 4);
const groundH = new Uint16Array(ab, off, nB); off = align4(off + nB * 2);
const year = new Uint16Array(ab, off, nB); off = align4(off + nB * 2);
const flags = new Uint16Array(ab, off, nB); off = align4(off + nB * 2);
const info = new Uint8Array(ab, off, nB * 6); off = align4(off + nB * 6);
const wallRGB = new Uint8Array(ab, off, nB * 3); off = align4(off + nB * 3);
const roofRGB = new Uint8Array(ab, off, nB * 3); off += nB * 3;
assert(off <= ab.byteLength, 'truncated bikenyc model asset');

// Bounds, colour variety, storefront coverage and roof detail.
let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9, maxTop = -1e9;
let coloredWall = 0, coloredRoof = 0, shopEdges = 0, roofHeights = 0, pitched = 0, storefrontBuildings = 0;
for (let i = 0; i < nPts; i++) {
  const x = pts[i * 2], z = pts[i * 2 + 1];
  if (x < minx) minx = x; if (x > maxx) maxx = x;
  if (z < minz) minz = z; if (z > maxz) maxz = z;
  if (edgeFlags[i] & 1) shopEdges++;
}
for (let i = 0; i < nB; i++) {
  const t = yTop[i] + roofH[i];
  if (t > maxTop) maxTop = t;
  if (wallRGB[i * 3] + wallRGB[i * 3 + 1] + wallRGB[i * 3 + 2] > 0) coloredWall++;
  if (roofRGB[i * 3] + roofRGB[i * 3 + 1] + roofRGB[i * 3 + 2] > 0) coloredRoof++;
  if (roofH[i] > 0.05) roofHeights++;
  if (info[i * 6 + 2] !== 0) pitched++;
  let hasShop = false;
  for (let p = bPolyStart[i]; p < bPolyStart[i + 1] && !hasShop; p++) {
    for (let k = polyStart[p]; k < polyStart[p + 1]; k++) if (edgeFlags[k] & 1) { hasShop = true; break; }
  }
  if (hasShop) storefrontBuildings++;
}
assert(minx > -6000 && maxx < 8500 && minz > -14500 && maxz < 9000, 'geometry outside game world bounds');
assert(maxTop > 520 && maxTop < 700, `unexpected tallest roof ${maxTop}`);
assert(coloredWall > nB * 0.95 && coloredRoof > nB * 0.95, 'building colours missing');
assert(shopEdges > 20_000 && storefrontBuildings > 8_000, 'site storefront/shop detail missing');
assert(roofHeights > 500 && pitched > 500, 'site roof detail missing');

// Build outer-footprint colliders the same way the runtime does.
const cN = new Uint16Array(nB), cBase = new Float32Array(nB), cTop = new Float32Array(nB);
const cPts = [];
let count = 0;
for (let i = 0; i < nB; i++) {
  let best = -1, bestArea = 0;
  for (let p = bPolyStart[i]; p < bPolyStart[i + 1]; p++) {
    const s = polyStart[p], e = polyStart[p + 1], m = e - s;
    let a = 0;
    for (let k = 0; k < m; k++) { const j = (k + 1) % m; a += pts[(s + k) * 2] * pts[(s + j) * 2 + 1] - pts[(s + j) * 2] * pts[(s + k) * 2 + 1]; }
    if (Math.abs(a) > bestArea) { bestArea = Math.abs(a); best = p; }
  }
  if (best < 0) continue;
  const s = polyStart[best], e = polyStart[best + 1], m = e - s;
  let a = 0;
  for (let k = 0; k < m; k++) { const j = (k + 1) % m; a += pts[(s + k) * 2] * pts[(s + j) * 2 + 1] - pts[(s + j) * 2] * pts[(s + k) * 2 + 1]; }
  cN[count] = m; cBase[count] = yBase[i] - 3; cTop[count] = yTop[i] + roofH[i];
  for (let k = 0; k < m; k++) { const src = a < 0 ? m - 1 - k : k; cPts.push(pts[(s + src) * 2], pts[(s + src) * 2 + 1]); }
  count++;
}
const data = {
  nPts: cN.subarray(0, count), base: cBase.subarray(0, count), top: cTop.subarray(0, count), pts: Float32Array.from(cPts),
};
const w = await loadWorld(() => {});
const col = new Collision(w, new Map(), data);
const push = { nx: 0, nz: 0 };
assert(!col.resolve({ x: 9.23, z: 103.4 }, 1.5, 16, 18, push), 'spawn is blocked by bikenyc building collision');
assert(!col.inside(9.23, 103.4, 16), 'spawn is inside a bikenyc building');
assert(col.inside(-13.5, 1061.6, 20), 'ESB footprint is not solid in collision');
assert(col.roofAt(-13.5, 1061.6, 1000) > 400, 'ESB roof collision missing');
const car = { x: -13.5, z: 1061.6 };
assert(col.resolve(car, 1.2, 20, 22, push), 'ESB does not push the car out');
assert(!col.inside(car.x, car.z, 20), 'ESB push-out left the car inside the building');

let roadSamples = 0, roadBlocked = 0;
for (let r = 0; r < w.nR; r++) {
  if (w.rCls[r] > 7 || w.rLayer[r] !== 0) continue;
  for (let k = 0; k < w.rN[r]; k++) {
    if ((k + r) % 17 !== 0) continue;
    roadSamples++;
    if (col.inside(w.rPts[(w.rStart[r] + k) * 2], w.rPts[(w.rStart[r] + k) * 2 + 1], 16)) roadBlocked++;
  }
}
assert(roadBlocked / roadSamples < 0.03, `bikenyc buildings cover ${(100 * roadBlocked / roadSamples).toFixed(1)}% of road centreline samples`);
console.log(`city model audit: ${nB} buildings, ${nPolys} polygons, ${nPts} points, ${shopEdges} shop edges, ${pitched} pitched roofs, max ${maxTop.toFixed(1)}m, ${count} colliders, ${roadBlocked}/${roadSamples} road samples in buildings`);
