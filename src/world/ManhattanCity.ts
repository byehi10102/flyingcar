import * as THREE from 'three';
import { TelemetryData } from '../types/game';
import { WorldData, loadWorld, landAt } from '../manhattan/world/data';
import { World, ApproachSignalState } from '../manhattan/world/world';
import { PropCollider } from '../manhattan/world/props';
import { G } from '../manhattan/world/materials';
import { hoodAt } from '../manhattan/world/hoods';

export interface GroundInfo {
  height: number;
  type: TelemetryData['surfaceType'];
  ceilingY: number | null;
}

export interface MinimapData {
  image: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * Real-data Manhattan (OSM + NYC Open Data + DEM) wrapped behind the interface
 * the supercar physics & HUD use. Roads (incl. bridge decks), terrain, building
 * footprints, landmarks and water all come from the imported city model.
 */
export class ManhattanCity {
  public readonly group = new THREE.Group();
  public readonly waterY = -0.4;
  public readonly inner: World;
  public readonly spawn: { x: number; y: number; z: number; heading: number };
  public readonly minimap: MinimapData;

  constructor(private readonly w: WorldData, progress: (s: string, f: number) => void) {
    // World streams chunk groups into whatever Object3D it is given.
    this.inner = new World(this.group as unknown as THREE.Scene, w, progress);

    // Static sunny-day lighting uniforms for the city's custom shaders.
    G.uNight.value = 0;
    G.uSunDir.value.set(0.45, 0.75, 0.35).normalize();
    G.uSunColor.value.set(1, 0.95, 0.85);
    G.uSkyColor.value.set(0.42, 0.6, 0.85);
    G.uHorizon.value.set(0.73, 0.84, 0.95);

    this.spawn = this.findSpawn(0, 120);
    // Prewarm the chunks around the spawn so the first frame is a real street and skyline.
    const focus = new THREE.Vector3(this.spawn.x, this.spawn.y, this.spawn.z);
    for (let i = 0; i < 80 && this.inner.pendingNear() > 0; i++) {
      this.inner.update(focus, 24);
    }
    // Prebuild initial skyline ring during loading so cross-street/avenue sightlines
    // are complete from frame 1 and live driving stays at 60 FPS
    for (let i = 0; i < 36; i++) {
      this.inner.update(focus, 18);
    }

    this.minimap = this.buildMinimap();
  }

  public update(dt: number, focus?: THREE.Vector3): void {
    G.uTime.value += dt;
    if (focus) {
      const budget = this.inner.pendingNear() > 0 ? 4.0 : 1.6;
      this.inner.update(focus, budget);
    }
  }

  public isWaterAt(x: number, z: number): boolean {
    return !landAt(this.w, x, z);
  }

  public getDistrictName(x: number, z: number): string {
    if (this.isWaterAt(x, z)) return 'NEW YORK CITY WATERWAYS';
    const hood = hoodAt(x, z).name.toUpperCase();
    const street = this.inner.net.nearestRoadName(x, z);
    return street ? `${hood} — ${street.toUpperCase()}` : hood;
  }

  public approachSignal(x: number, z: number, dirX: number, dirZ: number): ApproachSignalState | null {
    return this.inner.approachSignal(x, z, dirX, dirZ);
  }

  /** Drivable surface: real road deck (bridges included), terrain, or water. */
  public groundAt(x: number, z: number, y: number, above = 2.2, below = above): GroundInfo {
    const s = this.inner.net.surface(x, z, y, above, below);
    if (s.road >= 0) {
      const layer = this.w.rLayer[s.road];
      const cls = this.w.rCls[s.road];
      const tunnel = (this.w.rFlags[s.road] & 8) !== 0 && (layer < 0 || cls <= 1);
      const type: TelemetryData['surfaceType'] =
        layer > 0 ? 'BRIDGE' : tunnel || layer < 0 ? 'TUNNEL' : cls <= 2 ? 'HIGHWAY' : 'ROAD';
      const ceilingY = tunnel
        ? this.inner.net.tunnelCeilingAt(s.road, s.seg, s.t, x, z)
        : null;
      return { height: s.y, type, ceilingY };
    }
    if (this.isWaterAt(x, z)) return { height: this.waterY, type: 'WATER', ceilingY: null };
    return { height: s.y, type: 'ROAD', ceilingY: null };
  }

  public roofAt(x: number, z: number, ceilingY: number): number {
    return this.inner.col.roofAt(x, z, ceilingY);
  }

  public resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    y1: number,
    out: { nx: number; nz: number }
  ): boolean {
    return this.inner.col.resolve(p, radius, y0, y1, out);
  }

  public inside(x: number, z: number, y: number): boolean {
    return this.inner.col.inside(x, z, y);
  }

  public queryObstaclesNear(
    x: number,
    z: number,
    outProps: PropCollider[],
    outBarriers: Array<{ arr: number[]; idx: number }>,
  ): void {
    this.inner.queryObstaclesNear(x, z, outProps, outBarriers);
  }

  public breakProp(p: PropCollider): void {
    this.inner.breakProp(p);
  }

  public resetBrokenProps(): void {
    this.inner.resetBrokenProps();
  }

  /** Spawn on the closest real street to Times Square, aligned with traffic. */
  private findSpawn(tx: number, tz: number) {
    const w = this.w;
    const net = this.inner.net;
    let best: { x: number; z: number; heading: number } | null = null;
    let bd = 1e9;
    for (let r = 0; r < w.nR; r++) {
      if (w.rCls[r] > 6 || w.rLayer[r] !== 0) continue;
      const s = w.rStart[r];
      for (let i = 0; i < w.rN[r] - 1; i++) {
        const ax = w.rPts[(s + i) * 2];
        const az = w.rPts[(s + i) * 2 + 1];
        const bx = w.rPts[(s + i + 1) * 2];
        const bz = w.rPts[(s + i + 1) * 2 + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const L2 = dx * dx + dz * dz || 1;
        let t = ((tx - ax) * dx + (tz - az) * dz) / L2;
        t = Math.max(0, Math.min(1, t));
        const px = ax + t * dx;
        const pz = az + t * dz;
        const d = Math.hypot(px - tx, pz - tz);
        if (d < bd) {
          bd = d;
          const L = Math.sqrt(L2);
          best = {
            x: px + (-dz / L) * net.half[r] * 0.45,
            z: pz + (dx / L) * net.half[r] * 0.45,
            heading: Math.atan2(-dx / L, -dz / L),
          };
        }
      }
    }
    const spawn = best ?? { x: tx, z: tz, heading: 0 };
    const y = this.groundAt(spawn.x, spawn.z, 800, 2.2, Infinity).height;
    return { ...spawn, y };
  }

  private buildMinimap(): MinimapData {
    const w = this.w;
    let x0 = 1e9;
    let z0 = 1e9;
    let x1 = -1e9;
    let z1 = -1e9;
    for (const L of w.land) {
      for (let i = 0; i < L.pts.length; i += 2) {
        x0 = Math.min(x0, L.pts[i]);
        x1 = Math.max(x1, L.pts[i]);
        z0 = Math.min(z0, L.pts[i + 1]);
        z1 = Math.max(z1, L.pts[i + 1]);
      }
    }
    x0 -= 300;
    x1 += 300;
    z0 -= 300;
    z1 += 300;
    const W = 260;
    const H = Math.round((W * (z1 - z0)) / (x1 - x0));
    const c = document.createElement('canvas');
    c.width = W * 2;
    c.height = H * 2;
    const g = c.getContext('2d')!;
    const k = (W * 2) / (x1 - x0);
    g.fillStyle = '#0b1722';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1d2b36';
    for (const L of w.land) {
      if (L.hole) continue;
      g.beginPath();
      for (let i = 0; i < L.pts.length; i += 2) {
        const X = (L.pts[i] - x0) * k;
        const Z = (L.pts[i + 1] - z0) * k;
        if (i) g.lineTo(X, Z);
        else g.moveTo(X, Z);
      }
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#26482f';
    for (const p of w.parks) {
      if (p.acres < 2) continue;
      g.beginPath();
      const r = p.rings[0];
      for (let i = 0; i < r.length; i += 2) {
        const X = (r[i] - x0) * k;
        const Z = (r[i + 1] - z0) * k;
        if (i) g.lineTo(X, Z);
        else g.moveTo(X, Z);
      }
      g.closePath();
      g.fill();
    }
    g.lineCap = 'round';
    for (let r = 0; r < w.nR; r++) {
      const cls = w.rCls[r];
      if (cls > 5) continue;
      g.strokeStyle = cls <= 2 ? '#e0a050' : cls === 3 ? '#9aa7b3' : '#59656f';
      g.lineWidth = cls <= 2 ? 2.4 : cls === 3 ? 1.8 : 1.2;
      g.beginPath();
      const s = w.rStart[r];
      for (let i = 0; i < w.rN[r]; i++) {
        const X = (w.rPts[(s + i) * 2] - x0) * k;
        const Z = (w.rPts[(s + i) * 2 + 1] - z0) * k;
        if (i) g.lineTo(X, Z);
        else g.moveTo(X, Z);
      }
      g.stroke();
    }
    return { image: c.toDataURL('image/png'), x0, z0, x1, z1 };
  }
}

export async function buildManhattanCity(
  progress: (s: string, f: number) => void
): Promise<ManhattanCity> {
  const w = await loadWorld(progress);
  return new ManhattanCity(w, progress);
}
