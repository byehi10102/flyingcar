import * as THREE from 'three';
import { CityWorld, GroundInfo, MinimapData } from './CityWorld';
import { PropCollider } from '../manhattan/world/props';

/**
 * San Francisco city provider backed by the embedded ridearoundsf.com world engine.
 * The iframe streams and renders the real SF model; our physics, camera, HUD and
 * collisions query its live world/graph APIs instead of duplicating the dataset.
 */

interface SfGround { y: number; cls: number; deck: boolean }
interface SfNear {
  fat: Float32Array;
  who: Int32Array;
  round?: Array<{ x: number; z: number; r: number; kind: string }>;
}
interface SfTileArrays {
  b_h?: ArrayLike<number>;
  b_rings?: ArrayLike<number>;
  b_ring?: ArrayLike<number>;
  b_pts?: ArrayLike<number>;
  b_lo?: ArrayLike<number>;
  b_hi?: ArrayLike<number>;
  b_kind?: ArrayLike<number>;
}
interface SfTileData {
  x0: number;
  z0: number;
  a: SfTileArrays;
}
interface SfSlot {
  i: number;
  j: number;
  lod?: number;
  want?: number;
  busy?: boolean;
  data?: SfTileData | null;
  near?: SfNear | null;
}
interface SfHills { a: ArrayLike<number>; w: number; h: number; s: number; x0: number; z0: number }
interface SfWorld {
  open: boolean;
  busy: number;
  have: Set<string>;
  slots: Map<string, SfSlot>;
  hills?: SfHills;
  radius?: { near: number; mid: number };
  wide?: boolean;
  ground(x: number, z: number, y?: number): SfGround;
  height(x: number, z: number): number;
  surface(x: number, z: number): number;
  collide(x: number, z: number, radius: number, y?: number, extra?: boolean): {
    x: number; z: number; nx: number; nz: number; hit: unknown;
  };
  inside(x: number, z: number): boolean;
  slot(x: number, z: number): SfSlot | undefined;
  settled(x: number, z: number, radius: number): boolean;
  update?(x: number, z: number, altitude?: number): void;
  settle?(ms?: number): void;
}
interface SfEdge {
  id?: number;
  a?: number;
  b?: number;
  pts: ArrayLike<number>;
  at?: ArrayLike<number>;
  len?: number;
  cls?: string;
  bridge?: boolean;
  tunnel?: boolean;
  name?: string;
  wl?: number;
  wr?: number;
  walk?: number;
  ya?: number;
  yb?: number;
  ys?: Float32Array;
  __aeroDeck?: boolean;
}
interface SfNearGraph {
  edge: SfEdge;
  s: number;
  side: number;
  dist: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
}
interface SfGraph {
  edges: SfEdge[];
  nx?: ArrayLike<number>;
  nz?: ArrayLike<number>;
  out?: number[][];
  level?(edge: SfEdge, s: number): number;
  nearest(x: number, z: number, n?: number, pred?: (e: SfEdge) => boolean): SfNearGraph | null;
  street(x: number, z: number): { edge?: { name?: string } } | null;
  hoodAt(x: number, z: number): string;
}
interface BridgeGuard {
  R: Float32Array;
  P: Float32Array;
  rail: Map<number, number[]>;
  post: Map<number, number[]>;
}
interface TunnelBorePath {
  x: number; z: number; y: number; nx: number; nz: number;
}
interface TunnelBore {
  mesh: THREE.Mesh;
  path: TunnelBorePath[];
  half: number;
}
interface SfCtx {
  world: SfWorld;
  graph: SfGraph;
  index?: { sea?: number };
  camera?: { position: { x: number; y: number; z: number } };
  bridgeGuard?: BridgeGuard;
  on?(event: string, cb: (tile: { i: number; j: number }) => void): void;
}
export type SfSiteWindow = Window & {
  scoot?: { ctx?: SfCtx; ready?: boolean };
};

export const SF_SPAWN = { x: 2590.68, z: -2457.59, yawDeg: 81 };
/** City-only feature set: the exact SF model minus scooter, HUD, traffic, crowds and audio. */
export const SF_FRAME_PATH =
  'sf/index.html?skip=journey,rider,sound,guide,phone,cars,people,wheels,cab,camps,wear,tags,market,life,trail,yards,fuel,freeway' +
  `&at=${SF_SPAWN.x},${SF_SPAWN.z},${SF_SPAWN.yawDeg}&q=high`;

interface RoofBuilding {
  rings: Float32Array[];
  x0: number; z0: number; x1: number; z1: number;
  top: number;
}
interface TileRoofs {
  x0: number; z0: number;
  cells: Array<number[] | null>;
  maxTop: Float32Array;
  buildings: RoofBuilding[];
}

function pointInRing(ring: Float32Array, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const zi = ring[i + 1], zj = ring[j + 1];
    if (zi > z !== zj > z && x < ((ring[j] - ring[i]) * (z - zi)) / (zj - zi) + ring[i]) inside = !inside;
  }
  return inside;
}

export class SanFranciscoCity implements CityWorld {
  public readonly spawn: { x: number; y: number; z: number; heading: number };
  public readonly minimap: MinimapData;
  public readonly waterY: number;
  /** Interior tunnel shells drawn on the game canvas so the Yerba Buena car tunnels read as tunnels. */
  public readonly extraVisual: THREE.Group | null = null;
  private readonly tunnelBores: TunnelBore[] = [];
  private readonly world: SfWorld;
  private readonly graph: SfGraph;
  private readonly ctxRef: SfCtx;
  private guard: BridgeGuard | null;
  private readonly camera?: { position: { x: number; y: number; z: number } };
  private readonly roofCache = new WeakMap<object, TileRoofs | null>();
  private lastFocusX = NaN;
  private lastFocusZ = NaN;
  private focusVelX = 0;
  private focusVelZ = 0;
  /** Yerba Buena tunnel portals: the bridges feature put end rails across these; ignore those. */
  private yerbaPortals: Array<{ x: number; z: number }> = [];

  constructor(ctx: SfCtx) {
    this.world = ctx.world;
    this.graph = ctx.graph;
    this.ctxRef = ctx;
    this.guard = ctx.bridgeGuard ?? null;
    this.camera = ctx.camera;
    this.fixYerbaTunnel();
    this.extraVisual = this.buildTunnelOverlay();
    this.waterY = Number(ctx.index?.sea ?? 0.6);
    // A wider detailed band plus ahead-of-camera prefetch keeps tiles ready at speed.
    if (this.world.radius) {
      this.world.radius.near = Math.max(this.world.radius.near ?? 0, 420);
      this.world.radius.mid = Math.max(this.world.radius.mid ?? 0, 1380);
    }
    this.world.wide = true;

    // The parks/street cars are off, so their baked parked-car colliders must not push the
    // player car around invisibly. Real building walls, trees and street furniture stay.
    for (const slot of this.world.slots.values()) this.sanitizeNear(slot);
    ctx.on?.('tile', (t) => this.sanitizeNear(this.world.slots.get(`${t.i}_${t.j}`)));

    const [sx, sz] = [SF_SPAWN.x, SF_SPAWN.z];
    const gy = this.groundAt(sx, sz, 800).height;
    this.spawn = {
      x: sx,
      y: gy,
      z: sz,
      // Site forward is (sin yaw, -cos yaw); game forward is (-sin heading, -cos heading).
      heading: -(SF_SPAWN.yawDeg * Math.PI) / 180,
    };
    this.minimap = this.buildMinimap();
  }

  private sanitizeNear(slot: SfSlot | undefined): void {
    const near = slot?.near;
    if (!near || !near.fat || !near.who) return;
    for (let i = 0; i < near.fat.length; i++) {
      if (near.who[i] >= 0) near.fat[i] = -1e9; // parked-car capsule: visuals/feature disabled
    }
    // Trees rendered on bridge decks are filtered out by the trees features; drop their colliders too.
    if (near.round && this.graph) {
      for (const r of near.round) {
        if (r.kind !== 'tree' || r.r <= 0) continue;
        const nr = this.graph.nearest(r.x, r.z, 40, (e) => !!e.bridge && !e.tunnel);
        if (!nr || !nr.edge) continue;
        const half = Math.max(nr.edge.wr ?? 0, nr.edge.wl ?? 0) + (nr.edge.walk ?? 0) + 2.5;
        if (nr.dist <= half) r.r = 0;
      }
    }
  }

  public update(dt: number, focus?: THREE.Vector3): void {
    if (!this.guard) this.guard = this.ctxRef.bridgeGuard ?? null;
    if (focus) this.updateTunnelOverlay(focus.x, focus.y, focus.z);
    if (!focus || !this.world.update) return;
    if (!Number.isFinite(this.lastFocusX)) {
      this.lastFocusX = focus.x;
      this.lastFocusZ = focus.z;
      return;
    }
    const step = Math.max(1 / 240, Math.min(0.1, dt || 1 / 60));
    let vx = (focus.x - this.lastFocusX) / step;
    let vz = (focus.z - this.lastFocusZ) / step;
    if (Math.hypot(vx, vz) > 240) { vx = 0; vz = 0; } // respawn / teleport
    const blend = Math.min(1, step * 7);
    this.focusVelX += (vx - this.focusVelX) * blend;
    this.focusVelZ += (vz - this.focusVelZ) * blend;
    this.lastFocusX = focus.x;
    this.lastFocusZ = focus.z;

    // Prefetch the road ahead: at 200 mph the default every-6th-frame center lags badly.
    const speed = Math.hypot(this.focusVelX, this.focusVelZ);
    let tx = focus.x, tz = focus.z;
    if (speed > 0.5) {
      const lead = Math.min(170, speed * 1.25);
      tx += (this.focusVelX / speed) * lead;
      tz += (this.focusVelZ / speed) * lead;
    }
    const cam = this.camera?.position;
    const alt = cam ? Math.max(0, cam.y - this.world.height(tx, tz) - 40) : 0;
    try {
      this.world.update(tx, tz, alt);
    } catch {
      // streaming still continues from the site's own loop
    }
  }

  /**
   * The Yerba Buena Island tunnel (Dwight D. Eisenhower Highway / I-80) and its two short
   * approach roads had no bridge elevations and were not flagged as decks, so the Bay Bridge
   * ended at the hill and the tunnel was not drivable. Give that whole corridor a continuous
   * elevation profile between the existing bridge segments and make it a deck.
   */
  private fixYerbaTunnel(): void {
    const g = this.graph;
    const edges = g.edges;
    const nx = g.nx, nz = g.nz, out = g.out;
    if (!nx || !nz || !Array.isArray(out) || !g.level) return;
    const inBox = (x: number, z: number) => x > 6170 && x < 6530 && z > -4620 && z < -4190;
    const isHighway = (e: SfEdge) => !!e.name && e.name.includes('Eisenhower');

    // Node elevations already supplied by the bridge sections around the island.
    const nodeY = new Map<number, number>();
    for (const e of edges) {
      if (!e.bridge || !isHighway(e) || e.a === undefined || e.b === undefined) continue;
      if (inBox(nx[e.a], nz[e.a]) && e.ya !== undefined) nodeY.set(e.a, e.ya);
      if (inBox(nx[e.b], nz[e.b]) && e.yb !== undefined) nodeY.set(e.b, e.yb);
    }

    const connector = (e: SfEdge) =>
      !e.bridge && isHighway(e) && e.a !== undefined && e.b !== undefined &&
      inBox(nx[e.a], nz[e.a]) && inBox(nx[e.b], nz[e.b]) &&
      // only the tunnel itself and the short surface connectors on Yerba Buena Island
      (e.tunnel || (e.len ?? 0) < 200);
    const todo = new Set(edges.filter(connector));

    while (todo.size) {
      // Collect one connected chain of connector edges.
      const first = todo.values().next().value as SfEdge;
      const chainEdges: SfEdge[] = [];
      const queue = [first];
      todo.delete(first);
      const chainNodes = new Set<number>();
      while (queue.length) {
        const e = queue.pop()!;
        chainEdges.push(e);
        for (const n of [e.a!, e.b!]) {
          chainNodes.add(n);
          for (const oi of out[n] ?? []) {
            const o = edges[oi];
            if (todo.has(o)) { todo.delete(o); queue.push(o); }
          }
        }
      }
      // Order the nodes from one end of the chain to the other.
      const deg = new Map<number, number>();
      for (const e of chainEdges) for (const n of [e.a!, e.b!]) deg.set(n, (deg.get(n) ?? 0) + 1);
      const ends = [...chainNodes].filter((n) => deg.get(n) === 1 && nodeY.has(n));
      if (ends.length < 2 || chainEdges.length === 0) continue;
      const start = ends[0], end = ends[1];
      const order: number[] = [start];
      const usedEdge = new Set<SfEdge>();
      let cur = start;
      for (let guard = 0; guard <= chainEdges.length; guard++) {
        const next = chainEdges.find((e) => !usedEdge.has(e) && (e.a === cur || e.b === cur));
        if (!next) break;
        usedEdge.add(next);
        cur = next.a === cur ? next.b! : next.a!;
        order.push(cur);
        if (cur === end) break;
      }
      if (cur !== end || order.length < 2) continue;
      this.yerbaPortals.push({ x: nx[start], z: nz[start] }, { x: nx[end], z: nz[end] });
      const cum: number[] = [0];
      for (let k = 1; k < order.length; k++) {
        const e = chainEdges.find((x) => (x.a === order[k - 1] && x.b === order[k]) || (x.b === order[k - 1] && x.a === order[k]));
        cum.push(cum[k - 1] + ((e?.a === order[k - 1] ? e?.len : e?.len) ?? Math.hypot(nx[order[k]] - nx[order[k - 1]], nz[order[k]] - nz[order[k - 1]])));
      }
      const total = cum[cum.length - 1] || 1;
      const y0 = nodeY.get(start)!, y1 = nodeY.get(end)!;
      const nodeElev = new Map<number, number>();
      order.forEach((n, k) => nodeElev.set(n, y0 + (y1 - y0) * (cum[k] / total)));
      for (const e of chainEdges) {
        const a = e.a!, b = e.b!;
        const ya = nodeElev.get(a)!, yb = nodeElev.get(b)!;
        const pts = e.pts, n = pts.length / 2;
        const ys = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const t = e.at ? (e.at[i] ?? e.at[e.at.length - 1]) / (e.len || 1) : i / (n - 1 || 1);
          ys[i] = ya + (yb - ya) * Math.max(0, Math.min(1, t));
        }
        e.ya = ya; e.yb = yb; e.ys = ys; e.bridge = true; e.__aeroDeck = true;
      }
    }
  }

  /**
   * The Yerba Buena tunnel bores have no interior geometry in the source world (their tiles are
   * the hill above), so draw inward-facing concrete shells on the game canvas while driving inside.
   */
  private buildTunnelOverlay(): THREE.Group | null {
    if (!this.graph || !Array.isArray(this.graph.edges)) return null;
    const group = new THREE.Group();
    group.name = 'sf-tunnel-interior';
    group.visible = false;
    // Tall enough that the third-person chase camera stays inside the bore.
    const profile: Array<[number, number, number]> = [
      [-1, -0.4, 0.07], [-1, 4.6, 0.11], [-0.93, 6.3, 0.085], [-0.52, 7.5, 0.05], [0, 8.1, 0.035],
      [0.52, 7.5, 0.05], [0.93, 6.3, 0.085], [1, 4.6, 0.11], [1, -0.4, 0.07],
    ];
    for (const e of this.graph.edges) {
      if (!e.tunnel || !e.__aeroDeck) continue;
      const pts = e.pts, n = Math.floor(pts.length / 2);
      if (n < 2) continue;
      const ys: number[] = [];
      for (let i = 0; i < n; i++) {
        const s = e.at ? (e.at[i] ?? (e.len ?? 0) * (i / (n - 1))) : (e.len ?? 0) * (i / (n - 1));
        ys.push(e.ys ? e.ys[i] : (e.ya ?? 0) + ((e.yb ?? 0) - (e.ya ?? 0)) * Math.min(1, s / (e.len || 1)));
      }
      const samples: Array<{ x: number; z: number; y: number }> = [];
      for (let i = 0; i < n - 1; i++) {
        const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[(i + 1) * 2], bz = pts[(i + 1) * 2 + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
        for (let k = 0; k < steps; k++) {
          const f = k / steps;
          samples.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, y: ys[i] + (ys[i + 1] - ys[i]) * f });
        }
      }
      samples.push({ x: pts[(n - 1) * 2], z: pts[(n - 1) * 2 + 1], y: ys[n - 1] });
      const half = Math.max(6.8, Math.min(9.4, Math.max(e.wr ?? 8.8, e.wl ?? 8.8) - 0.2));
      const pos: number[] = [], col: number[] = [], idx: number[] = [];
      const lpos: number[] = [], lcol: number[] = [], lidx: number[] = [];
      const fpos: number[] = [], fcol: number[] = [], fidx: number[] = [];
      const spos: number[] = [], scol: number[] = [], sidx: number[] = [];
      const strips = [
        { o: -0.16, w: 0.12, c: [0.7, 0.5, 0.07] },
        { o: 0.16, w: 0.12, c: [0.7, 0.5, 0.07] },
        { o: -(half - 1.0), w: 0.11, c: [0.45, 0.47, 0.5] },
        { o: half - 1.0, w: 0.11, c: [0.45, 0.47, 0.5] },
      ];
      const path: TunnelBorePath[] = [];
      let prev = -1, prevL = -1, prevF = -1;
      const prevS = strips.map(() => -1);
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
        let tx = b.x - a.x, tz = b.z - a.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const nx = -tz, nz = tx;
        path.push({ x: s.x, z: s.z, y: s.y, nx, nz });
        const ring = pos.length / 3;
        for (const [lf, hh, sh] of profile) {
          pos.push(s.x + nx * lf * half, s.y + hh, s.z + nz * lf * half);
          col.push(sh * 0.86, sh * 0.9, sh * 0.96);
        }
        const lring = lpos.length / 3;
        for (const side of [-0.26, 0.26]) {
          lpos.push(s.x + nx * side, s.y + 8.02, s.z + nz * side);
          lcol.push(1.0, 0.74, 0.38);
        }
        const fring = fpos.length / 3;
        fpos.push(s.x - nx * half, s.y - 0.03, s.z - nz * half, s.x + nx * half, s.y - 0.03, s.z + nz * half);
        fcol.push(0.032, 0.035, 0.04, 0.032, 0.035, 0.04);
        for (let si = 0; si < strips.length; si++) {
          const st = strips[si];
          const sr = spos.length / 3;
          for (const sgn of [-1, 1]) {
            const lat = st.o + sgn * st.w * 0.5;
            spos.push(s.x + nx * lat, s.y + 0.012, s.z + nz * lat);
            scol.push(st.c[0], st.c[1], st.c[2]);
          }
          if (prevS[si] >= 0) sidx.push(prevS[si], sr, prevS[si] + 1, prevS[si] + 1, sr, sr + 1);
          prevS[si] = sr;
        }
        if (prev >= 0) {
          for (let k = 0; k < profile.length - 1; k++) {
            idx.push(prev + k, ring + k, prev + k + 1, prev + k + 1, ring + k, ring + k + 1);
          }
          lidx.push(prevL, lring, prevL + 1, prevL + 1, lring, lring + 1);
          fidx.push(prevF, fring, prevF + 1, prevF + 1, fring, fring + 1);
        }
        prev = ring;
        prevL = lring;
        prevF = fring;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false })
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      const lgeo = new THREE.BufferGeometry();
      lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
      lgeo.setAttribute('color', new THREE.Float32BufferAttribute(lcol, 3));
      lgeo.setIndex(lidx);
      const lmesh = new THREE.Mesh(
        lgeo,
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false })
      );
      lmesh.frustumCulled = false;
      mesh.add(lmesh);
      const fgeo = new THREE.BufferGeometry();
      fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
      fgeo.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3));
      fgeo.setIndex(fidx);
      const fmesh = new THREE.Mesh(
        fgeo,
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false })
      );
      fmesh.frustumCulled = false;
      mesh.add(fmesh);
      const sgeo = new THREE.BufferGeometry();
      sgeo.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3));
      sgeo.setAttribute('color', new THREE.Float32BufferAttribute(scol, 3));
      sgeo.setIndex(sidx);
      const smesh = new THREE.Mesh(
        sgeo,
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false })
      );
      smesh.frustumCulled = false;
      mesh.add(smesh);
      group.add(mesh);
      this.tunnelBores.push({ mesh, path, half });
    }
    return this.tunnelBores.length ? group : null;
  }

  private updateTunnelOverlay(x: number, y: number, z: number): void {
    if (!this.tunnelBores.length) return;
    let active: TunnelBore | null = null;
    let best = Infinity;
    for (const bore of this.tunnelBores) {
      const p = bore.path;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1];
        const abx = b.x - a.x, abz = b.z - a.z;
        const len = Math.hypot(abx, abz) || 1;
        const ux = abx / len, uz = abz / len;
        const along = (x - a.x) * ux + (z - a.z) * uz;
        if (along < -1 || along > len + 1) continue;
        const t = Math.min(1, Math.max(0, along / len));
        const yy = a.y + (b.y - a.y) * t;
        if (Math.abs(y - yy) > 8) continue;
        const dist = Math.abs((x - a.x) * -uz + (z - a.z) * ux);
        if (dist < bore.half + 2 && dist < best) { best = dist; active = bore; }
      }
    }
    for (const bore of this.tunnelBores) bore.mesh.visible = bore === active;
    if (this.extraVisual) this.extraVisual.visible = !!active;
  }

  /** Every I-80 / Yerba Buena corridor segment near a point (two overlapping carriageways exist). */
  private corridorNear(x: number, z: number): SfNearGraph[] {
    const out: SfNearGraph[] = [];
    const seen = new Set<SfEdge>();
    for (let k = 0; k < 5; k++) {
      const near = this.graph.nearest(
        x, z, 28,
        (e) => !seen.has(e) && (!!e.__aeroDeck || (!!e.bridge && !!e.name && e.name.includes('Eisenhower'))),
      );
      if (!near || !near.edge) break;
      seen.add(near.edge);
      const e = near.edge;
      const half = Math.max(e.wr ?? 8.8, e.wl ?? 8.8) + (e.walk ?? 0) + 1.5;
      if (Math.abs(near.side) <= half) out.push(near);
    }
    return out;
  }

  private corridorLevel(near: SfNearGraph): number {
    const e = near.edge;
    return this.graph.level
      ? this.graph.level(e, near.s)
      : (e.ya ?? 0) + ((e.yb ?? 0) - (e.ya ?? 0)) * (near.s / (e.len || 1));
  }

  /**
   * The site's `world.ground` only prefers a deck when it is above the terrain, but the hill
   * heightmap on Yerba Buena Island (up to ~100 m) sits above the tunnel and parts of the
   * bridge approach. When the car is at corridor height, return the real deck level instead.
   * The two carriageways overlap closely and sit at different heights, so pick the one nearest y.
   */
  private corridorDeckAt(x: number, z: number, y: number): { y: number; tunnel: boolean } | null {
    let best: { y: number; tunnel: boolean; d: number } | null = null;
    for (const near of this.corridorNear(x, z)) {
      const deckY = this.corridorLevel(near);
      const d = Math.abs(y - deckY);
      if (d <= 4.6 && (!best || d < best.d)) best = { y: deckY, tunnel: !!near.edge.tunnel, d };
    }
    return best ? { y: best.y, tunnel: best.tunnel } : null;
  }

  public isWaterAt(x: number, z: number): boolean {
    const g = this.world.ground(x, z, 1e5);
    if (g.deck || g.cls !== 10) return false;
    return this.corridorNear(x, z).length === 0;
  }

  public getDistrictName(x: number, z: number): string {
    try {
      const g = this.world.ground(x, z, 1e5);
      if (g.cls === 10 && !g.deck) return 'SAN FRANCISCO BAY';
      const street = this.graph.street(x, z)?.edge?.name;
      const hood = this.graph.hoodAt(x, z);
      if (hood && street) return `${hood.toUpperCase()} — ${street.toUpperCase()}`;
      if (street) return street.toUpperCase();
      if (hood) return hood.toUpperCase();
    } catch {
      // fall through
    }
    return 'SAN FRANCISCO';
  }

  public groundAt(x: number, z: number, y: number): GroundInfo {
    const deck = this.corridorDeckAt(x, z, y);
    if (deck) return { height: deck.y, type: deck.tunnel ? 'TUNNEL' : 'BRIDGE' };
    const g = this.world.ground(x, z, y);
    if (g.deck) return { height: g.y, type: 'BRIDGE' };
    if (g.cls === 10) return { height: this.waterY, type: 'WATER' };
    const type = g.cls === 3 || g.cls === 4 || g.cls === 8 ? 'PARK' : 'ROAD';
    return { height: g.y, type };
  }

  public roofAt(x: number, z: number, ceilingY: number): number {
    const roof = this.topAt(x, z, ceilingY);
    return roof;
  }

  public inside(x: number, z: number, y: number): boolean {
    if (!this.world.inside(x, z)) return false;
    const top = this.topAt(x, z, 1e9);
    return top < -1e8 ? true : y < top + 0.2;
  }

  public resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    _y1: number,
    out: { nx: number; nz: number }
  ): boolean {
    const corridorDeck = this.corridorDeckAt(p.x, p.z, y0);
    const g = this.world.ground(p.x, p.z, y0);
    if (!corridorDeck && !g.deck && !this.nearBridgeDeck(p.x, p.z, y0)) {
      const terrain = this.world.height(p.x, p.z);
      const roof = this.maxRoofNear(p.x, p.z, radius);
      const clearanceTop = Math.max(roof, terrain + 30);
      if (y0 > clearanceTop + 0.8) return false;
    }
    let hit = false;
    // On the Yerba Buena / I-80 corridor the terrain tiles above the tunnel hold trees and
    // buildings that have no height filter in the site collider; skip them while on the deck.
    if (!corridorDeck) {
      const worldHit = this.world.collide(p.x, p.z, radius, y0, true);
      if (worldHit && worldHit.hit) {
        p.x = worldHit.x;
        p.z = worldHit.z;
        out.nx = worldHit.nx;
        out.nz = worldHit.nz;
        hit = true;
      }
    }
    if (this.collideGuard(p, radius, y0, out)) hit = true;
    if (this.collideCorridor(p, radius, y0, out)) hit = true;
    else if (this.collideBridge(p, radius, y0, out)) hit = true;
    return hit;
  }

  /** True when a point sits just off (or on) a bridge deck at that deck's elevation. */
  private nearBridgeDeck(x: number, z: number, y: number): boolean {
    const seen = new Set<SfEdge>();
    for (let k = 0; k < 3; k++) {
      const near = this.graph.nearest(x, z, 40, (e) => !seen.has(e) && !!(e.bridge || e.__aeroDeck));
      if (!near || !near.edge) break;
      seen.add(near.edge);
      const e = near.edge;
      const level = this.graph.level
        ? this.graph.level(e, near.s)
        : (e.ya ?? 0) + ((e.yb ?? 0) - (e.ya ?? 0)) * (near.s / (e.len || 1));
      const half = Math.max(e.wr ?? 6, e.wl ?? 6);
      if (Math.abs(y - level) <= 4 && Math.abs(near.side) <= half + 8) return true;
    }
    return false;
  }

  /**
   * Fallback edge wall for every bridge whose source barrier geometry has gaps: keeps the car on
   * the deck between the road edges so a missing rail cannot drop it into the bay.
   */
  private collideBridge(p: { x: number; z: number }, radius: number, y0: number, out: { nx: number; nz: number }): boolean {
    const seen = new Set<SfEdge>();
    let best: SfNearGraph | null = null;
    let bestScore = Infinity;
    for (let k = 0; k < 4; k++) {
      const near = this.graph.nearest(p.x, p.z, 30, (e) => !seen.has(e) && !!(e.bridge || e.__aeroDeck));
      if (!near || !near.edge) break;
      seen.add(near.edge);
      const e = near.edge;
      const level = this.graph.level
        ? this.graph.level(e, near.s)
        : (e.ya ?? 0) + ((e.yb ?? 0) - (e.ya ?? 0)) * (near.s / (e.len || 1));
      const dy = Math.abs(y0 - level);
      if (dy > 4) continue;
      const half = Math.max(e.wr ?? 6, e.wl ?? 6);
      if (Math.abs(near.side) > half + 4) continue;
      const score = dy * 2 + Math.abs(near.side) / Math.max(1, half);
      if (score < bestScore) { bestScore = score; best = near; }
    }
    if (!best) return false;
    const e = best.edge;
    const half = Math.max(e.wr ?? 6, e.wl ?? 6);
    const lim = Math.max(1.4, half - Math.min(radius * 0.55, 1.0));
    if (Math.abs(best.side) <= lim) return false;
    const sign = Math.sign(best.side) || 1;
    const l = Math.hypot(best.dx, best.dz) || 1;
    const nx = -best.dz / l, nz = best.dx / l;
    p.x = best.x + nx * sign * lim;
    p.z = best.z + nz * sign * lim;
    out.nx = -nx * sign;
    out.nz = -nz * sign;
    return true;
  }

  /** Collides the car with the bridge guard rails and posts from the bridges feature. */
  private collideGuard(p: { x: number; z: number }, radius: number, y0: number, out: { nx: number; nz: number }): boolean {
    const guard = this.guard;
    if (!guard) return false;
    const R = guard.R, P = guard.P;
    const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8);
    let nx = 0, nz = 0, hit = false;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const key = (gx + 4096) * 8192 + gz + 4096;
        const rails = guard.rail.get(key);
        if (rails) {
          for (const t of rails) {
            const i = t * 7;
            const ax = R[i], az = R[i + 1];
            const dx = R[i + 2] - ax, dz = R[i + 3] - az;
            const l2 = dx * dx + dz * dz || 1;
            const f = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / l2));
            const gy = R[i + 4] + (R[i + 5] - R[i + 4]) * f;
            if (y0 > gy + 2.4 || y0 < gy - (R[i + 6] || 0.5) - 1.2) continue;
            const px = ax + dx * f, pz = az + dz * f;
            const mx = (ax + R[i + 2]) / 2, mz = (az + R[i + 3]) / 2;
            if (this.yerbaPortals.some((pt) => Math.hypot(pt.x - mx, pt.z - mz) < 16)) continue;
            const hx = p.x - px, hz = p.z - pz;
            const h = Math.hypot(hx, hz);
            const lim = radius + 0.4;
            if (h < lim) {
              const l = Math.sqrt(l2);
              const ux = h > 1e-6 ? hx / h : -dz / l, uz = h > 1e-6 ? hz / h : dx / l;
              p.x = px + ux * lim;
              p.z = pz + uz * lim;
              nx += ux; nz += uz; hit = true;
            }
          }
        }
        const posts = guard.post.get(key);
        if (posts) {
          for (const t of posts) {
            const i = t * 5;
            const ux = P[i], uz = P[i + 1], ur = P[i + 2];
            if (this.yerbaPortals.some((pt) => Math.hypot(pt.x - ux, pt.z - uz) < 16)) continue;
            if (y0 < P[i + 3] - 2.2 || y0 > P[i + 4] + 0.6) continue;
            const hx = p.x - ux, hz = p.z - uz;
            const h = Math.hypot(hx, hz);
            const lim = radius + ur + 0.15;
            if (h < lim && h > 1e-6) {
              p.x = ux + (hx / h) * lim;
              p.z = uz + (hz / h) * lim;
              nx += hx / h; nz += hz / h; hit = true;
            }
          }
        }
      }
    }
    if (hit) {
      const l = Math.hypot(nx, nz) || 1;
      out.nx = nx / l; out.nz = nz / l;
    }
    return hit;
  }

  /** Keeps the car inside tunnel bores and the Yerba Buena / bridge road corridor. */
  private collideCorridor(p: { x: number; z: number }, radius: number, y0: number, out: { nx: number; nz: number }): boolean {
    const cands = this.corridorNear(p.x, p.z);
    if (!cands.length) return false;
    // Restrict to the carriageway the car is actually on (closest deck level to the car).
    let near: SfNearGraph | null = null, bestD = Infinity;
    for (const c of cands) {
      const d = Math.abs(y0 - this.corridorLevel(c));
      if (d < bestD) { bestD = d; near = c; }
    }
    if (!near || bestD > 3.5) return false;
    const e = near.edge;
    const half = e.tunnel
      ? Math.max(e.wr ?? 8.8, e.wl ?? 8.8) - 0.4
      : Math.max(e.wr ?? 8.8, e.wl ?? 8.8) + (e.walk ?? 0);
    const lim = Math.max(1.5, half - Math.min(radius * 0.55, 1.0));
    if (Math.abs(near.side) <= lim) return false;
    const sign = Math.sign(near.side) || 1;
    const l = Math.hypot(near.dx, near.dz) || 1;
    const nx = -near.dz / l, nz = near.dx / l; // points toward +side
    p.x = near.x + nx * sign * lim;
    p.z = near.z + nz * sign * lim;
    out.nx = -nx * sign;
    out.nz = -nz * sign;
    return true;
  }

  public queryObstaclesNear(
    _x: number,
    _z: number,
    outProps: PropCollider[],
    outBarriers: Array<{ arr: number[]; idx: number }>
  ): void {
    outProps.length = 0;
    outBarriers.length = 0;
  }

  public breakProp(_p: PropCollider): void {
    // Street furniture collisions are resolved by the site's world.collide.
  }

  public resetBrokenProps(): void {
    // Nothing is destructible in the embedded SF world.
  }

  // ---------------------------------------------------------------- roofs / footprints

  private getRoofs(slot: SfSlot | undefined): TileRoofs | null {
    const data = slot?.data;
    if (!data || !data.a) return null;
    const cached = this.roofCache.get(data);
    if (cached !== undefined) return cached;

    const A = data.a;
    const bH = A.b_h;
    const n = bH?.length ?? 0;
    let result: TileRoofs | null = null;
    if (bH && n > 0 && A.b_rings && A.b_ring && A.b_pts && A.b_lo && A.b_hi) {
      const cells: Array<number[] | null> = new Array(4096).fill(null);
      const maxTop = new Float32Array(4096).fill(-Infinity);
      const buildings: RoofBuilding[] = [];
      let ringCursor = 0, ptCursor = 0;
      for (let i = 0; i < n; i++) {
        const ringCount = A.b_rings[i];
        const rings: Float32Array[] = [];
        for (let k = 0; k < ringCount; k++) {
          const len = A.b_ring[ringCursor++] ?? 0;
          if (len < 3) { ptCursor += len; continue; }
          const pts = new Float32Array(len * 2);
          for (let j = 0; j < len; j++) {
            pts[j * 2] = data.x0 + A.b_pts[(ptCursor + j) * 2] / 50;
            pts[j * 2 + 1] = data.z0 + A.b_pts[(ptCursor + j) * 2 + 1] / 50;
          }
          ptCursor += len;
          rings.push(pts);
        }
        if (rings.length === 0) continue;
        const hRaw = bH[i];
        const kind = A.b_kind ? A.b_kind[i] : 0;
        if (!(hRaw > 0) || kind === 10) continue;
        const top = ((A.b_lo[i] + A.b_hi[i]) * 0.5 + hRaw) / 50;
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const ring of rings) {
          for (let j = 0; j < ring.length; j += 2) {
            const px = ring[j], pz = ring[j + 1];
            if (px < x0) x0 = px; if (px > x1) x1 = px;
            if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
          }
        }
        const idx = buildings.length;
        buildings.push({ rings, x0, z0, x1, z1, top });
        const cx0 = Math.max(0, Math.floor((x0 - data.x0) / 4));
        const cx1 = Math.min(63, Math.floor((x1 - data.x0) / 4));
        const cz0 = Math.max(0, Math.floor((z0 - data.z0) / 4));
        const cz1 = Math.min(63, Math.floor((z1 - data.z0) / 4));
        for (let cz = cz0; cz <= cz1; cz++) {
          for (let cx = cx0; cx <= cx1; cx++) {
            const c = cz * 64 + cx;
            const list = cells[c];
            if (list) list.push(idx); else cells[c] = [idx];
            if (top > maxTop[c]) maxTop[c] = top;
          }
        }
      }
      if (buildings.length > 0) result = { x0: data.x0, z0: data.z0, cells, maxTop, buildings };
    }
    this.roofCache.set(data, result);
    return result;
  }

  private topAt(x: number, z: number, ceilingY: number): number {
    const slot = this.world.slot(x, z);
    const roofs = this.getRoofs(slot);
    if (!roofs) return -1e9;
    const cx = Math.floor((x - roofs.x0) / 4);
    const cz = Math.floor((z - roofs.z0) / 4);
    if (cx < 0 || cx > 63 || cz < 0 || cz > 63) return -1e9;
    const list = roofs.cells[cz * 64 + cx];
    if (!list) return -1e9;
    let best = -1e9;
    for (const idx of list) {
      const b = roofs.buildings[idx];
      if (b.top > ceilingY || b.top <= best) continue;
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      let hit = false;
      for (const ring of b.rings) {
        if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) break;
        if (pointInRing(ring, x, z)) { hit = true; break; }
      }
      if (hit) best = b.top;
    }
    return best;
  }

  private maxRoofNear(x: number, z: number, radius: number): number {
    const xa = x - radius - 1, xb = x + radius + 1;
    const za = z - radius - 1, zb = z + radius + 1;
    const i0 = Math.floor(xa / 256), i1 = Math.floor(xb / 256);
    const j0 = Math.floor(za / 256), j1 = Math.floor(zb / 256);
    let best = -Infinity;
    for (let ti = i0; ti <= i1; ti++) {
      for (let tj = j0; tj <= j1; tj++) {
        const slot = this.world.slots.get(`${ti}_${tj}`);
        const roofs = this.getRoofs(slot);
        if (!roofs) continue;
        const cx0 = Math.max(0, Math.floor((xa - roofs.x0) / 4));
        const cx1 = Math.min(63, Math.floor((xb - roofs.x0) / 4));
        const cz0 = Math.max(0, Math.floor((za - roofs.z0) / 4));
        const cz1 = Math.min(63, Math.floor((zb - roofs.z0) / 4));
        for (let cz = cz0; cz <= cz1; cz++) {
          for (let cx = cx0; cx <= cx1; cx++) {
            const m = roofs.maxTop[cz * 64 + cx];
            if (m > best) best = m;
          }
        }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- minimap

  private buildMinimap(): MinimapData {
    const edges = this.graph.edges ?? [];
    const hills = this.world.hills;
    let x0: number, z0: number, x1: number, z1: number;
    if (hills && hills.w > 0 && hills.h > 0) {
      // Match the streamed world-tile coverage so the land mask fills the whole minimap.
      x0 = hills.x0;
      z0 = hills.z0;
      x1 = hills.x0 + hills.w * hills.s;
      z1 = hills.z0 + hills.h * hills.s;
    } else {
      x0 = Infinity; z0 = Infinity; x1 = -Infinity; z1 = -Infinity;
      for (const e of edges) {
        const pts = e.pts;
        for (let i = 0; i < pts.length; i += 2) {
          const px = pts[i], pz = pts[i + 1];
          if (px < x0) x0 = px; if (px > x1) x1 = px;
          if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
        }
      }
      if (!Number.isFinite(x0)) { x0 = -5000; z0 = -6000; x1 = 6500; z1 = 4500; }
      x0 -= 300; x1 += 300; z0 -= 300; z1 += 300;
    }

    const W = 720;
    const H = Math.max(240, Math.round((W * (z1 - z0)) / (x1 - x0)));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d')!;
    const kx = W / (x1 - x0);
    const kz = H / (z1 - z0);
    g.fillStyle = '#0a1927';
    g.fillRect(0, 0, W, H);

    // Terrain/land mask from the engine's far heightmap, shaded by elevation.
    if (hills && hills.w > 0 && hills.h > 0) {
      const step = 2;
      const tw = Math.ceil(hills.w / step), th = Math.ceil(hills.h / step);
      const hc = document.createElement('canvas');
      hc.width = tw; hc.height = th;
      const hg = hc.getContext('2d')!;
      const img = hg.createImageData(tw, th);
      const d = img.data;
      for (let ty = 0; ty < th; ty++) {
        const sy = Math.min(hills.h - 1, ty * step);
        for (let tx = 0; tx < tw; tx++) {
          const sx = Math.min(hills.w - 1, tx * step);
          const v = hills.a[sy * hills.w + sx] / 10;
          let r: number, gg: number, b: number;
          if (v < this.waterY) {
            const t = Math.max(0, Math.min(1, (v + 60) / 60));
            r = 7 + t * 8; gg = 22 + t * 16; b = 35 + t * 20;
          } else {
            const t = Math.max(0, Math.min(1, v / 180));
            r = 30 + t * 22; gg = 45 + t * 16; b = 54 + t * 14;
          }
          const o = (ty * tw + tx) * 4;
          d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
        }
      }
      hg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(
        hc,
        (hills.x0 - x0) * kx,
        (hills.z0 - z0) * kz,
        hills.w * hills.s * kx,
        hills.h * hills.s * kz
      );
    }

    const linePath = (list: SfEdge[]) => {
      g.beginPath();
      for (const e of list) {
        const pts = e.pts;
        if (pts.length < 4) continue;
        for (let i = 0; i < pts.length; i += 2) {
          const X = (pts[i] - x0) * kx, Z = (pts[i + 1] - z0) * kz;
          if (i === 0) g.moveTo(X, Z); else g.lineTo(X, Z);
        }
      }
    };
    const minor: SfEdge[] = [], mid: SfEdge[] = [], major: SfEdge[] = [], bridges: SfEdge[] = [];
    for (const e of edges) {
      if (e.bridge) { bridges.push(e); continue; }
      const cls = e.cls ?? 'residential';
      if (cls === 'motorway' || cls === 'motorway_link' || cls === 'trunk' || cls === 'primary') major.push(e);
      else if (cls === 'secondary' || cls === 'tertiary') mid.push(e);
      else if (cls === 'service' || cls === 'busway' || cls === 'pedestrian') continue;
      else minor.push(e);
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    linePath(minor); g.strokeStyle = '#5a6874'; g.lineWidth = 3.0; g.stroke();
    linePath(mid); g.strokeStyle = '#8f9daa'; g.lineWidth = 4.8; g.stroke();
    linePath(major); g.strokeStyle = '#d79a4d'; g.lineWidth = 6.2; g.stroke();
    linePath(bridges); g.strokeStyle = '#cfd8e0'; g.lineWidth = 6.0; g.stroke();

    return { image: canvas.toDataURL('image/png'), x0, z0, x1, z1 };
  }
}

interface SfLoaderWindow extends Window {
  scoot?: { ctx?: SfCtx; ready?: boolean };
}

function tileNearTile(x: number, z: number, ti: number, tj: number, radius: number): boolean {
  const dx = Math.max(ti * 256 - x, 0, x - (ti + 1) * 256);
  const dz = Math.max(tj * 256 - z, 0, z - (tj + 1) * 256);
  return Math.hypot(dx, dz) < radius;
}

/** Waits for the embedded SF engine and its spawn-area tiles, reporting honest progress. */
export async function loadSanFranciscoCity(
  siteWin: SfLoaderWindow,
  onProgress: (text: string, fraction: number) => void,
  isDisposed: () => boolean
): Promise<SanFranciscoCity | null> {
  const start = performance.now();
  let progress = 0.1;
  let lastText = '', lastFrac = -1;
  const emit = (text: string, frac: number) => {
    const f = Math.round(Math.max(0, Math.min(1, frac)) * 200) / 200;
    if (text === lastText && f === lastFrac) return;
    lastText = text; lastFrac = f;
    onProgress(text, f);
  };
  emit('Starting San Francisco city engine', progress);

  while (!isDisposed() && performance.now() - start < 180000) {
    const scoot = siteWin.scoot;
    const ctx = scoot?.ctx;
    const world = ctx?.world;
    const elapsed = performance.now() - start;
    if (!ctx || !world) {
      emit('Starting San Francisco city engine', 0.1 + 0.1 * (1 - Math.exp(-elapsed / 12000)));
    } else if (!world.open) {
      emit('Loading San Francisco city engine', 0.22 + 0.22 * (1 - Math.exp(-elapsed / 9000)));
    } else {
      if (world.radius) {
        world.radius.near = Math.max(world.radius.near ?? 0, 420);
        world.radius.mid = Math.max(world.radius.mid ?? 0, 1380);
      }
      world.wide = true;
      world.update?.(SF_SPAWN.x, SF_SPAWN.z, 0);
      const ti = Math.floor(SF_SPAWN.x / 256), tj = Math.floor(SF_SPAWN.z / 256);
      let total = 0, done = 0;
      for (let i = ti - 3; i <= ti + 3; i++) {
        for (let j = tj - 3; j <= tj + 3; j++) {
          const key = `${i}_${j}`;
          if (!world.have.has(key) || !tileNearTile(SF_SPAWN.x, SF_SPAWN.z, i, j, 420)) continue;
          total++;
          const slot = world.slots.get(key);
          if (slot && slot.lod !== undefined && slot.lod === slot.want && slot.lod >= 0 && !slot.busy) done++;
        }
      }
      const frac = total > 0 ? done / total : 0;
      const creep = 1 - Math.exp(-elapsed / 18000);
      progress = Math.max(progress, 0.44 + 0.44 * frac + 0.06 * creep);
      emit('Building San Francisco streets', Math.min(0.95, progress));
      const settled = world.settled(SF_SPAWN.x, SF_SPAWN.z, 420);
      const busy = Number(world.busy) || 0;
      const ready = (scoot?.ready === true || elapsed > 8000) && settled && busy === 0;
      if (ready) break;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
  }

  if (isDisposed()) return null;
  const ctx = siteWin.scoot?.ctx;
  if (!ctx) return null;
  const city = new SanFranciscoCity(ctx);
  if (ctx.world.settle) {
    try { ctx.world.settle(24); } catch { /* keep streaming live */ }
  }
  emit('Ready', 1);
  return city;
}
