import type * as THREE from 'three';
import { CityWorld, GroundInfo, MinimapData } from './CityWorld';
import { PropCollider } from '../manhattan/world/props';

/**
 * Washington, D.C. city provider backed by the open city model from
 * https://github.com/gregmiller00/open-dc, built into public/dc (see scripts/build-dc-site.mjs).
 * The iframe renders the real District model; our physics, camera, HUD and collisions query its
 * live API (window.__dc) and drive its camera through window.__extCam. The site bundles only the
 * static city modules (no open-dc player, traffic, people, buses, metro, audio or UI).
 *
 * DC world coordinates are game coordinates directly: x east, y up (NAVD88), z south.
 */

export interface DcBootState {
  stage: string;
  text: string;
  fraction: number;
  ready: boolean;
  error: string | null;
  tier: string;
}

export interface DcApi {
  readonly ready: boolean;
  readonly mode: string;
  setQuality(mode: 'auto' | 'performance' | 'balanced' | 'ultra'): void;
  groundAt(x: number, z: number, y: number): GroundInfo;
  isWaterAt(x: number, z: number): boolean;
  roofAt(x: number, z: number, ceilingY: number): number;
  inside(x: number, z: number, y: number): boolean;
  resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    y1: number,
    out: { nx: number; nz: number }
  ): boolean;
  queryObstaclesNear(
    x: number,
    z: number,
    outProps: PropCollider[],
    outBarriers: Array<{ arr: number[]; idx: number }>
  ): void;
  districtName(x: number, z: number): string;
  stats(): Record<string, unknown>;
}

export type DcSiteWindow = Window & {
  __dc?: DcApi;
  __dcBoot?: DcBootState;
  __extCam?: {
    pos: { x: number; y: number; z: number };
    quat: { x: number; y: number; z: number; w: number };
    fov: number;
  };
};

/** Pennsylvania Avenue NW near 13th Street, facing east-southeast toward the Capitol. */
export const DC_SPAWN = { x: 500, z: -659, yaw: 1.915 };
/** Tidal water surface in NAVD88 metres (the depth map and terrain agree at 2.74 m). */
export const DC_WATER_Y = 2.74;
/** Same-origin lean open-dc entry (public/dc); quality and streaming are applied live via window.__dc. */
export const DC_FRAME_PATH = 'dc/index.html';

// open-dc's full map image: 29 × 21 tiles of 256 m starting at (-3328, -3328).
const MAP_X0 = -3328;
const MAP_Z0 = -3328;
const MAP_X1 = 4096;
const MAP_Z1 = 2048;

export class WashingtonDcCity implements CityWorld {
  public readonly spawn: { x: number; y: number; z: number; heading: number };
  public readonly minimap: MinimapData;
  public readonly waterY = DC_WATER_Y;
  private readonly api: DcApi;

  constructor(api: DcApi) {
    this.api = api;
    const g = api.groundAt(DC_SPAWN.x, DC_SPAWN.z, 60);
    this.spawn = {
      x: DC_SPAWN.x,
      y: Number.isFinite(g?.height) ? g.height : 0,
      z: DC_SPAWN.z,
      // open-dc forward is (sin yaw, -cos yaw); game forward is (-sin heading, -cos heading).
      heading: -DC_SPAWN.yaw,
    };
    const base = import.meta.env.BASE_URL || '/';
    this.minimap = {
      image: `${base}dc/ui/map/all.webp`,
      x0: MAP_X0,
      z0: MAP_Z0,
      x1: MAP_X1,
      z1: MAP_Z1,
    };
  }

  public update(_dt: number, _focus?: THREE.Vector3): void {
    // The iframe runs its own render loop around the chase camera synced from App.tsx.
  }

  public isWaterAt(x: number, z: number): boolean {
    return this.api.isWaterAt(x, z);
  }

  public getDistrictName(x: number, z: number): string {
    return this.api.districtName(x, z);
  }

  public groundAt(x: number, z: number, y: number): GroundInfo {
    const g = this.api.groundAt(x, z, y);
    if (!g || !Number.isFinite(g.height)) return { height: 0, type: 'ROAD' };
    return { height: g.height, type: g.type };
  }

  public roofAt(x: number, z: number, ceilingY: number): number {
    const r = this.api.roofAt(x, z, ceilingY);
    return Number.isFinite(r) ? r : -Infinity;
  }

  public inside(x: number, z: number, y: number): boolean {
    return this.api.inside(x, z, y);
  }

  public resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    y1: number,
    out: { nx: number; nz: number }
  ): boolean {
    return this.api.resolveVehicle(p, radius, y0, y1, out);
  }

  public queryObstaclesNear(
    x: number,
    z: number,
    outProps: PropCollider[],
    outBarriers: Array<{ arr: number[]; idx: number }>
  ): void {
    this.api.queryObstaclesNear(x, z, outProps, outBarriers);
  }

  public breakProp(_p: PropCollider): void {
    // Static city colliders only; nothing is destructible here.
  }

  public resetBrokenProps(): void {
    // Nothing to reset.
  }
}

export async function loadWashingtonDcCity(
  siteWin: DcSiteWindow,
  onProgress: (text: string, fraction: number) => void,
  isDisposed: () => boolean
): Promise<WashingtonDcCity | null> {
  const start = performance.now();
  let progress = 0.04;
  let lastText = '';
  let lastFrac = -1;
  const emit = (text: string, frac: number) => {
    const f = Math.round(Math.max(0, Math.min(1, frac)) * 200) / 200;
    if (text === lastText && f === lastFrac) return;
    lastText = text;
    lastFrac = f;
    onProgress(text, f);
  };
  emit('Starting Washington, D.C. city engine', progress);

  let loaded = false;
  // Phones and slow connections can take a while for the first city blocks; same 300 s budget.
  while (!isDisposed() && performance.now() - start < 300000) {
    const boot = siteWin.__dcBoot;
    const dc = siteWin.__dc;
    const elapsed = performance.now() - start;
    if (boot?.error) throw new Error(boot.error);
    if (!boot || !dc) {
      emit('Starting Washington, D.C. city engine', 0.06 + 0.06 * (1 - Math.exp(-elapsed / 10000)));
    } else {
      const raw = Number.isFinite(boot.fraction) ? boot.fraction : 0;
      progress = Math.max(progress, Math.max(0, Math.min(1, raw)));
      if (boot.ready && dc.ready) {
        loaded = true;
        break;
      }
      emit(boot.text || 'Building Washington, D.C.', progress);
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
  }

  if (isDisposed()) return null;
  const api = siteWin.__dc;
  if (!loaded || !api?.ready) {
    throw new Error('Washington, D.C. timed out while loading the city. Please retry or choose another city.');
  }
  emit('Ready', 1);
  return new WashingtonDcCity(api);
}
