import * as THREE from 'three';
import { WorldData, demAt, landAt } from './data';
import { RoadNet, CHUNK, WX0, WZ0, CNX, CNZ, chunkKey, chunkCoord, buildRoadChunk, RoadChunkOut, SIDEWALK } from './roads';
import { buildTerrain, buildSubgrade, buildOceanGeometry, makeRoadMaskTexture, buildWaterAndPiers } from './terrain';
import { BldgBuf } from './buf';
import { buildNear, buildFar, newProps, pickStyle, Override } from './buildings';
import { PropKit, PropIndex, PropCollider, buildChunkProps, buildTreeMeshes } from './props';
import { G, makeBuildingMaterial, makeAsphaltMaterial, makeMarkingMaterial, makeTerrainMaterial, makeCurbMaterial, makeVertexColorMaterial, makeWaterMaterial } from './materials';
import { Collision } from './collision';
import { resolveLandmarks, buildLandmarkMeshes, buildBridgeStructures, LandmarkInfo } from './landmarks';
import { approachStop, makeSignalPlan, signalPhaseAt, SignalPhase } from './signals';
import { CityModel } from './cityModel';
import { buildBikeFar, buildBikeNear } from './bikeBuildings';

export interface ApproachSignalState {
  junctionKey: number;
  junctionX: number;
  junctionZ: number;
  way: number;
  group: number;
  phase: SignalPhase;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

interface Chunk {
  cx: number; cz: number; key: number; mx: number; mz: number;
  far?: THREE.Group; near?: THREE.Group; farQ?: boolean; nearQ?: boolean;
  propGrid?: Map<number, PropCollider[]>;
  barriers?: number[];
  barrierGrid?: Map<number, number[]>;
}
interface Task { gen: Generator<void, void, void>; prio: number; chunk: Chunk; kind: 'near' | 'far' }

const OBS_CELL = 16;
function obsCellKey(ix: number, iz: number): number {
  return (ix + 2048) * 8192 + (iz + 2048);
}

export class World {
  scene: THREE.Scene;
  w: WorldData; net: RoadNet; idx: PropIndex; kit: PropKit; col: Collision;
  overrides: Map<number, Override>;
  landmarks: LandmarkInfo[] = [];
  chunks = new Map<number, Chunk>();
  bByChunk = new Map<number, number[]>();
  mByChunk = new Map<number, number[]>();
  model?: CityModel;
  tasks: Task[] = [];
  brokenProps: PropCollider[] = [];
  NEAR_R = 640; FAR_R = 5200;
  private lastScanX = 1e9;
  private lastScanZ = 1e9;
  private scanFrame = 0;
  mats: { bld: THREE.Material; asphalt: THREE.Material; mark: THREE.Material; curb: THREE.Material; subgrade: THREE.Material; struct: THREE.Material; water: THREE.ShaderMaterial; pier: THREE.Material };
  stats = { near: 0, far: 0, queue: 0, tris: 0 };
  water: THREE.Mesh;
  staticGroup = new THREE.Group();

  constructor(scene: THREE.Scene, w: WorldData, progress: (s: string, f: number) => void, model?: CityModel) {
    this.scene = scene; this.w = w; this.model = model;
    progress('Building street graph, junctions & curb returns', 0.45);
    this.net = new RoadNet(w);
    progress('Indexing street furniture & trees', 0.6);
    this.idx = new PropIndex(w);
    this.kit = new PropKit();
    progress('Resolving landmarks on real footprints', 0.66);
    const lm = resolveLandmarks(w);
    this.overrides = lm.overrides; this.landmarks = lm.list;
    progress('Generating collision proxies', 0.74);
    this.col = new Collision(w, this.overrides, model?.colliders);
    progress('Constructing landmark & bridge models', 0.82);
    const lmm = model ? null : buildLandmarkMeshes(w, this.net, lm.resolved, this.col);
    const br = buildBridgeStructures(w, this.net, this.col);
    this.staticGroup.add(br);
    if (lmm) this.staticGroup.add(lmm.group);
    scene.add(this.staticGroup);
    // chunk index
    if (model) {
      const d = model.data;
      for (let i = 0; i < d.nB; i++) {
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let p = d.bPolyStart[i]; p < d.bPolyStart[i + 1]; p++) {
          for (let k = d.polyStart[p]; k < d.polyStart[p + 1]; k++) {
            const x = d.pts[k * 2], z = d.pts[k * 2 + 1];
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
          }
        }
        if (x1 < x0) continue;
        const k = chunkKey(...chunkCoord((x0 + x1) / 2, (z0 + z1) / 2));
        let a = this.mByChunk.get(k); if (!a) this.mByChunk.set(k, (a = [])); a.push(i);
      }
    }
    for (let i = 0; i < w.nB; i++) {
      const k = chunkKey(...chunkCoord((w.bBB[i * 4] + w.bBB[i * 4 + 2]) / 2, (w.bBB[i * 4 + 1] + w.bBB[i * 4 + 3]) / 2));
      let a = this.bByChunk.get(k); if (!a) this.bByChunk.set(k, (a = [])); a.push(i);
    }
    for (let cz = 0; cz < CNZ; cz++) for (let cx = 0; cx < CNX; cx++) {
      const key = chunkKey(cx, cz);
      let has = this.bByChunk.has(key) || this.mByChunk.has(key) || this.net.segsByChunk.has(key);
      if (!has) for (let a = 0; a < 8 && !has; a++) for (let b = 0; b < 8; b++) if (landAt(w, WX0 + cx * CHUNK + a * 64 + 32, WZ0 + cz * CHUNK + b * 64 + 32)) { has = true; break; }
      if (has) this.chunks.set(key, { cx, cz, key, mx: WX0 + cx * CHUNK + CHUNK / 2, mz: WZ0 + cz * CHUNK + CHUNK / 2 });
    }
    const bm = makeBuildingMaterial();
    const curb = makeCurbMaterial();
    const subgrade = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const struct = makeVertexColorMaterial({ roughness: 0.8, metalness: 0.1, emissiveNight: true }); struct.side = THREE.DoubleSide;
    const asphalt = makeAsphaltMaterial(); asphalt.side = THREE.DoubleSide;
    const pier = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    this.mats = { bld: bm, asphalt, mark: makeMarkingMaterial(), curb, subgrade, struct, water: makeWaterMaterial(), pier };
    this.water = new THREE.Mesh(buildOceanGeometry(w), makeWaterMaterial({ ocean: true }));
    this.water.position.y = -0.35; this.water.frustumCulled = false; this.water.renderOrder = 2;
    this.water.matrixAutoUpdate = false; this.water.updateMatrix();
    scene.add(this.water);
  }

  private mesh(geo: THREE.BufferGeometry | null, mat: THREE.Material, g: THREE.Group, cast: boolean, recv: boolean) {
    if (!geo) return null;
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv;
    m.matrixAutoUpdate = false;
    g.add(m); return m;
  }

  /** Drives a builder that yields while it works, so the per-frame budget can stop
   *  between steps instead of blocking the frame for one long synchronous call. */
  private *drain(gen: Generator<void, THREE.Object3D[], void>, g: THREE.Group): Generator<void, void, void> {
    let r = gen.next();
    while (!r.done) { yield; r = gen.next(); }
    for (const o of r.value) g.add(o);
  }

  private *buildFarChunk(c: Chunk): Generator<void, void, void> {
    const g = new THREE.Group();
    this.mesh(buildSubgrade(this.w, this.net, c.cx, c.cz), this.mats.subgrade, g, false, false);
    const road: RoadChunkOut = yield* buildRoadChunk(this.net, c.cx, c.cz, false);
    this.mesh(road.road.toGeometry(), this.mats.asphalt, g, false, false);
    this.mesh(road.struct.toGeometry(true), this.mats.struct, g, false, false);
    yield;
    const t = buildTerrain(this.w, this.net, c.cx, c.cz, false);
    if (t.geo) { const m = makeTerrainMaterial(t.ctrl, null, new THREE.Vector3(WX0 + c.cx * CHUNK, WZ0 + c.cz * CHUNK, CHUNK)); this.mesh(t.geo, m, g, false, false); g.userData.disposables = [m, t.ctrl]; } else t.ctrl.dispose();
    yield;
    const B = new BldgBuf();
    let n = 0;
    if (this.model) {
      const data = this.model.data;
      for (const i of this.mByChunk.get(c.key) || []) { buildBikeFar(data, i, B); if (++n % 50 === 0) yield; }
    } else {
      const list = this.bByChunk.get(c.key) || [];
      for (const i of list) { const ov = this.overrides.get(i); if (ov?.hidden) continue; buildFar(this.w, i, B, ov); if (++n % 90 === 0) yield; }
    }
    this.mesh(B.toGeometry(), this.mats.bld, g, false, false);
    yield;
    const wp = buildWaterAndPiers(this.w, c.cx, c.cz, false, null);
    this.mesh(wp.lakes.toGeometry(), this.mats.water, g, false, false);
    this.mesh(wp.piers.toGeometry(), this.mats.pier, g, false, false);
    g.matrixAutoUpdate = false;
    this.scene.add(g);
    c.far = g;
    g.visible = !(c.near && c.near.visible);
  }

  private *buildNearChunk(c: Chunk): Generator<void, void, void> {
    const g = new THREE.Group();
    this.mesh(buildSubgrade(this.w, this.net, c.cx, c.cz), this.mats.subgrade, g, false, false);
    const road: RoadChunkOut = yield* buildRoadChunk(this.net, c.cx, c.cz, true);
    this.mesh(road.road.toGeometry(), this.mats.asphalt, g, true, true);
    this.mesh(road.marks.toGeometry(), this.mats.mark, g, false, true);
    this.mesh(road.curbs.toGeometry(), this.mats.curb, g, true, true);
    this.mesh(road.struct.toGeometry(true), this.mats.struct, g, true, true);
    yield;
    const wp = buildWaterAndPiers(this.w, c.cx, c.cz, true, road.mask);
    this.mesh(wp.lakes.toGeometry(), this.mats.water, g, false, false);
    this.mesh(wp.piers.toGeometry(), this.mats.pier, g, true, true);
    const t = buildTerrain(this.w, this.net, c.cx, c.cz, true);
    const disp: any[] = [t.ctrl];
    if (t.geo) {
      const mt = makeRoadMaskTexture(road.mask!);
      const m = makeTerrainMaterial(t.ctrl, mt, new THREE.Vector3(WX0 + c.cx * CHUNK, WZ0 + c.cz * CHUNK, CHUNK));
      this.mesh(t.geo, m, g, true, true); disp.push(m, mt);
    }
    g.userData.disposables = disp;
    yield;
    const B = new BldgBuf();
    const props = newProps();
    let n = 0;
    if (this.model) {
      const data = this.model.data;
      for (const i of this.mByChunk.get(c.key) || []) { buildBikeNear(data, i, B, props); if (++n % 28 === 0) yield; }
    } else {
      const list = this.bByChunk.get(c.key) || [];
      for (const i of list) { const ov = this.overrides.get(i); if (ov?.hidden) continue; buildNear(this.w, i, B, props, ov); if (++n % 28 === 0) yield; }
    }
    this.mesh(B.toGeometry(), this.mats.bld, g, true, true);
    for (const o of this.kit.roofMeshes(props)) g.add(o);
    yield;
    const propCols: PropCollider[] = [];
    yield* this.drain(buildChunkProps(this.kit, this.w, this.net, this.idx, c.cx, c.cz, road, this.col, propCols), g);
    yield;
    yield* this.drain(buildTreeMeshes(this.kit, this.w, this.net, this.idx, c.cx, c.cz, true, this.col, road, propCols), g);

    // Index prop & barrier colliders into 16m spatial buckets for O(1) per-frame vehicle collision
    const pGrid = new Map<number, PropCollider[]>();
    for (let pi = 0; pi < propCols.length; pi++) {
      const p = propCols[pi];
      const ck = obsCellKey(Math.floor(p.x / OBS_CELL), Math.floor(p.z / OBS_CELL));
      let arr = pGrid.get(ck);
      if (!arr) pGrid.set(ck, (arr = []));
      arr.push(p);
    }
    const bGrid = new Map<number, number[]>();
    const bars = road.barriers;
    for (let bi = 0; bi < bars.length; bi += 10) {
      const x0b = Math.floor(Math.min(bars[bi], bars[bi + 4]) / OBS_CELL);
      const x1b = Math.floor(Math.max(bars[bi], bars[bi + 4]) / OBS_CELL);
      const z0b = Math.floor(Math.min(bars[bi + 1], bars[bi + 5]) / OBS_CELL);
      const z1b = Math.floor(Math.max(bars[bi + 1], bars[bi + 5]) / OBS_CELL);
      for (let ix = x0b; ix <= x1b; ix++) {
        for (let iz = z0b; iz <= z1b; iz++) {
          const ck = obsCellKey(ix, iz);
          let arr = bGrid.get(ck);
          if (!arr) bGrid.set(ck, (arr = []));
          arr.push(bi);
        }
      }
    }
    c.propGrid = pGrid;
    c.barriers = bars;
    c.barrierGrid = bGrid;

    g.matrixAutoUpdate = false;
    this.scene.add(g);
    c.near = g;
    if (c.far) c.far.visible = false;
  }

  private dispose(g: THREE.Group) {
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    for (const d of (g.userData.disposables || [])) d.dispose();
    this.scene.remove(g);
  }

  update(focus: THREE.Vector3, budgetMs: number) {
    const movedSq = (focus.x - this.lastScanX) ** 2 + (focus.z - this.lastScanZ) ** 2;
    this.scanFrame++;
    if (movedSq > 400 || this.scanFrame >= 15) {
      this.lastScanX = focus.x;
      this.lastScanZ = focus.z;
      this.scanFrame = 0;
      let near = 0, far = 0;
      this.chunks.forEach((c) => {
        const dx = Math.max(WX0 + c.cx * CHUNK - focus.x, 0, focus.x - (WX0 + (c.cx + 1) * CHUNK));
        const dz = Math.max(WZ0 + c.cz * CHUNK - focus.z, 0, focus.z - (WZ0 + (c.cz + 1) * CHUNK));
        const d = Math.hypot(dx, dz);
        // Keep the decoded source map for revisits, not every GPU mesh ever visited.
        if (d > this.FAR_R + 480) {
          if (c.far) { this.dispose(c.far); c.far = undefined; }
          if (c.near) {
            this.dispose(c.near); c.near = undefined;
            c.propGrid = undefined; c.barriers = undefined; c.barrierGrid = undefined;
          }
          return;
        }
        const wantNear = d < this.NEAR_R, keepNear = d < this.NEAR_R + 240;
        if (wantNear && !c.near && !c.nearQ) { c.nearQ = true; this.tasks.push({ gen: this.buildNearChunk(c), prio: d - 100000, chunk: c, kind: 'near' }); }
        if (!wantNear && !c.far && !c.farQ && d < this.FAR_R) { c.farQ = true; this.tasks.push({ gen: this.buildFarChunk(c), prio: d, chunk: c, kind: 'far' }); }
        if (c.near && !keepNear) {
          if (c.far) {
            this.dispose(c.near);
            c.near = undefined;
            c.nearQ = false;
            c.propGrid = undefined;
            c.barriers = undefined;
            c.barrierGrid = undefined;
            c.far.visible = true;
          }
          else if (!c.farQ) { c.farQ = true; this.tasks.push({ gen: this.buildFarChunk(c), prio: d - 50000, chunk: c, kind: 'far' }); }
        }
        if (c.near) near++;
        if (c.far) far++;
      });
      for (const t of this.tasks) {
        const c = t.chunk;
        const d = Math.hypot(c.mx - focus.x, c.mz - focus.z);
        t.prio = t.kind === 'near' ? d - 100000 : d;
      }
      this.tasks.sort((a, b) => a.prio - b.prio);
      this.stats.near = near; this.stats.far = far;
    }
    if (this.tasks.length) {
      const t0 = performance.now();
      while (this.tasks.length && performance.now() - t0 < budgetMs) {
        const t = this.tasks[0];
        const r = t.gen.next();
        if (r.done) { this.tasks.shift(); if (t.kind === 'near') t.chunk.nearQ = false; else t.chunk.farQ = false; }
      }
    }
    this.stats.queue = this.tasks.length;
  }

  pendingNear(): number { let n = 0; for (const t of this.tasks) if (t.kind === 'near') n++; return n; }

  groundHeight(x: number, z: number, py: number, above = 2.2) { return this.net.surface(x, z, py, above); }
  terrainY(x: number, z: number) { return demAt(this.w, x, z) + SIDEWALK; }
  styleOf(i: number) { return pickStyle(this.w, i, this.overrides.get(i)); }

  /** Nearest signalized approach for a vehicle's travel direction, using the rendered phase clock. */
  approachSignal(x: number, z: number, dirX: number, dirZ: number): ApproachSignalState | null {
    const dl = Math.hypot(dirX, dirZ);
    if (dl < 1e-6) return null;
    dirX /= dl; dirZ /= dl;
    const radius = 96;
    const [cx0, cz0] = chunkCoord(x - radius, z - radius);
    const [cx1, cz1] = chunkCoord(x + radius, z + radius);
    const seen = new Set<number>();
    let best: ApproachSignalState | null = null;
    let bestD2 = Infinity;
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      for (const jk of this.net.junctionsByChunk.get(chunkKey(cx, cz)) || []) {
        if (seen.has(jk)) continue;
        seen.add(jk);
        const J = this.net.junctions.get(jk)!;
        if (J.isMerge || J.minCls <= 1 || Math.hypot(J.x - x, J.z - z) > radius) continue;
        const gyJ = demAt(this.w, J.x, J.z);
        const ends = J.ends.filter((e) => {
          const cls = this.w.rCls[e.way], fl = this.w.rFlags[e.way];
          const ay = this.net.y[this.w.rStart[e.way] + e.k];
          return cls >= 2 && cls <= 6 && !(fl & 8) && Math.abs(ay - gyJ) < 2.4;
        });
        if (ends.length < 2) continue;
        let hasCross = false;
        for (let a = 0; a < ends.length && !hasCross; a++) for (let b = a + 1; b < ends.length; b++) {
          if (Math.abs(ends[a].dx * ends[b].dz - ends[a].dz * ends[b].dx) > 0.30) { hasCross = true; break; }
        }
        if (!hasCross) continue;
        const plan = makeSignalPlan(J, ends, (way) => this.w.rCls[way]);
        for (const end of ends) {
          if (-end.dx * dirX - end.dz * dirZ < 0.65) continue;
          const stop = approachStop(J, end);
          const d2 = (stop.x - x) ** 2 + (stop.z - z) ** 2;
          if (d2 >= bestD2) continue;
          const group = plan.groups.get(end) ?? -1;
          best = {
            junctionKey: jk, junctionX: J.x, junctionZ: J.z, way: end.way, group,
            phase: signalPhaseAt(G.uTime.value, plan.offset, group), ...stop,
          };
          bestD2 = d2;
        }
      }
    }
    return best;
  }

  queryObstaclesNear(
    x: number,
    z: number,
    outProps: PropCollider[],
    outBarriers: Array<{ arr: number[]; idx: number }>,
  ) {
    outProps.length = 0;
    outBarriers.length = 0;
    const [cx0, cz0] = chunkCoord(x - 18, z - 18);
    const [cx1, cz1] = chunkCoord(x + 18, z + 18);
    const ixC = Math.floor(x / OBS_CELL);
    const izC = Math.floor(z / OBS_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const c = this.chunks.get(chunkKey(cx, cz));
        if (!c || !c.near) continue;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const ck = obsCellKey(ixC + dx, izC + dz);
            const pa = c.propGrid?.get(ck);
            if (pa) {
              for (let i = 0; i < pa.length; i++) {
                if (!pa[i].broken) outProps.push(pa[i]);
              }
            }
            const ba = c.barrierGrid?.get(ck);
            if (ba && c.barriers) {
              for (let i = 0; i < ba.length; i++) {
                const idx = ba[i];
                let dup = false;
                for (let j = 0; j < outBarriers.length; j++) {
                  if (outBarriers[j].arr === c.barriers && outBarriers[j].idx === idx) { dup = true; break; }
                }
                if (!dup) outBarriers.push({ arr: c.barriers, idx });
              }
            }
          }
        }
      }
    }
  }

  breakProp(p: PropCollider) {
    if (p.broken) return;
    p.broken = true;
    if (p.peer) p.peer.broken = true;
    if (p.mesh) {
      const arr = p.mesh.instanceMatrix.array as Float32Array;
      arr.fill(0, p.instanceId * 16, p.instanceId * 16 + 16);
      p.mesh.instanceMatrix.needsUpdate = true;
    }
    if (p.mesh2 && p.instanceId2 !== undefined) {
      const arr2 = p.mesh2.instanceMatrix.array as Float32Array;
      arr2.fill(0, p.instanceId2 * 16, p.instanceId2 * 16 + 16);
      p.mesh2.instanceMatrix.needsUpdate = true;
    }
    this.brokenProps.push(p);
  }

  resetBrokenProps() {
    for (const p of this.brokenProps) {
      p.broken = false;
      if (p.peer) p.peer.broken = false;
      if (p.mesh && p.origMatrix) {
        const arr = p.mesh.instanceMatrix.array as Float32Array;
        if (p.instanceId * 16 + 16 <= arr.length) {
          arr.set(p.origMatrix, p.instanceId * 16);
          p.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      if (p.mesh2 && p.origMatrix2 && p.instanceId2 !== undefined) {
        const arr2 = p.mesh2.instanceMatrix.array as Float32Array;
        if (p.instanceId2 * 16 + 16 <= arr2.length) {
          arr2.set(p.origMatrix2, p.instanceId2 * 16);
          p.mesh2.instanceMatrix.needsUpdate = true;
        }
      }
    }
    this.brokenProps.length = 0;
  }
}
