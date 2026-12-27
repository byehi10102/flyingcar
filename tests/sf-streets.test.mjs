import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

// Regression guard for the flattened SF street/sidewalk height grids.
// Before flattening these hillside tiles had sidewalks rising up to 8 m above the
// adjacent flat road; the road-projected height rebuild removes those lateral cliffs.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tilesDir = path.join(root, 'public/sf/r/d00dbeec96/world/tiles');
const TYPES = {
  uint8: [Uint8Array, 1], int8: [Int8Array, 1],
  uint16: [Uint16Array, 2], int16: [Int16Array, 2],
  uint32: [Uint32Array, 4], int32: [Int32Array, 4], float32: [Float32Array, 4],
};
function unpack(file) {
  let b = fs.readFileSync(file);
  if (b[0] === 31 && b[1] === 139) b = zlib.gunzipSync(b);
  const jsonLen = b.readUInt32LE(0);
  const parsed = JSON.parse(b.subarray(4, 4 + jsonLen).toString());
  const base = 4 + jsonLen;
  const arrays = {};
  for (const [name, [type, off, count, codec = 0]] of Object.entries(parsed.arrays)) {
    const [Ctor, bpe] = TYPES[type];
    const src = b.subarray(base + off, base + off + count * bpe);
    const U = bpe === 1 ? Uint8Array : bpe === 2 ? Uint16Array : Uint32Array;
    const u = new U(count);
    if (bpe === 1) new Uint8Array(u.buffer).set(src);
    else if (codec & 16) {
      if (bpe === 2) for (let i = 0; i < count; i++) u[i] = src[i] | (src[i + count] << 8);
      else for (let i = 0; i < count; i++) u[i] = src[i] | (src[i + count] << 8) | (src[i + 2 * count] << 16) | (src[i + 3 * count] << 24);
    } else new Uint8Array(u.buffer).set(src);
    const stride = codec & 15;
    if (stride) {
      if (bpe === 1) for (let i = stride; i < count; i++) u[i] = u[i] + u[i - stride];
      else {
        for (let i = 0; i < Math.min(stride, count); i++) u[i] = (u[i] >>> 1) ^ -(u[i] & 1);
        for (let i = stride; i < count; i++) { const t = u[i]; u[i] = ((t >>> 1) ^ -(t & 1)) + u[i - stride]; }
      }
    }
    arrays[name] = bpe === 1 ? u : new Ctor(u.buffer);
  }
  return { meta: parsed.meta, arrays };
}
function loadTile(i, j) {
  const { meta, arrays } = unpack(path.join(tilesDir, `${i}_${j}.bin`));
  const h = arrays.h;
  const H = new Float32Array(4489);
  let prevRow = 0;
  for (let r = 0; r < 67; r++) {
    let row = 0;
    for (let c = 0; c < 67; c++) {
      const o = h[r * 67 + c];
      if (c === 0) row = prevRow = r === 0 ? o : prevRow + o; else row += o;
      H[r * 67 + c] = row / 100;
    }
  }
  return { i, j, x0: i * 256, z0: j * 256, H, gp: arrays.gp, gi: arrays.gi, groups: meta.groups };
}
const enc = (v) => (v * 256) / 65535;
const snap = (e) => { const s = Math.round(e / 4) * 4; return Math.abs(e - s) < 0.005 ? s : e; };
function slantedWalkHits(tile) {
  const { H, gp, gi, groups, x0, z0 } = tile;
  const hgt = (x, z) => {
    const n = x / 4 + 1, r = z / 4 + 1;
    const i = Math.min(65, Math.max(0, Math.floor(n))), j = Math.min(65, Math.max(0, Math.floor(r)));
    const ox = Math.min(1, n - i), oz = Math.min(1, r - j);
    return (H[j * 67 + i] * (1 - ox) + H[j * 67 + i + 1] * ox) * (1 - oz) +
      (H[(j + 1) * 67 + i] * (1 - ox) + H[(j + 1) * 67 + i + 1] * ox) * oz;
  };
  const tris = { 0: new Map(), 1: new Map() };
  const keyOf = (id) => { const x = snap(enc(gp[id * 2])), z = snap(enc(gp[id * 2 + 1])); return `${x.toFixed(2)},${z.toFixed(2)}`; };
  for (const [cls, start, count] of groups) {
    if (cls !== 0 && cls !== 1) continue;
    const map = tris[cls];
    for (let e = start; e < start + count; e += 3) {
      const ids = [gi[e], gi[e + 1], gi[e + 2]];
      const keys = ids.map(keyOf);
      const p = keys.map((key) => { const [x, z] = key.split(',').map(Number); return { x, z, y: hgt(x, z) + (cls === 0 ? 0 : 0.14) }; });
      const [a, b, c] = p;
      const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
      if (area < 0.05) continue;
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
      const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      const deg = len < 1e-8 ? 0 : Math.atan2(Math.hypot(nx, nz), Math.abs(ny)) * 180 / Math.PI;
      for (let k = 0; k < 3; k++) {
        const ka = keys[k], kb = keys[(k + 1) % 3];
        if (ka === kb) continue;
        const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        let list = map.get(ek);
        if (!list) map.set(ek, (list = []));
        list.push({ p, third: p[(k + 2) % 3], edge: [k, (k + 1) % 3], deg, area });
      }
    }
  }
  const hits = [];
  for (const [ek, walks] of tris[1]) {
    const roads = tris[0].get(ek);
    if (!roads) continue;
    for (const w of walks) for (const r of roads) {
      const ra = r.p[r.edge[0]], rb = r.p[r.edge[1]], rc = r.third, wc = w.third;
      const det = (rb.x - ra.x) * (rc.z - ra.z) - (rb.z - ra.z) * (rc.x - ra.x);
      let roadY;
      if (Math.abs(det) < 1e-6) roadY = (ra.y + rb.y) / 2;
      else {
        const u = ((wc.x - ra.x) * (rc.z - ra.z) - (wc.z - ra.z) * (rc.x - ra.x)) / det;
        const v = ((rb.x - ra.x) * (wc.z - ra.z) - (rb.z - ra.z) * (wc.x - ra.x)) / det;
        roadY = ra.y + u * (rb.y - ra.y) + v * (rc.y - ra.y);
      }
      const delta = wc.y - (roadY + 0.14);
      const width = Math.hypot(wc.x - ra.x, wc.z - ra.z);
      if (Number.isFinite(delta) && Math.abs(delta) > 0.4 && width < 10 && r.deg < 5 && r.area > 0.5 && w.area > 0.3) {
        hits.push({ x: +(x0 + wc.x).toFixed(1), z: +(z0 + wc.z).toFixed(1), delta: +delta.toFixed(2) });
      }
    }
  }
  return hits;
}

// Tiles that had hillside sidewalk cliffs in the unpatched mirror (up to 34 hits each).
const flatTiles = ['-9_7', '3_14', '1_12', '-6_-4', '10_-7', '-12_6'];
for (const key of flatTiles) {
  const [i, j] = key.split('_').map(Number);
  const hits = slantedWalkHits(loadTile(i, j));
  assert.equal(hits.length, 0, `tile ${key} still has flat-road sidewalk cliffs: ${JSON.stringify(hits.slice(0, 3))}`);
}
// Two tiles keep one pre-existing junction-overlap bank each (where two streets' corridors cross
// on a steep slope); every other hillside cliff on them is gone.
for (const key of ['-2_5', '-9_11']) {
  const [i, j] = key.split('_').map(Number);
  const hits = slantedWalkHits(loadTile(i, j));
  assert.ok(hits.length <= 1, `tile ${key} regressed to ${hits.length} sidewalk cliffs: ${JSON.stringify(hits.slice(0, 3))}`);
}

// Adjacent tiles must agree on their 3-column overlap of height samples (seam integrity).
for (const [a, b] of [['10_-8', '10_-7'], ['1_12', '1_13'], ['-6_-4', '-6_-3'], ['-9_7', '-8_7']]) {
  const [ai, aj] = a.split('_').map(Number), [bi, bj] = b.split('_').map(Number);
  const ta = loadTile(ai, aj), tb = loadTile(bi, bj);
  let max = 0;
  if (bi === ai + 1) for (let r = 0; r < 67; r++) for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(ta.H[r * 67 + 64 + c] - tb.H[r * 67 + c]));
  else for (let r = 0; r < 3; r++) for (let c = 0; c < 67; c++) max = Math.max(max, Math.abs(ta.H[(64 + r) * 67 + c] - tb.H[r * 67 + c]));
  assert.ok(max < 0.05, `height seam ${a}/${b} broke: ${max.toFixed(2)} m`);
}
console.log(`sf-streets: ${flatTiles.length} hillside sidewalk tiles flat (+2 junction tiles <=1); overlaps aligned`);
