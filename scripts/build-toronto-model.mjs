// Packs the local Toronto 3D model (layered ground surfaces, road markings, buildings,
// skyline blocks, trees, lamps, elevated roads) into one self-contained binary that the
// game loads locally. Textures come from the bundled Toronto texture pack.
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
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- surface layers
const LAYERS = ['land', 'water', 'road', 'lot', 'grass', 'plaza', 'sidewalk', 'deck', 'skirt'];
const surf = {};
for (const k of LAYERS) surf[k] = { pos: [], uv: [], idx: [] };

function addPoly(layer, outer, holes, y) {
  if (!outer || outer.length < 6) return;
  const L = surf[layer];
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
  const base = L.pos.length / 3;
  for (let i = 0; i < flat.length; i += 2) {
    const x = flat[i], z = flat[i + 1];
    L.pos.push(x, y, z);
    L.uv.push(x, z);
  }
  for (const t of tris) L.idx.push(base + t);
}

const LAND = { x0: -4100, z0: -1470, x1: 1240, z1: 1140 };
addPoly('land', [LAND.x0, LAND.z0, LAND.x1, LAND.z0, LAND.x1, LAND.z1, LAND.x0, LAND.z1], null, -0.28);
for (const lp of S.lake) addPoly('water', lp.outer, lp.holes, -0.05);
for (const p of S.road) addPoly('road', p.outer, p.holes, 0.02);
for (const p of S.lot) addPoly('lot', p.outer, null, 0.04);
for (const p of S.grass) addPoly('grass', p.outer, null, 0.07);
for (const p of S.plaza) addPoly('plaza', p.outer, p.holes, 0.10);
for (const p of S.sidewalk) addPoly('sidewalk', p.outer, null, 0.13);

// Elevated roads (Gardiner Expressway, ramps): deck ribbon + concrete side skirts.
let elevEdges = 0;
for (const e of S.edges) {
  const el = e.elev;
  if (!el || !el.length || Math.max(...el) < 0.3) continue;
  elevEdges++;
  const pts = e.pts, n = Math.min(el.length, pts.length / 2);
  const half = (e.width || 6) / 2;
  const D = surf.deck, K = surf.skirt;
  const base = D.pos.length / 3;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i * 2] - pts[(i - 1) * 2], pts[i * 2 + 1] - pts[(i - 1) * 2 + 1]));
  for (let i = 0; i < n; i++) {
    const ia = Math.max(0, i - 1), ib = Math.min(n - 1, i + 1);
    let tx = pts[ib * 2] - pts[ia * 2], tz = pts[ib * 2 + 1] - pts[ia * 2 + 1];
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    const x = pts[i * 2], z = pts[i * 2 + 1], y = el[i] + 0.05;
    D.pos.push(x - nx * half, y, z - nz * half, x + nx * half, y, z + nz * half);
    D.uv.push(x - nx * half, z - nz * half, x + nx * half, z + nz * half);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = base + i * 2;
    D.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  for (const sgn of [-1, 1]) {
    const sb = K.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const ia = Math.max(0, i - 1), ib = Math.min(n - 1, i + 1);
      let tx = pts[ib * 2] - pts[ia * 2], tz = pts[ib * 2 + 1] - pts[ia * 2 + 1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const x = pts[i * 2] + nx * sgn * half, z = pts[i * 2 + 1] + nz * sgn * half;
      K.pos.push(x, el[i] + 0.05, z, x, -0.05, z);
      K.uv.push(cum[i], el[i] + 0.05, cum[i], -0.05);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = sb + i * 2;
      K.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
}

// ---------------------------------------------------------------- road markings
const markW = { pos: [], idx: [] };
const markY = { pos: [], idx: [] };
function addRibbon(target, pts, width) {
  if (!pts || pts.length < 4) return;
  const half = (width || 0.12) / 2;
  for (let i = 0; i < pts.length - 2; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3];
    const dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz);
    if (l < 0.05) continue;
    const nx = (-dz / l) * half, nz = (dx / l) * half;
    const base = target.pos.length / 3;
    const y = 0.036;
    target.pos.push(ax - nx, y, az - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz);
    target.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
}
function addQuad(target, pts) {
  if (!pts || pts.length < 8) return;
  const base = target.pos.length / 3;
  const y = 0.036;
  const n = Math.min(4, pts.length / 2);
  for (let i = 0; i < n; i++) target.pos.push(pts[i * 2], y, pts[i * 2 + 1]);
  for (let i = 1; i < n - 1; i++) target.idx.push(base, base + i, base + i + 1);
}
for (const m of S.markings) {
  if (m.t === 0) addRibbon(markW, m.p, m.w || 0.1);
  else if (m.t === 1) addRibbon(markY, m.p, m.w || 0.12);
  else if (m.t === 2 || m.t === 3) addQuad(markW, m.p);
}

// ---------------------------------------------------------------- buildings
const wpos = [], widx = [];
const aWall = [], aGlass = [], aTrim = [], wUv = [], wInfo = [];
const rpos = [], ruv = [], rcol = [], ridx = [];

function addBuilding(ring, y0, y1, wall, opts = {}) {
  if (!ring || ring.length < 6) return;
  y0 = Math.max(0, y0 || 0);
  if (!(y1 > y0 + 0.25)) return;
  const n = ring.length / 2;
  const glass = opts.glass || [72, 84, 96];
  const trim = opts.trim || [58, 60, 64];
  const bayW = clamp(opts.bayW || 2.8, 1.4, 5.5);
  const floorH = clamp(opts.floorH || 3.3, 2.4, 6);
  const groundH = clamp(opts.groundH || 4.2, 2.6, 7);
  const groundRatio = y0 < 0.5 ? groundH / floorH : -1;
  const brick = wall && wall[0] > wall[1] * 1.18 && wall[0] > 80 ? 1 : 0;
  const wc = linColor(wall || [175, 168, 155]);
  const gc = linColor(glass);
  const tc = linColor(trim);

  const wk = wpos.length / 3;
  let cum = 0;
  const vTop = (y1 - y0) / floorH;
  for (let i = 0; i <= n; i++) {
    const k = i % n, pk = (i - 1 + n) % n;
    if (i > 0) cum += Math.hypot(ring[k * 2] - ring[pk * 2], ring[k * 2 + 1] - ring[pk * 2 + 1]);
    const x = ring[k * 2], z = ring[k * 2 + 1];
    const u = cum / bayW;
    wpos.push(x, y0, z, x, y1, z);
    wUv.push(u, 0, groundRatio, u, vTop, groundRatio);
    aWall.push(wc[0], wc[1], wc[2], wc[0], wc[1], wc[2]);
    aGlass.push(gc[0], gc[1], gc[2], gc[0], gc[1], gc[2]);
    aTrim.push(tc[0], tc[1], tc[2], tc[0], tc[1], tc[2]);
    wInfo.push(groundRatio, brick, groundRatio, brick);
  }
  for (let i = 0; i < n; i++) {
    const a = wk + i * 2;
    widx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  let tris;
  try { tris = earcut(ring, null, 2); } catch { tris = []; }
  if (tris.length) {
    const rk = rpos.length / 3;
    const rr = clamp(Math.round((wall ? wall[0] : 175) * 0.72 + 55), 50, 230);
    const rg = clamp(Math.round((wall ? wall[1] : 168) * 0.72 + 55), 50, 230);
    const rb = clamp(Math.round((wall ? wall[2] : 155) * 0.72 + 55), 50, 230);
    const rc = linColor([rr, rg, rb]);
    for (let i = 0; i < n; i++) {
      rpos.push(ring[i * 2], y1, ring[i * 2 + 1]);
      ruv.push(ring[i * 2], ring[i * 2 + 1]);
      rcol.push(rc[0], rc[1], rc[2]);
    }
    for (const t of tris) ridx.push(rk + t);
  }
}

for (const b of B) {
  addBuilding(b.outer, b.y0, b.y1, b.wall, {
    glass: b.glass, trim: b.trim, bayW: b.bayW, floorH: b.floorH, groundH: b.groundH,
  });
}
for (const h of H) {
  addBuilding(h.outer, 0, h.y1 ?? 12, Array.isArray(h.wall) ? h.wall : [150, 145, 140], {
    glass: [70, 82, 94], trim: [60, 62, 66], bayW: 3.0, floorH: 3.4, groundH: 3.4,
  });
}

// ---------------------------------------------------------------- collision footprints
const cRings = [], cOff = [0], cY0 = [], cY1 = [];
for (const b of B) {
  const ring = b.outer;
  if (!ring || ring.length < 6) continue;
  const y0 = b.y0 ?? 0, y1 = b.y1 ?? 0;
  if (!(y1 > y0 + 0.25)) continue;
  for (let i = 0; i < ring.length; i += 2) cRings.push(Math.round(ring[i] * 100) / 100, Math.round(ring[i + 1] * 100) / 100);
  cOff.push(cRings.length / 2);
  cY0.push(y0); cY1.push(y1);
}

// ---------------------------------------------------------------- road graph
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

// ---------------------------------------------------------------- pack binary
const sections = {};
let byteLen = 0;
const chunks = [];
function align4() {
  const pad = (4 - (byteLen % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); byteLen += pad; }
}
function put(name, type, arr) {
  align4();
  let a;
  if (type === 'f32') a = Float32Array.from(arr);
  else if (type === 'u32') a = Uint32Array.from(arr);
  else a = Uint8Array.from(arr);
  sections[name] = { off: byteLen, len: a.length, type };
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  chunks.push(b); byteLen += b.length;
}

for (const k of LAYERS) {
  const L = surf[k];
  put(`s_${k}_pos`, 'f32', L.pos);
  if (k !== 'water') put(`s_${k}_uv`, 'f32', L.uv);
  put(`s_${k}_idx`, 'u32', L.idx);
}
put('m_white_pos', 'f32', markW.pos); put('m_white_idx', 'u32', markW.idx);
put('m_yellow_pos', 'f32', markY.pos); put('m_yellow_idx', 'u32', markY.idx);

put('wPos', 'f32', wpos); put('wIdx', 'u32', widx);
put('aWall', 'u8', aWall); put('aGlass', 'u8', aGlass); put('aTrim', 'u8', aTrim);
put('wUv', 'f32', wUv); put('wInfo', 'f32', wInfo);
put('rPos', 'f32', rpos); put('rUv', 'f32', ruv); put('rCol', 'u8', rcol); put('rIdx', 'u32', ridx);

put('cRings', 'f32', cRings); put('cOff', 'u32', cOff); put('cY0', 'f32', cY0); put('cY1', 'f32', cY1);
put('ePts', 'f32', ePts); put('eOff', 'u32', eOff); put('eWidth', 'f32', eWidth);
put('eName', 'u32', eName); put('eCls', 'u32', eCls); put('eTram', 'u8', eTram);
put('eElev', 'f32', eElev); put('eElevOff', 'u32', eElevOff); put('eElevLen', 'u32', eElevLen);
put('trees', 'f32', trees); put('lamps', 'f32', lamps);

const header = {
  version: 2,
  attribution: 'Contains information licensed under the Open Government Licence – Toronto (City of Toronto, 3D Massing 2025).',
  bounds: { x0: -4300, z0: -1520, x1: 1520, z1: 1260 },
  land: LAND,
  spawn: { x: -15.2, z: -536.98, yaw: -1.575 },
  names, classes,
  lake: S.lake.map((lp) => ({ outer: lp.outer, holes: lp.holes || [] })),
  sections,
  bytes: byteLen,
  stats: {
    buildings: B.length + H.length,
    markings: (markW.idx.length + markY.idx.length) / 3,
    trees: trees.length / 5,
  },
};
const hdrBuf = Buffer.from(JSON.stringify(header), 'utf8');
const lenBuf = Buffer.alloc(4);
lenBuf.writeUInt32LE(hdrBuf.length, 0);
const hdrPad = Buffer.alloc((4 - ((4 + hdrBuf.length) % 4)) % 4);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, Buffer.concat([lenBuf, hdrBuf, hdrPad, ...chunks]));
const stat = fs.statSync(outFile);
const tris = LAYERS.reduce((s, k) => s + surf[k].idx.length / 3, 0);
console.log('wrote', path.relative(root, outFile), (stat.size / 1024 / 1024).toFixed(2) + ' MB');
console.log('surfaces tris', tris, 'wall tris', widx.length / 3, 'roof tris', ridx.length / 3, 'marking tris', (markW.idx.length + markY.idx.length) / 3);
console.log('buildings', B.length, 'horizon', H.length, 'edges', eOff.length - 1, 'elevated', elevEdges, 'trees', trees.length / 5, 'lamps', lamps.length / 4);
console.log('header KB', (hdrBuf.length / 1024).toFixed(0), 'body KB', (byteLen / 1024).toFixed(0));
