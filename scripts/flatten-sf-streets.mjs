// Flattens street/sidewalk cross-sections in the mirrored RideAroundSF tile DEM.
// The engine samples every ground/sidewalk/building height from each tile's 67x67
// height grid (4 m spacing), so a raw DEM slope next to a road makes sidewalks climb
// up toward buildings. This projects the road centerline grade across the carriageway
// and sidewalk band, leaving the longitudinal street slope intact (hills stay hills).
//
// Usage:
//   node scripts/flatten-sf-streets.mjs                 # dry run (report only)
//   node scripts/flatten-sf-streets.mjs --write         # rewrite changed tiles in place
//   node scripts/flatten-sf-streets.mjs --out <dir>     # write changed tiles to <dir>
//   node scripts/flatten-sf-streets.mjs --single 10_-7  # debug one tile
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SF = path.join(ROOT, 'public/sf/r/d00dbeec96/world');
const TILES = path.join(SF, 'tiles');
const MARGIN = 6;
const CELL = 32;
const SURFACE = new Set(['residential', 'secondary', 'tertiary', 'primary', 'unclassified', 'living_street', 'service', 'trunk', 'busway']);
const TYPES = {
  uint8: [Uint8Array, 1], int8: [Int8Array, 1],
  uint16: [Uint16Array, 2], int16: [Int16Array, 2],
  uint32: [Uint32Array, 4], int32: [Int32Array, 4], float32: [Float32Array, 4],
};

function unpackPack(gz, only) {
  let b = gz;
  if (b[0] === 31 && b[1] === 139) b = zlib.gunzipSync(b);
  const jsonLen = b.readUInt32LE(0);
  const parsed = JSON.parse(b.subarray(4, 4 + jsonLen).toString());
  const base = 4 + jsonLen;
  const arrays = {};
  for (const [name, entry] of Object.entries(parsed.arrays)) {
    if (only && !only.has(name)) continue;
    const [type, off, count, codec = 0] = entry;
    const [Ctor, bpe] = TYPES[type];
    const src = b.subarray(base + off, base + off + count * bpe);
    // Decode in an unsigned container, then reinterpret as the declared type (same as the engine).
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

function loadTileH(tileFile) {
  const { arrays } = unpackPack(fs.readFileSync(tileFile), new Set(['h']));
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
  return H;
}

// Re-encodes the tile h array with the mirror's uint16 byte-shuffle + zigzag/delta codec 17.
function encodeH(H) {
  const count = 4489;
  const C = new Int32Array(count);
  for (let i = 0; i < count; i++) C[i] = Math.round(H[i] * 100);
  const D = new Int16Array(count);
  for (let r = 0; r < 67; r++) for (let c = 0; c < 67; c++) {
    const prev = c === 0 ? (r === 0 ? 0 : C[(r - 1) * 67]) : C[r * 67 + c - 1];
    const d = C[r * 67 + c] - prev;
    if (d < -32768 || d > 32767) throw new Error(`SF height delta out of int16 range: ${d}`);
    D[r * 67 + c] = d;
  }
  const U = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const diff = i === 0 ? D[0] : ((D[i] - D[i - 1]) << 16) >> 16;
    U[i] = ((diff << 1) ^ (diff >> 31)) & 0xffff;
  }
  const bytes = Buffer.alloc(count * 2);
  for (let i = 0; i < count; i++) { bytes[i] = U[i] & 0xff; bytes[count + i] = U[i] >>> 8; }
  return bytes;
}

function loadGraphEdges() {
  const { meta, arrays } = unpackPack(fs.readFileSync(path.join(SF, 'graph.bin')));
  const n = arrays.e_n;
  const pts = arrays.e_pts;
  const flags = arrays.e_flag;
  const out = [];
  let off = 0;
  for (let i = 0; i < n.length; i++) {
    const count = n[i];
    const ptsSlice = new Float32Array(count * 2);
    for (let k = 0; k < count * 2; k++) ptsSlice[k] = pts[off + k] / 10;
    off += count * 2;
    const cls = meta.classes[arrays.e_cls[i]];
    out.push({
      name: meta.names[arrays.e_name[i]],
      cls,
      lanes: arrays.e_lanes[i],
      wl: arrays.e_wl[i] / 10,
      wr: arrays.e_wr[i] / 10,
      walk: arrays.e_sw[i] / 10,
      bridge: (flags[i] & 2) !== 0,
      tunnel: (flags[i] & 4) !== 0,
      pts: ptsSlice,
    });
  }
  return out;
}

const args = process.argv.slice(2);
const write = args.includes('--write');
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : null;
const singleIdx = args.indexOf('--single');
const single = singleIdx >= 0 ? args[singleIdx + 1] : null;
if (write && outDir) throw new Error('use either --write or --out');

const index = JSON.parse(fs.readFileSync(path.join(SF, 'index.json'), 'utf8'));
const tileKeys = single ? [single] : index.tiles.map(([i, j]) => `${i}_${j}`);

// Load only the h grids this run can touch (all tiles for a full pass).
const tileH = new Map();
if (single) {
  const [ti, tj] = single.split('_').map(Number);
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const f = path.join(TILES, `${ti + di}_${tj + dj}.bin`);
    if (fs.existsSync(f)) tileH.set(`${ti + di}_${tj + dj}`, loadTileH(f));
  }
} else {
  for (const key of tileKeys) tileH.set(key, loadTileH(path.join(TILES, key + '.bin')));
}

function originalHAt(x, z) {
  const k = `${Math.floor(x / 256)}_${Math.floor(z / 256)}`;
  const H = tileH.get(k);
  if (!H) return null;
  const x0 = Math.floor(x / 256) * 256, z0 = Math.floor(z / 256) * 256;
  const n = (x - x0) / 4 + 1, r = (z - z0) / 4 + 1;
  const i = Math.min(65, Math.max(0, Math.floor(n))), j = Math.min(65, Math.max(0, Math.floor(r)));
  const ox = Math.min(1, Math.max(0, n - i)), oz = Math.min(1, Math.max(0, r - j));
  return (H[j * 67 + i] * (1 - ox) + H[j * 67 + i + 1] * ox) * (1 - oz) +
    (H[(j + 1) * 67 + i] * (1 - ox) + H[(j + 1) * 67 + i + 1] * ox) * oz;
}

// Bucket surface-road segments by the 32 m cells their carriageway + sidewalk corridor covers.
const buckets = new Map();
function bucketKey(cx, cz) { return cx + ',' + cz; }
const edges = loadGraphEdges();
let segments = 0;
for (const e of edges) {
  if (!SURFACE.has(e.cls) || !(e.lanes > 0) || e.bridge || e.tunnel) continue;
  const pts = e.pts, count = pts.length / 2;
  if (count < 2) continue;
  const ys = new Float32Array(count);
  let complete = true;
  for (let k = 0; k < count; k++) {
    const y = originalHAt(pts[k * 2], pts[k * 2 + 1]);
    if (y === null) { complete = false; break; }
    ys[k] = y;
  }
  if (!complete) continue;
  const corridor = Math.min(28, Math.max(e.wl, e.wr) + e.walk + MARGIN);
  for (let k = 0; k < count - 1; k++) {
    const ax = pts[k * 2], az = pts[k * 2 + 1], bx = pts[k * 2 + 2], bz = pts[k * 2 + 3];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    if (len2 < 1e-4) continue;
    const seg = { ax, az, dx, dz, len2, ya: ys[k], yb: ys[k + 1], corridor };
    const c0x = Math.floor((Math.min(ax, bx) - corridor) / CELL), c1x = Math.floor((Math.max(ax, bx) + corridor) / CELL);
    const c0z = Math.floor((Math.min(az, bz) - corridor) / CELL), c1z = Math.floor((Math.max(az, bz) + corridor) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const key = bucketKey(cx, cz);
      let list = buckets.get(key);
      if (!list) buckets.set(key, (list = []));
      list.push(seg);
    }
    segments++;
  }
}

let changed = 0, changedNodes = 0, written = 0;
if ((write || outDir) && outDir) fs.mkdirSync(outDir, { recursive: true });
for (const key of tileKeys) {
  const [ti, tj] = key.split('_').map(Number);
  const file = path.join(TILES, key + '.bin');
  if (!fs.existsSync(file)) continue;
  const H = tileH.get(key);
  const Hn = new Float32Array(H);
  const x0 = ti * 256, z0 = tj * 256;
  let localChanged = 0;
  for (let r = 0; r < 67; r++) {
    const z = z0 + (r - 1) * 4;
    for (let c = 0; c < 67; c++) {
      const x = x0 + (c - 1) * 4;
      const list = buckets.get(bucketKey(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (!list) continue;
      let sw = 0, sy = 0;
      for (const seg of list) {
        let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - (seg.ax + seg.dx * t), z - (seg.az + seg.dz * t));
        if (d > seg.corridor) continue;
        const w = 1 - 0.6 * (d / seg.corridor);
        sw += w; sy += w * (seg.ya + (seg.yb - seg.ya) * t);
      }
      if (sw > 0) {
        const y = sy / sw;
        if (Math.abs(y - Hn[r * 67 + c]) > 0.004) { Hn[r * 67 + c] = y; localChanged++; }
      }
    }
  }
  if (!localChanged) continue;
  changed++; changedNodes += localChanged;
  if (!write && !outDir) continue;
  const gz = fs.readFileSync(file);
  const raw = zlib.gunzipSync(gz);
  const jsonLen = raw.readUInt32LE(0);
  const parsed = JSON.parse(raw.subarray(4, 4 + jsonLen).toString());
  const [, off, count] = parsed.arrays.h;
  if (count !== 4489) throw new Error(`unexpected h layout in ${key}`);
  const outBuf = Buffer.from(raw);
  encodeH(Hn).copy(outBuf, 4 + jsonLen + off);
  const target = outDir ? path.join(outDir, key + '.bin') : file;
  fs.writeFileSync(target, zlib.gzipSync(outBuf, { level: 9 }));
  written++;
}
console.log(JSON.stringify({ tiles: tileKeys.length, segments, changed, changedNodes, written }));
