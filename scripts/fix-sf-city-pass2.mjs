// San Francisco pass-2 street fixes (run AFTER scripts/flatten-sf-streets.mjs):
//   1. longitudinal crest smoothing: rebuild road centreline profiles from a Gaussian
//      low-pass (sigma 8 m) of the DEM sampled every 2 m, then re-project each street's
//      carriageway + sidewalk band so grade kinks at graph vertices become smooth hills;
//   2. remove building footprints that intersect elevated freeway/bridge decks;
//   3. move street furniture / lamp posts that sit inside a carriageway out to the kerb;
//   4. hide freeway lamp masts whose shaft pokes through a bridge deck above them.
//
// The road graph JSON is the runtime export (with deck heights resolved for I-80/Yerba Buena).
// Usage: node scripts/fix-sf-city-pass2.mjs [graph.json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SF = path.join(ROOT, 'public/sf/r/d00dbeec96');
const TILES = path.join(SF, 'world/tiles');
const DEFAULT_GRAPH = 'C:/Users/jaxzc.JACKSON/AppData/Local/Temp/opencode/toronto-simulator/sf-graph.json';
const GRAPH_JSON = process.argv[2] || DEFAULT_GRAPH;

const TYPES = {
  uint8: [Uint8Array, 1], int8: [Int8Array, 1],
  uint16: [Uint16Array, 2], int16: [Int16Array, 2],
  uint32: [Uint32Array, 4], int32: [Int32Array, 4], float32: [Float32Array, 4],
};

function decodeBuffer(raw, only) {
  const jsonLen = raw.readUInt32LE(0);
  const parsed = JSON.parse(raw.subarray(4, 4 + jsonLen).toString());
  const base = 4 + jsonLen;
  const arrays = {};
  for (const [name, [type, off, count, codec = 0]] of Object.entries(parsed.arrays)) {
    if (only && !only.has(name)) continue;
    const [Ctor, bpe] = TYPES[type];
    const src = raw.subarray(base + off, base + off + count * bpe);
    const U = bpe === 1 ? Uint8Array : bpe === 2 ? Uint16Array : Uint32Array;
    const l = new U(count);
    if (codec & 16) {
      if (bpe === 2) for (let i = 0; i < count; i++) l[i] = src[i] | (src[i + count] << 8);
      else if (bpe === 4) for (let i = 0; i < count; i++) l[i] = src[i] | (src[i + count] << 8) | (src[i + 2 * count] << 16) | (src[i + 3 * count] << 24);
      else for (let i = 0; i < count; i++) l[i] = src[i];
    } else new Uint8Array(l.buffer).set(src);
    const s = codec & 15;
    if (s) {
      if (bpe === 1) for (let i = s; i < count; i++) l[i] = l[i] + l[i - s];
      else {
        for (let i = 0; i < Math.min(s, count); i++) l[i] = (l[i] >>> 1) ^ -(l[i] & 1);
        for (let i = s; i < count; i++) { const t = l[i]; l[i] = ((t >>> 1) ^ -(t & 1)) + l[i - s]; }
      }
    }
    arrays[name] = bpe === 1 ? l : new Ctor(l.buffer);
  }
  return { meta: parsed.meta, arrays, header: parsed.arrays, jsonLen };
}
function encodeArray(vals, type, codec = 0) {
  const [, bpe] = TYPES[type];
  const count = vals.length;
  const U = new Uint32Array(count);
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  for (let i = 0; i < count; i++) {
    if (type === 'float32') { f32[0] = vals[i]; U[i] = u32[0]; }
    else if (bpe === 4) U[i] = vals[i] >>> 0;
    else U[i] = vals[i] & (bpe === 1 ? 0xff : 0xffff);
  }
  const W = new Uint32Array(U);
  const stride = codec & 15;
  if (stride) {
    if (bpe === 1) {
      for (let i = count - 1; i >= stride; i--) W[i] = (U[i] - U[i - stride]) & 0xff;
    } else if (bpe === 2) {
      const zz = (d) => ((d << 1) ^ (d >> 31)) & 0xffff;
      const sgn = (u) => (u & 0xffff) >= 32768 ? (u & 0xffff) - 65536 : (u & 0xffff);
      for (let i = count - 1; i >= stride; i--) {
        let d = (U[i] - U[i - stride]) & 0xffff;
        if (d >= 32768) d -= 65536;
        W[i] = zz(d);
      }
      for (let i = 0; i < Math.min(stride, count); i++) W[i] = zz(sgn(U[i]));
    } else {
      const zz = (d) => (((d << 1) ^ (d >> 31)) >>> 0);
      for (let i = count - 1; i >= stride; i--) W[i] = zz((U[i] - U[i - stride]) | 0);
      for (let i = 0; i < Math.min(stride, count); i++) W[i] = zz(U[i] | 0);
    }
  }
  const bytes = Buffer.alloc(count * bpe);
  if (codec & 16) {
    for (let i = 0; i < count; i++) for (let b = 0; b < bpe; b++) bytes[b * count + i] = (W[i] >>> (8 * b)) & 0xff;
  } else {
    for (let i = 0; i < count; i++) for (let b = 0; b < bpe; b++) bytes[i * bpe + b] = (W[i] >>> (8 * b)) & 0xff;
  }
  return bytes;
}

// ------------------------------------------------------------------ load graph
const graph = JSON.parse(fs.readFileSync(GRAPH_JSON, 'utf8'));
const SURF = new Set(['residential', 'secondary', 'tertiary', 'primary', 'unclassified', 'living_street', 'service', 'trunk', 'busway']);
const edges = graph.edges.map((e) => {
  const elevated = !!(e.bridge || e.tunnel || e.ys || e.ya || e.yb || e.aeroDeck);
  return {
    id: e.id, name: e.name, cls: e.cls, a: e.a, b: e.b, pts: Float32Array.from(e.pts), at: Float32Array.from(e.at || []),
    len: e.len, wl: e.wl || 0, wr: e.wr || 0, walk: e.walk || 0, lanes: e.lanes || 0,
    bridge: !!e.bridge, tunnel: !!e.tunnel, aeroDeck: !!e.aeroDeck, elevated, ys: e.ys ? Float32Array.from(e.ys) : null, ya: e.ya || 0, yb: e.yb || 0,
  };
});
function levelAt(e, s) {
  if (!e.elevated) return null;
  if (e.ys && e.ys.length > 1) {
    const t = Math.min(1, Math.max(0, s / (e.len || 1)));
    const f = t * (e.ys.length - 1);
    const i = Math.min(e.ys.length - 2, Math.floor(f));
    return e.ys[i] + (e.ys[i + 1] - e.ys[i]) * (f - i);
  }
  return e.ya + (e.yb - e.ya) * Math.min(1, Math.max(0, s / (e.len || 1)));
}
function pointAt(e, s) {
  const pts = e.pts, at = e.at;
  let seg = 0;
  while (seg < at.length - 2 && s > at[seg + 1]) seg++;
  const t = Math.min(1, Math.max(0, (s - at[seg]) / ((at[seg + 1] - at[seg]) || 1)));
  const ax = pts[seg * 2], az = pts[seg * 2 + 1], bx = pts[seg * 2 + 2], bz = pts[seg * 2 + 3];
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: bx - ax, dz: bz - az };
}

// ------------------------------------------------------------------ load tile height grids
const index = JSON.parse(fs.readFileSync(path.join(SF, 'world/index.json'), 'utf8'));
const tileH = new Map();
for (const [i, j] of index.tiles) {
  const raw = zlib.gunzipSync(fs.readFileSync(path.join(TILES, `${i}_${j}.bin`)));
  const { arrays } = decodeBuffer(raw, new Set(['h']));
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
  tileH.set(`${i}_${j}`, H);
}
function hAt(x, z) {
  const key = `${Math.floor(x / 256)}_${Math.floor(z / 256)}`;
  const H = tileH.get(key);
  if (!H) return null;
  const x0 = Math.floor(x / 256) * 256, z0 = Math.floor(z / 256) * 256;
  const n = (x - x0) / 4 + 1, r = (z - z0) / 4 + 1;
  const i = Math.min(65, Math.max(0, Math.floor(n))), j = Math.min(65, Math.max(0, Math.floor(r)));
  const ox = Math.min(1, Math.max(0, n - i)), oz = Math.min(1, Math.max(0, r - j));
  return (H[j * 67 + i] * (1 - ox) + H[j * 67 + i + 1] * ox) * (1 - oz) +
    (H[(j + 1) * 67 + i] * (1 - ox) + H[(j + 1) * 67 + i + 1] * ox) * oz;
}

// ------------------------------------------------------------------ step 1: smooth centreline profiles
const STEP = 2, SIGMA = 6, RADIUS = 14;
const profiles = new Map();
let profiled = 0;
for (const e of edges) {
  if (!SURF.has(e.cls) || !(e.lanes > 0) || e.bridge || e.tunnel || e.elevated || e.aeroDeck || e.len < 8) continue;
  const n = Math.floor(e.len / STEP) + 1;
  const raw = new Float32Array(n);
  let ok = true;
  for (let i = 0; i < n; i++) {
    const p = pointAt(e, Math.min(e.len, i * STEP));
    const y = hAt(p.x, p.z);
    if (y === null) { ok = false; break; }
    raw[i] = y;
  }
  if (!ok) continue;
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0, wsum = 0;
    const r = Math.ceil(RADIUS / STEP);
    for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) {
      const d = (k - i) * STEP;
      const w = Math.exp(-(d * d) / (2 * SIGMA * SIGMA));
      sum += w * raw[k]; wsum += w;
    }
    ys[i] = sum / wsum;
  }
  profiles.set(e.id, { ys, n });
  profiled++;
}
// Blend street ends with the average height of all surface streets meeting at each graph node.
const nodeSum = new Map(), nodeN = new Map();
for (const e of edges) {
  const pr = profiles.get(e.id);
  if (!pr) continue;
  for (const [node, v] of [[e.a, pr.ys[0]], [e.b, pr.ys[pr.n - 1]]]) {
    if (node === undefined) continue;
    nodeSum.set(node, (nodeSum.get(node) || 0) + v);
    nodeN.set(node, (nodeN.get(node) || 0) + 1);
  }
}
for (const e of edges) {
  const pr = profiles.get(e.id);
  if (!pr) continue;
  for (const [node, atEnd] of [[e.a, true], [e.b, false]]) {
    if (node === undefined || !nodeN.get(node)) continue;
    const nodeY = nodeSum.get(node) / nodeN.get(node);
    const blendLen = 0;
    for (let i = 0; i < pr.n; i++) {
      const s = i * STEP;
      const dEnd = atEnd ? s : (e.len - s);
      if (dEnd >= blendLen) break;
      const t = dEnd / blendLen;
      const f = t * t * (3 - 2 * t);
      pr.ys[i] = nodeY + (pr.ys[i] - nodeY) * f;
    }
  }
}
function profileAt(e, s) {
  const pr = profiles.get(e.id);
  if (!pr) return null;
  const f = Math.min(pr.n - 1, Math.max(0, s / STEP));
  const i = Math.min(pr.n - 2, Math.floor(f));
  return pr.ys[i] + (pr.ys[i + 1] - pr.ys[i]) * (f - i);
}

// Bucket surface street segments by 32 m cell for the corridor projection.
const CELL = 32;
const buckets = new Map();
for (const e of edges) {
  if (!profiles.has(e.id)) continue;
  const core = Math.max(e.wl, e.wr) + e.walk;
  const corridor = Math.min(28, core + 6);
  const pts = e.pts, at = e.at;
  for (let k = 0; k + 1 < pts.length / 2; k++) {
    const ax = pts[k * 2], az = pts[k * 2 + 1], bx = pts[k * 2 + 2], bz = pts[k * 2 + 3];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    if (len2 < 1e-4) continue;
    const seg = { e, ax, az, dx, dz, len2, s0: at[k], s1: at[k + 1], corridor, core };
    const c0x = Math.floor((Math.min(ax, bx) - corridor) / CELL), c1x = Math.floor((Math.max(ax, bx) + corridor) / CELL);
    const c0z = Math.floor((Math.min(az, bz) - corridor) / CELL), c1z = Math.floor((Math.max(az, bz) + corridor) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const key = cx + ',' + cz;
      let list = buckets.get(key); if (!list) buckets.set(key, (list = []));
      list.push(seg);
    }
  }
}

// ------------------------------------------------------------------ step 2: elevated deck index & surface road index
const eCell = 64;
const deckGrid = new Map();
for (const e of edges) {
  if (!e.elevated || e.tunnel || e.cls === 'pedestrian' || !(e.lanes > 0)) continue;
  const half = Math.max(e.wl, e.wr) + e.walk + 0.6;
  for (let k = 0; k + 1 < e.pts.length / 2; k++) {
    const ax = e.pts[k * 2], az = e.pts[k * 2 + 1], bx = e.pts[k * 2 + 2], bz = e.pts[k * 2 + 3];
    const seg = { e, ax, az, bx, bz, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1, len: Math.hypot(bx - ax, bz - az) || 1, s0: e.at[k], s1: e.at[k + 1], half, carHalf: Math.max(e.wl, e.wr) };
    for (let cx = Math.floor(Math.min(ax, bx) / eCell); cx <= Math.floor(Math.max(ax, bx) / eCell); cx++) {
      for (let cz = Math.floor(Math.min(az, bz) / eCell); cz <= Math.floor(Math.max(az, bz) / eCell); cz++) {
        const key = (cx + 4096) * 8192 + (cz + 4096);
        let l = deckGrid.get(key); if (!l) deckGrid.set(key, (l = [])); l.push(seg);
      }
    }
  }
}
function deckHit(x, z) {
  const cx = Math.floor(x / eCell), cz = Math.floor(z / eCell);
  let best = null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const l = deckGrid.get((cx + dx + 4096) * 8192 + (cz + dz + 4096));
    if (!l) continue;
    for (const s of l) {
      const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
      const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
      if (d > s.half) continue;
      const L = levelAt(s.e, s.s0 + (s.s1 - s.s0) * t);
      if (L === null) continue;
      if (!best || d < best.d) best = { d, level: L, e: s.e };
    }
  }
  return best;
}
// Surface drivable segments for prop relocation.
const sCell = 32;
const surfSegs = new Map();
for (const e of edges) {
  if (e.elevated || e.tunnel || e.cls === 'pedestrian' || !(e.lanes > 0)) continue;
  const half = Math.max(e.wl, e.wr);
  for (let k = 0; k + 1 < e.pts.length / 2; k++) {
    const ax = e.pts[k * 2], az = e.pts[k * 2 + 1], bx = e.pts[k * 2 + 2], bz = e.pts[k * 2 + 3];
    const seg = { e, ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1, len: Math.hypot(bx - ax, bz - az) || 1, half };
    for (let cx = Math.floor(Math.min(ax, bx) / sCell); cx <= Math.floor(Math.max(ax, bx) / sCell); cx++) {
      for (let cz = Math.floor(Math.min(az, bz) / sCell); cz <= Math.floor(Math.max(az, bz) / sCell); cz++) {
        const key = (cx + 8192) * 16384 + (cz + 8192);
        let l = surfSegs.get(key); if (!l) surfSegs.set(key, (l = [])); l.push(seg);
      }
    }
  }
}
function nearestSurf(x, z) {
  const cx = Math.floor(x / sCell), cz = Math.floor(z / sCell);
  let best = null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const l = surfSegs.get((cx + dx + 8192) * 16384 + (cz + dz + 8192));
    if (!l) continue;
    for (const s of l) {
      const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
      const px = s.ax + s.dx * t, pz = s.az + s.dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) {
        const side = ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len;
        best = { d, side, px, pz, nx: -s.dz / s.len, nz: s.dx / s.len, half: s.half };
      }
    }
  }
  return best;
}

// ------------------------------------------------------------------ step 3: rewrite tiles
let tilesWritten = 0, nodes = 0, removedBuildings = 0, movedProps = 0, tilesWithBuildings = 0, tilesWithProps = 0;
for (const [i, j] of index.tiles) {
  const key = `${i}_${j}`;
  const file = path.join(TILES, `${key}.bin`);
  if (!fs.existsSync(file)) continue;
  const H = tileH.get(key);
  const Hn = new Float32Array(H);
  const x0 = i * 256, z0 = j * 256;

  for (let r = 0; r < 67; r++) {
    const z = z0 + (r - 1) * 4;
    for (let c = 0; c < 67; c++) {
      // Keep the 3-sample overlap strips shared with neighbouring tiles untouched so the
      // pass-1 tile seams stay bit-identical.
      if (c < 3 || c > 63 || r < 3 || r > 63) continue;
      const x = x0 + (c - 1) * 4;
      const list = buckets.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
      if (!list) continue;
      let sw = 0, sy = 0;
      for (const seg of list) {
        let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - (seg.ax + seg.dx * t), z - (seg.az + seg.dz * t));
        if (d > seg.corridor) continue;
        const y = profileAt(seg.e, seg.s0 + (seg.s1 - seg.s0) * t);
        if (y === null) continue;
        const w = 1 - 0.6 * (d / seg.corridor);
        sw += w; sy += w * y;
      }
      if (sw > 0) {
        const y = sy / sw;
        if (Math.abs(y - Hn[r * 67 + c]) > 0.004) { Hn[r * 67 + c] = y; nodes++; }
      }
    }
  }
  const raw = zlib.gunzipSync(fs.readFileSync(file));
  const full = decodeBuffer(raw);
  const patches = [];
  // Height grid.
  if (!Hn.every((v, k) => Math.abs(v - H[k]) < 1e-6)) {
    const C = new Int32Array(4489);
    for (let k = 0; k < 4489; k++) C[k] = Math.round(Hn[k] * 100);
    const D = new Int16Array(4489);
    for (let r = 0; r < 67; r++) for (let c = 0; c < 67; c++) {
      const prev = c === 0 ? (r === 0 ? 0 : C[(r - 1) * 67]) : C[r * 67 + c - 1];
      D[r * 67 + c] = C[r * 67 + c] - prev;
    }
    const U = new Uint16Array(4489);
    for (let k = 0; k < 4489; k++) {
      const diff = k === 0 ? D[0] : ((D[k] - D[k - 1]) << 16) >> 16;
      U[k] = ((diff << 1) ^ (diff >> 31)) & 0xffff;
    }
    const bytes = Buffer.alloc(4489 * 2);
    for (let k = 0; k < 4489; k++) { bytes[k] = U[k] & 0xff; bytes[4489 + k] = U[k] >>> 8; }
    patches.push({ name: 'h', bytes });
  }
  // Buildings intersecting elevated decks: zero their height so the renderer/collider skip them.
  if (full.arrays.b_h && full.arrays.b_h.length) {
    const a = full.arrays;
    let ringCur = 0, ptCur = 0;
    let touched = false;
    const bH = Uint16Array.from(a.b_h);
    for (let k = 0; k < bH.length; k++) {
      const rc = a.b_rings[k];
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      const samples = [];
      for (let r = 0; r < rc; r++) {
        const len = a.b_ring[ringCur++];
        for (let p = 0; p < len; p++) {
          const px = x0 + a.b_pts[(ptCur + p) * 2] / 50, pz = z0 + a.b_pts[(ptCur + p) * 2 + 1] / 50;
          if (px < minx) minx = px; if (px > maxx) maxx = px;
          if (pz < minz) minz = pz; if (pz > maxz) maxz = pz;
          if (p % Math.max(1, Math.ceil(len / 12)) === 0) samples.push([px, pz]);
        }
        ptCur += len;
      }
      if (!bH[k] || rc === 0) continue;
      const top = ((a.b_lo[k] + a.b_hi[k]) * 0.5 + bH[k]) / 50;
      const min = Number(a.b_min ? a.b_min[k] : 0) / 50;
      const base = min > 1 ? ((a.b_lo[k] + a.b_hi[k]) * 0.5 / 50 + min) : a.b_lo[k] / 50 - 0.4;
      if (minx - 40 > 9000 || minz - 40 > 9000) continue;
      samples.push([(minx + maxx) / 2, (minz + maxz) / 2]);
      // Only inspect if an elevated deck segment is nearby at all.
      let nearDeck = false;
      for (let cx = Math.floor((minx - 40) / eCell); cx <= Math.floor((maxx + 40) / eCell) && !nearDeck; cx++) {
        for (let cz = Math.floor((minz - 40) / eCell); cz <= Math.floor((maxz + 40) / eCell); cz++) {
          if (deckGrid.has((cx + 4096) * 8192 + (cz + 4096))) { nearDeck = true; break; }
        }
      }
      if (!nearDeck) continue;
      let hit = null;
      for (const [px, pz] of samples) {
        const d = deckHit(px, pz);
        if (!d) continue;
        if (top > d.level - 4.5 && base < d.level + 2) { hit = d; break; }
      }
      if (hit) { bH[k] = 0; removedBuildings++; touched = true; }
    }
    if (touched) {
      const [, , , codec] = full.header.b_h;
      const bytes = encodeArray(bH, 'uint16', codec || 0);
      // Verify roundtrip.
      const tmp = Buffer.from(raw); bytes.copy(tmp, 4 + full.jsonLen + full.header.b_h[1]);
      const check = decodeBuffer(tmp, new Set(['b_h'])).arrays.b_h;
      for (let k = 0; k < bH.length; k++) if (check[k] !== bH[k]) throw new Error(`b_h encode mismatch ${key}@${k}`);
      patches.push({ name: 'b_h', bytes });
      tilesWithBuildings++;
    }
  }
  // Street furniture inside a carriageway: move it laterally to the kerb line.
  if (full.arrays.p_pos && full.arrays.p_pos.length) {
    const a = full.arrays;
    const pPos = Int16Array.from(a.p_pos);
    let touched = false;
    for (let k = 0; k < pPos.length / 2; k++) {
      const kind = a.p_kind ? a.p_kind[k] : 0;
      if (kind === 9) continue;
      const wx = x0 + pPos[k * 2] / 50, wz = z0 + pPos[k * 2 + 1] / 50;
      const n = nearestSurf(wx, wz);
      if (!n || n.d >= n.half - 0.8) continue;
      const sign = n.side >= 0 ? 1 : -1;
      const want = n.half + 1.1;
      const nx = n.px + n.nx * sign * want, nz = n.pz + n.nz * sign * want;
      // If the new spot is still inside another carriageway, try the opposite kerb.
      const alt = nearestSurf(nx, nz);
      let fx = nx, fz = nz;
      if (alt && alt.d < alt.half - 0.3) {
        const ox = n.px + n.nx * -sign * want, oz = n.pz + n.nz * -sign * want;
        const alt2 = nearestSurf(ox, oz);
        if (!alt2 || alt2.d >= alt2.half - 0.3) { fx = ox; fz = oz; }
      }
      const lx = Math.round((fx - x0) * 50), lz = Math.round((fz - z0) * 50);
      if (lx < -32768 || lx > 32767 || lz < -32768 || lz > 32767) continue;
      pPos[k * 2] = lx; pPos[k * 2 + 1] = lz;
      movedProps++; touched = true;
    }
    if (touched) {
      const [, , , codec] = full.header.p_pos;
      const bytes = encodeArray(pPos, 'int16', codec || 0);
      const tmp = Buffer.from(raw); bytes.copy(tmp, 4 + full.jsonLen + full.header.p_pos[1]);
      const check = decodeBuffer(tmp, new Set(['p_pos'])).arrays.p_pos;
      for (let k = 0; k < pPos.length; k++) if (check[k] !== pPos[k]) throw new Error(`p_pos encode mismatch ${key}@${k}`);
      patches.push({ name: 'p_pos', bytes });
      tilesWithProps++;
    }
  }
  if (!patches.length) continue;
  const outBuf = Buffer.from(raw);
  for (const p of patches) {
    const off = full.header[p.name][1];
    p.bytes.copy(outBuf, 4 + full.jsonLen + off);
  }
  fs.writeFileSync(file, zlib.gzipSync(outBuf, { level: 9 }));
  tilesWritten++;
}

// ------------------------------------------------------------------ step 4: freeway lamp masts through decks
let mastsHidden = 0;
const fwPath = path.join(SF, 'freeway/freeway.bin');
if (fs.existsSync(fwPath)) {
  const raw = zlib.gunzipSync(fs.readFileSync(fwPath));
  const full = decodeBuffer(raw, new Set(['lx', 'lz', 'ly', 'lk']));
  const a = full.arrays;
  const lk = Uint8Array.from(a.lk);
  for (let i = 0; i < lk.length; i++) {
    if (lk[i] & 1) continue;
    const x = a.lx[i] / 10, z = a.lz[i] / 10, base = a.ly[i] / 100;
    const top = base + 10.44;
    let hide = false;
    // Any drivable deck between the mast base and its top (or the mast base itself in a road).
    const cx = Math.floor(x / eCell), cz = Math.floor(z / eCell);
    for (let dx = -1; dx <= 1 && !hide; dx++) for (let dz = -1; dz <= 1 && !hide; dz++) {
      const l = deckGrid.get((cx + dx + 4096) * 8192 + (cz + dz + 4096));
      if (!l) continue;
      for (const s of l) {
        const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
        const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
        if (d > s.half) continue;
        const L = levelAt(s.e, s.s0 + (s.s1 - s.s0) * t);
        if (L === null) continue;
        // Either the shaft pierces a deck above its base, or the mast stands in a carriageway.
        if (L > base + 0.2 && L < top - 0.4) { hide = true; break; }
        if (d <= s.carHalf + 0.5 && Math.abs(L - base) <= 1.2) { hide = true; break; }
      }
    }
    // Also hide masts standing inside a ground-level carriageway.
    if (!hide) {
      const n = nearestSurf(x, z);
      if (n && n.d < n.half - 1.0) hide = true;
    }
    if (hide) { lk[i] = lk[i] | 1; mastsHidden++; }
  }
  if (mastsHidden) {
    const outBuf = Buffer.from(raw);
    // lk is a plain uint8 array (codec 0); write its bytes directly.
    const off = full.header.lk[1];
    outBuf.set(lk, 4 + full.jsonLen + off);
    fs.writeFileSync(fwPath, zlib.gzipSync(outBuf, { level: 9 }));
  }
}
console.log(JSON.stringify({ profiledEdges: profiled, tilesWritten, heightNodes: nodes, removedBuildings, tilesWithBuildings, movedProps, tilesWithProps, mastsHidden }));
