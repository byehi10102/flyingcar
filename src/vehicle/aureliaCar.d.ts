import type * as THREE from 'three';

export interface AureliaDoor {
  pivot: THREE.Group;
  side: number;
  open: number;
}

export interface AureliaWingState {
  status: string;
  stages: number[];
  wingAreaFactor: number;
  bayAngle: number;
  rootOut: number;
  sweepAngle: number;
  emergeScale: number;
  foldAngle: number;
}

export interface AureliaCar {
  root: THREE.Group;
  setPaint(hex: number, mode?: string): void;
  update(open: number, dt: number, target: number): void;
  updateWingAnimation(progress: number, time?: number): AureliaWingState;
  setLights(on: boolean): void;
  wheels: THREE.Group[];
  paintState: { color: THREE.Color; mode: string };
  doors: AureliaDoor[];
}

export function createAureliaCar(): AureliaCar;
