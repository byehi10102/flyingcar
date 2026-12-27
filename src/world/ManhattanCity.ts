import * as THREE from 'three';
import { TelemetryData } from '../types/game';
import { WorldData, loadWorld, landAt, xzToLonLat } from '../manhattan/world/data';
import { World, ApproachSignalState } from '../manhattan/world/world';
import { PropCollider } from '../manhattan/world/props';
import { G } from '../manhattan/world/materials';
import { hoodAt } from '../manhattan/world/hoods';
import { CityModel, loadCityModel, legacyCityRequested } from '../manhattan/world/cityModel';
import { localToGame, SITE_RIDER_SPAWN } from '../manhattan/world/siteCoords';
import { siteCityEnabled, shoreAt } from './siteCity';
import { SiteObstacles, loadSiteObstacles } from '../manhattan/world/siteObstacles';
import { SIDEWALK } from '../manhattan/world/roads';
import { CityWorld, GroundInfo, MinimapData } from './CityWorld';

/**
 * Real-data Manhattan (OSM + NYC Open Data + DEM) wrapped behind the interface
 * the supercar physics & HUD use. Roads (incl. bridge decks), terrain, building
 * footprints, landmarks and water all come from the imported city model.
 */
export class ManhattanCity implements CityWorld {
  public readonly group = new THREE.Group();
  public readonly waterY = -0.4;
  public readonly inner: World;
  public readonly spawn: { x: number; y: number; z: number; heading: number };
  public readonly minimap: MinimapData;
  /** Raw data handles for the dev-only City Auditor (`?audit=1`). */
  public auditData() {
    return { w: this.w, net: this.inner.net, obstacles: this.obstacles };
  }
  private readonly embedded = siteCityEnabled();
  private obstacles: SiteObstacles | null = null;
  private shoreCell: [number, number, { water: boolean; y: number } | null] | null = null;

  constructor(private readonly w: WorldData, progress: (s: string, f: number) => void, private readonly model?: CityModel) {
    // World streams chunk groups into whatever Object3D it is given.
    this.inner = new World(this.group as unknown as THREE.Scene, w, progress, model);

    // Static sunny-day lighting uniforms for the city's custom shaders.
    G.uNight.value = 0;
    G.uSunDir.value.set(150, 260, 130).normalize();
    G.uSunColor.value.set(1, 0.95, 0.85);
    G.uSkyColor.value.set(0.42, 0.6, 0.85);
    G.uHorizon.value.set(0.73, 0.84, 0.95);

    // Start where BikeNYC's streamed city is already built (West Village dock) when embedded,
    // otherwise use the original Times Square spawn.
    const spawnTarget: [number, number] = siteCityEnabled()
      ? localToGame(SITE_RIDER_SPAWN.x, SITE_RIDER_SPAWN.z)
      : [0, 120];
    this.spawn = this.findSpawn(spawnTarget[0], spawnTarget[1]);
    this.minimap = this.loadMinimap();
  }

  /**
   * Builds the nearest street blocks before the game is revealed, yielding between
   * slices so the 3D loading animation and progress bar keep painting.
   */
  public async warmUp(progress: (s: string, f: number) => void, wallMs = 700): Promise<void> {
    const focus = new THREE.Vector3(this.spawn.x, this.spawn.y, this.spawn.z);
    this.inner.update(focus, 8);
    const total = this.inner.pendingNear();
    if (!total) return;
    const t0 = performance.now();
    let lastPct = -1;
    const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    while (this.inner.pendingNear() > 0 && performance.now() - t0 < wallMs) {
      this.inner.update(focus, 16);
      const pct = Math.round((0.84 + 0.12 * (1 - this.inner.pendingNear() / total)) * 100);
      if (pct !== lastPct) {
        lastPct = pct;
        progress('Assembling nearby city blocks', pct / 100);
      }
      await yieldToBrowser();
    }
  }

  public update(dt: number, focus?: THREE.Vector3): void {
    G.uTime.value += dt;
    if (focus) {
      // Even when BikeNYC draws the city, the local road chunks carry the bridge barrier
      // colliders the site does not provide; build just the nearby ones.
      const budget = this.embedded ? 5.0 : this.inner.pendingNear() > 0 ? 16.0 : this.inner.tasks.length > 0 ? 6.0 : 1.6;
      this.inner.update(focus, budget);
    }
  }

  /** Ground outside the OSM land mask (the shore cities around Manhattan), cached per 2 m cell. */
  private shoreInfo(x: number, z: number): { water: boolean; y: number } | null {
    if (!this.embedded) return null;
    const kx = Math.round(x / 2), kz = Math.round(z / 2);
    if (this.shoreCell && this.shoreCell[0] === kx && this.shoreCell[1] === kz) return this.shoreCell[2];
    const info = shoreAt(x, z);
    this.shoreCell = [kx, kz, info];
    return info;
  }

  public isWaterAt(x: number, z: number): boolean {
    if (landAt(this.w, x, z)) return false;
    const shore = this.shoreInfo(x, z);
    return !shore || shore.water;
  }

  /** Name for a shore city outside the OSM dataset, approximated from real geography. */
  private shoreDistrictName(x: number, z: number): string {
    const [lon, lat] = xzToLonLat(x, z);
    if (lat < 40.655) return 'STATEN ISLAND';
    if (lon < -74.015) {
      if (lat < 40.74) return 'JERSEY CITY — HUDSON WATERFRONT';
      return lat < 40.765 ? 'HOBOKEN — HUDSON WATERFRONT' : 'WEEHAWKEN / UNION CITY — HUDSON PALISADES';
    }
    if (lat > 40.8) return 'THE BRONX';
    return lat < 40.735 ? 'BROOKLYN' : 'QUEENS';
  }

  public getDistrictName(x: number, z: number): string {
    if (this.isWaterAt(x, z)) return 'NEW YORK CITY WATERWAYS';
    if (!landAt(this.w, x, z)) return this.shoreDistrictName(x, z);
    const hood = hoodAt(x, z).name.toUpperCase();
    const street = this.inner.net.nearestRoadName(x, z);
    return street ? `${hood} — ${street.toUpperCase()}` : hood;
  }

  public approachSignal(x: number, z: number, dirX: number, dirZ: number): ApproachSignalState | null {
    return this.inner.approachSignal(x, z, dirX, dirZ);
  }

  /** Drivable surface: real road deck (bridges included), terrain, or water. */
  public groundAt(x: number, z: number, y: number): GroundInfo {
    const s = this.inner.net.surface(x, z, y, 2.2);
    if (s.road >= 0) {
      const layer = this.w.rLayer[s.road];
      const cls = this.w.rCls[s.road];
      const type: TelemetryData['surfaceType'] =
        layer > 0 ? 'BRIDGE' : layer < 0 ? 'TUNNEL' : cls <= 2 ? 'HIGHWAY' : 'ROAD';
      return { height: s.y, type };
    }
    if (landAt(this.w, x, z)) {
      // The embedded BikeNYC roads are wider/flatter than the old road dataset. Removing the
      // old 0.22 m sidewalk lip here stops the physics from tripping over invisible curbs at
      // the old carriageway edge while the visible site road is still flat asphalt.
      return { height: s.y - (this.embedded ? SIDEWALK : 0), type: 'ROAD' };
    }
    const shore = this.shoreInfo(x, z);
    if (shore && !shore.water) return { height: shore.y, type: 'ROAD' };
    return { height: this.waterY, type: 'WATER' };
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
    if (this.embedded && this.obstacles) {
      const localProps: PropCollider[] = [];
      this.inner.queryObstaclesNear(x, z, localProps, outBarriers);
      this.obstacles.query(x, z, outProps);
      return;
    }
    this.inner.queryObstaclesNear(x, z, outProps, outBarriers);
  }

  public breakProp(p: PropCollider): void {
    if (this.embedded && this.obstacles) {
      this.obstacles.breakProp(p);
      return;
    }
    this.inner.breakProp(p);
  }

  public async loadObstacles(url: string, progress: (s: string, f: number) => void): Promise<void> {
    progress('Indexing street trees, signs & furniture', 0.83);
    try {
      this.obstacles = await loadSiteObstacles(
        this.w,
        url,
        // Raw site point positions can sit in the carriageway/bike lane where the site
        // renderer shifts the visible object onto the sidewalk; skip anything under 0.9 m
        // clear of the road so tiny props never act as invisible bumps.
        (x, z) => this.inner.net.roadClearance(x, z) < 0.9,
      );
    } catch (err) {
      console.warn('Street obstacle map unavailable:', err);
    }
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
    const y = this.groundAt(spawn.x, spawn.z, 800).height;
    return { ...spawn, y };
  }

  /** Draws the minimap on the first visit, then reuses the saved image and bounds. */
  private loadMinimap(): MinimapData {
    // Change the version number whenever the map data or minimap colours change.
    const key = `minimap-v1-${this.model ? 'model' : 'legacy'}`;
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved) as MinimapData;
    } catch {
      // storage blocked or corrupt: draw it again
    }
    const map = this.buildMinimap();
    try {
      localStorage.setItem(key, JSON.stringify(map));
    } catch {
      // storage full or blocked: the game still works
    }
    return map;
  }

  private buildMinimap(): MinimapData {
    const w = this.w;
    let x0 = 1e9;
    let z0 = 1e9;
    let x1 = -1e9;
    let z1 = -1e9;
    const grow = (x: number, z: number) => {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    };
    for (const L of w.land) for (let i = 0; i < L.pts.length; i += 2) grow(L.pts[i], L.pts[i + 1]);
    for (let r = 0; r < w.nR; r++) {
      const s = w.rStart[r];
      for (let i = 0; i < w.rN[r]; i++) grow(w.rPts[(s + i) * 2], w.rPts[(s + i) * 2 + 1]);
    }
    if (this.model) {
      const mb = this.model.bounds;
      grow(mb.x0, mb.z0); grow(mb.x1, mb.z1);
    } else {
      for (let i = 0; i < w.nB; i++) {
        grow(w.bBB[i * 4], w.bBB[i * 4 + 1]); grow(w.bBB[i * 4 + 2], w.bBB[i * 4 + 1]);
        grow(w.bBB[i * 4], w.bBB[i * 4 + 3]); grow(w.bBB[i * 4 + 2], w.bBB[i * 4 + 3]);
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
    // Building footprints of the active city model. One path per footprint: a single
    // combined 57k-ring path makes the browser's canvas fill 50x slower.
    g.fillStyle = '#344755';
    if (this.model) {
      const d = this.model.data;
      for (let i = 0; i < d.nB; i++) {
        for (let p = d.bPolyStart[i]; p < d.bPolyStart[i + 1]; p++) {
          const s = d.polyStart[p], e = d.polyStart[p + 1];
          if (e - s < 3) continue;
          g.beginPath();
          for (let j = s; j < e; j++) {
            const X = (d.pts[j * 2] - x0) * k;
            const Z = (d.pts[j * 2 + 1] - z0) * k;
            if (j > s) g.lineTo(X, Z); else g.moveTo(X, Z);
          }
          g.closePath();
          g.fill();
        }
      }
    } else {
      for (let i = 0; i < w.nB; i++) {
        const n = w.bN[i], s = w.bStart[i];
        g.beginPath();
        for (let j = 0; j < n; j++) {
          const X = (w.bPts[(s + j) * 2] - x0) * k;
          const Z = (w.bPts[(s + j) * 2 + 1] - z0) * k;
          if (j) g.lineTo(X, Z); else g.moveTo(X, Z);
        }
        g.closePath();
        g.fill();
      }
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
  const city = legacyCityRequested()
    ? new ManhattanCity(w, progress)
    : new ManhattanCity(w, progress, await loadCityModel(progress));
  if (siteCityEnabled()) {
    const base = import.meta.env.BASE_URL || '/';
    await city.loadObstacles(`${base}models/site-obstacles.bin`, progress);
  } else {
    await city.warmUp(progress);
  }
  return city;
}
