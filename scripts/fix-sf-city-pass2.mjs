// San Francisco pass-2 street fixes (run AFTER scripts/flatten-sf-streets.mjs):
//   1. longitudinal crest smoothing: rebuild road centreline profiles from a Gaussian
//      low-pass (sigma 8 m) of the DEM sampled every 2 m, blend shared graph-node ends,
//      and project each street's own profile across its carriageway + sidewalk core;
//   2. remove building footprints that intersect elevated decks or intrude a carriageway;
//   3. move street props/trees inside carriageways or buildings onto free kerb/sidewalk
//      spots (or hide a prop via kind 9 when no free spot exists);
//   4. hide freeway lamp masts whose shaft pokes through a bridge deck above them or
//      whose base stands inside an elevated carriageway.
//
// The road graph JSON is the runtime export (deck heights resolved for I-80/Yerba Buena).
// Usage: node scripts/fix-sf-city-pass2.mjs [graph.json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SF = path.join(ROOT, 'public/sf/r/846f5e542d');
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
      else if (bpe === 4) for (let i = 0; i < count; i++) l[i] = (src[i] | (src[i + count] << 8) | (src[i + 2 * count] << 16) | (src[i + 3 * count] << 24)) >>> 0;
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

// ------------------------------------------------------------------ graph
const graph = JSON.parse(fs.readFileSync(GRAPH_JSON, 'utf8'));
// Profiles cover every drivable at-grade class, motorway surface pieces included, so freeway
// terrain meeting a viaduct is smoothed and anchored like any other street.
const SURF = new Set(['residential', 'secondary', 'tertiary', 'primary', 'unclassified', 'living_street', 'service', 'trunk', 'busway', 'motorway', 'motorway_link', 'trunk_link']);
const edges = graph.edges.map((e) => {
  const elevated = !!(e.bridge || e.tunnel || e.ys || e.ya || e.yb || e.aeroDeck);
  return {
    id: e.id, name: e.name, cls: e.cls, a: e.a, b: e.b, pts: Float32Array.from(e.pts), at: Float32Array.from(e.at || []),
    len: e.len, wl: e.wl || 0, wr: e.wr || 0, walk: e.walk || 0, lanes: e.lanes || 0, oneway: !!e.oneway,
    bridge: !!e.bridge, tunnel: !!e.tunnel, aeroDeck: !!e.aeroDeck, elevated, ys: e.ys ? Float32Array.from(e.ys) : null, ya: e.ya || 0, yb: e.yb || 0,
  };
});
// Normalise junction-stub width outliers (same rule as the City Auditor and the runtime
// graph patch in SanFranciscoCity): an edge whose width is a big step from same-street,
// same-lanes, same-direction peers and has no attached same-width continuation gets its peers'
// median width, so collision corridors and building/prop margins match the real street.
let normalizedWidths = 0;
{
  const wOf = (e) => e.wl + e.wr;
  const ok = (e) => !!e.name && e.lanes > 0 && wOf(e) > 0 && !e.elevated;
  const byGroup = new Map(), byNode = new Map();
  for (const e of edges) if (ok(e)) {
    for (const key of [`${e.name}|${e.lanes}|${e.oneway ? 1 : 0}`, `${e.name}|d${e.oneway ? 1 : 0}`, e.name]) {
      let g = byGroup.get(key); if (!g) byGroup.set(key, (g = [])); g.push(e);
    }
    for (const n of [e.a, e.b]) if (n !== undefined) { let l = byNode.get(n); if (!l) byNode.set(n, (l = [])); l.push(e); }
  }
  const medianOf = (l, min) => {
    if (!l || l.length < min) return null;
    const w = l.map(wOf).sort((x, y) => x - y);
    return w[w.length >> 1];
  };
  for (const e of edges) {
    if (!ok(e)) continue;
    const med = medianOf(byGroup.get(`${e.name}|${e.lanes}|${e.oneway ? 1 : 0}`), 4)
      ?? medianOf(byGroup.get(`${e.name}|d${e.oneway ? 1 : 0}`), 4)
      ?? medianOf(byGroup.get(e.name), 6);
    if (med === null || med < 4) continue;
    const w = wOf(e), diff = Math.abs(w - med) / 2;
    if (!(diff > Math.max(5, (med / 2) * 0.75))) continue;
    const next = [...(byNode.get(e.a) ?? []), ...(byNode.get(e.b) ?? [])];
    if (next.some((o) => o !== e && wOf(o) >= w * 0.7)) continue;
    const s = med / w;
    e.wl *= s; e.wr *= s;
    normalizedWidths++;
  }
}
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
function nearestOnEdge(e, x, z) {
  const pts = e.pts, at = e.at;
  let best = null;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = Math.min(1, Math.max(0, t));
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) {
      const L = Math.sqrt(l2) || 1;
      best = { d, side: ((x - ax) * -dz + (z - az) * dx) / L, s: at[i] + (at[i + 1] - at[i]) * t };
    }
  }
  return best;
}
const sideHalf = (e, side) => (side >= 0 ? e.wr : e.wl);

// ------------------------------------------------------------------ tile height grids
const index = JSON.parse(fs.readFileSync(path.join(SF, 'world/index.json'), 'utf8'));
const tileH = new Map();
const tileRawCache = new Map();
for (const [i, j] of index.tiles) {
  const key = `${i}_${j}`;
  const raw = zlib.gunzipSync(fs.readFileSync(path.join(TILES, `${key}.bin`)));
  tileRawCache.set(key, raw);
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
  tileH.set(key, H);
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

// ------------------------------------------------------------------ step 1: smoothed centreline profiles
const STEP = 2, SIGMA = 28, RADIUS = 24;
const profiles = new Map();
let profiled = 0;
for (const e of edges) {
  if (!SURF.has(e.cls) || !(e.lanes > 0) || e.bridge || e.tunnel || e.elevated || e.aeroDeck || e.len < 2) continue;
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
  // Gaussian convolution with odd mirror end extension: a straight sloping edge keeps its
  // exact values and slope at both endpoints (clamping instead would flatten the last ~sigma
  // metres into a fake crest; truncating would bias the window). Streets meeting at a junction
  // therefore still agree there without any artificial node blending.
  const blur = (src, sigma) => {
    const out = new Float32Array(n);
    const rr = Math.ceil((sigma * 2.4) / STEP);
    const ext = (k) => {
      if (k < 0) return 2 * src[0] - src[Math.min(n - 1, -k)];
      if (k > n - 1) return 2 * src[n - 1] - src[Math.max(0, 2 * (n - 1) - k)];
      return src[k];
    };
    for (let i = 0; i < n; i++) {
      let sum = 0, wsum = 0;
      for (let k = i - rr; k <= i + rr; k++) {
        const d = (k - i) * STEP;
        const w = Math.exp(-(d * d) / (2 * sigma * sigma));
        sum += w * ext(k); wsum += w;
      }
      out[i] = sum / wsum;
    }
    return out;
  };
  let ys = blur(raw, SIGMA);
  // The three Nob Hill seed streets get a second, wider low-pass so the DEM's block-by-block
  // crest kinks vanish completely while the long hill grade stays intact.
  if (e.name === 'Mason Street') ys = blur(ys, 45);
  else if (e.name === 'Pine Street' || e.name === 'Stockton Street') ys = blur(ys, 35);
  profiles.set(e.id, { ys, n });
  profiled++;
}
// At-grade street crossings share one ground height. Each street's Gaussian profile is smoothed
// along its own direction, so on a hillside a contour street and a climbing street can disagree
// by a couple of decimetres where they cross — the corridor projection then prints a small bump
// on the main street. Blend both profiles to their mean in a Gaussian window around every
// geometric crossing of two profiled streets (shared graph-node ends already agree exactly).
{
  const segs = [], grid = new Map(), CROSS_CELL = 32;
  for (const e of edges) {
    const pr = profiles.get(e.id);
    if (!pr) continue;
    for (let k = 0; k + 1 < e.pts.length / 2; k++) {
      const ax = e.pts[k * 2], az = e.pts[k * 2 + 1], bx = e.pts[k * 2 + 2], bz = e.pts[k * 2 + 3];
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      if (len2 < 1e-4) continue;
      const id = segs.length;
      segs.push({ e, pr, ax, az, dx, dz, len2, s0: e.at[k], s1: e.at[k + 1] });
      for (let cx = Math.floor(Math.min(ax, bx) / CROSS_CELL); cx <= Math.floor(Math.max(ax, bx) / CROSS_CELL); cx++)
        for (let cz = Math.floor(Math.min(az, bz) / CROSS_CELL); cz <= Math.floor(Math.max(az, bz) / CROSS_CELL); cz++) {
          const kk = (cx + 4096) * 8192 + (cz + 4096);
          let l = grid.get(kk); if (!l) grid.set(kk, (l = [])); l.push(id);
        }
    }
  }
  const hits = [], seen = new Set();
  for (const l of grid.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
    const A = segs[l[a]], B = segs[l[b]];
    if (A.e === B.e) continue;
    const den = A.dx * B.dz - A.dz * B.dx;
    if (Math.abs(den) < 1e-6) continue;
    const t = ((B.ax - A.ax) * B.dz - (B.az - A.az) * B.dx) / den;
    const u = ((B.ax - A.ax) * A.dz - (B.az - A.az) * A.dx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const hk = `${A.e.id}_${B.e.id}|${Math.round((A.ax + A.dx * t) / 4)}_${Math.round((A.az + A.dz * t) / 4)}`;
    if (seen.has(hk)) continue; seen.add(hk);
    hits.push({ A, sA: A.s0 + (A.s1 - A.s0) * t, B, sB: B.s0 + (B.s1 - B.s0) * u });
  }
  const at = (seg, s) => {
    const f = Math.min(seg.pr.n - 1, Math.max(0, s / STEP));
    const i = Math.min(seg.pr.n - 2, Math.floor(f));
    return seg.pr.ys[i] + (seg.pr.ys[i + 1] - seg.pr.ys[i]) * (f - i);
  };
  const bump = (seg, s, delta) => {
    const ys = seg.pr.ys, n = seg.pr.n;
    const i0 = Math.max(0, Math.floor((s - 40) / STEP)), i1 = Math.min(n - 1, Math.ceil((s + 40) / STEP));
    for (let i = i0; i <= i1; i++) {
      const ds = i * STEP - s;
      ys[i] += delta * Math.exp(-(ds * ds) / (2 * 12 * 12));
    }
  };
  for (let pass = 0; pass < 2; pass++) for (const h of hits) {
    const d = at(h.B, h.sB) - at(h.A, h.sA);
    if (Math.abs(d) < 0.02) continue;
    bump(h.A, h.sA, d / 2);
    bump(h.B, h.sB, -d / 2);
  }
}
// Final grid-scale anti-alias pass: the 4 m height grid + bilinear sampling turns any 6–12 m
// curvature left in a profile into tiny crest ripples on steep hairpins (crooked Lombard,
// Jones, Filbert). A sigma-4 m mirror-extended Gaussian removes that band without touching
// the hills' long grades; join anchors are applied after this, so deck ends stay exact.
for (const pr of profiles.values()) {
  const src = pr.ys, n = pr.n;
  if (n < 3) continue;
  const out = new Float32Array(n), rr = 3;
  for (let i = 0; i < n; i++) {
    let sum = 0, wsum = 0;
    for (let k = -rr; k <= rr; k++) {
      const d = k * STEP;
      const w = Math.exp(-(d * d) / (2 * 4 * 4));
      const j = i + k;
      const v = j < 0 ? 2 * src[0] - src[Math.min(n - 1, -j)]
        : j > n - 1 ? 2 * src[n - 1] - src[Math.max(0, 2 * (n - 1) - j)] : src[j];
      sum += w * v; wsum += w;
    }
    out[i] = sum / wsum;
  }
  pr.ys = out;
}
// Join anchors: where an at-grade street meets an elevated deck edge, the graph joins them at
// one node, so the street's terrain must meet the deck's end height there (otherwise the car
// hits a vertical step and the viaduct looks like a floating stub). Ramp each surface profile
// smoothly to the deck end height over a length proportional to the mismatch.
const anchors = new Map(), anchorConflict = new Set();
for (const e of edges) {
  if (!e.elevated || !(e.lanes > 0) || e.cls === 'pedestrian') continue;
  const hasY = e.bridge || (e.ys && e.ys.length > 1) || Math.abs(e.ya) > 0.01 || Math.abs(e.yb) > 0.01;
  if (!hasY) continue;
  for (const [node, y] of [[e.a, levelAt(e, 0)], [e.b, levelAt(e, e.len)]]) {
    if (node === undefined || y === null || !Number.isFinite(y)) continue;
    const prev = anchors.get(node);
    if (prev === undefined) anchors.set(node, y);
    else if (Math.abs(prev - y) > 0.5) anchorConflict.add(node);
  }
}
let joinAnchored = 0;
const joinPins = [];
for (const e of edges) {
  const pr = profiles.get(e.id);
  if (!pr) continue;
  const aY = e.a !== undefined && !anchorConflict.has(e.a) ? anchors.get(e.a) : undefined;
  const bY = e.b !== undefined && !anchorConflict.has(e.b) ? anchors.get(e.b) : undefined;
  if (aY === undefined && bY === undefined) continue;
  const nPts = e.pts.length / 2;
  if (aY !== undefined) joinPins.push({ x: e.pts[0], z: e.pts[1], y: aY });
  if (bY !== undefined) joinPins.push({ x: e.pts[nPts * 2 - 2], z: e.pts[nPts * 2 - 1], y: bY });
  let touched = false;
  if (aY !== undefined && bY !== undefined) {
    const dA = aY - pr.ys[0], dB = bY - pr.ys[pr.n - 1];
    if (Math.abs(dA) > 0.05 || Math.abs(dB) > 0.05) {
      for (let i = 0; i < pr.n; i++) { const t = i / (pr.n - 1); pr.ys[i] += dA * (1 - t) + dB * t; }
      touched = true;
    }
  } else {
    const atEnd = aY !== undefined;
    const y0 = atEnd ? aY : bY;
    const diff = y0 - (atEnd ? pr.ys[0] : pr.ys[pr.n - 1]);
    if (Math.abs(diff) > 0.05) {
      const ramp = Math.min(e.len, Math.max(24, Math.min(90, Math.abs(diff) * 12)));
      for (let i = 0; i < pr.n; i++) {
        const s = i * STEP;
        const dEnd = atEnd ? s : (e.len - s);
        if (dEnd >= ramp) break;
        const u = 1 - dEnd / ramp;
        const f = u * u * (3 - 2 * u);
        pr.ys[i] += diff * f;
      }
      touched = true;
    }
  }
  if (touched) joinAnchored++;
}
// 32 m index of join pins so the four bilinear grid corners around a join keep the exact deck
// end height (bundled ramps metres away no longer dilute it) and the carve pass leaves them.
const PIN_CELL = 32;
const pinGrid = new Map();
for (const p of joinPins) {
  const k = (Math.floor(p.x / PIN_CELL) + 8192) * 16384 + (Math.floor(p.z / PIN_CELL) + 8192);
  let l = pinGrid.get(k); if (!l) pinGrid.set(k, (l = [])); l.push(p);
}
function pinAt(x, z, radius) {
  const cx = Math.floor(x / PIN_CELL), cz = Math.floor(z / PIN_CELL);
  let best = null, bd = radius;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const l = pinGrid.get((cx + dx + 8192) * 16384 + (cz + dz + 8192));
    if (!l) continue;
    for (const p of l) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd) { bd = d; best = p; }
    }
  }
  return best;
}
// Blend shared graph-node ends so crossing streets agree at junctions.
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
const BLEND = 0;
for (const e of edges) {
  const pr = profiles.get(e.id);
  if (!pr) continue;
  for (const [node, atEnd] of [[e.a, true], [e.b, false]]) {
    if (node === undefined || !nodeN.get(node)) continue;
    const nodeY = nodeSum.get(node) / nodeN.get(node);
    for (let i = 0; i < pr.n; i++) {
      const s = i * STEP;
      const dEnd = atEnd ? s : (e.len - s);
      if (dEnd >= BLEND) break;
      const t = dEnd / BLEND;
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

// 32 m cell buckets of surface street segments for corridor projection.
const PCELL = 32;
const buckets = new Map();
for (const e of edges) {
  if (!profiles.has(e.id)) continue;
  const corridor = Math.min(28, Math.max(e.wl, e.wr) + e.walk + 6);
  const pts = e.pts, at = e.at;
  for (let k = 0; k + 1 < pts.length / 2; k++) {
    const ax = pts[k * 2], az = pts[k * 2 + 1], bx = pts[k * 2 + 2], bz = pts[k * 2 + 3];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    if (len2 < 1e-4) continue;
    const seg = { e, ax, az, dx, dz, len2, len: Math.sqrt(len2), s0: at[k], s1: at[k + 1], corridor, wl: e.wl, wr: e.wr, walk: e.walk };
    for (let cx = Math.floor((Math.min(ax, bx) - corridor) / PCELL); cx <= Math.floor((Math.max(ax, bx) + corridor) / PCELL); cx++) {
      for (let cz = Math.floor((Math.min(az, bz) - corridor) / PCELL); cz <= Math.floor((Math.max(az, bz) + corridor) / PCELL); cz++) {
        const key = (cx + 8192) * 16384 + (cz + 8192);
        let l = buckets.get(key); if (!l) buckets.set(key, (l = [])); l.push(seg);
      }
    }
  }
}

// ------------------------------------------------------------------ step 2: deck / surface indices + building index
const eCell = 64;
const deckGrid = new Map();
for (const e of edges) {
  if (!e.elevated || e.tunnel || e.cls === 'pedestrian' || !(e.lanes > 0)) continue;
  for (let k = 0; k + 1 < e.pts.length / 2; k++) {
    const ax = e.pts[k * 2], az = e.pts[k * 2 + 1], bx = e.pts[k * 2 + 2], bz = e.pts[k * 2 + 3];
    const seg = { e, ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1, len: Math.hypot(bx - ax, bz - az) || 1, s0: e.at[k], s1: e.at[k + 1], wl: e.wl, wr: e.wr, walk: e.walk };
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
      const side = ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len;
      const margin = (side >= 0 ? s.wr : s.wl) + s.walk + 0.6;
      if (d > margin) continue;
      const L = levelAt(s.e, s.s0 + (s.s1 - s.s0) * t);
      if (L === null) continue;
      if (!best || d - margin < best.d - best.margin) best = { d, margin, level: L, e: s.e };
    }
  }
  return best;
}
// Exact distance between a deck segment and an axis-aligned building box (matches the auditor).
function boxSegDist(s, minx, minz, maxx, maxz) {
  const distBox = (px, pz) => Math.hypot(Math.max(minx - px, 0, px - maxx), Math.max(minz - pz, 0, pz - maxz));
  const distSeg = (px, pz) => {
    const t = Math.min(1, Math.max(0, ((px - s.ax) * s.dx + (pz - s.az) * s.dz) / s.l2));
    return Math.hypot(px - (s.ax + s.dx * t), pz - (s.az + s.dz * t));
  };
  let d = Math.min(distBox(s.ax, s.az), distBox(s.ax + s.dx, s.az + s.dz));
  for (const [px, pz] of [[minx, minz], [maxx, minz], [minx, maxz], [maxx, maxz]]) d = Math.min(d, distSeg(px, pz));
  return d;
}
// Surface drivable segments (props/trees relocation + surface building intrusions).
const sCell = 32;
const surfSegs = new Map();
const surfList = [];
for (const e of edges) {
  if (e.elevated || e.tunnel || e.cls === 'pedestrian' || !(e.lanes > 0) || !(e.wl > 0 || e.wr > 0)) continue;
  const item = { e, segs: [], bx0: Infinity, bz0: Infinity, bx1: -Infinity, bz1: -Infinity };
  for (let k = 0; k < e.pts.length; k += 2) {
    item.bx0 = Math.min(item.bx0, e.pts[k]); item.bx1 = Math.max(item.bx1, e.pts[k]);
    item.bz0 = Math.min(item.bz0, e.pts[k + 1]); item.bz1 = Math.max(item.bz1, e.pts[k + 1]);
  }
  for (let k = 0; k + 1 < e.pts.length / 2; k++) {
    const ax = e.pts[k * 2], az = e.pts[k * 2 + 1], bx = e.pts[k * 2 + 2], bz = e.pts[k * 2 + 3];
    const seg = { e, ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1, len: Math.hypot(bx - ax, bz - az) || 1, wl: e.wl, wr: e.wr, walk: e.walk, s0: e.at[k], s1: e.at[k + 1] };
    item.segs.push(seg);
    for (let cx = Math.floor(Math.min(ax, bx) / sCell); cx <= Math.floor(Math.max(ax, bx) / sCell); cx++) {
      for (let cz = Math.floor(Math.min(az, bz) / sCell); cz <= Math.floor(Math.max(az, bz) / sCell); cz++) {
        const key = (cx + 8192) * 16384 + (cz + 8192);
        let l = surfSegs.get(key); if (!l) surfSegs.set(key, (l = [])); l.push(seg);
      }
    }
  }
  surfList.push(item);
}
const surfItemByEdge = new Map(surfList.map((it) => [it.e, it]));
// Edge-bbox index so building footprint checks only look at nearby streets.
const edgeCell = 128;
const surfEdgeGrid = new Map();
for (const item of surfList) {
  const e = item.e;
  let xa = Infinity, za = Infinity, xb = -Infinity, zb = -Infinity;
  for (let k = 0; k < e.pts.length; k += 2) {
    xa = Math.min(xa, e.pts[k]); xb = Math.max(xb, e.pts[k]);
    za = Math.min(za, e.pts[k + 1]); zb = Math.max(zb, e.pts[k + 1]);
  }
  for (let cx = Math.floor((xa - 40) / edgeCell); cx <= Math.floor((xb + 40) / edgeCell); cx++) {
    for (let cz = Math.floor((za - 40) / edgeCell); cz <= Math.floor((zb + 40) / edgeCell); cz++) {
      const gk = (cx + 4096) * 8192 + (cz + 4096);
      let l = surfEdgeGrid.get(gk); if (!l) surfEdgeGrid.set(gk, (l = [])); l.push(e);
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
        best = { d, side, px, pz, nx: -s.dz / s.len, nz: s.dx / s.len, tx: s.dx / s.len, tz: s.dz / s.len, half: side >= 0 ? s.wr : s.wl, walk: s.walk, e: s.e };
      }
    }
  }
  return best;
}
function inCarriageway(x, z, clearance = 0.9) {
  const cx = Math.floor(x / sCell), cz = Math.floor(z / sCell);
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const l = surfSegs.get((cx + dx + 8192) * 16384 + (cz + dz + 8192));
    if (!l) continue;
    for (const s of l) {
      const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
      const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
      const side = ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len;
      const half = side >= 0 ? s.wr : s.wl;
      if (d < half + clearance) return true;
    }
  }
  return false;
}
// Largest intrusion into ANY nearby surface carriageway (a curved/looping road can have the
// point on one branch's kerb and inside another branch's wide carriageway).
function maxIntrusion(x, z) {
  const cx = Math.floor(x / sCell), cz = Math.floor(z / sCell);
  let best = -Infinity;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const l = surfSegs.get((cx + dx + 8192) * 16384 + (cz + dz + 8192));
    if (!l) continue;
    for (const s of l) {
      const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
      const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
      const side = ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len;
      const half = side >= 0 ? s.wr : s.wl;
      if (half - d > best) best = half - d;
    }
  }
  return best;
}

// Global building footprint index (for prop/tree relocation checks).
const bCell = 64;
const bGrid = new Map();
const allBuildings = [];
let buildingIndexed = 0;
function pointInRing(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const zi = ring[i + 1], zj = ring[j + 1];
    if (zi > z !== zj > z && x < ((ring[j] - ring[i]) * (z - zi)) / (zj - zi) + ring[i]) inside = !inside;
  }
  return inside;
}
for (const [i, j] of index.tiles) {
  const key = `${i}_${j}`;
  const raw = tileRawCache.get(key);
  if (!raw) continue;
  const full = decodeBuffer(raw, new Set(['b_pts', 'b_ring', 'b_rings', 'b_lo', 'b_hi', 'b_h', 'b_min', 'b_kind']));
  const a = full.arrays;
  if (!a.b_h || !a.b_h.length) continue;
  const x0 = i * 256, z0 = j * 256;
  let ringCur = 0, ptCur = 0;
  for (let k = 0; k < a.b_h.length; k++) {
    const rc = a.b_rings[k];
    const rings = [];
    for (let r = 0; r < rc; r++) {
      const len = a.b_ring[ringCur++] | 0;
      if (len >= 3) {
        const ring = new Float32Array(len * 2);
        for (let p = 0; p < len; p++) {
          ring[p * 2] = x0 + a.b_pts[(ptCur + p) * 2] / 50;
          ring[p * 2 + 1] = z0 + a.b_pts[(ptCur + p) * 2 + 1] / 50;
        }
        rings.push(ring);
      }
      ptCur += len;
    }
    if (!rings.length || !(a.b_h[k] > 0) || a.b_kind[k] === 10) continue;
    let xa = Infinity, za = Infinity, xb = -Infinity, zb = -Infinity;
    for (const ring of rings) for (let q = 0; q < ring.length; q += 2) {
      xa = Math.min(xa, ring[q]); xb = Math.max(xb, ring[q]);
      za = Math.min(za, ring[q + 1]); zb = Math.max(zb, ring[q + 1]);
    }
    const lo = a.b_lo[k] / 50, hi = a.b_hi[k] / 50, h = a.b_h[k] / 50;
    const min = a.b_min ? a.b_min[k] / 50 : 0;
    const mid = (lo + hi) / 2;
    let area = 0;
    for (const ring of rings) for (let q = 0, w = ring.length - 2; q < ring.length; w = q, q += 2) area += ring[w] * ring[q + 1] - ring[q] * ring[w + 1];
    const b = {
      x0: xa, z0: za, x1: xb, z1: zb, rings, tile: key, k, kind: a.b_kind[k] ?? 0,
      base: min > 1 ? mid + min : lo - 0.4, top: mid + h, area: Math.abs(area) / 2,
    };
    allBuildings.push(b);
    for (let cx = Math.floor(xa / bCell); cx <= Math.floor(xb / bCell); cx++) {
      for (let cz = Math.floor(za / bCell); cz <= Math.floor(zb / bCell); cz++) {
        const gk = (cx + 4096) * 8192 + (cz + 4096);
        let l = bGrid.get(gk); if (!l) bGrid.set(gk, (l = [])); l.push(b);
      }
    }
    buildingIndexed++;
  }
}
// Overlapping buildings that survive the auditor's tier/composite filters: drop the smaller
// footprint box (a hidden inner volume, a duplicate stacked on the same plot, or a colliding
// peer). Mirrors the detector's rules exactly so the pack has no surviving overlap flags.
const overlapRemove = new Map();
{
  const cell = 64, grid = new Map();
  for (let i = 0; i < allBuildings.length; i++) {
    const b = allBuildings[i];
    if (b.x1 - b.x0 > 120 || b.z1 - b.z0 > 120) continue;
    for (let cx = Math.floor(b.x0 / cell); cx <= Math.floor(b.x1 / cell); cx++)
      for (let cz = Math.floor(b.z0 / cell); cz <= Math.floor(b.z1 / cell); cz++) {
        const gk = (cx + 4096) * 8192 + (cz + 4096);
        let l = grid.get(gk); if (!l) grid.set(gk, (l = [])); l.push(i);
      }
  }
  const inB = (b, x, z) => {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
    for (const r of b.rings) if (pointInRing(r, x, z)) return true;
    return false;
  };
  const seen = new Set(), alive = new Set(allBuildings.map((_, i) => i)), pairsHit = [];
  for (const list of grid.values()) for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) {
    const i = list[p], j = list[q];
    if (i === j) continue;
    const key = i < j ? `${i}_${j}` : `${j}_${i}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const A = allBuildings[i], B = allBuildings[j];
    const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0);
    const oz = Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0);
    if (ox <= 1 || oz <= 1 || ox * oz < 30) continue;
    const bx0 = Math.max(A.x0, B.x0), bz0 = Math.max(A.z0, B.z0), bx1 = Math.min(A.x1, B.x1), bz1 = Math.min(A.z1, B.z1);
    let both = 0;
    for (let gx = 0; gx < 5; gx++) for (let gz = 0; gz < 5; gz++) {
      const px = bx0 + ((gx + 0.5) / 5) * (bx1 - bx0), pz = bz0 + ((gz + 0.5) / 5) * (bz1 - bz0);
      if (inB(A, px, pz) && inB(B, px, pz)) both++;
    }
    const overlapArea = (ox * oz * both) / 25;
    if (overlapArea < 25) continue;
    const smaller = Math.min(A.area, B.area);
    if (smaller > 0 && overlapArea < smaller * 0.15) continue;
    const hA = A.top - A.base, hB = B.top - B.base;
    const vint = Math.min(A.top, B.top) - Math.max(A.base, B.base);
    const minH = Math.min(hA, hB);
    if (vint <= 0.5 || vint < minH * 0.5) continue;
    const inner = A.area <= B.area ? A : B, outer = A.area <= B.area ? B : A;
    if (overlapArea >= smaller * 0.9 && inner.top > outer.top + 1) continue;
    if (Math.max(hA, hB) > Math.min(hA, hB) * 1.8) continue;
    if (Math.abs(A.base - B.base) < 2.5 && Math.min(A.top, B.top) > 50) continue;
    pairsHit.push([i, j]);
  }
  // Drop the smaller-footprint member of every hit; earlier removals can clear later pairs.
  for (;;) {
    let hit = false;
    for (const [i, j] of pairsHit) {
      if (!alive.has(i) || !alive.has(j)) continue;
      const A = allBuildings[i], B = allBuildings[j];
      alive.delete(A.area <= B.area ? i : j);
      hit = true;
    }
    if (!hit) break;
  }
  for (let i = 0; i < allBuildings.length; i++) {
    if (alive.has(i)) continue;
    const b = allBuildings[i];
    let s = overlapRemove.get(b.tile); if (!s) overlapRemove.set(b.tile, (s = new Set()));
    s.add(b.k);
  }
}
let removedOverlapBldg = 0;
function inBuilding(x, z) {
  const cx = Math.floor(x / bCell), cz = Math.floor(z / bCell);
  const l = bGrid.get((cx + 4096) * 8192 + (cz + 4096));
  if (!l) return false;
  for (const b of l) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
    for (const r of b.rings) if (pointInRing(r, x, z)) return true;
  }
  return false;
}
function spotFree(x, z) {
  return !inCarriageway(x, z, 0.9) && !inBuilding(x, z);
}
// True when a surface prop/tree sits inside an elevated (non-tunnel) carriageway at its level.
function inElevatedRoad(x, z) {
  // Tile props cannot be placed on bridge decks by the site's furniture pass; any prop whose
  // x/z falls inside an elevated carriageway footprint is either a stray deck prop or a tall
  // lamp poking through the deck — hide it via the site's skipped kind 9.
  const cx = Math.floor(x / eCell), cz = Math.floor(z / eCell);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const l = deckGrid.get((cx + dx + 4096) * 8192 + (cz + dz + 4096));
    if (!l) continue;
    for (const s of l) {
      const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
      const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
      const side = ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len;
      const half = side >= 0 ? s.wr : s.wl;
      if (d < half + 0.6) return true;
    }
  }
  return false;
}

// Bridge decks that sit at/below the terrain: for every non-tunnel, non-tunnel-adjacent elevated
// drivable edge, any corridor grid node that ends up within 0.2 m of (or above) the deck surface
// is carved down to 1 m below the deck, so the hill never swallows the bridge. Ramps that stay
// above terrain are untouched.
const tunnelNodeSet = new Set();
for (const e of edges) if (e.tunnel) {
  if (e.a !== undefined) tunnelNodeSet.add(e.a);
  if (e.b !== undefined) tunnelNodeSet.add(e.b);
}
const carveBuckets = new Map();
for (const e of edges) {
  if (!e.elevated || e.tunnel || e.cls === 'pedestrian' || !(e.lanes > 0) || e.len < 20) continue;
  if (tunnelNodeSet.has(e.a) || tunnelNodeSet.has(e.b)) continue;
  const corridor = Math.max(e.wl, e.wr) + e.walk + 0.8;
  for (let k = 0; k + 1 < e.pts.length / 2; k++) {
    const ax = e.pts[k * 2], az = e.pts[k * 2 + 1], bx = e.pts[k * 2 + 2], bz = e.pts[k * 2 + 3];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    if (len2 < 1e-4) continue;
    const seg = { e, ax, az, dx, dz, len2, s0: e.at[k], s1: e.at[k + 1], corridor };
    for (let cx = Math.floor((Math.min(ax, bx) - corridor) / PCELL); cx <= Math.floor((Math.max(ax, bx) + corridor) / PCELL); cx++) {
      for (let cz = Math.floor((Math.min(az, bz) - corridor) / PCELL); cz <= Math.floor((Math.max(az, bz) + corridor) / PCELL); cz++) {
        const key = (cx + 8192) * 16384 + (cz + 8192);
        let l = carveBuckets.get(key); if (!l) carveBuckets.set(key, (l = [])); l.push(seg);
      }
    }
  }
}

// Relocate a point to the nearest free kerb/sidewalk spot (null when none within range).
function findFreeSpot(x, z, near, preferSide) {
  const tryCandidate = (cx, cz) => Number.isFinite(cx) && Number.isFinite(cz) && spotFree(cx, cz);
  if (near) {
    const sideSign = preferSide !== 0 ? Math.sign(preferSide) : (near.side >= 0 ? 1 : -1);
    for (const side of [sideSign, -sideSign]) {
      for (const off of [1.2, 2.0, 2.9, 4.0, 5.4, 7.0, 9.0, 11.5]) {
        const dist = near.half + off;
        for (const along of [0, 2.2, -2.2, 4.5, -4.5, 7, -7, 10, -10]) {
          const cx = near.px + near.nx * side * dist + near.tx * along;
          const cz = near.pz + near.nz * side * dist + near.tz * along;
          if (tryCandidate(cx, cz)) return { x: cx, z: cz };
        }
      }
    }
  }
  // Spiral fallback around the original point.
  for (let rad = 1.5; rad <= 36; rad += 1.5) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const cx = x + Math.cos(ang) * rad, cz = z + Math.sin(ang) * rad;
      if (tryCandidate(cx, cz)) return { x: cx, z: cz };
    }
  }
  return null;
}

// ------------------------------------------------------------------ step 3: rewrite tiles
const propKeep = new Map(); // 8 m cells of kept street props (non-tree), for overlap dedupe
let hiddenOverlapProps = 0;
let tilesWritten = 0, nodes = 0, removedDeckBldg = 0, removedRoadBldg = 0;
let movedProps = 0, hiddenProps = 0, movedTrees = 0, failedTrees = 0, tilesWithBuildings = 0, tilesWithProps = 0;
for (const [i, j] of index.tiles) {
  const key = `${i}_${j}`;
  const file = path.join(TILES, `${key}.bin`);
  const raw = tileRawCache.get(key);
  if (!raw || !fs.existsSync(file)) continue;
  const H = tileH.get(key);
  const Hn = new Float32Array(H);
  const x0 = i * 256, z0 = j * 256;
  // Pure world-space projection (identical result from any tile: it only reads the 32 m street
  // buckets), so overlap strips and the spatial anti-alias below stay bit-identical at seams.
  const projPoint = (x, z) => {
    const list = buckets.get((Math.floor(x / PCELL) + 8192) * 16384 + (Math.floor(z / PCELL) + 8192));
    if (!list) return null;
    let sw = 0, sy = 0, seedBest = null;
    for (const seg of list) {
      let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - (seg.ax + seg.dx * t), z - (seg.az + seg.dz * t));
      if (d > seg.corridor) continue;
      const y = profileAt(seg.e, seg.s0 + (seg.s1 - seg.s0) * t);
      if (y === null) continue;
      // Tight Gaussian distance kernel (sigma 2.5 m): the street the point is on dominates
      // its own carriageway (a crossing street 6 m away contributes only ~5%), while the blend
      // between overlapping corridors stays continuous (no nearest-road cliffs).
      const w = Math.exp(-(d * d) / (2 * 2.5 * 2.5));
      sw += w; sy += w * y;
      const nm = seg.e.name;
      if (nm === 'Mason Street' || nm === 'Pine Street' || nm === 'Stockton Street') {
        const side = ((x - seg.ax) * -seg.dz + (z - seg.az) * seg.dx) / seg.len;
        const half = side >= 0 ? seg.wr : seg.wl;
        if (!seedBest || d < seedBest.d) seedBest = { d, y, half };
      }
    }
    let y = sw > 0 ? sy / sw : null;
    // Inside a seed street's own carriageway follow that street's doubly-smoothed profile
    // exactly (no cross-street blend bump at intersections); the kerb band blends normally.
    if (seedBest && seedBest.d <= seedBest.half + 0.5) y = seedBest.y;
    return y;
  };
  for (let r = 0; r < 67; r++) {
    const z = z0 + (r - 1) * 4;
    for (let c = 0; c < 67; c++) {
      const x = x0 + (c - 1) * 4;
      const y = projPoint(x, z);
      if (y !== null && Math.abs(y - Hn[r * 67 + c]) > 0.004) { Hn[r * 67 + c] = y; nodes++; }
    }
  }
  // Spatial anti-alias of the projected field: the 4 m height grid + bilinear sampling turns
  // road curvature at steep hairpins (crooked Lombard, Jones, Filbert) into 6–12 m ripples along
  // the centreline. A 5-point (0.4 centre, 0.15 per neighbour) blur of the *projected* field
  // removes that grid-scale ripple; hills (100 m+) are untouched. Neighbour values use the same
  // world-space function when they fall outside this tile's 67x67 grid, so seams stay identical.
  const Hsm = new Float32Array(Hn);
  for (let r = 0; r < 67; r++) {
    const z = z0 + (r - 1) * 4;
    for (let c = 0; c < 67; c++) {
      const x = x0 + (c - 1) * 4;
      if (!buckets.get((Math.floor(x / PCELL) + 8192) * 16384 + (Math.floor(z / PCELL) + 8192))) continue;
      const nbs = [];
      let skip = false;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr;
        let v;
        if (cc >= 0 && cc < 67 && rr >= 0 && rr < 67) v = Hn[rr * 67 + cc];
        else {
          const pv = projPoint(x + dc * 4, z + dr * 4);
          v = pv !== null ? pv : (hAt(x + dc * 4, z + dr * 4) ?? Hn[r * 67 + c]);
        }
        // Never blend across a real cliff (e.g. terraced hillside streets 2-3 m apart).
        if (Math.abs(v - Hn[r * 67 + c]) > 1.8) { skip = true; break; }
        nbs.push(v);
      }
      if (skip) continue;
      Hsm[r * 67 + c] = 0.4 * Hn[r * 67 + c] + 0.15 * (nbs[0] + nbs[1] + nbs[2] + nbs[3]);
    }
  }
  // Restore exact deck-end heights at join pins (the anti-alias pass must not pull them).
  for (const p of joinPins) {
    if (p.x < x0 - 8 || p.x > x0 + 264 || p.z < z0 - 8 || p.z > z0 + 264) continue;
    const c0 = Math.round((p.x - x0) / 4) + 1, r0 = Math.round((p.z - z0) / 4) + 1;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c0 + dc, rr = r0 + dr;
      if (cc < 0 || cc > 66 || rr < 0 || rr > 66) continue;
      const nx = x0 + (cc - 1) * 4, nz = z0 + (rr - 1) * 4;
      if (Math.hypot(nx - p.x, nz - p.z) <= 3.0) Hsm[rr * 67 + cc] = p.y;
    }
  }
  // Carve terrain under buried bridge decks (all 67x67 samples including overlap strips, so
  // adjacent tiles stay consistent at seams).
  let carved = 0;
  if (carveBuckets.size) {
    for (let r = 0; r < 67; r++) {
      const z = z0 + (r - 1) * 4;
      for (let c = 0; c < 67; c++) {
        const x = x0 + (c - 1) * 4;
        const list = carveBuckets.get((Math.floor(x / PCELL) + 8192) * 16384 + (Math.floor(z / PCELL) + 8192));
        if (!list) continue;
        for (const seg of list) {
          let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.len2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - (seg.ax + seg.dx * t), z - (seg.az + seg.dz * t));
          if (d > seg.corridor) continue;
          const s = seg.s0 + (seg.s1 - seg.s0) * t;
          // Bridge ends meet the street at (or near) grade: never carve the abutment/ramp zone,
          // or the carved trench cuts the anchored join and the deck ends in a 1 m cliff.
          if (s < 12 || s > seg.e.len - 12) continue;
          if (pinAt(x, z, 3.5)) continue;
          const L = levelAt(seg.e, s);
          if (L === null) continue;
          // Only carve where terrain actually reaches the deck (or is buried under it).
          if (Hsm[r * 67 + c] > L - 0.2) { Hsm[r * 67 + c] = L - 1.0; carved++; }
        }
      }
    }
  }
  void carved;

  const full = decodeBuffer(raw);
  const a = full.arrays;
  const patches = [];
  if (!Hsm.every((v, k) => Math.abs(v - H[k]) < 1e-6)) {
    const C = new Int32Array(4489);
    for (let k = 0; k < 4489; k++) C[k] = Math.round(Hsm[k] * 100);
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

  // Buildings: remove footprints intersecting elevated decks or intruding carriageways.
  if (a.b_h && a.b_h.length) {
    let ringCur = 0, ptCur = 0;
    let touched = false;
    const bH = Uint16Array.from(a.b_h);
    for (let k = 0; k < bH.length; k++) {
      const rc = a.b_rings[k];
      const rings = [];
      for (let r = 0; r < rc; r++) {
        const len = a.b_ring[ringCur++] | 0;
        if (len >= 3) {
          const ring = new Float32Array(len * 2);
          for (let p = 0; p < len; p++) {
            ring[p * 2] = x0 + a.b_pts[(ptCur + p) * 2] / 50;
            ring[p * 2 + 1] = z0 + a.b_pts[(ptCur + p) * 2 + 1] / 50;
          }
          rings.push(ring);
        }
        ptCur += len;
      }
      if (!bH[k] || !rings.length) continue;
      const lo = a.b_lo[k] / 50, hi = a.b_hi[k] / 50, h = bH[k] / 50;
      const min = a.b_min ? a.b_min[k] / 50 : 0;
      const mid = (lo + hi) / 2;
      const base = min > 1 ? mid + min : lo - 0.4;
      const top = mid + h;
      let cx = 0, cz = 0, vcount = 0;
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (const ring of rings) for (let q = 0; q < ring.length; q += 2) {
        const px = ring[q], pz = ring[q + 1];
        cx += px; cz += pz; vcount++;
        minx = Math.min(minx, px); maxx = Math.max(maxx, px);
        minz = Math.min(minz, pz); maxz = Math.max(maxz, pz);
      }
      cx /= vcount; cz /= vcount;
      let removeDeck = false, removeRoad = false;
      // Deck intersection: same geometry as the auditor (true box↔deck-segment distance,
      // side from the bbox centre, deck level projected from the bbox centre).
      {
        const cxB = (minx + maxx) / 2, czB = (minz + maxz) / 2;
        const seenSeg = new Set();
        for (let cx = Math.floor((minx - 48) / eCell); cx <= Math.floor((maxx + 48) / eCell) && !removeDeck; cx++) {
          for (let cz = Math.floor((minz - 48) / eCell); cz <= Math.floor((maxz + 48) / eCell) && !removeDeck; cz++) {
            const l = deckGrid.get((cx + 4096) * 8192 + (cz + 4096));
            if (!l) continue;
            for (const s of l) {
              if (seenSeg.has(s)) continue;
              seenSeg.add(s);
              const d = boxSegDist(s, minx, minz, maxx, maxz);
              const side = ((cxB - s.ax) * -s.dz + (czB - s.az) * s.dx) / s.len;
              const margin = (side >= 0 ? s.wr : s.wl) + s.walk + 0.6;
              if (d > margin) continue;
              const t = Math.min(1, Math.max(0, ((cxB - s.ax) * s.dx + (czB - s.az) * s.dz) / s.l2));
              const L = levelAt(s.e, s.s0 + (s.s1 - s.s0) * t);
              if (L !== null && top >= L - 4.5 && base <= L + 2) { removeDeck = true; break; }
            }
          }
        }
      }
      // Surface carriageway intersection: candidate roads near the footprint.
      if (!removeDeck) {
        const cand = new Set();
        for (let cx = Math.floor((minx - 40) / edgeCell); cx <= Math.floor((maxx + 40) / edgeCell); cx++) {
          for (let cz = Math.floor((minz - 40) / edgeCell); cz <= Math.floor((maxz + 40) / edgeCell); cz++) {
            const l = surfEdgeGrid.get((cx + 4096) * 8192 + (cz + 4096));
            if (l) for (const e of l) cand.add(e);
          }
        }
        if (cand.size) {
          const verts = [];
          for (const ring of rings) for (let q = 0; q < ring.length; q += 2) verts.push([ring[q], ring[q + 1]]);
          verts.push([(minx + maxx) / 2, (minz + maxz) / 2]);
          for (const e of cand) {
            for (const [vx, vz] of verts) {
              const n = nearestOnEdge(e, vx, vz);
              if (!n) continue;
              const intrusion = sideHalf(e, n.side) - n.d;
              if (intrusion < 0.8) continue;
              removeRoad = true; break;
            }
            if (removeRoad) break;
            // Road centreline passing through the middle of a large footprint.
            const item = surfItemByEdge.get(e);
            if (item && (item.bx1 < minx || item.bx0 > maxx || item.bz1 < minz || item.bz0 > maxz)) continue;
            for (let s = 0; s <= e.len; s += 4) {
              const p = pointAt(e, s);
              if (p.x < minx || p.x > maxx || p.z < minz || p.z > maxz) continue;
              let inside = false;
              for (const ring of rings) if (pointInRing(ring, p.x, p.z)) { inside = true; break; }
              if (inside) { removeRoad = true; break; }
            }
            if (removeRoad) break;
          }
        }
      }
      const ovSet = overlapRemove.get(key);
      const removeOverlap = !!(ovSet && ovSet.has(k));
      if (removeDeck || removeRoad || removeOverlap) {
        bH[k] = 0; touched = true;
        if (removeDeck) removedDeckBldg++; else if (removeRoad) removedRoadBldg++; else removedOverlapBldg++;
      }
    }
    if (touched) {
      const [, , , codec] = full.header.b_h;
      const bytes = encodeArray(bH, 'uint16', codec || 0);
      const tmp = Buffer.from(raw); bytes.copy(tmp, 4 + full.jsonLen + full.header.b_h[1]);
      const check = decodeBuffer(tmp, new Set(['b_h'])).arrays.b_h;
      for (let k = 0; k < bH.length; k++) if (check[k] !== bH[k]) throw new Error(`b_h encode mismatch ${key}@${k}`);
      patches.push({ name: 'b_h', bytes });
      tilesWithBuildings++;
    }
  }

  // Street props / trees inside carriageways or buildings → nearest free sidewalk spot.
  if ((a.p_pos && a.p_pos.length) || (a.t_pos && a.t_pos.length)) {
    let touched = false;
    if (a.p_pos && a.p_pos.length) {
      const pPos = Int16Array.from(a.p_pos);
      const pKind = a.p_kind ? Uint8Array.from(a.p_kind) : null;
      let kindChanged = false;
      for (let k = 0; k < pPos.length / 2; k++) {
        const kind = pKind ? pKind[k] : 0;
        if (kind === 9) continue;
        const wx = x0 + pPos[k * 2] / 50, wz = z0 + pPos[k * 2 + 1] / 50;
        const near = nearestSurf(wx, wz);
        const inB = inBuilding(wx, wz);
        if (!inB && maxIntrusion(wx, wz) < 0.7) {
          if (pKind && inElevatedRoad(wx, wz)) { pKind[k] = 9; kindChanged = true; hiddenProps++; touched = true; }
          continue;
        }
        const spot = findFreeSpot(wx, wz, near, near ? (near.side >= 0 ? 1 : -1) : 0);
        if (!spot) {
          if (pKind) { pKind[k] = 9; kindChanged = true; }
          hiddenProps++; touched = true;
          continue;
        }
        const lx = Math.round((spot.x - x0) * 50), lz = Math.round((spot.z - z0) * 50);
        if (lx < -32768 || lx > 32767 || lz < -32768 || lz > 32767) continue;
        pPos[k * 2] = lx; pPos[k * 2 + 1] = lz;
        movedProps++; touched = true;
      }
      // Hide duplicate props closer than 0.5 m to an already-kept prop (within or across
      // tiles): the site puts overlapping street furniture in a few dozen downtown spots.
      if (pKind) {
        const PK = 8;
        for (let k = 0; k < pPos.length / 2; k++) {
          if (pKind[k] === 9) continue;
          const wx = x0 + pPos[k * 2] / 50, wz = z0 + pPos[k * 2 + 1] / 50;
          const cx = Math.floor(wx / PK), cz = Math.floor(wz / PK);
          let dup = false;
          for (let dx = -1; dx <= 1 && !dup; dx++) for (let dz = -1; dz <= 1 && !dup; dz++) {
            const l = propKeep.get((cx + dx + 4096) * 8192 + (cz + dz + 4096));
            if (!l) continue;
            for (const q of l) if (Math.hypot(wx - q[0], wz - q[1]) < 0.5) { dup = true; break; }
          }
          if (dup) { pKind[k] = 9; kindChanged = true; hiddenOverlapProps++; touched = true; continue; }
          const pk = (cx + 4096) * 8192 + (cz + 4096);
          let l = propKeep.get(pk); if (!l) propKeep.set(pk, (l = [])); l.push([wx, wz]);
        }
      }
      if (touched) {
        const [, , , pcodec] = full.header.p_pos;
        const bytes = encodeArray(pPos, 'int16', pcodec || 0);
        const tmp = Buffer.from(raw); bytes.copy(tmp, 4 + full.jsonLen + full.header.p_pos[1]);
        const check = decodeBuffer(tmp, new Set(['p_pos'])).arrays.p_pos;
        for (let k = 0; k < pPos.length; k++) if (check[k] !== pPos[k]) throw new Error(`p_pos encode mismatch ${key}@${k}`);
        patches.push({ name: 'p_pos', bytes });
        if (kindChanged && pKind) {
          const [, , , kcodec] = full.header.p_kind;
          const kbytes = encodeArray(pKind, 'uint8', kcodec || 0);
          const tmp2 = Buffer.from(raw); kbytes.copy(tmp2, 4 + full.jsonLen + full.header.p_kind[1]);
          const kcheck = decodeBuffer(tmp2, new Set(['p_kind'])).arrays.p_kind;
          for (let k = 0; k < pKind.length; k++) if (kcheck[k] !== pKind[k]) throw new Error(`p_kind encode mismatch ${key}@${k}`);
          patches.push({ name: 'p_kind', bytes: kbytes });
        }
        tilesWithProps++;
      }
    }
    if (a.t_pos && a.t_pos.length) {
      const tPos = Int16Array.from(a.t_pos);
      let touchedTree = false;
      for (let k = 0; k < tPos.length / 2; k++) {
        const wx = x0 + tPos[k * 2] / 50, wz = z0 + tPos[k * 2 + 1] / 50;
        const near = nearestSurf(wx, wz);
        if (!near) continue;
        if (maxIntrusion(wx, wz) < 1.3) continue;
        const spot = findFreeSpot(wx, wz, near, near.side >= 0 ? 1 : -1);
        if (!spot) { failedTrees++; continue; }
        const lx = Math.round((spot.x - x0) * 50), lz = Math.round((spot.z - z0) * 50);
        if (lx < -32768 || lx > 32767 || lz < -32768 || lz > 32767) { failedTrees++; continue; }
        tPos[k * 2] = lx; tPos[k * 2 + 1] = lz;
        movedTrees++; touchedTree = true;
      }
      if (touchedTree) {
        const [, , , tcodec] = full.header.t_pos;
        const bytes = encodeArray(tPos, 'int16', tcodec || 0);
        const tmp = Buffer.from(raw); bytes.copy(tmp, 4 + full.jsonLen + full.header.t_pos[1]);
        const check = decodeBuffer(tmp, new Set(['t_pos'])).arrays.t_pos;
        for (let k = 0; k < tPos.length; k++) if (check[k] !== tPos[k]) throw new Error(`t_pos encode mismatch ${key}@${k}`);
        patches.push({ name: 't_pos', bytes });
        if (!tilesWithProps || !touched) tilesWithProps++;
        touched = true;
      }
    }
    void touched;
  }

  if (!patches.length) continue;
  const outBuf = Buffer.from(raw);
  for (const p of patches) p.bytes.copy(outBuf, 4 + full.jsonLen + full.header[p.name][1]);
  fs.writeFileSync(file, zlib.gzipSync(outBuf, { level: 9 }));
  tilesWritten++;
}

// ------------------------------------------------------------------ step 4: freeway lamp masts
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
    const cx = Math.floor(x / eCell), cz = Math.floor(z / eCell);
    for (let dx = -1; dx <= 1 && !hide; dx++) for (let dz = -1; dz <= 1 && !hide; dz++) {
      const l = deckGrid.get((cx + dx + 4096) * 8192 + (cz + dz + 4096));
      if (!l) continue;
      for (const s of l) {
        const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2));
        const d = Math.hypot(x - (s.ax + s.dx * t), z - (s.az + s.dz * t));
        const side = ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len;
        const carHalf = side >= 0 ? s.wr : s.wl;
        if (d > carHalf + 0.5) continue;
        const L = levelAt(s.e, s.s0 + (s.s1 - s.s0) * t);
        if (L === null) continue;
        if (L > base + 0.2 && L < top - 0.4) { hide = true; break; }
        if (Math.abs(L - base) <= 1.2) { hide = true; break; }
      }
    }
    if (hide) { lk[i] = lk[i] | 1; mastsHidden++; }
  }
  if (mastsHidden) {
    const outBuf = Buffer.from(raw);
    outBuf.set(lk, 4 + full.jsonLen + full.header.lk[1]);
    fs.writeFileSync(fwPath, zlib.gzipSync(outBuf, { level: 9 }));
  }
}
console.log(JSON.stringify({
  profiledEdges: profiled, tilesWritten, heightNodes: nodes, normalizedWidths, joinAnchored,
  buildingsIndexed: buildingIndexed, removedDeckBldg, removedRoadBldg, removedOverlapBldg,
  movedProps, hiddenProps, hiddenOverlapProps, movedTrees, failedTrees, tilesWithBuildings, tilesWithProps, mastsHidden,
}));
