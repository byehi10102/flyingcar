import type * as THREE from 'three';
import { CityWorld, GroundInfo, MinimapData } from './CityWorld';
import { PropCollider } from '../manhattan/world/props';

/**
 * Toronto city provider backed by the actual Toronto model from
 * https://github.com/hhaidar/toronto-simulator, built into public/toronto (see
 * scripts/build-toronto-site.mjs). The WebGPU engine renders the city; our physics queries its
 * collider/building/road data and drives its fly camera from our supercar chase camera.
 * Needs a WebGPU-capable browser (Chrome, Edge, Safari 26+).
 */

interface TorCollider {
  kindAt(x: number, z: number): number;
  ground(x: number, z: number): number;
  wet(x: number, z: number): boolean;
  move(x: number, z: number, dx: number, dz: number, radius: number, top?: number, bottom?: number): [number, number];
}
interface TorBuildingRaw {
  outer: ArrayLike<number>;
  y0?: number;
  y1?: number;
  name?: string;
}
interface TorEdge {
  pts: ArrayLike<number>;
  cls?: string;
  width?: number;
  name?: string;
  tram?: boolean;
}
interface TorStreets {
  edges: TorEdge[];
}
interface TorNpcSim {
  update: (dt: number, view: unknown, env: unknown) => void;
  peds?: { count: number };
  vehicles?: { count: number };
}
interface TorWorld {
  collider: TorCollider;
  buildings: { buildings: TorBuildingRaw[] };
  streets: TorStreets;
  sim?: TorNpcSim;
  crowd?: { max: number };
  fleet?: { max: number };
  farTraffic?: { on: boolean };
  heightAt(x: number, z: number): number;
}
interface TorState {
  ready: boolean;
  loading: number;
  loadingLabel?: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  street: string;
  nearby: string;
  muted?: boolean;
  counts?: { people: number; vehicles: number };
}
export interface TorSim {
  state: TorState;
  world: TorWorld;
  player?: { mode: string; x: number; y: number; z: number; yaw: number; pitch: number };
  frames?: number;
  setVolume?(v: number): void;
  toggleMute?(): void;
  setQuality?(q: 'auto' | 'performance' | 'balanced' | 'ultra'): void;
}
export type TorontoSiteWindow = Window & {
  __torBoot?: { state: TorState };
  __sim?: TorSim;
  __extCam?: { x: number; y: number; z: number; yaw: number; pitch: number };
};

export const TOR_SPAWN = { x: -15.2, z: -536.98, yaw: -1.575 };
/** City-only Toronto: HUD/start screen, walking hands, people, traffic, audio and photos off. */
// `device` is left to the engine: it detects phones/tablets (LEAN mode: smaller caps, memory
// guard, low quality ladder) and uses the desktop profile on computers.
export const TOR_FRAME_PATH =
  'toronto/index.html?ui=0&mode=fly&cityOnly=1' +
  `&x=${TOR_SPAWN.x}&z=${TOR_SPAWN.z}&yaw=${TOR_SPAWN.yaw}` +
  '&weather=clear&season=summer&hour=14&clock=0&quality=auto';

const KIND_GRASS = 3;
const KIND_LOT = 4;
const KIND_DECK = 7;
const KIND_QUAY = 10;
const KIND_OUTER = 11;
const KIND_SAND = 15;

interface TorBuilding {
  outer: Float32Array;
  x0: number; z0: number; x1: number; z1: number;
  top: number;
}

function pointInPolygon(poly: ArrayLike<number>, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const zi = poly[i + 1], zj = poly[j + 1];
    if (zi > z !== zj > z && x < ((poly[j] - poly[i]) * (z - zi)) / (zj - zi) + poly[i]) inside = !inside;
  }
  return inside;
}

export class TorontoCity implements CityWorld {
  public readonly spawn: { x: number; y: number; z: number; heading: number };
  public readonly minimap: MinimapData;
  public readonly waterY = 0;
  /** Raw model handles for the dev-only City Auditor (`?audit=1`). */
  public auditData() {
    return { sim: this.sim, world: this.world, buildings: this.buildings };
  }
  private readonly sim: TorSim;
  private readonly world: TorWorld;
  private readonly collider: TorCollider;
  private readonly buildings: TorBuilding[];
  private readonly grid: Array<number[] | null>;
  private readonly gridX0: number;
  private readonly gridZ0: number;
  private readonly gridCols: number;
  private readonly gridRows: number;
  private readonly cell = 64;
  private lastResolveX = NaN;
  private lastResolveZ = NaN;

  constructor(sim: TorSim) {
    this.sim = sim;
    this.world = sim.world;
    this.collider = sim.world.collider;
    this.disableNpcs();

    const indexed = this.indexBuildings();
    this.buildings = indexed.buildings;
    this.grid = indexed.grid;
    this.gridX0 = indexed.x0;
    this.gridZ0 = indexed.z0;
    this.gridCols = indexed.cols;
    this.gridRows = indexed.rows;

    const sx = TOR_SPAWN.x, sz = TOR_SPAWN.z;
    this.spawn = {
      x: sx,
      y: this.groundAt(sx, sz, 100).height,
      z: sz,
      heading: TOR_SPAWN.yaw,
    };
    this.minimap = this.buildMinimap();
  }

  /** Removes every pedestrian and vehicle while keeping all static city geometry/colliders. */
  private disableNpcs(): void {
    try {
      this.sim.setVolume?.(0);
      if (this.sim.state) this.sim.state.muted = true;
    } catch { /* ignore audio state */ }
    const w = this.world;
    try {
      if (w.sim) {
        if (w.sim.peds) w.sim.peds.count = 0;
        if (w.sim.vehicles) w.sim.vehicles.count = 0;
        w.sim.update = () => {};
      }
      if (w.crowd) w.crowd.max = 0;
      if (w.fleet) w.fleet.max = 0;
      if (w.farTraffic) w.farTraffic.on = false;
    } catch { /* keep the city playable even if the NPC internals change */ }
  }

  public update(_dt: number, _focus?: THREE.Vector3): void {
    // The embedded engine runs its own update/render loop around our synced camera.
  }

  public isWaterAt(x: number, z: number): boolean {
    const k = this.collider.kindAt(x, z);
    return k === KIND_QUAY || k === KIND_OUTER;
  }

  public getDistrictName(x: number, z: number): string {
    if (this.isWaterAt(x, z)) return 'LAKE ONTARIO';
    const st = this.sim.state;
    const street = (st.street || '').trim();
    const nearby = (st.nearby || '').trim();
    if (street && nearby && street !== nearby) return `${nearby.toUpperCase()} — ${street.toUpperCase()}`;
    if (street) return street.toUpperCase();
    if (nearby) return nearby.toUpperCase();
    return 'DOWNTOWN TORONTO';
  }

  public groundAt(x: number, z: number, _y: number): GroundInfo {
    const k = this.collider.kindAt(x, z);
    if (k === KIND_QUAY || k === KIND_OUTER) return { height: this.waterY, type: 'WATER' };
    let h = this.collider.ground(x, z);
    if (!Number.isFinite(h) || h < -100) h = 0;
    let type: GroundInfo['type'] = 'ROAD';
    if (k === KIND_GRASS || k === KIND_LOT || k === KIND_SAND) type = 'PARK';
    else if (k === KIND_DECK) type = 'BRIDGE';
    return { height: h, type };
  }

  public roofAt(x: number, z: number, ceilingY: number): number {
    return this.topAt(x, z, ceilingY);
  }

  public inside(x: number, z: number, y: number): boolean {
    const top = this.topAt(x, z, 1e9);
    return top > -1e8 && y < top - 0.1;
  }

  public resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    _y1: number,
    out: { nx: number; nz: number }
  ): boolean {
    const kind = this.collider.kindAt(p.x, p.z);
    if (kind !== KIND_QUAY && kind !== KIND_OUTER) {
      const terrain = this.collider.ground(p.x, p.z);
      const roof = this.maxTopNear(p.x, p.z, radius);
      const clearance = Math.max(roof, (Number.isFinite(terrain) ? terrain : 0) + 12);
      if (y0 > clearance + 0.8) {
        this.lastResolveX = p.x; this.lastResolveZ = p.z;
        return false;
      }
    }
    const wantX = p.x, wantZ = p.z;
    let fromX = this.lastResolveX, fromZ = this.lastResolveZ;
    if (!Number.isFinite(fromX) || !Number.isFinite(fromZ) || Math.hypot(wantX - fromX, wantZ - fromZ) > 6) {
      fromX = wantX; fromZ = wantZ; // respawn / teleport: don't sweep across the whole map
    }
    let res: [number, number];
    try {
      res = this.collider.move(fromX, fromZ, wantX - fromX, wantZ - fromZ, radius, y0 + 1.2, y0);
    } catch {
      res = [wantX, wantZ];
    }
    // Resolve any remaining overlap at the destination too (e.g. after a teleport/reset).
    try {
      res = this.collider.move(res[0], res[1], 0, 0, radius, y0 + 1.2, y0);
    } catch { /* ignore */ }
    const dx = res[0] - wantX, dz = res[1] - wantZ;
    const moved = Math.hypot(dx, dz);
    p.x = res[0]; p.z = res[1];
    if (moved > 1e-4) {
      out.nx = dx / moved;
      out.nz = dz / moved;
      this.lastResolveX = p.x; this.lastResolveZ = p.z;
      return true;
    }
    this.lastResolveX = res[0]; this.lastResolveZ = res[1];
    return false;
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
    // Static obstacles are resolved by the city's collider; nothing is destructible here.
  }

  public resetBrokenProps(): void {
    // Nothing to reset.
  }

  // ---------------------------------------------------------------- building heights / roofs

  private indexBuildings(): {
    buildings: TorBuilding[]; grid: Array<number[] | null>;
    x0: number; z0: number; cols: number; rows: number;
  } {
    const raw = this.world.buildings?.buildings ?? [];
    const buildings: TorBuilding[] = [];
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    const prepared: Array<{ b: TorBuilding; idx: number } | null> = [];
    for (const rb of raw) {
      const outer = rb.outer;
      if (!outer || outer.length < 6) { prepared.push(null); continue; }
      const top = Number(rb.y1) || 0;
      if (top <= 0) { prepared.push(null); continue; }
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < outer.length; i += 2) {
        const px = outer[i], pz = outer[i + 1];
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
      }
      if (!Number.isFinite(x0)) { prepared.push(null); continue; }
      const b: TorBuilding = { outer: outer as Float32Array, x0, z0, x1, z1, top };
      const idx = buildings.length;
      buildings.push(b);
      prepared.push({ b, idx });
      if (x0 < minX) minX = x0; if (x1 > maxX) maxX = x1;
      if (z0 < minZ) minZ = z0; if (z1 > maxZ) maxZ = z1;
    }
    if (!buildings.length) {
      return { buildings, grid: [], x0: 0, z0: 0, cols: 0, rows: 0 };
    }
    const cell = this.cell;
    const x0 = Math.floor((minX - cell) / cell) * cell;
    const z0 = Math.floor((minZ - cell) / cell) * cell;
    const cols = Math.max(1, Math.ceil((maxX + cell - x0) / cell));
    const rows = Math.max(1, Math.ceil((maxZ + cell - z0) / cell));
    const grid: Array<number[] | null> = new Array(cols * rows).fill(null);
    for (const item of prepared) {
      if (!item) continue;
      const b = item.b;
      const idx = item.idx;
      const cx0 = Math.max(0, Math.floor((b.x0 - x0) / cell));
      const cx1 = Math.min(cols - 1, Math.floor((b.x1 - x0) / cell));
      const cz0 = Math.max(0, Math.floor((b.z0 - z0) / cell));
      const cz1 = Math.min(rows - 1, Math.floor((b.z1 - z0) / cell));
      for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const c = cz * cols + cx;
          const list = grid[c];
          if (list) list.push(idx); else grid[c] = [idx];
        }
      }
    }
    return { buildings, grid, x0, z0, cols, rows };
  }

  private topAt(x: number, z: number, ceilingY: number): number {
    if (!this.grid.length) return -1e9;
    const cx = Math.floor((x - this.gridX0) / this.cell);
    const cz = Math.floor((z - this.gridZ0) / this.cell);
    if (cx < 0 || cx >= this.gridCols || cz < 0 || cz >= this.gridRows) return -1e9;
    const list = this.grid[cz * this.gridCols + cx];
    if (!list) return -1e9;
    let best = -1e9;
    for (const idx of list) {
      const b = this.buildings[idx];
      if (b.top > ceilingY || b.top <= best) continue;
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (pointInPolygon(b.outer, x, z)) best = b.top;
    }
    return best;
  }

  private maxTopNear(x: number, z: number, radius: number): number {
    if (!this.grid.length) return -Infinity;
    const xa = x - radius - 1, xb = x + radius + 1;
    const za = z - radius - 1, zb = z + radius + 1;
    const cx0 = Math.max(0, Math.floor((xa - this.gridX0) / this.cell));
    const cx1 = Math.min(this.gridCols - 1, Math.floor((xb - this.gridX0) / this.cell));
    const cz0 = Math.max(0, Math.floor((za - this.gridZ0) / this.cell));
    const cz1 = Math.min(this.gridRows - 1, Math.floor((zb - this.gridZ0) / this.cell));
    let best = -Infinity;
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const list = this.grid[cz * this.gridCols + cx];
        if (!list) continue;
        for (const idx of list) {
          const b = this.buildings[idx];
          if (b.top <= best) continue;
          if (b.x1 < xa || b.x0 > xb || b.z1 < za || b.z0 > zb) continue;
          best = b.top;
        }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- minimap

  private buildMinimap(): MinimapData {
    const edges = this.world.streets?.edges ?? [];
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const e of edges) {
      const pts = e.pts;
      for (let i = 0; i < pts.length; i += 2) {
        const x = pts[i], z = pts[i + 1];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    if (!Number.isFinite(minX)) { minX = -4200; maxX = 1500; minZ = -1500; maxZ = 1200; }
    const x0 = minX - 160, x1 = maxX + 160;
    const z0 = minZ - 160, z1 = Math.max(maxZ + 160, maxZ + 650);

    const W = 720;
    const H = Math.max(260, Math.round((W * (z1 - z0)) / (x1 - x0)));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d')!;
    const kx = W / (x1 - x0), kz = H / (z1 - z0);

    // Land / water / park mask sampled from the engine's own surface kinds.
    const gw = 200, gh = Math.max(40, Math.round((gw * (z1 - z0)) / (x1 - x0)));
    const mask = document.createElement('canvas');
    mask.width = gw; mask.height = gh;
    const mg = mask.getContext('2d')!;
    const img = mg.createImageData(gw, gh);
    const data = img.data;
    for (let gy = 0; gy < gh; gy++) {
      const z = z0 + ((gy + 0.5) / gh) * (z1 - z0);
      for (let gx = 0; gx < gw; gx++) {
        const x = x0 + ((gx + 0.5) / gw) * (x1 - x0);
        let k = KIND_OUTER;
        try { k = this.collider.kindAt(x, z); } catch { /* ignore */ }
        let r: number, gg: number, b: number;
        if (k === KIND_QUAY || k === KIND_OUTER) { r = 9; gg = 27; b = 42; }
        else if (k === KIND_GRASS) { r = 34; gg = 65; b = 43; }
        else if (k === KIND_LOT || k === KIND_SAND) { r = 37; gg = 52; b = 54; }
        else { r = 30; gg = 45; b = 57; }
        const o = (gy * gw + gx) * 4;
        data[o] = r; data[o + 1] = gg; data[o + 2] = b; data[o + 3] = 255;
      }
    }
    mg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(mask, 0, 0, W, H);

    const groups: Record<string, TorEdge[]> = { major: [], mid: [], minor: [], path: [] };
    for (const e of edges) {
      const cls = e.cls ?? 'residential';
      if (cls === 'motorway' || cls === 'motorway_link' || cls === 'trunk' || cls === 'primary') groups.major.push(e);
      else if (cls === 'secondary' || cls === 'tertiary') groups.mid.push(e);
      else if (cls === 'service' || cls === 'busway' || cls === 'pedestrian') groups.path.push(e);
      else groups.minor.push(e);
    }
    const strokeGroup = (list: TorEdge[], color: string, width: number) => {
      g.beginPath();
      for (const e of list) {
        const pts = e.pts;
        if (pts.length < 4) continue;
        for (let i = 0; i < pts.length; i += 2) {
          const X = (pts[i] - x0) * kx, Z = (pts[i + 1] - z0) * kz;
          if (i === 0) g.moveTo(X, Z); else g.lineTo(X, Z);
        }
      }
      g.strokeStyle = color; g.lineWidth = width; g.stroke();
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    strokeGroup(groups.path, '#47545f', 2.4);
    strokeGroup(groups.minor, '#64737f', 3.4);
    strokeGroup(groups.mid, '#9aa8b5', 5.0);
    strokeGroup(groups.major, '#e0a050', 6.4);

    return { image: canvas.toDataURL('image/png'), x0, z0, x1, z1 };
  }
}

/** Waits for the embedded Toronto engine and reports its real loading progress. */
export async function loadTorontoCity(
  siteWin: TorontoSiteWindow,
  onProgress: (text: string, fraction: number) => void,
  isDisposed: () => boolean
): Promise<TorontoCity | null> {
  let lastText = '', lastFrac = -1;
  const emit = (text: string, frac: number) => {
    const f = Math.round(Math.max(0, Math.min(1, frac)) * 200) / 200;
    if (text === lastText && f === lastFrac) return;
    lastText = text; lastFrac = f;
    onProgress(text, f);
  };
  emit('Starting Toronto city engine', 0.05);
  if (typeof navigator !== 'undefined' && !('gpu' in navigator)) {
    throw new Error(
      'Toronto needs a WebGPU-capable browser (Chrome, Edge or Safari 26+; on iPhone/iPad that means iOS 26+). Try another browser or choose another city.'
    );
  }

  const started = performance.now();
  let ready = false;
  // The production build is ~300 MB and needs WebGPU shader compilation, so first loads on slower
  // machines can legitimately take minutes; the loop reports real progress from the engine.
  while (!isDisposed() && performance.now() - started < 300000) {
    const sim = siteWin.__sim;
    const boot = siteWin.__torBoot;
    const elapsed = performance.now() - started;
    if (sim?.state?.ready && sim.world) {
      ready = true;
      break;
    }
    // The site reports startup failures as text in #hud (also with ?ui=0).
    let hudText = '';
    try { hudText = siteWin.document.getElementById('hud')?.textContent ?? ''; } catch { /* ignore */ }
    if (
      /WebGPU|couldn.t be loaded|can.t draw|can.t be drawn|couldn.t draw|couldn.t be drawn|went wrong|graphics chip|page was closed|memory ran out|did not arrive|not arriving/i.test(
        hudText
      )
    ) {
      const first = hudText.split('.')[0].replace(/\s+/g, ' ').trim();
      const msg = first ? `${first.slice(0, 180)}. Toronto needs a WebGPU-capable browser and enough memory.` : '';
      throw new Error(msg || 'Toronto city could not start. It needs a WebGPU-capable browser.');
    }
    const state = sim?.state ?? boot?.state;
    if (state) {
      const l = Math.max(0, Math.min(1, Number(state.loading) || 0));
      const raw = 0.08 + 0.84 * l;
      const label = (state.loadingLabel || '').trim();
      emit(label ? `Building Toronto — ${label}` : 'Building Toronto', raw);
    } else {
      emit('Starting Toronto city engine', 0.05 + 0.08 * (1 - Math.exp(-elapsed / 15000)));
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
  }

  if (isDisposed()) return null;
  const sim = siteWin.__sim;
  if (!ready || !sim) {
    throw new Error(
      'Toronto timed out while starting. It needs a WebGPU-capable browser (Chrome, Edge or Safari 26+) and enough graphics memory.'
    );
  }
  const city = new TorontoCity(sim);
  emit('Ready', 1);
  return city;
}
