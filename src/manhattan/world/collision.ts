import { WorldData } from './data';
import { baseElevation, Override, pointInPoly } from './buildings';

/** Building footprint prisms exported from the active city model. */
export interface ColliderData {
  nPts: Uint16Array;
  base: Float32Array;
  top: Float32Array;
  pts: Float32Array;
}

/** Collision proxies (separate from visual geometry): footprint prisms in a 48 m spatial hash. */
export class Collision {
  w: WorldData;
  cell = 48;
  grid = new Map<number, number[]>();
  polys: Float32Array[] = [];
  base: number[] = [];
  top: number[] = [];
  nBuild: number;

  constructor(w: WorldData, overrides: Map<number, Override>, data?: ColliderData) {
    this.w = w;
    if (data) {
      this.nBuild = data.nPts.length;
      let s = 0;
      for (let i = 0; i < this.nBuild; i++) {
        const n = data.nPts[i];
        const ring = data.pts.subarray(s * 2, (s + n) * 2);
        s += n;
        this.polys.push(ring);
        this.base.push(data.base[i]);
        this.top.push(data.top[i]);
        let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
        for (let k = 0; k < n * 2; k += 2) {
          const x = ring[k], z = ring[k + 1];
          if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z;
        }
        this.insert(i, a, b, c, d);
      }
      return;
    }
    this.nBuild = w.nB;
    for (let i = 0; i < w.nB; i++) {
      const n = w.bN[i], s = w.bStart[i];
      const ring = w.bPts.subarray(s * 2, (s + n) * 2);
      const b = baseElevation(w, ring, n);
      w.bBase[i] = b;
      const ov = overrides.get(i);
      if (ov?.hidden) {
        this.polys.push(new Float32Array(0)); this.base.push(1e9); this.top.push(-1e9);
        continue;
      }
      const H = ov?.h ?? w.bH[i];
      this.polys.push(ring); this.base.push(b - 3); this.top.push(b + H);
      this.insert(i, w.bBB[i * 4], w.bBB[i * 4 + 1], w.bBB[i * 4 + 2], w.bBB[i * 4 + 3]);
    }
  }
  insert(id: number, x0: number, z0: number, x1: number, z1: number) {
    const c = this.cell;
    for (let gx = Math.floor(x0 / c); gx <= Math.floor(x1 / c); gx++) for (let gz = Math.floor(z0 / c); gz <= Math.floor(z1 / c); gz++) {
      const k = (gx + 500) * 2048 + (gz + 500);
      let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(id);
    }
  }
  /** add an extra solid (landmark crowns, bridge towers) as a convex-ish footprint prism */
  addSolid(pts: number[], base: number, top: number) {
    const id = this.polys.length;
    this.polys.push(new Float32Array(pts)); this.base.push(base); this.top.push(top);
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (let i = 0; i < pts.length; i += 2) { a = Math.min(a, pts[i]); c = Math.max(c, pts[i]); b = Math.min(b, pts[i + 1]); d = Math.max(d, pts[i + 1]); }
    this.insert(id, a, b, c, d);
  }
  private cellList(x: number, z: number) { return this.grid.get((Math.floor(x / this.cell) + 500) * 2048 + (Math.floor(z / this.cell) + 500)); }

  /** Push a vertical cylinder (x,z,r, spanning y0..y1) out of solids. Returns true if hit; normal written into out. */
  resolve(p: { x: number; z: number }, r: number, y0: number, y1: number, out: { nx: number; nz: number }): boolean {
    const list = this.cellList(p.x, p.z);
    if (!list) return false;
    let hit = false;
    for (const id of list) {
      if (this.top[id] < y0 + 0.25 || this.base[id] > y1) continue;
      const poly = this.polys[id], n = poly.length / 2;
      // closest edge
      let bd = 1e9, bnx = 0, bnz = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = poly[i * 2], az = poly[i * 2 + 1], bx = poly[j * 2], bz = poly[j * 2 + 1];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        let t = ((p.x - ax) * dx + (p.z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
        const qx = ax + t * dx, qz = az + t * dz, d = Math.hypot(p.x - qx, p.z - qz);
        if (d < bd) { bd = d; const L = Math.sqrt(L2); bnx = dz / L; bnz = -dx / L; }
      }
      const inside = pointInPoly(p.x, p.z, poly, n);
      if (inside || bd < r) {
        // outward normal (rings are CCW so (dz,-dx) points outward)
        const push = inside ? bd + r : r - bd;
        let nx = bnx, nz = bnz;
        if (!inside) {
          // use direction from closest point for smoother sliding around corners
          // (approximate with edge normal; fine for vehicles)
        }
        p.x += nx * push; p.z += nz * push;
        out.nx = nx; out.nz = nz; hit = true;
      }
    }
    return hit;
  }

  /** highest roof/solid top at (x,z) that is below ceilingY (for landing / flying) */
  roofAt(x: number, z: number, ceilingY: number): number {
    const list = this.cellList(x, z);
    let best = -1e9;
    if (!list) return best;
    for (const id of list) {
      const t = this.top[id];
      if (t > ceilingY || t <= best) continue;
      const poly = this.polys[id];
      if (pointInPoly(x, z, poly, poly.length / 2)) best = t;
    }
    return best;
  }
  /** is the point inside a solid whose top is above y (and base below y)? */
  inside(x: number, z: number, y: number): boolean {
    const list = this.cellList(x, z);
    if (!list) return false;
    for (const id of list) {
      if (this.top[id] < y || this.base[id] > y) continue;
      const poly = this.polys[id];
      if (pointInPoly(x, z, poly, poly.length / 2)) return true;
    }
    return false;
  }

  /** is a vertical cylinder of radius r at (x,z) spanning y..yTop inside or within r of any solid? */
  nearSolid(x: number, z: number, r: number, y: number, yTop = y + 5.5): boolean {
    const c = this.cell;
    const gx0 = Math.floor((x - r) / c), gx1 = Math.floor((x + r) / c);
    const gz0 = Math.floor((z - r) / c), gz1 = Math.floor((z + r) / c);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const list = this.grid.get((gx + 500) * 2048 + (gz + 500));
      if (!list) continue;
      for (const id of list) {
        if (this.top[id] < y || this.base[id] > yTop) continue;
        const poly = this.polys[id], n = poly.length / 2;
        if (!n) continue;
        if (pointInPoly(x, z, poly, n)) return true;
        if (r <= 0) continue;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const ax = poly[i * 2], az = poly[i * 2 + 1], bx = poly[j * 2], bz = poly[j * 2 + 1];
          const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
          let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
          if (Math.hypot(x - ax - t * dx, z - az - t * dz) < r) return true;
        }
      }
    }
    return false;
  }
}
