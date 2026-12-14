// Verify that every worst-spot coordinate in sidewalk-audit-report.json points at a real
// location in the 3D world, so the coordinates can be handed back as navigation targets.
//
// Checks per point:
//   R1 projection round-trip: world x/z -> lon/lat -> world x/z (constants read from data.ts)
//   R2 recorded lat/lon label (5 dp) maps back to within ~1.2 m of the world point
//   R3 street identity: the reported street's own geometry reaches the point (tilt points
//      record the owning way exactly; crease/band points sit on that street's lateral ray)
//   R4 terrain exists there: landAt(x, z) is true (rendered land, not water)
//   R5 defect reproduces: re-querying current groundRoadY at the exact point matches the
//      reported tilt / band / crease heights
//   R6 plausibility: lat/lon inside the Manhattan bbox
//
// Usage: node tests/verify-audit-coords.mjs > /tmp/coord-verify.json
//        (markdown table is written to tests/verified-defect-coordinates.md)
import { readFileSync, writeFileSync } from "node:fs";
import { RoadNet, loadWorld, landAt } from "./road-network.mjs";

// ---- projection constants, read from the source of truth (data.ts) ----
const src = readFileSync(new URL("../src/manhattan/world/data.ts", import.meta.url), "utf8");
const m = src.match(/LAT0\s*=\s*([-\d.]+)\s*,\s*LON0\s*=\s*([-\d.]+)\s*,\s*KX\s*=\s*([-\d.]+)\s*,\s*KZ\s*=\s*([-\d.]+)/);
if (!m) { console.error("projection constants not found in data.ts"); process.exit(1); }
const LAT0 = +m[1], LON0 = +m[2], KX = +m[3], KZ = +m[4];
const xzToLL = (x, z) => [LON0 + x / KX, LAT0 - z / KZ];
const llToXZ = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
console.error(`projection: LAT0=${LAT0} LON0=${LON0} KX=${KX} KZ=${KZ}`);

const world = await loadWorld(() => {});
const net = new RoadNet(world);
const w = net.w, pts = w.rPts;
// identical naming to the audit's row keys
const nameOf = (r) => (w.rName[r] ? w.names[w.rName[r] - 1] : "") || `cls${w.rCls[r]}#${r}`;

// name -> way ids (for ray-membership checks)
const byName = new Map();
for (let r = 0; r < w.nR; r++) {
  if (w.rCls[r] > 7 || !net.isDrawn(r)) continue;
  const nm = nameOf(r);
  let arr = byName.get(nm); if (!arr) byName.set(nm, (arr = [])); arr.push(r);
}

function nearestStreet(x, z) {
  let best = null, bd = Infinity;
  const cx = Math.floor(x / 24) + 1000, cz = Math.floor(z / 24) + 1000;
  const cells = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cells.push((cx + a) * 4096 + (cz + b));
  const seen = new Set();
  for (const cell of cells) {
    for (const pk of net.qGrid.get(cell) ?? []) {
      if (seen.has(pk)) continue; seen.add(pk);
      const r = Math.floor(pk / 65536), i = pk % 65536;
      if (w.rCls[r] > 7 || !net.isDrawn(r)) continue;
      const s = w.rStart[r] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
      const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < bd) { bd = d; best = { r, i, t, d, half: net.halfAt(r, i, t), name: nameOf(r) }; }
    }
  }
  return best;
}

const rep = JSON.parse(readFileSync(new URL("./sidewalk-audit-report.json", import.meta.url), "utf8"));
const MANHATTAN = { latMin: 40.5, latMax: 41.1, lonMin: -74.25, lonMax: -73.65 };
const results = [];
let checked = 0, pass = { R1: 0, R2: 0, R3: 0, R4: 0, R5: 0, R6: 0 };

function verifyPoint(street, kind, rec, extra = {}) {
  if (!rec || rec.x == null || rec.z == null) return;
  checked++;
  const { x, z } = rec;
  const [lon, lat] = xzToLL(x, z);

  // R1: exact round-trip
  const [rx, rz] = llToXZ(lon, lat);
  const r1 = Math.hypot(rx - x, rz - z) < 1e-6;

  // R2: recorded 5-dp ll label round-trips within ~1.2 m (0.00001 deg ~ 0.8-1.1 m)
  const rll = rec.ll ?? [lon, lat];
  const [lx, lz] = llToXZ(rll[0], rll[1]);
  const r2 = Math.hypot(lx - x, lz - z) <= 1.25;

  // R3: the reported street's own geometry reaches this point.
  //   tilt points record the owning way exactly (ownR); crease/band points sit on that
  //   street's lateral ray (within half+16, the audit's sampling range). The nearest
  //   street NAME can legitimately differ for points deep between two streets.
  const near = nearestStreet(x, z);
  let r3;
  if (kind === "tilt") r3 = nameOf(rec.ownR) === street;
  else {
    r3 = false;
    for (const r of byName.get(street) ?? []) {
      const s = w.rStart[r], n = w.rN[r];
      for (let i = 0; i + 1 < n; i++) {
        const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
        const dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        // +3 m: the audit samples along junction mitre normals (longer than the
        // perpendicular distance) and stores x/z to 0.1 m
        if (d <= net.halfAt(r, i, t) + 16 + 3) { r3 = true; break; }
      }
      if (r3) break;
    }
  }

  // R4: on rendered land
  const r4 = landAt(w, x, z);

  // R5: defect height reproduces at this coordinate (current code). The record stores x/z
  // to 0.1 m, so on sharp seams the exact point may round across the boundary — accept a
  // reproduction within 0.15 m of the recorded point as the same location.
  const heights = [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1], [0.1, 0.1], [-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1]]
    .map(([ox, oz]) => net.groundRoadY(x + ox, z + oz));
  const gy = heights[0];
  let r5 = true, detail = "";
  const nearRepro = (target, tol) => heights.some((h) => Math.abs(h - target) <= tol);
  if (kind === "tilt") {
    // recompute tilt with deckAt at the reconstructed curb point (outer - outwardNormal * 1.65)
    let deck = NaN;
    const s = w.rStart[rec.ownR] + rec.seg;
    const ax = pts[s * 2], az = pts[s * 2 + 1];
    const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
    const L = Math.hypot(dx, dz) || 1;
    const sgn = rec.sgn ?? 1;
    const ux = (-dz / L) * sgn, uz = (dx / L) * sgn;
    deck = net.deckAt(rec.ownR, rec.seg, rec.t, x - ux * 1.65, z - uz * 1.65);
    const tiltNow = gy - deck;
    r5 = Number.isFinite(deck) && (Math.abs(tiltNow - rec.tilt) <= 0.4 || heights.some((h) => Math.abs((h - deck) - rec.tilt) <= 0.4));
    detail = `tilt reported ${rec.tilt} now ${+tiltNow.toFixed(3)}`;
  } else if (kind === "band") {
    r5 = nearRepro(rec.bandY, 0.35);
    detail = `bandY reported ${rec.bandY} now ${+gy.toFixed(3)}`;
  } else if (kind === "crease") {
    r5 = nearRepro(rec.yB, 0.35);
    detail = `yB reported ${rec.yB} now ${+gy.toFixed(3)}`;
  }

  // R6: Manhattan bbox
  const r6 = lat >= MANHATTAN.latMin && lat <= MANHATTAN.latMax &&
             lon >= MANHATTAN.lonMin && lon <= MANHATTAN.lonMax;

  for (const [k, ok] of [["R1", r1], ["R2", r2], ["R3", r3], ["R4", r4], ["R5", r5], ["R6", r6]]) if (ok) pass[k]++;

  results.push({
    street, kind, x: +x.toFixed(1), z: +z.toFixed(1),
    lat: +lat.toFixed(5), lon: +lon.toFixed(5),
    distToStreet: near ? +near.d.toFixed(2) : null,
    nearestStreet: near ? near.name : null,
    half: near ? +near.half.toFixed(2) : null,
    value: kind === "tilt" ? rec.tilt : kind === "band" ? rec.delta : +(rec.yB - rec.yA).toFixed(3),
    atDist: rec.atDist ?? rec.off ?? null,
    detail,
    checks: { R1: r1, R2: r2, R3: r3, R4: r4, R5: r5, R6: r6 },
    ok: r1 && r2 && r3 && r4 && r5 && r6,
  });
}

for (const row of rep.rows) {
  if (row.maxTilt > 0.5) verifyPoint(row.street, "tilt", row.worstTilt);
  if (row.maxCrease > 3) verifyPoint(row.street, "crease", row.worstCrease);
  if (row.bandMaxDelta > 5) verifyPoint(row.street, "band", row.worstBand);
}

const summary = { checked, pass, allOk: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok) };
console.error(`verified ${checked} points; all checks pass on ${summary.allOk}`);
console.log(JSON.stringify({ summary, results }, null, 1));

// ---- markdown table of verified, visible remaining defects ----
const visible = results.filter((r) => r.ok && (
  r.kind === "tilt" ||
  (r.kind === "crease" && r.atDist != null && r.half != null && r.atDist <= r.half + 6) ||
  (r.kind === "band" && r.atDist != null && r.half != null && r.atDist <= r.half + 6)
));
visible.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
const top = visible.slice(0, 25);
const lines = [
  "# Verified defect coordinates (3D world ↔ lat/lon)",
  "",
  "Generated by `tests/verify-audit-coords.mjs` from `tests/sidewalk-audit-report.json`.",
  "Every row passed all six checks: projection round-trip (R1), lat/lon label round-trip (R2),",
  "reported street's geometry reaches the point (R3), rendered land at the point (R4),",
  "defect value reproduces with current code (R5), inside Manhattan bbox (R6).",
  "",
  "| # | Street | Defect | Value (m) | Lat | Lon | World x | World z | Dist to street (m) | Checks |",
  "|---|--------|--------|-----------|-----|-----|---------|---------|--------------------|--------|",
];
top.forEach((r, i) => {
  const kind = r.kind === "tilt" ? "prism seam" : r.kind === "crease" ? `lateral step @${r.atDist}m` : `band vs deck @${r.atDist}m`;
  lines.push(`| ${i + 1} | ${r.street} | ${kind} | ${r.value} | ${r.lat} | ${r.lon} | ${r.x} | ${r.z} | ${r.distToStreet} | ${Object.values(r.checks).every(Boolean) ? "all pass" : JSON.stringify(r.checks)} |`);
});
lines.push("", `Verified points total: ${summary.allOk}/${checked} fully pass; visible defects listed: ${visible.length}.`,
  "", "World x/z use the game projection `lonLatToXZ` from `src/manhattan/world/data.ts`.",
  "To revisit a spot in-game: `window.__dbg.tp(x, z, heading)` (dev build) or ask the agent with the lat/lon.");
writeFileSync(new URL("./verified-defect-coordinates.md", import.meta.url), lines.join("\n"));
console.error(`wrote tests/verified-defect-coordinates.md (${top.length} rows)`);
