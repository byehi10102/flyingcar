// Verifies that the HUD minimap coordinates correspond to real locations in the 3D world.
//
// The minimap has two independent code paths that must agree:
//   renderer (ManhattanCity.buildMinimap): image pixel = (world - origin) * k, k = 2W/(x1-x0)
//   HUD (SupercarAvionicsHud.Minimap):     px = (x-x0)/(x1-x0)*w, py = (z-z0)/(z1-z0)*h
// plus the x,z readout is the raw telemetry position (same coords as __dbg.tp).
//
// Checks per point:
//   M1 px/py round-trips to world x/z exactly, and matches the renderer's native pixel
//   M2 the coordinate exists in the 3D world: rendered land there, or a road ribbon
//      (nearest road within half + 2 m)
//   M3 if the point's own street is drawn on the minimap (cls <= 5), the minimap has
//      ink at that pixel (road stroke covers it within its world-space line width)
//   M4 land/water agreement: minimap fill (point-in-polygon of w.land) matches the
//      3D world's landAt at the coordinate
//
// Usage: node tests/minimap-correspondence.mjs   (writes tests/minimap-correspondence.png)
import { writeFileSync, readFileSync } from "node:fs";
import { RoadNet, loadWorld, landAt } from "./road-network.mjs";

const world = await loadWorld(() => {});
const net = new RoadNet(world);
const w = net.w, pts = w.rPts;

// ---- bounds exactly as buildMinimap: land + roads + active (bikenyc) model footprints ----
let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
const grow = (x, z) => {
  x0 = Math.min(x0, x); x1 = Math.max(x1, x);
  z0 = Math.min(z0, z); z1 = Math.max(z1, z);
};
for (const L of world.land) for (let i = 0; i < L.pts.length; i += 2) grow(L.pts[i], L.pts[i + 1]);
for (let r = 0; r < w.nR; r++) {
  const s = w.rStart[r];
  for (let i = 0; i < w.rN[r]; i++) grow(pts[(s + i) * 2], pts[(s + i) * 2 + 1]);
}
const cb = readFileSync(new URL("../public/models/bikenyc-city.bin", import.meta.url));
const cab = cb.buffer.slice(cb.byteOffset, cb.byteOffset + cb.byteLength);
const cdv = new DataView(cab);
const cnB = cdv.getUint32(8, true), cnP = cdv.getUint32(12, true);
let coff = 16;
coff = (coff + (cnB + 1) * 4 + 3) & ~3;
const cpolyStart = new Uint32Array(cab, coff, cnP + 1);
coff = (coff + (cnP + 1) * 4 + 3) & ~3;
const ctotal = cpolyStart[cnP];
const cpts = new Float32Array(cab, coff, ctotal * 2);
for (let i = 0; i < ctotal * 2; i += 2) grow(cpts[i], cpts[i + 1]);
x0 -= 300; x1 += 300; z0 -= 300; z1 += 300;
const W = 260, H = Math.round((W * (z1 - z0)) / (x1 - x0));
const k = (W * 2) / (x1 - x0);
// ---- display exactly as Minimap component (full size) ----
const wDisp = 152, maxH = 999;
const rawH = Math.round((wDisp * (z1 - z0)) / (x1 - x0));
const hDisp = Math.min(maxH, rawH);
// compact display (clamped height) — checked too
const wC = 86, hC = Math.min(118, Math.round((wC * (z1 - z0)) / (x1 - x0)));

const toPx = (x, z) => [((x - x0) / (x1 - x0)) * wDisp, ((z - z0) / (z1 - z0)) * hDisp];
const toPxCompact = (x, z) => [((x - x0) / (x1 - x0)) * wC, ((z - z0) / (z1 - z0)) * hC];
const fromPx = (px, py) => [x0 + (px / wDisp) * (x1 - x0), z0 + (py / hDisp) * (z1 - z0)];

// ---- helpers ----
function nearestRoad(x, z) {
  let best = null, bd = Infinity;
  const cx = Math.floor(x / 24) + 1000, cz = Math.floor(z / 24) + 1000;
  const seen = new Set();
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const pk of net.qGrid.get((cx + a) * 4096 + (cz + b)) ?? []) {
      if (seen.has(pk)) continue; seen.add(pk);
      const r = Math.floor(pk / 65536), i = pk % 65536;
      if (w.rCls[r] > 7) continue;
      const s = w.rStart[r] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
      const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < bd) { bd = d; best = { r, i, t, d, half: net.halfAt(r, i, t), cls: w.rCls[r] }; }
    }
  }
  return best;
}
// distance to nearest cls<=5 polyline (the roads the minimap actually strokes)
function nearestDrawnRoad(x, z) {
  let bd = Infinity, br = -1;
  for (let r = 0; r < w.nR; r++) {
    if (w.rCls[r] > 5) continue;
    const s = w.rStart[r], n = w.rN[r];
    for (let i = 0; i + 1 < n; i++) {
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
      const dx = pts[(s + i + 1) * 2] - ax, dz = pts[(s + i + 1) * 2 + 1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < bd) { bd = d; br = r; }
    }
  }
  return { d: bd, r: br };
}
function inLandFill(x, z) { // matches buildMinimap: non-hole polygons only
  for (const L of world.land) {
    if (L.hole) continue;
    const p = L.pts; let inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if ((p[i + 1] > z) !== (p[j + 1] > z) &&
          x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
const nameOf = (r) => (w.rName[r] ? w.names[w.rName[r] - 1] : "") || `cls${w.rCls[r]}#${r}`;

// ---- test points ----
const rep = JSON.parse((await import("node:fs")).readFileSync(new URL("./sidewalk-audit-report.json", import.meta.url), "utf8"));
const defects = [];
for (const row of rep.rows) {
  if (row.maxTilt > 0.5 && row.worstTilt) defects.push({ label: `${row.street} seam`, x: row.worstTilt.x, z: row.worstTilt.z, kind: "defect" });
  if (row.maxCrease > 4 && row.worstCrease && row.worstCrease.atDist <= 12) defects.push({ label: `${row.street} step`, x: row.worstCrease.x, z: row.worstCrease.z, kind: "defect" });
}
defects.length = Math.min(defects.length, 40);

// bridge midpoint control: pick a named bridge way
let bridgeCtrl = null;
for (let r = 0; r < w.nR && !bridgeCtrl; r++) {
  const nm = nameOf(r);
  if (/Bridge$/.test(nm) && w.rCls[r] <= 2 && (w.rFlags[r] & 4)) {
    const s = w.rStart[r], i = Math.floor((w.rN[r] - 1) / 2);
    bridgeCtrl = { label: `${nm} midpoint`, x: (pts[(s + i) * 2] + pts[(s + i + 1) * 2]) / 2, z: (pts[(s + i) * 2 + 1] + pts[(s + i + 1) * 2 + 1]) / 2, kind: "control", expectLand: null, expectRoad: true };
  }
}
const controls = [
  { label: "Times Square (world origin 0,0)", x: 0, z: 0, kind: "control", expectLand: true, expectRoad: true },
  { label: "Screenshot MAP 77,147 (West 44th St sidewalk)", x: 77, z: 147, kind: "control", expectLand: true, expectRoad: false },
  { label: "Screenshot MAP 112,155 (West 44th St sidewalk)", x: 112, z: 155, kind: "control", expectLand: true, expectRoad: false },
  { label: "Central Park center", x: 1680, z: -2732, kind: "control", expectLand: true, expectRoad: false },
  { label: "Hudson River (water)", x: -2068, z: -3554, kind: "control", expectLand: false, expectRoad: false },
  bridgeCtrl,
].filter(Boolean);

const all = [...defects, ...controls];
const results = [];
for (const p of all) {
  const { x, z } = p;
  // M1
  const [px, py] = toPx(x, z);
  const [rx, rz] = fromPx(px, py);
  const roundTrip = Math.hypot(rx - x, rz - z);
  const nativeX = (x - x0) * k, nativeY = (z - z0) * k;
  const dispFromNativeX = (nativeX / (W * 2)) * wDisp;
  const dispFromNativeY = (nativeY / (H * 2)) * hDisp;
  const m1 = roundTrip < 1e-6 && Math.abs(dispFromNativeX - px) < 1e-6 && Math.abs(dispFromNativeY - py) <= hDisp / (H * 2) * 0.5 + 1e-6;
  // compact path too
  const [pxc, pyc] = toPxCompact(x, z);
  const m1c = Math.abs((nativeX / (W * 2)) * wC - pxc) < 1e-6 && Math.abs((nativeY / (H * 2)) * hC - pyc) <= hC / (H * 2) * 0.5 + 1e-6;

  // M2 — coordinate exists in the 3D world: land or a road ribbon. Water controls
  // must have neither.
  const nr = nearestRoad(x, z);
  const onLand3D = landAt(world, x, z);
  const hasRibbon = !!nr && nr.d <= nr.half + 2;
  const m2 = p.expectLand === false ? (!onLand3D && !hasRibbon) : (onLand3D || hasRibbon);

  // M3 — only meaningful for points that should show a road (defects sit on their own
  // street's band; controls declare expectRoad). Minor streets (cls6/7) and parks/water
  // are not stroked on the minimap by design — skipped with a note.
  let m3 = true, m3note = "";
  if (p.expectRoad === true && (!nr || nr.cls > 5)) {
    m3 = false; m3note = "expected a minimap road here but none found";
  } else if (nr && nr.cls <= 5 && (p.kind === "defect" || p.expectRoad === true)) {
    const strokeHalfM = (nr.cls <= 2 ? 1.2 : nr.cls === 3 ? 0.9 : 0.6) / k; // world meters of half stroke
    const nd = nearestDrawnRoad(x, z);
    m3 = nd.d <= strokeHalfM + 1 / k; // +1 native px antialias slack
    m3note = `own cls${nr.cls}, dist to stroke ${nd.d.toFixed(1)} m, half-width ${strokeHalfM.toFixed(1)} m`;
  } else if (nr) {
    m3note = `own street cls${nr.cls} not stroked on minimap (by design)`;
  } else {
    m3note = "no road ribbon (water/void)";
  }

  // M4
  const fill = inLandFill(x, z);
  const m4 = p.expectLand != null ? fill === p.expectLand && onLand3D === p.expectLand : fill === onLand3D;

  results.push({
    label: p.label, kind: p.kind, x: +x.toFixed(1), z: +z.toFixed(1),
    px: +px.toFixed(2), py: +py.toFixed(2),
    nearest3D: nr ? `${nameOf(nr.r)} d=${nr.d.toFixed(1)} cls=${nr.cls}` : null,
    checks: { M1: m1 && m1c, M2: m2, M3: m3, M4: m4 },
    m3note, ok: m1 && m1c && m2 && m3 && m4,
  });
}

const pass = { M1: 0, M2: 0, M3: 0, M4: 0 };
for (const r of results) for (const [kk, vv] of Object.entries(r.checks)) if (vv) pass[kk]++;
console.log(JSON.stringify({
  bounds: { x0, z0, x1, z1 }, native: { W: W * 2, H: H * 2, k: +k.toFixed(6) },
  display: { w: wDisp, h: hDisp, rawH, clamped: rawH > maxH }, compact: { w: wC, h: hC },
  total: results.length, pass,
  failed: results.filter((r) => !r.ok),
}, null, 1));

// ---- export geometry + points for the visual check ----
const roads = [];
for (let r = 0; r < w.nR; r++) {
  if (w.rCls[r] > 5) continue;
  const s = w.rStart[r], n = w.rN[r];
  if (n < 2) continue;
  const line = [];
  for (let i = 0; i < n; i++) line.push([+pts[(s + i) * 2].toFixed(1), +pts[(s + i) * 2 + 1].toFixed(1)]);
  roads.push({ cls: w.rCls[r], line });
}
const land = world.land.filter((L) => !L.hole).map((L) => {
  const out = [];
  for (let i = 0; i < L.pts.length; i += 2) out.push([+L.pts[i].toFixed(1), +L.pts[i + 1].toFixed(1)]);
  return out;
});
writeFileSync(new URL("./minimap-correspondence.json", import.meta.url), JSON.stringify({
  bounds: { x0, z0, x1, z1 },
  roads, land,
  points: results.map((r) => ({ label: r.label, kind: r.kind, x: r.x, z: r.z, px: r.px, py: r.py, ok: r.ok })),
}));
console.error(`wrote tests/minimap-correspondence.json (${roads.length} roads, ${results.length} points)`);
