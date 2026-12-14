import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RoadNet, buildRoadChunk, carriageWidth, laneLayout, loadWorld, demAt, landAt, footprintHasWaterOverlap, buildNear, buildFar, BldgBuf, Collision, chunkCoord, chunkKey, WX0, WZ0, finish, PhysicsEngine, SIDEWALK } from './road-network.mjs';
const close = (a, b, message) => assert.ok(Math.abs(a - b) < 0.001, `${message}: ${a} vs ${b}`);

assert.equal(laneLayout(3, 1, 4, carriageWidth(3, 1, 4, 0)).parking, false, 'four travel lanes cannot also contain two parking lanes');
assert.equal(laneLayout(3, 1, 4, 15.6).count, 4);
assert.ok(laneLayout(3, 1, 4, 15.6).travel / 4 >= 3, 'avenue travel lanes remain full width');
assert.ok(carriageWidth(6, 1, 4, 0) > carriageWidth(6, 1, 1, 0), 'local streets respect lane tags');
assert.ok(carriageWidth(1, 1, 1, 0) < 5, 'single-lane ramps are not highway-wide');
assert.equal(laneLayout(3, 1, 12, 6).count, 1, 'bad lane tags cannot make impossibly narrow lanes');

function fixture(ways) {
  const pts = [], starts = [], sizes = [];
  for (const way of ways) { starts.push(pts.length / 2); sizes.push(way.pts.length / 2); pts.push(...way.pts); }
  return {
    nR: ways.length, rStart: new Uint32Array(starts), rN: new Uint16Array(sizes), rPts: new Float32Array(pts),
    rCls: new Uint8Array(ways.map(w => w.cls ?? 0)), rFlags: new Uint8Array(ways.map(w => w.flags ?? 1)),
    rLayer: new Int8Array(ways.map(w => w.layer ?? 0)), rLanes: new Uint8Array(ways.map(w => w.lanes ?? 2)),
    rName: new Uint16Array(ways.length), rWidthTag: new Float32Array(ways.length), names: [],
    dem: { x0: -32, z0: -32, nx: 4, nz: 4, cell: 128, h: new Float32Array(16).fill(3) },
    mx0: -32, mz0: -32, mnx: 4, mnz: 4, mcell: 128, mask: new Uint8Array(16).fill(1),
    coastGrid: new Map(), parks: [],
  };
}

const connected = new RoadNet(fixture([
  { pts: [0, 0, 30, 0, 60, 0], lanes: 3 },
  { pts: [60, 0, 90, 0, 120, 10], lanes: 2, flags: 5, layer: 1 },
]));
const joinA = connected.w.rStart[0] + connected.w.rN[0] - 1, joinB = connected.w.rStart[1];
close(connected.pointHalf[joinA], connected.pointHalf[joinB], 'surface/bridge continuation has no abrupt width step');
close(connected.pointLanes[joinA], connected.pointLanes[joinB], 'extra lane tapers into continuing lane count');
close(connected.pointTravel[joinA], connected.pointTravel[joinB], 'lane positions share one travel width at a join');
assert.ok(connected.pointHalf[0] > connected.pointHalf[joinA], 'approach width tapers before the join');
assert.equal(connected.twoWayNode.size, 1, 'bridge transitions participate in ribbon joins');
close(connected.halfAt(0, connected.w.rN[0] - 2, 1), connected.halfAt(1, 0, 0), 'physics sees the same continuous width');

const wrongWay = new RoadNet(fixture([
  { pts: [0, 0, 60, 0] }, { pts: [120, 0, 60, 0] },
]));
assert.equal(wrongWay.twoWayNode.size, 0, 'opposing one-way roads are not treated as a through lane');
const overpass = new RoadNet(fixture([
  { pts: [0, 0, 60, 0] }, { pts: [30, -30, 30, 30], flags: 5, layer: 1 },
]));
assert.equal(overpass.twoWayNode.size, 0, 'grade-separated crossings are not joined');
const sharedGradeNode = new RoadNet(fixture([
  { pts: [0, 0, 30, 0, 60, 0], cls: 3 },
  { pts: [30, -30, 30, 0, 30, 30], cls: 3, layer: 1 },
]));
assert.equal([...sharedGradeNode.junctions.values()][0]?.isMerge, true,
  'a nonzero-layer arm passing through a shared node does not create an at-grade intersection');

// A nearby deck 12 m above the DEM is not sidewalk ground, even if an incomplete source tag
// omitted bridge=*. Preserve legitimate at-grade and cut-road frontage.
const frontage = new RoadNet(fixture([{ pts: [0, 0, 60, 0], cls: 3 }]));
assert.equal(frontage.groundRoadY(30, 8), 3, 'surface sidewalk stays on the local ground');
frontage.y.fill(15); frontage.grade.fill(0);
assert.equal(frontage.groundRoadY(30, 8), 3, 'an untagged deck 12 m above terrain cannot lift adjacent sidewalk terrain');
// Inspect the emitted curb/slab mesh itself: its walkable top must remain on the owning road
// deck even when the fallback terrain is 12 m lower. This guards against a terrain vote
// accidentally flattening the actual sidewalk prism.
const frontageMesh = finish(buildRoadChunk(frontage, ...chunkCoord(30, 0), true)).curbs;
const sidewalkTopYs = [];
for (let v = 0; v < frontageMesh.n; v++) {
  const p = v * 3;
  const isSidewalkTop = Math.abs(frontageMesh.nrm[p + 1] - 1) < 1e-6
    && Math.abs(frontageMesh.col[p] - 0.50) < 1e-6
    && Math.abs(frontageMesh.col[p + 1] - 0.62) < 1e-6
    && Math.abs(frontageMesh.col[p + 2] - 0.47) < 1e-6;
  if (isSidewalkTop) sidewalkTopYs.push(frontageMesh.pos[p + 1]);
}
assert.ok(sidewalkTopYs.length > 0, 'near road chunk emits walkable sidewalk-slab top vertices');
for (const y of sidewalkTopYs) close(y, 15 + SIDEWALK + 0.03, 'sidewalk slab top follows its own raised road deck');
frontage.y.fill(-12); frontage.grade.fill(0);
assert.equal(frontage.groundRoadY(30, 8), 3, 'a deep-cut untagged street cannot pull nearby sidewalk terrain below the DEM');
frontage.y.fill(-2); frontage.grade.fill(0);
assert.equal(frontage.groundRoadY(30, 8), -2, 'a genuine shallow below-grade street still shapes its sidewalk');

// Segment density inside a way must not give that one road extra influence over terrain.
const densePoints = Array.from({ length: 21 }, (_, i) => [i * 3, 0]).flat();
const compactRoads = new RoadNet(fixture([
  { pts: [0, 0, 60, 0], cls: 3 }, { pts: [0, 16, 60, 16], cls: 3 },
]));
compactRoads.y.set([0, 0, 3, 3]); compactRoads.grade.fill(0);
const denseRoads = new RoadNet(fixture([
  { pts: densePoints, cls: 3 }, { pts: [0, 16, 60, 16], cls: 3 },
]));
denseRoads.y.fill(0);
denseRoads.y[denseRoads.w.rStart[1]] = 3;
denseRoads.y[denseRoads.w.rStart[1] + 1] = 3;
denseRoads.grade.fill(0);
close(denseRoads.groundRoadY(30, 8), compactRoads.groundRoadY(30, 8), 'ground blend is invariant to extra collinear road segments');

const positiveLayer = new RoadNet(fixture([{ pts: [0, 0, 60, 0], cls: 3, flags: 1, layer: 1 }]));
positiveLayer.y.fill(15); positiveLayer.grade.fill(0);
assert.equal(positiveLayer.groundRoadY(30, 0), 3, 'positive-layer streets do not become terrain sources when bridge tags are missing');

const layerChange = new RoadNet(fixture([
  { pts: [0, 0, 30, 0, 60, 0], flags: 5, layer: 1 },
  { pts: [60, 0, 90, 0, 120, 0], flags: 5, layer: 2 },
]));
const layerA = layerChange.w.rN[0] - 1, layerB = layerChange.w.rStart[1];
close(layerChange.y[layerA], layerChange.y[layerB], 'shared bridge ramp ends remain connected across layer changes');
close(layerChange.grade[layerA], layerChange.grade[layerB], 'shared ramp ends have matching slopes');
for (const t of [0.01, 0.5, 0.99]) assert.ok(Number.isFinite(layerChange.deckAt(0, 0, t, 0, 0)), 'smooth profile is finite');
const stacked = new RoadNet(fixture([
  { pts: [0, 0, 30, 0, 60, 0], flags: 5, layer: 1 },
  { pts: [0, 0, 30, 0, 60, 0], flags: 5, layer: 2 },
]));
for (let k = 0; k < stacked.w.rN[0]; k++) stacked.y[k] = 10;
for (let k = stacked.w.rStart[1]; k < stacked.y.length; k++) stacked.y[k] = 11.5;
stacked.grade.fill(0);
close(stacked.surface(30, 0, 10).y, 10.022, 'surface query stays on the nearest deck rather than snapping upward');
close(stacked.surface(30, 0, 11.5).y, 11.522, 'upper deck remains independently driveable');
const queries = [];
const physicsProbe = {
  evaluateSurfaceBeneath(x, y, z) {
    queries.push(y);
    return { height: y > 10.8 ? 11.5 : 10, type: 'BRIDGE', ceilingY: null };
  },
};
const plane = PhysicsEngine.prototype.sampleChassisGroundPlane.call(physicsProbe, 30, 10, 0, 0);
assert.equal(plane.centerHeight, 10);
assert.ok(queries.slice(1).every(y => y === 10), 'wheel queries use the center deck as the height reference');
const areaOutline = fixture([{ cls: 7, flags: 0, lanes: 0, pts: [0, 0, 60, 0, 60, 2, 0, 2, 0, 0] }]);
new RoadNet(areaOutline);
assert.equal(areaOutline.rCls[0], 8, 'narrow closed area outline is not turned into a drivable sideways road');

const corner = new RoadNet(fixture([{ pts: [0, 0, 30, 0, 60, 15] }]));
const cornerOut = finish(buildRoadChunk(corner, ...chunkCoord(30, 0), true));
assert.ok(cornerOut.marks.n > 0, 'curved highway has painted lane and edge markings');
assert.equal(cornerOut.barriers.length, 0, 'surface highways have no concrete barriers');
assert.equal(cornerOut.curbs.n, 0, 'surface highway barriers are replaced by lines, not sidewalk slabs');
const bridgeCorner = new RoadNet(fixture([{ pts: [0, 0, 30, 0, 60, 15], flags: 5, layer: 1 }]));
assert.ok(finish(buildRoadChunk(bridgeCorner, ...chunkCoord(30, 0), true)).barriers.length > 0, 'bridges retain safety barriers');
for (const value of [...cornerOut.road.pos, ...cornerOut.marks.pos, ...cornerOut.barriers]) assert.ok(Number.isFinite(value), 'geometry is finite');

const world = await loadWorld(() => {});
const net = new RoadNet(world);

// Waterfront footprints that materially extend over the water mask are hidden from both
// rendering and building collision proxies by the World constructor. Keep a tiny shoreline
// footprint whose coarse samples are ambiguous instead of deleting it on one water cell.
for (const id of [2946, 3529, 37947]) {
  assert.equal(footprintHasWaterOverlap(world, id), true, `water-overlapping building ${id} is filtered`);
}
assert.equal(footprintHasWaterOverlap(world, 43930), false, 'a small coast-adjacent land footprint survives coarse-mask noise');
const filteredBuilding = 2946;
const emptyRoofProps = { box: [], tank: [], mast: [], dish: [] };
const nearBuildingBuffer = new BldgBuf();
const farBuildingBuffer = new BldgBuf();
buildNear(world, filteredBuilding, nearBuildingBuffer, emptyRoofProps, { hidden: true });
buildFar(world, filteredBuilding, farBuildingBuffer, { hidden: true });
assert.equal(nearBuildingBuffer.n, 0, 'a water-overlapping footprint emits no near-LOD building geometry');
assert.equal(farBuildingBuffer.n, 0, 'a water-overlapping footprint emits no far-LOD building geometry');
const filteredCollision = new Collision(world, new Map([[filteredBuilding, { hidden: true }]]));
assert.equal(filteredCollision.polys[filteredBuilding].length, 0,
  'a water-overlapping footprint has no building collision proxy');

// The reported coordinate frame is provisional. Exercise the decoded candidate crossing and
// its nearby feeder fork by geometry; do not infer geographic street names from this projection.
const nearestJunction = (x, z) => [...net.junctions.values()]
  .map((J) => ({ J, d: Math.hypot(J.x - x, J.z - z) }))
  .sort((a, b) => a.d - b.d)[0];
const candidateSurfaceCrossing = nearestJunction(891.6, 1323.8);
assert.ok(candidateSurfaceCrossing.d < 0.5, 'candidate crossing maps to the decoded source node');
assert.ok(candidateSurfaceCrossing.J.minCls <= 1, 'candidate includes a connected class 0/1 highway-link arm');
assert.equal(candidateSurfaceCrossing.J.isMerge, false, 'at-grade street crossing is not downgraded by the class 0/1 link');
assert.ok(candidateSurfaceCrossing.J.ends.every((e) => world.rLayer[e.way] === 0
  && (world.rFlags[e.way] & 12) === 0), 'candidate arms are at grade, not a bridge/tunnel crossing');
const feederFork = nearestJunction(911.6, 1328.6);
assert.ok(feederFork.d < 0.5, 'nearby feeder fork maps to the decoded source node');
assert.ok(feederFork.J.ends.every((e) => world.rCls[e.way] <= 1), 'the feeder fork contains only class 0/1 arms');
assert.equal(feederFork.J.isMerge, true, 'a non-crossing class 0/1 feeder split remains a merge');
const isAtGradeStreetArm = (J, e) => world.rCls[e.way] >= 2 && world.rCls[e.way] <= 6
  && (world.rFlags[e.way] & 12) === 0 && world.rLayer[e.way] === 0
  && Math.abs(net.y[world.rStart[e.way] + e.k] - demAt(world, J.x, J.z)) < 2.4;
let surfaceCrossings = 0;
for (const J of net.junctions.values()) {
  const streets = J.ends.filter((e) => isAtGradeStreetArm(J, e));
  const crosses = streets.some((a, i) => streets.slice(i + 1).some((b) =>
    Math.abs(a.dx * b.dz - a.dz * b.dx) >= 0.65));
  if (!crosses) continue;
  surfaceCrossings++;
  assert.equal(J.isMerge, false, `at-grade surface crossing at ${J.x.toFixed(1)},${J.z.toFixed(1)} remains an intersection`);
}
assert.ok(surfaceCrossings > 500, 'citywide pass classifies at-grade surface crossings, not just one hotspot');
for (const [x, z] of [[3882.8, -8020.9], [3894.8, -8013.9], [3562.9, -9812.8]]) {
  const q = net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + Math.floor(z / 24) + 1000);
  assert.ok(q?.length, `ground query grid covers ${x},${z}`);
  let lastRoad = -1;
  for (const pk of q) {
    const road = Math.floor(pk / 65536);
    assert.ok(road >= lastRoad, 'query-grid segments stay grouped by way for per-way coverage');
    lastRoad = road;
  }
}

// Regression profile at a representative northern-Manhattan cut/deck transition. This is a
// known model hotspot, not a claim that it matches the user's screenshot coordinates.
const cutProbe = { x: 4462.13, z: -11644.26 };
assert.ok(Math.abs(net.groundRoadY(cutProbe.x, cutProbe.z) - demAt(world, cutProbe.x, cutProbe.z)) < 2,
  'a deep nearby road cannot carve a multi-metre false valley into the terrain');
let maxHalfMetreStep = 0;
for (let i = 1; i <= 48; i++) {
  const z = cutProbe.z + i * 0.5;
  maxHalfMetreStep = Math.max(maxHalfMetreStep,
    Math.abs(net.groundRoadY(cutProbe.x, z) - net.groundRoadY(cutProbe.x, z - 0.5)));
}
assert.ok(maxHalfMetreStep < 0.45,
  `northern-Manhattan ground profile stays continuous across road/DEM blending (${maxHalfMetreStep.toFixed(3)} m per 0.5 m)`);

// The near terrain renderer samples the ground model on a 4 m lattice, then linearly
// interpolates its (a,c,b)/(b,c,d) triangles. Mirror that interpolation at the validated
// West 155th/Riverside hotspots so source changes cannot reintroduce large mesh/query gaps.
function nearTerrainHeight(x, z) {
  const step = 4;
  const x0 = WX0 + Math.floor((x - WX0) / step) * step;
  const z0 = WZ0 + Math.floor((z - WZ0) / step) * step;
  const fx = (x - x0) / step, fz = (z - z0) / step;
  const h = (i, j) => {
    const gx = x0 + i * step, gz = z0 + j * step;
    return landAt(world, gx, gz) ? net.groundRoadY(gx, gz) + SIDEWALK : -4;
  };
  const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1);
  return fx + fz <= 1
    ? (1 - fx - fz) * a + fx * b + fz * c
    : (1 - fz) * b + (1 - fx) * c + (fx + fz - 1) * d;
}
for (const { name, x, z, maxError } of [
  { name: 'West 155th band', x: 3882.8, z: -8020.9, maxError: 0.25 },
  { name: 'West 155th stacked-deck transition', x: 3894.8, z: -8013.9, maxError: 0.5 },
  { name: 'Riverside Drive approach', x: 3562.9, z: -9812.8, maxError: 1.25 },
]) {
  assert.ok(landAt(world, x, z), `${name} diagnostic coordinate is rendered land`);
  const meshY = nearTerrainHeight(x, z);
  const queryY = net.groundRoadY(x, z) + SIDEWALK;
  assert.ok(Math.abs(meshY - queryY) < maxError,
    `${name} near terrain triangulation tracks the production ground-height query (${meshY.toFixed(3)} vs ${queryY.toFixed(3)} m)`);
}

const chunks = new Map();
function chunkAt(x, z) {
  const [cx, cz] = chunkCoord(x, z), key = chunkKey(cx, cz);
  if (!chunks.has(key)) chunks.set(key, finish(buildRoadChunk(net, cx, cz, true)));
  return chunks.get(key);
}
const feederChunk = chunkAt(feederFork.J.x, feederFork.J.z);
let laneMarksInsideFork = 0;
for (let v = 0; v < feederChunk.marks.n; v++) {
  const p = v * 3;
  if (Math.hypot(feederChunk.marks.pos[p] - feederFork.J.x,
    feederChunk.marks.pos[p + 2] - feederFork.J.z) < 1.0) laneMarksInsideFork++;
}
assert.equal(laneMarksInsideFork, 0, 'lane stripes stop outside the shared merge/fork core instead of crossing unpredictably');
function barriersAt(x, z, y) {
  let count = 0;
  const [cx, cz] = chunkCoord(x, z);
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const a = chunks.get(chunkKey(cx + ox, cz + oz))?.barriers ?? [];
    for (let i = 0; i < a.length; i += 10) {
      const dx = a[i + 4] - a[i], dz = a[i + 5] - a[i + 1];
      const t = Math.max(0, Math.min(1, ((x - a[i]) * dx + (z - a[i + 1]) * dz) / (dx * dx + dz * dz)));
      const bottom = a[i + 2] + (a[i + 6] - a[i + 2]) * t, top = a[i + 3] + (a[i + 7] - a[i + 3]) * t;
      if (y + 1.18 < bottom - 0.35 || y + 0.05 > top + 0.06) continue;
      if (Math.hypot(x - a[i] - dx * t, z - a[i + 1] - dz * t) < 1.06) count++;
    }
  }
  return count;
}
for (const [x, z] of [[1254, 1128], [1245, 1149], [1005, 1323], [1275, 1387], [1051, 2088], [1080, 2012], [893, 2396], [1065, 3062], [802, 4818]]) {
  chunkAt(x, z);
  const s = net.surface(x, z, 800);
  assert.ok(s.road >= 0, `reported coordinate ${x},${z} remains drivable`);
  if (!(world.rFlags[s.road] & 4)) assert.equal(barriersAt(x, z, s.y), 0, `no concrete barrier traps the car at ${x},${z}`);
}
let clearSamples = 0;
for (const r of [5483, 6145, 6440, 6131, 7195, 5405, 6471, 5394]) {
  const s = world.rStart[r];
  for (let i = 0; i < world.rN[r] - 1; i++) {
    const x = (world.rPts[(s + i) * 2] + world.rPts[(s + i + 1) * 2]) / 2;
    const z = (world.rPts[(s + i) * 2 + 1] + world.rPts[(s + i + 1) * 2 + 1]) / 2;
    chunkAt(x, z);
    const y = world.rFlags[r] & 12 ? (net.y[s + i] + net.y[s + i + 1]) / 2 : demAt(world, x, z);
    assert.equal(barriersAt(x, z, y), 0, `route ${r} segment ${i} has no barrier across its driving line`);
    clearSamples++;
  }
}

// Audit every named perimeter-highway continuation, not just the reported block.
let ringJoins = 0;
for (const tw of net.twoWayNode.values()) {
  const [a, , , b] = tw;
  const name = world.names[world.rName[a] - 1] ?? '';
  if (world.rCls[a] !== 0 || world.rCls[b] !== 0 || !/FDR Drive|West Side Highway|Henry Hudson Parkway|Harlem River Drive/.test(name)) continue;
  const sa = world.rStart[a], sb = world.rStart[b];
  for (const ia of [sa, sa + world.rN[a] - 1]) for (const ib of [sb, sb + world.rN[b] - 1]) {
    if (Math.hypot(world.rPts[ia * 2] - world.rPts[ib * 2], world.rPts[ia * 2 + 1] - world.rPts[ib * 2 + 1]) > 0.1) continue;
    close(net.pointHalf[ia], net.pointHalf[ib], `${name} continuous carriageway width`);
    close(net.pointLanes[ia], net.pointLanes[ib], `${name} continuing lanes`);
    close(net.markArc[ia], net.markArc[ib], `${name} continuous dash phase`);
    ringJoins++;
  }
}
assert.ok(ringJoins > 100, 'audit covers the perimeter network');

// Opposing West Side decks used to overlap, hiding the median and painting through lanes.
const west = 9945, opposite = 9967, wp = world.rStart[west] + (world.rN[west] >> 1);
const wx = world.rPts[wp * 2], wz = world.rPts[wp * 2 + 1];
let separation = Infinity;
for (let i = 0; i < world.rN[opposite] - 1; i++) {
  const s = world.rStart[opposite] + i, ax = world.rPts[s * 2], az = world.rPts[s * 2 + 1];
  const dx = world.rPts[(s + 1) * 2] - ax, dz = world.rPts[(s + 1) * 2 + 1] - az;
  const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz)));
  separation = Math.min(separation, Math.hypot(wx - ax - t * dx, wz - az - t * dz));
}
assert.ok(net.half[west] + net.half[opposite] < separation, 'opposing West Side carriageways leave room for a median');
for (const r of [6, 7, 72]) {
  const s = world.rStart[r], end = s + world.rN[r] - 1;
  assert.equal(landAt(world, world.rPts[s * 2], world.rPts[s * 2 + 1]), false,
    `Brooklyn–Battery tunnel ${r} has no land portal at its first water endpoint`);
  assert.equal(landAt(world, world.rPts[end * 2], world.rPts[end * 2 + 1]), false,
    `Brooklyn–Battery tunnel ${r} has no land portal at its second water endpoint`);
  assert.equal(net.tunnelDrivable[r], 0, `water-only Brooklyn–Battery bore ${r} stays unreachable`);
}
for (const r of [10914, 10918]) assert.equal(net.tunnelDrivable[r], 0,
  `buried 79th Street Transverse segment ${r} without a vehicle portal stays unreachable`);

// The Queens–Midtown tunnel mouth is separately digitized from its nearby 1st Avenue
// surface carriageways. Confirm the real-world, width-snapped portals are reachable and
// their first 80 m remain one continuous ramp rather than dropping to the buried bore.
for (const r of [5361, 6144, 7007, 7010]) {
  const s = world.rStart[r], n = world.rN[r], end = s + n - 1;
  const portalAtStart = landAt(world, world.rPts[s * 2], world.rPts[s * 2 + 1]);
  const portalPoint = portalAtStart ? s : landAt(world, world.rPts[end * 2], world.rPts[end * 2 + 1]) ? end : -1;
  assert.notEqual(portalPoint, -1, `Queens–Midtown tunnel ${r} has a land-side portal`);
  assert.equal(net.tunnelDrivable[r], 1, `Queens–Midtown tunnel ${r} connects to its nearby 1st Avenue approach`);
  close(net.tunnelDepth[portalPoint], 0, `Queens–Midtown tunnel ${r} starts flush with its surface portal`);
  const atOffset = (distance) => {
    const target = (portalPoint === s ? 0 : net.arc[end]) + (portalPoint === s ? distance : -distance);
    let seg = 0;
    while (seg < n - 2 && net.arc[s + seg + 1] < target) seg++;
    const span = net.arc[s + seg + 1] - net.arc[s + seg];
    const t = span > 1e-6 ? Math.max(0, Math.min(1, (target - net.arc[s + seg]) / span)) : 0;
    const x = world.rPts[(s + seg) * 2] * (1 - t) + world.rPts[(s + seg + 1) * 2] * t;
    const z = world.rPts[(s + seg) * 2 + 1] * (1 - t) + world.rPts[(s + seg + 1) * 2 + 1] * t;
    return { x, z };
  };
  const portal = atOffset(0);
  const portalSurface = net.surface(portal.x, portal.z, net.y[portalPoint] + 0.022, 2.2, 2.2);
  assert.equal(portalSurface.road, r, `Queens–Midtown tunnel ${r} can be entered directly from its land portal`);
  let rampY = portalSurface.y;
  for (let distance = 10; distance <= 80; distance += 10) {
    const { x, z } = atOffset(distance);
    const next = net.surface(x, z, rampY, 2.2, 2.2);
    assert.equal(next.road, r, `Queens–Midtown tunnel ${r} stays selectable at ${distance} m into its ramp`);
    assert.ok(Math.abs(next.y - rampY) < 1.3,
      `Queens–Midtown tunnel ${r} has no sudden drop at ${distance} m into its ramp`);
    rampY = next.y;
  }
}

for (const name of ['FDR Drive', 'Queens–Midtown Tunnel']) {
  let deep = 0;
  for (let r = 0; r < world.nR; r++) {
    if (!(world.rFlags[r] & 8) || world.names[world.rName[r] - 1] !== name) continue;
    const s = world.rStart[r], n = world.rN[r];
    for (let i = 0; i < n; i++) if (net.tunnelDepth[s + i] >= 6) deep++;
    if (net.arc[s + n - 1] > 120) assert.ok(net.tunnelDepth.slice(s, s + n).some(d => d >= 6), `${name} has a proper underground bore, not one continuous portal ramp`);
  }
  assert.ok(deep > 0, `${name} tunnel has below-ground samples`);
}

const tunnel = new RoadNet(fixture([{ pts: [0, 0, 30, 0, 60, 0], flags: 9, layer: -1 }]));
const tunnelOut = finish(buildRoadChunk(tunnel, ...chunkCoord(30, 0), true));
assert.equal(tunnelOut.barriers.length, 0, 'bored tunnels do not add above-ground barrier colliders');
for (let i = 1; i < tunnelOut.struct.pos.length; i += 3) assert.ok(tunnelOut.struct.pos[i] < demAt(tunnel.w, 30, 0), 'tunnel walls and ceiling stay below street level');

const unconnectedTunnel = new RoadNet(fixture([
  { pts: [20, 50, 80, 50, 140, 50], cls: 1, flags: 9, layer: -1 },
]));
assert.equal(unconnectedTunnel.tunnelDrivable[0], 0, 'a tunnel without a land-based at-grade portal is not driveable');
assert.equal(unconnectedTunnel.surface(80, 50, 3.22).road, -1,
  'a car at street height cannot snap down to an unconnected hidden tunnel');
const unconnectedDepthPoint = unconnectedTunnel.w.rStart[0] + (unconnectedTunnel.w.rN[0] >> 1);
const unconnectedDeckY = unconnectedTunnel.y[unconnectedDepthPoint] + 0.022;
assert.equal(unconnectedTunnel.surface(80, 50, unconnectedDeckY).road, -1,
  'an unconnected buried bore stays non-drivable even when queried at its underground height');

const pedestrianOnlyTunnel = new RoadNet(fixture([
  { pts: [20, 100, 80, 100], cls: 8, flags: 0, lanes: 0 },
  { pts: [80, 100, 140, 100], cls: 1, flags: 9, layer: -1 },
]));
assert.equal(pedestrianOnlyTunnel.tunnelDrivable[1], 0,
  'a sidewalk connection does not count as a vehicle tunnel portal');
const nearbyPortal = new RoadNet(fixture([
  { pts: [0, 250, 40, 250], cls: 3, flags: 1 },
  { pts: [45, 250, 130, 250], cls: 1, flags: 9, layer: -1 },
]));
assert.equal(nearbyPortal.tunnelDrivable[1], 1,
  'a land tunnel mouth within the joined vehicle-road width connects despite separately digitized centerlines');
close(nearbyPortal.tunnelDepth[nearbyPortal.w.rStart[1]], 0,
  'a snapped land portal starts its tunnel ramp at the land-based road surface');
const distantPortal = new RoadNet(fixture([
  { pts: [0, 300, 40, 300], cls: 3, flags: 1 },
  { pts: [60, 300, 130, 300], cls: 1, flags: 9, layer: -1 },
]));
assert.equal(distantPortal.tunnelDrivable[1], 0, 'a nearby but physically disconnected street is not a tunnel portal');
const waterPortalFixture = fixture([
  { pts: [0, 350, 40, 350], cls: 3, flags: 1 },
  { pts: [40, 350, 130, 350], cls: 1, flags: 9, layer: -1 },
]);
waterPortalFixture.mask.fill(0);
assert.equal(new RoadNet(waterPortalFixture).tunnelDrivable[1], 0,
  'an exact road connection over water is not a land-based portal');
const bridgePortal = new RoadNet(fixture([
  { pts: [0, 400, 40, 400], cls: 3, flags: 5, layer: 1 },
  { pts: [40, 400, 130, 400], cls: 1, flags: 9, layer: -1 },
]));
assert.equal(bridgePortal.tunnelDrivable[1], 0, 'a bridge deck does not qualify as a ground-level tunnel portal');
const gradeSeparatedTunnels = new RoadNet(fixture([
  { pts: [0, 200, 40, 200], cls: 3, flags: 1 },
  { pts: [40, 200, 100, 200], cls: 1, flags: 9, layer: -1 },
  { pts: [100, 200, 160, 200], cls: 1, flags: 9, layer: -2 },
]));
assert.equal(gradeSeparatedTunnels.tunnelDrivable[1], 1, 'the portal-connected tunnel layer stays driveable');
assert.equal(gradeSeparatedTunnels.tunnelDrivable[2], 0,
  'a crossing tunnel on another layer is not mistaken for a portal-connected continuation');

const portalTunnel = new RoadNet(fixture([
  { pts: [0, 150, 40, 150], cls: 3, flags: 1 },
  { pts: [40, 150, 220, 150], cls: 1, flags: 9, layer: -1 },
  { pts: [220, 150, 260, 150], cls: 3, flags: 1 },
]));
assert.equal(portalTunnel.tunnelDrivable[1], 1, 'a tunnel connected to surface roads at both ends is driveable');
const portalStart = portalTunnel.w.rStart[1], portalN = portalTunnel.w.rN[1];
close(portalTunnel.tunnelDepth[portalStart], 0, 'tunnel begins flush at a visible street-level portal');
close(portalTunnel.tunnelDepth[portalStart + portalN - 1], 0, 'tunnel ends flush at its second visible street-level portal');
assert.ok(portalTunnel.tunnelDepth[portalStart + (portalN >> 1)] > 5.5,
  'connected tunnel ways deepen smoothly into a covered bore between portals');
let rampY = portalTunnel.surface(40, 150, 3.22).y;
for (let x = 44; x <= 220; x += 4) {
  const next = portalTunnel.surface(x, 150, rampY);
  assert.ok(next.road >= 0, `visible tunnel ramp remains connected at x=${x}`);
  assert.ok(Math.abs(next.y - rampY) < 1.15, `portal grade has no hidden vertical step at x=${x}`);
  rampY = next.y;
}
assert.equal(portalTunnel.surface(130, 150, 3.22).road, -1,
  'a surface-height query cannot drop onto the deep middle of an accessible tunnel');
const deepTunnelSurface = portalTunnel.surface(130, 150, -3.18);
assert.equal(deepTunnelSurface.road, 1, 'the bore is still driveable from within the tunnel');
const boreCeiling = portalTunnel.tunnelCeilingAt(deepTunnelSurface.road, deepTunnelSurface.seg,
  deepTunnelSurface.t, 130, 150);
assert.ok(boreCeiling !== null && boreCeiling > deepTunnelSurface.y + 3.5,
  'deep tunnel surface reports its physical bore ceiling');
const rampSurface = portalTunnel.surface(80, 150, 0.1);
assert.equal(portalTunnel.tunnelCeilingAt(rampSurface.road, rampSurface.seg, rampSurface.t, 80, 150), null,
  'open portal ramps do not receive a premature tunnel roof');
const portalChunk = finish(buildRoadChunk(portalTunnel, ...chunkCoord(130, 150), true));
const portalChunkOrigin = (x, z) => {
  const [cx, cz] = chunkCoord(x, z);
  return [WX0 + cx * 512, -14336 + cz * 512];
};
const maskAt = (x, z) => {
  const [x0, z0] = portalChunkOrigin(x, z);
  const u = Math.floor((x - x0) / 512 * portalChunk.maskRes);
  const v = Math.floor((z - z0) / 512 * portalChunk.maskRes);
  return portalChunk.mask[v * portalChunk.maskRes + u];
};
assert.equal(maskAt(80, 150), 255, 'the descending portal road is visibly cut out of the terrain');
assert.equal(maskAt(130, 150), 0, 'terrain stays intact over the deep covered bore');

// The chase camera must remain behind the car inside a bore instead of being pushed above
// terrain or snapped to the top of a building footprint.
function cameraProbe(surfaceType, carY) {
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1000);
  let insideCalls = 0, roofCalls = 0;
  const probe = {
    debugCamera: false, forwardSpeed: 0, wingCameraHighlightTimer: 0, wingProgress: 0,
    mode: 'DRIVING', isSinking: false, isGrounded: true, currentSurfaceType: surfaceType,
    explosionTimer: 0, heading: 0, pitch: 0,
    position: new THREE.Vector3(0, carY, 0), camPosition: new THREE.Vector3(),
    camLookTarget: new THREE.Vector3(), camRoll: 0, cameraShake: 0, camera,
    world: {
      groundAt: () => ({ height: 0, type: 'ROAD', ceilingY: null }),
      inside: () => { insideCalls++; return true; },
      roofAt: () => { roofCalls++; return 40; },
    },
    evaluateSurfaceBeneath(x, y, z) {
      return PhysicsEngine.prototype.evaluateSurfaceBeneath.call(this, x, y, z);
    },
  };
  PhysicsEngine.prototype.updateCamera.call(probe, 0.016, true);
  return { probe, insideCalls, roofCalls };
}
const surfaceCamera = cameraProbe('ROAD', 4);
assert.ok(surfaceCamera.probe.camera.position.y > 40, 'surface camera retains its building-roof collision framing');
const tunnelCamera = cameraProbe('TUNNEL', -6.2);
assert.ok(tunnelCamera.probe.camera.position.y < 0, 'underground chase camera is not clamped above the surface');
assert.ok(tunnelCamera.probe.camera.position.z > tunnelCamera.probe.position.z, 'underground camera remains behind the car');
assert.equal(tunnelCamera.insideCalls, 0, 'underground camera bypasses building-volume roof snapping');
assert.equal(tunnelCamera.roofCalls, 0, 'underground camera does not jump to a building roof');

assert.equal(world.rCls[6516], 10, 'redundant bicycle service loop is not rendered as a sideways car road');
assert.equal([986, 1026].filter(r => net.isDrawn(r)).length, 1, 'one outbound Williamsburg deck, not overlapping copies');
assert.equal([473, 581].filter(r => net.isDrawn(r)).length, 1, 'one inbound Williamsburg deck, not overlapping copies');
let bridgeSamples = 0;
for (const r of [4232, 4487, 3647, 3679, 6472, 5394, 1026, 473, 474, 984]) {
  const s = world.rStart[r], n = world.rN[r];
  for (let k = 1; k < n; k++) {
    const grade = (net.y[s + k] - net.y[s + k - 1]) / (net.arc[s + k] - net.arc[s + k - 1]);
    assert.ok(Math.abs(grade) <= 0.101, `bridge ${r} has a realistic grade`);
    if (k + 1 < n) {
      const next = (net.y[s + k + 1] - net.y[s + k]) / (net.arc[s + k + 1] - net.arc[s + k]);
      assert.ok(Math.abs(next - grade) < 0.025, `bridge ${r} has no abrupt vertical kink`);
    }
    const x = (world.rPts[(s + k - 1) * 2] + world.rPts[(s + k) * 2]) / 2;
    const z = (world.rPts[(s + k - 1) * 2 + 1] + world.rPts[(s + k) * 2 + 1]) / 2;
    close(net.deckAt(r, k - 1, 0.5, x - 4, z), net.deckAt(r, k - 1, 0.5, x + 4, z), 'bridge cross-section stays level');
    const expected = net.deckAt(r, k - 1, 0.5, x, z);
    const surface = net.surface(x, z, expected, 0.15);
    assert.ok(surface.road >= 0 && Math.abs(surface.y - expected) < 0.16, `bridge ${r} driving deck stays connected at sample ${k}`);
    bridgeSamples++;
  }
}
for (const r of [6472, 3647, 3679]) {
  const s = world.rStart[r];
  for (const p of [s, s + world.rN[r] - 1]) {
    const x = world.rPts[p * 2], z = world.rPts[p * 2 + 1];
    if (net.y[p] - demAt(world, x, z) > 0.6) continue;
    const out = chunkAt(x, z), [cx, cz] = chunkCoord(x, z);
    const u = Math.floor((x - (-5632 + cx * 512)) / 512 * out.maskRes);
    const v = Math.floor((z - (-14336 + cz * 512)) / 512 * out.maskRes);
    assert.ok(out.mask[v * out.maskRes + u], 'low bridge approach masks the gray terrain underneath');
  }
}
console.log(`roads: reported locations, ${clearSamples} clear route samples, ${ringJoins} continuous perimeter joins, ${bridgeSamples} smooth connected bridge samples passed`);
