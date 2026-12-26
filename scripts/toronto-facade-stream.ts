// Copied into the pinned Toronto engine by build-toronto-site.mjs.
import type { CityMesh } from './city.ts';

type Focus = { x: number; z: number; y?: number };
type Tile<T> = { min: CityMesh['min']; max: CityMesh['max']; bytes?: Blob; path?: string; size?: number; split: number; live?: T; distance: number };
export type FacadeFile = Required<Pick<Tile<object>, 'min' | 'max' | 'path' | 'size' | 'split'>>;

/** Retain exact CPU-side geometry in session blobs; keep only nearby facade buffers on the GPU. */
export class FacadeStream<T extends object> {
  private tiles: Tile<T>[] = [];
  private queue: Tile<T>[] = [];
  private x = Infinity; private z = Infinity; private radius = 0;
  private busy = false;
  private stopped = false;

  constructor(private baseRadius: number, private upload: (c: CityMesh) => T, private remove: (m: T) => void) {}

  remember(c: CityMesh): void {
    this.tiles.push({ min: c.min, max: c.max, split: c.positions.byteLength,
      bytes: new Blob([c.positions as BlobPart, c.indices as BlobPart]), distance: Infinity });
  }

  file(c: FacadeFile): void { this.tiles.push({ ...c, distance: Infinity }); }

  private scan(cam: Focus): void {
    const radius = this.baseRadius + Math.min(1200, Math.max(0, cam.y ?? 0) * 1.5);
    if (Math.hypot(cam.x - this.x, cam.z - this.z) < 64 && Math.abs(radius - this.radius) < 64) return;
    this.x = cam.x; this.z = cam.z; this.radius = radius;
    for (const tile of this.tiles) {
      const dx = Math.max(tile.min[0] - cam.x, 0, cam.x - tile.max[0]);
      const dz = Math.max(tile.min[2] - cam.z, 0, cam.z - tile.max[2]);
      tile.distance = Math.hypot(dx, dz);
      if (tile.live && tile.distance > radius + 320) { this.remove(tile.live); tile.live = undefined; }
    }
    this.queue = this.tiles.filter(t => !t.live && t.distance <= radius).sort((a, b) => a.distance - b.distance);
  }

  private async take(tile: Tile<T>): Promise<void> {
    let data: ArrayBuffer;
    if (tile.bytes) data = await tile.bytes.arrayBuffer();
    else {
      const response = await fetch(tile.path!, { cache: 'force-cache' });
      if (!response.ok) throw Error(`Toronto tile failed: HTTP ${response.status}`);
      data = await response.arrayBuffer();
      if (data.byteLength !== tile.size) throw Error('Toronto tile was incomplete');
    }
    if (this.stopped || tile.live || tile.distance > this.radius) return;
    tile.live = this.upload({ min: tile.min, max: tile.max, far: false,
      positions: new Float32Array(data, 0, tile.split / 4), indices: new Uint32Array(data, tile.split) });
  }

  async spawn(at: Focus): Promise<void> {
    this.scan(at);
    while (this.queue.length) await Promise.all(this.queue.splice(0, 4).map(t => this.take(t)));
  }

  update(cam: Focus): void {
    if (this.stopped) return;
    this.scan(cam);
    if (this.busy || !this.queue.length) return;
    this.busy = true;
    void Promise.all(this.queue.splice(0, 2).map(t => this.take(t)))
      .catch(error => { this.stopped = true; throw error; }).finally(() => { this.busy = false; });
  }

  stop(): void { this.stopped = true; this.queue = []; this.tiles = []; }
}
