import * as THREE from 'three';

/** Compact growable vertex buffer used for facades (pos f32, nrm i8, col u8x4, uv f32, style u8x4) */
export class BldgBuf {
  n = 0; ni = 0;
  cap = 4096; icap = 8192;
  pos = new Float32Array(this.cap * 3);
  nrm = new Int8Array(this.cap * 4);
  col = new Uint8Array(this.cap * 4);
  uv = new Float32Array(this.cap * 2);
  sty = new Uint8Array(this.cap * 4);
  idx = new Uint32Array(this.icap);

  private grow() {
    this.cap *= 2;
    const p = new Float32Array(this.cap * 3); p.set(this.pos); this.pos = p;
    const n = new Int8Array(this.cap * 4); n.set(this.nrm); this.nrm = n;
    const c = new Uint8Array(this.cap * 4); c.set(this.col); this.col = c;
    const u = new Float32Array(this.cap * 2); u.set(this.uv); this.uv = u;
    const s = new Uint8Array(this.cap * 4); s.set(this.sty); this.sty = s;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number[], a: number, u: number, v: number, st: number[]): number {
    if (this.n >= this.cap) this.grow();
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nrm[i * 4] = Math.round(nx * 127); this.nrm[i * 4 + 1] = Math.round(ny * 127); this.nrm[i * 4 + 2] = Math.round(nz * 127);
    this.col[i * 4] = c[0]; this.col[i * 4 + 1] = c[1]; this.col[i * 4 + 2] = c[2]; this.col[i * 4 + 3] = a;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.sty[i * 4] = st[0]; this.sty[i * 4 + 1] = st[1]; this.sty[i * 4 + 2] = st[2]; this.sty[i * 4 + 3] = st[3];
    return i;
  }
  tri(a: number, b: number, c: number) {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const x = new Uint32Array(this.icap); x.set(this.idx); this.idx = x; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  toGeometry(): THREE.BufferGeometry | null {
    if (this.n === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, this.n * 4), 4, true) as any);
    // three expects normal itemSize 3; rebuild with stride-free copy
    const n3 = new Int8Array(this.n * 3);
    for (let i = 0; i < this.n; i++) { n3[i * 3] = this.nrm[i * 4]; n3[i * 3 + 1] = this.nrm[i * 4 + 1]; n3[i * 3 + 2] = this.nrm[i * 4 + 2]; }
    g.setAttribute('normal', new THREE.BufferAttribute(n3, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, this.n * 2), 2));
    g.setAttribute('aStyle', new THREE.BufferAttribute(this.sty.slice(0, this.n * 4), 4, false));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Generic float vertex buffer (pos, normal, linear colour, uv, optional glow) */
export class GBuf {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; uv: number[] = []; glow: number[] = []; idx: number[] = [];
  get n() { return this.pos.length / 3; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, u = 0, v = 0, glow = 0): number {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z); this.nrm.push(nx, ny, nz); this.col.push(r, g, b); this.uv.push(u, v); this.glow.push(glow);
    return i;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  /** axis-aligned or rotated box (rotation about Y) */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rotY: number, c: [number, number, number], glow = 0) {
    const co = Math.cos(rotY), si = Math.sin(rotY);
    const hx = sx / 2, hz = sz / 2;
    const P = (lx: number, ly: number, lz: number): [number, number, number] => [cx + lx * co + lz * si, cy + ly, cz - lx * si + lz * co];
    const faces: [number[], number[]][] = [
      [[-hx, 0, -hz, hx, 0, -hz, hx, sy, -hz, -hx, sy, -hz], [0, 0, -1]],
      [[hx, 0, hz, -hx, 0, hz, -hx, sy, hz, hx, sy, hz], [0, 0, 1]],
      [[hx, 0, -hz, hx, 0, hz, hx, sy, hz, hx, sy, -hz], [1, 0, 0]],
      [[-hx, 0, hz, -hx, 0, -hz, -hx, sy, -hz, -hx, sy, hz], [-1, 0, 0]],
      [[-hx, sy, -hz, hx, sy, -hz, hx, sy, hz, -hx, sy, hz], [0, 1, 0]],
      [[-hx, 0, hz, hx, 0, hz, hx, 0, -hz, -hx, 0, -hz], [0, -1, 0]],
    ];
    for (const [q, nn] of faces) {
      const nx = nn[0] * co + nn[2] * si, nz = -nn[0] * si + nn[2] * co;
      const ids: number[] = [];
      for (let k = 0; k < 4; k++) { const p = P(q[k * 3], q[k * 3 + 1], q[k * 3 + 2]); ids.push(this.vert(p[0], p[1] + 0, p[2], nx, nn[1], nz, c[0], c[1], c[2], 0, 0, glow)); }
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }
  /** vertical cylinder / cone (r0 at bottom, r1 at top) */
  cyl(cx: number, y0: number, cz: number, r0: number, r1: number, h: number, seg: number, c: [number, number, number], cap = true, glow = 0) {
    const ids0: number[] = [], ids1: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const slope = (r0 - r1) / h, nl = Math.hypot(1, slope);
      ids0.push(this.vert(cx + ca * r0, y0, cz + sa * r0, ca / nl, slope / nl, sa / nl, c[0], c[1], c[2], i / seg, 0, glow));
      ids1.push(this.vert(cx + ca * r1, y0 + h, cz + sa * r1, ca / nl, slope / nl, sa / nl, c[0], c[1], c[2], i / seg, 1, glow));
    }
    for (let i = 0; i < seg; i++) { this.tri(ids0[i], ids1[i + 1], ids1[i]); this.tri(ids0[i], ids0[i + 1], ids1[i + 1]); }
    if (cap && r1 > 0.001) {
      const ctr = this.vert(cx, y0 + h, cz, 0, 1, 0, c[0], c[1], c[2], 0, 0, glow);
      const rim: number[] = [];
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; rim.push(this.vert(cx + Math.cos(a) * r1, y0 + h, cz + Math.sin(a) * r1, 0, 1, 0, c[0], c[1], c[2], 0, 0, glow)); }
      for (let i = 0; i < seg; i++) this.tri(ctr, rim[i + 1], rim[i]);
    }
  }
  /** generic tapered prism between two quads (for pyramids/spires) with n sides about Y */
  pyramid(cx: number, y0: number, cz: number, rBase: number, rTop: number, h: number, sides: number, rot: number, c: [number, number, number], glow = 0) {
    const bi: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a0 = rot + (i / sides) * Math.PI * 2, a1 = rot + ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
      const nx = Math.cos(am), nz = Math.sin(am), slope = (rBase - rTop) / h, nl = Math.hypot(1, slope);
      const A = this.vert(cx + Math.cos(a0) * rBase, y0, cz + Math.sin(a0) * rBase, nx / nl, slope / nl, nz / nl, c[0], c[1], c[2], 0, 0, glow);
      const B = this.vert(cx + Math.cos(a1) * rBase, y0, cz + Math.sin(a1) * rBase, nx / nl, slope / nl, nz / nl, c[0], c[1], c[2], 0, 0, glow);
      const C = this.vert(cx + Math.cos(a1) * rTop, y0 + h, cz + Math.sin(a1) * rTop, nx / nl, slope / nl, nz / nl, c[0], c[1], c[2], 0, 1, glow);
      const D = this.vert(cx + Math.cos(a0) * rTop, y0 + h, cz + Math.sin(a0) * rTop, nx / nl, slope / nl, nz / nl, c[0], c[1], c[2], 0, 1, glow);
      this.tri(A, C, B); this.tri(A, D, C);
      bi.push(A);
    }
  }
  sphere(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seg: number, c: [number, number, number], glow = 0, topOnly = false) {
    const rows = Math.max(3, Math.floor(seg / 2));
    const grid: number[][] = [];
    const r0 = topOnly ? Math.floor(rows / 2) : 0;
    for (let j = r0; j <= rows; j++) {
      const phi = (j / rows) * Math.PI;
      const row: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * Math.PI * 2;
        const nx = Math.sin(phi) * Math.cos(th), ny = Math.cos(phi), nz = Math.sin(phi) * Math.sin(th);
        row.push(this.vert(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx, ny, nz, c[0], c[1], c[2], 0, 0, glow));
      }
      grid.push(row);
    }
    for (let j = 0; j + 1 < grid.length; j++) for (let i = 0; i < seg; i++) {
      this.tri(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1]);
      this.tri(grid[j][i], grid[j + 1][i + 1], grid[j + 1][i]);
    }
  }
  append(o: GBuf, ox = 0, oy = 0, oz = 0, rotY = 0, sc = 1) {
    const base = this.n, co = Math.cos(rotY), si = Math.sin(rotY);
    for (let i = 0; i < o.n; i++) {
      const x = o.pos[i * 3] * sc, y = o.pos[i * 3 + 1] * sc, z = o.pos[i * 3 + 2] * sc;
      const nx = o.nrm[i * 3], ny = o.nrm[i * 3 + 1], nz = o.nrm[i * 3 + 2];
      this.pos.push(ox + x * co + z * si, oy + y, oz - x * si + z * co);
      this.nrm.push(nx * co + nz * si, ny, -nx * si + nz * co);
      this.col.push(o.col[i * 3], o.col[i * 3 + 1], o.col[i * 3 + 2]); this.uv.push(o.uv[i * 2], o.uv[i * 2 + 1]); this.glow.push(o.glow[i]);
    }
    for (const k of o.idx) this.idx.push(k + base);
  }
  toGeometry(withGlow = false): THREE.BufferGeometry | null {
    if (this.idx.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (withGlow) g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.setIndex(this.n > 65000 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
