// Citywide street-deformity audit.
//
// Method: compare the road network's generated surfaces (not just source polylines) against
// the exact ribbon/junction geometry used by the renderer. A deformity is reported when:
//   1. a road ribbon quad folds over itself (inverted/crossing corners),
//   2. a generated road triangle has reversed winding or is a pathological sliver,
//   3. a junction plate disagrees in height with its approach road nodes,
//   4. a corner fillet does not meet the actual tapered curb edge,
//   5. a generated sidewalk/curb top triangle or barrier collider lies inside a real road ribbon.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { RoadNet, loadWorld, buildRoadChunk, finish } from './road-network.mjs';

const world = await loadWorld(() => {});
const net = new RoadNet(world);
const pts = world.rPts;
const names = world.names;
const SIDEWALK = 0.22;
const SIDEWALK_LIFT = 0.03;
const nkey = (x, z) => (Math.round(x * 10) + 100000) * 400000 + (Math.round(z * 10) + 200000);
const nameOf = (r) => names[world.rName[r] - 1] || '';
const isRibbon = (r) => world.rCls[r] < 11 && (world.rCls[r] <= 7 || (world.rFlags[r] & 4) !== 0);

const findings = {
  fold: [], inverted: [], sliver: [], junctionStep: [], filletSeam: [], curbInRoad: [], barrierInRoad: [],
  duplicateOverlap: [], tunnelOverlap: [], selfOverlap: [],
};
const report = { ribbons: 0, segments: 0, junctions: 0, fillets: 0, chunks: 0, triangles: 0, curbSamples: 0, barriers: 0, overlapSamples: 0 };

function mitreAt(r, i, k, fwd, dx, dz, L) {
  const nx = -dz / L, nz = dx / L;
  const s = world.rStart[r], n = world.rN[r];
  const kk = s + k, kn = nkey(pts[kk * 2], pts[kk * 2 + 1]);
  if (net.junctions.has(kn)) return [nx, nz];
  const j2 = fwd ? k + 1 : k - 1;
  let odx = 0, odz = 0;
  if (j2 >= 0 && j2 < n) {
    const ox = pts[(s + j2) * 2] - pts[kk * 2], oz = pts[(s + j2) * 2 + 1] - pts[kk * 2 + 1], ol = Math.hypot(ox, oz) || 1;
    odx = ox / ol; odz = oz / ol;
  } else {
    const tw = net.twoWayNode.get(kn);
    if (!tw) return [nx, nz];
    odx = tw[0] === r ? tw[4] : tw[1];
    odz = tw[0] === r ? tw[5] : tw[2];
  }
  const ex = fwd ? odx : -odx, ez = fwd ? odz : -odz;
  let mx = nx - ez, mz = nz + ex;
  const ml = Math.hypot(mx, mz);
  if (ml < 0.3) return [nx, nz];
  mx /= ml; mz /= ml;
  const sc = 1 / Math.max(0.55, mx * nx + mz * nz);
  return [mx * sc, mz * sc];
}

// Precompute the true emitted road-ribbon strips for every drawable vehicle/bridge-pedestrian way.
const ribbons = new Map();
const checkRibbon = (r, i) => {
  const s = world.rStart[r], p0 = s + i, p1 = p0 + 1;
  const ax = pts[p0 * 2], az = pts[p0 * 2 + 1], bx = pts[p1 * 2], bz = pts[p1 * 2 + 1];
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  if (L < 0.05) return;
  const mS = mitreAt(r, i, i, false, dx, dz, L), mE = mitreAt(r, i, i + 1, true, dx, dz, L);
  const h0 = net.halfAt(r, i, 0), h1 = net.halfAt(r, i, 1);
  const A = [ax - mS[0] * h0, az - mS[1] * h0];
  const B = [ax + mS[0] * h0, az + mS[1] * h0];
  const C = [bx + mE[0] * h1, bz + mE[1] * h1];
  const D = [bx - mE[0] * h1, bz - mE[1] * h1];
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const cs = [cr(A, B, C), cr(B, C, D), cr(C, D, A), cr(D, A, B)];
  if (!(cs.every(v => v < 0) || cs.every(v => v > 0))) {
    findings.fold.push({ r, name: nameOf(r), i, x: +ax.toFixed(1), z: +az.toFixed(1), length: +L.toFixed(2) });
  }
  const steps = Math.max(1, Math.ceil(L / 2));
  const strip = new Float32Array(steps * 8);
  const row = (t) => {
    const ox = mS[0] + (mE[0] - mS[0]) * t, oz = mS[1] + (mE[1] - mS[1]) * t, h = net.halfAt(r, i, t);
    const cx = ax + dx * t, cz = az + dz * t;
    return [cx - ox * h, cz - oz * h, cx + ox * h, cz + oz * h];
  };
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (let k = 0; k < steps; k++) {
    const a = row(k / steps), b = row((k + 1) / steps);
    strip.set([a[0], a[1], a[2], a[3], b[2], b[3], b[0], b[1]], k * 8);
    for (const x of [a[0], a[2], b[0], b[2]]) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); }
    for (const z of [a[1], a[3], b[1], b[3]]) { minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  }
  ribbons.set(r * 65536 + i, { steps, strip, minx: minx - 0.02, maxx: maxx + 0.02, minz: minz - 0.02, maxz: maxz + 0.02 });
};

const roadLength = new Float32Array(world.nR);
for (let r = 0; r < world.nR; r++) {
  if (!net.isDrawn(r) || !isRibbon(r) || world.rN[r] < 2) continue;
  report.ribbons++;
  for (let i = 0; i + 1 < world.rN[r]; i++) {
    report.segments++;
    checkRibbon(r, i);
    const p = world.rStart[r] + i;
    roadLength[r] += Math.hypot(pts[p * 2 + 2] - pts[p * 2], pts[p * 2 + 3] - pts[p * 2 + 1]);
  }
}

// Overlap pass over every vehicle road, away from nothing: duplicate stacked roads,
// surface tunnel approaches covered by ordinary streets, and self-overlapping loops.
const qAt = (x, z) => net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + Math.floor(z / 24) + 1000) || [];
function stripHit(r, i, x, z, y, margin) {
  const info = ribbons.get(r * 65536 + i);
  if (!info || x < info.minx || x > info.maxx || z < info.minz || z > info.maxz) return false;
  const s = world.rStart[r];
  const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
  const stepIdx = Math.min(info.steps - 1, Math.floor(t * info.steps));
  let inside = false;
  for (let k = Math.max(0, stepIdx - 1); k <= Math.min(info.steps - 1, stepIdx + 1); k++) {
    if (quadMargin(x, z, info.strip, k * 8) > margin) { inside = true; break; }
  }
  return inside && Math.abs(net.deckAt(r, i, t, x, z) - y) < 0.6;
}
for (let r = 0; r < world.nR; r++) {
  if (!net.isDrawn(r) || !isRibbon(r) || world.rCls[r] > 7 || world.rN[r] < 2 || roadLength[r] < 8) continue;
  const s = world.rStart[r], n = world.rN[r], nm = nameOf(r);
  const tunnel = world.rLayer[r] === 0 && /Tunnel$/.test(nm) && !/Approach|Exit/.test(nm);
  const dxr = pts[(s + n - 1) * 2] - pts[s * 2], dzr = pts[(s + n - 1) * 2 + 1] - pts[s * 2 + 1];
  const lr = Math.hypot(dxr, dzr) || 1;
  let samples = 0, dup = 0, tun = 0, self = 0;
  for (let i = 0; i + 1 < n; i++) {
    const p = s + i, ax = pts[p * 2], az = pts[p * 2 + 1], dx = pts[p * 2 + 2] - ax, dz = pts[p * 2 + 3] - az, L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    const steps = Math.max(1, Math.ceil(L / 4));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps, x = ax + dx * t, z = az + dz * t, y = net.deckAt(r, i, t, x, z);
      samples++; report.overlapSamples++;
      let dupHit = false, tunHit = false, selfHit = false;
      for (const pk of qAt(x, z)) {
        const r2 = Math.floor(pk / 65536), i2 = pk % 65536;
        if (!net.isDrawn(r2) || !isRibbon(r2) || world.rCls[r2] > 7 || world.rLayer[r2] !== world.rLayer[r]) continue;
        if (r2 === r) {
          if (!selfHit && Math.abs(i2 - i) > 2 && Math.abs(i2 - i) < n - 3 && stripHit(r, i2, x, z, y, 0.35)) selfHit = true;
          continue;
        }
        if (!stripHit(r2, i2, x, z, y, 0.35)) continue;
        const nm2 = nameOf(r2);
        if (tunnel && !/Tunnel/.test(nm2)) tunHit = true;
        if (world.rCls[r2] !== world.rCls[r] || world.rName[r2] !== world.rName[r] || roadLength[r2] < roadLength[r] * 0.9) continue;
        if ((world.rFlags[r] & 1) !== (world.rFlags[r2] & 1)) continue;
        if (world.rFlags[r] & 1) {
          const dx2 = pts[(world.rStart[r2] + world.rN[r2] - 1) * 2] - pts[world.rStart[r2] * 2];
          const dz2 = pts[(world.rStart[r2] + world.rN[r2] - 1) * 2 + 1] - pts[world.rStart[r2] * 2 + 1];
          if ((dxr * dx2 + dzr * dz2) / (lr * (Math.hypot(dx2, dz2) || 1)) < 0.7) continue;
        }
        dupHit = true;
      }
      if (dupHit) dup++; if (tunHit) tun++; if (selfHit) self++;
    }
  }
  if (samples === 0) continue;
  const at = { road: r, name: nm, x: +pts[s * 2].toFixed(1), z: +pts[s * 2 + 1].toFixed(1) };
  if (tunnel && tun / samples > 0.25) findings.tunnelOverlap.push({ ...at, coverage: +(tun / samples).toFixed(2) });
  if (dup / samples > 0.85) findings.duplicateOverlap.push({ ...at, coverage: +(dup / samples).toFixed(2) });
  if (self / samples > 0.1 && self > 2) findings.selfOverlap.push({ ...at, coverage: +(self / samples).toFixed(2) });
}

// Junction plates must agree with every approach road at the shared node.
for (const J of net.junctions.values()) {
  report.junctions++;
  for (const e of J.ends) {
    const p = world.rStart[e.way] + e.k;
    const diff = Math.abs(J.y - net.y[p]);
    if (diff > 0.02) findings.junctionStep.push({ x: +J.x.toFixed(1), z: +J.z.toFixed(1), road: e.way, name: nameOf(e.way), diff: +diff.toFixed(2) });
  }
  for (const F of J.fillets) {
    report.fillets++;
    const ends = [[F.aWay, F.arc[0], F.arc[1]], [F.bWay, F.arc[F.arc.length - 2], F.arc[F.arc.length - 1]]];
    for (const [way, tx, tz] of ends) {
      let best = Infinity;
      for (const e of J.ends) {
        if (e.way !== way) continue;
        const s = world.rStart[way], i = e.dir === 1 ? e.k : e.k - 1;
        if (i < 0 || i + 1 >= world.rN[way]) continue;
        const p = s + i, ax = pts[p * 2], az = pts[p * 2 + 1], dx = pts[p * 2 + 2] - ax, dz = pts[p * 2 + 3] - az, L = Math.hypot(dx, dz);
        if (L < 0.05) continue;
        const ux = dx / L, uz = dz / L;
        const mS = mitreAt(way, i, i, false, dx, dz, L), mE = mitreAt(way, i, i + 1, true, dx, dz, L);
        const segDist = (px, pz, qx, qz, rx, rz) => {
          const vx = rx - qx, vz = rz - qz, L2 = vx * vx + vz * vz || 1;
          const t = Math.max(0, Math.min(1, ((px - qx) * vx + (pz - qz) * vz) / L2));
          return Math.hypot(px - qx - vx * t, pz - qz - vz * t);
        };
        let prev = null;
        for (let k = 0; k <= 12; k++) {
          const t = e.dir === 1 ? k / 12 : 1 - k / 12;
          const ox = mS[0] + (mE[0] - mS[0]) * t, oz = mS[1] + (mE[1] - mS[1]) * t, h = net.halfAt(way, i, t);
          const cx = ax + ux * L * t, cz = az + uz * L * t;
          const edge = [cx - ox * h, cz - oz * h, cx + ox * h, cz + oz * h];
          if (prev) {
            best = Math.min(best, segDist(tx, tz, prev[0], prev[1], edge[0], edge[1]));
            best = Math.min(best, segDist(tx, tz, prev[2], prev[3], edge[2], edge[3]));
          }
          prev = edge;
        }
      }
      if (best > 1.05) findings.filletSeam.push({ x: +J.x.toFixed(1), z: +J.z.toFixed(1), road: way, name: nameOf(way), gap: +best.toFixed(2) });
    }
  }
}

function quadMargin(x, z, q, off = 0) {
  const ax = q[off], az = q[off + 1], bx = q[off + 2], bz = q[off + 3], cx = q[off + 4], cz = q[off + 5], dx = q[off + 6], dz = q[off + 7];
  const e = [(bx - ax) * (z - az) - (bz - az) * (x - ax), (cx - bx) * (z - bz) - (cz - bz) * (x - bx),
    (dx - cx) * (z - cz) - (dz - cz) * (x - cx), (ax - dx) * (z - dz) - (az - dz) * (x - dx)];
  const lens = [Math.hypot(bx - ax, bz - az), Math.hypot(cx - bx, cz - bz), Math.hypot(dx - cx, dz - cz), Math.hypot(ax - dx, az - dz)];
  if (e.every(v => v >= -1e-5)) return Math.min(...e.map((v, k) => v / lens[k]));
  if (e.every(v => v <= 1e-5)) return Math.min(...e.map((v, k) => -v / lens[k]));
  return -1;
}

function roadInside(x, z, yBase, margin) {
  for (const pk of qAt(x, z)) {
    const r = Math.floor(pk / 65536), i = pk % 65536;
    if (!net.isDrawn(r) || !isRibbon(r) || world.rCls[r] > 7) continue;
    const info = ribbons.get(r * 65536 + i);
    if (!info || x < info.minx || x > info.maxx || z < info.minz || z > info.maxz) continue;
    const s = world.rStart[r];
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1], bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const step = Math.min(info.steps - 1, Math.floor(t * info.steps));
    let inside = false;
    for (let k = Math.max(0, step - 1); k <= Math.min(info.steps - 1, step + 1); k++) {
      if (quadMargin(x, z, info.strip, k * 8) > margin) { inside = true; break; }
    }
    if (!inside) continue;
    const deck = net.deckAt(r, i, t, x, z);
    if (Math.abs(deck - yBase) < 0.55) return { r, name: nameOf(r) };
  }
  return null;
}

const sourceOnly = process.argv.includes('--source-only');
if (!sourceOnly) for (const key of net.segsByChunk.keys()) {
  const cx = key % 64, cz = Math.floor(key / 64);
  const out = finish(buildRoadChunk(net, cx, cz, true));
  report.chunks++;
  // Road mesh integrity: winding must face upward (negative XZ signed area with this triangulation).
  const rp = out.road.pos, ri = out.road.idx;
  for (let t = 0; t < ri.length; t += 3) {
    const a = ri[t] * 3, b = ri[t + 1] * 3, c = ri[t + 2] * 3;
    const ax = rp[a], ay = rp[a + 1], az = rp[a + 2], bx = rp[b], by = rp[b + 1], bz = rp[b + 2], cx2 = rp[c], cy = rp[c + 1], cz2 = rp[c + 2];
    const area = ((bx - ax) * (cz2 - az) - (cx2 - ax) * (bz - az)) * 0.5;
    report.triangles++;
    if (area > 1e-4) findings.inverted.push({ cx, cz, x: +((ax + bx + cx2) / 3).toFixed(1), z: +((az + bz + cz2) / 3).toFixed(1), area: +area.toFixed(2) });
    const e1 = Math.hypot(bx - ax, bz - az), e2 = Math.hypot(cx2 - bx, cz2 - bz), e3 = Math.hypot(ax - cx2, az - cz2);
    const mx = Math.max(e1, e2, e3), mn = Math.min(e1, e2, e3);
    if (mx > 12 && mx / Math.max(mn, 1e-6) > 150) findings.sliver.push({ cx, cz, x: +((ax + bx + cx2) / 3).toFixed(1), z: +((az + bz + cz2) / 3).toFixed(1), length: +mx.toFixed(1), width: +mn.toFixed(3) });
  }
  // Concrete sidewalk slab tops (bridge barrier tops use blue > 0.56).
  const cp = out.curbs.pos, cn = out.curbs.nrm, cc = out.curbs.col, ci = out.curbs.idx;
  for (let t = 0; t < ci.length; t += 3) {
    const ia = ci[t], ib = ci[t + 1], ic = ci[t + 2];
    if (cn[ia * 3 + 1] < 0.9 || cn[ib * 3 + 1] < 0.9 || cn[ic * 3 + 1] < 0.9) continue;
    if (cc[ia * 3 + 2] > 0.56 || cc[ib * 3 + 2] > 0.56 || cc[ic * 3 + 2] > 0.56) continue;
    const x = (cp[ia * 3] + cp[ib * 3] + cp[ic * 3]) / 3;
    const y = (cp[ia * 3 + 1] + cp[ib * 3 + 1] + cp[ic * 3 + 1]) / 3;
    const z = (cp[ia * 3 + 2] + cp[ib * 3 + 2] + cp[ic * 3 + 2]) / 3;
    report.curbSamples++;
    const hit = roadInside(x, z, y - SIDEWALK - SIDEWALK_LIFT, 0.1);
    if (hit) findings.curbInRoad.push({ cx, cz, x: +x.toFixed(1), z: +z.toFixed(1), road: hit.r, name: hit.name });
  }
  const b = out.barriers;
  for (let p = 0; p < b.length; p += 10) {
    report.barriers++;
    const x = (b[p] + b[p + 4]) * 0.5, y = (b[p + 2] + b[p + 6]) * 0.5, z = (b[p + 1] + b[p + 5]) * 0.5;
    const hit = roadInside(x, z, y, 0.2);
    if (hit) findings.barrierInRoad.push({ cx, cz, x: +x.toFixed(1), z: +z.toFixed(1), road: hit.r, name: hit.name });
  }
}

const counts = Object.fromEntries(Object.entries(findings).map(([k, v]) => [k, v.length]));
console.log(JSON.stringify({ report, counts, examples: Object.fromEntries(Object.entries(findings).map(([k, v]) => [k, v.slice(0, 8)])) }, null, 2));
const reportArg = process.argv.indexOf('--report');
if (reportArg >= 0) writeFileSync(process.argv[reportArg + 1], JSON.stringify({ report, counts, findings }, null, 2));
assert.equal(findings.fold.length, 0, 'no road ribbon quad folds over itself');
assert.equal(findings.inverted.length, 0, 'no generated road triangle has reversed winding');
assert.equal(findings.sliver.length, 0, 'no generated road triangle is a pathological sliver');
assert.equal(findings.junctionStep.length, 0, 'junction plates match every approach road height');
assert.equal(findings.filletSeam.length, 0, 'corner fillets meet their tapered curb edges');
assert.equal(findings.duplicateOverlap.length, 0, 'no stacked duplicate road or path ribbon remains');
assert.equal(findings.tunnelOverlap.length, 0, 'no surface tunnel road overlaps a normal street');
assert.equal(findings.selfOverlap.length, 0, 'no road ribbon overlaps its own non-adjacent span');
assert.equal(findings.curbInRoad.length, 0, 'no sidewalk/curb top lies inside a carriageway ribbon');
assert.equal(findings.barrierInRoad.length, 0, 'no barrier collider sits inside a carriageway ribbon');
