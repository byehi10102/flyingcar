import type { CityId } from '../cities';

export type AuditClass =
  | 'road-bump'
  | 'road-graph'
  | 'prop-placement'
  | 'intersection'
  | 'collision-coverage'
  | 'multi-level'
  | 'guardrail'
  | 'probe-yjump'
  | 'probe-contact'
  | 'probe-pitch'
  | 'camera-occlusion'
  | 'live'
  | 'mark';

export type AuditVerdict = 'confirmed' | 'false-positive' | 'fixed';
export type AuditSeverity = 'low' | 'medium' | 'high';

export interface AuditFlag {
  id: string;
  class: AuditClass;
  subtype?: string;
  severity: AuditSeverity;
  city: CityId;
  position: { x: number; y: number; z: number };
  heading: number;
  street?: string;
  metrics: Record<string, number | string | boolean>;
  description: string;
  source: 'static' | 'probe' | 'live' | 'mark';
  createdAt: number;
  verdict?: AuditVerdict;
  note?: string;
  screenshot?: string;
  camera?: { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };
}

export interface AuditReport {
  version: 1;
  buildId: string;
  city: CityId;
  exportedAt: string;
  flags: AuditFlag[];
  whitelist: string[];
}

export interface AuditState {
  position: { x: number; y: number; z: number };
  heading: number;
  speed: number;
  mode: string;
  city: CityId;
  fps: number;
  groundContact: boolean;
  cameraOcclusion: number;
}

export interface AuditRoad {
  id: string;
  name: string;
  cls: string;
  pts: Float32Array;
  at: Float32Array;
  len: number;
  halfL: number;
  halfR: number;
  half: number;
  walk: number;
  lanes: number;
  bridge: boolean;
  tunnel: boolean;
  elevated: boolean;
  oneway?: boolean;
  nodeA: string;
  nodeB: string;
  levelAt: (s: number) => number | null;
}

export interface AuditBuilding {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  base: number;
  top: number;
  rings: Float32Array[];
  kind: number;
  name?: string;
}

export interface AuditPropSource {
  x: number;
  z: number;
  y?: number;
  kind: string;
  size?: number;
  height?: number;
  label?: string;
}

export interface AuditSite {
  city: CityId;
  edges: AuditRoad[];
  buildings: AuditBuilding[];
  props: AuditPropSource[];
  sceneObjects?: object[];
  hunting: boolean;
  /** Level-aware ground query exposed by the city provider. */
  groundAt(x: number, z: number, y: number): { height: number; type: string };
  /** Raw terrain height (ignoring bridge decks), when the city exposes it. */
  terrainAt?(x: number, z: number): { height: number; type: string };
  inside(x: number, z: number, y: number): boolean;
  collide(x: number, z: number, radius: number, y0: number, y1: number): boolean;
  /** False when the city has not streamed collision data for this x/z (whole-city audits skip it). */
  collidable?(x: number, z: number): boolean;
  /** True when detailed (LOD 0/1) terrain tiles are streamed here; far terrain is coarse. */
  detailedAt?(x: number, z: number): boolean;
  /** True when x/z lies inside the modelled city tile coverage (false for external regional roads). */
  inBounds?(x: number, z: number): boolean;
  /** True for a road node whose other connection was cut off by the tile-coverage edge filter. */
  isCutNode?(key: string): boolean;
  edgeName(x: number, z: number): string | undefined;
  spawn: { x: number; y: number; z: number; heading: number };
  note: string;
}
