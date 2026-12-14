// Lateral cross-sections: deck (sidewalk prism top) vs OLD vs NEW rendered ground.
// Usage: node tests/sidewalk-cross-section.mjs > /tmp/cross-sections.json
import { RoadNet, loadWorld, demAt, landAt } from "./road-network.mjs";

const isRealTunnel = (w, r) => (w.rFlags[r] & 8) !== 0 && (w.rLayer[r] < 0 || w.rCls[r] <= 1);
const world = await loadWorld(() => {});
const net = new RoadNet(world);
const w = net.w, pts = w.rPts;
const SIDEWALK = 0.22;

// Verbatim replay of the pre-fix ground rule (winner-takes-all nearest road within half+4).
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

function nearestSeg(name, px, pz) {
  let best = null, bd = Infinity;
  for (let r = 0; r < w.nR; r++) {
    if (!w.rName[r] || w.names[w.rName[r] - 1] !== name) continue;
    if (w.rCls[r] > 7 || !net.isDrawn(r)) continue;
    const s = w.rStart[r], n = w.rN[r];
    for (let i = 0; i + 1 < n; i++) {
      const ax = pts[(s + i) * 2], az = pts[(s + i) * 2 + 1];
      const bx = pts[(s + i + 1) * 2], bz = pts[(s + i + 1) * 2 + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(px - ax - dx * t, pz - az - dz * t);
      if (d < bd) { bd = d; best = { r, seg: i, t }; }
    }
  }
  return best;
}

// sites: label + either explicit [way, seg, t, sgn] or a point lookup [name, x, z]
const SITES = [
  { label: "Lexington Ave (typical flat street)", way: 5319, seg: 1, t: 0.5, sgn: 1, maxD: 18 },
  { label: "Times Square / West 44th St (screenshot MAP 77,147)", lookup: ["West 44th Street", 77, 147], sgn: 1, maxD: 18 },
  { label: "Times Square / West 44th St (screenshot MAP 112,155)", lookup: ["West 44th Street", 112, 155], sgn: -1, maxD: 18 },
  { label: "Audubon Ave (old: tilted prism vs expressway)", way: 15123, seg: 9, t: 0.43, sgn: 1, maxD: 18 },
  { label: "Riverside Dr (old: seam worst spot)", way: 15397, seg: 9, t: 0.38, sgn: 1, maxD: 20 },
  { label: "Riverside Dr (old: lateral crease worst spot)", lookup: ["Riverside Drive", 3562.9, -9812.8], sgn: 1, maxD: 22 },
  { label: "Fort Tryon Pl (road in cut below DEM)", way: 15807, seg: 7, t: 0.29, sgn: -1, maxD: 18 },
  { label: "West 155th St (duplicate ways 7.4 m apart)", way: 15463, seg: 1, t: 1.0, sgn: 1, maxD: 18 },
  { label: "East 42nd St (Tudor City Pl cliff)", way: 6266, seg: 0, t: 0.33, sgn: 1, maxD: 18 },
];

const out = [];
for (const site of SITES) {
  let { way: r, seg, t, sgn, maxD, label } = site;
  if (site.lookup) {
    const found = nearestSeg(site.lookup[0], site.lookup[1], site.lookup[2]);
    if (!found) { out.push({ label, error: "lookup failed" }); continue; }
    r = found.r; seg = found.seg; t = found.t;
  }
  const s = w.rStart[r] + seg;
  const ax = pts[s * 2], az = pts[s * 2 + 1];
  const bx = pts[(s + 1) * 2], bz = pts[(s + 1) * 2 + 1];
  const L = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * sgn, nz = dx * sgn;
  const cx = ax + dx * L * t, cz = az + dz * L * t;
  const half = net.halfAt(r, seg, t);
  const deck = net.deckAt(r, seg, t, cx, cz) + SIDEWALK;
  const name = w.rName[r] ? w.names[w.rName[r] - 1] : `way#${r}`;
  const prof = [];
  for (let d = -maxD; d <= maxD; d += 0.5) {
    const x = cx + nx * d, z = cz + nz * d;
    if (d !== 0 && !landAt(w, x, z)) { prof.push(null); continue; }
    prof.push({
      d: +d.toFixed(2),
      old: +(oldGroundY(x, z) + SIDEWALK).toFixed(3),
      neu: +(net.groundRoadY(x, z) + SIDEWALK).toFixed(3),
      dem: +(demAt(w, x, z) + SIDEWALK).toFixed(3),
    });
  }
  out.push({ label, street: name, r, seg, t: +t.toFixed(3), sgn, half: +half.toFixed(2), deck: +deck.toFixed(3), profile: prof });
}
console.log(JSON.stringify(out, null, 1));
