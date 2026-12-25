import * as THREE from 'three';
import { CityWorld, GroundInfo, MinimapData } from './CityWorld';
import { PropCollider } from '../manhattan/world/props';

/**
 * Toronto city rendered and simulated entirely from the bundled local model
 * (`public/models/toronto-city.bin`, generated from the Toronto open-data packs).
 * No iframe, no WebGPU: plain Three.js WebGL so it works on Safari and mobile too.
 */

export const TOR_SPAWN = { x: -15.2, z: -536.98, yaw: -1.575 };
const WATER_Y = 0;
const CELL = 64;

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

  constructor(buffer: ArrayBuffer, progress?: (label: string, fraction: number) => void) {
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

    progress?.('Laying out Toronto streets', 0.15);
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

    const sx = TOR_SPAWN.x, sz = TOR_SPAWN.z;
    this.spawn = {
      x: sx,
      y: 0,
      z: sz,
      heading: TOR_SPAWN.yaw,
    };

    progress?.('Raising Toronto buildings', 0.5);
    this.buildVisuals();
    progress?.('Painting the Toronto minimap', 0.85);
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

  private buildVisuals(): void {
    const group = this.group;
    group.name = 'toronto-city';

    // Ground surfaces (layered polygons: land, lake, roads, lots, grass, plazas, sidewalks).
    const sPos = this.f32('sPos'), sCol = this.u8('sCol'), sIdx = this.u32('sIdx');
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3, true));
    sGeo.setIndex(new THREE.BufferAttribute(sIdx, 1));
    sGeo.computeVertexNormals();
    sGeo.computeBoundingSphere();
    const sMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const surfaces = new THREE.Mesh(sGeo, sMat);
    surfaces.name = 'toronto-ground';
    surfaces.receiveShadow = true;
    group.add(surfaces);

    // Buildings: textured facade walls + flat roofs.
    const wPos = this.f32('wPos'), wUv = this.f32('wUv'), wCol = this.u8('wCol'), wIdx = this.u32('wIdx');
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    wGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
    wGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3, true));
    wGeo.setIndex(new THREE.BufferAttribute(wIdx, 1));
    wGeo.computeVertexNormals();
    wGeo.computeBoundingSphere();
    const facade = makeFacadeTexture();
    const wallMat = new THREE.MeshLambertMaterial({ map: facade, vertexColors: true, side: THREE.DoubleSide });
    const walls = new THREE.Mesh(wGeo, wallMat);
    walls.name = 'toronto-buildings';
    walls.receiveShadow = true;
    group.add(walls);

    const rPos = this.f32('rPos'), rCol = this.u8('rCol'), rIdx = this.u32('rIdx');
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    rGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3, true));
    rGeo.setIndex(new THREE.BufferAttribute(rIdx, 1));
    rGeo.computeVertexNormals();
    rGeo.computeBoundingSphere();
    const roofs = new THREE.Mesh(rGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    roofs.name = 'toronto-roofs';
    group.add(roofs);

    // Trees (instanced trunk + canopy).
    const trees = this.f32('trees');
    const nTrees = Math.floor(trees.length / 5);
    if (nTrees > 0) {
      const dummy = new THREE.Object3D();
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1, 3, 1, true);
      const canopyGeo = new THREE.ConeGeometry(1, 1, 5, 1, true);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5b4632 });
      const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nTrees);
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, nTrees);
      trunks.frustumCulled = false;
      canopies.frustumCulled = false;
      const tint = new THREE.Color();
      for (let i = 0; i < nTrees; i++) {
        const x = trees[i * 5], z = trees[i * 5 + 1];
        const h = Math.max(4, Math.min(32, trees[i * 5 + 2] || 8));
        const rad = Math.max(1.1, Math.min(4.6, h * 0.24));
        dummy.position.set(x, h * 0.2, z);
        dummy.scale.set(1, h * 0.4, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, h * 0.62, z);
        dummy.scale.set(rad, h * 0.74, rad);
        dummy.updateMatrix();
        canopies.setMatrixAt(i, dummy.matrix);
        const g = 0.82 + ((i * 37) % 45) / 170;
        tint.setRGB(0.27 * g, 0.42 * g, 0.22 * g, THREE.SRGBColorSpace);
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
      const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshLambertMaterial({ color: 0x777c82 }), nLamps);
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

    // Lake / horizon water plane below everything.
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

    // buildings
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
            // quick reject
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
              // centre exactly on an edge: use direction from ring centroid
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
    // land base
    g.fillStyle = '#243a33';
    const lb = this.hdr.land;
    g.fillRect(tx(lb.x0), tz(lb.z0), tx(lb.x1) - tx(lb.x0), tz(lb.z1) - tz(lb.z0));
    // lake polygons (even-odd so the islands stay land)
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
    // roads by class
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

function makeFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d9d9d9';
  g.fillRect(0, 0, 128, 64);
  // two window bays, one floor per tile
  const win = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = '#5d6d7c';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#93a7b8';
    g.fillRect(x + 2, y + 2, w * 0.55, h * 0.4);
  };
  win(14, 14, 40, 34);
  win(74, 14, 40, 34);
  g.fillStyle = 'rgba(40,40,45,0.35)';
  g.fillRect(0, 58, 128, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface TorontoLoadProgress {
  (text: string, fraction: number): void;
}

/** Loads the bundled local Toronto 3D model. Pure WebGL: no iframe and no WebGPU needed. */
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
      onProgress('Downloading Toronto 3D model', 0.05 + Math.min(0.6, (got / total) * 0.55));
    }
    const all = new Uint8Array(got);
    let off = 0;
    for (const part of parts) { all.set(part, off); off += part.length; }
    buffer = all.buffer;
  } else {
    buffer = await resp.arrayBuffer();
  }
  if (isDisposed()) return null;
  onProgress('Building Toronto streets & buildings', 0.68);
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  if (isDisposed()) return null;
  const city = new TorontoCity(buffer, (label, frac) => {
    onProgress(label, 0.68 + frac * 0.3);
  });
  onProgress('Ready', 1);
  return city;
}
