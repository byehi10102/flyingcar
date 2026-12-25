// Packs the local Toronto 3D model (streets, ground surfaces, buildings, tall skyline
// blocks, trees, elevated road decks) into one self-contained binary the game loads
// locally, so Toronto no longer depends on the mirrored WebGPU site/iframe.
// Usage: node scripts/build-toronto-model.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import earcut from '../node_modules/three/src/extras/lib/earcut.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'public', 'toronto', 'f', 'data');
const outFile = path.join(root, 'public', 'models', 'toronto-city.bin');

const S = JSON.parse(fs.readFileSync(path.join(dataDir, 'streets.2f576e86.json'), 'utf8'));
const B = JSON.parse(fs.readFileSync(path.join(dataDir, 'buildings.f215b780.json'), 'utf8')).buildings;
const H = JSON.parse(fs.readFileSync(path.join(dataDir, 'horizon.72e55396.json'), 'utf8')).blocks;

const lin = (v) => {
  const c = Math.max(0, Math.min(255, v)) / 255;
  return Math.round(255 * (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
};
const linColor = (rgb) => [lin(rgb[0]), lin(rgb[1]), lin(rgb[2])];

const pos = [], col = [], idx = [];
const wpos = [], wuv = [], wcol = [], widx = [];
const rpos = [], rcol = [], ridx = [];

function addPoly(outer, holes, y, color) {
  if (!outer || outer.length < 6) return;
  const rings = [outer];
  for (const h of holes || []) if (h && h.length >= 6) rings.push(h);
  const flat = [];
  const holeIdx = [];
  for (let r = 0; r < rings.length; r++) {
    if (r > 0) holeIdx.push(flat.length / 2);
    const ring = rings[r];
    for (let i = 0; i + 1 < ring.length; i += 2) flat.push(ring[i], ring[i + 1]);
  }
  let tris;
  try { tris = earcut(flat, holeIdx, 2); } catch { return; }
  const base = pos.length / 3;
  for (let i = 0; i < flat.length; i += 2) {
    pos.push(flat[i], y, flat[i + 1]);
    col.push(color[0], color[1], color[2]);
  }
  for (const t of tris) idx.push(base + t);
}

// Ground: neutral land base, lake water, then road / lots / grass / plazas / sidewalks.
const LAND = { x0: -4100, z0: -1470, x1: 1240, z1: 1140 };
addPoly([LAND.x0, LAND.z0, LAND.x1, LAND.z0, LAND.x1, LAND.z1, LAND.x0, LAND.z1], null, -0.28, linColor([88, 98, 88]));
for (const lp of S.lake) addPoly(lp.outer, lp.holes, -0.05, linColor([46, 92, 120]));
for (const p of S.road) addPoly(p.outer, p.holes, 0.02, linColor([50, 52, 57]));
for (const p of S.lot) addPoly(p.outer, null, 0.04, linColor([92, 94, 98]));
for (const p of S.grass) addPoly(p.outer, null, 0.07, linColor([78, 118, 66]));
for (const p of S.plaza) addPoly(p.outer, p.holes, 0.10, linColor([160, 152, 138]));
for (const p of S.sidewalk) addPoly(p.outer, null, 0.13, linColor([154, 158, 162]));

// Elevated roads (Gardiner Expressway, ramps): deck ribbon + concrete sides.
const deckCol = linColor([54, 56, 61]);
const sideCol = linColor([122, 124, 128]);
let elevEdges = 0;
for (const e of S.edges) {
  const el = e.elev;
  if (!el || !el.length || Math.max(...el) < 0.3) continue;
  elevEdges++;
  const pts = e.pts, n = Math.min(el.length, pts.length / 2);
  const half = (e.width || 6) / 2;
  const base = pos.length / 3;
  for (let i = 0; i < n; i++) {
    const ia = Math.max(0, i - 1), ib = Math.min(n - 1, i + 1);
    let tx = pts[ib * 2] - pts[ia * 2], tz = pts[ib * 2 + 1] - pts[ia * 2 + 1];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    const x = pts[i * 2], z = pts[i * 2 + 1], y = el[i] + 0.05;
    pos.push(x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half);
    col.push(...deckCol, ...deckCol);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = base + i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  // side skirts
  for (const sgn of [-1, 1]) {
    const sb = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const ia = Math.max(0, i - 1), ib = Math.min(n - 1, i + 1);
      let tx = pts[ib * 2] - pts[ia * 2], tz = pts[ib * 2 + 1] - pts[ia * 2 + 1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const x = pts[i * 2] + nx * sgn * half, z = pts[i * 2 + 1] + nz * sgn * half;
      pos.push(x, el[i] + 0.05, z, x, -0.05, z);
      col.push(...sideCol, ...sideCol);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = sb + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
}

function addBuilding(ring, y0, y1, wall, roofTint = 0.6) {
  if (!ring || ring.length < 6) return { ok: false };
  y0 = Math.max(0, y0 || 0);
  if (!(y1 > y0 + 0.25)) return { ok: false };
  const n = ring.length / 2;
  const [wr, wg, wb] = linColor(wall || [175, 168, 155]);
  const wk = wpos.length / 3;
  let cum = 0;
  for (let i = 0; i <= n; i++) {
    const k = i % n, pk = (i - 1 + n) % n;
    if (i > 0) cum += Math.hypot(ring[k * 2] - ring[pk * 2], ring[k * 2 + 1] - ring[pk * 2 + 1]);
    const x = ring[k * 2], z = ring[k * 2 + 1];
    wpos.push(x, y0, z, x, y1, z);
    wuv.push(cum / 4, y0 / 3.6, cum / 4, y1 / 3.6);
    wcol.push(wr, wg, wb, wr, wg, wb);
  }
  for (let i = 0; i < n; i++) {
    const a = wk + i * 2;
    widx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  let tris;
  try { tris = earcut(ring, null, 2); } catch { tris = []; }
  if (tris.length) {
    const rk = rpos.length / 3;
    const rr = Math.min(255, Math.round((wall ? wall[0] : 175) * roofTint));
    const rg = Math.min(255, Math.round((wall ? wall[1] : 168) * roofTint));
    const rb = Math.min(255, Math.round((wall ? wall[2] : 155) * roofTint));
    const rc = linColor([rr, rg, rb]);
    for (let i = 0; i < n; i++) {
      rpos.push(ring[i * 2], y1, ring[i * 2 + 1]);
      rcol.push(rc[0], rc[1], rc[2]);
    }
    for (const t of tris) ridx.push(rk + t);
  }
  return { ok: true };
}

for (const b of B) addBuilding(b.outer, b.y0, b.y1, b.wall, 0.58);
for (const h of H) addBuilding(h.outer, 0, h.y1 ?? 12, Array.isArray(h.wall) ? h.wall : [150, 145, 140], 0.7);

// Collision footprints (ground-touching parts; stacked high parts can't hit a street car).
const cRings = [], cOff = [0], cY0 = [], cY1 = [];
for (const b of B) {
  const ring = b.outer;
  if (!ring || ring.length < 6) continue;
  const y0 = b.y0 ?? 0, y1 = b.y1 ?? 0;
  if (!(y1 > y0 + 0.25)) continue;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i], z = ring[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  for (let i = 0; i < ring.length; i += 2) cRings.push(Math.round(ring[i] * 100) / 100, Math.round(ring[i + 1] * 100) / 100);
  cOff.push(cRings.length / 2);
  cY0.push(y0); cY1.push(y1);
}

// Edges for minimap, names, elevated ground height.
const names = [], nameMap = new Map();
const classes = [], classMap = new Map();
const ePts = [], eOff = [0], eWidth = [], eName = [], eCls = [], eTram = [], eElev = [], eElevOff = [], eElevLen = [];
for (const e of S.edges) {
  const pts = e.pts || [];
  if (pts.length < 4) continue;
  for (const v of pts) ePts.push(v);
  eOff.push(ePts.length / 2);
  eWidth.push(e.width || 6);
  const nm = e.name || '';
  if (!nameMap.has(nm)) { nameMap.set(nm, names.length); names.push(nm); }
  eName.push(nameMap.get(nm));
  const cl = e.cls || 'residential';
  if (!classMap.has(cl)) { classMap.set(cl, classes.length); classes.push(cl); }
  eCls.push(classMap.get(cl));
  eTram.push(e.tram ? 1 : 0);
  if (e.elev && e.elev.length) {
    eElevOff.push(eElev.length); eElevLen.push(e.elev.length);
    for (const v of e.elev) eElev.push(v);
  } else { eElevOff.push(-1); eElevLen.push(0); }
}

const trees = [];
for (const t of S.trees) trees.push(t[0], t[1], t[2], t[3], t[4] || 0);
const lamps = [];
for (const l of S.lamps) lamps.push(l[0], l[1], l[2], l[3] || 0);

// Pack typed arrays into one binary buffer.
const sections = {};
let byteLen = 0;
const chunks = [];
function align4() {
  const pad = (4 - (byteLen % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); byteLen += pad; }
}
function putF32(name, arr) {
  align4();
  const a = Float32Array.from(arr);
  sections[name] = { off: byteLen, len: a.length, type: 'f32' };
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); byteLen += b.length;
}
function putU32(name, arr) {
  align4();
  const a = Uint32Array.from(arr);
  sections[name] = { off: byteLen, len: a.length, type: 'u32' };
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); byteLen += b.length;
}
function putU8(name, arr) {
  align4();
  const a = Uint8Array.from(arr);
  sections[name] = { off: byteLen, len: a.length, type: 'u8' };
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); byteLen += b.length;
}
putF32('sPos', pos); putU8('sCol', col); putU32('sIdx', idx);
putF32('wPos', wpos); putF32('wUv', wuv); putU8('wCol', wcol); putU32('wIdx', widx);
putF32('rPos', rpos); putU8('rCol', rcol); putU32('rIdx', ridx);
putF32('cRings', cRings); putU32('cOff', cOff); putF32('cY0', cY0); putF32('cY1', cY1);
putF32('ePts', ePts); putU32('eOff', eOff); putF32('eWidth', eWidth);
putU32('eName', eName); putU32('eCls', eCls); putU8('eTram', eTram);
putF32('eElev', eElev); putU32('eElevOff', eElevOff); putU32('eElevLen', eElevLen);
putF32('trees', trees); putF32('lamps', lamps);

const header = {
  version: 1,
  attribution: 'Contains information licensed under the Open Government Licence – Toronto (City of Toronto, 3D Massing 2025).',
  bounds: { x0: -4300, z0: -1520, x1: 1520, z1: 1260 },
  land: LAND,
  spawn: { x: -15.2, z: -536.98, yaw: -1.575 },
  names, classes,
  lake: S.lake.map((lp) => ({ outer: lp.outer, holes: lp.holes || [] })),
  sections,
  bytes: byteLen,
};
const hdrBuf = Buffer.from(JSON.stringify(header), 'utf8');
const lenBuf = Buffer.alloc(4);
lenBuf.writeUInt32LE(hdrBuf.length, 0);
const hdrPad = Buffer.alloc((4 - ((4 + hdrBuf.length) % 4)) % 4);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, Buffer.concat([lenBuf, hdrBuf, hdrPad, ...chunks]));
const stat = fs.statSync(outFile);
console.log('wrote', path.relative(root, outFile), (stat.size / 1024 / 1024).toFixed(2) + ' MB');
console.log('surfaces verts', pos.length / 3, 'tris', idx.length / 3, 'walls verts', wpos.length / 3, 'tris', widx.length / 3, 'roofs tris', ridx.length / 3);
console.log('buildings', B.length, 'horizon', H.length, 'collision rings', cOff.length - 1, 'edges', eOff.length - 1, 'elevated edges', elevEdges, 'trees', trees.length / 5, 'lamps', lamps.length / 4);
console.log('header KB', (hdrBuf.length / 1024).toFixed(0), 'body KB', (byteLen / 1024).toFixed(0));
