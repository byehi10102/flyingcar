import * as THREE from 'three';
import { CityWorld, GroundInfo, MinimapData } from './CityWorld';
import { PropCollider } from '../manhattan/world/props';

/**
 * Toronto city rendered and simulated entirely from the bundled local model
 * (`public/models/toronto-city.bin`) plus the bundled Toronto texture pack.
 * No iframe, no WebGPU: plain Three.js WebGL so it works on Safari and mobile too.
 */

export const TOR_SPAWN = { x: -15.2, z: -536.98, yaw: -1.575 };
const WATER_Y = 0;
const CELL = 64;
const TEX_BASE = 'toronto/f/small/textures/pack/';

interface TorSection {
  off: number;
  len: number;
  type: 'f32' | 'u32' | 'u8';
}
interface TorLake {
  outer: number[];
  holes: number[][];
}
interface TorHeader {
  version: number;
  bounds: { x0: number; z0: number; x1: number; z1: number };
  land: { x0: number; z0: number; x1: number; z1: number };
  spawn: { x: number; z: number; yaw: number };
  names: string[];
  classes: string[];
  lake: TorLake[];
  sections: Record<string, TorSection>;
}

interface ElevEdge {
  pts: Float32Array;
  ptOff: number;
  n: number;
  elev: Float32Array;
  elevOff: number;
  elevLen: number;
  width: number;
  x0: number; z0: number; x1: number; z1: number;
}
type TorTextures = Record<string, THREE.Texture>;

const LAYER_TEX: Array<[string, string, number]> = [
  ['land', 'grass_b.e1893f3f.webp', 2],
  ['road', 'asphalt_worn_a.2c0881d3.webp', 3],
  ['lot', 'asphalt_worn_b.f331709c.webp', 3],
  ['grass', 'grass_a.243acd29.webp', 2],
  ['plaza', 'pavers_granite_a.3ff94b8c.webp', 2.4],
  ['sidewalk', 'concrete_a.4770f1fb.webp', 2],
  ['deck', 'asphalt_a.ef2a1463.webp', 2],
  ['skirt', 'concrete_wall_a.d25a37f6.webp', 2.7],
];

export class TorontoCity implements CityWorld {
  public readonly group = new THREE.Group();
  public readonly spawn: { x: number; y: number; z: number; heading: number };
  public readonly minimap: MinimapData;
  public readonly waterY = WATER_Y;

  private readonly hdr: TorHeader;
  private readonly bounds: { x0: number; z0: number; x1: number; z1: number };
  private readonly f32: (name: string) => Float32Array;
  private readonly u32: (name: string) => Uint32Array;
  private readonly u8: (name: string) => Uint8Array;

  // collision footprints
  private readonly ringPts: Float32Array;
  private readonly ringOff: Uint32Array;
  private readonly ringY0: Float32Array;
  private readonly ringY1: Float32Array;
  private readonly colGrid = new Map<number, number[]>();

  // road network
  private readonly ePts: Float32Array;
  private readonly eOff: Uint32Array;
  private readonly eWidth: Float32Array;
  private readonly eName: Uint32Array;
  private readonly eCls: Uint32Array;
  private readonly names: string[];
  private readonly elevEdges: ElevEdge[] = [];
  private readonly elevIndex: Uint32Array;

  // water tests & district cache
  private readonly waterHit = { x: NaN, z: NaN, v: false };
  private readonly districtCell: [number, number, string] = [1e9, 1e9, 'TORONTO'];

  constructor(buffer: ArrayBuffer, textures: TorTextures, progress?: (label: string, fraction: number) => void) {
    const dv = new DataView(buffer);
    const hdrLen = dv.getUint32(0, true);
    this.hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, hdrLen))) as TorHeader;
    const dataStart = (4 + hdrLen + 3) & ~3;
    this.bounds = this.hdr.bounds;
    this.names = this.hdr.names;
    const view = (name: string) => {
      const s = this.hdr.sections[name];
      const start = dataStart + s.off;
      if (s.type === 'f32') return new Float32Array(buffer, start, s.len);
      if (s.type === 'u32') return new Uint32Array(buffer, start, s.len);
      return new Uint8Array(buffer, start, s.len);
    };
    this.f32 = (name) => view(name) as Float32Array;
    this.u32 = (name) => view(name) as Uint32Array;
    this.u8 = (name) => view(name) as Uint8Array;

    progress?.('Laying out Toronto streets', 0.2);
    this.ringPts = this.f32('cRings');
    this.ringOff = this.u32('cOff');
    this.ringY0 = this.f32('cY0');
    this.ringY1 = this.f32('cY1');
    this.buildCollisionGrid();

    this.ePts = this.f32('ePts');
    this.eOff = this.u32('eOff');
    this.eWidth = this.f32('eWidth');
    this.eName = this.u32('eName');
    this.eCls = this.u32('eCls');
    this.elevIndex = this.u32('eElevOff');
    this.buildElevatedEdges();

    this.spawn = { x: TOR_SPAWN.x, y: 0, z: TOR_SPAWN.z, heading: TOR_SPAWN.yaw };

    progress?.('Raising Toronto buildings', 0.55);
    this.buildVisuals(textures);
    progress?.('Painting the Toronto minimap', 0.9);
    this.minimap = this.buildMinimap();
  }

  public update(_dt: number, _focus?: THREE.Vector3): void {
    // Everything is loaded up-front from the local model; nothing streams.
  }

  // ------------------------------------------------------------------ collision grid

  private cellKey(gx: number, gz: number): number {
    return (gx + 512) * 2048 + (gz + 512);
  }

  private buildCollisionGrid(): void {
    const pts = this.ringPts, off = this.ringOff;
    const n = off.length - 1;
    for (let i = 0; i < n; i++) {
      const s = off[i], e = off[i + 1];
      if (e - s < 3) continue;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = s; k < e; k++) {
        const x = pts[k * 2], z = pts[k * 2 + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      const cx0 = Math.floor(x0 / CELL), cx1 = Math.floor(x1 / CELL);
      const cz0 = Math.floor(z0 / CELL), cz1 = Math.floor(z1 / CELL);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const k = this.cellKey(cx, cz);
          const list = this.colGrid.get(k);
          if (list) list.push(i); else this.colGrid.set(k, [i]);
        }
      }
    }
  }

  private buildElevatedEdges(): void {
    const eElev = this.f32('eElev');
    const eElevLen = this.u32('eElevLen');
    const nE = this.eOff.length - 1;
    for (let i = 0; i < nE; i++) {
      const eo = this.elevIndex[i];
      if (eo > 0x7fffffff) continue; // -1 sentinel from the Uint32 pack
      const len = eElevLen[i];
      const ptOff = this.eOff[i], n = this.eOff[i + 1] - ptOff;
      if (len < 2 || n < 2) continue;
      let max = 0;
      for (let k = 0; k < len; k++) if (eElev[eo + k] > max) max = eElev[eo + k];
      if (max < 0.3) continue;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < n; k++) {
        const x = this.ePts[(ptOff + k) * 2], z = this.ePts[(ptOff + k) * 2 + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      this.elevEdges.push({
        pts: this.ePts, ptOff, n, elev: eElev, elevOff: eo, elevLen: len,
        width: this.eWidth[i] || 6, x0, z0, x1, z1,
      });
    }
  }

  // ------------------------------------------------------------------ visuals

  private buildVisuals(tex: TorTextures): void {
    const group = this.group;
    group.name = 'toronto-city';

    // Ground layers, each with its own real texture (from the bundled Toronto texture pack).
    for (const [layer, , metres] of LAYER_TEX) {
      const pos = this.f32(`s_${layer}_pos`);
      const idx = this.u32(`s_${layer}_idx`);
      if (!pos.length || !idx.length) continue;
      const uv = this.f32(`s_${layer}_uv`);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const map = tex[layer];
      if (map) map.repeat.set(1 / metres, 1 / metres);
      const mat = new THREE.MeshLambertMaterial({ map: map || null, color: map ? 0xffffff : 0x7b7d78, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `toronto-${layer}`;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    // Lake water surface (textured lake polygons are flat colour).
    {
      const pos = this.f32('s_water_pos'), idx = this.u32('s_water_idx');
      if (pos.length && idx.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x2b5c78, side: THREE.DoubleSide }));
        mesh.name = 'toronto-lake';
        group.add(mesh);
      }
    }

    // Road markings (lane lines, dashes, crosswalks) painted just above the asphalt.
    for (const [key, color] of [['white', 0xd6d6cf], ['yellow', 0xcfa93f]] as const) {
      const pos = this.f32(`m_${key}_pos`), idx = this.u32(`m_${key}_idx`);
      if (!pos.length || !idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      );
      mesh.name = `toronto-markings-${key}`;
      group.add(mesh);
    }

    // Buildings: procedural facades driven by the real wall/glass/trim/floor/bay data.
    {
      const pos = this.f32('wPos'), idx = this.u32('wIdx');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aWall', new THREE.BufferAttribute(this.u8('aWall'), 3, true));
      geo.setAttribute('aGlass', new THREE.BufferAttribute(this.u8('aGlass'), 3, true));
      geo.setAttribute('aTrim', new THREE.BufferAttribute(this.u8('aTrim'), 3, true));
      geo.setAttribute('aUv', new THREE.BufferAttribute(this.f32('wUv'), 3));
      geo.setAttribute('aInfo', new THREE.BufferAttribute(this.f32('wInfo'), 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mat = makeFacadeMaterial(tex.wallDetail, tex.wallBrick);
      const walls = new THREE.Mesh(geo, mat);
      walls.name = 'toronto-buildings';
      walls.receiveShadow = true;
      walls.castShadow = true;
      group.add(walls);
    }

    // Roofs with the real gravel roof texture.
    {
      const pos = this.f32('rPos'), idx = this.u32('rIdx');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(this.f32('rUv'), 2));
      geo.setAttribute('color', new THREE.BufferAttribute(this.u8('rCol'), 3, true));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const roofTex = tex.roof;
      if (roofTex) roofTex.repeat.set(0.5, 0.5);
      const roofs = new THREE.Mesh(
        geo,
        new THREE.MeshLambertMaterial({ map: roofTex || null, vertexColors: true, side: THREE.DoubleSide })
      );
      roofs.name = 'toronto-roofs';
      roofs.receiveShadow = true;
      group.add(roofs);
    }

    // Trees: textured foliage canopies (instanced) + trunks.
    const trees = this.f32('trees');
    const nTrees = Math.floor(trees.length / 5);
    if (nTrees > 0) {
      const dummy = new THREE.Object3D();
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1, 4, 1, true);
      const canopyGeo = new THREE.IcosahedronGeometry(1, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ map: tex.bark || null, color: tex.bark ? 0xffffff : 0x5b4632 });
      if (tex.bark) tex.bark.repeat.set(1, 1);
      const canopyMat = new THREE.MeshLambertMaterial({ map: makeLeafTexture(), color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nTrees);
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, nTrees);
      trunks.frustumCulled = false;
      canopies.frustumCulled = false;
      const tint = new THREE.Color();
      for (let i = 0; i < nTrees; i++) {
        const x = trees[i * 5], z = trees[i * 5 + 1];
        const h = Math.max(4, Math.min(32, trees[i * 5 + 2] || 8));
        const rad = Math.max(1.3, Math.min(5.0, h * 0.26));
        dummy.position.set(x, h * 0.2, z);
        dummy.scale.set(1, h * 0.4, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, h * 0.64, z);
        dummy.scale.set(rad, h * 0.36, rad);
        dummy.rotation.set(0, (i * 2.399) % 6.283, 0);
        dummy.updateMatrix();
        canopies.setMatrixAt(i, dummy.matrix);
        const g = 0.82 + ((i * 37) % 45) / 170;
        tint.setRGB(0.72 * g, 0.86 * g, 0.62 * g, THREE.SRGBColorSpace);
        canopies.setColorAt(i, tint);
      }
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
      group.add(trunks, canopies);
    }

    // Street lamps (instanced poles).
    const lamps = this.f32('lamps');
    const nLamps = Math.floor(lamps.length / 4);
    if (nLamps > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 7, 4);
      const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshLambertMaterial({ color: 0x6f747a }), nLamps);
      poles.frustumCulled = false;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < nLamps; i++) {
        dummy.position.set(lamps[i * 4], 3.5, lamps[i * 4 + 1]);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      group.add(poles);
    }

    // Horizon water plane below the land.
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(60000, 60000),
      new THREE.MeshLambertMaterial({ color: 0x2b5f7a })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -2.5;
    water.name = 'toronto-water';
    group.add(water);
  }

  // ------------------------------------------------------------------ queries

  public isWaterAt(x: number, z: number): boolean {
    const b = this.hdr.land;
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return true;
    if (this.waterHit.x === x && this.waterHit.z === z) return this.waterHit.v;
    let wet = false;
    for (const lp of this.hdr.lake) {
      if (!pointInRing(lp.outer, x, z)) continue;
      let inHole = false;
      for (const h of lp.holes) {
        if (h && h.length >= 6 && pointInRing(h, x, z)) { inHole = true; break; }
      }
      if (!inHole) { wet = true; break; }
    }
    this.waterHit.x = x; this.waterHit.z = z; this.waterHit.v = wet;
    return wet;
  }

  public getDistrictName(x: number, z: number): string {
    if (this.isWaterAt(x, z)) return 'LAKE ONTARIO';
    const cx = Math.round(x / 6), cz = Math.round(z / 6);
    if (this.districtCell[0] === cx && this.districtCell[1] === cz) return this.districtCell[2];
    let best = 1e9, bestName = '';
    for (let i = 0; i < this.eOff.length - 1; i++) {
      const nm = this.names[this.eName[i]];
      if (!nm) continue;
      const s = this.eOff[i], e = this.eOff[i + 1];
      for (let k = s; k < e - 1; k++) {
        const ax = this.ePts[k * 2], az = this.ePts[k * 2 + 1];
        const bx = this.ePts[(k + 1) * 2], bz = this.ePts[(k + 1) * 2 + 1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
        if (d < best) { best = d; bestName = nm; }
      }
    }
    const out = bestName && best < 120 ? `TORONTO — ${bestName.toUpperCase()}` : 'DOWNTOWN TORONTO';
    this.districtCell[0] = cx; this.districtCell[1] = cz; this.districtCell[2] = out;
    return out;
  }

  /** Nearest elevated road segment at the car's height (Gardiner Expressway and ramps). */
  private elevatedAt(x: number, z: number, y: number): {
    cx: number; cz: number; nx: number; nz: number; side: number; elev: number; dist: number; half: number;
  } | null {
    let best: { cx: number; cz: number; nx: number; nz: number; side: number; elev: number; dist: number; half: number; dy: number } | null = null;
    for (const ed of this.elevEdges) {
      const half = ed.width / 2;
      const grow = half + 2.5;
      if (x < ed.x0 - grow || x > ed.x1 + grow || z < ed.z0 - grow || z > ed.z1 + grow) continue;
      const pts = ed.pts, po = ed.ptOff;
      for (let k = 0; k < ed.n - 1; k++) {
        const ax = pts[(po + k) * 2], az = pts[(po + k) * 2 + 1];
        const bx = pts[(po + k + 1) * 2], bz = pts[(po + k + 1) * 2 + 1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const px = ax + dx * t, pz = az + dz * t;
        const dist = Math.hypot(x - px, z - pz);
        if (dist > half + 1.2) continue;
        const ek = Math.min(ed.elevLen - 1, Math.round(k + t));
        const elev = ed.elev[ed.elevOff + Math.max(0, ek)];
        const dy = Math.abs(y - elev);
        if (dy > 5) continue;
        const l = Math.sqrt(l2);
        const nx = -dz / l, nz = dx / l;
        const side = (x - px) * nx + (z - pz) * nz;
        if (!best || dy < best.dy || (dy === best.dy && dist < best.dist)) {
          best = { cx: px, cz: pz, nx, nz, side, elev, dist, half, dy };
        }
      }
    }
    if (!best) return null;
    return best;
  }

  public groundAt(x: number, z: number, y: number): GroundInfo {
    if (this.isWaterAt(x, z)) return { height: WATER_Y, type: 'WATER' };
    const ed = this.elevatedAt(x, z, y);
    if (ed && ed.dist <= ed.half + 0.35) return { height: ed.elev, type: 'BRIDGE' };
    return { height: 0, type: 'ROAD' };
  }

  public roofAt(x: number, z: number, ceilingY: number): number {
    return this.topAt(x, z, ceilingY);
  }

  public inside(x: number, z: number, y: number): boolean {
    const top = this.topAt(x, z, 1e9);
    return top > -1e8 && y < top - 0.1;
  }

  private topAt(x: number, z: number, ceilingY: number): number {
    const list = this.colGrid.get(this.cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return -1e9;
    const pts = this.ringPts, off = this.ringOff;
    let best = -1e9;
    for (const ri of list) {
      const top = this.ringY1[ri];
      if (top > ceilingY || top <= best) continue;
      const s = off[ri], e = off[ri + 1];
      if (pointInRingRange(pts, s, e, x, z)) best = top;
    }
    return best;
  }

  public resolveVehicle(
    p: { x: number; z: number },
    radius: number,
    y0: number,
    y1: number,
    out: { nx: number; nz: number }
  ): boolean {
    const ox = p.x, oz = p.z;
    let hit = false;

    const gx = Math.floor(p.x / CELL), gz = Math.floor(p.z / CELL);
    const pts = this.ringPts, off = this.ringOff;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const list = this.colGrid.get(this.cellKey(gx + dx, gz + dz));
          if (!list) continue;
          for (const ri of list) {
            if (this.ringY1[ri] < y0 + 0.25 || this.ringY0[ri] > y1) continue;
            const s = off[ri], e = off[ri + 1];
            if (e - s < 3) continue;
            let inside = false;
            let bd = 1e9, qx = 0, qz = 0;
            for (let i = s, j = e - 1; i < e; j = i, i++) {
              const ax = pts[j * 2], az = pts[j * 2 + 1];
              const bx = pts[i * 2], bz = pts[i * 2 + 1];
              if (az > p.z !== bz > p.z && p.x < ((bx - ax) * (p.z - az)) / (bz - az) + ax) inside = !inside;
              const ex = bx - ax, ez = bz - az;
              const l2 = ex * ex + ez * ez || 1;
              const t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / l2));
              const cx = ax + ex * t, cz = az + ez * t;
              const d = Math.hypot(p.x - cx, p.z - cz);
              if (d < bd) { bd = d; qx = cx; qz = cz; }
            }
            if (!inside && bd >= radius) continue;
            let nx = p.x - qx, nz = p.z - qz;
            let nl = Math.hypot(nx, nz);
            if (nl < 1e-4) {
              let cx = 0, cz = 0;
              for (let i = s; i < e; i++) { cx += pts[i * 2]; cz += pts[i * 2 + 1]; }
              const n = e - s;
              nx = p.x - cx / n; nz = p.z - cz / n; nl = Math.hypot(nx, nz) || 1;
            }
            nx /= nl; nz /= nl;
            if (inside) {
              p.x = qx - nx * radius;
              p.z = qz - nz * radius;
            } else {
              const push = radius - bd;
              p.x += nx * push;
              p.z += nz * push;
            }
            moved = true; hit = true;
          }
        }
      }
      if (!moved) break;
    }

    // elevated deck edges keep the car on the Gardiner instead of dropping it
    const ed = this.elevatedAt(p.x, p.z, y0);
    if (ed && Math.abs(y0 - ed.elev) <= 4) {
      const lim = Math.max(1.4, ed.half - Math.min(radius * 0.55, 0.9));
      if (Math.abs(ed.side) > lim) {
        const sign = Math.sign(ed.side) || 1;
        p.x = ed.cx + ed.nx * sign * lim;
        p.z = ed.cz + ed.nz * sign * lim;
        hit = true;
      }
    }

    if (hit) {
      const mx = p.x - ox, mz = p.z - oz;
      const ml = Math.hypot(mx, mz) || 1;
      out.nx = mx / ml;
      out.nz = mz / ml;
    }
    return hit;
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
    // No destructible props in the local Toronto model.
  }

  public resetBrokenProps(): void {
    // Nothing to reset.
  }

  // ------------------------------------------------------------------ minimap

  private buildMinimap(): MinimapData {
    const b = this.bounds;
    const x0 = b.x0, z0 = b.z0, x1 = b.x1, z1 = b.z1;
    const W = 720;
    const H = Math.max(260, Math.round((W * (z1 - z0)) / (x1 - x0)));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d')!;
    const kx = W / (x1 - x0), kz = H / (z1 - z0);
    const tx = (x: number) => (x - x0) * kx;
    const tz = (z: number) => (z - z0) * kz;

    g.fillStyle = '#2b5f7a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#243a33';
    const lb = this.hdr.land;
    g.fillRect(tx(lb.x0), tz(lb.z0), tx(lb.x1) - tx(lb.x0), tz(lb.z1) - tz(lb.z0));
    g.fillStyle = '#14364d';
    for (const lp of this.hdr.lake) {
      g.beginPath();
      const ring = (r: number[]) => {
        for (let i = 0; i < r.length; i += 2) {
          const X = tx(r[i]), Z = tz(r[i + 1]);
          if (i === 0) g.moveTo(X, Z); else g.lineTo(X, Z);
        }
        g.closePath();
      };
      ring(lp.outer);
      for (const h of lp.holes) if (h && h.length >= 6) ring(h);
      g.fill('evenodd');
    }
    const paths: Record<number, Path2D> = { 0: new Path2D(), 1: new Path2D(), 2: new Path2D() };
    for (let i = 0; i < this.eOff.length - 1; i++) {
      const cls = this.hdr.classes[this.eCls[i]] || 'residential';
      const clsIdx = cls === 'motorway' || cls === 'motorway_link' || cls === 'trunk' || cls === 'primary' ? 0
        : cls === 'secondary' || cls === 'tertiary' ? 1 : 2;
      const p = paths[clsIdx];
      const s = this.eOff[i], e = this.eOff[i + 1];
      for (let k = s; k < e; k++) {
        const X = tx(this.ePts[k * 2]), Z = tz(this.ePts[k * 2 + 1]);
        if (k === s) p.moveTo(X, Z); else p.lineTo(X, Z);
      }
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#5a6874'; g.lineWidth = 2.2; g.stroke(paths[2]);
    g.strokeStyle = '#9aa8b5'; g.lineWidth = 3.6; g.stroke(paths[1]);
    g.strokeStyle = '#e0a050'; g.lineWidth = 5.2; g.stroke(paths[0]);

    return { image: canvas.toDataURL('image/png'), x0, z0, x1, z1 };
  }
}

// ------------------------------------------------------------------ helpers

function pointInRing(ring: number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const zi = ring[i + 1], zj = ring[j + 1];
    if (zi > z !== zj > z && x < ((ring[j] - ring[i]) * (z - zi)) / (zj - zi) + ring[i]) inside = !inside;
  }
  return inside;
}

function pointInRingRange(pts: Float32Array, startPt: number, endPt: number, x: number, z: number): boolean {
  let inside = false;
  for (let i = startPt, j = endPt - 1; i < endPt; j = i, i++) {
    const xi = pts[i * 2], zi = pts[i * 2 + 1];
    const xj = pts[j * 2], zj = pts[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Procedural facade material: real wall/glass/trim colours, floors, bays and storefronts. */
function makeFacadeMaterial(detailTex: THREE.Texture | undefined, brickTex: THREE.Texture | undefined): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const uniforms = {
    uDetail: { value: detailTex || null },
    uBrick: { value: brickTex || null },
  };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = uniforms.uDetail;
    shader.uniforms.uBrick = uniforms.uBrick;
    shader.vertexShader =
      'attribute vec3 aWall;\nattribute vec3 aGlass;\nattribute vec3 aTrim;\nattribute vec3 aUv;\nattribute vec2 aInfo;\n' +
      'varying vec3 vWall;\nvarying vec3 vGlass;\nvarying vec3 vTrim;\nvarying vec3 vUv3;\nvarying vec2 vInfo;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vWall = aWall;\n  vGlass = aGlass;\n  vTrim = aTrim;\n  vUv3 = aUv;\n  vInfo = aInfo;\n'
      );
    shader.fragmentShader =
      'uniform sampler2D uDetail;\nuniform sampler2D uBrick;\n' +
      'varying vec3 vWall;\nvarying vec3 vGlass;\nvarying vec3 vTrim;\nvarying vec3 vUv3;\nvarying vec2 vInfo;\n' +
      'float th21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 tu = vUv3.xy;
        vec2 tcell = floor(tu);
        vec2 tf = fract(tu);
        float trnd = th21(tcell + vWall.rg * 37.0);
        float tground = step(0.0, vInfo.x) * (1.0 - step(vInfo.x, tu.y));
        float twx = smoothstep(0.13, 0.18, tf.x) * (1.0 - smoothstep(0.82, 0.87, tf.x));
        float twyTop = mix(0.80, 0.70, tground);
        float twyBot = mix(0.25, 0.28, tground);
        float twy = smoothstep(twyBot, twyBot + 0.05, tf.y) * (1.0 - smoothstep(twyTop - 0.05, twyTop, tf.y));
        float twin = twx * twy;
        float tfx = smoothstep(0.09, 0.13, tf.x) * (1.0 - smoothstep(0.87, 0.91, tf.x));
        float tfy = smoothstep(twyBot - 0.05, twyBot, tf.y) * (1.0 - smoothstep(twyTop, twyTop + 0.05, tf.y));
        float tframe = clamp(tfx * tfy - twin, 0.0, 1.0);
        vec2 tduv = vec2(tu.x * 2.5, tu.y * 3.3) / 2.7;
        vec3 tdet = mix(texture2D(uDetail, tduv).rgb, texture2D(uBrick, tduv * 0.9).rgb, vInfo.y);
        float tluma = dot(tdet, vec3(0.333));
        vec3 twall = vWall * clamp(0.62 + tluma * 1.25, 0.38, 1.55);
        twall *= 0.9 + 0.2 * trnd;
        vec3 tglass = vGlass * (0.5 + 0.55 * trnd);
        tglass += vec3(0.09, 0.12, 0.16) * smoothstep(0.05, 0.95, tf.y);
        float tmul = (1.0 - smoothstep(0.0, 0.035, abs(tf.x - 0.5))) * twin;
        tglass = mix(tglass, vTrim, tmul * 0.85);
        if (tground > 0.5) {
          // ground floor shopfront glazing
          float sf = smoothstep(0.06, 0.1, tf.x) * (1.0 - smoothstep(0.9, 0.94, tf.x)) * smoothstep(0.08, 0.12, tf.y) * (1.0 - smoothstep(0.78, 0.82, tf.y));
          tglass = mix(tglass, vGlass * (0.9 + 0.25 * trnd), sf * 0.65);
        }
        vec3 tbase = mix(twall, twall * 0.62, tground);
        tbase *= 0.86 + 0.14 * smoothstep(0.0, 0.1, tf.y);
        vec3 tcol = mix(tbase, tglass, twin);
        tcol = mix(tcol, vTrim, tframe * 0.55);
        diffuseColor.rgb = tcol;
        `
      );
  };
  mat.customProgramCacheKey = () => 'toronto-facade-v2';
  return mat;
}

function makeLeafTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4f7a3c';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 64, y = Math.random() * 64, r = 1 + Math.random() * 3.2;
    const shade = Math.random();
    g.fillStyle = shade > 0.55 ? 'rgba(126,170,86,0.55)' : shade > 0.25 ? 'rgba(52,88,44,0.55)' : 'rgba(166,190,96,0.45)';
    g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface TorontoLoadProgress {
  (text: string, fraction: number): void;
}

/** Loads the bundled local Toronto 3D model and its bundled textures. Pure WebGL. */
export async function loadTorontoCity(
  onProgress: TorontoLoadProgress,
  isDisposed: () => boolean
): Promise<TorontoCity | null> {
  onProgress('Downloading Toronto 3D model', 0.04);
  const base = import.meta.env.BASE_URL || '/';
  const url = `${base}models/toronto-city.bin`;
  let resp: Response;
  try {
    resp = await fetch(url);
  } catch {
    throw new Error('Toronto 3D model file could not be downloaded. Check your connection and try again.');
  }
  if (!resp.ok) throw new Error(`Toronto 3D model file is missing (HTTP ${resp.status}).`);

  const total = Number(resp.headers.get('content-length')) || 0;
  let buffer: ArrayBuffer;
  if (resp.body && total > 0) {
    const reader = resp.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (isDisposed()) return null;
      parts.push(value);
      got += value.length;
      onProgress('Downloading Toronto 3D model', 0.05 + Math.min(0.55, (got / total) * 0.5));
    }
    const all = new Uint8Array(got);
    let off = 0;
    for (const part of parts) { all.set(part, off); off += part.length; }
    buffer = all.buffer;
  } else {
    buffer = await resp.arrayBuffer();
  }
  if (isDisposed()) return null;

  onProgress('Loading Toronto textures', 0.6);
  const loader = new THREE.TextureLoader();
  const texFiles: Array<[string, string, number]> = [
    ...LAYER_TEX.map(([key, file, metres]) => [key, file, metres] as [string, string, number]),
    ['roof', 'roof_gravel_a.06103f0d.webp', 2],
    ['wallDetail', 'concrete_wall_b.53023abf.webp', 2.6],
    ['wallBrick', 'brick_red_a.f8c3e2fb.webp', 1.8],
    ['bark', 'bark_a.95d4f16f.webp', 1.4],
  ];
  const textures: TorTextures = {};
  await Promise.all(
    texFiles.map(async ([key, file]) => {
      try {
        const t = await loader.loadAsync(`${base}${TEX_BASE}${file}`);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        textures[key] = t;
      } catch {
        // a missing texture simply falls back to flat colours
      }
    })
  );
  if (isDisposed()) return null;

  onProgress('Building Toronto streets & buildings', 0.78);
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  if (isDisposed()) return null;
  const city = new TorontoCity(buffer, textures, (label, frac) => {
    onProgress(label, 0.78 + frac * 0.2);
  });
  onProgress('Ready', 1);
  return city;
}
