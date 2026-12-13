// Drill into specific worst sidewalk-prism samples: identify own way vs source way.
import { RoadNet, loadWorld, demAt } from './road-network.mjs';

const nkey = (x, z) => (Math.round(x * 10) + 100000) * 400000 + (Math.round(z * 10) + 200000);
const isRealTunnel = (w, r) => (w.rFlags[r] & 8) !== 0 && (w.rLayer[r] < 0 || w.rCls[r] <= 1);
const nameOf = (w, r) => (w.rName[r] ? w.names[w.rName[r] - 1] : '') || `cls${w.rCls[r]}#${r}`;

const world = await loadWorld(() => {});
const net = new RoadNet(world);
const w = net.w, pts = w.rPts;

const CLS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'service', 'ped-path?', 'ped', 'path', 'cycle', 'hidden'];

function groundInfo(x, z) {
  const q = net.qGrid.get((Math.floor(x / 24) + 1000) * 4096 + Math.floor(z / 24) + 1000);
  let nearest = Infinity, height = demAt(w, x, z), src = 'dem', srcR = -1, srcI = -1, srcDist = -1, srcDeck = null;
  for (const pk of q ?? []) {
    const r = Math.floor(pk / 65536), i = pk % 65536;
    if (w.rCls[r] > 7 || (w.rFlags[r] & 4) || isRealTunnel(w, r)) continue;
    const s = w.rStart[r] + i, ax = pts[s * 2], az = pts[s * 2 + 1];
    const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (distance >= nearest || distance > net.halfAt(r, i, t) + 4) continue;
    nearest = distance; height = net.deckAt(r, i, t, x, z); src = 'road'; srcR = r; srcI = i; srcDist = distance; srcDeck = height;
  }
  return { height, src, srcR, srcI, nearest, srcDist, srcDeck };
}

// targets from the audit report (worst tilt locations)
const targets = [
  { label: '1st Avenue', x: 2006.8, z: -238, ownR: 7442 },
  { label: 'East 42nd Street', x: 1272.5, z: 1002.1, ownR: null },
  { label: 'Audubon Avenue', x: 4389.9, z: -9887, ownR: null },
  { label: 'West 155th Street', x: 3134.1, z: -8423.3, ownR: null },
  { label: 'Riverside Drive', x: 3537.4, z: -9861.5, ownR: null },
  { label: 'Adam Clayton Powell', x: 4260.2, z: -7760, ownR: null },
];

for (const t of targets) {
  const info = groundInfo(t.x, t.z);
  console.log('---', t.label, `(${t.x}, ${t.z})`);
  if (info.src === 'road') {
    const r = info.srcR, i = info.srcI;
    const s = w.rStart[r] + i;
    console.log('  source way:', nameOf(w, r), `r=${r} seg=${i}`, 'cls=' + w.rCls[r], `(${CLS[w.rCls[r]]})`, 'flags=' + w.rFlags[r], 'bridge=' + !!(w.rFlags[r] & 4), 'layer=' + w.rLayer[r], 'lanes=' + w.rLanes[r], 'widthTag=' + w.rWidthTag[r]);
    console.log('  src deck=' + info.height.toFixed(2), 'dist=' + info.srcDist.toFixed(1), 'half=' + net.halfAt(r, i, 0.5).toFixed(1));
    console.log('  src seg endpoints: (' + pts[s * 2].toFixed(1) + ',' + pts[s * 2 + 1].toFixed(1) + ') -> (' + pts[(s + 1) * 2].toFixed(1) + ',' + pts[(s + 1) * 2 + 1].toFixed(1) + ')', 'y=' + net.y[s].toFixed(2) + '/' + net.y[s + 1].toFixed(2));
  } else console.log('  source: DEM', info.height.toFixed(2));
  // find own way (the way whose curb produced the sample): nearest drawn surface way centerline
  let best = { d: 1e9 };
  const q = net.qGrid.get((Math.floor(t.x / 24) + 1000) * 4096 + Math.floor(t.z / 24) + 1000);
  for (const pk of q ?? []) {
    const r = Math.floor(pk / 65536), i = pk % 65536;
    const s = w.rStart[r] + i;
    const ax = pts[s * 2], az = pts[s * 2 + 1];
    const dx = pts[(s + 1) * 2] - ax, dz = pts[(s + 1) * 2 + 1] - az;
    const tt = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(t.x - ax - dx * tt, t.z - az - dz * tt);
    if (d < best.d) best = { d, r, i, tt };
  }
  if (best.r !== undefined) {
    const s = w.rStart[best.r] + best.i;
    console.log('  nearest way :', nameOf(w, best.r), `r=${best.r}`, 'cls=' + w.rCls[best.r], 'flags=' + w.rFlags[best.r], 'dist=' + best.d.toFixed(1), 'ownDeck=' + net.deckAt(best.r, best.i, best.tt, t.x, t.z).toFixed(2));
    // list ALL qualifying roads within their half+4 of the target, sorted by distance
    const cands = [];
    for (const pk of q ?? []) {
      const r = Math.floor(pk / 65536), i = pk % 65536;
      if (w.rCls[r] > 7 || (w.rFlags[r] & 4) || isRealTunnel(w, r)) continue;
      const s2 = w.rStart[r] + i;
      const ax = pts[s2 * 2], az = pts[s2 * 2 + 1];
      const dx = pts[(s2 + 1) * 2] - ax, dz = pts[(s2 + 1) * 2 + 1] - az;
      const tt = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(t.x - ax - dx * tt, t.z - az - dz * tt);
      const half = net.halfAt(r, i, tt);
      if (d <= half + 4) cands.push({ r, i, d: +d.toFixed(1), half: +half.toFixed(1), deck: +net.deckAt(r, i, tt, t.x, t.z).toFixed(2), nm: nameOf(w, r), cls: w.rCls[r], br: !!(w.rFlags[r] & 4), lay: w.rLayer[r] });
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands.slice(0, 6)) console.log('    cand:', JSON.stringify(c));
  }
}
