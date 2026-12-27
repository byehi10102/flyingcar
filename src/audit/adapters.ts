import type { CityId } from '../cities';
import type { CityWorld } from '../world/CityWorld';
import type { AuditBuilding, AuditPropSource, AuditRoad, AuditSite } from './types';

const TYPES: Record<string, [new (n: number) => ArrayLike<number>, number]> = {
  uint8: [Uint8Array, 1],
  int8: [Int8Array, 1],
  uint16: [Uint16Array, 2],
  int16: [Int16Array, 2],
  uint32: [Uint32Array, 4],
  int32: [Int32Array, 4],
  float32: [Float32Array, 4],
};

/** Decodes the site's packed binary layout (JSON header + typed arrays, byte-shuffle + delta codecs). */
function unpackPacked(buffer: ArrayBuffer, only?: Set<string>): Record<string, ArrayLike<number>> {
  const view = new DataView(buffer);
  const jsonLen = view.getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, jsonLen)));
  const base = 4 + jsonLen;
  const out: Record<string, ArrayLike<number>> = {};
  for (const [name, entry] of Object.entries(meta.arrays as Record<string, [string, number, number, number?]>)) {
    if (only && !only.has(name)) continue;
    const [type, off, count, codec = 0] = entry;
    const [Ctor, bpe] = TYPES[type];
    const src = new Uint8Array(buffer, base + off, count * bpe);
    const readU = (i: number) => {
      if (bpe === 1) return src[i];
      if (bpe === 2) return src[i] | (src[count + i] << 8);
      return (src[i] | (src[count + i] << 8) | (src[2 * count + i] << 16) | (src[3 * count + i] << 24)) >>> 0;
    };
    const u = new Uint32Array(count);
    if (codec & 16) {
      // Byte-shuffled (planar) layout: all low bytes first, then the next byte plane, ...
      for (let i = 0; i < count; i++) u[i] = readU(i);
    } else if (bpe === 4) {
      new Uint8Array(u.buffer).set(src);
    } else if (bpe === 2) {
      for (let i = 0; i < count; i++) u[i] = src[i * 2] | (src[i * 2 + 1] << 8);
    } else {
      for (let i = 0; i < count; i++) u[i] = src[i];
    }
    const stride = codec & 15;
    if (stride) {
      if (bpe === 1) {
        for (let i = stride; i < count; i++) u[i] = (u[i] + u[i - stride]) & 0xff;
      } else {
        for (let i = 0; i < Math.min(stride, count); i++) u[i] = ((u[i] >>> 1) ^ -(u[i] & 1)) >>> 0;
        for (let i = stride; i < count; i++) { const t = u[i]; u[i] = ((((t >>> 1) ^ -(t & 1)) + u[i - stride]) | 0) >>> 0; }
      }
    }
    // Reinterpret the decoded bits as the declared type.
    if (bpe === 1) {
      const bytes = new Uint8Array(count);
      for (let i = 0; i < count; i++) bytes[i] = u[i] & 0xff;
      out[name] = type === 'int8' ? new Int8Array(bytes.buffer) : bytes;
    } else if (bpe === 2) {
      const words = new Uint16Array(count);
      for (let i = 0; i < count; i++) words[i] = u[i] & 0xffff;
      out[name] = type === 'int16' ? new Int16Array(words.buffer) : words;
    } else {
      out[name] = type === 'int32' ? new Int32Array(u.buffer) : type === 'float32' ? new Float32Array(u.buffer) : u;
    }
    void Ctor;
  }
  return out;
}

async function gunzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buffer);
  if (bytes.length > 1 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).arrayBuffer();
  }
  return buffer;
}

function atOf(pts: Float32Array): Float32Array {
  const n = pts.length / 2;
  const at = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    at[i] = at[i - 1] + Math.hypot(pts[i * 2] - pts[(i - 1) * 2], pts[i * 2 + 1] - pts[(i - 1) * 2 + 1]);
  }
  return at;
}

function nodeKey(x: number, z: number): string {
  return `${Math.round(x * 4)}_${Math.round(z * 4)}`;
}

function makeRoad(
  id: string,
  name: string,
  cls: string,
  pts: Float32Array,
  at: Float32Array | undefined,
  halfL: number,
  halfR: number,
  walk: number,
  lanes: number,
  bridge: boolean,
  tunnel: boolean,
  elevated: boolean,
  levelAt: (s: number) => number | null,
  nodeA?: string,
  nodeB?: string,
): AuditRoad {
  const arc = at && at.length === pts.length / 2 ? at : atOf(pts);
  const len = arc[arc.length - 1] ?? 0;
  return {
    id, name, cls, pts, at: arc, len,
    halfL, halfR, half: Math.max(halfL, halfR), walk, lanes, bridge, tunnel, elevated,
    nodeA: nodeA ?? nodeKey(pts[0], pts[1]),
    nodeB: nodeB ?? nodeKey(pts[pts.length - 2], pts[pts.length - 1]),
    levelAt,
  };
}

function buildSfSite(
  cityWorld: CityWorld,
  raw: { graph: any; world: any; ctx: any },
  buildings: AuditBuilding[],
  props: AuditPropSource[],
): AuditSite {
  const graph = raw.graph;
  const hills = raw.world?.hills;
  // The modelled world is the set of terrain tiles in the world index (the far heightmap box
  // is slightly larger: up to 512 m further east and 48 m further south). Roads outside the
  // tiles have no terrain: the site reports water there, which is not a road deformity.
  const tileIdx = raw.ctx?.index?.tiles as Array<[number, number]> | undefined;
  let bx0 = -Infinity, bx1 = Infinity, bz0 = -Infinity, bz1 = Infinity;
  if (tileIdx && tileIdx.length) {
    let iMin = Infinity, iMax = -Infinity, jMin = Infinity, jMax = -Infinity;
    for (const [i, j] of tileIdx) { iMin = Math.min(iMin, i); iMax = Math.max(iMax, i); jMin = Math.min(jMin, j); jMax = Math.max(jMax, j); }
    bx0 = iMin * 256; bx1 = (iMax + 1) * 256; bz0 = jMin * 256; bz1 = (jMax + 1) * 256;
  } else if (hills && hills.w > 0) {
    bx0 = hills.x0; bx1 = hills.x0 + hills.w * hills.s; bz0 = hills.z0; bz1 = hills.z0 + hills.h * hills.s;
  }
  const inBounds = (x: number, z: number) => x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1;
  // The SF graph includes regional roads outside the modelled tile world (no terrain there,
  // the site reports water). They are not part of the playable city model: drop any edge whose
  // midpoint or either end lies outside the tile coverage. Nodes shared with such a dropped
  // edge are coverage cuts (e.g. the Bay Bridge heading out of the tiles), not real dead ends.
  const cutNodes = new Set<string>();
  const edgeOutside = (e: any): boolean => {
    if (e.cls === 'pedestrian' || !(e.lanes > 0)) return false;
    const pts = e.pts as Float32Array;
    if (!pts || pts.length < 4) return false;
    const mid = Math.floor(pts.length / 4) * 2, n = pts.length;
    return !(inBounds(pts[mid], pts[mid + 1]) && inBounds(pts[0], pts[1]) && inBounds(pts[n - 2], pts[n - 1]));
  };
  for (const e of graph.edges as any[]) {
    if (!edgeOutside(e)) continue;
    if (e.a !== undefined) cutNodes.add(`n${e.a}`);
    if (e.b !== undefined) cutNodes.add(`n${e.b}`);
  }
  const edges: AuditRoad[] = [];
  for (const e of graph.edges as any[]) {
    if (e.cls === 'pedestrian' || !(e.lanes > 0)) continue;
    const pts = e.pts as Float32Array;
    if (!pts || pts.length < 4) continue;
    if (edgeOutside(e)) continue;
    const elevated = !!(e.bridge || e.tunnel || e.ys || e.ya || e.yb || e.__aeroDeck);
    const levelAt = elevated
      ? (s: number) => (graph.level ? graph.level(e, s) : (e.ya ?? 0) + ((e.yb ?? 0) - (e.ya ?? 0)) * Math.min(1, s / (e.len || 1)))
      : () => null;
    const road = makeRoad(
      `e${e.id}`, e.name || '', e.cls || '', pts, e.at, e.wl ?? 0, e.wr ?? 0, e.walk ?? 0, e.lanes ?? 0,
      !!e.bridge, !!e.tunnel, elevated, levelAt,
      e.a !== undefined ? `n${e.a}` : undefined, e.b !== undefined ? `n${e.b}` : undefined,
    );
    road.oneway = !!e.oneway;
    edges.push(road);
  }
  return {
    city: 'sf',
    edges,
    buildings,
    props,
    sceneObjects: raw.ctx?.scene ? [raw.ctx.scene] : undefined,
    hunting: true,
    groundAt: (x, z, y) => cityWorld.groundAt(x, z, y),
    terrainAt: (x, z) => {
      try {
        const y = raw.world.height(x, z);
        const type = cityWorld.isWaterAt(x, z) ? 'WATER' : 'ROAD';
        return { height: y, type };
      } catch {
        const g = cityWorld.groundAt(x, z, -1e9);
        return { height: g.height, type: g.type };
      }
    },
    inside: (x, z, y) => cityWorld.inside(x, z, y),
    collide: (x, z, r, y0, y1) => {
      const p = { x, z };
      return cityWorld.resolveVehicle(p, r, y0, y1, { nx: 0, nz: 0 });
    },
    collidable: (x, z) => {
      // The site builds wall capsules per tile, and a building straddling a tile border keeps
      // its capsules in its own tile's `near` list, which world.collide searches across the 3x3
      // neighbourhood. Only judge collision where all 9 neighbouring tiles carry near data.
      try {
        const slots = raw.world.slots as Map<string, any> | undefined;
        const ti = Math.floor(x / 256), tj = Math.floor(z / 256);
        if (slots) {
          for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
            const slot = slots.get(`${ti + di}_${tj + dj}`);
            if (!slot || !slot.data || !slot.near) return false;
          }
          return true;
        }
        const slot = raw.world.slot(x, z);
        return !!(slot && slot.data && slot.near);
      } catch { return false; }
    },
    detailedAt: (x, z) => {
      try { const slot = raw.world.slot(x, z); return !!(slot && slot.data); } catch { return false; }
    },
    inBounds,
    isCutNode: (key) => cutNodes.has(key),
    edgeName: (x, z) => {
      try { return graph.street(x, z)?.edge?.name || undefined; } catch { return undefined; }
    },
    spawn: { ...cityWorld.spawn },
    note: `RideAroundSF graph: ${edges.length} drivable segments, ${buildings.length} buildings, ${props.length} props`,
  };
}

function buildManhattanSite(cityWorld: CityWorld, raw: { w: any; net: any }): AuditSite {
  const { w, net } = raw;
  const CLS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'service', 'unclassified', 'living_street', 'pedestrian'];
  const edges: AuditRoad[] = [];
  const sIdx = (r: number, k: number) => w.rStart[r] + k;
  for (let r = 0; r < w.nR; r++) {
    const cls = w.rCls[r];
    if (cls > 7 || !net.half || !(net.half[r] > 0)) continue;
    const start = w.rStart[r], n = w.rN[r];
    if (n < 2) continue;
    const pts = new Float32Array(n * 2);
    const at = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      pts[k * 2] = w.rPts[(start + k) * 2];
      pts[k * 2 + 1] = w.rPts[(start + k) * 2 + 1];
      at[k] = net.arc[sIdx(r, k)] ?? 0;
    }
    const layer = w.rLayer[r];
    const flags = w.rFlags[r];
    const bridge = (flags & 4) !== 0 || layer > 0;
    const tunnel = (flags & 8) !== 0 || layer < 0;
    const name = (w.names && w.rName[r] ? w.names[w.rName[r] - 1] : '') || '';
    const levelAt = (s: number) => {
      const arc = at;
      let lo = 0, hi = arc.length - 1;
      while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (arc[mid] <= s) lo = mid; else hi = mid; }
      const span = arc[hi] - arc[lo] || 1;
      const t = Math.min(1, Math.max(0, (s - arc[lo]) / span));
      const ya = net.y[sIdx(r, lo)] ?? 0, yb = net.y[sIdx(r, hi)] ?? 0;
      return ya + (yb - ya) * t;
    };
    edges.push(makeRoad(
      `r${r}`, name, CLS[cls] || 'unclassified', pts, at, net.half[r], net.half[r], 2.5, w.rLanes[r] || 2,
      bridge, tunnel, bridge || tunnel || cls <= 2, levelAt,
    ));
  }
  const buildings: AuditBuilding[] = [];
  if (w.bBB && w.bPts) {
    for (let i = 0; i < w.nB; i++) {
      const n = w.bN[i], st = w.bStart[i];
      if (!n) continue;
      const ring = new Float32Array(n * 2);
      for (let k = 0; k < n; k++) {
        ring[k * 2] = w.bPts[(st + k) * 2];
        ring[k * 2 + 1] = w.bPts[(st + k) * 2 + 1];
      }
      const base = w.bBase ? w.bBase[i] : 0;
      buildings.push({
        id: `b${i}`, x0: w.bBB[i * 4], z0: w.bBB[i * 4 + 1], x1: w.bBB[i * 4 + 2], z1: w.bBB[i * 4 + 3],
        base, top: base + (w.bH ? w.bH[i] : 0), rings: [ring], kind: w.bKind ? w.bKind[i] : 0,
      });
    }
  }
  const props: AuditPropSource[] = [];
  if (w.trees) {
    for (let i = 0; i + 3 < w.trees.length; i += 4) props.push({ x: w.trees[i], z: w.trees[i + 1], kind: 'tree', size: w.trees[i + 2] });
  }
  if (w.furn) {
    for (let i = 0; i + 2 < w.furn.length; i += 3) props.push({ x: w.furn[i + 1], z: w.furn[i + 2], kind: `furn-${w.furn[i]}`, height: 3 });
  }
  return {
    city: 'manhattan',
    edges, buildings, props, hunting: true,
    groundAt: (x, z, y) => cityWorld.groundAt(x, z, y),
    inside: (x, z, y) => cityWorld.inside(x, z, y),
    collide: (x, z, r, y0, y1) => {
      const p = { x, z };
      return cityWorld.resolveVehicle(p, r, y0, y1, { nx: 0, nz: 0 });
    },
    edgeName: (x, z) => { try { return raw.net.nearestRoadName(x, z) || undefined; } catch { return undefined; } },
    spawn: { ...cityWorld.spawn },
    note: `Manhattan dataset: ${edges.length} road ways, ${buildings.length} buildings, ${props.length} props`,
  };
}

function buildTorontoSite(cityWorld: CityWorld, raw: { sim: any; buildings: any[] }): AuditSite {
  const edges: AuditRoad[] = [];
  const src = raw.sim?.world?.streets?.edges || [];
  for (let i = 0; i < src.length; i++) {
    const e = src[i];
    const pts = e.pts as Float32Array;
    if (!pts || pts.length < 4) continue;
    const cls = e.cls || 'residential';
    if (/ped|path|cycle/i.test(cls)) continue;
    edges.push(makeRoad(
      `t${i}`, e.name || '', cls, pts, e.at, (e.width || 8) / 2, (e.width || 8) / 2, 2, 2,
      /bridge|deck/i.test(cls), /tunnel/i.test(cls), false,
      () => null,
    ));
  }
  const buildings: AuditBuilding[] = [];
  for (let i = 0; i < (raw.buildings || []).length; i++) {
    const b = raw.buildings[i];
    buildings.push({
      id: `tb${i}`, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1,
      base: 0, top: b.top, rings: [b.outer as Float32Array], kind: 0,
    });
  }
  return {
    city: 'toronto',
    edges, buildings, props: [], hunting: false,
    groundAt: (x, z, y) => cityWorld.groundAt(x, z, y),
    inside: (x, z, y) => cityWorld.inside(x, z, y),
    collide: (x, z, r, y0, y1) => {
      const p = { x, z };
      return cityWorld.resolveVehicle(p, r, y0, y1, { nx: 0, nz: 0 });
    },
    edgeName: () => undefined,
    spawn: { ...cityWorld.spawn },
    note: `Toronto model: ${edges.length} streets, ${buildings.length} buildings`,
  };
}

/**
 * Loads the prebuilt citywide building/prop pack (scripts/build-sf-audit-pack.mjs).
 * One request instead of 2,254 tile fetches; it is derived from the same mirror tiles
 * and freeway.bin (including the freeway lamp masts that the bridges feature renders).
 */
async function loadSfTiles(
  progress: (msg: string) => void,
): Promise<{ buildings: AuditBuilding[]; props: AuditPropSource[]; tileCount: number }> {
  const base = import.meta.env.BASE_URL || '/';
  progress('Loading San Francisco city index');
  const res = await fetch(`${base}sf/audit-city.bin`);
  if (!res.ok) throw new Error(`audit-city.bin missing (${res.status}); run scripts/build-sf-audit-pack.mjs`);
  const a = unpackPacked(await gunzip(await res.arrayBuffer()));
  const buildings: AuditBuilding[] = [];
  const bPts = a.b_pts as Float32Array;
  const bBase = a.b_base as Float32Array, bTop = a.b_top as Float32Array, bKind = a.b_kind as Uint8Array;
  const ringCounts = a.ring_counts as Uint8Array, ringLens = a.ring_lens as Uint16Array;
  let ringCur = 0, ptCur = 0;
  for (let i = 0; i < ringCounts.length; i++) {
    const rc = ringCounts[i];
    const rings: Float32Array[] = [];
    for (let r = 0; r < rc; r++) {
      const len = ringLens[ringCur++] ?? 0;
      rings.push(bPts.subarray(ptCur * 2, (ptCur + len) * 2));
      ptCur += len;
    }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const ring of rings) for (let q = 0; q < ring.length; q += 2) {
      x0 = Math.min(x0, ring[q]); x1 = Math.max(x1, ring[q]);
      z0 = Math.min(z0, ring[q + 1]); z1 = Math.max(z1, ring[q + 1]);
    }
    buildings.push({
      id: `sfb${i}`, x0, z0, x1, z1, base: bBase[i], top: bTop[i], rings, kind: bKind[i],
    });
  }
  const props: AuditPropSource[] = [];
  const pX = a.p_x as Float32Array, pZ = a.p_z as Float32Array, pK = a.p_kind as Uint8Array, pS = a.p_size as Uint8Array;
  for (let i = 0; i < pX.length; i++) {
    const k = pK[i];
    if (k & 0x80) props.push({ x: pX[i], z: pZ[i], kind: 'tree', size: pS[i] });
    // p_kind 9 is the site's hidden/skipped prop slot (not rendered, no collision).
    else if (k !== 9) props.push({ x: pX[i], z: pZ[i], kind: `prop-${k}`, height: k === 2 ? 9 : 3 });
  }
  const mX = a.m_x as Float32Array, mZ = a.m_z as Float32Array, mY = a.m_y as Float32Array, mH = a.m_hidden as Uint8Array;
  for (let i = 0; i < (mX?.length ?? 0); i++) {
    if (mH[i] & 1) continue;
    props.push({ x: mX[i], z: mZ[i], y: mY[i], kind: 'freeway-mast', height: 10.44, label: `mast ${i}` });
  }
  progress(`Indexed ${buildings.length} buildings, ${props.length} props`);
  return { buildings, props, tileCount: 0 };
}

export async function loadAuditSite(
  city: CityId,
  cityWorld: CityWorld,
  progress: (msg: string) => void,
): Promise<AuditSite> {
  const raw = (cityWorld as unknown as { auditData?: () => any }).auditData?.();
  if (!raw) throw new Error('City does not expose audit data');
  if (city === 'sf') {
    progress('Reading San Francisco tiles');
    const { buildings, props } = await loadSfTiles(progress);
    return buildSfSite(cityWorld, raw, buildings, props);
  }
  if (city === 'manhattan') return buildManhattanSite(cityWorld, raw);
  return buildTorontoSite(cityWorld, raw);
}
