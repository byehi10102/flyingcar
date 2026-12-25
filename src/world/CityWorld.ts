import type * as THREE from 'three';
import { TelemetryData } from '../types/game';
import { PropCollider } from '../manhattan/world/props';

export interface GroundInfo {
  height: number;
  type: TelemetryData['surfaceType'];
}

export interface MinimapData {
  image: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Everything the supercar physics and HUD need from a playable city. */
export interface CityWorld {
  readonly spawn: { x: number; y: number; z: number; heading: number };
  readonly minimap: MinimapData;
  readonly waterY: number;
  /** Optional overlay geometry drawn by the game renderer (e.g. tunnel interiors). */
  readonly extraVisual?: THREE.Object3D | null;

  update(dt: number, focus?: THREE.Vector3): void;
  isWaterAt(x: number, z: number): boolean;
  getDistrictName(x: number, z: number): string;
  groundAt(x: number, z: number, y: number): GroundInfo;
  roofAt(x: number, z: number, ceilingY: number): number;
  resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    y1: number,
    out: { nx: number; nz: number }
  ): boolean;
  inside(x: number, z: number, y: number): boolean;
  queryObstaclesNear(
    x: number,
    z: number,
    outProps: PropCollider[],
    outBarriers: Array<{ arr: number[]; idx: number }>
  ): void;
  breakProp(p: PropCollider): void;
  resetBrokenProps(): void;
}
