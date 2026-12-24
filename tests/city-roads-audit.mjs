import assert from 'node:assert/strict';
import { RoadNet, loadWorld, landAt, laneLayout, buildRoadChunk, finish } from './road-network.mjs';

const world = await loadWorld(() => {});
const net = new RoadNet(world);
const nodes = new Map();
const bridgeEnds = new Map();
const tunnelEnds = new Set();
const roadEnds = new Map();
const key = (p) => `${world.rPts[p * 2].toFixed(1)},${world.rPts[p * 2 + 1].toFixed(1)}`;
for (let r = 0; r < world.nR; r++) {
  if (!net.isDrawn(r) || world.rCls[r] > 7) continue;
  for (let k = 0; k < world.rN[r]; k++) {
    const p = world.rStart[r] + k, nk = key(p);
    let list = nodes.get(nk); if (!list) nodes.set(nk, (list = []));
    list.push(r);
    if (k === 0 || k === world.rN[r] - 1) {
      let ends = roadEnds.get(nk); if (!ends) roadEnds.set(nk, (ends = [])); ends.push(p);
      if ((world.rFlags[r] & 8) && (world.rLayer[r] < 0 || world.rCls[r] <= 1)) tunnelEnds.add(nk);
    }
    if ((world.rFlags[r] & 4) && (k === 0 || k === world.rN[r] - 1)) {
      let ends = bridgeEnds.get(nk); if (!ends) bridgeEnds.set(nk, (ends = [])); ends.push(p);
    }
  }
}
const report = { roads: 0, bridges: 0, segments: 0, surfaceSamples: 0, elevatedSamples: 0, heightErrors: [], grades: [], kinks: [], disconnected: [], hairpins: [] };
for (let r = 0; r < world.nR; r++) {
  if (!net.isDrawn(r) || world.rCls[r] > 7) continue;
  report.roads++;
  const s = world.rStart[r], n = world.rN[r], bridge = !!(world.rFlags[r] & 4);
  assert.equal(world.rFlags[r] & 8, 0, `drivable road ${r} has no tunnel bore`);
  assert.ok(world.rLayer[r] >= 0, `drivable road ${r} is not on an underground layer`);
  if (bridge) report.bridges++;
  const description = (k, details) => ({ r, name: world.names[world.rName[r] - 1] || '', x: +world.rPts[(s + k) * 2].toFixed(1), z: +world.rPts[(s + k) * 2 + 1].toFixed(1), ...details });
  for (const k of [0, n - 1]) if ((nodes.get(key(s + k)) ?? []).every(other => other === r)) {
    if (!landAt(world, world.rPts[(s + k) * 2], world.rPts[(s + k) * 2 + 1]) || world.rCls[r] <= 4) report.disconnected.push(description(k, { bridge }));
  }
  for (let k = 1; k < n; k++) {
    report.segments++;
    const p = s + k, distance = net.arc[p] - net.arc[p - 1];
    assert.ok(Number.isFinite(distance) && distance >= 0, `finite segment ${r}/${k}`);
    if (distance < 0.05) continue;
    const grade = (net.y[p] - net.y[p - 1]) / distance;
    const tunnel = (world.rFlags[r] & 8) && (world.rLayer[r] < 0 || world.rCls[r] <= 1);
    if ((bridge || tunnel) && Math.abs(grade) > 0.101) report.grades.push(description(k, { grade: +grade.toFixed(3) }));
    if (distance >= 0.05) {
      const x = (world.rPts[(p - 1) * 2] + world.rPts[p * 2]) * 0.5;
      const z = (world.rPts[(p - 1) * 2 + 1] + world.rPts[p * 2 + 1]) * 0.5;
      const expected = net.deckAt(r, k - 1, 0.5, x, z) + 0.022;
      const actual = net.surface(x, z, expected, 0.15);
      report.surfaceSamples++;
      if (actual.road < 0 || Math.abs(actual.y - expected) > 0.16) {
        report.heightErrors.push(description(k, { t: 0.5, expected: +expected.toFixed(3), actual: +actual.y.toFixed(3), selectedRoad: actual.road }));
      }
    }
    if (k + 1 < n) {
      const next = (net.y[p + 1] - net.y[p]) / (net.arc[p + 1] - net.arc[p] || 1);
      if (bridge) {
        const left = net.deckAt(r, k - 1, 0.999, 0, 0), right = net.deckAt(r, k, 0.001, 0, 0);
        const leftGrade = (net.y[p] - left) / (distance * 0.001);
        const rightGrade = (right - net.y[p]) / ((net.arc[p + 1] - net.arc[p]) * 0.001 || 1);
        if (Math.abs(leftGrade - rightGrade) > 0.002) report.kinks.push(description(k, { kink: +Math.abs(leftGrade - rightGrade).toFixed(4) }));
      }
      const ax = world.rPts[p * 2] - world.rPts[(p - 1) * 2], az = world.rPts[p * 2 + 1] - world.rPts[(p - 1) * 2 + 1];
      const bx = world.rPts[(p + 1) * 2] - world.rPts[p * 2], bz = world.rPts[(p + 1) * 2 + 1] - world.rPts[p * 2 + 1];
      const dot = (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1);
      const junctionKey = (Math.round(world.rPts[p * 2] * 10) + 100000) * 400000 + Math.round(world.rPts[p * 2 + 1] * 10) + 200000;
      if (dot < -0.5 && !net.junctions.has(junctionKey)) report.hairpins.push(description(k, { angle: +Math.acos(Math.max(-1, dot)).toFixed(2) }));
    }
    if (bridge || (world.rFlags[r] & 8)) for (const t of [0.1, 0.5, 0.9]) {
      const x = world.rPts[(p - 1) * 2] + (world.rPts[p * 2] - world.rPts[(p - 1) * 2]) * t;
      const z = world.rPts[(p - 1) * 2 + 1] + (world.rPts[p * 2 + 1] - world.rPts[(p - 1) * 2 + 1]) * t;
      const y = net.deckAt(r, k - 1, t, x, z);
      const actual = net.surface(x, z, y, 0.15);
      report.elevatedSamples++;
      if (actual.road < 0 || Math.abs(actual.y - y - 0.02) > 0.16) report.heightErrors.push(description(k, { t, expected: +y.toFixed(3), actual: +actual.y.toFixed(3), selectedRoad: actual.road }));
    }
  }
}
const summary = { ...report };
for (const field of ['heightErrors', 'grades', 'kinks', 'disconnected', 'hairpins']) {
  summary[field] = { count: report[field].length, examples: report[field].slice(0, 12) };
}
console.log(JSON.stringify(summary, null, 2));
assert.equal(report.heightErrors.length, 0, 'all elevated road samples match the driving surface');
assert.equal(report.grades.length, 0, 'all bridge and tunnel segments stay below 10.1% grade');
assert.equal(report.kinks.length, 0, 'all interior bridge samples have continuous slopes');
assert.equal(report.hairpins.length, 0, 'isolated sharp service-road turns are rounded, not extruded sideways');
for (const key of tunnelEnds) {
  const heights = roadEnds.get(key).map(p => net.y[p]);
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.001, `tunnel portal ${key} meets its connecting roads without a height step`);
}
let sharedBridgeEnds = 0;
for (const ends of bridgeEnds.values()) if (ends.length > 1) {
  const heights = ends.map(p => net.y[p]);
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.001, 'all shared bridge endpoints join at one height, including changing layer tags');
  sharedBridgeEnds++;
}
let laneJoins = 0, dashedJoins = 0;
for (const [node, [a, , , b]] of net.twoWayNode) {
  const endpoint = (r) => {
    const s = world.rStart[r], last = s + world.rN[r] - 1;
    const key = (p) => (Math.round(world.rPts[p * 2] * 10) + 100000) * 400000 + Math.round(world.rPts[p * 2 + 1] * 10) + 200000;
    return key(s) === node ? s : last;
  };
  const pa = endpoint(a), pb = endpoint(b);
  for (const field of ['pointHalf', 'pointLanes', 'pointTravel']) {
    assert.ok(Math.abs(net[field][pa] - net[field][pb]) < 0.05, `${field} matches through join ${a}/${b}`);
  }
  laneJoins++;
  const dashed = (r) => {
    const layout = laneLayout(world.rCls[r], world.rFlags[r], world.rLanes[r], net.width[r]);
    return world.rCls[r] <= 6 && ((world.rFlags[r] & 1) ? layout.count >= 2 : Math.floor(layout.count / 2) >= 2);
  };
  if (dashed(a) && dashed(b)) {
    const phase = ((net.markArc[pa] - net.markArc[pb]) % 12 + 12) % 12;
    assert.ok(Math.min(phase, 12 - phase) < 0.05, `dashed lane markings keep phase through join ${a}/${b}`);
    dashedJoins++;
  }
}
console.log(JSON.stringify({ sharedBridgeEnds, laneJoins, dashedJoins, unmatchedEndsRequireSourceReview: report.disconnected.length }));
if (process.argv.includes('--geometry')) {
  let chunks = 0, vertices = 0, barriers = 0;
  for (const key of net.segsByChunk.keys()) {
    const cx = key % 64, cz = Math.floor(key / 64);
    const out = finish(buildRoadChunk(net, cx, cz, true));
    for (const buf of [out.road, out.marks, out.curbs, out.struct]) {
      vertices += buf.n;
      for (const value of buf.pos) assert.ok(Number.isFinite(value), `finite geometry in chunk ${cx},${cz}`);
      for (const index of buf.idx) assert.ok(index >= 0 && index < buf.n, `valid triangle index in chunk ${cx},${cz}`);
    }
    for (let i = 0; i < out.barriers.length; i += 10) {
      assert.ok(out.barriers[i + 3] >= out.barriers[i + 2], 'barrier top is above deck');
      assert.ok(out.barriers[i + 7] >= out.barriers[i + 6], 'barrier end is above deck');
      assert.ok(out.barriers[i + 3] - out.barriers[i + 2] >= 0.7, 'bridge barrier has at least 0.7 m of height');
      assert.ok(out.barriers[i + 7] - out.barriers[i + 6] >= 0.7, 'bridge barrier remains full height along its span');
    }
    chunks++; barriers += out.barriers.length / 10;
  }
  assert.ok(barriers > 0, 'generated bridge network includes safety barriers');
  console.log(JSON.stringify({ chunks, vertices, bridgeBarriers: barriers, invalidVertices: 0, invalidTriangles: 0 }));
}
