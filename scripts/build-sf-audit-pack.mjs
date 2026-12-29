// Builds public/sf/audit-city.bin: the compact citywide building/prop index that the
// dev-only City Auditor (?audit=1) loads in one request instead of fetching 2,254 tiles.
// Derived only from the mirrored RideAroundSF tile data + freeway.bin (no new source data).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SF = path.join(ROOT, 'public/sf/r/846f5e542d/world');
const TILES = path.join(SF, 'tiles');
const OUT = path.join(ROOT, 'public/sf/audit-city.bin');

const TYPES = {
  uint8: [Uint8Array, 1], int8: [Int8Array, 1],
  uint16: [Uint16Array, 2], int16: [Int16Array, 2],
  uint32: [Uint32Array, 4], int32: [Int32Array, 4], float32: [Float32Array, 4],
};
function decode(file, only) {
  let b = fs.readFileSync(file);
  if (b[0] === 31 && b[1] === 139) b = zlib.gunzipSync(b);
  const n = b.readUInt32LE(0);
  const j = JSON.parse(b.subarray(4, 4 + n).toString());
  const base = 4 + n;
  const out = {};
  for (const [name, [type, off, count, codec = 0]] of Object.entries(j.arrays)) {
    if (only && !only.has(name)) continue;
    const [C, bpe] = TYPES[type];
    const src = b.subarray(base + off, base + off + count * bpe);
    const U = bpe === 1 ? Uint8Array : bpe === 2 ? Uint16Array : Uint32Array;
    const l = new U(count);
    if (bpe === 4) new Uint8Array(l.buffer).set(src);
    else if (codec & 16) {
      if (bpe === 2) for (let e = 0; e < count; e++) l[e] = src[e] | (src[e + count] << 8);
      else for (let e = 0; e < count; e++) l[e] = src[e] | (src[e + count] << 8) | (src[e + 2 * count] << 16) | (src[e + 3 * count] << 24);
    } else new Uint8Array(l.buffer).set(src);
    const s = codec & 15;
    if (s) {
      if (bpe === 1) for (let e = s; e < count; e++) l[e] = l[e] + l[e - s];
      else {
        for (let e = 0; e < Math.min(s, count); e++) l[e] = (l[e] >>> 1) ^ -(l[e] & 1);
        for (let e = s; e < count; e++) { const t = l[e]; l[e] = ((t >>> 1) ^ -(t & 1)) + l[e - s]; }
      }
    }
    out[name] = bpe === 1 ? l : new C(l.buffer);
  }
  return out;
}

const index = JSON.parse(fs.readFileSync(path.join(SF, 'index.json'), 'utf8'));
const only = new Set(['b_pts', 'b_ring', 'b_rings', 'b_lo', 'b_hi', 'b_h', 'b_min', 'b_kind', 'p_pos', 'p_kind', 't_pos', 't_kind', 't_size']);
const ringLens = [];
const ringCounts = [];
const bldPts = [];
const bBase = [], bTop = [], bKind = [];
const pX = [], pZ = [], pKind = [], pSize = [];
let buildings = 0, props = 0;
for (const [i, j] of index.tiles) {
  const file = path.join(TILES, `${i}_${j}.bin`);
  if (!fs.existsSync(file)) continue;
  const a = decode(file, only);
  const x0 = i * 256, z0 = j * 256;
  const bH = a.b_h;
  if (bH && bH.length) {
    let ringCur = 0, ptCur = 0;
    for (let k = 0; k < bH.length; k++) {
      const rc = a.b_rings[k];
      const lens = [];
      for (let r = 0; r < rc; r++) {
        const len = a.b_ring[ringCur++] ?? 0;
        lens.push(len);
        ptCur += len;
      }
      if (!lens.length || !(bH[k] > 0) || a.b_kind[k] === 10) continue;
      // Second pass over the vertices to write them into the pack (ptCur is advanced again below).
      let cursor = ptCur - lens.reduce((s, v) => s + v, 0);
      let first = true;
      for (const len of lens) {
        for (let p = 0; p < len; p++) {
          bldPts.push(x0 + a.b_pts[(cursor + p) * 2] / 50, z0 + a.b_pts[(cursor + p) * 2 + 1] / 50);
          if (first) {
            const lo = a.b_lo[k] / 50, hi = a.b_hi[k] / 50, h = bH[k] / 50, min = a.b_min ? a.b_min[k] / 50 : 0;
            const mid = (lo + hi) / 2;
            bBase.push(min > 1 ? mid + min : lo - 0.4);
            bTop.push(mid + h);
            bKind.push(a.b_kind[k] ?? 0);
            first = false;
          }
        }
        cursor += len;
      }
      ringCounts.push(lens.length);
      for (const l of lens) ringLens.push(l);
      buildings++;
    }
  }
  if (a.p_pos) {
    for (let k = 0; k < a.p_pos.length / 2; k++) {
      pX.push(x0 + a.p_pos[k * 2] / 50); pZ.push(z0 + a.p_pos[k * 2 + 1] / 50);
      pKind.push((a.p_kind?.[k] ?? 0) & 0x7f); pSize.push(0);
      props++;
    }
  }
  if (a.t_pos) {
    for (let k = 0; k < a.t_pos.length / 2; k++) {
      pX.push(x0 + a.t_pos[k * 2] / 50); pZ.push(z0 + a.t_pos[k * 2 + 1] / 50);
      pKind.push(0x80 | ((a.t_kind?.[k] ?? 0) & 0x7f)); pSize.push(a.t_size?.[k] ?? 4);
      props++;
    }
  }
}
// Freeway lamp masts (bridges feature reads freeway.bin): keep all with their hidden flag.
let masts = 0;
let mX = [], mZ = [], mY = [], mHidden = [];
try {
  const fw = decode(path.join(ROOT, 'public/sf/r/846f5e542d/freeway/freeway.bin'), new Set(['lx', 'lz', 'ly', 'lk']));
  masts = fw.lx.length;
  mX = Array.from(fw.lx, (v) => v / 10);
  mZ = Array.from(fw.lz, (v) => v / 10);
  mY = Array.from(fw.ly, (v) => v / 100);
  mHidden = Array.from(fw.lk, (v) => v & 1);
} catch { /* optional */ }

const arrays = {};
const header = {};
function put(name, type, arr) {
  const [C, bpe] = TYPES[type];
  const a = C.from(arr);
  const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  arrays[name] = bytes;
  header[name] = [type, 0, a.length];
}
put('ring_counts', 'uint8', ringCounts);
put('ring_lens', 'uint16', ringLens);
put('b_pts', 'float32', bldPts);
put('b_base', 'float32', bBase);
put('b_top', 'float32', bTop);
put('b_kind', 'uint8', bKind);
put('p_x', 'float32', pX);
put('p_z', 'float32', pZ);
put('p_kind', 'uint8', pKind);
put('p_size', 'uint8', pSize);
put('m_x', 'float32', mX);
put('m_z', 'float32', mZ);
put('m_y', 'float32', mY);
put('m_hidden', 'uint8', mHidden);
let off = 0;
for (const [name, bytes] of Object.entries(arrays)) {
  header[name][1] = off;
  off += bytes.length;
}
const meta = {
  meta: {
    buildings, props, masts,
    source: 'RideAroundSF mirrored world tiles + freeway.bin',
    built: new Date().toISOString(),
  },
  arrays: header,
};
const json = Buffer.from(JSON.stringify(meta));
const body = Buffer.alloc(4 + json.length + off);
body.writeUInt32LE(json.length, 0);
json.copy(body, 4);
let cursor = 4 + json.length;
for (const bytes of Object.values(arrays)) { bytes.copy(body, cursor); cursor += bytes.length; }
const gz = zlib.gzipSync(body, { level: 9 });
fs.writeFileSync(OUT, gz);
console.log(JSON.stringify({ out: path.relative(ROOT, OUT), bytes: gz.length, raw: body.length, buildings, ringPoints: bldPts.length / 2, props, masts }));
