// Citywide sidewalk-adjacent mesh audit.
//
// This reconstructs the actual 4 m near-LOD terrain triangles from buildTerrain and compares
// the terrain just beyond the separate 1.65 m curb/sidewalk border slab to each street's deck.
// It does NOT mistake those outer 2–6 m samples for the slab itself: the slab's own profile is
// checked separately from RoadNet.deckAt, which is the height function buildRoadChunk uses for
// every curb/slab vertex. Grade-separated, deep-cut, and shoreline-mixed samples are reported
// separately rather than counted as ordinary flat-sidewalk failures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { RoadNet, loadWorld, landAt, demAt, WX0, WZ0, SIDEWALK } from './road-network.mjs';

const TERRAIN_STEP_M = 4;
const PROFILE_STEP_M = 4;
const SLAB_WIDTH_M = 1.65;
const SLAB_LIFT_M = 0.03;
const SAMPLE_OFFSETS_M = [2, 3, 4, 5, 6];
const HEIGHT_COHERENCE_M = 6;
const world = await loadWorld(() => {});
const net = new RoadNet(world);
const w = net.w;
const pts = w.rPts;
const colors = [
  { max: 0.25, color: '#25858e', label: '≤0.25 m' },
  { max: 0.50, color: '#5ab769', label: '0.25–0.50 m' },
  { max: 1.00, color: '#d8d84b', label: '0.50–1.00 m' },
  { max: 2.00, color: '#f4a340', label: '1.00–2.00 m' },
  { max: 4.00, color: '#ed6542', label: '2.00–4.00 m' },
  { max: Infinity, color: '#9e1b32', label: '>4.00 m' },
];
const histogram = colors.map((entry) => ({ label: entry.label, profiles: 0 }));
const pathsByColor = new Map(colors.map((entry) => [entry.color, []]));
const isRealTunnel = (r) => (w.rFlags[r] & 8) !== 0 && (w.rLayer[r] < 0 || w.rCls[r] <= 1);
const streetLabel = (r) => (w.rName[r] ? w.names[w.rName[r] - 1] : '') || `cls${w.rCls[r]}#${r}`;

// Cache the exact vertex heights used by buildTerrain(..., near=true). A land/water vertex mix
// matters near shorelines because a terrain quad that straddles the coast interpolates to -4 m.
const terrainVertexCache = new Map();
function terrainVertex(ix, iz) {
  const key = (ix + 8192) * 16384 + iz + 8192;
  const cached = terrainVertexCache.get(key);
  if (cached !== undefined) return cached;
  const x = WX0 + ix * TERRAIN_STEP_M, z = WZ0 + iz * TERRAIN_STEP_M;
  const land = landAt(w, x, z);
  const value = { y: land ? net.groundRoadY(x, z) + SIDEWALK : -4, land };
  terrainVertexCache.set(key, value);
  return value;
}
function renderedTerrainAt(x, z) {
  const fx = (x - WX0) / TERRAIN_STEP_M, fz = (z - WZ0) / TERRAIN_STEP_M;
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const a = terrainVertex(ix, iz), b = terrainVertex(ix + 1, iz);
  const c = terrainVertex(ix, iz + 1), d = terrainVertex(ix + 1, iz + 1);
  // buildTerrain emits (a,c,b) and (b,c,d), split along the b-c diagonal.
  const y = tx + tz <= 1
    ? a.y * (1 - tx - tz) + b.y * tx + c.y * tz
    : b.y * (1 - tz) + c.y * (1 - tx) + d.y * (tx + tz - 1);
  return { y, mixedLandWaterCell: !(a.land && b.land && c.land && d.land) };
}

let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
for (let i = 0; i < pts.length; i += 2) {
  x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
  z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]);
}
const mapWidth = 1100;
const mapHeight = Math.ceil(mapWidth * (z1 - z0) / (x1 - x0));
const px = (x) => 24 + ((x - x0) / (x1 - x0)) * (mapWidth - 48);
const py = (z) => 24 + ((z - z0) / (z1 - z0)) * (mapHeight - 48);

const report = {
  method: {
    renderedTerrain: 'buildTerrain near LOD: 4 m grid, triangles split on the b-c diagonal',
    comparedSurface: 'terrain mesh 2–6 m beyond each local road edge; not the separate sidewalk slab',
    sidewalkSlab: { borderWidthM: SLAB_WIDTH_M, verticalOffsetM: SIDEWALK + SLAB_LIFT_M, acrossRoadGrade: 'same deck height on both edges' },
    terrainVertexOffsetM: SIDEWALK,
    profileSpacingM: PROFILE_STEP_M,
    terrainSampleOffsetsBeyondRoadEdgeM: SAMPLE_OFFSETS_M,
    roadDeckComparisonHeightToleranceM: HEIGHT_COHERENCE_M,
  },
  coverage: {
    network: { streetGroups: 0, uniqueNamedLabels: 0, drawnWays: 0, segments: 0 },
    localRoadSidewalks: { streetGroups: 0, uniqueNamedLabels: 0, ways: 0, segments: 0 },
    excludedWays: { noLocalSidewalkClass: 0, explicitBridge: 0, realTunnel: 0, positiveLayer: 0 },
  },
  sidewalkSlabProfile: {
    samples: 0,
    maxRoadGrade: 0,
    maxRisePer2mM: 0,
    intervalsOver0_10mRisePer2m: 0,
    intervalsOver0_20mRisePer2m: 0,
    intervalsOver0_50mRisePer2m: 0,
    worst: null,
  },
  terrainBand: {
    profiles: 0,
    samples: 0,
    deckDEMCoherentLandSamples: 0,
    elevatedDeckSamplesOver6m: 0,
    deepCutSamplesOver6m: 0,
    shorelineMixedCellSamples: 0,
    waterSamples: 0,
    samplesOver0_5mFromDeck: 0,
    samplesOver2mFromDeck: 0,
    alongResidualChangesOver0_5m: 0,
    alongResidualChangesOver2m: 0,
    acrossResidualChangesOver0_5m: 0,
    acrossResidualChangesOver2m: 0,
  },
  histogram,
  worstDeckDEMCoherentProfiles: [],
  worstAlongResidualChanges: [],
  worstAcrossResidualChanges: [],
};
const networkStreetGroups = new Set();
const networkNamedLabels = new Set();
const sidewalkStreetGroups = new Set();
const sidewalkNamedLabels = new Set();
const terrainProfiles = [];
let maxRoadGrade = 0;

function retainWorst(list, item, field, limit = 25) {
  list.push(item);
  list.sort((a, b) => b[field] - a[field]);
  if (list.length > limit) list.length = limit;
}

for (let r = 0; r < w.nR; r++) {
  const cls = w.rCls[r];
  if (cls > 7) continue;
  if (w.rName[r]) networkNamedLabels.add(w.names[w.rName[r] - 1]);
  if (!net.isDrawn(r)) continue;
  const s = w.rStart[r], n = w.rN[r], label = streetLabel(r);
  networkStreetGroups.add(label);
  report.coverage.network.drawnWays++;
  for (let i = 0; i + 1 < n; i++) {
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
    const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
    if (Math.hypot(bx - ax, bz - az) >= 0.05) report.coverage.network.segments++;
  }

  if (cls < 3) { report.coverage.excludedWays.noLocalSidewalkClass++; continue; }
  if (w.rFlags[r] & 4) { report.coverage.excludedWays.explicitBridge++; continue; }
  if (isRealTunnel(r)) { report.coverage.excludedWays.realTunnel++; continue; }
  if (w.rLayer[r] > 0) { report.coverage.excludedWays.positiveLayer++; continue; }

  report.coverage.localRoadSidewalks.ways++;
  sidewalkStreetGroups.add(label);
  if (w.rName[r]) sidewalkNamedLabels.add(w.names[w.rName[r] - 1]);

  for (let i = 0; i + 1 < n; i++) {
    const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
    const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (length < 0.05) continue;
    report.coverage.localRoadSidewalks.segments++;

    // The 1.65 m slab top is generated from the owning road deck at every section. Audit its
    // longitudinal grade and vertical rise over 2 m independently of the separate terrain mesh;
    // these are smooth slopes, not discrete sidewalk steps.
    const slabSteps = Math.max(1, Math.ceil(length / 2));
    let previousDeck = null;
    for (let k = 0; k <= slabSteps; k++) {
      const t = k / slabSteps;
      const cx = ax + dx * t, cz = az + dz * t;
      const deck = net.deckAt(r, i, t, cx, cz);
      report.sidewalkSlabProfile.samples++;
      if (k > 0 && previousDeck) {
        const distance = length / slabSteps;
        const rise = Math.abs(deck - previousDeck.y);
        const grade = rise / distance;
        const risePer2m = rise * 2 / distance;
        maxRoadGrade = Math.max(maxRoadGrade, grade);
        report.sidewalkSlabProfile.maxRisePer2mM = Math.max(report.sidewalkSlabProfile.maxRisePer2mM, risePer2m);
        if (risePer2m > 0.10) report.sidewalkSlabProfile.intervalsOver0_10mRisePer2m++;
        if (risePer2m > 0.20) report.sidewalkSlabProfile.intervalsOver0_20mRisePer2m++;
        if (risePer2m > 0.50) report.sidewalkSlabProfile.intervalsOver0_50mRisePer2m++;
        if (grade > (report.sidewalkSlabProfile.maxRoadGrade ?? 0)) {
          report.sidewalkSlabProfile.maxRoadGrade = grade;
          report.sidewalkSlabProfile.worst = { way: r, street: label, segment: i, x: +cx.toFixed(2), z: +cz.toFixed(2), grade: +grade.toFixed(4), riseM: +rise.toFixed(3), sampleDistanceM: +distance.toFixed(2) };
        }
      }
      previousDeck = { y: deck };
    }

    const nx = -dz / length, nz = dx / length;
    const longitudinalSteps = Math.max(1, Math.ceil(length / PROFILE_STEP_M));
    for (const side of [-1, 1]) {
      const profileLine = [];
      let maxDelta = 0, maxAlongResidualChange = 0, maxAcrossResidualChange = 0;
      let maxPoint = null, maxAlongPoint = null, maxAcrossPoint = null;
      const previousByOffset = new Array(SAMPLE_OFFSETS_M.length).fill(null);
      let profileHasValid = false;

      for (let k = 0; k <= longitudinalSteps; k++) {
        const t = k / longitudinalSteps;
        const cx = ax + dx * t, cz = az + dz * t;
        const half = net.halfAt(r, i, t);
        const deck = net.deckAt(r, i, t, cx, cz);
        const dem = demAt(w, cx, cz);
        const heightDelta = deck - dem;
        const walkX = cx + nx * side * (half + SLAB_WIDTH_M / 2);
        const walkZ = cz + nz * side * (half + SLAB_WIDTH_M / 2);
        if (landAt(w, walkX, walkZ)) profileLine.push([px(walkX), py(walkZ)]);
        const prevAcross = [];
        for (let oi = 0; oi < SAMPLE_OFFSETS_M.length; oi++) {
          const offset = SAMPLE_OFFSETS_M[oi];
          const x = cx + nx * side * (half + offset);
          const z = cz + nz * side * (half + offset);
          report.terrainBand.samples++;
          const terrain = renderedTerrainAt(x, z);
          if (!landAt(w, x, z)) {
            report.terrainBand.waterSamples++;
            previousByOffset[oi] = null;
            continue;
          }
          if (terrain.mixedLandWaterCell) {
            report.terrainBand.shorelineMixedCellSamples++;
            previousByOffset[oi] = null;
            continue;
          }
          if (heightDelta > HEIGHT_COHERENCE_M) {
            report.terrainBand.elevatedDeckSamplesOver6m++;
            previousByOffset[oi] = null;
            continue;
          }
          if (heightDelta < -HEIGHT_COHERENCE_M) {
            report.terrainBand.deepCutSamplesOver6m++;
            previousByOffset[oi] = null;
            continue;
          }
          report.terrainBand.deckDEMCoherentLandSamples++;
          const expectedY = deck + SIDEWALK;
          const residual = terrain.y - expectedY;
          const absResidual = Math.abs(residual);
          profileHasValid = true;
          if (absResidual > maxDelta) {
            maxDelta = absResidual;
            maxPoint = { x: +x.toFixed(2), z: +z.toFixed(2), terrainY: +terrain.y.toFixed(2), deckPlusSidewalkY: +expectedY.toFixed(2), residualM: +residual.toFixed(2) };
          }
          if (absResidual > 0.5) report.terrainBand.samplesOver0_5mFromDeck++;
          if (absResidual > 2) report.terrainBand.samplesOver2mFromDeck++;
          const previous = previousByOffset[oi];
          if (previous) {
            const alongChange = Math.abs(residual - previous.residual);
            if (alongChange > maxAlongResidualChange) {
              maxAlongResidualChange = alongChange;
              maxAlongPoint = { x: +x.toFixed(2), z: +z.toFixed(2), offsetM: offset, residualChangeM: +alongChange.toFixed(3), previousResidualM: +previous.residual.toFixed(2), residualM: +residual.toFixed(2) };
            }
          }
          previousByOffset[oi] = { residual };
          const priorAcross = prevAcross.at(-1);
          if (priorAcross && offset - priorAcross.offset === 1) {
            const acrossChange = Math.abs(residual - priorAcross.residual);
            if (acrossChange > maxAcrossResidualChange) {
              maxAcrossResidualChange = acrossChange;
              maxAcrossPoint = { x: +x.toFixed(2), z: +z.toFixed(2), fromOffsetM: priorAcross.offset, toOffsetM: offset, residualChangeM: +acrossChange.toFixed(3), priorResidualM: +priorAcross.residual.toFixed(2), residualM: +residual.toFixed(2) };
            }
          }
          prevAcross.push({ offset, residual });
        }
      }

      if (!profileHasValid) continue;
      report.terrainBand.profiles++;
      if (maxAlongResidualChange > 0.5) report.terrainBand.alongResidualChangesOver0_5m++;
      if (maxAlongResidualChange > 2) report.terrainBand.alongResidualChangesOver2m++;
      if (maxAcrossResidualChange > 0.5) report.terrainBand.acrossResidualChangesOver0_5m++;
      if (maxAcrossResidualChange > 2) report.terrainBand.acrossResidualChangesOver2m++;
      const band = colors.find((entry) => maxDelta <= entry.max) ?? colors.at(-1);
      histogram[colors.indexOf(band)].profiles++;
      const profile = {
        way: r, street: label, segment: i, side,
        maxDeckDeviationM: +maxDelta.toFixed(3),
        maxAlongResidualChangeM: +maxAlongResidualChange.toFixed(3),
        maxAcrossResidualChangeM: +maxAcrossResidualChange.toFixed(3),
        ...maxPoint,
      };
      terrainProfiles.push(profile);
      if (maxAlongPoint) retainWorst(report.worstAlongResidualChanges, { way: r, street: label, segment: i, side, ...maxAlongPoint }, 'residualChangeM');
      if (maxAcrossPoint) retainWorst(report.worstAcrossResidualChanges, { way: r, street: label, segment: i, side, ...maxAcrossPoint }, 'residualChangeM');
      if (profileLine.length > 1) {
        const d = profileLine.map(([x, y], j) => `${j ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        pathsByColor.get(band.color).push(d);
      }
    }
  }
  if (r > 0 && r % 2000 === 0) console.error(`citywide sidewalk-adjacent terrain scan ${r}/${w.nR}`);
}

report.coverage.network.streetGroups = networkStreetGroups.size;
report.coverage.network.uniqueNamedLabels = networkNamedLabels.size;
report.coverage.localRoadSidewalks.streetGroups = sidewalkStreetGroups.size;
report.coverage.localRoadSidewalks.uniqueNamedLabels = sidewalkNamedLabels.size;
report.sidewalkSlabProfile.maxRoadGrade = +maxRoadGrade.toFixed(4);
report.sidewalkSlabProfile.maxRisePer2mM = +report.sidewalkSlabProfile.maxRisePer2mM.toFixed(3);
report.worstDeckDEMCoherentProfiles = terrainProfiles.sort((a, b) => b.maxDeckDeviationM - a.maxDeckDeviationM).slice(0, 25);

assert.ok(report.coverage.network.streetGroups > 2000, 'audit must account for the full drawn street-way network');
assert.ok(report.coverage.network.drawnWays > 5000, 'audit must account for the full drawn street network');
assert.ok(report.coverage.network.segments > 30000, 'audit must account for the full street-segment network');
assert.ok(report.coverage.localRoadSidewalks.streetGroups > 1000, 'audit must include the citywide mapped local sidewalk network');
assert.ok(report.coverage.localRoadSidewalks.ways > 1000 && report.coverage.localRoadSidewalks.segments > 10000, 'audit must sample every mapped local sidewalk way');
assert.ok(report.sidewalkSlabProfile.samples > 100000 && report.terrainBand.deckDEMCoherentLandSamples > 100000, 'audit must sample the full citywide sidewalk and adjacent terrain meshes');
assert.ok(report.sidewalkSlabProfile.maxRisePer2mM < 0.5, 'walkable sidewalk slab cannot have a half-metre rise over any 2 m sample interval');
assert.equal(report.sidewalkSlabProfile.intervalsOver0_50mRisePer2m, 0, 'no citywide sidewalk slab interval may exceed the severe-rise threshold');

const legend = colors.map((entry, i) =>
  `<g transform="translate(${30 + i * 165},${mapHeight - 39})"><rect width="18" height="14" fill="${entry.color}"/><text x="24" y="12" fill="#f4f6f8" font-family="sans-serif" font-size="14">${entry.label}</text></g>`
).join('');
const paths = colors.map((entry) => {
  const d = pathsByColor.get(entry.color).join(' ');
  return d ? `<path d="${d}" fill="none" stroke="${entry.color}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.82"/>` : '';
}).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${mapWidth}" height="${mapHeight}" viewBox="0 0 ${mapWidth} ${mapHeight}">
<rect width="100%" height="100%" fill="#101820"/>
<text x="26" y="20" fill="#f7f7f7" font-family="sans-serif" font-size="16">At-grade terrain mesh outside sidewalk slab · ${report.coverage.localRoadSidewalks.streetGroups.toLocaleString()} street groups · ${report.coverage.localRoadSidewalks.ways.toLocaleString()} ways · ${report.coverage.localRoadSidewalks.segments.toLocaleString()} segments</text>
<g>${paths}</g>
<rect x="16" y="${mapHeight - 62}" width="${mapWidth - 32}" height="40" rx="7" fill="#17232d" opacity="0.95"/>
${legend}
</svg>`;
writeFileSync(new URL('./sidewalk-visual-audit.svg', import.meta.url), svg);
writeFileSync(new URL('./sidewalk-visual-audit.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
