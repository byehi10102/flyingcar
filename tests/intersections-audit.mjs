import assert from 'node:assert/strict';
import { RoadNet, loadWorld } from './road-network.mjs';

const w = await loadWorld(() => {}), net = new RoadNet(w);
const node = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
const nodes = new Map(), grid = new Map(), segments = [];
for (let r = 0; r < w.nR; r++) {
  if (w.rCls[r] > 7 || !net.isDrawn(r) || (w.rFlags[r] & 12) || w.rLayer[r] !== 0) continue;
  const s = w.rStart[r], n = w.rN[r];
  nodes.set(r, new Set(Array.from({ length: n }, (_, k) => node(w.rPts[(s + k) * 2], w.rPts[(s + k) * 2 + 1]))));
  for (let k = 1; k < n; k++) {
    const ax = w.rPts[(s + k - 1) * 2], az = w.rPts[(s + k - 1) * 2 + 1];
    const bx = w.rPts[(s + k) * 2], bz = w.rPts[(s + k) * 2 + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const id = segments.length;
    segments.push({ r, ax, az, dx, dz, len });
    for (let x = Math.floor(Math.min(ax, bx) / 32); x <= Math.floor(Math.max(ax, bx) / 32); x++) {
      for (let z = Math.floor(Math.min(az, bz) / 32); z <= Math.floor(Math.max(az, bz) / 32); z++) {
        const key = `${x},${z}`;
        let list = grid.get(key); if (!list) grid.set(key, (list = [])); list.push(id);
      }
    }
  }
}
const seen = new Set(), missing = [];
let crossings = 0;
for (const list of grid.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
  const ia = Math.min(list[i], list[j]), ib = Math.max(list[i], list[j]), key = ia * segments.length + ib;
  if (seen.has(key)) continue;
  seen.add(key);
  const a = segments[ia], b = segments[ib];
  if (a.r === b.r) continue;
  const det = a.dx * b.dz - a.dz * b.dx;
  if (Math.abs(det) < 0.01 * a.len * b.len) continue;
  const u = ((b.ax - a.ax) * b.dz - (b.az - a.az) * b.dx) / det;
  const v = ((b.ax - a.ax) * a.dz - (b.az - a.az) * a.dx) / det;
  if (u < 0 || u > 1 || v < 0 || v > 1) continue;
  crossings++;
  const x = a.ax + u * a.dx, z = a.az + u * a.dz;
  // Snapping may leave the mathematical intersection just beside its shared node.
  const shared = [...nodes.get(a.r)].some(key => {
    if (!nodes.get(b.r).has(key)) return false;
    const [nx, nz] = key.split(',').map(Number);
    return Math.hypot(nx / 10 - x, nz / 10 - z) < 1.1;
  });
  if (!shared) missing.push({ a: a.r, b: b.r, x, z });
}
console.log(JSON.stringify({ roads: nodes.size, segments: segments.length, crossings, missing: missing.slice(0, 12), missingCount: missing.length }));
assert.equal(missing.length, 0, 'every surface crossing has a nearby shared junction node');
