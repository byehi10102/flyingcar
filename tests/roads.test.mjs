import assert from 'node:assert/strict';
import { RoadNet, buildRoadChunk, carriageWidth, laneLayout, loadWorld, demAt, landAt, chunkCoord, chunkKey, WX0, WZ0, finish, PhysicsEngine, SIDEWALK, CrumpleBody } from './road-network.mjs';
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

const singleDeckWorld = fixture([
  { pts: [0, 0, 60, 0, 120, 0], flags: 5, layer: 2 },
  { pts: [20, 2, 100, 2], flags: 5, layer: 1 },
  { pts: [20, 2, 20, 40], cls: 1, flags: 5, layer: 1 },
  { pts: [20, 2, -20, 40], cls: 1, flags: 5, layer: 1 },
]);
singleDeckWorld.names = ['George Washington Bridge Upper Level', 'George Washington Bridge Lower Level'];
singleDeckWorld.rName.set([1, 2, 0, 0]);
const singleDeck = new RoadNet(singleDeckWorld);
assert.equal(singleDeck.isDrawn(1), false, 'duplicate bridge level is removed');
for (const r of [2, 3]) {
  const p = singleDeckWorld.rStart[r];
  close(singleDeckWorld.rPts[p * 2 + 1], 0, 'all attached ramps move onto the surviving deck');
  const shared = Array.from({ length: singleDeckWorld.rN[0] }, (_, k) => singleDeckWorld.rStart[0] + k)
    .find(q => Math.hypot(singleDeckWorld.rPts[q * 2] - singleDeckWorld.rPts[p * 2], singleDeckWorld.rPts[q * 2 + 1] - singleDeckWorld.rPts[p * 2 + 1]) < 0.01);
  assert.notEqual(shared, undefined, 'bridge gains a shared vertex for an attached ramp');
  close(singleDeck.y[p], singleDeck.y[shared], 'ramp joins the deck without a height step');
}

const curvedMerge = new RoadNet(fixture([
  { cls: 6, pts: [-8.2, 3.5, -1.4, 1.1, 0, 0] },
  { cls: 4, pts: [-1.1, 7, 0, 0] },
]));
assert.equal(curvedMerge.w.rN[1], 2, 'a connected merge does not gain a second junction at its preceding bend');
close(curvedMerge.w.rPts[2], -1.4, 'merge approach keeps its original bend x');
close(curvedMerge.w.rPts[3], 1.1, 'merge approach keeps its original bend z');

for (const access of [false, true]) {
  const ways = [
    { cls: 6, pts: [0, 0, 40, 0, 80, 0] },
    { cls: 7, flags: 0, lanes: 0, pts: [0, 0, 0, 15, 40, 15, 40, 0] },
  ];
  if (access) ways.push({ cls: 7, pts: [0, 15, -20, 15] });
  const w = fixture(ways);
  w.names = ['FDR Drive']; w.rName[0] = 1;
  new RoadNet(w);
  assert.equal(w.rCls[1], access ? 7 : 10, 'waterfront drop-off loops become paths only when they provide no other road access');
}

const crumple = new CrumpleBody();
crumple.impact('FRONT', 35);
for (let i = 0; i < 60; i++) crumple.step(1 / 60);
assert.ok(crumple.offset[0] > 0 && crumple.rest[0] > 0, 'front impact causes damped crush with permanent deformation');
assert.equal(crumple.offset[1], 0, 'front impact leaves rear crush zone untouched');

// A nearby deck 12 m above the DEM is not sidewalk ground, even if an incomplete source tag
// omitted bridge=*. Preserve legitimate at-grade and cut-road frontage.
const frontage = new RoadNet(fixture([{ pts: [0, 0, 60, 0], cls: 3 }]));
assert.equal(frontage.groundRoadY(30, 8), 3, 'surface sidewalk stays on the local ground');
frontage.y.fill(15); frontage.grade.fill(0);
assert.equal(frontage.groundRoadY(30, 8), 3, 'an untagged deck 12 m above terrain cannot lift adjacent sidewalk terrain');

const meshQuery = new RoadNet(fixture([{ pts: [0, 0, 60, 0], cls: 3 }]));
meshQuery.y[meshQuery.w.rStart[0]] = 2;
meshQuery.y[meshQuery.w.rStart[0] + 1] = 6;
meshQuery.grade.fill(0);
const meshSurface = meshQuery.terrainMeshY(31, 6);
const meshGround = meshQuery.surface(31, 6, 800).y;
close(meshGround, meshSurface, 'off-road driving follows the rendered terrain triangle, not a hidden sub-grid bump');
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
frontage.y.fill(-2); frontage.grade.fill(0);
assert.equal(frontage.groundRoadY(30, 8), -2, 'a genuine below-grade street still shapes its sidewalk');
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
const boulevard = new RoadNet(fixture([{ cls: 2, pts: [0, 0, 60, 0], lanes: 4 }]));
const boulevardOut = finish(buildRoadChunk(boulevard, ...chunkCoord(30, 0), true));
assert.ok(boulevardOut.curbs.n > 0, 'surface trunk boulevards have physical curbs covering their terrain mask');
assert.equal(boulevardOut.barriers.length, 0, 'boulevard curbs are not freeway crash barriers');
const boulevardCrossing = new RoadNet(fixture([
  { cls: 2, pts: [-80, 0, 0, 0, 80, 0], lanes: 4 },
  { cls: 6, pts: [0, -80, 0, 0, 0, 80], lanes: 2 },
]));
const crossingOut = finish(buildRoadChunk(boulevardCrossing, ...chunkCoord(20, 0), true));
assert.ok(crossingOut.marks.pos.some((value, i) => i % 3 === 0 && value > 8 && value < 18 && Math.abs(crossingOut.marks.pos[i + 2]) < 1),
  'crosswalk stripes cross the surface boulevard at a real junction');
const bridgeCorner = new RoadNet(fixture([{ pts: [0, 0, 30, 0, 60, 15], flags: 5, layer: 1 }]));
assert.ok(finish(buildRoadChunk(bridgeCorner, ...chunkCoord(30, 0), true)).barriers.length > 0, 'bridges retain safety barriers');
for (const value of [...cornerOut.road.pos, ...cornerOut.marks.pos, ...cornerOut.barriers]) assert.ok(Number.isFinite(value), 'geometry is finite');

const world = await loadWorld(() => {});
const net = new RoadNet(world);
for (const r of [2168, 5545, 15536]) assert.equal(world.rCls[r], 10, `isolated waterfront loop ${r} is not an extra car-road branch`);
assert.equal(world.rCls[1031], 7, 'South Street service loop retains access to its connecting service road');
const fdrFrontage = Array.from({ length: world.nR }, (_, r) => r).find(r => world.names[world.rName[r] - 1] === 'FDR Drive' && Math.hypot(world.rPts[world.rStart[r] * 2] - 1010, world.rPts[world.rStart[r] * 2 + 1] - 3754.8) < 1);
assert.notEqual(fdrFrontage, undefined, 'FDR frontage approach exists');
assert.ok(Array.from({ length: world.rN[fdrFrontage] }, (_, k) => world.rStart[fdrFrontage] + k).every(p => Math.hypot(world.rPts[p * 2] - 1013.1, world.rPts[p * 2 + 1] - 3756.8) > 0.1), 'sharp isolated FDR frontage bend is smoothly rounded');
const fifthAt53rd = Array.from({ length: world.nR }, (_, r) => r).find(r =>
  world.names[world.rName[r] - 1] === '5th Avenue' &&
  Math.hypot(world.rPts[world.rStart[r] * 2] - 854.3, world.rPts[world.rStart[r] * 2 + 1] + 338.4) < 1
);
assert.notEqual(fifthAt53rd, undefined, 'Fifth Avenue 53rd-54th segment exists');
assert.equal(world.rFlags[fifthAt53rd] & 1, 0, 'Fifth Avenue at (839,-307) is two-way');
assert.equal(world.rLanes[fifthAt53rd], 4, 'two-way Fifth Avenue retains four lanes');
for (const [x, z] of [[-742, -1360], [-715, -1440]]) {
  const avenue = Array.from({ length: world.nR }, (_, r) => r).find(r => world.names[world.rName[r] - 1] === '12th Avenue' &&
    Array.from({ length: world.rN[r] }, (_, k) => world.rStart[r] + k).some(p => Math.hypot(world.rPts[p * 2] - x, world.rPts[p * 2 + 1] - z) < 30));
  assert.notEqual(avenue, undefined, '12th Avenue boulevard carriageway is present');
  assert.equal(world.rCls[avenue], 2, 'short 12th Avenue carriageways keep boulevard classification');
  assert.equal(world.rLanes[avenue], 4, '12th Avenue carriageways keep consistent four-lane width');
}
const terminalMerge = Array.from({ length: world.nR }, (_, r) => r).find(r => {
  const s = world.rStart[r], end = s + world.rN[r] - 1;
  return world.rCls[r] === 1 && !world.rName[r] && world.rLayer[r] === 0 &&
    Math.hypot(world.rPts[s * 2] + 803.5, world.rPts[s * 2 + 1] + 1315.8) < 1 &&
    Math.hypot(world.rPts[end * 2] + 809.4, world.rPts[end * 2 + 1] + 1298.2) < 1;
});
assert.notEqual(terminalMerge, undefined, 'West 55th terminal merge ramp is preserved');
assert.equal(world.rLanes[terminalMerge], 1, 'short terminal merge ramp tapers as one lane into Route 9A');
assert.ok([...net.junctions.values()].some(j => Math.hypot(j.x + 998, j.z - 101) < 3 && !j.isMerge), 'West 38th / 10th Avenue remains a shared at-grade junction');
const east17th = Array.from({ length: world.nR }, (_, r) => r).find(r => world.names[world.rName[r] - 1] === 'East 17th Street' && Math.hypot(world.rPts[world.rStart[r] * 2] - 367, world.rPts[world.rStart[r] * 2 + 1] - 2747.5) < 1);
assert.notEqual(east17th, undefined, 'East 17th Street through 2nd Avenue exists');
assert.ok(Array.from({ length: world.rN[east17th] }, (_, k) => world.rStart[east17th] + k).every(p => Math.hypot(world.rPts[p * 2] - 164.8, world.rPts[p * 2 + 1] - 2636) > 0.1), 'snapped East 17th / 2nd Avenue junction has no stray pre-snap vertex');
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

// The near terrain renderer samples the ground model on a 4 m lattice, then linearly
// interpolates its (a,c,b)/(b,c,d) triangles. Mirror that interpolation at the validated
// Sidewalk hotspots so off-road physics follows the visible mesh exactly.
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
let offRoadMeshSamples = 0;
for (const { name, x, z } of [
  { name: 'West 139th Street sidewalk', x: 2950.3, z: -7072.7 },
  { name: 'West 176th Street sidewalk', x: 4189.4, z: -9757.8 },
  { name: 'West 155th band', x: 3882.8, z: -8020.9 },
  { name: 'West 155th stacked-deck transition', x: 3894.8, z: -8013.9 },
  { name: 'Riverside Drive approach', x: 3562.9, z: -9812.8 },
]) {
  assert.ok(landAt(world, x, z), `${name} diagnostic coordinate is rendered land`);
  const meshY = nearTerrainHeight(x, z);
  close(net.terrainMeshY(x, z), meshY, `${name} mesh query uses the rendered terrain triangles`);
  const surface = net.surface(x, z, 800);
  if (surface.road < 0) {
    close(surface.y, meshY, `${name} physics height matches visible terrain`);
    offRoadMeshSamples++;
  }
}
assert.ok(offRoadMeshSamples > 0, 'off-road mesh/physics correspondence is exercised');

// East 40th Street at Park Avenue has overlapping wide ribbons. The vehicle must
// stay on the nearest street instead of switching to the crossing avenue because
// its deck happens to be a few centimetres closer to the current chassis height.
const east40AtPark = net.surface(588.25, 796.5, 22);
assert.equal(world.names[world.rName[east40AtPark.road] - 1], 'East 40th Street', 'crossing surface stays on the nearest street');
const east40Start = world.rStart[east40AtPark.road] + east40AtPark.seg;
const east40Ax = world.rPts[east40Start * 2], east40Az = world.rPts[east40Start * 2 + 1];
const east40Bx = world.rPts[(east40Start + 1) * 2], east40Bz = world.rPts[(east40Start + 1) * 2 + 1];
const east40Dx = east40Bx - east40Ax, east40Dz = east40Bz - east40Az;
const east40T = ((588.25 - east40Ax) * east40Dx + (796.5 - east40Az) * east40Dz) / (east40Dx ** 2 + east40Dz ** 2);
close(east40AtPark.y, net.deckAt(east40AtPark.road, east40AtPark.seg, east40T, 588.25, 796.5) + 0.022, 'crossing surface height follows its selected street');
for (const [x, z] of [[589, 797], [589.83, 797.38], [590.5, 798]]) {
  const s = net.surface(x, z, 22);
  assert.equal(world.names[world.rName[s.road] - 1], 'East 40th Street', `reported intersection stays on East 40th Street at ${x},${z}`);
}

const chunks = new Map();
function chunkAt(x, z) {
  const [cx, cz] = chunkCoord(x, z), key = chunkKey(cx, cz);
  if (!chunks.has(key)) chunks.set(key, finish(buildRoadChunk(net, cx, cz, true)));
  return chunks.get(key);
}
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
for (const [x, z] of [[589, 797], [1254, 1128], [1245, 1149], [1005, 1323], [1275, 1387], [1051, 2088], [1080, 2012], [893, 2396], [1065, 3062], [802, 4818]]) {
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

assert.ok(world.rCls.some(cls => cls === 10), 'redundant bicycle spurs are still excluded from car roads');
assert.equal([986, 1026].filter(r => net.isDrawn(r)).length, 1, 'one outbound Williamsburg deck, not overlapping copies');
assert.equal([473, 581].filter(r => net.isDrawn(r)).length, 1, 'one inbound Williamsburg deck, not overlapping copies');
for (const r of [15782, 15786, 15829, 15830, 15840, 16007, 15827, 15828, 16407, 5602, 5603, 8503, 7749, 16628]) {
  assert.equal(net.isDrawn(r), false, `duplicate stacked bridge way ${r} is removed`);
}
assert.ok(net.isDrawn(16629), 'Henry Hudson keeps one complete bridge span');
assert.equal(world.rFlags[16629] & 1, 0, 'Henry Hudson single deck carries both directions');
assert.equal(world.rLanes[16629], 6, 'Henry Hudson preserves three lanes in each direction');
const hudsonWalk = world.rStart[16817] + Math.floor(world.rN[16817] / 3);
const walkX = world.rPts[hudsonWalk * 2], walkZ = world.rPts[hudsonWalk * 2 + 1];
let walkDistance = Infinity, adjacentDeck = 0;
for (let i = 0; i + 1 < world.rN[16629]; i++) {
  const p = world.rStart[16629] + i, ax = world.rPts[p * 2], az = world.rPts[p * 2 + 1];
  const dx = world.rPts[(p + 1) * 2] - ax, dz = world.rPts[(p + 1) * 2 + 1] - az;
  const t = Math.max(0, Math.min(1, ((walkX - ax) * dx + (walkZ - az) * dz) / (dx * dx + dz * dz)));
  const distance = Math.hypot(walkX - ax - t * dx, walkZ - az - t * dz);
  if (distance < walkDistance) { walkDistance = distance; adjacentDeck = net.deckAt(16629, i, t, walkX, walkZ); }
}
assert.ok(walkDistance < 14, 'walkway regression samples the shared bridge span');
close(net.y[hudsonWalk], adjacentDeck + SIDEWALK, 'bridge walkway follows the road deck rather than the riverbed');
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
