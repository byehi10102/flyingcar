// Every-street sidewalk audit.
//
// Replicates the sidewalk geometry math from src/manhattan/world/roads.ts across every drawable
// street (the road-edge prism and the terrain sidewalk band sampled on 1 m lateral rays).
// `groundRoadY` blends the fronting street deck into the supplied 20 m DEM; loadWorld deliberately
// no longer adds synthetic rolling waves or inflates the DEM, which had made otherwise smooth
// sidewalks undulate across every inland block.
// Measures, for every drawn segment on every street:
//   - tilt      : outer edge height - inner (curb) height  -> prism not flush/level
//   - jump      : consecutive outer-edge samples          -> bumpy prism
//   - crease    : consecutive one-metre ground steps, split into sidewalk band (half..half+6)
//                 and deeper fade zone
//   - bandDelta : terrain height vs own road deck at offsets -> sidewalk/street mismatch
//   - cause     : diagnostic nearest-source tag (own road / other road / DEM)
import { writeFileSync } from 'node:fs';
import { RoadNet, loadWorld, demAt, landAt } from './road-network.mjs';

const SIDEWALK = 0.22;
const SIDEWALK_BORDER_W = 1.65;
const SIDEWALK_SURFACE_LIFT = 0.03;

const nkey = (x, z) => (Math.round(x * 10) + 100000) * 400000 + (Math.round(z * 10) + 200000);
const isRealTunnel = (w, r) => (w.rFlags[r] & 8) !== 0 && (w.rLayer[r] < 0 || w.rCls[r] <= 1);
const nameOf = (w, r) => (w.rName[r] ? w.names[w.rName[r] - 1] : '') || `cls${w.rCls[r]}#${r}`;
const toLonLat = (x, z) => [+( -73.9855 + x / 84422.7).toFixed(5), +(40.758 - z / 111050).toFixed(5)];

console.error('loading world...');
const world = await loadWorld(() => {});
console.error('building road network (heights, junctions, indexes)...');
const net = new RoadNet(world);
const w = net.w, pts = w.rPts;

// ---- height truth = exactly what the renderer/terrain mesh uses ----
// AUDIT_MODE=old replays the original winner-takes-all rule under the same metrics so the
// before/after comparison is apples-to-apples. Default mode measures the live code.
const MODE = process.env.AUDIT_MODE || 'new';
function oldGroundY(x, z) {
  let nearest = Infinity, height = demAt(w, x, z);
  for (const pk of net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + Math.floor(z / 24) + 1000) ?? []) {
    const r = Math.floor(pk / 65536), i = pk % 65536;
    if (w.rCls[r] > 7 || (w.rFlags[r] & 4) || isRealTunnel(w, r)) continue;
    const s = w.rStart[r] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
    const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (distance >= nearest || distance > net.halfAt(r, i, t) + 4) continue;
    nearest = distance; height = net.deckAt(r, i, t, x, z);
  }
  return height;
}
// groundInfo returns the rendered ground height plus a diagnostic "old-rule" source tag
// (nearest surface road within half+4 else DEM) for cause breakdowns only.
function groundInfo(x, z) {
  const height = MODE === 'old' ? oldGroundY(x, z) : net.groundRoadY(x, z);
  const q = net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + Math.floor(z / 24) + 1000);
  let nearest = Infinity, src = 'dem', srcR = -1;
  for (const pk of q ?? []) {
    const r = Math.floor(pk / 65536), i = pk % 65536;
    if (w.rCls[r] > 7 || (w.rFlags[r] & 4) || isRealTunnel(w, r)) continue;
    const s = w.rStart[r] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
    const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (distance >= nearest || distance > net.halfAt(r, i, t) + 4) continue;
    nearest = distance; src = 'road'; srcR = r;
  }
  return { height, src, srcR, nearest };
}

// ---- exact replica of buildRoadChunk's overlap gate (curb variant) ----
function overlapsOtherRoad(px, pz, py, selfWay, pad, selfSeg) {
  const gx0 = Math.floor(px / 24), gz0 = Math.floor(pz / 24);
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const q = net.qGrid.get((gx0 + ox + 1000) * 4096 + (gz0 + oz + 1000));
    if (!q) continue;
    for (const pk of q) {
      const r2 = Math.floor(pk / 65536), i2 = pk % 65536;
      if ((r2 === selfWay && (selfSeg < 0 || Math.abs(i2 - selfSeg) <= 1)) || w.rCls[r2] > 7) continue;
      const s2 = w.rStart[r2], n2 = w.rN[r2];
      const tun2 = isRealTunnel(w, r2);
      if (tun2 && (net.tunnelDepth[s2 + i2] + net.tunnelDepth[s2 + i2 + 1]) * 0.5 >= 4.2) continue;
      const ax2 = pts[(s2 + i2) * 2], az2 = pts[(s2 + i2) * 2 + 1];
      const dx2 = pts[(s2 + i2 + 1) * 2] - ax2, dz2 = pts[(s2 + i2 + 1) * 2 + 1] - az2;
      const L2 = dx2 * dx2 + dz2 * dz2 || 1;
      const rawT = ((px - ax2) * dx2 + (pz - az2) * dz2) / L2;
      if (rawT < 0 && i2 === 0 && net.twoWayNode.has(nkey(ax2, az2)) && -rawT * Math.sqrt(L2) > 0.35) continue;
      if (rawT > 1 && i2 === n2 - 2 && net.twoWayNode.has(nkey(ax2 + dx2, az2 + dz2)) && (rawT - 1) * Math.sqrt(L2) > 0.35) continue;
      const t2 = Math.max(0, Math.min(1, rawT));
      const qx = ax2 + t2 * dx2, qz = az2 + t2 * dz2;
      if (Math.hypot(px - qx, pz - qz) >= net.halfAt(r2, i2, t2) - pad) continue;
      const y2 = net.deckAt(r2, i2, t2, qx, qz);
      if (Math.abs(py - y2) < 2.2) return true;
    }
  }
  return false;
}

// ---- exact replica of buildRoadChunk's mitre() ----
function mitreOf(r, i, nx, nz, k, fwd) {
  const s = w.rStart[r], n = w.rN[r];
  const kk = s + k;
  const kn = nkey(pts[kk * 2], pts[kk * 2 + 1]);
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
  const n2x = -ez, n2z = ex;
  let mx = nx + n2x, mz = nz + n2z; const ml = Math.hypot(mx, mz);
  if (ml < 0.3) return [nx, nz];
  mx /= ml; mz /= ml;
  const sc = 1 / Math.max(0.55, mx * nx + mz * nz);
  return [mx * sc, mz * sc];
}

function junctionTrims(r, i) {
  // returns [trimRS, trimLS, trimRE, trimLE] exactly as buildRoadChunk computes them
  const s = w.rStart[r];
  const pS = (s + i) * 2, pE = (s + i + 1) * 2;
  let trimRS = 0, trimLS = 0, trimRE = 0, trimLE = 0;
  const jS = net.junctions.get(nkey(pts[pS], pts[pS + 1]));
  if (jS) { const e = jS.ends.find((q) => q.way === r && q.k === i && q.dir === 1); if (e) { trimRS = e.trimPos; trimLS = e.trimNeg; } }
  const jE = net.junctions.get(nkey(pts[pE], pts[pE + 1]));
  if (jE) { const e = jE.ends.find((q) => q.way === r && q.k === i + 1 && q.dir === -1); if (e) { trimRE = e.trimNeg; trimLE = e.trimPos; } }
  return [trimRS, trimLS, trimRE, trimLE];
}

// ---- aggregation ----
const streets = new Map(); // key -> stats
const statsFor = (key) => {
  let s = streets.get(key);
  if (!s) streets.set(key, (s = {
    key, segs: 0, prismSegs: 0, prismSamples: 0, bandSamples: 0,
    maxTilt: 0, tiltOver15: 0, tiltOver50: 0, worstTilt: null,
    maxJump: 0, jumpOver8: 0, jumpOver25: 0, worstJump: null,
    creases: 0, maxCrease: 0, worstCrease: null,
    bandMaxDelta: 0, bandHigh: 0, bandLow: 0, worstBand: null,
    cause: { own: 0, otherRoad: 0, dem: 0 },
    bandCause: { own: 0, otherRoad: 0, dem: 0 },
    otherRoadNames: new Map(),
    demDelta: { sum: 0, n: 0, max: 0, min: 0 }, // DEM - own deck where source=dem in band
  }));
  return s;
};
const bump = (s, field, worstField, value, loc) => {
  if (value > s[field]) { s[field] = value; s[worstField] = loc; }
};
const recordCause = (s, info, ownR, which = 'cause') => {
  const c = s[which];
  if (info.src === 'dem') c.dem++;
  else if (info.srcR === ownR) c.own++;
  else {
    c.otherRoad++;
    const nm = nameOf(w, info.srcR);
    s.otherRoadNames.set(nm, (s.otherRoadNames.get(nm) || 0) + 1);
  }
};

let totalSegs = 0, prismSegs = 0, skippedOverlap = 0;

// global distributions
const dist = { tilt: [], excess: [], crease: [], visibleCrease: [], fadeCrease: [], bandRoad: [], bandDem: [], bandOther: [], prop: [] };
const pct = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
const hist = (arr, edges) => { const h = {}; for (const e of edges) h['le' + e] = 0; h.gt = 0; for (const v of arr) { const e = edges.find((x) => Math.abs(v) <= x); if (e === undefined) h.gt++; else h['le' + e]++; } return h; };

for (let r = 0; r < w.nR; r++) {
  const cls = w.rCls[r], fl = w.rFlags[r];
  if (cls > 7) continue;
  if (!net.isDrawn(r)) continue;
  const bridge = (fl & 4) !== 0, tunnel = isRealTunnel(w, r);
  const key = nameOf(w, r);
  const s = w.rStart[r], n = w.rN[r];
  const st = statsFor(key);
  const nm = w.rName[r] ? w.names[w.rName[r] - 1] : '';

  for (let i = 0; i + 1 < n; i++) {
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
    const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    totalSegs++;
    st.segs++;
    const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
    const mS = mitreOf(r, i, nx, nz, i, false), mE = mitreOf(r, i, nx, nz, i + 1, true);
    const yA = net.y[s + i], yB = net.y[s + i + 1];
    const ownDeck = (t) => net.deckAt(r, i, t, ax + (bx - ax) * t, az + (bz - az) * t);
    const halfAt = (t) => net.halfAt(r, i, t);

    // ============ 1. PRISM (wallSide replication), cls 3..7 surface streets ============
    if (!bridge && !tunnel && cls >= 3 && cls <= 7) {
      prismSegs++; st.prismSegs++;
      const [trimRS, trimLS, trimRE, trimLE] = junctionTrims(r, i);
      for (const [sgn, tA, tB] of [[1, trimRS, trimRE], [-1, trimLS, trimLE]]) {
        const sA = Math.min(tA, L), sB = Math.min(tB, L);
        const len = L - sA - sB;
        if (len < 0.2) continue;
        const m = Math.max(1, Math.ceil(len / 2));
        let pa = null; // [x, z, yInnerTop, yOuter, ox, oz, yr]
        let prevOuter = null, prevDeck = null, prevSrc = null;
        for (let k = 0; k <= m; k++) {
          const t = (sA + (len * k) / m) / L;
          const o0 = mS[0] + (mE[0] - mS[0]) * t, o1 = mS[1] + (mE[1] - mS[1]) * t;
          const cxPt = ax + (bx - ax) * t, czPt = az + (bz - az) * t;
          const h = halfAt(t);
          const x = cxPt + o0 * h * sgn, z = czPt + o1 * h * sgn;
          const yr = net.deckAt(r, i, t, x, z);
          const yt = yr + SIDEWALK; // non-tunnel, non-bridge
          const outx = o0 * sgn, outz = o1 * sgn;
          const ol = Math.hypot(outx, outz) || 1;
          const ox = x + (outx / ol) * SIDEWALK_BORDER_W, oz = z + (outz / ol) * SIDEWALK_BORDER_W;
          const info = groundInfo(ox, oz);
          const oy = info.height + SIDEWALK;
          const innerTop = yt + SIDEWALK_SURFACE_LIFT;
          const outerTop = oy + SIDEWALK_SURFACE_LIFT;
          const loc = { x: +ox.toFixed(1), z: +oz.toFixed(1), ll: toLonLat(ox, oz), seg: i, sgn, t: +t.toFixed(2) };
          const drawn = !(
            pa && (
              overlapsOtherRoad((pa[0] + x) * 0.5, (pa[1] + z) * 0.5, (pa[6] + yr) * 0.5, r, 0.04, i) ||
              overlapsOtherRoad(pa[0] * 0.75 + x * 0.25, pa[1] * 0.75 + z * 0.25, pa[6] * 0.75 + yr * 0.25, r, 0.02, i) ||
              overlapsOtherRoad(pa[0] * 0.25 + x * 0.75, pa[1] * 0.25 + z * 0.75, pa[6] * 0.25 + yr * 0.75, r, 0.02, i)
            )
          );
          if (pa && drawn) {
            st.prismSamples++;
            recordCause(st, info, r);
            const tilt = outerTop - innerTop;
            dist.tilt.push(+tilt.toFixed(4));
            bump(st, 'maxTilt', 'worstTilt', Math.abs(tilt), { ...loc, ownR: r, tilt: +tilt.toFixed(3), src: info.src, srcR: info.srcR });
            if (Math.abs(tilt) > 0.15) st.tiltOver15++;
            if (Math.abs(tilt) > 0.5) st.tiltOver50++;
            if (prevOuter !== null) {
              // excess = outer-edge change minus the road's own grade change (waviness only)
              const excess = (outerTop - prevOuter) - (yr - prevDeck);
              dist.excess.push(+excess.toFixed(4));
              bump(st, 'maxJump', 'worstJump', Math.abs(excess), { ...loc, ownR: r, excess: +excess.toFixed(3), src: info.src, srcR: info.srcR, prevSrc });
              if (Math.abs(excess) > 0.08) st.jumpOver8++;
              if (Math.abs(excess) > 0.25) st.jumpOver25++;
            }
            prevOuter = outerTop; prevDeck = yr; prevSrc = info.src;
          } else {
            if (pa) skippedOverlap++;
            prevOuter = null; prevDeck = null; prevSrc = null;
          }
          pa = [x, z, innerTop, outerTop, outx / ol, outz / ol, yr];
        }
      }
    }

    // ============ 2. TERRAIN SIDEWALK BAND (buildTerrain / groundRoadY) ============
    // Sample a lateral ray from just outside the prism to the mid-block, every 4 m along the
    // street and 1 m laterally; detect the road->DEM crease and the band-vs-deck delta.
    if (!bridge && !tunnel) {
    const steps = Math.max(1, Math.ceil(L / 4));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const ox = mS[0] + (mE[0] - mS[0]) * t, oz = mS[1] + (mE[1] - mS[1]) * t;
      const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      const h = halfAt(t);
      const deck = ownDeck(t);
      // lateral ray: from h+1 to h+16 (or until deep inside a block)
      const laterals = [];
      for (let d = h + 1; d <= h + 16; d += 1) {
        const px = cx + ox * d, pz = cz + oz * d;
        if (!landAt(w, px, pz)) break;
        const info = groundInfo(px, pz);
        laterals.push({ d, ...info });
      }
      // One-metre height steps along the lateral ray. Separate the sidewalk-facing band
      // (half..half+6) from the deeper transition zone so a true sidewalk metric is available.
      for (let j = 1; j < laterals.length; j++) {
        const a = laterals[j - 1], b = laterals[j];
        const step = Math.abs(b.height - a.height);
        if (step > 0.15) {
          const sampledStep = +step.toFixed(4);
          dist.crease.push(sampledStep);
          if (b.d <= h + 6) dist.visibleCrease.push(sampledStep);
          else dist.fadeCrease.push(sampledStep);
          st.creases++;
          bump(st, 'maxCrease', 'worstCrease', step, {
            x: +(cx + ox * b.d).toFixed(1), z: +(cz + oz * b.d).toFixed(1),
            ll: toLonLat(cx + ox * b.d, cz + oz * b.d), seg: i, atDist: +b.d.toFixed(1),
            yA: +a.height.toFixed(2), yB: +b.height.toFixed(2), srcB: b.src,
          });
        }
      }
      // band deltas vs own deck at fixed offsets
      for (const off of [h + 3, h + 5, h + 8, h + 12]) {
        const px = cx + ox * off, pz = cz + oz * off;
        if (!landAt(w, px, pz)) continue;
        const info = groundInfo(px, pz);
        st.bandSamples++;
        recordCause(st, info, r, 'bandCause');
        const delta = info.height - deck;
        (info.src === 'dem' ? dist.bandDem : info.src === 'road' && info.srcR === r ? dist.bandRoad : dist.bandOther).push(+delta.toFixed(3));
        // prop-base mismatch: props are planted at demAt+SIDEWALK while the visible
        // sidewalk is at groundRoadY+SIDEWALK
        const propOff = demAt(w, px, pz) - info.height;
        if (Math.abs(propOff) > 0.1) dist.prop.push(+propOff.toFixed(3));
        if (info.src === 'dem') {
          st.demDelta.sum += delta; st.demDelta.n++;
          st.demDelta.max = Math.max(st.demDelta.max, delta);
          st.demDelta.min = Math.min(st.demDelta.min, delta);
        }
        bump(st, 'bandMaxDelta', 'worstBand', Math.abs(delta), {
          x: +px.toFixed(1), z: +pz.toFixed(1), ll: toLonLat(px, pz), seg: i, off: +off.toFixed(1),
          delta: +delta.toFixed(2), src: info.src, deck: +deck.toFixed(2), bandY: +info.height.toFixed(2),
        });
        if (delta > 0.5) st.bandHigh++;
        if (delta < -0.5) st.bandLow++;
      }
    }
    }
  }
  if (r % 4000 === 0) console.error(`  way ${r}/${w.nR}`);
}

// ---- report ----
const rows = [];
for (const s of streets.values()) {
  rows.push({
    street: s.key, segs: s.segs, prismSegs: s.prismSegs, prismSamples: s.prismSamples, bandSamples: s.bandSamples,
    maxTilt: +s.maxTilt.toFixed(3), tiltOver15: s.tiltOver15, tiltOver50: s.tiltOver50, worstTilt: s.worstTilt,
    maxJump: +s.maxJump.toFixed(3), jumpOver8: s.jumpOver8, jumpOver25: s.jumpOver25, worstJump: s.worstJump,
    creases: s.creases, maxCrease: +s.maxCrease.toFixed(3), worstCrease: s.worstCrease,
    bandMaxDelta: +s.bandMaxDelta.toFixed(3), bandHigh: s.bandHigh, bandLow: s.bandLow, worstBand: s.worstBand,
    cause: s.cause, bandCause: s.bandCause,
    topOtherRoads: [...s.otherRoadNames.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
    demDeltaMean: s.demDelta.n ? +(s.demDelta.sum / s.demDelta.n).toFixed(3) : null,
    demDeltaMax: +s.demDelta.max.toFixed(3), demDeltaMin: +s.demDelta.min.toFixed(3),
  });
}
rows.sort((a, b) => (Math.max(b.maxTilt, b.maxJump, b.maxCrease, b.bandMaxDelta) - Math.max(a.maxTilt, a.maxJump, a.maxCrease, a.bandMaxDelta)));

const agg = { cause: { own: 0, otherRoad: 0, dem: 0 }, bandCause: { own: 0, otherRoad: 0, dem: 0 }, streets: rows.length, totalSegs, prismSegs, skippedOverlap };
for (const s of streets.values()) {
  for (const k of ['own', 'otherRoad', 'dem']) { agg.cause[k] += s.cause[k]; agg.bandCause[k] += s.bandCause[k]; }
}
agg.worstStreets = rows.slice(0, 60);
agg.tiltHistogram = { le5: 0, le15: 0, le50: 0, gt50: 0 };
agg.jumpHistogram = { le8: 0, le25: 0, gt25: 0 };
for (const s of streets.values()) {
  agg.tiltHistogram.gt50 += s.tiltOver50;
  agg.tiltHistogram.le50 += s.tiltOver15 - s.tiltOver50;
  agg.tiltHistogram.le15 += s.prismSamples - s.tiltOver15;
  agg.jumpHistogram.gt25 += s.jumpOver25;
  agg.jumpHistogram.le25 += s.jumpOver8 - s.jumpOver25;
  agg.jumpHistogram.le8 += s.prismSamples - s.jumpOver8;
}
agg.distributions = {
  prismTilt: { n: dist.tilt.length, p50: pct(dist.tilt, 0.5), p90: pct(dist.tilt, 0.9), p99: pct(dist.tilt, 0.99), p999: pct(dist.tilt, 0.999), max: pct(dist.tilt, 1), hist: hist(dist.tilt, [0.05, 0.15, 0.5, 1]) },
  prismExcessWaviness: { n: dist.excess.length, p50: pct(dist.excess, 0.5), p90: pct(dist.excess, 0.9), p99: pct(dist.excess, 0.99), p999: pct(dist.excess, 0.999), max: pct(dist.excess, 1), hist: hist(dist.excess, [0.03, 0.08, 0.25, 1]) },
  crease: { n: dist.crease.length, p50: pct(dist.crease, 0.5), p90: pct(dist.crease, 0.9), p99: pct(dist.crease, 0.99), max: pct(dist.crease, 1), hist: hist(dist.crease, [0.05, 0.15, 0.5, 2]) },
  bandDeltaOwnStreet: { n: dist.bandRoad.length, p50: pct(dist.bandRoad, 0.5), p90: pct(dist.bandRoad, 0.9), p99: pct(dist.bandRoad, 0.99), max: pct(dist.bandRoad, 1) },
  streetSideSteps: {
    over015m: dist.crease.length,
    over05m: dist.crease.filter((step) => step > 0.5).length,
    over2m: dist.crease.filter((step) => step > 2).length,
  },
  visibleBandSteps: {
    over015m: dist.visibleCrease.length,
    over05m: dist.visibleCrease.filter((step) => step > 0.5).length,
    over2m: dist.visibleCrease.filter((step) => step > 2).length,
  },
  fadeZoneSteps: {
    over015m: dist.fadeCrease.length,
    over05m: dist.fadeCrease.filter((step) => step > 0.5).length,
    over2m: dist.fadeCrease.filter((step) => step > 2).length,
  },
  bandDeltaDem: { n: dist.bandDem.length, p50: pct(dist.bandDem, 0.5), p90: pct(dist.bandDem, 0.9), p99: pct(dist.bandDem, 0.99), max: pct(dist.bandDem, 1) },
  bandDeltaOtherRoad: { n: dist.bandOther.length, p50: pct(dist.bandOther, 0.5), p90: pct(dist.bandOther, 0.9), p99: pct(dist.bandOther, 0.99), max: pct(dist.bandOther, 1) },
  propBaseOffset: { n: dist.prop.length, p50: pct(dist.prop, 0.5), p90: pct(dist.prop, 0.9), p99: pct(dist.prop, 0.99), max: pct(dist.prop, 1) },
};

// Regression guard on all street-side ground rays across the complete drawable network. The report
// separately lists the visible sidewalk band and the deeper fade zone; count >0.15 m steps, then
// cap clearly visible (>0.5 m) and severe (>2 m) ledges over the full ray.
if (MODE === 'new') {
  const steps = agg.distributions.streetSideSteps;
  const visible = agg.distributions.visibleBandSteps;
  if (
    rows.length < 2400 || totalSegs < 38000 ||
    steps.over05m > 75000 || steps.over2m > 8500 ||
    visible.over05m > 5000 || visible.over2m > 1300
  ) {
    throw new Error(`network sidewalk grade regression: ${JSON.stringify({ streets: rows.length, totalSegs, steps, visible })}`);
  }
}

console.log(JSON.stringify(agg, null, 2));
writeFileSync(new URL(MODE === 'old' ? './sidewalk-audit-report.old.json' : './sidewalk-audit-report.json', import.meta.url), JSON.stringify({ agg, rows }, null, 2));
console.error(`done [${MODE}]: ${rows.length} streets, ${totalSegs} segments, ${prismSegs} prism segments`);
