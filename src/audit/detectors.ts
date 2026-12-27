import type { AuditBuilding, AuditFlag, AuditRoad, AuditSite, AuditSeverity } from './types';

const CELL = 32;

export function hashId(...parts: Array<string | number>): string {
  let h = 2166136261;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'f' + (h >>> 0).toString(36) + parts.slice(1).join('').replace(/[^a-z0-9]/gi, '').slice(0, 10);
}

export function pointAlong(edge: AuditRoad, s: number): { x: number; z: number; dx: number; dz: number; s: number } {
  const pts = edge.pts, at = edge.at;
  const total = edge.len;
  const sc = Math.min(total, Math.max(0, s));
  let lo = 0, hi = at.length - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (at[mid] <= sc) lo = mid; else hi = mid; }
  const span = at[hi] - at[lo] || 1;
  const t = Math.min(1, Math.max(0, (sc - at[lo]) / span));
  const ax = pts[lo * 2], az = pts[lo * 2 + 1], bx = pts[hi * 2], bz = pts[hi * 2 + 1];
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: bx - ax, dz: bz - az, s: sc };
}

export function nearestOnEdge(edge: AuditRoad, x: number, z: number): { s: number; d: number; side: number; x: number; z: number; dx: number; dz: number } {
  const pts = edge.pts, at = edge.at;
  let best = { s: 0, d: Infinity, side: 0, x: 0, z: 0, dx: 0, dz: 0 };
  for (let i = 0; i + 1 < pts.length / 2; i++) {
    const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) {
      const L = Math.sqrt(l2);
      best = {
        s: at[i] + (at[i + 1] - at[i]) * t, d,
        side: ((x - ax) * -dz + (z - az) * dx) / L,
        x: px, z: pz, dx, dz,
      };
    }
  }
  return best;
}

interface Seg {
  e: AuditRoad;
  ax: number; az: number; bx: number; bz: number;
  dx: number; dz: number; l2: number; len: number;
  s0: number; s1: number;
}

export class SegIndex {
  private map = new Map<number, Seg[]>();
  constructor(edges: AuditRoad[], filter?: (e: AuditRoad) => boolean) {
    for (const e of edges) {
      if (filter && !filter(e)) continue;
      const pts = e.pts, at = e.at;
      for (let i = 0; i + 1 < pts.length / 2; i++) {
        const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        const seg: Seg = { e, ax, az, bx, bz, dx, dz, l2: l2 || 1, len: Math.sqrt(l2) || 1, s0: at[i], s1: at[i + 1] };
        for (let cx = Math.floor(Math.min(ax, bx) / CELL); cx <= Math.floor(Math.max(ax, bx) / CELL); cx++) {
          for (let cz = Math.floor(Math.min(az, bz) / CELL); cz <= Math.floor(Math.max(az, bz) / CELL); cz++) {
            const k = (cx + 8192) * 16384 + (cz + 8192);
            let list = this.map.get(k); if (!list) this.map.set(k, (list = []));
            list.push(seg);
          }
        }
      }
    }
  }
  /** Calls back for every segment within radius r of (x,z) (bucket query, so some extra are returned). */
  near(x: number, z: number, r: number, cb: (hit: { e: AuditRoad; d: number; side: number; s: number; x: number; z: number; dx: number; dz: number; t: number }) => void): void {
    const seen = new Set<Seg>();
    const c0x = Math.floor((x - r) / CELL), c1x = Math.floor((x + r) / CELL);
    const c0z = Math.floor((z - r) / CELL), c1z = Math.floor((z + r) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const list = this.map.get((cx + 8192) * 16384 + (cz + 8192));
      if (!list) continue;
      for (const s of list) {
        if (seen.has(s)) continue;
        seen.add(s);
        const t = s.l2 ? Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2)) : 0;
        const px = s.ax + s.dx * t, pz = s.az + s.dz * t;
        const d = Math.hypot(x - px, z - pz);
        if (d > r) continue;
        cb({ e: s.e, d, side: ((x - s.ax) * -s.dz + (z - s.az) * s.dx) / s.len, s: s.s0 + (s.s1 - s.s0) * t, x: px, z: pz, dx: s.dx, dz: s.dz, t });
      }
    }
  }
  nearBox(x0: number, z0: number, x1: number, z1: number, r: number, cb: (hit: { e: AuditRoad; d: number; side: number; s: number; x: number; z: number; dx: number; dz: number; t: number }) => void): void {
    const seen = new Set<Seg>();
    const c0x = Math.floor((x0 - r) / CELL), c1x = Math.floor((x1 + r) / CELL);
    const c0z = Math.floor((z0 - r) / CELL), c1z = Math.floor((z1 + r) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const list = this.map.get((cx + 8192) * 16384 + (cz + 8192));
      if (!list) continue;
      for (const s of list) {
        if (seen.has(s)) continue;
        seen.add(s);
        // True distance between the segment and the axis-aligned query box: min over
        // segment-endpoint→box and box-corner→segment pairs (exact for a convex box/segment).
        const distPointBox = (px: number, pz: number) => Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(z0 - pz, 0, pz - z1));
        const distPointSeg = (px: number, pz: number) => {
          const t = s.l2 ? Math.min(1, Math.max(0, ((px - s.ax) * s.dx + (pz - s.az) * s.dz) / s.l2)) : 0;
          return Math.hypot(px - (s.ax + s.dx * t), pz - (s.az + s.dz * t));
        };
        let d = Math.min(distPointBox(s.ax, s.az), distPointBox(s.bx, s.bz));
        for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) d = Math.min(d, distPointSeg(cx, cz));
        if (d > r) continue;
        const bx = (x0 + x1) / 2, bz = (z0 + z1) / 2;
        const t = s.l2 ? Math.min(1, Math.max(0, ((bx - s.ax) * s.dx + (bz - s.az) * s.dz) / s.l2)) : 0;
        const px = s.ax + s.dx * t, pz = s.az + s.dz * t;
        const side = ((bx - s.ax) * -s.dz + (bz - s.az) * s.dx) / s.len;
        cb({ e: s.e, d, side, s: s.s0 + (s.s1 - s.s0) * t, x: px, z: pz, dx: s.dx, dz: s.dz, t });
      }
    }
  }
}

function pointInRing(ring: Float32Array, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const zi = ring[i + 1], zj = ring[j + 1];
    if (zi > z !== zj > z && x < ((ring[j] - ring[i]) * (z - zi)) / (zj - zi) + ring[i]) inside = !inside;
  }
  return inside;
}

function insideBuilding(b: AuditBuilding, x: number, z: number): boolean {
  if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
  for (const r of b.rings) if (pointInRing(r, x, z)) return true;
  return false;
}

function levelOf(e: AuditRoad, s: number): number | null {
  return e.elevated ? e.levelAt(s) : null;
}

/**
 * Half-width on the side of the centerline a point falls on. The signed side normal (-dz, dx)
 * points right in the game frame (x east, z south), which is the site's `wr` side; side < 0 is wl.
 */
export function sideHalf(e: AuditRoad, side: number): number {
  return side >= 0 ? e.halfR : e.halfL;
}

function terrainOf(site: AuditSite, x: number, z: number): { height: number; type: string } {
  return site.terrainAt ? site.terrainAt(x, z) : site.groundAt(x, z, -1e9);
}

function surfaceLevel(site: AuditSite, x: number, z: number): number {
  return terrainOf(site, x, z).height;
}

function flag(
  site: AuditSite,
  cls: AuditFlag['class'],
  subtype: string,
  severity: AuditSeverity,
  x: number, y: number, z: number,
  heading: number,
  street: string | undefined,
  metrics: AuditFlag['metrics'],
  description: string,
): AuditFlag {
  return {
    id: hashId(cls, subtype, site.city, Math.round(x * 2), Math.round(z * 2), Math.round(y)),
    class: cls, subtype, severity, city: site.city,
    position: { x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2) },
    heading: +heading.toFixed(3), street: street || undefined,
    metrics, description, source: 'static', createdAt: Date.now(),
  };
}

// ------------------------------------------------------------------ road bumps
export function auditRoadBumps(site: AuditSite, progress?: (m: string) => void): AuditFlag[] {
  const out: AuditFlag[] = [];
  const SURF = /^(residential|secondary|tertiary|primary|unclassified|living_street|service)$/;
  let scanned = 0;
  for (const e of site.edges) {
    if (progress && (++scanned % 2000) === 0) progress(`Road elevation profiles ${scanned}/${site.edges.length}`);
    if (e.bridge || e.tunnel || e.elevated || !SURF.test(e.cls) || e.len < 24) continue;
    const n = Number.isFinite(e.len) ? Math.floor(e.len) : 0;
    if (n > 4000) continue;
    if (n < 16) continue;
    const ys = new Float32Array(n + 1);
    let water = 0, coarse = false;
    for (let i = 0; i <= n; i++) {
      const p = pointAlong(e, i);
      // Terrain outside the streamed detailed tiles falls back to the coarse global heightmap
      // (tens-of-metres cells, only meant for the far horizon), so a residual sampled there is
      // an artifact of the fallback, not the road mesh. Only judge detailed tiles.
      if (site.detailedAt && !site.detailedAt(p.x, p.z)) { coarse = true; break; }
      const g = terrainOf(site, p.x, p.z);
      if (g.type === 'WATER') water++;
      ys[i] = g.height;
    }
    if (coarse || water > n * 0.2) continue;
    // 41 m low-pass (30-50 m window per spec). Edge samples are mirror-extended so the
    // truncated window does not print a fake residual at the start/end of a straight slope.
    const W = 20;
    const mirror = (k: number) => k < 0 ? 2 * ys[0] - ys[Math.min(n, -k)] : k > n ? 2 * ys[n] - ys[Math.max(0, 2 * n - k)] : ys[k];
    const res = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      let sum = 0;
      for (let k = i - W; k <= i + W; k++) sum += mirror(k);
      res[i] = ys[i] - sum / (2 * W + 1);
    }
    const buckets = new Map<number, { i: number; v: number; fwhm: number; curv: number }>();
    // Ignore the first/last smoothing-window length: graph edges end at block junctions where
    // a one-sided window or mirror extension cannot distinguish a real bump from the hill's
    // own curvature.
    for (let i = W + 4; i < n - W - 4; i++) {
      const v = res[i];
      if (Math.abs(v) < 0.12) continue;
      if (Math.abs(v) < Math.abs(res[i - 1]) || Math.abs(v) < Math.abs(res[i + 1])) continue;
      let l = i, r = i;
      while (l > 0 && res[l] * Math.sign(v) > Math.abs(v) * 0.5) l--;
      while (r < n && res[r] * Math.sign(v) > Math.abs(v) * 0.5) r++;
      const fwhm = r - l;
      let curv = 0;
      for (let k = Math.max(1, i - 2); k <= Math.min(n - 1, i + 2); k++) curv = Math.max(curv, Math.abs(ys[k + 1] - 2 * ys[k] + ys[k - 1]));
      // Short-wavelength bump only: a residual peak whose span (FWHM) is < 8 m. Genuine hill
      // crests have residuals spread over tens of metres and must never be flagged.
      if (fwhm > 8) continue;
      const bucket = Math.round(i / 24);
      const prev = buckets.get(bucket);
      if (!prev || Math.abs(v) > Math.abs(prev.v)) buckets.set(bucket, { i, v, fwhm, curv });
    }
    for (const hit of buckets.values()) {
      const p = pointAlong(e, hit.i);
      const heading = Math.atan2(-p.dx, -p.dz);
      // Local grade on either side of the kink.
      const i0 = Math.max(0, hit.i - 6), i1 = Math.min(n, hit.i + 6);
      const gradeBefore = (ys[hit.i] - ys[i0]) / Math.max(1, hit.i - i0);
      const gradeAfter = (ys[i1] - ys[hit.i]) / Math.max(1, i1 - hit.i);
      out.push(flag(site, 'road-bump', 'crest-kink', Math.abs(hit.v) > 0.5 ? 'high' : Math.abs(hit.v) > 0.25 ? 'medium' : 'low',
        p.x, ys[hit.i], p.z, heading, e.name,
        { residual_m: +hit.v.toFixed(2), span_m: hit.fwhm, curvature: +hit.curv.toFixed(2), gradeBefore: +gradeBefore.toFixed(3), gradeAfter: +gradeAfter.toFixed(3), edge: e.id },
        `Short-wavelength road elevation kink: ${hit.v.toFixed(2)} m residual over a ${hit.fwhm} m span (41 m low-pass). Real hill grade preserved; the crest has a local speed-bump kink.`));
    }
  }
  // Width outliers: a street can legitimately have different widths along its length (dual
  // carriageways modelled as one-way halves beside full-width edges, multi-lane arterials that
  // widen), so compare each edge with peers on the SAME street, SAME lane count and SAME
  // direction first; fall back to street + direction, then the whole street. Only flag an
  // abrupt step: a wide outlier with no connected same-street continuation at a comparable
  // width is a mis-tagged junction stub, while a long wide stretch is real road.
  const widthOf = (e: AuditRoad) => e.halfL + e.halfR;
  const dirOf = (e: AuditRoad) => (e.oneway ? 1 : 0);
  const byName = new Map<string, AuditRoad[]>();
  const byGroup = new Map<string, AuditRoad[]>();
  const byNode = new Map<string, AuditRoad[]>();
  for (const e of site.edges) if (e.name && widthOf(e) > 0 && !e.elevated) {
    let l = byName.get(e.name); if (!l) byName.set(e.name, (l = [])); l.push(e);
    for (const key of [`${e.name}|${e.lanes}|${dirOf(e)}`, `${e.name}|d${dirOf(e)}`, e.name]) {
      let g = byGroup.get(key); if (!g) byGroup.set(key, (g = [])); g.push(e);
    }
    for (const k of [e.nodeA, e.nodeB]) {
      let n = byNode.get(k); if (!n) byNode.set(k, (n = [])); n.push(e);
    }
  }
  const medianOf = (list: AuditRoad[] | undefined, min: number) => {
    if (!list || list.length < min) return null;
    const w = list.map(widthOf).sort((a, b) => a - b);
    return w[w.length >> 1];
  };
  for (const [name, list] of byName) {
    if (list.length < 4) continue;
    for (const e of list) {
      const med = medianOf(byGroup.get(`${name}|${e.lanes}|${dirOf(e)}`), 4)
        ?? medianOf(byGroup.get(`${name}|d${dirOf(e)}`), 4)
        ?? medianOf(byGroup.get(name), 6);
      if (med === null || med < 4) continue;
      const w = widthOf(e);
      const diff = Math.abs(w - med) / 2;
      if (!(diff > Math.max(5, (med / 2) * 0.75))) continue;
      const next = [...(byNode.get(e.nodeA) ?? []), ...(byNode.get(e.nodeB) ?? [])];
      if (next.some((o) => o !== e && widthOf(o) >= w * 0.7)) continue;
      const p = pointAlong(e, e.len / 2);
      out.push(flag(site, 'road-bump', 'width-outlier', diff > 6 ? 'high' : 'medium',
        p.x, (levelOf(e, e.len / 2) ?? surfaceLevel(site, p.x, p.z)), p.z, Math.atan2(-p.dx, -p.dz), name,
        { width: +w.toFixed(1), medianWidth: +med.toFixed(1), diff: +diff.toFixed(1), lanes: e.lanes, edge: e.id },
        `Road width step on ${name}: ${w.toFixed(1)} m (${e.lanes} lane${e.lanes === 1 ? '' : 's'}) with no continuous same-width neighbour vs street peer median ${med.toFixed(1)} m.`));
    }
  }
  return out;
}

// ------------------------------------------------------------------ road graph
export function auditRoadGraph(site: AuditSite): AuditFlag[] {
  const out: AuditFlag[] = [];
  interface End { e: AuditRoad; end: 'a' | 'b'; x: number; z: number; lvl: number; elevated: boolean; heading: number; coarse: boolean; }
  const nodes = new Map<string, End[]>();
  const add = (key: string, v: End) => { let l = nodes.get(key); if (!l) nodes.set(key, (l = [])); l.push(v); };
  for (const e of site.edges) {
    const a0 = pointAlong(e, 0), a1 = pointAlong(e, e.len);
    const levelAtEnd = (s: number, p: { x: number; z: number }) => {
      const lv = levelOf(e, s);
      if (lv !== null) return { lvl: lv, coarse: false };
      // A surface street's level is its terrain; outside the streamed detailed tiles that query
      // falls back to the coarse far heightmap, which cannot be compared with a deck height.
      const coarse = !!(site.detailedAt && !site.detailedAt(p.x, p.z));
      return { lvl: coarse ? 0 : surfaceLevel(site, p.x, p.z), coarse };
    };
    const la = levelAtEnd(0, a0), lb = levelAtEnd(e.len, a1);
    add(e.nodeA, { e, end: 'a', x: a0.x, z: a0.z, lvl: la.lvl, elevated: e.elevated, heading: Math.atan2(-a0.dx, -a0.dz), coarse: la.coarse });
    add(e.nodeB, { e, end: 'b', x: a1.x, z: a1.z, lvl: lb.lvl, elevated: e.elevated, heading: Math.atan2(a1.dx, a1.dz), coarse: lb.coarse });
  }
  for (const list of nodes.values()) {
    const deg = list.length;
    if (deg >= 2) {
      const anyCoarse = list.some((v) => v.coarse);
      let min = list[0], max = list[0];
      for (const v of list) { if (v.lvl < min.lvl) min = v; if (v.lvl > max.lvl) max = v; }
      const diff = max.lvl - min.lvl;
      if (!anyCoarse && diff > 0.3) {
        out.push(flag(site, 'road-graph', 'join-elevation', diff > 3 ? 'high' : 'medium',
          min.x, (min.lvl + max.lvl) / 2, min.z, Math.atan2(-(max.x - min.x), -(max.z - min.z)),
          max.e.name || min.e.name,
          { diff_m: +diff.toFixed(2), high: +max.lvl.toFixed(2), low: +min.lvl.toFixed(2), degree: deg, highEdge: max.e.id, lowEdge: min.e.id },
          `Road join height mismatch of ${diff.toFixed(2)} m (${max.e.name || max.e.id} joins ${min.e.name || min.e.id} at a different elevation).`));
      }
      if (deg === 2) {
        const [p, q] = list;
        const dot = Math.cos(p.heading) * Math.cos(q.heading) + Math.sin(p.heading) * Math.sin(q.heading);
        const turn = Math.acos(Math.max(-1, Math.min(1, dot)));
        // The two ends point away from the node; a straight continuation is ~180° apart.
        // Only a fold-back (both leaving in nearly the same direction) is a heading mismatch.
        // A node whose third connection was cut at the tile-coverage edge is not a real fold.
        const cutP = !!site.isCutNode && site.isCutNode(p.end === 'a' ? p.e.nodeA : p.e.nodeB);
        const cutQ = !!site.isCutNode && site.isCutNode(q.end === 'a' ? q.e.nodeA : q.e.nodeB);
        if (turn < 0.35 && !p.elevated && !q.elevated && !cutP && !cutQ) {
          out.push(flag(site, 'road-graph', 'heading-mismatch', 'low', p.x, p.lvl, p.z, p.heading, p.e.name || q.e.name,
            { angle_deg: +(turn * 180 / Math.PI).toFixed(1), edgeA: p.e.id, edgeB: q.e.id },
            `Two connected road ends leave in nearly the same direction (${(turn * 180 / Math.PI).toFixed(1)}° apart).`));
        }
      }
      continue;
    }
    // deg === 1: dangling end checks. Ends outside the modelled tile coverage have no real
    // terrain query (the site reports water there), so they are not judged.
    const v = list[0];
    if (site.inBounds && !site.inBounds(v.x, v.z)) continue;
    if (site.isCutNode && site.isCutNode(v.end === 'a' ? v.e.nodeA : v.e.nodeB)) continue;
    const terr = terrainOf(site, v.x, v.z);
    if (v.elevated && v.lvl - terr.height > 2.0 && terr.type !== 'WATER') {
      out.push(flag(site, 'road-graph', 'dangling-elevated', 'high', v.x, v.lvl, v.z, v.heading, v.e.name,
        { deckY: +v.lvl.toFixed(2), groundY: +terr.height.toFixed(2), drop: +(v.lvl - terr.height).toFixed(2), edge: v.e.id },
        `Elevated road end has no connection and drops ${(v.lvl - terr.height).toFixed(1)} m to the ground below.`));
    } else if (terr.type === 'WATER' && !v.e.bridge) {
      out.push(flag(site, 'road-graph', 'dead-end-water', 'medium', v.x, v.lvl, v.z, v.heading, v.e.name,
        { groundY: +terr.height.toFixed(2), edge: v.e.id },
        'Road segment ends in water with no bridge or continuation.'));
    }
  }
  // Unreachable components from spawn.
  const spawnKey = (() => {
    let best = '', bd = Infinity;
    for (const [key, list] of nodes) {
      for (const v of list) {
        const d = Math.hypot(v.x - site.spawn.x, v.z - site.spawn.z);
        if (d < bd) { bd = d; best = key; }
      }
    }
    return best;
  })();
  const adj = new Map<string, Set<string>>();
  for (const e of site.edges) {
    if (!adj.has(e.nodeA)) adj.set(e.nodeA, new Set());
    if (!adj.has(e.nodeB)) adj.set(e.nodeB, new Set());
    adj.get(e.nodeA)!.add(e.nodeB);
    adj.get(e.nodeB)!.add(e.nodeA);
  }
  const seen = new Set<string>([spawnKey]);
  const stack = [spawnKey];
  while (stack.length) {
    const n = stack.pop()!;
    for (const m of adj.get(n) || []) if (!seen.has(m)) { seen.add(m); stack.push(m); }
  }
  const unreach = new Set([...adj.keys()].filter((k) => !seen.has(k)));
  while (unreach.size) {
    const first = unreach.values().next().value as string;
    const comp: string[] = [];
    const st = [first]; unreach.delete(first);
    while (st.length) {
      const n = st.pop()!; comp.push(n);
      for (const m of adj.get(n) || []) if (unreach.delete(m)) st.push(m);
    }
    const list = nodes.get(comp[0]) || [];
    if (!list.length) continue;
    const v = list[0];
    if (site.inBounds && !site.inBounds(v.x, v.z)) continue;
    out.push(flag(site, 'road-graph', 'unreachable', 'medium', v.x, v.lvl, v.z, v.heading, v.e.name,
      { nodes: comp.length, edge: v.e.id },
      `${comp.length} connected road node(s) here are unreachable by pathfinding from the city spawn.`));
  }
  // Tunnel/bridge deck coverage: drivable surface must exist at the deck level all along each elevated road.
  let deckIdx = 0;
  for (const e of site.edges) {
    if (!e.elevated || e.len < 6) continue;
    deckIdx++;
    if (!Number.isFinite(e.len) || e.len > 4000) continue;
    if (deckIdx >= 420) console.log('[audit-rg] start', deckIdx, e.id, e.len, performance.now());
    const worst = { d: 0, x: 0, y: 0, z: 0, s: 0, bad: 0, n: 0 };
    for (let s = 0; s <= e.len; s += 2) {
      if (deckIdx >= 420 && (s % 40) === 0) console.log('[audit-rg]  s', deckIdx, e.id, s, performance.now());
      const p = pointAlong(e, s);
      const L = levelOf(e, s);
      if (L === null || !Number.isFinite(L)) continue;
      const g = site.groundAt(p.x, p.z, L);
      const d = Math.abs(g.height - L);
      const bad = d > 0.45 || g.type === 'WATER';
      worst.n++;
      if (bad) { worst.bad++; if (d > Math.abs(worst.d)) { worst.d = g.height - L; worst.x = p.x; worst.y = L; worst.z = p.z; worst.s = s; } }
    }
    if (worst.bad > Math.max(1, worst.n * 0.15)) {
      const p = worst.x ? { x: worst.x, z: worst.z } : pointAlong(e, worst.s);
      out.push(flag(site, 'road-graph', worst.d < -0.45 ? 'missing-deck' : 'deck-mismatch', 'high',
        p.x, worst.y, p.z, 0, e.name,
        { badSamples: worst.bad, samples: worst.n, worstDelta_m: +worst.d.toFixed(2), edge: e.id, bridge: e.bridge, tunnel: e.tunnel },
        `${e.bridge ? 'Bridge' : 'Tunnel'} has no matching drivable surface at its deck height along ${worst.bad}/${worst.n} samples (worst ${worst.d.toFixed(2)} m).`));
    }
  }
  return out;
}

// ------------------------------------------------------------------ props
export function auditProps(site: AuditSite, roads: SegIndex): AuditFlag[] {
  const out: AuditFlag[] = [];
  const props = site.props;
  if (!props.length) return out;
  // Building spatial index for containment checks.
  const bCell = 64;
  const bGrid = new Map<number, AuditBuilding[]>();
  for (const b of site.buildings) {
    for (let cx = Math.floor(b.x0 / bCell); cx <= Math.floor(b.x1 / bCell); cx++) {
      for (let cz = Math.floor(b.z0 / bCell); cz <= Math.floor(b.z1 / bCell); cz++) {
        const k = (cx + 4096) * 8192 + (cz + 4096);
        let l = bGrid.get(k); if (!l) bGrid.set(k, (l = [])); l.push(b);
      }
    }
  }
  const propGrid = new Map<number, number[]>();
  const pCell = 4;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const k = (Math.floor(p.x / pCell) + 8192) * 16384 + (Math.floor(p.z / pCell) + 8192);
    let l = propGrid.get(k); if (!l) propGrid.set(k, (l = [])); l.push(i);
  }
  const seenCluster = new Map<string, number>();
  const clusterFlag = (subtype: string, severity: AuditSeverity, x: number, y: number, z: number, street: string | undefined, metrics: AuditFlag['metrics'], desc: string, cellSize = 30) => {
    const key = `${subtype}:${Math.round(x / cellSize)}_${Math.round(z / cellSize)}`;
    const n = (seenCluster.get(key) || 0) + 1;
    seenCluster.set(key, n);
    if (n > 1) return;
    out.push(flag(site, 'prop-placement', subtype, severity, x, y, z, 0, street, metrics, desc));
  };
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.x < -9000 || p.x > 12000 || p.z < -12000 || p.z > 12000) continue;
    const isMast = p.kind === 'freeway-mast';
    const isTree = p.kind === 'tree';
    const candidates: Array<{ e: AuditRoad; d: number; s: number; level: number; side: number; half: number }> = [];
    roads.near(p.x, p.z, 36, (h) => {
      // Tile props/trees stand on the surface; a tunnel bore below the hill is not their road.
      if (h.e.tunnel) return;
      const lvl = levelOf(h.e, h.s);
      candidates.push({ e: h.e, d: h.d, s: h.s, level: lvl ?? NaN, side: h.side, half: sideHalf(h.e, h.side) });
    });
    if (!candidates.length) continue;
    candidates.sort((a, b) => a.d - b.d);
    let groundH = NaN;
    const propGround = () => {
      if (Number.isNaN(groundH)) groundH = terrainOf(site, p.x, p.z).height;
      return groundH;
    };
    for (const c of candidates) if (Number.isNaN(c.level)) c.level = propGround();
    const baseY = p.y ?? propGround();
    const topY = baseY + (p.height ?? (isTree ? 4 + (p.size ?? 4) * 0.5 : 4));
    // 1. Non-tree prop shaft passing through a drivable road deck (e.g. a lower-deck lamp mast through an upper bridge deck).
    if (!isTree) {
      let through: { c: typeof candidates[number]; clearance: number } | null = null;
      for (const c of candidates) {
        if (c.d > c.half + 0.6) continue;
        const clearance = c.level - baseY;
        if (c.level > baseY + 0.2 && c.level < topY - 0.4) { through = { c, clearance }; break; }
      }
      if (through) {
        clusterFlag(isMast ? 'lamp-through-deck' : 'prop-through-deck', 'high', p.x, through.c.level, p.z,
          through.c.e.name || site.edgeName(p.x, p.z),
          { prop: p.kind, baseY: +baseY.toFixed(2), topY: +topY.toFixed(2), deckY: +through.c.level.toFixed(2), clearance_m: +through.clearance.toFixed(2), distToCenter: +through.c.d.toFixed(2), roadHalf: +(through.c.half * 2).toFixed(1), edge: through.c.e.id },
          `${isMast ? 'Bridge/freeway lamp mast' : 'Prop'} based at ${baseY.toFixed(1)} m pokes ${(topY - through.c.level).toFixed(1)} m through the ${through.c.e.name || 'bridge'} deck at ${through.c.level.toFixed(1)} m, standing in the roadway.`, isMast ? 12 : 20);
        continue;
      }
    }
    // 2. Prop / mast standing well inside a carriageway at its own level (curb margin 1 m).
    const own = candidates.find((c) => c.d < c.half - 1.0 && Math.abs(c.level - baseY) < 1.5);
    if (own) {
      if (isTree && own.half - own.d < 2.0) continue;
      clusterFlag('prop-in-road', 'high', p.x, own.level, p.z, own.e.name,
        { prop: p.kind, distToCenter: +own.d.toFixed(2), roadHalf: +(own.half * 2).toFixed(1), intrusion_m: +(own.half - own.d).toFixed(1), edge: own.e.id },
        `${p.kind} stands ${own.d.toFixed(1)} m from the road centerline inside a ${(own.half * 2).toFixed(1)} m carriageway.`);
      continue;
    }
    // 3. Non-tree prop inside a building footprint.
    if (!isTree && !isMast) {
      const l = bGrid.get((Math.floor(p.x / bCell) + 4096) * 8192 + (Math.floor(p.z / bCell) + 4096));
      if (l) {
        for (const b of l) {
          if (baseY < b.top && insideBuilding(b, p.x, p.z)) {
            clusterFlag('prop-in-building', 'medium', p.x, baseY, p.z, site.edgeName(p.x, p.z),
              { prop: p.kind, building: b.id, buildingTop: +b.top.toFixed(1) },
              `${p.kind} is placed inside building ${b.id}.`, 20);
            break;
          }
        }
      }
    }
  }
  // 4. Props intersecting each other (non-tree pairs).
  const seenPair = new Set<string>();
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.kind === 'tree' || p.kind === 'freeway-mast') continue;
    const cx = Math.floor(p.x / pCell), cz = Math.floor(p.z / pCell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = propGrid.get((cx + dx + 8192) * 16384 + (cz + dz + 8192));
      if (!l) continue;
      for (const j of l) {
        if (j <= i) continue;
        const q = props[j];
        if (q.kind === 'tree' || q.kind === 'freeway-mast') continue;
        const d = Math.hypot(p.x - q.x, p.z - q.z);
        if (d < 0.5) {
          const key = `${Math.round((p.x + q.x) / 2 / 12)}_${Math.round((p.z + q.z) / 2 / 12)}`;
          if (seenPair.has(key)) continue;
          seenPair.add(key);
          out.push(flag(site, 'prop-placement', 'prop-overlap', 'low', (p.x + q.x) / 2, terrainOf(site, p.x, p.z).height, (p.z + q.z) / 2, 0, site.edgeName(p.x, p.z),
            { distance_m: +d.toFixed(2), a: p.kind, b: q.kind },
            `Two props (${p.kind}, ${q.kind}) intersect within ${d.toFixed(2)} m.`));
        }
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ intersections
export function auditIntersections(site: AuditSite, roads: SegIndex): AuditFlag[] {
  const out: AuditFlag[] = [];
  const decks = new SegIndex(site.edges, (e) => e.elevated && !e.tunnel && e.cls !== 'pedestrian');
  const isDeck = (e: AuditRoad) => e.elevated && !e.tunnel && e.cls !== 'pedestrian';
  // Buildings overlapping elevated road decks.
  for (const b of site.buildings) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    let best: { e: AuditRoad; d: number; deckY: number; s: number; margin: number } | null = null;
    decks.nearBox(b.x0, b.z0, b.x1, b.z1, 34, (h) => {
      if (!isDeck(h.e)) return;
      const deckY = levelOf(h.e, h.s);
      if (deckY === null) return;
      // Horizontal distance from the building box to the corridor must be inside the deck footprint
      // on the side of the deck the building sits (wl and wr often differ on ramps).
      const margin = Math.max(1, sideHalf(h.e, h.side) + h.e.walk + 0.6);
      if (h.d > margin) return;
      // A building whose top is within ~4.5 m of the deck surface (girders + clearance) intersects
      // the elevated structure; anything further below is a legitimate under-deck lot.
      if (b.top < deckY - 4.5 || b.base > deckY + 2) return;
      if (!best || h.d - margin < best.d - best.margin) best = { e: h.e, d: h.d, deckY, s: h.s, margin };
    });
    const deckHit = best as { e: AuditRoad; d: number; deckY: number; s: number; margin: number } | null;
    if (deckHit) {
      out.push(flag(site, 'intersection', 'building-under-deck', 'high', cx, deckHit.deckY, cz, 0, deckHit.e.name,
        { building: b.id, buildingTop: +b.top.toFixed(1), deckY: +deckHit.deckY.toFixed(1), clearance_m: +(deckHit.deckY - b.top).toFixed(1), distance_m: +deckHit.d.toFixed(1), edge: deckHit.e.id },
        `Building ${b.name || b.id} (top ${b.top.toFixed(1)} m) sits inside the elevated ${deckHit.e.name || 'road'} structure (deck ${deckHit.deckY.toFixed(1)} m).`));
    }
  }
  // Buildings intruding into a surface carriageway.
  for (const b of site.buildings) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    // Cheap prefilter: only buildings with a surface road nearby are worth testing.
    const cand = new Map<string, AuditRoad>();
    roads.nearBox(b.x0, b.z0, b.x1, b.z1, 36, (h) => { if (!h.e.elevated) cand.set(h.e.id, h.e); });
    if (!cand.size) continue;
    let hit: { e: AuditRoad; intrusion: number; d: number; y: number } | null = null;
    const consider = (vx: number, vz: number) => {
      for (const e of cand.values()) {
        if (e.elevated) continue;
        const n = nearestOnEdge(e, vx, vz);
        const half = sideHalf(e, n.side);
        const intrusion = half - n.d;
        if (intrusion < 0.8) continue;
        if (b.top < b.base + 0.5 || b.base > b.top) continue;
        const y = terrainOf(site, vx, vz).height;
        if (b.top < y + 1 || b.base > y + 8) continue;
        if (!hit || intrusion > (hit as { intrusion: number }).intrusion) hit = { e, intrusion, d: n.d, y };
      }
    };
    consider(cx, cz);
    for (const ring of b.rings) for (let i = 0; i < ring.length; i += 2) consider(ring[i], ring[i + 1]);
    // A road may run through the middle of a large footprint without touching its ring.
    for (const e of cand.values()) {
      for (let s = 0; s <= e.len; s += 4) {
        const p = pointAlong(e, s);
        if (p.x < b.x0 || p.x > b.x1 || p.z < b.z0 || p.z > b.z1) continue;
        if (!insideBuilding(b, p.x, p.z)) continue;
        const y = terrainOf(site, p.x, p.z).height;
        if (b.top < y + 1 || b.base > y + 8) continue;
        const n = nearestOnEdge(e, cx, cz);
        const half = sideHalf(e, n.side) + e.walk;
        if (!hit || half > (hit as { intrusion: number }).intrusion) hit = { e, intrusion: half, d: 0, y };
        break;
      }
    }
    const roadHit = hit as { e: AuditRoad; intrusion: number; d: number; y: number } | null;
    if (roadHit) {
      out.push(flag(site, 'intersection', 'building-in-road', 'high', cx, roadHit.y, cz, 0, roadHit.e.name,
        { building: b.id, intrusion_m: +roadHit.intrusion.toFixed(1), edge: roadHit.e.id },
        `Building ${b.name || b.id} footprint intrudes ${roadHit.intrusion.toFixed(1)} m into the ${roadHit.e.name || 'street'} carriageway.`));
    }
  }
  // Building/building overlaps (AABB prefilter, then ring containment).
  const cell = 64;
  const grid = new Map<number, number[]>();
  for (let i = 0; i < site.buildings.length; i++) {
    const b = site.buildings[i];
    if (b.x1 - b.x0 > 120 || b.z1 - b.z0 > 120) continue;
    for (let cx = Math.floor(b.x0 / cell); cx <= Math.floor(b.x1 / cell); cx++) {
      for (let cz = Math.floor(b.z0 / cell); cz <= Math.floor(b.z1 / cell); cz++) {
        const k = (cx + 4096) * 8192 + (cz + 4096);
        let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(i);
      }
    }
  }
  const pairs = new Set<string>();
  const ringArea = (b: AuditBuilding) => {
    let a = 0;
    for (const r of b.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
    return Math.abs(a) / 2;
  };
  for (const list of grid.values()) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const i = list[a], j = list[b];
      if (i === j) continue;
      const A = site.buildings[i], B = site.buildings[j];
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0);
      const oz = Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0);
      if (ox <= 1 || oz <= 1 || ox * oz < 30) continue;
      const key = i < j ? `${i}_${j}` : `${j}_${i}`;
      if (pairs.has(key)) continue;
      // Estimate real polygon overlap on a 5x5 grid inside the shared AABB.
      const bx0 = Math.max(A.x0, B.x0), bz0 = Math.max(A.z0, B.z0);
      const bx1 = Math.min(A.x1, B.x1), bz1 = Math.min(A.z1, B.z1);
      let both = 0, n = 0;
      for (let gx = 0; gx < 5; gx++) for (let gz = 0; gz < 5; gz++) {
        n++;
        const px = bx0 + ((gx + 0.5) / 5) * (bx1 - bx0);
        const pz = bz0 + ((gz + 0.5) / 5) * (bz1 - bz0);
        if (insideBuilding(A, px, pz) && insideBuilding(B, px, pz)) both++;
      }
      const overlapArea = (ox * oz * both) / n;
      if (overlapArea < 25) continue;
      const areaA = ringArea(A), areaB = ringArea(B);
      const smaller = Math.min(areaA, areaB);
      if (smaller > 0 && overlapArea < smaller * 0.15) continue;
      // Only report volumes that actually intersect in 3D: stacked/stepped building tiers that
      // merely touch vertically (same footprint, disjoint height bands) are one tower.
      const hA = A.top - A.base, hB = B.top - B.base;
      const vint = Math.min(A.top, B.top) - Math.max(A.base, B.base);
      const minH = Math.min(hA, hB);
      if (vint <= 0.5 || vint < minH * 0.5) continue;
      // Nested composite buildings: a taller tower tier rising out of a wider podium/annex is
      // one tiered building, and a much lower wing under a tall volume is a podium, not a
      // footprint collision.
      const inner = areaA <= areaB ? A : B, outer = areaA <= areaB ? B : A;
      if (overlapArea >= smaller * 0.9 && inner.top > outer.top + 1) continue;
      if (Math.max(hA, hB) > Math.min(hA, hB) * 1.8) continue;
      // Upper-storey volumes of one high-rise complex share their base and stack.
      if (Math.abs(A.base - B.base) < 2.5 && Math.min(A.top, B.top) > 50) continue;
      pairs.add(key);
      const x = (bx0 + bx1) / 2, z = (bz0 + bz1) / 2;
      out.push(flag(site, 'intersection', 'building-overlap', 'medium', x, Math.min(A.top, B.top), z, 0, site.edgeName(x, z),
        { a: A.id, b: B.id, overlap_m2: +overlapArea.toFixed(0), shareOfSmaller: smaller > 0 ? +(overlapArea / smaller).toFixed(2) : 1 },
        `Two building footprints overlap by ~${overlapArea.toFixed(0)} m² (${smaller > 0 ? Math.round((overlapArea / smaller) * 100) : 100}% of the smaller footprint).`));
    }
  }
  // Elevated decks buried below the terrain mid-span. Normal bridge approaches, ramps that
  // meet grade and tunnel portals legitimately touch the terrain, so only a deck whose middle
  // section drops BELOW the terrain (and is not a tunnel portal) is a deformity.
  const tunnelNodes = new Set<string>();
  for (const e of site.edges) if (e.tunnel) { tunnelNodes.add(e.nodeA); tunnelNodes.add(e.nodeB); }
  for (const e of site.edges) {
    if (!e.elevated || e.tunnel || e.cls === 'pedestrian' || e.len < 20) continue;
    if (tunnelNodes.has(e.nodeA) || tunnelNodes.has(e.nodeB)) continue;
    let buried = 0, total = 0;
    let worst: { x: number; z: number; deck: number; ground: number; clearance: number } | null = null;
    const s0 = e.len * 0.12, s1 = e.len * 0.88;
    for (let s = s0; s <= s1; s += 4) {
      const p = pointAlong(e, s);
      if (site.detailedAt && !site.detailedAt(p.x, p.z)) continue;
      const L = levelOf(e, s);
      if (L === null) continue;
      const terr = terrainOf(site, p.x, p.z);
      if (terr.type === 'WATER') continue;
      // If the "terrain" returned is itself another elevated deck covering this point (stacked
      // ramps / upper bridge deck), that is a multi-level overlap, not terrain burying the deck.
      let stacked = false;
      decks.near(p.x, p.z, 36, (h) => {
        if (stacked || h.e === e) return;
        if (h.d > sideHalf(h.e, h.side) + h.e.walk) return;
        const L2 = levelOf(h.e, h.s);
        if (L2 !== null && Math.abs(L2 - terr.height) < 0.8) stacked = true;
      });
      if (stacked) continue;
      total++;
      const clearance = L - terr.height;
      if (clearance < -0.2) {
        buried++;
        if (!worst || clearance < worst.clearance) worst = { x: p.x, z: p.z, deck: L, ground: terr.height, clearance };
      }
    }
    if (buried >= 1 && total > 0) {
      out.push(flag(site, 'intersection', 'deck-slices-terrain', 'high', worst!.x, worst!.deck, worst!.z, 0, e.name,
        { clearance_m: +worst!.clearance.toFixed(2), deckY: +worst!.deck.toFixed(2), groundY: +worst!.ground.toFixed(2), hits: buried, samples: total, edge: e.id },
        `Elevated deck ${e.name || e.id} is buried ${(-worst!.clearance).toFixed(1)} m below the terrain mid-span over ${buried}/${total} samples — the ground cuts through the bridge deck.`));
    }
  }
  return out;
}

// ------------------------------------------------------------------ collision coverage + guardrails
export function auditCollision(site: AuditSite, _roads: SegIndex): AuditFlag[] {
  const out: AuditFlag[] = [];
  let collisionTested = 0, collisionFailed = 0;
  for (const b of site.buildings) {
    if (b.top - b.base < 2.5) continue;
    // The site's building colliders are wall shells, so probe just inside the footprint edge
    // (a centre probe sits far from every wall and would always "pass").
    const ring = b.rings[0];
    if (!ring || ring.length < 6) continue;
    let cx = 0, cz = 0;
    for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cz += ring[i + 1]; }
    cx /= ring.length / 2; cz /= ring.length / 2;
    let probe: { x: number; z: number; y: number } | null = null;
    let hits = 0, tested = 0;
    for (let i = 0; i + 3 < ring.length && tested < 4; i += 2) {
      const ax = ring[i], az = ring[i + 1], bx = ring[i + 2], bz = ring[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 3) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const dx = cx - mx, dz = cz - mz, dl = Math.hypot(dx, dz) || 1;
      const px = mx + (dx / dl) * 0.25, pz = mz + (dz / dl) * 0.25;
      if (site.collidable && !site.collidable(px, pz)) continue;
      const terr = terrainOf(site, px, pz).height;
      const y0 = Math.max(terr, b.base) + 0.9;
      if (y0 > b.top - 0.8) continue;
      tested++;
      if (!probe) probe = { x: px, z: pz, y: y0 };
      if (site.collide(px, pz, 0.9, y0, y0 + 1.4)) { hits++; break; }
    }
    if (!probe) continue;
    collisionTested++;
    if (!hits) {
      collisionFailed++;
      out.push(flag(site, 'collision-coverage', 'building-no-hitbox', 'high', probe.x, probe.y, probe.z, 0, site.edgeName(probe.x, probe.z),
        { building: b.id, top: +b.top.toFixed(1), probeY: +probe.y.toFixed(1), width: +(b.x1 - b.x0).toFixed(1), depth: +(b.z1 - b.z0).toFixed(1), wallsTested: tested },
        `Building ${b.id} has no collision: car probes ${tested} wall(s) at ${probe.y.toFixed(1)} m pass straight through.`));
    }
  }
  // Elevated drivable edges need a barrier; probe just outside each deck edge.
  for (const e of site.edges) {
    if (!e.elevated || e.tunnel || e.len < 16) continue;
    let bad = 0, n = 0;
    let sample: { x: number; z: number; y: number; side: number } | null = null;
    for (let s = 8; s <= e.len - 8; s += 16) {
      const p = pointAlong(e, s);
      const L = levelOf(e, s);
      if (L === null) continue;
      const L2 = Math.hypot(p.dx, p.dz) || 1;
      const nx = -p.dz / L2, nz = p.dx / L2;
      for (const sign of [-1, 1]) {
        // nx/nz is the same right normal used for `side`, and side >= 0 is the wr / halfR side.
        const half = sign > 0 ? e.halfR : e.halfL;
        const px = p.x + nx * sign * (half + 1.1), pz = p.z + nz * sign * (half + 1.1);
        if (site.collidable && !site.collidable(px, pz)) continue;
        n++;
        const blocked = site.collide(px, pz, 0.6, L - 0.1, L + 1.1);
        if (!blocked) { bad++; if (!sample) sample = { x: px, z: pz, y: L, side: sign }; }
      }
    }
    if (bad > Math.max(0, n * 0.25) && sample) {
      out.push(flag(site, 'collision-coverage', 'no-guardrail', bad > 1 ? 'high' : 'medium', sample.x, sample.y, sample.z, 0, e.name,
        { openEdges: bad, probes: n, edge: e.id, bridge: e.bridge },
        `Elevated road ${e.name || e.id} has no barrier collider at its edge (${bad}/${n} edge probes are open — a car can drive off).`));
    }
  }
  if (collisionTested > 0 && collisionFailed > collisionTested * 0.5 && site.city === 'toronto') {
    // The Toronto collider only answers near loaded geometry; do not flood the report if the whole model is absent.
    return out.filter((f) => f.subtype !== 'building-no-hitbox');
  }
  return out;
}

// ------------------------------------------------------------------ multi-level overlap
export function auditMultiLevel(site: AuditSite, roads: SegIndex): AuditFlag[] {
  const out: AuditFlag[] = [];
  const seen = new Set<string>();
  for (const e of site.edges) {
    if (!e.elevated || e.tunnel || e.len < 10 || e.cls === 'pedestrian') continue;
    for (let s = 4; s <= e.len - 4; s += 8) {
      const p = pointAlong(e, s);
      // Terrain/deck queries outside the streamed detailed tiles use the coarse far heightmap;
      // only judge multi-level stacks where detailed tiles are loaded.
      if (site.detailedAt && !site.detailedAt(p.x, p.z)) continue;
      const L1 = levelOf(e, s);
      if (L1 === null) continue;
      const levels = new Map<number, { y: number; edge: AuditRoad }>();
      levels.set(Math.round(L1 / 2) * 2, { y: L1, edge: e });
      roads.near(p.x, p.z, 34, (h) => {
        if (h.e === e) return;
        const half = sideHalf(h.e, h.side) + h.e.walk;
        if (h.d > half + 1) return;
        let L2 = levelOf(h.e, h.s);
        if (L2 === null) L2 = terrainOf(site, p.x, p.z).height;
        if (Math.abs(L2 - L1) < 1.5) return;
        const key = Math.round(L2 / 2) * 2;
        if (!levels.has(key)) levels.set(key, { y: L2, edge: h.e });
      });
      if (levels.size < 2) continue;
      const sorted = [...levels.values()].sort((a, b) => a.y - b.y);
      const cellKey = `${Math.round(p.x / 20)}_${Math.round(p.z / 20)}`;
      if (seen.has(cellKey)) continue;
      let issue: { kind: string; y: number; got: number; expect: number } | null = null;
      for (let k = 0; k < sorted.length && !issue; k++) {
        const L = sorted[k].y;
        const at = site.groundAt(p.x, p.z, L + 0.35);
        // Sub-metre differences are parallel/overlapping ramp surfaces at effectively the same
        // grade, not a level-snap between stacked decks.
        if (Math.abs(at.height - L) > 0.9 && at.type !== 'WATER') {
          issue = { kind: 'level-mismatch', y: L, got: at.height, expect: L };
          break;
        }
        if (k > 0) {
          // From just below this level, the query must not snap up to a deck above the car.
          const below = sorted[k - 1].y;
          const q = site.groundAt(p.x, p.z, below + 0.4);
          if (q.height > below + 0.9) {
            issue = { kind: 'snap-up', y: below, got: q.height, expect: below };
            break;
          }
        }
      }
      if (issue) {
        seen.add(cellKey);
        out.push(flag(site, 'multi-level', issue.kind, 'high', p.x, issue.y, p.z, 0, e.name,
          { levels: sorted.map((v) => +v.y.toFixed(1)).join(','), expectedY: +issue.expect.toFixed(2), returnedY: +issue.got.toFixed(2), edges: sorted.map((v) => v.edge.id).join(',') },
          `Stacked drivable surfaces at this point (${sorted.map((v) => v.y.toFixed(1)).join(' m / ')} m): ground query at y=${issue.y.toFixed(1)} returned ${issue.got.toFixed(1)} m (${issue.kind}), so the car can snap between levels.`));
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ whole-city static run
export async function runStaticAudits(site: AuditSite, progress: (msg: string) => void): Promise<AuditFlag[]> {
  const roads = new SegIndex(site.edges);
  const results: AuditFlag[] = [];
  const steps: Array<[string, (p: (m: string) => void) => AuditFlag[]]> = [
    ['road elevation profiles', (p) => auditRoadBumps(site, p)],
    ['road graph joins', () => auditRoadGraph(site)],
    ['prop placement', () => auditProps(site, roads)],
    ['building / infrastructure intersections', () => auditIntersections(site, roads)],
    ['collision coverage', () => auditCollision(site, roads)],
    ['multi-level overlaps', () => auditMultiLevel(site, roads)],
  ];
  for (const [label, fn] of steps) {
    progress(`Auditing ${label}`);
    await new Promise<void>((r) => setTimeout(r, 0));
    try {
      const found = fn(progress);
      for (const f of found) results.push(f);
    } catch (err) { console.error('[audit]', label, err instanceof Error ? err.stack || err.message : err); }
  }
  return results;
}

// Export for the probe module.
export { levelOf, pointInRing, insideBuilding, surfaceLevel };
